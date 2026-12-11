import type { NextApiRequest } from "next";
import { supabaseAdmin } from "@/integrations/supabase/admin";
import { isAuthError, requireSignedIn, type MemberAuthError } from "@/lib/requireMember";
import {
  NO_COMMITTEE_ACCESS,
  isBoardOrgan,
  isBoardTitle,
  isCommitteeRole,
  resolveCommitteePermissions,
  type BoardOrgan,
  type BoardTitle,
  type CommitteeAccess,
  type CommitteePermissions,
  type CommitteeRole,
} from "@/lib/committees/permissions";

// Sunucu tarafı komite yetki kontrolü. Komite tablolarında client'a hiç yazma
// politikası olmadığı için (bkz. 20261204100000_committees_core.sql) her
// yazma işlemi buradan geçer; menüdeki/sayfadaki kontroller yalnızca UX.

export interface CommitteeAuthResult {
  userId: string;
  access: CommitteeAccess;
}

export interface CommitteeChairResult extends CommitteeAuthResult {
  periodId: string;
  permissions: CommitteePermissions;
}

/**
 * my_committee_access() RPC'sinin sunucu ikizi: service role'de auth.uid() boş
 * olduğu için aynı bilgiyi tablolardan okur. Kural tek yerde kalsın diye sonucu
 * aynı CommitteeAccess şekline çevirir ve kararı permissions.ts verir.
 */
export async function loadCommitteeAccess(userId: string): Promise<CommitteeAccess> {
  const [{ data: period, error: periodError }, { data: roleRow }] = await Promise.all([
    supabaseAdmin
      .from("activity_periods")
      .select("id, name, starts_on, ends_on")
      .eq("is_active", true)
      .maybeSingle(),
    supabaseAdmin.from("roles").select("role").eq("user_id", userId).maybeSingle(),
  ]);

  if (periodError) throw new Error(periodError.message);

  const isAdmin = roleRow?.role === "admin";
  if (!period) return { ...NO_COMMITTEE_ACCESS, isAdmin };

  const [
    { data: board, error: boardError },
    { data: memberships, error: memberError },
    { data: boardCommittees, error: boardCommitteeError },
  ] = await Promise.all([
    supabaseAdmin.from("board_positions").select("organ, title").eq("period_id", period.id).eq("user_id", userId),
    supabaseAdmin.from("committee_members").select("committee_id, role").eq("period_id", period.id).eq("user_id", userId),
    supabaseAdmin.from("committees").select("id").eq("is_board_committee", true),
  ]);

  if (boardError) throw new Error(boardError.message);
  if (memberError) throw new Error(memberError.message);
  if (boardCommitteeError) throw new Error(boardCommitteeError.message);

  return {
    period,
    isAdmin,
    board: (board ?? [])
      .filter((b) => isBoardOrgan(b.organ) && isBoardTitle(b.title))
      .map((b) => ({ organ: b.organ as BoardOrgan, title: b.title as BoardTitle })),
    memberships: (memberships ?? [])
      .filter((m) => isCommitteeRole(m.role))
      .map((m) => ({ committeeId: m.committee_id, role: m.role as CommitteeRole })),
    boardCommitteeIds: (boardCommittees ?? []).map((c) => c.id),
  };
}

/** Yapı yönetimi (dönem, kurul kadrosu, komite tanımı, başkan atama): yalnızca admin. */
export async function requireCommitteeAdmin(
  req: NextApiRequest,
): Promise<CommitteeAuthResult | MemberAuthError> {
  const auth = await requireSignedIn(req);
  if (isAuthError(auth)) return auth;

  const access = await loadCommitteeAccess(auth.userId);
  if (!access.isAdmin) {
    return { error: "Bu işlem için admin yetkisi gerekiyor.", status: 403 };
  }
  return { userId: auth.userId, access };
}

/** Komite içeriği ve üyeleri: o komitenin aktif dönem başkanı veya platform admini. */
export async function requireCommitteeChair(
  req: NextApiRequest,
  committeeId: string,
): Promise<CommitteeChairResult | MemberAuthError> {
  const auth = await requireSignedIn(req);
  if (isAuthError(auth)) return auth;

  const access = await loadCommitteeAccess(auth.userId);
  if (!access.period) {
    return { error: "Aktif bir faaliyet dönemi tanımlı değil.", status: 409 };
  }

  const permissions = resolveCommitteePermissions(access, committeeId);
  if (!permissions.canManageContent) {
    return { error: "Bu işlemi yalnızca komite başkanı veya yetkili yönetici yapabilir.", status: 403 };
  }
  return { userId: auth.userId, access, periodId: access.period.id, permissions };
}

/**
 * Aktif dönemde oturum açmış kullanıcı + komite yetkileri. Görev durumu gibi
 * "başkan veya atanmış kişi" kararları route'ta, kaydı okuduktan sonra verilir.
 */
export async function requireCommitteeUser(
  req: NextApiRequest,
  committeeId: string,
): Promise<CommitteeChairResult | MemberAuthError> {
  const auth = await requireSignedIn(req);
  if (isAuthError(auth)) return auth;

  const access = await loadCommitteeAccess(auth.userId);
  if (!access.period) {
    return { error: "Aktif bir faaliyet dönemi tanımlı değil.", status: 409 };
  }
  const permissions = resolveCommitteePermissions(access, committeeId);
  if (!permissions.canView) {
    return { error: "Bu komiteye erişiminiz yok.", status: 403 };
  }
  return { userId: auth.userId, access, periodId: access.period.id, permissions };
}

/** Komitenin aktif dönem üye id'leri (başkan dahil): sorumlu/proje sahibi doğrulaması için. */
export async function loadCommitteeMemberIds(committeeId: string, periodId: string): Promise<Set<string>> {
  const { data, error } = await supabaseAdmin
    .from("committee_members")
    .select("user_id")
    .eq("committee_id", committeeId)
    .eq("period_id", periodId);
  if (error) throw new Error(error.message);
  return new Set((data ?? []).map((m) => m.user_id));
}

export interface ActivityRow {
  id: string;
  committee_id: string;
  period_id: string;
  project_id: string | null;
  goal_id: string | null;
  kind: string;
  title: string;
  description: string | null;
  starts_at: string;
  ends_at: string | null;
  all_day: boolean;
  location: string | null;
  online_url: string | null;
  status: string;
  published_event_id: string | null;
}

export const ACTIVITY_COLUMNS =
  "id, committee_id, period_id, project_id, goal_id, kind, title, description, starts_at, ends_at, all_day, location, online_url, status, published_event_id";

/**
 * Faaliyet/toplantı üzerinde başkan işlemi: kaydı okur, isteği yapanın o
 * komitenin aktif dönem başkanı olduğunu ve kaydın aktif döneme ait olduğunu
 * doğrular.
 */
export async function requireActivityChair(
  req: NextApiRequest,
  activityId: string,
): Promise<(CommitteeChairResult & { activity: ActivityRow }) | MemberAuthError> {
  const signedIn = await requireSignedIn(req);
  if (isAuthError(signedIn)) return signedIn;

  const { data: activity } = await supabaseAdmin
    .from("committee_activities")
    .select(ACTIVITY_COLUMNS)
    .eq("id", activityId)
    .maybeSingle();
  if (!activity) return { error: "Faaliyet bulunamadı.", status: 404 };

  const auth = await requireCommitteeChair(req, activity.committee_id);
  if (isAuthError(auth)) return auth;
  if (activity.period_id !== auth.periodId) {
    return { error: "Geçmiş dönemin faaliyetleri değiştirilemez.", status: 409 };
  }
  return { ...auth, activity: activity as ActivityRow };
}

export { isAuthError };

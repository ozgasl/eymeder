import { supabase } from "@/integrations/supabase/client";
import {
  NO_COMMITTEE_ACCESS,
  parseCommitteeAccess,
  type BoardOrgan,
  type BoardTitle,
  type CommitteeAccess,
  type CommitteeRole,
} from "@/lib/committees/permissions";

// Okumalar client'tan RLS ile (yalnızca görülebilen komiteler döner), yazmalar
// API route'larından. Kişi bilgisi her zaman member_profiles üzerinden: ad ve
// avatar dışında kolon çekilmez.

export interface CommitteePerson {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
}

export interface CommitteeMemberRow {
  id: string;
  role: CommitteeRole;
  user_id: string;
  created_at: string;
  member: CommitteePerson | null;
}

export interface Committee {
  id: string;
  slug: string;
  name: string;
  purpose: string | null;
  duties: string[];
  annual_goal: string | null;
  special_project: string | null;
  color: string;
  whatsapp_link: string | null;
  sort_order: number;
  is_board_committee: boolean;
  is_active: boolean;
}

export interface CommitteeWithMembers extends Committee {
  members: CommitteeMemberRow[];
}

export interface BoardPositionRow {
  id: string;
  organ: BoardOrgan;
  title: BoardTitle;
  user_id: string;
  member: CommitteePerson | null;
}

export type CommitteeFieldsUpdate = Partial<
  Pick<
    Committee,
    "name" | "purpose" | "duties" | "annual_goal" | "special_project" | "color" | "whatsapp_link" | "sort_order" | "is_active"
  >
>;

const COMMITTEE_COLUMNS =
  "id, slug, name, purpose, duties, annual_goal, special_project, color, whatsapp_link, sort_order, is_board_committee, is_active";
const MEMBER_EMBED =
  "members:committee_members(id, role, user_id, created_at, period_id, member:member_profiles!committee_members_user_id_fkey(id, full_name, avatar_url))";

export async function callApi(path: string, method: "POST" | "PATCH" | "DELETE", body: Record<string, unknown>) {
  const { data: { session } } = await supabase.auth.getSession();
  const res = await fetch(path, {
    method,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${session?.access_token || ""}`,
    },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "İşlem başarısız oldu.");
  return data;
}

// Başkan önce, sonra ada göre (Türkçe sıralama).
export function sortCommitteeMembers(members: CommitteeMemberRow[]): CommitteeMemberRow[] {
  return [...members].sort((a, b) => {
    if (a.role !== b.role) return a.role === "baskan" ? -1 : 1;
    return (a.member?.full_name ?? "").localeCompare(b.member?.full_name ?? "", "tr");
  });
}

export const committeeService = {
  async getMyAccess(): Promise<CommitteeAccess> {
    const { data, error } = await supabase.rpc("my_committee_access");
    // Migration henüz uygulanmamışsa ya da oturum yoksa: hiçbir yetki yok.
    if (error) return NO_COMMITTEE_ACCESS;
    return parseCommitteeAccess(data);
  },

  /** Görebildiğim komiteler, aktif dönem üyeleriyle. RLS görünmeyenleri zaten eler. */
  async listCommittees(periodId: string): Promise<{ data: CommitteeWithMembers[]; error: Error | null }> {
    const { data, error } = await supabase
      .from("committees")
      .select(`${COMMITTEE_COLUMNS}, ${MEMBER_EMBED}`)
      .eq("members.period_id", periodId)
      .order("sort_order", { ascending: true });
    if (error) return { data: [], error: new Error(error.message) };
    return {
      data: ((data ?? []) as unknown as CommitteeWithMembers[]).map((c) => ({
        ...c,
        members: sortCommitteeMembers(c.members ?? []),
      })),
      error: null,
    };
  },

  async getCommitteeBySlug(
    slug: string,
    periodId: string,
  ): Promise<{ data: CommitteeWithMembers | null; error: Error | null }> {
    const { data, error } = await supabase
      .from("committees")
      .select(`${COMMITTEE_COLUMNS}, ${MEMBER_EMBED}`)
      .eq("slug", slug)
      .eq("members.period_id", periodId)
      .maybeSingle();
    if (error) return { data: null, error: new Error(error.message) };
    if (!data) return { data: null, error: null };
    const committee = data as unknown as CommitteeWithMembers;
    return { data: { ...committee, members: sortCommitteeMembers(committee.members ?? []) }, error: null };
  },

  /** Kişi seçici için platformdaki tüm üyeler (ad + avatar). */
  async listPlatformMembers(): Promise<CommitteePerson[]> {
    const { data } = await supabase
      .from("member_profiles")
      .select("id, full_name, avatar_url")
      .order("full_name", { ascending: true });
    return ((data ?? []) as CommitteePerson[]).filter((p) => !!p.full_name);
  },

  async listBoardPositions(periodId: string): Promise<BoardPositionRow[]> {
    const { data } = await supabase
      .from("board_positions")
      .select("id, organ, title, user_id, member:member_profiles!board_positions_user_id_fkey(id, full_name, avatar_url)")
      .eq("period_id", periodId);
    return (data ?? []) as unknown as BoardPositionRow[];
  },

  // --- Başkan işlemleri ---
  addMember: (committeeId: string, userId: string) =>
    callApi("/api/committees/members", "POST", { committeeId, userId }),
  removeMember: (committeeId: string, userId: string) =>
    callApi("/api/committees/members", "DELETE", { committeeId, userId }),

  // --- Admin işlemleri ---
  setChair: (committeeId: string, userId: string | null) =>
    callApi("/api/admin/committees/chair", "POST", { committeeId, userId }),
  updateCommittee: (committeeId: string, fields: CommitteeFieldsUpdate) =>
    callApi("/api/admin/committees/update", "POST", { committeeId, fields }),
  addBoardPosition: (userId: string, organ: BoardOrgan, title: BoardTitle) =>
    callApi("/api/admin/committees/board", "POST", { userId, organ, title }),
  removeBoardPosition: (positionId: string) =>
    callApi("/api/admin/committees/board", "DELETE", { positionId }),
  updatePeriod: (fields: { name: string; starts_on: string; ends_on: string }) =>
    callApi("/api/admin/committees/period", "POST", fields),
};

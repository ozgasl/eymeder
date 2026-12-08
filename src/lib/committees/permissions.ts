// Komite modülünde "kim neyi yapabilir" kuralının tek kaynağı. Saf fonksiyonlar:
// hem client (menü, butonlar — yalnızca UX) hem sunucu (API route'ları — asıl
// zorlama) aynı kararı buradan alır. Okuma tarafının gerçek zorlaması RLS'te
// (supabase/migrations/20261204100000_committees_core.sql); buradaki
// canView kuralı oradaki can_view_committee() ile aynı kalmalı.
//
// Kullanıcı kararları (2026-12-04):
// - Komiteyi yalnızca üyeleri, aktif dönemin YK + DK kadrosu (asıl + yedek) ve
//   platform adminleri görür.
// - Üyeleri yalnızca komite başkanı ekler/çıkarır.
// - İçeriği başkan yönetir; YK başka komitelerde sadece okur.
// - Admin yapıyı yönetir (dönem, kurul kadrosu, komite tanımı, başkan atama) ve
//   (2026-12-08 kararı) tüm komitelerde içerik/üye yönetiminde başkanla aynı yetkiye sahiptir.

export type CommitteeRole = "baskan" | "uye";
export type BoardOrgan = "yonetim" | "denetim";
export type BoardTitle =
  | "baskan"
  | "baskan_yardimcisi"
  | "sekreter"
  | "sayman"
  | "asil_uye"
  | "yedek_uye";

export interface ActivityPeriod {
  id: string;
  name: string;
  starts_on: string;
  ends_on: string;
}

export interface BoardPosition {
  organ: BoardOrgan;
  title: BoardTitle;
}

export interface CommitteeMembership {
  committeeId: string;
  role: CommitteeRole;
}

export interface CommitteeAccess {
  period: ActivityPeriod | null;
  isAdmin: boolean;
  board: BoardPosition[];
  memberships: CommitteeMembership[];
  /** Yönetim Kurulu'nun kendi komitesi (committees.is_board_committee). */
  boardCommitteeIds: string[];
}

export interface CommitteePermissions {
  canView: boolean;
  isMember: boolean;
  isChair: boolean;
  isAdmin: boolean;
  canManageMembers: boolean;
  canManageContent: boolean;
}

export const NO_COMMITTEE_ACCESS: CommitteeAccess = {
  period: null,
  isAdmin: false,
  board: [],
  memberships: [],
  boardCommitteeIds: [],
};

const ORGANS: readonly BoardOrgan[] = ["yonetim", "denetim"];
const TITLES: readonly BoardTitle[] = [
  "baskan",
  "baskan_yardimcisi",
  "sekreter",
  "sayman",
  "asil_uye",
  "yedek_uye",
];
const ROLES: readonly CommitteeRole[] = ["baskan", "uye"];

export const isBoardOrgan = (v: unknown): v is BoardOrgan => ORGANS.includes(v as BoardOrgan);
export const isBoardTitle = (v: unknown): v is BoardTitle => TITLES.includes(v as BoardTitle);
export const isCommitteeRole = (v: unknown): v is CommitteeRole => ROLES.includes(v as CommitteeRole);

/**
 * my_committee_access() RPC'sinin jsonb çıktısını tipli hale getirir. Beklenmeyen
 * şekilde (migration uygulanmamış, null, bozuk satır) hiçbir yetki vermez —
 * yanlışlıkla "görebilir" demektense hiç göstermemek güvenli taraf.
 */
export function parseCommitteeAccess(raw: unknown): CommitteeAccess {
  if (!raw || typeof raw !== "object") return NO_COMMITTEE_ACCESS;
  const r = raw as Record<string, unknown>;

  const p = r.period as Record<string, unknown> | null | undefined;
  const period: ActivityPeriod | null =
    p && typeof p.id === "string"
      ? {
          id: p.id,
          name: String(p.name ?? ""),
          starts_on: String(p.starts_on ?? ""),
          ends_on: String(p.ends_on ?? ""),
        }
      : null;

  const board = (Array.isArray(r.board) ? r.board : [])
    .filter((b): b is BoardPosition => !!b && isBoardOrgan(b.organ) && isBoardTitle(b.title))
    .map((b) => ({ organ: b.organ, title: b.title }));

  const memberships = (Array.isArray(r.memberships) ? r.memberships : [])
    .filter((m) => !!m && typeof m.committee_id === "string" && isCommitteeRole(m.role))
    .map((m) => ({ committeeId: m.committee_id as string, role: m.role as CommitteeRole }));

  const boardCommitteeIds = (Array.isArray(r.board_committee_ids) ? r.board_committee_ids : []).filter(
    (id): id is string => typeof id === "string",
  );

  return { period, isAdmin: r.is_admin === true, board, memberships, boardCommitteeIds };
}

/** YK veya DK kadrosunda (asıl/yedek) olan ya da platform admini olan herkes. */
export function canViewAllCommittees(access: CommitteeAccess): boolean {
  if (access.isAdmin) return true;
  // Kurul görevi yalnızca aktif dönemle anlamlı; dönem yoksa kadro da yok sayılır.
  return access.period !== null && access.board.length > 0;
}

/**
 * YK asıl kadrosu: başkan, başkan yardımcıları, sekreter, sayman, asıl üye.
 * Yedek üyeler ve Denetim Kurulu hariç (kullanıcı kararı 2026-12-09).
 */
export function isBoardCoreMember(access: CommitteeAccess): boolean {
  return access.period !== null && access.board.some((b) => b.organ === "yonetim" && b.title !== "yedek_uye");
}

export function committeeRoleOf(access: CommitteeAccess, committeeId: string): CommitteeRole | null {
  if (!access.period) return null;
  return access.memberships.find((m) => m.committeeId === committeeId)?.role ?? null;
}

export function resolveCommitteePermissions(
  access: CommitteeAccess,
  committeeId: string,
): CommitteePermissions {
  const role = committeeRoleOf(access, committeeId);
  const isMember = role !== null;
  const isChair = role === "baskan";
  // YK asıl kadrosu, YK komitesinde içerik (toplantı, görev, faaliyet, proje,
  // hedef) girer; üye ekleme/çıkarma başkan ve adminde kalır.
  const isBoardEditor = access.boardCommitteeIds.includes(committeeId) && isBoardCoreMember(access);
  return {
    canView: isMember || canViewAllCommittees(access),
    isMember,
    isChair,
    isAdmin: access.isAdmin,
    // Admin her komitede başkanla aynı yazma yetkisine sahip (2026-12-08);
    // isChair yine yalnızca gerçek başkanı gösterir (rozet için).
    canManageMembers: isChair || access.isAdmin,
    canManageContent: isChair || access.isAdmin || isBoardEditor,
  };
}

/** Menüde "Komiteler" bağlantısını göstermek için (yalnızca UX). */
export function hasCommitteeModuleAccess(access: CommitteeAccess): boolean {
  return canViewAllCommittees(access) || (access.period !== null && access.memberships.length > 0);
}

export const COMMITTEE_ROLE_LABELS: Record<CommitteeRole, string> = {
  baskan: "Komite Başkanı",
  uye: "Üye",
};

export const BOARD_ORGAN_LABELS: Record<BoardOrgan, string> = {
  yonetim: "Yönetim Kurulu",
  denetim: "Denetim Kurulu",
};

export const BOARD_TITLE_LABELS: Record<BoardTitle, string> = {
  baskan: "Başkan",
  baskan_yardimcisi: "Başkan Yardımcısı",
  sekreter: "Sekreter",
  sayman: "Sayman",
  asil_uye: "Asıl Üye",
  yedek_uye: "Yedek Üye",
};

/** "YK Başkanı", "DK Yedek Üyesi" gibi kısa rozet metni. */
export function boardPositionLabel(position: BoardPosition): string {
  const organ = position.organ === "yonetim" ? "YK" : "DK";
  const title: Record<BoardTitle, string> = {
    baskan: "Başkanı",
    baskan_yardimcisi: "Başkan Yardımcısı",
    sekreter: "Sekreteri",
    sayman: "Saymanı",
    asil_uye: "Asıl Üyesi",
    yedek_uye: "Yedek Üyesi",
  };
  return `${organ} ${title[position.title]}`;
}

/** Kadro listesinde sıralama: önce YK sonra DK, unvan sırasına göre. */
export function compareBoardPositions(a: BoardPosition, b: BoardPosition): number {
  const organDiff = ORGANS.indexOf(a.organ) - ORGANS.indexOf(b.organ);
  if (organDiff !== 0) return organDiff;
  return TITLES.indexOf(a.title) - TITLES.indexOf(b.title);
}

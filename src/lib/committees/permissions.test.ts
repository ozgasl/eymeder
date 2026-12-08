import { describe, expect, it } from "vitest";
import {
  NO_COMMITTEE_ACCESS,
  boardPositionLabel,
  canViewAllCommittees,
  compareBoardPositions,
  hasCommitteeModuleAccess,
  parseCommitteeAccess,
  resolveCommitteePermissions,
  type CommitteeAccess,
} from "./permissions";

const PERIOD = { id: "p1", name: "2026–2028 Dönemi", starts_on: "2026-09-19", ends_on: "2028-09-19" };
const SPOR = "c-spor";
const KULTUR = "c-kultur";

const access = (over: Partial<CommitteeAccess>): CommitteeAccess => ({
  ...NO_COMMITTEE_ACCESS,
  period: PERIOD,
  ...over,
});

describe("parseCommitteeAccess", () => {
  it("reads the RPC payload", () => {
    const parsed = parseCommitteeAccess({
      period: PERIOD,
      is_admin: false,
      board: [{ organ: "yonetim", title: "baskan" }],
      memberships: [{ committee_id: SPOR, role: "baskan" }],
    });
    expect(parsed).toEqual({
      period: PERIOD,
      isAdmin: false,
      board: [{ organ: "yonetim", title: "baskan" }],
      memberships: [{ committeeId: SPOR, role: "baskan" }],
      boardCommitteeIds: [],
    });
  });

  it("grants nothing for missing or malformed input", () => {
    expect(parseCommitteeAccess(null)).toEqual(NO_COMMITTEE_ACCESS);
    expect(parseCommitteeAccess("oops")).toEqual(NO_COMMITTEE_ACCESS);
    const parsed = parseCommitteeAccess({
      period: null,
      is_admin: "true", // string, not boolean: not an admin
      board: [{ organ: "yonetim", title: "kral" }, null],
      memberships: [{ committee_id: SPOR, role: "sahip" }, { role: "uye" }],
    });
    expect(parsed).toEqual(NO_COMMITTEE_ACCESS);
  });
});

describe("resolveCommitteePermissions", () => {
  it("outsiders see nothing", () => {
    const p = resolveCommitteePermissions(access({}), SPOR);
    expect(p).toEqual({ canView: false, isMember: false, isChair: false, isAdmin: false, canManageMembers: false, canManageContent: false });
  });

  it("a member views only their own committee and manages nothing", () => {
    const a = access({ memberships: [{ committeeId: SPOR, role: "uye" }] });
    expect(resolveCommitteePermissions(a, SPOR)).toMatchObject({ canView: true, isMember: true, canManageMembers: false, canManageContent: false });
    expect(resolveCommitteePermissions(a, KULTUR).canView).toBe(false);
  });

  it("the chair manages members and content of their committee only", () => {
    const a = access({ memberships: [{ committeeId: SPOR, role: "baskan" }] });
    expect(resolveCommitteePermissions(a, SPOR)).toMatchObject({ isChair: true, canManageMembers: true, canManageContent: true });
    expect(resolveCommitteePermissions(a, KULTUR).canManageContent).toBe(false);
  });

  it("YK and DK members (substitutes too) view every committee but cannot write", () => {
    for (const board of [
      [{ organ: "yonetim" as const, title: "asil_uye" as const }],
      [{ organ: "yonetim" as const, title: "yedek_uye" as const }],
      [{ organ: "denetim" as const, title: "yedek_uye" as const }],
    ]) {
      const p = resolveCommitteePermissions(access({ board }), KULTUR);
      expect(p).toMatchObject({ canView: true, isMember: false, canManageMembers: false, canManageContent: false });
    }
  });

  it("a board member who chairs a committee writes there", () => {
    const a = access({
      board: [{ organ: "yonetim", title: "baskan" }],
      memberships: [{ committeeId: SPOR, role: "baskan" }],
      boardCommitteeIds: [],
    });
    expect(resolveCommitteePermissions(a, SPOR).canManageContent).toBe(true);
    expect(resolveCommitteePermissions(a, KULTUR)).toMatchObject({ canView: true, canManageContent: false });
  });

  it("an admin manages members and content of every committee without being its chair", () => {
    for (const id of [SPOR, KULTUR]) {
      const p = resolveCommitteePermissions(access({ isAdmin: true }), id);
      expect(p).toMatchObject({ canView: true, isChair: false, isAdmin: true, canManageMembers: true, canManageContent: true });
    }
  });

  it("without an active period, board seats and memberships grant nothing", () => {
    const a: CommitteeAccess = {
      period: null,
      isAdmin: false,
      board: [{ organ: "yonetim", title: "baskan" }],
      memberships: [{ committeeId: SPOR, role: "baskan" }],
      boardCommitteeIds: [],
    };
    expect(resolveCommitteePermissions(a, SPOR).canView).toBe(false);
    expect(canViewAllCommittees(a)).toBe(false);
    expect(hasCommitteeModuleAccess(a)).toBe(false);
  });
});

describe("hasCommitteeModuleAccess", () => {
  it("is true for members, board and admins, false otherwise", () => {
    expect(hasCommitteeModuleAccess(access({}))).toBe(false);
    expect(hasCommitteeModuleAccess(access({ memberships: [{ committeeId: SPOR, role: "uye" }] }))).toBe(true);
    expect(hasCommitteeModuleAccess(access({ board: [{ organ: "denetim", title: "asil_uye" }] }))).toBe(true);
    expect(hasCommitteeModuleAccess({ ...NO_COMMITTEE_ACCESS, isAdmin: true })).toBe(true);
  });
});

describe("board labels", () => {
  it("labels and orders positions YK first, by title", () => {
    expect(boardPositionLabel({ organ: "yonetim", title: "baskan" })).toBe("YK Başkanı");
    expect(boardPositionLabel({ organ: "denetim", title: "yedek_uye" })).toBe("DK Yedek Üyesi");
    const sorted = [
      { organ: "denetim" as const, title: "baskan" as const },
      { organ: "yonetim" as const, title: "yedek_uye" as const },
      { organ: "yonetim" as const, title: "baskan" as const },
    ].sort(compareBoardPositions);
    expect(sorted.map(boardPositionLabel)).toEqual(["YK Başkanı", "YK Yedek Üyesi", "DK Başkanı"]);
  });
});

describe("YK asıl kadrosu ve YK komitesi", () => {
  const YK = "c-yk";
  const withBoard = (title: "baskan" | "baskan_yardimcisi" | "sekreter" | "sayman" | "asil_uye" | "yedek_uye", organ: "yonetim" | "denetim" = "yonetim") =>
    access({ board: [{ organ, title }], boardCommitteeIds: [YK], memberships: [{ committeeId: YK, role: "uye" }] });

  it("başkan, yardımcı, sekreter, sayman ve asıl üye YK komitesine içerik girer", () => {
    for (const t of ["baskan", "baskan_yardimcisi", "sekreter", "sayman", "asil_uye"] as const) {
      expect(resolveCommitteePermissions(withBoard(t), YK)).toMatchObject({ canManageContent: true, canManageMembers: false, isChair: false });
    }
  });

  it("yedek üyeler ve Denetim Kurulu giremez", () => {
    expect(resolveCommitteePermissions(withBoard("yedek_uye"), YK).canManageContent).toBe(false);
    expect(resolveCommitteePermissions(withBoard("baskan", "denetim"), YK).canManageContent).toBe(false);
  });

  it("yetki yalnızca YK komitesinde geçerli", () => {
    expect(resolveCommitteePermissions(withBoard("baskan"), SPOR).canManageContent).toBe(false);
  });

  it("aktif dönem yoksa yetki yok", () => {
    expect(resolveCommitteePermissions({ ...withBoard("baskan"), period: null }, YK).canManageContent).toBe(false);
  });

  it("RPC'den board_committee_ids okunur", () => {
    expect(parseCommitteeAccess({ period: PERIOD, board_committee_ids: [YK, 5, null] }).boardCommitteeIds).toEqual([YK]);
  });
});

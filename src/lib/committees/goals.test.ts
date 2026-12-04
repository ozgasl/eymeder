import { describe, expect, it } from "vitest";
import { auditDiff, auditSummary, changedFieldsText, describeAudit } from "./audit";
import { buildDigests, reminderNotifications, type DigestMeeting, type DigestTask } from "./digest";
import { absoluteUrl, dailyDigestEmail, meetingInviteEmail, taskAssignedEmail } from "./emails";
import {
  goalMatches,
  goalProgress,
  isCurrentGoalYear,
  overallGoalPercent,
  periodGoalYears,
  type GoalActivityLike,
  type GoalLike,
} from "./goals";
import { committeeStats } from "./report";

const goal = (over: Partial<GoalLike> = {}): GoalLike => ({
  id: "g1",
  activity_kind: "organizasyon_buyuk",
  year_starts_on: "2026-09-19",
  year_ends_on: "2027-09-18",
  target_count: 4,
  ...over,
});

const activity = (over: Partial<GoalActivityLike> = {}): GoalActivityLike => ({
  goal_id: null,
  kind: "organizasyon_buyuk",
  status: "gerceklesti",
  starts_at: "2026-12-10T16:00:00Z",
  ...over,
});

describe("goalMatches", () => {
  it("counts unlinked activities of the same kind within the goal year", () => {
    expect(goalMatches(goal(), activity())).toBe(true);
    expect(goalMatches(goal(), activity({ kind: "organizasyon_kucuk" }))).toBe(false);
    expect(goalMatches(goal(), activity({ starts_at: "2027-10-01T10:00:00Z" }))).toBe(false);
  });

  it("uses the Istanbul day at the year boundary", () => {
    // 2026-09-18 22:00 UTC is already 19 Sep in Istanbul: inside the year.
    expect(goalMatches(goal(), activity({ starts_at: "2026-09-18T22:00:00Z" }))).toBe(true);
    expect(goalMatches(goal(), activity({ starts_at: "2026-09-18T20:00:00Z" }))).toBe(false);
  });

  it("an explicit link wins over kind matching", () => {
    expect(goalMatches(goal(), activity({ goal_id: "g1", kind: "diger" }))).toBe(true);
    expect(goalMatches(goal(), activity({ goal_id: "other" }))).toBe(false);
  });

  it("a goal without a kind only counts linked activities", () => {
    expect(goalMatches(goal({ activity_kind: null }), activity())).toBe(false);
    expect(goalMatches(goal({ activity_kind: null }), activity({ goal_id: "g1" }))).toBe(true);
  });
});

describe("goalProgress", () => {
  it("counts done and planned, ignores cancelled, caps the percent", () => {
    const list = [
      activity(),
      activity(),
      activity({ status: "planlandi" }),
      activity({ status: "iptal" }),
    ];
    expect(goalProgress(goal(), list)).toEqual({ done: 2, planned: 1, target: 4, percent: 50 });
    const many = Array.from({ length: 6 }, () => activity());
    expect(goalProgress(goal(), many).percent).toBe(100);
  });

  it("overall percent does not let one surplus cover another goal", () => {
    expect(
      overallGoalPercent([
        { done: 6, planned: 0, target: 4, percent: 100 },
        { done: 0, planned: 0, target: 4, percent: 0 },
      ]),
    ).toBe(50);
    expect(overallGoalPercent([])).toBeNull();
  });
});

describe("goal years", () => {
  it("splits the 2026–2028 period into two years", () => {
    expect(periodGoalYears({ starts_on: "2026-09-19", ends_on: "2028-09-19" })).toEqual([
      { starts_on: "2026-09-19", ends_on: "2027-09-18" },
      { starts_on: "2027-09-19", ends_on: "2028-09-19" },
    ]);
  });

  it("a short period is a single year", () => {
    expect(periodGoalYears({ starts_on: "2026-01-01", ends_on: "2026-06-30" })).toEqual([
      { starts_on: "2026-01-01", ends_on: "2026-06-30" },
    ]);
  });

  it("knows the current year", () => {
    expect(isCurrentGoalYear(goal(), "2026-12-04")).toBe(true);
    expect(isCurrentGoalYear(goal(), "2027-09-19")).toBe(false);
  });
});

describe("auditDiff", () => {
  it("returns only changed fields that were sent", () => {
    const before = { title: "A", due_on: "2026-12-10", status: "yapilacak", project_id: null };
    expect(auditDiff(before, { title: "B", due_on: "2026-12-10" }, ["title", "due_on", "status"])).toEqual({
      title: ["A", "B"],
    });
    expect(auditDiff(before, { title: "A" }, ["title"])).toBeNull();
    // undefined and null are the same "empty"
    expect(auditDiff(before, { project_id: undefined }, ["project_id"])).toBeNull();
  });

  it("compares arrays by value", () => {
    expect(auditDiff({ a: ["x", "y"] }, { a: ["x", "y"] }, ["a"])).toBeNull();
    expect(auditDiff({ a: ["x"] }, { a: ["x", "y"] }, ["a"])).toEqual({ a: [["x"], ["x", "y"]] });
  });

  it("describes entries and trims summaries", () => {
    expect(describeAudit({ entity: "gorev", action: "olusturdu", summary: "Saha kirala" })).toBe(
      "Görev oluşturdu: Saha kirala",
    );
    expect(auditSummary("  a\n  b ")).toBe("a b");
    expect(changedFieldsText({ title: ["a", "b"], due_on: [null, "2026-12-10"], kaynak: [null, "x"] })).toBe(
      "başlık, son tarih",
    );
    expect(changedFieldsText(null)).toBeNull();
    expect(auditSummary("x".repeat(600))).toHaveLength(500);
  });
});

const dtask = (over: Partial<DigestTask>): DigestTask => ({
  id: "t",
  title: "Görev",
  status: "yapilacak",
  due_on: null,
  committee: { name: "Spor", slug: "spor" },
  assigneeIds: ["u1"],
  ...over,
});

describe("reminders", () => {
  const today = "2026-12-04";

  it("notifies once: the day before the due date and the first overdue day", () => {
    const tasks = [
      dtask({ id: "tomorrow", due_on: "2026-12-05", assigneeIds: ["u1", "u2", "u1"] }),
      dtask({ id: "yesterday", due_on: "2026-12-03" }),
      dtask({ id: "long-overdue", due_on: "2026-11-20" }),
      dtask({ id: "today", due_on: "2026-12-04" }),
      dtask({ id: "done", due_on: "2026-12-05", status: "tamamlandi" }),
    ];
    const n = reminderNotifications(tasks, today).map((r) => `${r.userId}:${r.type}:${r.task.id}`);
    expect(n).toEqual([
      "u1:gorev_yaklasiyor:tomorrow",
      "u2:gorev_yaklasiyor:tomorrow",
      "u1:gorev_gecikti:yesterday",
    ]);
  });

  it("builds one digest per person, skipping people with nothing", () => {
    const tasks = [
      dtask({ id: "a", title: "B", due_on: "2026-12-07", assigneeIds: ["u1"] }),
      dtask({ id: "b", title: "A", due_on: "2026-12-04", assigneeIds: ["u1"] }),
      dtask({ id: "c", due_on: "2026-12-08", assigneeIds: ["u2"] }),
      dtask({ id: "d", due_on: "2026-11-01", assigneeIds: ["u2"] }),
      dtask({ id: "e", due_on: null, assigneeIds: ["u3"] }),
    ];
    const meetings: DigestMeeting[] = [
      {
        id: "m",
        title: "Toplantı",
        starts_at: "2026-12-05T16:00:00Z",
        ends_at: null,
        all_day: false,
        committee: { name: "Spor" },
        attendeeIds: ["u3"],
      },
      {
        id: "late",
        title: "Sonra",
        starts_at: "2026-12-06T16:00:00Z",
        ends_at: null,
        all_day: false,
        committee: { name: "Spor" },
        attendeeIds: ["u4"],
      },
    ];
    const d = buildDigests(tasks, meetings, today);
    expect([...d.keys()].sort()).toEqual(["u1", "u2", "u3"]);
    expect(d.get("u1")?.dueSoon.map((t) => t.id)).toEqual(["b", "a"]);
    expect(d.get("u2")?.overdue.map((t) => t.id)).toEqual(["d"]);
    expect(d.get("u2")?.dueSoon).toEqual([]);
    expect(d.get("u3")?.meetingsTomorrow.map((m) => m.id)).toEqual(["m"]);
  });
});

describe("emails", () => {
  it("builds absolute links", () => {
    expect(absoluteUrl("/komiteler", "https://x.test/")).toBe("https://x.test/komiteler");
  });

  it("task and meeting emails carry the essentials", () => {
    const t = taskAssignedEmail({ taskTitle: "Saha kirala", committeeName: "Spor", dueOn: "2026-12-10", url: "https://x/y" });
    expect(t.subject).toBe("Yeni görev: Saha kirala");
    expect(t.text).toContain("Son tarih: 10 Aralık 2026");
    const m = meetingInviteEmail({
      title: "Aylık toplantı",
      committeeName: "Spor",
      activity: { starts_at: "2026-12-10T16:00:00Z", ends_at: "2026-12-10T18:00:00Z", all_day: false },
      location: null,
      onlineUrl: "https://meet.example/abc",
      url: "https://x/m",
    });
    expect(m.text).toContain("19:00–21:00");
    expect(m.text).toContain("Çevrim içi: https://meet.example/abc");
    expect(m.text).not.toContain("Yer:");
  });

  it("digest subject counts what is in it", () => {
    const e = dailyDigestEmail({
      today: "2026-12-04",
      baseUrl: "https://x.test",
      digest: {
        overdue: [dtask({ title: "Eski", due_on: "2026-12-01" })],
        dueSoon: [dtask({ title: "Yarınki", due_on: "2026-12-05" })],
        meetingsTomorrow: [],
      },
    });
    expect(e.subject).toBe("Komite özeti: 1 gecikmiş görev, 1 yaklaşan görev");
    expect(e.text).toContain("Eski — Spor (son tarih 1 Aralık 2026, 3 gün gecikti)");
    expect(e.text).toContain("Yarınki — Spor (son tarih 5 Aralık 2026, yarın)");
    expect(e.text).not.toContain("TOPLANTILAR");
    expect(e.text).toContain("https://x.test/komiteler/islerim");
  });
});

describe("committeeStats", () => {
  it("summarises one committee", () => {
    const act = (over: Record<string, unknown>) => ({
      id: "a",
      committee_id: "c1",
      goal_id: null,
      kind: "toplanti" as const,
      status: "gerceklesti" as const,
      title: "T",
      starts_at: "2026-12-01T16:00:00Z",
      ends_at: null,
      all_day: false,
      ...over,
    });
    const stats = committeeStats(
      "c1",
      {
        goals: [{ ...goal({ id: "g1" }), committee_id: "c1" }, { ...goal({ id: "g2" }), committee_id: "c2" }],
        activities: [
          act({ id: "m1" }),
          act({ id: "m-old", starts_at: "2026-10-01T16:00:00Z" }),
          act({ id: "m-cancel", status: "iptal" }),
          act({ id: "org", kind: "organizasyon_buyuk" }),
          act({ id: "next", status: "planlandi", starts_at: "2026-12-20T16:00:00Z" }),
          act({ id: "later", status: "planlandi", starts_at: "2027-01-20T16:00:00Z" }),
          act({ id: "other", committee_id: "c2" }),
        ],
        tasks: [
          { committee_id: "c1", status: "yapilacak", due_on: "2026-12-01" },
          { committee_id: "c1", status: "devam", due_on: null },
          { committee_id: "c1", status: "tamamlandi", due_on: "2026-11-01" },
          { committee_id: "c2", status: "yapilacak", due_on: "2026-11-01" },
        ],
      },
      "2026-12-04",
    );
    expect(stats).toMatchObject({
      goalPercent: 25,
      openTasks: 2,
      overdueTasks: 1,
      doneTasks: 1,
      meetingsLast30: 1,
      realizedActivities: 3,
    });
    expect(stats.nextActivity?.id).toBe("next");
  });
});

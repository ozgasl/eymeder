import { describe, expect, it } from "vitest";
import {
  canChangeTaskStatus,
  compareTasks,
  daysBetween,
  diffAssignees,
  dueLabel,
  groupMyTasks,
  invalidAssignees,
  isOverdue,
  myTaskBucket,
  nextCompletedAt,
  projectProgress,
  todayInIstanbul,
  type TaskLike,
} from "./tasks";

const task = (over: Partial<TaskLike>): TaskLike => ({
  status: "yapilacak",
  priority: "normal",
  due_on: null,
  title: "Görev",
  ...over,
});

describe("todayInIstanbul", () => {
  it("uses the Istanbul day, not UTC", () => {
    // 22:30 UTC on 4 Dec is already 01:30 on 5 Dec in Istanbul (UTC+3).
    expect(todayInIstanbul(new Date("2026-12-04T22:30:00Z"))).toBe("2026-12-05");
    expect(todayInIstanbul(new Date("2026-12-04T20:59:00Z"))).toBe("2026-12-04");
  });
});

describe("daysBetween / dueLabel / isOverdue", () => {
  const today = "2026-12-04";
  it("counts calendar days across month and year ends", () => {
    expect(daysBetween("2026-12-30", "2027-01-02")).toBe(3);
    expect(daysBetween("2027-03-27", "2027-03-29")).toBe(2);
  });
  it("labels due dates relative to today", () => {
    expect(dueLabel(null, today)).toBeNull();
    expect(dueLabel("2026-12-01", today)).toBe("3 gün gecikti");
    expect(dueLabel("2026-12-04", today)).toBe("Bugün");
    expect(dueLabel("2026-12-05", today)).toBe("Yarın");
    expect(dueLabel("2026-12-10", today)).toBe("6 gün kaldı");
  });
  it("only open tasks past their due date are overdue", () => {
    expect(isOverdue({ status: "devam", due_on: "2026-12-03" }, today)).toBe(true);
    expect(isOverdue({ status: "tamamlandi", due_on: "2026-12-03" }, today)).toBe(false);
    expect(isOverdue({ status: "devam", due_on: "2026-12-04" }, today)).toBe(false);
    expect(isOverdue({ status: "devam", due_on: null }, today)).toBe(false);
  });
});

describe("compareTasks", () => {
  it("orders by due date (undated last), then priority, then title", () => {
    const list = [
      task({ title: "C", due_on: null, priority: "yuksek" }),
      task({ title: "B", due_on: "2026-12-10", priority: "dusuk" }),
      task({ title: "A", due_on: "2026-12-10", priority: "yuksek" }),
      task({ title: "Ç", due_on: "2026-12-05" }),
    ].sort(compareTasks);
    expect(list.map((t) => t.title)).toEqual(["Ç", "A", "B", "C"]);
  });
});

describe("myTaskBucket / groupMyTasks", () => {
  const today = "2026-12-04";
  it("buckets by due date", () => {
    expect(myTaskBucket({ status: "devam", due_on: "2026-12-01" }, today)).toBe("gecikmis");
    expect(myTaskBucket({ status: "devam", due_on: "2026-12-04" }, today)).toBe("bugun");
    expect(myTaskBucket({ status: "devam", due_on: "2026-12-11" }, today)).toBe("bu_hafta");
    expect(myTaskBucket({ status: "devam", due_on: "2026-12-12" }, today)).toBe("sonra");
    expect(myTaskBucket({ status: "devam", due_on: null }, today)).toBe("tarihsiz");
    expect(myTaskBucket({ status: "tamamlandi", due_on: "2026-12-01" }, today)).toBe("tamamlandi");
  });
  it("groups in fixed order and drops empty buckets", () => {
    const groups = groupMyTasks(
      [
        task({ title: "sonra", due_on: "2027-01-10" }),
        task({ title: "gecikmiş", due_on: "2026-11-30" }),
        task({ title: "bitti", status: "tamamlandi" }),
      ],
      today,
    );
    expect(groups.map((g) => g.bucket)).toEqual(["gecikmis", "sonra", "tamamlandi"]);
  });
});

describe("projectProgress", () => {
  it("is 0% for an empty project and rounds otherwise", () => {
    expect(projectProgress([])).toEqual({ done: 0, total: 0, percent: 0 });
    expect(projectProgress([{ status: "tamamlandi" }, { status: "devam" }, { status: "yapilacak" }])).toEqual({
      done: 1,
      total: 3,
      percent: 33,
    });
  });
});

describe("assignees", () => {
  it("diffs added and removed assignees", () => {
    expect(diffAssignees(["a", "b"], ["b", "c", "c"])).toEqual({ added: ["c"], removed: ["a"] });
  });
  it("rejects assignees who are not committee members", () => {
    expect(invalidAssignees(["a", "x", "x"], new Set(["a", "b"]))).toEqual(["x"]);
    expect(invalidAssignees([], new Set())).toEqual([]);
  });
});

describe("canChangeTaskStatus", () => {
  it("lets the chair change any task and members only their own", () => {
    expect(canChangeTaskStatus({ isChair: true, userId: "u", assigneeIds: [] })).toBe(true);
    expect(canChangeTaskStatus({ isChair: false, userId: "u", assigneeIds: ["u", "v"] })).toBe(true);
    expect(canChangeTaskStatus({ isChair: false, userId: "u", assigneeIds: ["v"] })).toBe(false);
  });
});

describe("nextCompletedAt", () => {
  const now = new Date("2026-12-04T10:00:00Z");
  it("stamps on completion, keeps an existing stamp, clears on reopening", () => {
    expect(nextCompletedAt({ status: "devam", completed_at: null }, "tamamlandi", now)).toBe(now.toISOString());
    expect(nextCompletedAt({ status: "tamamlandi", completed_at: "2026-12-01T00:00:00.000Z" }, "tamamlandi", now)).toBe(
      "2026-12-01T00:00:00.000Z",
    );
    expect(nextCompletedAt({ status: "tamamlandi", completed_at: "2026-12-01T00:00:00.000Z" }, "devam", now)).toBeNull();
  });
});

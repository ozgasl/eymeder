import { addDays, istanbulDate, type ActivityKind, type ActivityStatus } from "./calendar";
import { goalProgress, overallGoalPercent, type GoalLike } from "./goals";
import { isOverdue, type TaskStatus } from "./tasks";

// Komite özet sayıları: /komiteler kartları, YK paneli ve dönem raporu aynı
// hesabı kullanır.

export interface StatsActivity {
  id: string;
  committee_id: string;
  goal_id: string | null;
  kind: ActivityKind;
  status: ActivityStatus;
  title: string;
  starts_at: string;
  ends_at: string | null;
  all_day: boolean;
}

export interface StatsTask {
  committee_id: string;
  status: TaskStatus;
  due_on: string | null;
}

export interface StatsGoal extends GoalLike {
  committee_id: string;
}

export interface CommitteeStats {
  goalPercent: number | null;
  openTasks: number;
  overdueTasks: number;
  doneTasks: number;
  /** Son 30 günde (bugün dahil) yapılmış ya da yapılması planlanmış, iptal olmayan toplantılar. */
  meetingsLast30: number;
  realizedActivities: number;
  nextActivity: StatsActivity | null;
}

export function committeeStats(
  committeeId: string,
  data: { goals: StatsGoal[]; activities: StatsActivity[]; tasks: StatsTask[] },
  today: string,
): CommitteeStats {
  const activities = data.activities.filter((a) => a.committee_id === committeeId);
  const tasks = data.tasks.filter((t) => t.committee_id === committeeId);
  const goals = data.goals.filter((g) => g.committee_id === committeeId);

  const since = addDays(today, -29);
  let meetingsLast30 = 0;
  let realizedActivities = 0;
  let nextActivity: StatsActivity | null = null;
  for (const a of activities) {
    const day = istanbulDate(a.starts_at);
    if (a.status === "gerceklesti") realizedActivities += 1;
    if (a.kind === "toplanti" && a.status !== "iptal" && day >= since && day <= today) meetingsLast30 += 1;
    if (a.status === "planlandi" && day >= today && (!nextActivity || a.starts_at < nextActivity.starts_at)) {
      nextActivity = a;
    }
  }

  return {
    goalPercent: overallGoalPercent(goals.map((g) => goalProgress(g, activities))),
    openTasks: tasks.filter((t) => t.status !== "tamamlandi").length,
    overdueTasks: tasks.filter((t) => isOverdue(t, today)).length,
    doneTasks: tasks.filter((t) => t.status === "tamamlandi").length,
    meetingsLast30,
    realizedActivities,
    nextActivity,
  };
}

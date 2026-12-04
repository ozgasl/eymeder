import { addDays, istanbulDate, type ActivityKind, type ActivityStatus } from "./calendar";

// Yıllık hedeflerin ilerlemesi. Sayaç saklanmaz; "gerçekleşti" faaliyetlerden
// hesaplanır. Bir faaliyet:
//   * goal_id ile bir hedefe bağlıysa yalnızca o hedefe sayılır;
//   * bağlı değilse, türü hedefin türüyle aynı ve hedef yılı içinde başlamışsa
//     o türdeki her hedefe sayılır (activity_kind boş hedefler yalnızca
//     bağlanan faaliyetleri sayar).

export interface GoalLike {
  id: string;
  activity_kind: ActivityKind | null;
  year_starts_on: string;
  year_ends_on: string;
  target_count: number;
}

export interface GoalActivityLike {
  goal_id: string | null;
  kind: ActivityKind;
  status: ActivityStatus;
  starts_at: string;
}

export interface GoalProgress {
  done: number;
  planned: number;
  target: number;
  /** 0–100, hedef aşılınca 100'de kalır. */
  percent: number;
}

/** Faaliyet bu hedefe sayılır mı (durumdan bağımsız). */
export function goalMatches(goal: GoalLike, activity: GoalActivityLike): boolean {
  if (activity.goal_id) return activity.goal_id === goal.id;
  if (!goal.activity_kind || activity.kind !== goal.activity_kind) return false;
  const day = istanbulDate(activity.starts_at);
  return day >= goal.year_starts_on && day <= goal.year_ends_on;
}

export function goalProgress(goal: GoalLike, activities: GoalActivityLike[]): GoalProgress {
  let done = 0;
  let planned = 0;
  for (const a of activities) {
    if (!goalMatches(goal, a)) continue;
    if (a.status === "gerceklesti") done += 1;
    else if (a.status === "planlandi") planned += 1;
  }
  const target = Math.max(1, goal.target_count);
  return { done, planned, target, percent: Math.min(100, Math.round((done / target) * 100)) };
}

export function goalProgressMap<G extends GoalLike>(goals: G[], activities: GoalActivityLike[]): Map<string, GoalProgress> {
  return new Map(goals.map((g) => [g.id, goalProgress(g, activities)]));
}

/**
 * Komitenin toplam hedef ilerlemesi: her hedef en çok kendi hedefi kadar katkı
 * yapar (biri aşılınca diğerinin eksiğini kapatmaz). Hedef yoksa null.
 */
export function overallGoalPercent(progress: Iterable<GoalProgress>): number | null {
  let done = 0;
  let target = 0;
  for (const p of progress) {
    done += Math.min(p.done, p.target);
    target += p.target;
  }
  return target === 0 ? null : Math.round((done / target) * 100);
}

/** Bugün hedef yılının içinde mi? */
export function isCurrentGoalYear(goal: Pick<GoalLike, "year_starts_on" | "year_ends_on">, today: string): boolean {
  return today >= goal.year_starts_on && today <= goal.year_ends_on;
}

/**
 * Dönemin hedef yılları: dönem başından itibaren birer yıl; son yıl dönem
 * sonunda biter. 2026-09-19 → 2028-09-19 için
 * [2026-09-19..2027-09-18], [2027-09-19..2028-09-19].
 */
export function periodGoalYears(period: { starts_on: string; ends_on: string }): { starts_on: string; ends_on: string }[] {
  const years: { starts_on: string; ends_on: string }[] = [];
  let start = period.starts_on;
  for (let i = 0; i < 10 && start <= period.ends_on; i += 1) {
    const [y, m, d] = start.split("-").map(Number);
    const next = `${String(y + 1).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const end = addDays(next, -1);
    // Son yılın birkaç günlük artığı ayrı yıl olmaz, önceki yıla eklenir.
    if (end >= period.ends_on || addDays(end, 31) > period.ends_on) {
      years.push({ starts_on: start, ends_on: period.ends_on });
      break;
    }
    years.push({ starts_on: start, ends_on: end });
    start = next;
  }
  return years;
}

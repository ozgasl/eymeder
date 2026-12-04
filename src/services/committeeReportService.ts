import { supabase } from "@/integrations/supabase/client";
import { callApi } from "@/services/committeeService";
import type { ActivityKind } from "@/lib/committees/calendar";
import type { AuditDiff } from "@/lib/committees/audit";
import type { StatsActivity, StatsGoal } from "@/lib/committees/report";
import type { TaskStatus } from "@/lib/committees/tasks";

// Hedefler, değişiklik geçmişi ve dönem özetleri (YK paneli, dönem raporu,
// /komiteler kartları). Okuma client'tan RLS ile: herkes yalnızca görebildiği
// komitelerin kayıtlarını alır. Yazma /api/committees/goals'tan.

export interface CommitteeGoal extends StatsGoal {
  title: string;
  description: string | null;
  sort_order: number;
}

export interface GoalInput {
  title: string;
  description: string | null;
  targetCount: number;
  activityKind: ActivityKind | null;
  yearStartsOn: string;
  yearEndsOn: string;
}

export interface PeriodTask {
  id: string;
  committee_id: string;
  project_id: string | null;
  title: string;
  status: TaskStatus;
  due_on: string | null;
  assignee_ids: string[];
}

export interface PeriodProject {
  id: string;
  committee_id: string;
  title: string;
  status: string;
  owner_id: string | null;
  starts_on: string | null;
  ends_on: string | null;
}

export interface AuditEntryRow {
  id: number;
  committee_id: string;
  actor_id: string | null;
  entity: string;
  action: string;
  summary: string;
  diff: AuditDiff | null;
  created_at: string;
  actor: { full_name: string | null } | null;
  committee: { name: string; slug: string; color: string } | null;
}

const GOAL_COLUMNS =
  "id, committee_id, title, description, target_count, activity_kind, year_starts_on, year_ends_on, sort_order";
const STATS_ACTIVITY_COLUMNS = "id, committee_id, goal_id, kind, status, title, starts_at, ends_at, all_day";
const AUDIT_COLUMNS =
  "id, committee_id, actor_id, entity, action, summary, diff, created_at, actor:member_profiles!committee_audit_log_actor_id_fkey(full_name), committee:committees(name, slug, color)";

const sortGoals = (a: CommitteeGoal, b: CommitteeGoal) =>
  a.year_starts_on.localeCompare(b.year_starts_on) || a.sort_order - b.sort_order || a.title.localeCompare(b.title, "tr");

export const committeeReportService = {
  /** Dönemin hedefleri; committeeId verilirse yalnızca o komitenin. */
  async listGoals(periodId: string, committeeId?: string): Promise<CommitteeGoal[]> {
    let query = supabase.from("committee_goals").select(GOAL_COLUMNS).eq("period_id", periodId);
    if (committeeId) query = query.eq("committee_id", committeeId);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return ((data ?? []) as CommitteeGoal[]).sort(sortGoals);
  },

  /** Hedef ilerlemesi ve sayılar için hafif faaliyet listesi. */
  async listStatsActivities(periodId: string, committeeId?: string): Promise<StatsActivity[]> {
    let query = supabase.from("committee_activities").select(STATS_ACTIVITY_COLUMNS).eq("period_id", periodId);
    if (committeeId) query = query.eq("committee_id", committeeId);
    const { data, error } = await query.order("starts_at", { ascending: true });
    if (error) throw new Error(error.message);
    return (data ?? []) as StatsActivity[];
  },

  async listPeriodTasks(periodId: string): Promise<PeriodTask[]> {
    const { data, error } = await supabase
      .from("committee_tasks")
      .select("id, committee_id, project_id, title, status, due_on, assignees:committee_task_assignees(user_id)")
      .eq("period_id", periodId);
    if (error) throw new Error(error.message);
    return (data ?? []).map(({ assignees, ...t }) => ({
      ...t,
      status: t.status as TaskStatus,
      assignee_ids: (assignees ?? []).map((a) => a.user_id),
    }));
  },

  async listPeriodProjects(periodId: string): Promise<PeriodProject[]> {
    const { data, error } = await supabase
      .from("committee_projects")
      .select("id, committee_id, title, status, owner_id, starts_on, ends_on")
      .eq("period_id", periodId)
      .order("created_at", { ascending: true });
    if (error) throw new Error(error.message);
    return data ?? [];
  },

  /** Son değişiklikler; committeeId verilmezse görebildiğim tüm komitelerden. */
  async listAudit(options: { committeeId?: string; limit?: number; since?: string } = {}): Promise<AuditEntryRow[]> {
    let query = supabase.from("committee_audit_log").select(AUDIT_COLUMNS);
    if (options.committeeId) query = query.eq("committee_id", options.committeeId);
    if (options.since) query = query.gte("created_at", options.since);
    const { data, error } = await query.order("created_at", { ascending: false }).limit(options.limit ?? 30);
    if (error) throw new Error(error.message);
    return (data ?? []) as unknown as AuditEntryRow[];
  },

  createGoal: (committeeId: string, input: GoalInput) =>
    callApi("/api/committees/goals", "POST", { committeeId, ...input }),
  updateGoal: (goalId: string, input: Partial<GoalInput>) =>
    callApi("/api/committees/goals", "PATCH", { goalId, ...input }),
  deleteGoal: (goalId: string) => callApi("/api/committees/goals", "DELETE", { goalId }),
};

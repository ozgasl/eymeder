import { supabase } from "@/integrations/supabase/client";
import { callApi } from "@/services/committeeService";
import type { ProjectStatus, TaskPriority, TaskStatus } from "@/lib/committees/tasks";

// Komite projeleri ve görevleri. Okuma client'tan RLS ile (yalnızca görülebilen
// komitelerin kayıtları döner), yazma /api/committees/** route'larından.
// Kişi adları için ayrıca sorgu yok: sorumlular ve proje sahibi komite üyesi
// olmak zorunda, dolayısıyla sayfadaki üye listesinden eşlenir.

export interface CommitteeProject {
  id: string;
  committee_id: string;
  title: string;
  description: string | null;
  owner_id: string | null;
  status: ProjectStatus;
  starts_on: string | null;
  ends_on: string | null;
  created_at: string;
}

export interface CommitteeTask {
  id: string;
  committee_id: string;
  project_id: string | null;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  starts_on: string | null;
  due_on: string | null;
  completed_at: string | null;
  created_at: string;
  assignee_ids: string[];
  /** Yalnızca komite görev listesinde dolu (Faz 5b). */
  comment_count?: number;
  attachment_count?: number;
}

export interface MyCommitteeTask extends CommitteeTask {
  committee: { slug: string; name: string; color: string } | null;
  project: { title: string } | null;
}

export interface ProjectInput {
  title: string;
  description: string | null;
  ownerId: string | null;
  status: ProjectStatus;
  startsOn: string | null;
  endsOn: string | null;
}

export interface TaskInput {
  projectId: string | null;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  startsOn: string | null;
  dueOn: string | null;
  assigneeIds: string[];
}

const PROJECT_COLUMNS = "id, committee_id, title, description, owner_id, status, starts_on, ends_on, created_at";
export const TASK_COLUMNS =
  "id, committee_id, project_id, title, description, status, priority, starts_on, due_on, completed_at, created_at";

type CountEmbed = { count: number }[] | null | undefined;
export type TaskRow = Omit<CommitteeTask, "assignee_ids" | "comment_count" | "attachment_count"> & {
  assignees: { user_id: string }[] | null;
  comments?: CountEmbed;
  files?: CountEmbed;
};

export const toTask = <T extends TaskRow>({ assignees, comments, files, ...rest }: T) => ({
  ...rest,
  assignee_ids: (assignees ?? []).map((a) => a.user_id),
  ...(comments !== undefined ? { comment_count: comments?.[0]?.count ?? 0 } : {}),
  ...(files !== undefined ? { attachment_count: files?.[0]?.count ?? 0 } : {}),
});

export const committeeWorkService = {
  async listProjects(committeeId: string, periodId: string): Promise<CommitteeProject[]> {
    const { data, error } = await supabase
      .from("committee_projects")
      .select(PROJECT_COLUMNS)
      .eq("committee_id", committeeId)
      .eq("period_id", periodId)
      .order("created_at", { ascending: true });
    if (error) throw new Error(error.message);
    return (data ?? []) as CommitteeProject[];
  },

  async listTasks(committeeId: string, periodId: string): Promise<CommitteeTask[]> {
    const { data, error } = await supabase
      .from("committee_tasks")
      .select(
        `${TASK_COLUMNS}, assignees:committee_task_assignees(user_id), comments:committee_task_comments(count), files:committee_task_attachments(count)`,
      )
      .eq("committee_id", committeeId)
      .eq("period_id", periodId);
    if (error) throw new Error(error.message);
    return ((data ?? []) as unknown as TaskRow[]).map(toTask);
  },

  /** "İşlerim": aktif dönemde bana atanmış görevler, tüm komitelerden. */
  async listMyTasks(userId: string, periodId: string): Promise<MyCommitteeTask[]> {
    const { data, error } = await supabase
      .from("committee_tasks")
      .select(
        `${TASK_COLUMNS}, assignees:committee_task_assignees!inner(user_id), committee:committees(slug, name, color), project:committee_projects(title)`,
      )
      .eq("period_id", periodId)
      .eq("assignees.user_id", userId);
    if (error) throw new Error(error.message);
    type Row = TaskRow & Pick<MyCommitteeTask, "committee" | "project">;
    return ((data ?? []) as unknown as Row[]).map((row) => toTask(row) as MyCommitteeTask);
  },

  createProject: (committeeId: string, input: ProjectInput) =>
    callApi("/api/committees/projects", "POST", { committeeId, ...input }),
  updateProject: (projectId: string, input: Partial<ProjectInput>) =>
    callApi("/api/committees/projects", "PATCH", { projectId, ...input }),
  deleteProject: (projectId: string) => callApi("/api/committees/projects", "DELETE", { projectId }),

  createTask: (committeeId: string, input: TaskInput) =>
    callApi("/api/committees/tasks", "POST", { committeeId, ...input }),
  updateTask: (taskId: string, input: Partial<TaskInput>) =>
    callApi("/api/committees/tasks", "PATCH", { taskId, ...input }),
  deleteTask: (taskId: string) => callApi("/api/committees/tasks", "DELETE", { taskId }),
  setTaskStatus: (taskId: string, status: TaskStatus) =>
    callApi("/api/committees/tasks/status", "POST", { taskId, status }),
};

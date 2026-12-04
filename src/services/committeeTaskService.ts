import { supabase } from "@/integrations/supabase/client";
import { COMMITTEE_FILES_BUCKET, fileError } from "@/lib/committees/taskFiles";
import { callApi } from "@/services/committeeService";
import { TASK_COLUMNS, toTask, type CommitteeTask, type TaskRow } from "@/services/committeeWorkService";

// Görev sayfası (Faz 5b): görev ayrıntısı, yorumlar ve ekler. Okuma
// client'tan RLS ile; yazma /api/committees/tasks/{comments,attachments}.
// Dosyalar özel bucket'ta: yükleme ve indirme API'nin verdiği imzalı URL'lerle.

export interface TaskDetail extends CommitteeTask {
  period_id: string;
  committee: { id: string; slug: string; name: string; color: string } | null;
  project: { id: string; title: string } | null;
}

export interface TaskComment {
  id: string;
  author_id: string | null;
  body: string;
  created_at: string;
  edited_at: string | null;
  author: { full_name: string | null; avatar_url: string | null } | null;
}

export interface TaskAttachment {
  id: string;
  uploaded_by: string | null;
  file_name: string;
  size_bytes: number;
  mime_type: string | null;
  created_at: string;
  uploader: { full_name: string | null } | null;
}

async function authHeader() {
  const { data: { session } } = await supabase.auth.getSession();
  return { Authorization: `Bearer ${session?.access_token || ""}` };
}

async function putJson(path: string, body: Record<string, unknown>) {
  const res = await fetch(path, {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...(await authHeader()) },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "İşlem başarısız oldu.");
  return data;
}

export const committeeTaskService = {
  async getTask(taskId: string): Promise<TaskDetail | null> {
    const { data, error } = await supabase
      .from("committee_tasks")
      .select(
        `${TASK_COLUMNS}, period_id, assignees:committee_task_assignees(user_id), committee:committees(id, slug, name, color), project:committee_projects(id, title)`,
      )
      .eq("id", taskId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return null;
    return toTask(data as unknown as TaskRow & Pick<TaskDetail, "period_id" | "committee" | "project">) as TaskDetail;
  },

  async listComments(taskId: string): Promise<TaskComment[]> {
    const { data, error } = await supabase
      .from("committee_task_comments")
      .select(
        "id, author_id, body, created_at, edited_at, author:member_profiles!committee_task_comments_author_id_fkey(full_name, avatar_url)",
      )
      .eq("task_id", taskId)
      .order("created_at", { ascending: true });
    if (error) throw new Error(error.message);
    return (data ?? []) as unknown as TaskComment[];
  },

  async listAttachments(taskId: string): Promise<TaskAttachment[]> {
    const { data, error } = await supabase
      .from("committee_task_attachments")
      .select(
        "id, uploaded_by, file_name, size_bytes, mime_type, created_at, uploader:member_profiles!committee_task_attachments_uploaded_by_fkey(full_name)",
      )
      .eq("task_id", taskId)
      .order("created_at", { ascending: true });
    if (error) throw new Error(error.message);
    return (data ?? []) as unknown as TaskAttachment[];
  },

  addComment: (taskId: string, body: string) => callApi("/api/committees/tasks/comments", "POST", { taskId, body }),
  updateComment: (commentId: string, body: string) =>
    callApi("/api/committees/tasks/comments", "PATCH", { commentId, body }),
  deleteComment: (commentId: string) => callApi("/api/committees/tasks/comments", "DELETE", { commentId }),

  /** İzin al → doğrudan depoya yükle → API'ye kaydettir. */
  async uploadAttachment(taskId: string, file: File, existingCount: number): Promise<void> {
    const problem = fileError(file, existingCount);
    if (problem) throw new Error(problem);
    const grant: { path: string; token: string; contentType: string | null } = await callApi(
      "/api/committees/tasks/attachments",
      "POST",
      { taskId, fileName: file.name, size: file.size },
    );
    const { error } = await supabase.storage
      .from(COMMITTEE_FILES_BUCKET)
      .uploadToSignedUrl(grant.path, grant.token, file, { contentType: grant.contentType ?? undefined });
    if (error) throw new Error(`Dosya yüklenemedi: ${error.message}`);
    await putJson("/api/committees/tasks/attachments", { taskId, path: grant.path, fileName: file.name });
  },

  /** Kısa ömürlü indirme bağlantısı. */
  async attachmentUrl(attachmentId: string): Promise<string> {
    const res = await fetch(`/api/committees/tasks/attachments?id=${encodeURIComponent(attachmentId)}`, {
      headers: await authHeader(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Dosya açılamadı.");
    return data.url as string;
  },

  deleteAttachment: (attachmentId: string) =>
    callApi("/api/committees/tasks/attachments", "DELETE", { attachmentId }),
};

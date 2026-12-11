import type { NextApiRequest } from "next";
import { supabaseAdmin } from "@/integrations/supabase/admin";
import { isAuthError, requireCommitteeUser, type CommitteeChairResult } from "@/lib/committeeAuth";
import { requireSignedIn, type MemberAuthError } from "@/lib/requireMember";
import { COMMITTEE_FILES_BUCKET, canContribute } from "./taskFiles";

// Görev yorumları ve ekleri için sunucu yardımcıları (service role).

export interface TaskForUser {
  id: string;
  committee_id: string;
  period_id: string;
  title: string;
  assigneeIds: string[];
}

export type TaskAuth = CommitteeChairResult & { task: TaskForUser };

/**
 * Görevi okur ve isteği yapanın komiteyi görebildiğini doğrular. `write` ise
 * kişi komite üyesi olmalı (YK/DK/admin salt okur) ve görev aktif dönemde olmalı.
 */
export async function requireTaskAccess(
  req: NextApiRequest,
  taskId: string,
  mode: "read" | "write",
): Promise<TaskAuth | MemberAuthError> {
  const signedIn = await requireSignedIn(req);
  if (isAuthError(signedIn)) return signedIn;

  const { data: task } = await supabaseAdmin
    .from("committee_tasks")
    .select("id, committee_id, period_id, title, assignees:committee_task_assignees(user_id)")
    .eq("id", taskId)
    .maybeSingle();
  if (!task) return { error: "Görev bulunamadı.", status: 404 };

  const auth = await requireCommitteeUser(req, task.committee_id);
  if (isAuthError(auth)) return auth;
  if (mode === "write") {
    if (!canContribute(auth.permissions)) {
      return { error: "Yorum ve dosyayı yalnızca komite üyeleri ekleyebilir.", status: 403 };
    }
    if (task.period_id !== auth.periodId) {
      return { error: "Geçmiş dönemin görevleri değiştirilemez.", status: 409 };
    }
  }
  return {
    ...auth,
    task: {
      id: task.id,
      committee_id: task.committee_id,
      period_id: task.period_id,
      title: task.title,
      assigneeIds: (task.assignees ?? []).map((a) => a.user_id),
    },
  };
}

export { isAuthError };

/** Görev silinmeden önce eklerinin dosyalarını depodan kaldırır (satırlar CASCADE ile gider). */
export async function removeTaskFiles(taskIds: string[]): Promise<void> {
  if (taskIds.length === 0) return;
  const { data, error } = await supabaseAdmin
    .from("committee_task_attachments")
    .select("storage_path")
    .in("task_id", taskIds);
  if (error) {
    console.error("task files lookup failed:", error.message);
    return;
  }
  const paths = (data ?? []).map((a) => a.storage_path);
  if (paths.length === 0) return;
  const { error: rmError } = await supabaseAdmin.storage.from(COMMITTEE_FILES_BUCKET).remove(paths);
  if (rmError) console.error("task files removal failed:", rmError.message);
}

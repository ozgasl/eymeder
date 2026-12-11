import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/admin";
import { notifyCommitteeUsers, taskLink } from "@/lib/committees/notify";
import { isAuthError, requireTaskAccess } from "@/lib/committees/taskAccess";
import { MAX_COMMENT_LENGTH, canEditComment, canRemoveOwnOrChair, commentRecipients } from "@/lib/committees/taskFiles";
import { requireSignedIn } from "@/lib/requireMember";

// Görev yorumları (Faz 5b). POST: komite üyesi yorum yazar; sorumlulara,
// başkana ve daha önce yorum yazanlara uygulama içi bildirim gider. PATCH:
// yalnızca yazan düzenler. DELETE: yazan ya da komite başkanı siler.

const body = z.string().trim().min(1).max(MAX_COMMENT_LENGTH);
const createSchema = z.object({ taskId: z.string().uuid(), body });
const updateSchema = z.object({ commentId: z.string().uuid(), body });
const deleteSchema = z.object({ commentId: z.string().uuid() });

const preview = (text: string) => (text.length > 120 ? `${text.slice(0, 117)}…` : text).replace(/\s+/g, " ");

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (req.method === "POST") {
      const parsed = createSchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: "Yorum 1–4000 karakter olmalı." });

      const auth = await requireTaskAccess(req, parsed.data.taskId, "write");
      if (isAuthError(auth)) return res.status(auth.status).json({ error: auth.error });
      const { task } = auth;

      const [{ data: previous }, { data: chairs }, { data: author }] = await Promise.all([
        supabaseAdmin.from("committee_task_comments").select("author_id").eq("task_id", task.id),
        supabaseAdmin
          .from("committee_members")
          .select("user_id")
          .eq("committee_id", task.committee_id)
          .eq("period_id", task.period_id)
          .eq("role", "baskan"),
        supabaseAdmin.from("profiles").select("full_name").eq("id", auth.userId).maybeSingle(),
      ]);

      const { data: comment, error } = await supabaseAdmin
        .from("committee_task_comments")
        .insert({ task_id: task.id, committee_id: task.committee_id, author_id: auth.userId, body: parsed.data.body })
        .select("id")
        .single();
      if (error) throw new Error(error.message);

      await notifyCommitteeUsers(
        commentRecipients({
          authorId: auth.userId,
          assigneeIds: task.assigneeIds,
          chairIds: (chairs ?? []).map((c) => c.user_id),
          previousCommenterIds: (previous ?? []).map((c) => c.author_id),
        }),
        {
          type: "gorev_yorum",
          title: `Yorum: ${task.title}`,
          message: `${author?.full_name?.trim() || "Bir üye"}: ${preview(parsed.data.body)}`,
          link: taskLink(task.id),
        },
        auth.userId,
      );
      return res.status(200).json({ ok: true, id: comment.id });
    }

    if (req.method === "PATCH" || req.method === "DELETE") {
      const signedIn = await requireSignedIn(req);
      if (isAuthError(signedIn)) return res.status(signedIn.status).json({ error: signedIn.error });

      const parsed = (req.method === "PATCH" ? updateSchema : deleteSchema).safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: "Yorum 1–4000 karakter olmalı." });

      const { data: comment } = await supabaseAdmin
        .from("committee_task_comments")
        .select("id, task_id, author_id")
        .eq("id", parsed.data.commentId)
        .maybeSingle();
      if (!comment) return res.status(404).json({ error: "Yorum bulunamadı." });

      const auth = await requireTaskAccess(req, comment.task_id, "write");
      if (isAuthError(auth)) return res.status(auth.status).json({ error: auth.error });

      if (req.method === "PATCH") {
        if (!canEditComment(auth.userId, comment.author_id)) {
          return res.status(403).json({ error: "Yalnızca kendi yorumunuzu düzenleyebilirsiniz." });
        }
        const { error } = await supabaseAdmin
          .from("committee_task_comments")
          .update({ body: (parsed.data as z.infer<typeof updateSchema>).body, edited_at: new Date().toISOString() })
          .eq("id", comment.id);
        if (error) throw new Error(error.message);
        return res.status(200).json({ ok: true });
      }

      if (!canRemoveOwnOrChair({ isChair: auth.permissions.canManageContent, userId: auth.userId, ownerId: comment.author_id })) {
        return res.status(403).json({ error: "Yorumu yalnızca yazanı ya da komite başkanı silebilir." });
      }
      const { error } = await supabaseAdmin.from("committee_task_comments").delete().eq("id", comment.id);
      if (error) throw new Error(error.message);
      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ error: "Method not allowed" });
  } catch (error: unknown) {
    console.error("committee task comments failed:", error);
    return res.status(500).json({ error: "İşlem tamamlanamadı, lütfen tekrar deneyin." });
  }
}

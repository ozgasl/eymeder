import { randomUUID } from "crypto";
import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/admin";
import { isAuthError, requireTaskAccess } from "@/lib/committees/taskAccess";
import { requireSignedIn } from "@/lib/requireMember";
import {
  COMMITTEE_FILES_BUCKET,
  MAX_FILE_BYTES,
  attachmentPath,
  baseName,
  canRemoveOwnOrChair,
  fileError,
  mimeForFile,
  pathBelongsTo,
} from "@/lib/committees/taskFiles";

// Görev ekleri (Faz 5b). Bucket özel ve istemciye kapalı; her adım burada
// yetki kontrolünden sonra kısa ömürlü imzalı URL ile yapılır:
//   POST   { taskId, fileName, size }  → yükleme izni (imzalı yükleme URL'i)
//   PUT    { taskId, path, fileName }  → yüklenen dosyayı doğrula ve kaydet
//   GET    ?id=…                       → indirme bağlantısı (60 sn)
//   DELETE { attachmentId }            → yükleyen ya da başkan siler
// Yükleme/kayıt/silme komite üyelerine; indirme komiteyi görebilen herkese.

const DOWNLOAD_TTL_SECONDS = 60;

const fileName = z.string().trim().min(1).max(255);
const uploadSchema = z.object({ taskId: z.string().uuid(), fileName, size: z.number().int().min(1).max(MAX_FILE_BYTES) });
const confirmSchema = z.object({ taskId: z.string().uuid(), path: z.string().min(1).max(500), fileName });
const deleteSchema = z.object({ attachmentId: z.string().uuid() });

async function countAttachments(taskId: string): Promise<number> {
  const { count, error } = await supabaseAdmin
    .from("committee_task_attachments")
    .select("id", { count: "exact", head: true })
    .eq("task_id", taskId);
  if (error) throw new Error(error.message);
  return count ?? 0;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const bucket = supabaseAdmin.storage.from(COMMITTEE_FILES_BUCKET);
  try {
    if (req.method === "GET") {
      const signedIn = await requireSignedIn(req);
      if (isAuthError(signedIn)) return res.status(signedIn.status).json({ error: signedIn.error });

      const id = typeof req.query.id === "string" ? req.query.id : "";
      if (!z.string().uuid().safeParse(id).success) return res.status(400).json({ error: "Geçersiz dosya." });
      const { data: file } = await supabaseAdmin
        .from("committee_task_attachments")
        .select("task_id, file_name, storage_path")
        .eq("id", id)
        .maybeSingle();
      if (!file) return res.status(404).json({ error: "Dosya bulunamadı." });

      const auth = await requireTaskAccess(req, file.task_id, "read");
      if (isAuthError(auth)) return res.status(auth.status).json({ error: auth.error });

      const { data, error } = await bucket.createSignedUrl(file.storage_path, DOWNLOAD_TTL_SECONDS, {
        download: file.file_name,
      });
      if (error) throw new Error(error.message);
      res.setHeader("Cache-Control", "no-store");
      return res.status(200).json({ url: data.signedUrl });
    }

    if (req.method === "POST") {
      const parsed = uploadSchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: "Dosya 10 MB'tan büyük olamaz." });
      const { taskId, size } = parsed.data;
      const name = baseName(parsed.data.fileName).trim();

      const auth = await requireTaskAccess(req, taskId, "write");
      if (isAuthError(auth)) return res.status(auth.status).json({ error: auth.error });

      const problem = fileError({ name, size }, await countAttachments(taskId));
      if (problem) return res.status(400).json({ error: problem });

      const path = attachmentPath(auth.task.committee_id, taskId, randomUUID(), name);
      const { data, error } = await bucket.createSignedUploadUrl(path);
      if (error) throw new Error(error.message);
      return res.status(200).json({ path: data.path, token: data.token, contentType: mimeForFile(name) });
    }

    if (req.method === "PUT") {
      const parsed = confirmSchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: "Dosya bilgileri geçersiz." });
      const { taskId, path } = parsed.data;
      const name = baseName(parsed.data.fileName).trim();

      const auth = await requireTaskAccess(req, taskId, "write");
      if (isAuthError(auth)) return res.status(auth.status).json({ error: auth.error });
      if (!pathBelongsTo(path, auth.task.committee_id, taskId)) {
        return res.status(400).json({ error: "Dosya bu göreve ait değil." });
      }

      // Zaten kayıtlı bir ekin yolunu tekrar onaylamaya çalışan bir üye,
      // aşağıdaki doğrulama hatasına düşüp başkasının dosyasını depodan silemesin.
      const { data: existingAttachment } = await supabaseAdmin
        .from("committee_task_attachments")
        .select("id")
        .eq("storage_path", path)
        .maybeSingle();
      if (existingAttachment) {
        return res.status(409).json({ error: "Bu dosya zaten eklendi." });
      }

      // Boyut ve türü istemcinin söylediğinden değil, depodaki dosyadan al.
      const { data: info, error: infoError } = await bucket.info(path);
      if (infoError || !info) return res.status(400).json({ error: "Yüklenen dosya bulunamadı, tekrar deneyin." });
      const size = Number(info.size ?? 0);
      const problem = fileError({ name, size }, await countAttachments(taskId));
      if (problem) {
        await bucket.remove([path]);
        return res.status(400).json({ error: problem });
      }

      const { data: row, error } = await supabaseAdmin
        .from("committee_task_attachments")
        .insert({
          task_id: taskId,
          committee_id: auth.task.committee_id,
          uploaded_by: auth.userId,
          file_name: name,
          storage_path: path,
          size_bytes: size,
          mime_type: info.contentType ?? mimeForFile(name),
        })
        .select("id")
        .single();
      if (error) {
        // Aynı yol iki kez onaylanırsa (unique) ikinci kayıt reddedilir; dosya ilk kayıtta kalır.
        if (error.code === "23505") return res.status(409).json({ error: "Bu dosya zaten eklendi." });
        await bucket.remove([path]);
        throw new Error(error.message);
      }
      return res.status(200).json({ ok: true, id: row.id });
    }

    if (req.method === "DELETE") {
      const signedIn = await requireSignedIn(req);
      if (isAuthError(signedIn)) return res.status(signedIn.status).json({ error: signedIn.error });

      const parsed = deleteSchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: "Geçersiz dosya." });
      const { data: file } = await supabaseAdmin
        .from("committee_task_attachments")
        .select("id, task_id, uploaded_by, storage_path")
        .eq("id", parsed.data.attachmentId)
        .maybeSingle();
      if (!file) return res.status(404).json({ error: "Dosya bulunamadı." });

      const auth = await requireTaskAccess(req, file.task_id, "write");
      if (isAuthError(auth)) return res.status(auth.status).json({ error: auth.error });
      if (!canRemoveOwnOrChair({ isChair: auth.permissions.canManageContent, userId: auth.userId, ownerId: file.uploaded_by })) {
        return res.status(403).json({ error: "Dosyayı yalnızca yükleyen ya da komite başkanı silebilir." });
      }

      const { error } = await supabaseAdmin.from("committee_task_attachments").delete().eq("id", file.id);
      if (error) throw new Error(error.message);
      const { error: rmError } = await bucket.remove([file.storage_path]);
      if (rmError) console.error("attachment object removal failed:", rmError.message);
      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ error: "Method not allowed" });
  } catch (error: unknown) {
    console.error("committee task attachments failed:", error);
    return res.status(500).json({ error: "İşlem tamamlanamadı, lütfen tekrar deneyin." });
  }
}

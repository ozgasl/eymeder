import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/admin";
import type { Database } from "@/integrations/supabase/database.types";
import {
  isAuthError,
  loadCommitteeMemberIds,
  requireActivityChair,
  requireCommitteeChair,
} from "@/lib/committeeAuth";
import { ACTIVITY_KINDS, ACTIVITY_STATUSES, istanbulDate, istanbulTime } from "@/lib/committees/calendar";
import { invalidAssignees } from "@/lib/committees/tasks";
import { meetingLink, notifyCommitteeUsers } from "@/lib/committees/notify";

// Komite faaliyetleri (takvim): oluşturma (POST), düzenleme (PATCH), silme
// (DELETE) — yalnızca komite başkanı. Toplantı oluşturulurken davet edilenler
// meeting_attendees'e "davetli" olarak eklenir ve bildirim alır; toplantının
// zamanı/yeri/durumu değişince davetlilere "toplantı değişti" bildirimi gider.

const isoSchema = z.string().datetime({ offset: true });

const fields = {
  projectId: z.string().uuid().nullable(),
  kind: z.enum(ACTIVITY_KINDS as [string, ...string[]]),
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().max(5000).nullable(),
  startsAt: isoSchema,
  endsAt: isoSchema.nullable(),
  allDay: z.boolean(),
  location: z.string().trim().max(300).nullable(),
  onlineUrl: z.string().trim().url().max(500).regex(/^https?:\/\//i).nullable(),
  status: z.enum(ACTIVITY_STATUSES as [string, ...string[]]),
};

const createSchema = z.object({
  committeeId: z.string().uuid(),
  projectId: fields.projectId.optional(),
  kind: fields.kind,
  title: fields.title,
  description: fields.description.optional(),
  startsAt: fields.startsAt,
  endsAt: fields.endsAt.optional(),
  allDay: fields.allDay.default(false),
  location: fields.location.optional(),
  onlineUrl: fields.onlineUrl.optional(),
  status: fields.status.optional(),
  inviteeIds: z.array(z.string().uuid()).max(100).default([]),
});

const updateSchema = z.object({
  activityId: z.string().uuid(),
  projectId: fields.projectId.optional(),
  kind: fields.kind.optional(),
  title: fields.title.optional(),
  description: fields.description.optional(),
  startsAt: fields.startsAt.optional(),
  endsAt: fields.endsAt.optional(),
  allDay: fields.allDay.optional(),
  location: fields.location.optional(),
  onlineUrl: fields.onlineUrl.optional(),
  status: fields.status.optional(),
});

const deleteSchema = z.object({ activityId: z.string().uuid() });

async function validateProject(projectId: string | null | undefined, committeeId: string, periodId: string) {
  if (!projectId) return true;
  const { data } = await supabaseAdmin
    .from("committee_projects")
    .select("committee_id, period_id")
    .eq("id", projectId)
    .maybeSingle();
  return !!data && data.committee_id === committeeId && data.period_id === periodId;
}

// Metin karşılaştırması güvenli değil ("Z" / "+00:00" biçimleri), zaman olarak karşılaştır.
const endsBeforeStart = (startsAt: string, endsAt: string | null | undefined) =>
  !!endsAt && new Date(endsAt).getTime() < new Date(startsAt).getTime();

const whenText = (startsAt: string, allDay: boolean) => {
  const [y, m, d] = istanbulDate(startsAt).split("-");
  return allDay ? `${d}.${m}.${y}` : `${d}.${m}.${y} ${istanbulTime(startsAt)}`;
};

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (req.method === "POST") {
      const parsed = createSchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: "Faaliyet bilgileri geçersiz." });
      const body = parsed.data;

      const auth = await requireCommitteeChair(req, body.committeeId);
      if (isAuthError(auth)) return res.status(auth.status).json({ error: auth.error });

      if (endsBeforeStart(body.startsAt, body.endsAt)) {
        return res.status(400).json({ error: "Bitiş başlangıçtan önce olamaz." });
      }
      if (!(await validateProject(body.projectId, body.committeeId, auth.periodId))) {
        return res.status(400).json({ error: "Proje bu komitenin aktif dönemine ait değil." });
      }
      const inviteeIds = body.kind === "toplanti" ? [...new Set(body.inviteeIds)] : [];
      if (inviteeIds.length > 0) {
        const members = await loadCommitteeMemberIds(body.committeeId, auth.periodId);
        if (invalidAssignees(inviteeIds, members).length > 0) {
          return res.status(400).json({ error: "Davetliler komite üyesi olmalı." });
        }
      }

      const { data: activity, error } = await supabaseAdmin
        .from("committee_activities")
        .insert({
          committee_id: body.committeeId,
          period_id: auth.periodId,
          project_id: body.projectId ?? null,
          kind: body.kind,
          title: body.title,
          description: body.description || null,
          starts_at: body.startsAt,
          ends_at: body.endsAt ?? null,
          all_day: body.allDay,
          location: body.location || null,
          online_url: body.onlineUrl || null,
          status: body.status ?? "planlandi",
          created_by: auth.userId,
        })
        .select("id")
        .single();
      if (error) throw new Error(error.message);

      if (inviteeIds.length > 0) {
        const { error: aError } = await supabaseAdmin
          .from("meeting_attendees")
          .insert(inviteeIds.map((userId) => ({ activity_id: activity.id, user_id: userId })));
        if (aError) {
          await supabaseAdmin.from("committee_activities").delete().eq("id", activity.id);
          throw new Error(aError.message);
        }
        const { data: committee } = await supabaseAdmin.from("committees").select("name").eq("id", body.committeeId).maybeSingle();
        await notifyCommitteeUsers(
          inviteeIds,
          {
            type: "toplanti_daveti",
            title: "Toplantıya davet edildiniz",
            message: `${committee?.name ?? "Komite"}: "${body.title}" — ${whenText(body.startsAt, body.allDay)}`,
            link: meetingLink(activity.id),
          },
          auth.userId,
        );
      }
      return res.status(200).json({ ok: true, id: activity.id });
    }

    if (req.method === "PATCH" || req.method === "DELETE") {
      const parsed = (req.method === "PATCH" ? updateSchema : deleteSchema).safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: "Faaliyet bilgileri geçersiz." });

      const auth = await requireActivityChair(req, parsed.data.activityId);
      if (isAuthError(auth)) return res.status(auth.status).json({ error: auth.error });
      const { activity } = auth;

      if (req.method === "DELETE") {
        // Gündem, yoklama, tutanak ve kararlar CASCADE ile silinir; karardan
        // doğmuş görevler kalır (source_decision_id NULL olur).
        const { error } = await supabaseAdmin.from("committee_activities").delete().eq("id", activity.id);
        if (error) throw new Error(error.message);
        return res.status(200).json({ ok: true });
      }

      const body = parsed.data as z.infer<typeof updateSchema>;
      const startsAt = body.startsAt ?? activity.starts_at;
      const endsAt = body.endsAt !== undefined ? body.endsAt : activity.ends_at;
      if (endsBeforeStart(startsAt, endsAt)) {
        return res.status(400).json({ error: "Bitiş başlangıçtan önce olamaz." });
      }
      if (body.projectId !== undefined && !(await validateProject(body.projectId, activity.committee_id, auth.periodId))) {
        return res.status(400).json({ error: "Proje bu komitenin aktif dönemine ait değil." });
      }

      const update: Database["public"]["Tables"]["committee_activities"]["Update"] = { updated_at: new Date().toISOString() };
      if (body.projectId !== undefined) update.project_id = body.projectId;
      if (body.kind !== undefined) update.kind = body.kind;
      if (body.title !== undefined) update.title = body.title;
      if (body.description !== undefined) update.description = body.description || null;
      if (body.startsAt !== undefined) update.starts_at = body.startsAt;
      if (body.endsAt !== undefined) update.ends_at = body.endsAt;
      if (body.allDay !== undefined) update.all_day = body.allDay;
      if (body.location !== undefined) update.location = body.location || null;
      if (body.onlineUrl !== undefined) update.online_url = body.onlineUrl || null;
      if (body.status !== undefined) update.status = body.status;

      const { error } = await supabaseAdmin.from("committee_activities").update(update).eq("id", activity.id);
      if (error) throw new Error(error.message);

      // Davetlileri ilgilendiren değişiklik: zaman, yer, bağlantı veya iptal.
      const changed =
        (body.startsAt !== undefined && new Date(body.startsAt).getTime() !== new Date(activity.starts_at).getTime()) ||
        (body.allDay !== undefined && body.allDay !== activity.all_day) ||
        (body.location !== undefined && (body.location || null) !== activity.location) ||
        (body.onlineUrl !== undefined && (body.onlineUrl || null) !== activity.online_url) ||
        (body.status === "iptal" && activity.status !== "iptal");
      if (changed) {
        const { data: attendees } = await supabaseAdmin
          .from("meeting_attendees")
          .select("user_id")
          .eq("activity_id", activity.id);
        const title = body.title ?? activity.title;
        await notifyCommitteeUsers(
          (attendees ?? []).map((a) => a.user_id),
          {
            type: "toplanti_degisti",
            title: body.status === "iptal" ? "Toplantı iptal edildi" : "Toplantı bilgileri değişti",
            message: `"${title}" — ${whenText(startsAt, body.allDay ?? activity.all_day)}`,
            link: meetingLink(activity.id),
          },
          auth.userId,
        );
      }
      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ error: "Method not allowed" });
  } catch (error: unknown) {
    console.error("committee activities failed:", error);
    return res.status(500).json({ error: "İşlem tamamlanamadı, lütfen tekrar deneyin." });
  }
}

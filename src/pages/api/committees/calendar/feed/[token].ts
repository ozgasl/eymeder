import type { NextApiRequest, NextApiResponse } from "next";
import { supabaseAdmin } from "@/integrations/supabase/admin";
import { loadCommitteeAccess } from "@/lib/committeeAuth";
import { ACTIVITY_KIND_LABELS, dueDateAsTimedItem, isActivityKind } from "@/lib/committees/calendar";
import { buildIcs, type IcsEvent } from "@/lib/committees/ics";
import { hashFeedToken } from "@/lib/committees/feedToken";
import { siteBaseUrl } from "@/lib/committees/committeeMail";

// Kişisel ICS akışı: /api/committees/calendar/feed/<token>.ics
// Takvim uygulamaları oturum taşımadığı için kimlik token'dır. İçerik her
// istekte güncel yetkiyle hesaplanır: kişinin üyesi olduğu komitelerin
// faaliyetleri (son 90 gün + gelecek) ve kendisine atanmış açık görevlerin
// son tarihleri. Komiteden çıkan kişinin akışı kendiliğinden daralır.

const LOOKBACK_DAYS = 90;

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET" && req.method !== "HEAD") return res.status(405).end();

  const raw = typeof req.query.token === "string" ? req.query.token.replace(/\.ics$/i, "") : "";
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(raw)) return res.status(404).end();

  try {
    const { data: tokenRow } = await supabaseAdmin
      .from("calendar_feed_tokens")
      .select("user_id")
      .eq("token_hash", hashFeedToken(raw))
      .is("revoked_at", null)
      .maybeSingle();
    if (!tokenRow) return res.status(404).end();

    const access = await loadCommitteeAccess(tokenRow.user_id);
    const committeeIds = access.memberships.map((m) => m.committeeId);
    const origin = siteBaseUrl();
    const events: IcsEvent[] = [];

    if (access.period && committeeIds.length > 0) {
      const since = new Date(Date.now() - LOOKBACK_DAYS * 86_400_000).toISOString();
      const [{ data: activities, error: aError }, { data: tasks, error: tError }] = await Promise.all([
        supabaseAdmin
          .from("committee_activities")
          .select("id, kind, title, description, starts_at, ends_at, all_day, location, online_url, status, updated_at, committee:committees(name)")
          .in("committee_id", committeeIds)
          .eq("period_id", access.period.id)
          .gte("starts_at", since)
          .order("starts_at")
          .limit(1000),
        supabaseAdmin
          .from("committee_tasks")
          .select("id, title, due_on, updated_at, committee:committees(name, slug), assignees:committee_task_assignees!inner(user_id)")
          .in("committee_id", committeeIds)
          .eq("assignees.user_id", tokenRow.user_id)
          .eq("period_id", access.period.id)
          .neq("status", "tamamlandi")
          .not("due_on", "is", null)
          .limit(1000),
      ]);
      if (aError) throw new Error(aError.message);
      if (tError) throw new Error(tError.message);

      for (const a of activities ?? []) {
        const committee = (a.committee as { name: string } | null)?.name;
        const kind = isActivityKind(a.kind) ? ACTIVITY_KIND_LABELS[a.kind] : "Faaliyet";
        const link = `${origin}/komiteler/toplantilar/${a.id}`;
        events.push({
          uid: `activity-${a.id}@eymeder`,
          title: committee ? `${a.title} (${committee})` : a.title,
          description: [kind, a.description, a.online_url, link].filter(Boolean).join("\n\n"),
          location: a.location ?? a.online_url,
          url: link,
          start: a.starts_at,
          end: a.ends_at,
          allDay: a.all_day,
          cancelled: a.status === "iptal",
          updatedAt: a.updated_at,
        });
      }
      for (const t of tasks ?? []) {
        if (!t.due_on) continue;
        const committee = t.committee as { name: string; slug: string } | null;
        const item = dueDateAsTimedItem(t.due_on);
        events.push({
          uid: `task-${t.id}@eymeder`,
          title: `Son tarih: ${t.title}`,
          description: committee ? `${committee.name} görevi\n${origin}/komiteler/${committee.slug}?sekme=gorevler` : null,
          start: item.starts_at,
          allDay: true,
          updatedAt: t.updated_at,
        });
      }
    }

    res.setHeader("Content-Type", "text/calendar; charset=utf-8");
    res.setHeader("Content-Disposition", 'inline; filename="eymeder-komiteler.ics"');
    res.setHeader("Cache-Control", "private, max-age=300");
    if (req.method === "HEAD") return res.status(200).end();
    return res.status(200).send(buildIcs({ name: "EYMEDER Komiteler", events }));
  } catch (error: unknown) {
    console.error("calendar feed failed:", error);
    return res.status(500).end();
  }
}

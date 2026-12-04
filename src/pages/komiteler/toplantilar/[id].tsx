import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { ArrowLeft, CalendarDays, CalendarPlus, Eye, FolderKanban, Loader2, MapPin, Pencil, Target, Video } from "lucide-react";
import { SEO } from "@/components/SEO";
import { Navigation } from "@/components/Navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ActivityDialog } from "@/components/committees/ActivityDialog";
import { CommitteeAccessDenied } from "@/components/committees/CommitteeAccessDenied";
import {
  MeetingAgenda,
  MeetingAttendance,
  MeetingDecisions,
  MeetingMinutesSection,
} from "@/components/committees/MeetingSections";
import { PublishEventCard } from "@/components/committees/PublishEventCard";
import { useCommitteeAccess } from "@/hooks/useCommitteeAccess";
import { useToast } from "@/hooks/use-toast";
import { ACTIVITY_KIND_LABELS, ACTIVITY_STATUS_LABELS } from "@/lib/committees/calendar";
import { formatActivityWhen } from "@/lib/committees/format";
import { buildIcs } from "@/lib/committees/ics";
import { resolveCommitteePermissions } from "@/lib/committees/permissions";
import { committeeService, type CommitteeWithMembers } from "@/services/committeeService";
import { committeeMeetingService, type MeetingDetail } from "@/services/committeeMeetingService";
import { committeeWorkService, type CommitteeProject } from "@/services/committeeWorkService";
import { committeeReportService, type CommitteeGoal } from "@/services/committeeReportService";

// Faaliyet / toplantı sayfası. Toplantılarda gündem, katılım, tutanak ve
// kararlar; diğer faaliyet türlerinde yalnızca bilgiler ve kararlar/tutanak
// yerine açıklama. Düzenleme yalnızca komite başkanında.

function downloadIcs(meeting: MeetingDetail) {
  const url = `${window.location.origin}/komiteler/toplantilar/${meeting.id}`;
  const ics = buildIcs({
    name: meeting.committee?.name ?? "EYMEDER",
    events: [
      {
        uid: `activity-${meeting.id}@eymeder`,
        title: meeting.committee ? `${meeting.title} (${meeting.committee.name})` : meeting.title,
        description: [meeting.description, meeting.online_url, url].filter(Boolean).join("\n\n"),
        location: meeting.location ?? meeting.online_url,
        url,
        start: meeting.starts_at,
        end: meeting.ends_at,
        allDay: meeting.all_day,
        cancelled: meeting.status === "iptal",
      },
    ],
  });
  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `${meeting.title.replace(/[^\p{L}\p{N}]+/gu, "-").slice(0, 60) || "faaliyet"}.ics`;
  link.click();
  URL.revokeObjectURL(link.href);
}

export default function MeetingPage() {
  const router = useRouter();
  const id = typeof router.query.id === "string" ? router.query.id : null;
  const { toast } = useToast();
  const { loading: accessLoading, access } = useCommitteeAccess();

  const [meeting, setMeeting] = useState<MeetingDetail | null>(null);
  const [committee, setCommittee] = useState<CommitteeWithMembers | null>(null);
  const [projects, setProjects] = useState<CommitteeProject[]>([]);
  const [goals, setGoals] = useState<CommitteeGoal[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const detail = await committeeMeetingService.getMeeting(id);
      setMeeting(detail);
      if (detail?.committee && access.period) {
        const [{ data }, p, g] = await Promise.all([
          committeeService.getCommitteeBySlug(detail.committee.slug, access.period.id),
          committeeWorkService.listProjects(detail.committee_id, access.period.id),
          committeeReportService.listGoals(access.period.id, detail.committee_id),
        ]);
        setCommittee(data);
        setProjects(p);
        setGoals(g);
      }
    } catch (e) {
      toast({ title: "Faaliyet yüklenemedi", description: (e as Error).message, variant: "destructive" });
    }
  }, [id, access.period, toast]);

  useEffect(() => {
    if (accessLoading || !id) return;
    load().finally(() => setLoading(false));
  }, [accessLoading, id, load]);

  const permissions = useMemo(
    () => (meeting ? resolveCommitteePermissions(access, meeting.committee_id) : null),
    [access, meeting],
  );
  // Geçmiş dönemin kaydı salt okunur (API de reddeder).
  const canEdit = !!permissions?.canManageContent && meeting?.period_id === access.period?.id;
  const projectTitle = meeting?.project_id ? projects.find((p) => p.id === meeting.project_id)?.title : null;
  const goalTitle = meeting?.goal_id ? goals.find((g) => g.id === meeting.goal_id)?.title : null;

  if (accessLoading || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const isMeeting = meeting?.kind === "toplanti";

  return (
    <>
      <SEO title={`${meeting?.title ?? "Faaliyet"} - Komiteler - Mezunlar Derneği`} description="Komite faaliyeti" />
      <div className="min-h-screen bg-background">
        <Navigation />
        {!meeting || !permissions?.canView ? (
          <CommitteeAccessDenied notFound />
        ) : (
          <main className="container py-8">
            <div className="max-w-4xl mx-auto space-y-6">
              {meeting.committee && (
                <Button asChild variant="ghost" size="sm" className="-ml-2">
                  <Link href={`/komiteler/${encodeURIComponent(meeting.committee.slug)}?sekme=faaliyetler`}>
                    <ArrowLeft className="mr-1 h-4 w-4" aria-hidden="true" />
                    {meeting.committee.name}
                  </Link>
                </Button>
              )}

              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-2">
                    <Badge variant="outline">{ACTIVITY_KIND_LABELS[meeting.kind]}</Badge>
                    {meeting.status !== "planlandi" && (
                      <Badge variant={meeting.status === "iptal" ? "destructive" : "secondary"}>
                        {ACTIVITY_STATUS_LABELS[meeting.status]}
                      </Badge>
                    )}
                    {!permissions.isMember && (
                      <Badge variant="outline" className="gap-1">
                        <Eye className="h-3 w-3" aria-hidden="true" />
                        Salt okunur
                      </Badge>
                    )}
                  </div>
                  <h1 className="text-3xl font-heading font-bold">{meeting.title}</h1>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" onClick={() => downloadIcs(meeting)}>
                    <CalendarPlus className="mr-2 h-4 w-4" aria-hidden="true" />
                    Takvime ekle
                  </Button>
                  {canEdit && (
                    <Button onClick={() => setEditing(true)}>
                      <Pencil className="mr-2 h-4 w-4" aria-hidden="true" />
                      Düzenle
                    </Button>
                  )}
                </div>
              </div>

              <Card>
                <CardContent className="space-y-2 p-4">
                  <p className="flex items-center gap-2">
                    <CalendarDays className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    {formatActivityWhen(meeting)}
                  </p>
                  {meeting.location && (
                    <p className="flex items-center gap-2">
                      <MapPin className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                      {meeting.location}
                    </p>
                  )}
                  {meeting.online_url && (
                    <p className="flex items-center gap-2">
                      <Video className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                      <a href={meeting.online_url} target="_blank" rel="noopener noreferrer" className="break-all text-primary hover:underline">
                        {meeting.online_url}
                      </a>
                    </p>
                  )}
                  {projectTitle && (
                    <p className="flex items-center gap-2">
                      <FolderKanban className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                      {projectTitle}
                    </p>
                  )}
                  {goalTitle && (
                    <p className="flex items-center gap-2">
                      <Target className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                      Hedef: {goalTitle}
                    </p>
                  )}
                  {meeting.description && <p className="whitespace-pre-wrap pt-2 text-muted-foreground">{meeting.description}</p>}
                </CardContent>
              </Card>

              <PublishEventCard meeting={meeting} canEdit={canEdit} onSaved={load} />

              {isMeeting && <MeetingAgenda meeting={meeting} canEdit={canEdit} onSaved={load} />}
              {isMeeting && committee && (
                <MeetingAttendance meeting={meeting} canEdit={canEdit} onSaved={load} members={committee.members} />
              )}
              <MeetingMinutesSection meeting={meeting} canEdit={canEdit} onSaved={load} />
              {committee && meeting.committee && (
                <MeetingDecisions
                  meeting={meeting}
                  canEdit={canEdit}
                  onSaved={load}
                  members={committee.members}
                  committeeSlug={meeting.committee.slug}
                />
              )}
            </div>
          </main>
        )}
      </div>

      {canEdit && meeting && committee && (
        <ActivityDialog
          open={editing}
          onOpenChange={setEditing}
          activity={meeting}
          projects={projects}
          members={committee.members}
          goals={goals}
          onSave={async (input) => {
            await committeeMeetingService.updateActivity(meeting.id, input);
            toast({ title: "Faaliyet güncellendi" });
            await load();
          }}
          onDelete={async () => {
            await committeeMeetingService.deleteActivity(meeting.id);
            toast({ title: "Faaliyet silindi" });
            router.push(`/komiteler/${encodeURIComponent(meeting.committee?.slug ?? "")}?sekme=faaliyetler`);
          }}
        />
      )}
    </>
  );
}

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CalendarDays, Globe, Loader2, MapPin, Plus, Video } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { TabsContent } from "@/components/ui/tabs";
import { ActivityDialog } from "@/components/committees/ActivityDialog";
import { useToast } from "@/hooks/use-toast";
import { ACTIVITY_KIND_LABELS, ACTIVITY_STATUS_LABELS } from "@/lib/committees/calendar";
import { formatActivityWhen } from "@/lib/committees/format";
import type { CommitteePermissions } from "@/lib/committees/permissions";
import { cn } from "@/lib/utils";
import type { CommitteeWithMembers } from "@/services/committeeService";
import { committeeMeetingService, type CommitteeActivity } from "@/services/committeeMeetingService";
import { committeeWorkService, type CommitteeProject } from "@/services/committeeWorkService";
import { committeeReportService, type CommitteeGoal } from "@/services/committeeReportService";

// Komite sayfasının "Faaliyetler" sekmesi: toplantılar, organizasyonlar,
// etkinlikler. Yaklaşanlar ve geçmiş ayrı listelenir; ayrıntı ve toplantı
// kayıtları (gündem, yoklama, tutanak, kararlar) faaliyet sayfasında.

interface CommitteeActivitiesProps {
  committee: CommitteeWithMembers;
  periodId: string;
  permissions: CommitteePermissions;
}

function ActivityRow({ activity }: { activity: CommitteeActivity }) {
  const cancelled = activity.status === "iptal";
  return (
    <Link
      href={`/komiteler/toplantilar/${activity.id}`}
      className="flex flex-col gap-1 p-4 hover:bg-muted/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="space-y-1">
        <p className={cn("font-medium", cancelled && "line-through text-muted-foreground")}>{activity.title}</p>
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <CalendarDays className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {formatActivityWhen(activity)}
        </p>
        {(activity.location || activity.online_url) && (
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            {activity.location ? (
              <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <Video className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
            {activity.location ?? "Çevrim içi"}
          </p>
        )}
      </div>
      <div className="flex flex-wrap gap-2 sm:justify-end">
        <Badge variant="outline">{ACTIVITY_KIND_LABELS[activity.kind]}</Badge>
        {activity.published_event_id && (
          <Badge variant="outline" className="gap-1">
            <Globe className="h-3 w-3" aria-hidden="true" />
            Etkinliklerde
          </Badge>
        )}
        {activity.status !== "planlandi" && (
          <Badge variant={cancelled ? "destructive" : "secondary"}>{ACTIVITY_STATUS_LABELS[activity.status]}</Badge>
        )}
      </div>
    </Link>
  );
}

export function CommitteeActivities({ committee, periodId, permissions }: CommitteeActivitiesProps) {
  const { toast } = useToast();
  const [activities, setActivities] = useState<CommitteeActivity[]>([]);
  const [projects, setProjects] = useState<CommitteeProject[]>([]);
  const [goals, setGoals] = useState<CommitteeGoal[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const [a, p, g] = await Promise.all([
        committeeMeetingService.listActivities(committee.id, periodId),
        committeeWorkService.listProjects(committee.id, periodId),
        committeeReportService.listGoals(periodId, committee.id),
      ]);
      setActivities(a);
      setProjects(p);
      setGoals(g);
    } catch (e) {
      toast({ title: "Faaliyetler yüklenemedi", description: (e as Error).message, variant: "destructive" });
    }
  }, [committee.id, periodId, toast]);

  useEffect(() => {
    setLoading(true);
    load().finally(() => setLoading(false));
  }, [load]);

  const { upcoming, past } = useMemo(() => {
    const now = Date.now();
    const isPast = (a: CommitteeActivity) => new Date(a.ends_at ?? a.starts_at).getTime() < now;
    return {
      upcoming: activities.filter((a) => !isPast(a)),
      past: activities.filter(isPast).reverse(),
    };
  }, [activities]);

  return (
    <TabsContent value="faaliyetler" className="mt-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button asChild variant="outline">
          <Link href={`/komiteler/takvim?komite=${encodeURIComponent(committee.slug)}`}>
            <CalendarDays className="mr-2 h-4 w-4" aria-hidden="true" />
            Takvimde gör
          </Link>
        </Button>
        {permissions.canManageContent && (
          <Button onClick={() => setDialogOpen(true)}>
            <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
            Yeni Faaliyet
          </Button>
        )}
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-primary" aria-label="Yükleniyor" />
        </div>
      ) : (
        <>
          <section aria-labelledby="upcoming-activities" className="space-y-3">
            <h2 id="upcoming-activities" className="text-lg font-semibold">
              Yaklaşan ({upcoming.length})
            </h2>
            <Card>
              <CardContent className="divide-y p-0">
                {upcoming.length === 0 && <p className="p-6 text-muted-foreground">Planlanmış faaliyet yok.</p>}
                {upcoming.map((a) => (
                  <ActivityRow key={a.id} activity={a} />
                ))}
              </CardContent>
            </Card>
          </section>
          {past.length > 0 && (
            <section aria-labelledby="past-activities" className="space-y-3">
              <h2 id="past-activities" className="text-lg font-semibold">
                Geçmiş ({past.length})
              </h2>
              <Card>
                <CardContent className="divide-y p-0">
                  {past.map((a) => (
                    <ActivityRow key={a.id} activity={a} />
                  ))}
                </CardContent>
              </Card>
            </section>
          )}
        </>
      )}

      {permissions.canManageContent && (
        <ActivityDialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          activity={null}
          projects={projects}
          members={committee.members}
          goals={goals}
          onSave={async (input, inviteeIds) => {
            await committeeMeetingService.createActivity(committee.id, { ...input, inviteeIds });
            toast({
              title: "Faaliyet eklendi",
              description: inviteeIds.length > 0 ? "Davetlilere bildirim gönderildi." : undefined,
            });
            await load();
          }}
        />
      )}
    </TabsContent>
  );
}

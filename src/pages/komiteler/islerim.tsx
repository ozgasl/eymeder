import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CalendarDays, ListChecks, Loader2 } from "lucide-react";
import { SEO } from "@/components/SEO";
import { Navigation } from "@/components/Navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { CalendarFeedCard } from "@/components/committees/CalendarFeedCard";
import { CommitteeAccessDenied } from "@/components/committees/CommitteeAccessDenied";
import { TaskCard } from "@/components/committees/TaskCard";
import { useCommitteeAccess } from "@/hooks/useCommitteeAccess";
import { useToast } from "@/hooks/use-toast";
import { MY_TASK_BUCKET_LABELS, groupMyTasks, todayInIstanbul, type TaskStatus } from "@/lib/committees/tasks";
import { ATTENDANCE_LABELS } from "@/lib/committees/calendar";
import { formatActivityWhen } from "@/lib/committees/format";
import type { CommitteePerson } from "@/services/committeeService";
import { committeeMeetingService, type UpcomingMeeting } from "@/services/committeeMeetingService";
import { committeeWorkService, type MyCommitteeTask } from "@/services/committeeWorkService";
import { taskLink } from "@/lib/committees/links";

// "İşlerim": aktif dönemde bana atanmış tüm komite görevleri, son tarihe göre
// gruplanmış. Durumu buradan değiştirebilirim (karar 4: kendi görevim).

const NO_PEOPLE = new Map<string, CommitteePerson>();

export default function MyCommitteeTasksPage() {
  const { toast } = useToast();
  const { loading: accessLoading, user, access } = useCommitteeAccess();
  const [tasks, setTasks] = useState<MyCommitteeTask[]>([]);
  const [meetings, setMeetings] = useState<UpcomingMeeting[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);
  const today = todayInIstanbul();

  const load = useCallback(async () => {
    if (!user || !access.period) return;
    try {
      const [myTasks, myMeetings] = await Promise.all([
        committeeWorkService.listMyTasks(user.id, access.period.id),
        committeeMeetingService.listMyUpcomingMeetings(user.id, access.period.id),
      ]);
      setTasks(myTasks);
      setMeetings(myMeetings);
    } catch (e) {
      toast({ title: "Görevler yüklenemedi", description: (e as Error).message, variant: "destructive" });
    }
  }, [user, access.period, toast]);

  useEffect(() => {
    if (accessLoading) return;
    load().finally(() => setLoading(false));
  }, [accessLoading, load]);

  const groups = useMemo(() => groupMyTasks(tasks, today), [tasks, today]);
  const memberOf = useMemo(() => new Set(access.memberships.map((m) => m.committeeId)), [access.memberships]);

  const changeStatus = async (task: MyCommitteeTask, status: TaskStatus) => {
    setBusyTaskId(task.id);
    setTasks((list) => list.map((t) => (t.id === task.id ? { ...t, status } : t)));
    try {
      await committeeWorkService.setTaskStatus(task.id, status);
    } catch (e) {
      toast({ title: "Durum değiştirilemedi", description: (e as Error).message, variant: "destructive" });
      await load();
    } finally {
      setBusyTaskId(null);
    }
  };

  if (accessLoading || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <>
      <SEO title="İşlerim - Komiteler - Mezunlar Derneği" description="Bana atanmış komite görevleri" />
      <div className="min-h-screen bg-background">
        <Navigation />
        {!access.period || access.memberships.length === 0 ? (
          <CommitteeAccessDenied />
        ) : (
          <main className="container py-8">
            <div className="max-w-5xl mx-auto space-y-6">
              <Button asChild variant="ghost" size="sm" className="-ml-2">
                <Link href="/komiteler">
                  <ArrowLeft className="mr-1 h-4 w-4" aria-hidden="true" />
                  Komiteler
                </Link>
              </Button>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="flex items-center gap-2 text-3xl font-heading font-bold">
                  <ListChecks className="h-7 w-7 text-primary" aria-hidden="true" />
                  İşlerim
                </h1>
                <Button asChild variant="outline">
                  <Link href="/komiteler/takvim">
                    <CalendarDays className="mr-2 h-4 w-4" aria-hidden="true" />
                    Takvim
                  </Link>
                </Button>
              </div>

              {meetings.length > 0 && (
                <section aria-labelledby="my-meetings" className="space-y-3">
                  <h2 id="my-meetings" className="text-lg font-semibold">
                    Yaklaşan toplantılarım ({meetings.length})
                  </h2>
                  <Card>
                    <CardContent className="divide-y p-0">
                      {meetings.map((m) => (
                        <Link
                          key={m.id}
                          href={`/komiteler/toplantilar/${m.id}`}
                          className="flex flex-col gap-1 p-4 hover:bg-muted/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div>
                            <p className="font-medium">{m.title}</p>
                            <p className="text-sm text-muted-foreground">
                              {m.committee?.name} · {formatActivityWhen(m)}
                            </p>
                          </div>
                          {m.my_attendance !== "davetli" && (
                            <span className="text-sm text-muted-foreground">{ATTENDANCE_LABELS[m.my_attendance]}</span>
                          )}
                        </Link>
                      ))}
                    </CardContent>
                  </Card>
                </section>
              )}

              {groups.length === 0 && (
                <Card>
                  <CardContent className="p-6 text-muted-foreground">
                    Bu dönem size atanmış bir görev yok. Görevleri komite başkanları atar.
                  </CardContent>
                </Card>
              )}

              {groups.map((group) => (
                <section key={group.bucket} aria-labelledby={`bucket-${group.bucket}`} className="space-y-3">
                  <h2
                    id={`bucket-${group.bucket}`}
                    className={group.bucket === "gecikmis" ? "text-lg font-semibold text-destructive" : "text-lg font-semibold"}
                  >
                    {MY_TASK_BUCKET_LABELS[group.bucket]} ({group.tasks.length})
                  </h2>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {group.tasks.map((task) => (
                      <TaskCard
                        key={task.id}
                        task={task}
                        today={today}
                        people={NO_PEOPLE}
                        projectTitle={task.project?.title}
                        href={taskLink(task.id)}
                        hideAssignees
                        context={
                          task.committee && (
                            <Link
                              href={`/komiteler/${encodeURIComponent(task.committee.slug)}?sekme=gorevler`}
                              className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:underline"
                            >
                              <span
                                className="h-2 w-2 rounded-full"
                                style={{ backgroundColor: task.committee.color }}
                                aria-hidden="true"
                              />
                              {task.committee.name}
                            </Link>
                          )
                        }
                        canChangeStatus={memberOf.has(task.committee_id)}
                        onStatusChange={(s) => changeStatus(task, s)}
                        busy={busyTaskId === task.id}
                      />
                    ))}
                  </div>
                </section>
              ))}

              <CalendarFeedCard />
            </div>
          </main>
        )}
      </div>
    </>
  );
}

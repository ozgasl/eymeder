import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Loader2, Printer } from "lucide-react";
import { SEO } from "@/components/SEO";
import { Navigation } from "@/components/Navigation";
import { Button } from "@/components/ui/button";
import { CommitteeAccessDenied } from "@/components/committees/CommitteeAccessDenied";
import { useCommitteeAccess } from "@/hooks/useCommitteeAccess";
import { usePeriodOverview } from "@/hooks/usePeriodOverview";
import { useToast } from "@/hooks/use-toast";
import { ACTIVITY_KIND_LABELS } from "@/lib/committees/calendar";
import { formatActivityWhen, formatPeriodDate, formatPeriodRange } from "@/lib/committees/format";
import { goalProgress } from "@/lib/committees/goals";
import { canViewAllCommittees } from "@/lib/committees/permissions";
import { committeeStats } from "@/lib/committees/report";
import { PROJECT_STATUS_LABELS, projectProgress, todayInIstanbul, type ProjectStatus } from "@/lib/committees/tasks";
import { committeeReportService, type PeriodProject } from "@/services/committeeReportService";
import { committeeService, type CommitteeWithMembers } from "@/services/committeeService";

// Yazdırılabilir dönem raporu (YK): her komite için kadro, hedefler ve
// ilerlemesi, projeler, gerçekleşen faaliyetler ve görev özeti. Tarayıcının
// "Yazdır → PDF olarak kaydet" seçeneğiyle PDF alınır.

function Bar({ percent }: { percent: number }) {
  return (
    <span className="inline-block h-2 w-24 overflow-hidden rounded bg-muted align-middle [print-color-adjust:exact]" aria-hidden="true">
      <span className="block h-full bg-primary [print-color-adjust:exact]" style={{ width: `${percent}%` }} />
    </span>
  );
}

export default function PeriodReportPage() {
  const { toast } = useToast();
  const { loading: accessLoading, access } = useCommitteeAccess();
  const allowed = canViewAllCommittees(access);
  const periodId = allowed ? (access.period?.id ?? null) : null;
  const { data: overview, error: overviewError } = usePeriodOverview(periodId);
  const [committees, setCommittees] = useState<CommitteeWithMembers[] | null>(null);
  const [projects, setProjects] = useState<PeriodProject[]>([]);
  const today = todayInIstanbul();

  useEffect(() => {
    if (!periodId) return;
    Promise.all([committeeService.listCommittees(periodId), committeeReportService.listPeriodProjects(periodId)])
      .then(([{ data, error }, p]) => {
        if (error) throw error;
        setCommittees(data);
        setProjects(p);
      })
      .catch((e: Error) => toast({ title: "Rapor yüklenemedi", description: e.message, variant: "destructive" }));
  }, [periodId, toast]);

  useEffect(() => {
    if (overviewError) toast({ title: "Rapor yüklenemedi", description: overviewError.message, variant: "destructive" });
  }, [overviewError, toast]);

  const sections = useMemo(() => {
    if (!committees || !overview) return [];
    return committees.map((c) => {
      const activities = overview.activities.filter((a) => a.committee_id === c.id);
      const tasks = overview.tasks.filter((t) => t.committee_id === c.id);
      return {
        committee: c,
        stats: committeeStats(c.id, overview, today),
        goals: overview.goals.filter((g) => g.committee_id === c.id).map((g) => ({ goal: g, progress: goalProgress(g, activities) })),
        projects: projects
          .filter((p) => p.committee_id === c.id)
          .map((p) => ({ project: p, progress: projectProgress(tasks.filter((t) => t.project_id === p.id)) })),
        realized: activities.filter((a) => a.status === "gerceklesti"),
        meetingsHeld: activities.filter((a) => a.kind === "toplanti" && a.status === "gerceklesti").length,
      };
    });
  }, [committees, overview, projects, today]);

  const ready = !!committees && !!overview;

  if (accessLoading || (allowed && periodId && !ready && !overviewError)) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <>
      <SEO title="Dönem Raporu - Komiteler - Mezunlar Derneği" description="Komite faaliyet dönemi raporu" />
      <div className="min-h-screen bg-background print:bg-white">
        <div className="print:hidden">
          <Navigation />
        </div>
        {!allowed || !access.period ? (
          <CommitteeAccessDenied />
        ) : (
          <main className="container py-8 print:max-w-none print:p-0">
            <div className="mx-auto max-w-4xl space-y-8 print:space-y-6 print:text-[11pt]">
              <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
                <Button asChild variant="ghost" size="sm" className="-ml-2">
                  <Link href="/komiteler/yk">
                    <ArrowLeft className="mr-1 h-4 w-4" aria-hidden="true" />
                    YK Paneli
                  </Link>
                </Button>
                <Button onClick={() => window.print()}>
                  <Printer className="mr-2 h-4 w-4" aria-hidden="true" />
                  Yazdır / PDF
                </Button>
              </div>

              <header className="space-y-1 border-b pb-4">
                <p className="text-sm text-muted-foreground">EYMEDER — Eyüboğlu Mezunları Derneği</p>
                <h1 className="text-3xl font-heading font-bold">Komite Faaliyet Raporu</h1>
                <p>
                  {access.period.name} · {formatPeriodRange(access.period)}
                </p>
                <p className="text-sm text-muted-foreground">Rapor tarihi: {formatPeriodDate(today)}</p>
              </header>

              <section aria-labelledby="summary" className="space-y-2">
                <h2 id="summary" className="text-xl font-semibold">
                  Özet
                </h2>
                <div className="overflow-x-auto print:overflow-visible">
                  <table className="w-full border-collapse text-sm">
                    <thead>
                      <tr className="border-b text-left">
                        <th className="py-2 pr-2">Komite</th>
                        <th className="py-2 pr-2 text-right">Hedef</th>
                        <th className="py-2 pr-2 text-right">Gerçekleşen faaliyet</th>
                        <th className="py-2 pr-2 text-right">Toplantı</th>
                        <th className="py-2 pr-2 text-right">Tamamlanan görev</th>
                        <th className="py-2 text-right">Açık / gecikmiş</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sections.map((s) => (
                        <tr key={s.committee.id} className="border-b">
                          <td className="py-1.5 pr-2">{s.committee.name}</td>
                          <td className="py-1.5 pr-2 text-right tabular-nums">
                            {s.stats.goalPercent === null ? "—" : `%${s.stats.goalPercent}`}
                          </td>
                          <td className="py-1.5 pr-2 text-right tabular-nums">{s.stats.realizedActivities}</td>
                          <td className="py-1.5 pr-2 text-right tabular-nums">{s.meetingsHeld}</td>
                          <td className="py-1.5 pr-2 text-right tabular-nums">{s.stats.doneTasks}</td>
                          <td className="py-1.5 text-right tabular-nums">
                            {s.stats.openTasks} / {s.stats.overdueTasks}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {sections.map((s) => {
                const chair = s.committee.members.find((m) => m.role === "baskan");
                const others = s.committee.members.filter((m) => m.role !== "baskan");
                return (
                  <section
                    key={s.committee.id}
                    aria-labelledby={`c-${s.committee.id}`}
                    className="space-y-3 border-t pt-6 print:break-inside-avoid-page"
                  >
                    <h2 id={`c-${s.committee.id}`} className="flex items-center gap-2 text-xl font-semibold">
                      <span
                        className="h-3 w-3 rounded-full [print-color-adjust:exact]"
                        style={{ backgroundColor: s.committee.color }}
                        aria-hidden="true"
                      />
                      {s.committee.name}
                    </h2>
                    {s.committee.purpose && <p className="text-muted-foreground">{s.committee.purpose}</p>}
                    <p className="text-sm">
                      <strong>Başkan:</strong> {chair?.member?.full_name ?? "—"}
                      {others.length > 0 && (
                        <>
                          {" · "}
                          <strong>Üyeler:</strong> {others.map((m) => m.member?.full_name ?? "İsimsiz üye").join(", ")}
                        </>
                      )}
                    </p>

                    {s.goals.length > 0 && (
                      <div>
                        <h3 className="font-semibold">Hedefler</h3>
                        <ul className="mt-1 space-y-1 text-sm">
                          {s.goals.map(({ goal, progress }) => (
                            <li key={goal.id} className="flex flex-wrap items-center gap-2">
                              <Bar percent={progress.percent} />
                              <span className="tabular-nums">
                                {progress.done}/{progress.target}
                              </span>
                              <span>{goal.title}</span>
                              <span className="text-muted-foreground">
                                ({formatPeriodDate(goal.year_starts_on)} – {formatPeriodDate(goal.year_ends_on)})
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {s.projects.length > 0 && (
                      <div>
                        <h3 className="font-semibold">Projeler</h3>
                        <ul className="mt-1 space-y-1 text-sm">
                          {s.projects.map(({ project, progress }) => (
                            <li key={project.id}>
                              {project.title} — {PROJECT_STATUS_LABELS[project.status as ProjectStatus] ?? project.status}
                              {progress.total > 0 && (
                                <span className="text-muted-foreground">
                                  {" "}
                                  · görevler {progress.done}/{progress.total}
                                </span>
                              )}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <div>
                      <h3 className="font-semibold">Gerçekleşen faaliyetler ({s.realized.length})</h3>
                      {s.realized.length === 0 ? (
                        <p className="text-sm text-muted-foreground">Kayıtlı gerçekleşen faaliyet yok.</p>
                      ) : (
                        <ul className="mt-1 space-y-1 text-sm">
                          {s.realized.map((a) => (
                            <li key={a.id}>
                              {formatActivityWhen(a)} — {a.title}{" "}
                              <span className="text-muted-foreground">({ACTIVITY_KIND_LABELS[a.kind]})</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <p className="text-sm">
                      <strong>Görevler:</strong> {s.stats.doneTasks} tamamlandı, {s.stats.openTasks} açık
                      {s.stats.overdueTasks > 0 && `, ${s.stats.overdueTasks} gecikmiş`}.
                    </p>
                  </section>
                );
              })}
            </div>
          </main>
        )}
      </div>
    </>
  );
}

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  CalendarCheck,
  ClipboardList,
  FileText,
  GanttChart,
  LayoutDashboard,
  Loader2,
  Target,
} from "lucide-react";
import { SEO } from "@/components/SEO";
import { Navigation } from "@/components/Navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AuditLogList } from "@/components/committees/AuditLogList";
import { TimelineChart, type TimelineGroup } from "@/components/committees/TimelineChart";
import { CommitteeAccessDenied } from "@/components/committees/CommitteeAccessDenied";
import { useCommitteeAccess } from "@/hooks/useCommitteeAccess";
import { usePeriodOverview } from "@/hooks/usePeriodOverview";
import { useToast } from "@/hooks/use-toast";
import { formatActivityWhen, formatPeriodRange } from "@/lib/committees/format";
import { goalProgress, overallGoalPercent } from "@/lib/committees/goals";
import { canViewAllCommittees } from "@/lib/committees/permissions";
import { committeeStats } from "@/lib/committees/report";
import { PROJECT_STATUS_LABELS, dueLabel, isOverdue, isProjectStatus, todayInIstanbul } from "@/lib/committees/tasks";
import { projectTone, resolveSpan } from "@/lib/committees/timeline";
import { committeeReportService, type AuditEntryRow, type PeriodProject } from "@/services/committeeReportService";
import { committeeService, type CommitteeWithMembers } from "@/services/committeeService";

// YK paneli: tüm komitelerin tek ekranda durumu — hedef ilerlemesi, açık ve
// gecikmiş görevler, son 30 günün toplantıları, son değişiklikler. Yalnızca
// YK/DK kadrosu ve admin (karar B, C); hepsi salt okunur (karar D).

function Stat({ icon: Icon, label, value, tone }: { icon: typeof Target; label: string; value: string; tone?: "danger" }) {
  return (
    <Card>
      <CardContent className="flex items-center gap-3 p-4">
        <Icon className={tone === "danger" ? "h-8 w-8 text-destructive" : "h-8 w-8 text-primary"} aria-hidden="true" />
        <div>
          <p className="text-2xl font-bold tabular-nums">{value}</p>
          <p className="text-sm text-muted-foreground">{label}</p>
        </div>
      </CardContent>
    </Card>
  );
}

export default function BoardDashboardPage() {
  const { toast } = useToast();
  const { loading: accessLoading, access } = useCommitteeAccess();
  const [committees, setCommittees] = useState<CommitteeWithMembers[] | null>(null);
  const [audit, setAudit] = useState<AuditEntryRow[]>([]);
  const [projects, setProjects] = useState<PeriodProject[]>([]);
  const allowed = canViewAllCommittees(access);
  const periodId = allowed ? (access.period?.id ?? null) : null;
  const { data: overview, error: overviewError } = usePeriodOverview(periodId);
  const today = todayInIstanbul();

  useEffect(() => {
    if (!periodId) return;
    committeeService.listCommittees(periodId).then(({ data, error }) => {
      if (error) toast({ title: "Komiteler yüklenemedi", description: error.message, variant: "destructive" });
      setCommittees(data);
    });
    committeeReportService
      .listPeriodProjects(periodId)
      .then(setProjects)
      .catch(() => setProjects([]));
    committeeReportService
      .listAudit({ limit: 30 })
      .then(setAudit)
      .catch(() => setAudit([]));
  }, [periodId, toast]);

  useEffect(() => {
    if (overviewError) toast({ title: "Özet yüklenemedi", description: overviewError.message, variant: "destructive" });
  }, [overviewError, toast]);

  const rows = useMemo(() => {
    if (!committees || !overview) return [];
    return committees.map((c) => ({ committee: c, stats: committeeStats(c.id, overview, today) }));
  }, [committees, overview, today]);

  // Proje zaman çizelgesi: komite sırasıyla, her komitenin projeleri (görevler komite sayfasında).
  const timelineGroups = useMemo<TimelineGroup[]>(
    () =>
      (committees ?? []).map((c) => ({
        id: c.id,
        title: c.name,
        color: c.color,
        rows: projects
          .filter((p) => p.committee_id === c.id)
          .map((p) => {
            const status = isProjectStatus(p.status) ? p.status : "planlandi";
            return {
              id: p.id,
              label: p.title,
              href: `/komiteler/${encodeURIComponent(c.slug)}?sekme=projeler`,
              kind: "project" as const,
              span: resolveSpan(p),
              tone: projectTone({ status, ends_on: p.ends_on }, today),
              statusLabel: PROJECT_STATUS_LABELS[status],
            };
          }),
      })),
    [committees, projects, today],
  );

  const totals = useMemo(() => {
    if (!overview) return null;
    const progress = overview.goals.map((g) => goalProgress(g, overview.activities.filter((a) => a.committee_id === g.committee_id)));
    return {
      goalPercent: overallGoalPercent(progress),
      open: rows.reduce((n, r) => n + r.stats.openTasks, 0),
      overdue: rows.reduce((n, r) => n + r.stats.overdueTasks, 0),
      meetings: rows.reduce((n, r) => n + r.stats.meetingsLast30, 0),
    };
  }, [overview, rows]);

  const people = useMemo(() => {
    const map = new Map<string, string>();
    committees?.forEach((c) => c.members.forEach((m) => map.set(m.user_id, m.member?.full_name ?? "İsimsiz üye")));
    return map;
  }, [committees]);
  const committeeById = useMemo(() => new Map((committees ?? []).map((c) => [c.id, c])), [committees]);

  const overdueTasks = useMemo(
    () =>
      (overview?.tasks ?? [])
        .filter((t) => isOverdue(t, today))
        .sort((a, b) => (a.due_on ?? "").localeCompare(b.due_on ?? "")),
    [overview, today],
  );

  if (accessLoading || (allowed && periodId && (!committees || !overview) && !overviewError)) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <>
      <SEO title="YK Paneli - Komiteler - Mezunlar Derneği" description="Komitelerin genel durumu" />
      <div className="min-h-screen bg-background">
        <Navigation />
        {!allowed || !access.period ? (
          <CommitteeAccessDenied />
        ) : (
          <main className="container py-8">
            <div className="max-w-6xl mx-auto space-y-6">
              <Button asChild variant="ghost" size="sm" className="-ml-2">
                <Link href="/komiteler">
                  <ArrowLeft className="mr-1 h-4 w-4" aria-hidden="true" />
                  Komiteler
                </Link>
              </Button>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="flex items-center gap-2 text-3xl font-heading font-bold">
                    <LayoutDashboard className="h-7 w-7 text-primary" aria-hidden="true" />
                    YK Paneli
                  </h1>
                  <p className="text-muted-foreground">
                    {access.period.name} · {formatPeriodRange(access.period)}
                  </p>
                </div>
                <Button asChild>
                  <Link href="/komiteler/yk/rapor">
                    <FileText className="mr-2 h-4 w-4" aria-hidden="true" />
                    Dönem Raporu
                  </Link>
                </Button>
              </div>

              {totals && (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <Stat icon={Target} label="Genel hedef ilerlemesi" value={totals.goalPercent === null ? "—" : `%${totals.goalPercent}`} />
                  <Stat icon={ClipboardList} label="Açık görev" value={String(totals.open)} />
                  <Stat
                    icon={AlertTriangle}
                    label="Gecikmiş görev"
                    value={String(totals.overdue)}
                    tone={totals.overdue > 0 ? "danger" : undefined}
                  />
                  <Stat icon={CalendarCheck} label="Son 30 günde toplantı" value={String(totals.meetings)} />
                </div>
              )}

              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Komiteler</CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Komite</TableHead>
                        <TableHead className="hidden md:table-cell">Başkan</TableHead>
                        <TableHead className="w-40">Hedef</TableHead>
                        <TableHead className="text-right">Açık</TableHead>
                        <TableHead className="text-right">Gecikmiş</TableHead>
                        <TableHead className="hidden text-right sm:table-cell">Toplantı (30 gün)</TableHead>
                        <TableHead className="hidden lg:table-cell">Sonraki faaliyet</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {rows.map(({ committee: c, stats }) => {
                        const chair = c.members.find((m) => m.role === "baskan");
                        return (
                          <TableRow key={c.id}>
                            <TableCell>
                              <Link href={`/komiteler/${encodeURIComponent(c.slug)}`} className="flex items-center gap-2 font-medium hover:underline">
                                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: c.color }} aria-hidden="true" />
                                {c.name}
                              </Link>
                              <span className="text-xs text-muted-foreground">{c.members.length} kişi</span>
                            </TableCell>
                            <TableCell className="hidden md:table-cell">{chair?.member?.full_name ?? "—"}</TableCell>
                            <TableCell>
                              {stats.goalPercent === null ? (
                                <span className="text-muted-foreground">—</span>
                              ) : (
                                <div className="flex items-center gap-2">
                                  <Progress value={stats.goalPercent} className="h-2" aria-label={`${c.name} hedef ilerlemesi`} />
                                  <span className="w-10 text-right text-sm tabular-nums">%{stats.goalPercent}</span>
                                </div>
                              )}
                            </TableCell>
                            <TableCell className="text-right tabular-nums">{stats.openTasks}</TableCell>
                            <TableCell className={stats.overdueTasks > 0 ? "text-right font-semibold text-destructive tabular-nums" : "text-right tabular-nums"}>
                              {stats.overdueTasks}
                            </TableCell>
                            <TableCell className="hidden text-right tabular-nums sm:table-cell">{stats.meetingsLast30}</TableCell>
                            <TableCell className="hidden text-sm lg:table-cell">
                              {stats.nextActivity ? (
                                <Link href={`/komiteler/toplantilar/${stats.nextActivity.id}`} className="hover:underline">
                                  {stats.nextActivity.title}
                                  <span className="block text-xs text-muted-foreground">
                                    {formatActivityWhen(stats.nextActivity)}
                                  </span>
                                </Link>
                              ) : (
                                <span className="text-muted-foreground">—</span>
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <GanttChart className="h-5 w-5 text-primary" aria-hidden="true" />
                    Proje Zaman Çizelgesi
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <TimelineChart
                    groups={timelineGroups}
                    today={today}
                    emptyText="Tarihli proje yok. Komiteler projelerine başlangıç ve bitiş tarihi girdikçe burada görünür."
                  />
                </CardContent>
              </Card>

              <div className="grid gap-6 lg:grid-cols-2">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-lg">
                      <AlertTriangle className="h-5 w-5 text-destructive" aria-hidden="true" />
                      Gecikmiş Görevler ({overdueTasks.length})
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-0 pb-2">
                    {overdueTasks.length === 0 ? (
                      <p className="p-4 text-sm text-muted-foreground">Gecikmiş görev yok.</p>
                    ) : (
                      <ul className="divide-y">
                        {overdueTasks.slice(0, 25).map((t) => {
                          const c = committeeById.get(t.committee_id);
                          const names = t.assignee_ids.map((id) => people.get(id)).filter(Boolean);
                          return (
                            <li key={t.id} className="px-4 py-3 text-sm">
                              <Link
                                href={c ? `/komiteler/${encodeURIComponent(c.slug)}?sekme=gorevler` : "/komiteler"}
                                className="font-medium hover:underline"
                              >
                                {t.title}
                              </Link>
                              <p className="text-muted-foreground">
                                {c?.name ?? "Komite"} · <span className="text-destructive">{dueLabel(t.due_on, today)}</span>
                                {names.length > 0 && ` · ${names.join(", ")}`}
                              </p>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">Son Değişiklikler</CardTitle>
                  </CardHeader>
                  <CardContent className="p-0 pb-2">
                    <AuditLogList entries={audit} showCommittee />
                  </CardContent>
                </Card>
              </div>
            </div>
          </main>
        )}
      </div>
    </>
  );
}

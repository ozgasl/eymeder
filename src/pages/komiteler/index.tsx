import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, CalendarDays, CalendarRange, ClipboardList, Crown, Eye, LayoutDashboard, ListChecks, Loader2, Target, Users } from "lucide-react";
import { SEO } from "@/components/SEO";
import { Navigation } from "@/components/Navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CommitteeAccessDenied } from "@/components/committees/CommitteeAccessDenied";
import { TrainingVideoDialog } from "@/components/committees/TrainingVideoDialog";
import { useCommitteeAccess } from "@/hooks/useCommitteeAccess";
import { useToast } from "@/hooks/use-toast";
import {
  COMMITTEE_ROLE_LABELS,
  boardPositionLabel,
  canViewAllCommittees,
  committeeRoleOf,
  compareBoardPositions,
  hasCommitteeModuleAccess,
} from "@/lib/committees/permissions";
import { formatPeriodRange } from "@/lib/committees/format";
import { committeeStats, type CommitteeStats } from "@/lib/committees/report";
import { todayInIstanbul } from "@/lib/committees/tasks";
import { usePeriodOverview } from "@/hooks/usePeriodOverview";
import { committeeService, type CommitteeWithMembers } from "@/services/committeeService";

function CommitteeCard({
  committee,
  roleLabel,
  stats,
}: {
  committee: CommitteeWithMembers;
  roleLabel: string | null;
  stats: CommitteeStats | null;
}) {
  const chair = committee.members.find((m) => m.role === "baskan");
  return (
    <Link href={`/komiteler/${committee.slug}`} className="group block focus:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-lg">
      <Card className="h-full overflow-hidden transition-shadow group-hover:shadow-md">
        <div className="h-1.5" style={{ backgroundColor: committee.color }} aria-hidden="true" />
        <CardHeader className="pb-3">
          <div className="flex items-start justify-between gap-2">
            <CardTitle className="text-lg leading-snug">{committee.name}</CardTitle>
            {roleLabel && (
              <Badge variant={roleLabel === COMMITTEE_ROLE_LABELS.baskan ? "default" : "secondary"} className="shrink-0">
                {roleLabel}
              </Badge>
            )}
          </div>
          {committee.purpose && <CardDescription className="line-clamp-2">{committee.purpose}</CardDescription>}
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
          <span className="flex items-center gap-1">
            <Crown className="h-4 w-4" aria-hidden="true" />
            {chair?.member?.full_name ?? "Başkan atanmadı"}
          </span>
          <span className="flex items-center gap-1">
            <Users className="h-4 w-4" aria-hidden="true" />
            {committee.members.length} kişi
          </span>
          {!committee.is_active && <Badge variant="outline">Pasif</Badge>}
          {stats && (
            <div className="flex w-full flex-wrap gap-x-4 gap-y-1 border-t pt-2">
              {stats.goalPercent !== null && (
                <span className="flex items-center gap-1" title="Hedef ilerlemesi">
                  <Target className="h-4 w-4" aria-hidden="true" />
                  Hedef %{stats.goalPercent}
                </span>
              )}
              <span className="flex items-center gap-1">
                <ClipboardList className="h-4 w-4" aria-hidden="true" />
                {stats.openTasks} açık görev
              </span>
              {stats.overdueTasks > 0 && (
                <span className="flex items-center gap-1 font-medium text-destructive">
                  <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                  {stats.overdueTasks} gecikmiş
                </span>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </Link>
  );
}

export default function CommitteesPage() {
  const { toast } = useToast();
  const { loading: accessLoading, access } = useCommitteeAccess();
  const [committees, setCommittees] = useState<CommitteeWithMembers[]>([]);
  const [loading, setLoading] = useState(true);
  const { data: overview } = usePeriodOverview(access.period?.id ?? null);
  const today = todayInIstanbul();
  const statsOf = (committeeId: string) => (overview ? committeeStats(committeeId, overview, today) : null);

  useEffect(() => {
    if (accessLoading) return;
    if (!access.period) {
      setLoading(false);
      return;
    }
    committeeService.listCommittees(access.period.id).then(({ data, error }) => {
      if (error) {
        toast({ title: "Komiteler yüklenemedi", description: error.message, variant: "destructive" });
      }
      setCommittees(data);
      setLoading(false);
    });
  }, [accessLoading, access.period, toast]);

  const { mine, others } = useMemo(() => {
    const mineList = committees.filter((c) => committeeRoleOf(access, c.id) !== null);
    const otherList = committees.filter((c) => committeeRoleOf(access, c.id) === null);
    return { mine: mineList, others: otherList };
  }, [committees, access]);

  if (accessLoading || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const viewAll = canViewAllCommittees(access);
  const boardBadges = [...access.board].sort(compareBoardPositions).map(boardPositionLabel);

  return (
    <>
      <SEO title="Komiteler - Mezunlar Derneği" description="EYMEDER komite çalışmaları" />
      <div className="min-h-screen bg-background">
        <Navigation />
        {!hasCommitteeModuleAccess(access) ? (
          <CommitteeAccessDenied />
        ) : (
          <main className="container py-8">
            <div className="max-w-6xl mx-auto space-y-8">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h1 className="text-3xl font-heading font-bold">Komiteler</h1>
                  <div className="flex flex-wrap gap-2">
                    <TrainingVideoDialog />
                    <Button asChild variant="outline">
                      <Link href="/komiteler/takvim">
                        <CalendarDays className="mr-2 h-4 w-4" aria-hidden="true" />
                        Takvim
                      </Link>
                    </Button>
                    {viewAll && (
                      <Button asChild variant="outline">
                        <Link href="/komiteler/yk">
                          <LayoutDashboard className="mr-2 h-4 w-4" aria-hidden="true" />
                          YK Paneli
                        </Link>
                      </Button>
                    )}
                    {mine.length > 0 && (
                      <Button asChild>
                        <Link href="/komiteler/islerim">
                          <ListChecks className="mr-2 h-4 w-4" aria-hidden="true" />
                          İşlerim
                        </Link>
                      </Button>
                    )}
                  </div>
                </div>
                {access.period && (
                  <p className="flex items-center gap-2 text-muted-foreground">
                    <CalendarRange className="h-4 w-4" aria-hidden="true" />
                    {access.period.name} · {formatPeriodRange(access.period)}
                  </p>
                )}
                {(boardBadges.length > 0 || access.isAdmin) && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {boardBadges.map((label) => (
                      <Badge key={label} variant="outline">{label}</Badge>
                    ))}
                    {access.isAdmin && <Badge variant="outline">Platform Admini</Badge>}
                  </div>
                )}
              </div>

              {mine.length > 0 && (
                <section className="space-y-4" aria-labelledby="my-committees">
                  <h2 id="my-committees" className="text-xl font-semibold">Komitelerim</h2>
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {mine.map((c) => {
                      const role = committeeRoleOf(access, c.id);
                      return (
                        <CommitteeCard
                          key={c.id}
                          committee={c}
                          roleLabel={role ? COMMITTEE_ROLE_LABELS[role] : null}
                          stats={statsOf(c.id)}
                        />
                      );
                    })}
                  </div>
                </section>
              )}

              {viewAll && others.length > 0 && (
                <section className="space-y-4" aria-labelledby="all-committees">
                  <div>
                    <h2 id="all-committees" className="text-xl font-semibold">
                      {mine.length > 0 ? "Diğer Komiteler" : "Tüm Komiteler"}
                    </h2>
                    <p className="flex items-center gap-1 text-sm text-muted-foreground">
                      <Eye className="h-4 w-4" aria-hidden="true" />
                      {access.isAdmin
                        ? "Admin olarak bu komitelerde başkanla aynı yetkiye sahipsiniz."
                        : "Kurul üyesi olarak bu komiteleri yalnızca görüntüleyebilirsiniz."}
                    </p>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {others.map((c) => (
                      <CommitteeCard key={c.id} committee={c} roleLabel={null} stats={statsOf(c.id)} />
                    ))}
                  </div>
                </section>
              )}

              {committees.length === 0 && (
                <p className="text-muted-foreground">Görüntülenecek komite yok.</p>
              )}
            </div>
          </main>
        )}
      </div>
    </>
  );
}

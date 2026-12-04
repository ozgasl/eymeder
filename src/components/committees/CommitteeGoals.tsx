import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, Pencil, Plus, Target } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { TabsContent } from "@/components/ui/tabs";
import { GoalDialog } from "@/components/committees/GoalDialog";
import { useToast } from "@/hooks/use-toast";
import { ACTIVITY_KIND_LABELS } from "@/lib/committees/calendar";
import { formatPeriodDate } from "@/lib/committees/format";
import { goalProgressMap, isCurrentGoalYear, periodGoalYears, type GoalProgress } from "@/lib/committees/goals";
import type { CommitteePermissions } from "@/lib/committees/permissions";
import { todayInIstanbul } from "@/lib/committees/tasks";
import type { StatsActivity } from "@/lib/committees/report";
import { committeeReportService, type CommitteeGoal } from "@/services/committeeReportService";

// Komite sayfasının "Hedefler" sekmesi: yıllık hedefler ve ilerlemesi.
// Başkan hedef ekler/düzenler; ilerleme faaliyetlerden hesaplanır.

export function GoalProgressRow({ goal, progress }: { goal: CommitteeGoal; progress: GoalProgress | undefined }) {
  const p = progress ?? { done: 0, planned: 0, target: goal.target_count, percent: 0 };
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-medium">{goal.title}</p>
        <p className="text-sm tabular-nums">
          <span className="font-semibold">{p.done}</span> / {p.target}
          {p.planned > 0 && <span className="text-muted-foreground"> · {p.planned} planlı</span>}
        </p>
      </div>
      <Progress value={p.percent} aria-label={`${goal.title}: ${p.target} hedeften ${p.done} gerçekleşti`} className="h-2" />
      <p className="text-xs text-muted-foreground">
        {goal.activity_kind
          ? `"${ACTIVITY_KIND_LABELS[goal.activity_kind]}" türündeki faaliyetler sayılır`
          : "Bu hedefe bağlanan faaliyetler sayılır"}
        {goal.description ? ` · ${goal.description}` : ""}
      </p>
    </div>
  );
}

interface CommitteeGoalsProps {
  committeeId: string;
  period: { id: string; starts_on: string; ends_on: string };
  permissions: CommitteePermissions;
}

export function CommitteeGoals({ committeeId, period, permissions }: CommitteeGoalsProps) {
  const { toast } = useToast();
  const [goals, setGoals] = useState<CommitteeGoal[]>([]);
  const [activities, setActivities] = useState<StatsActivity[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<CommitteeGoal | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const today = todayInIstanbul();

  const load = useCallback(async () => {
    try {
      const [g, a] = await Promise.all([
        committeeReportService.listGoals(period.id, committeeId),
        committeeReportService.listStatsActivities(period.id, committeeId),
      ]);
      setGoals(g);
      setActivities(a);
    } catch (e) {
      toast({ title: "Hedefler yüklenemedi", description: (e as Error).message, variant: "destructive" });
    }
  }, [committeeId, period.id, toast]);

  useEffect(() => {
    setLoading(true);
    load().finally(() => setLoading(false));
  }, [load]);

  const progress = useMemo(() => goalProgressMap(goals, activities), [goals, activities]);

  const years = useMemo(() => {
    const map = new Map<string, CommitteeGoal[]>();
    for (const g of goals) {
      const key = `${g.year_starts_on}|${g.year_ends_on}`;
      map.set(key, [...(map.get(key) ?? []), g]);
    }
    return [...map.entries()].map(([key, list]) => {
      const [starts_on, ends_on] = key.split("|");
      return { starts_on, ends_on, goals: list, current: isCurrentGoalYear({ year_starts_on: starts_on, year_ends_on: ends_on }, today) };
    });
  }, [goals, today]);

  const currentYearStart = useMemo(
    () =>
      periodGoalYears(period).find((y) => isCurrentGoalYear({ year_starts_on: y.starts_on, year_ends_on: y.ends_on }, today))
        ?.starts_on,
    [period, today],
  );

  const openNew = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  return (
    <TabsContent value="hedefler" className="mt-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted-foreground">
          Hedef ilerlemesi, "Gerçekleşti" olarak işaretlenen faaliyetlerden hesaplanır. Bir faaliyeti belirli bir hedefe
          bağlamak için faaliyet formundaki "Hedef" alanını kullanın.
        </p>
        {permissions.canManageContent && (
          <Button onClick={openNew}>
            <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
            Yeni Hedef
          </Button>
        )}
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-primary" aria-label="Yükleniyor" />
        </div>
      ) : years.length === 0 ? (
        <Card>
          <CardContent className="flex items-center gap-2 p-6 text-muted-foreground">
            <Target className="h-5 w-5" aria-hidden="true" />
            Bu dönem için sayısal hedef tanımlanmadı.
          </CardContent>
        </Card>
      ) : (
        years.map((year, i) => (
          <section key={year.starts_on} aria-labelledby={`goal-year-${i}`} className="space-y-3">
            <h2 id={`goal-year-${i}`} className="flex flex-wrap items-center gap-2 text-lg font-semibold">
              {formatPeriodDate(year.starts_on)} – {formatPeriodDate(year.ends_on)}
              {year.current && <Badge>Bu yıl</Badge>}
            </h2>
            <Card>
              <CardContent className="divide-y p-0">
                {year.goals.map((g) => (
                  <div key={g.id} className="flex items-start gap-3 p-4">
                    <div className="min-w-0 flex-1">
                      <GoalProgressRow goal={g} progress={progress.get(g.id)} />
                    </div>
                    {permissions.canManageContent && (
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => {
                          setEditing(g);
                          setDialogOpen(true);
                        }}
                        aria-label={`${g.title} hedefini düzenle`}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>
          </section>
        ))
      )}

      {permissions.canManageContent && (
        <GoalDialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          goal={editing}
          period={period}
          defaultYearStart={currentYearStart}
          onSave={async (input) => {
            if (editing) await committeeReportService.updateGoal(editing.id, input);
            else await committeeReportService.createGoal(committeeId, input);
            toast({ title: editing ? "Hedef güncellendi" : "Hedef eklendi" });
            await load();
          }}
          onDelete={
            editing
              ? async () => {
                  await committeeReportService.deleteGoal(editing.id);
                  toast({ title: "Hedef silindi" });
                  await load();
                }
              : undefined
          }
        />
      )}
    </TabsContent>
  );
}

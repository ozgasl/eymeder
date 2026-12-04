import { useEffect, useState } from "react";
import type { StatsActivity } from "@/lib/committees/report";
import { committeeReportService, type CommitteeGoal, type PeriodTask } from "@/services/committeeReportService";

// Dönem özeti için ortak veri (hedefler, faaliyetler, görevler): /komiteler
// kartları, YK paneli ve dönem raporu. RLS yalnızca görülebilen komitelerin
// kayıtlarını döndürür.

export interface PeriodOverview {
  goals: CommitteeGoal[];
  activities: StatsActivity[];
  tasks: PeriodTask[];
}

export function usePeriodOverview(periodId: string | null): {
  data: PeriodOverview | null;
  error: Error | null;
} {
  const [data, setData] = useState<PeriodOverview | null>(null);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    if (!periodId) return;
    let active = true;
    Promise.all([
      committeeReportService.listGoals(periodId),
      committeeReportService.listStatsActivities(periodId),
      committeeReportService.listPeriodTasks(periodId),
    ])
      .then(([goals, activities, tasks]) => active && setData({ goals, activities, tasks }))
      .catch((e: Error) => active && setError(e));
    return () => {
      active = false;
    };
  }, [periodId]);

  return { data, error };
}

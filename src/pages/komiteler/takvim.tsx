import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { AlarmClock, ArrowLeft, CalendarDays, ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { SEO } from "@/components/SEO";
import { Navigation } from "@/components/Navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { CommitteeAccessDenied } from "@/components/committees/CommitteeAccessDenied";
import { useCommitteeAccess } from "@/hooks/useCommitteeAccess";
import { useToast } from "@/hooks/use-toast";
import {
  ACTIVITY_KINDS,
  ACTIVITY_KIND_LABELS,
  addDays,
  addMonths,
  dueDateAsTimedItem,
  istanbulTime,
  itemsByDay,
  monthGrid,
  monthStartOf,
  rangeForDays,
  weekDays,
  type ActivityKind,
} from "@/lib/committees/calendar";
import { formatPeriodDate } from "@/lib/committees/format";
import { hasCommitteeModuleAccess } from "@/lib/committees/permissions";
import { todayInIstanbul } from "@/lib/committees/tasks";
import { cn } from "@/lib/utils";
import { committeeService, type Committee } from "@/services/committeeService";
import { committeeMeetingService } from "@/services/committeeMeetingService";

// Komite takvimi: görebildiğim tüm komitelerin faaliyetleri + görev son
// tarihleri. Ay / hafta / ajanda görünümleri; komite, tür ve "yalnızca benim"
// filtreleri. Tarihler ve saatler İstanbul'a göre.

type View = "ay" | "hafta" | "ajanda";
const ALL = "__all__";
const TASKS = "__gorev__";
const WEEKDAY_LABELS = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];

interface CalItem {
  key: string;
  title: string;
  starts_at: string;
  ends_at: string | null;
  all_day: boolean;
  color: string;
  href: string;
  label: string;
  committeeName: string;
  committeeSlug: string;
  kind: ActivityKind | "gorev";
  cancelled: boolean;
  mine: boolean;
}

const monthTitle = (monthStart: string) =>
  new Intl.DateTimeFormat("tr-TR", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${monthStart}T00:00:00Z`));

function ItemChip({ item, compact }: { item: CalItem; compact?: boolean }) {
  return (
    <Link
      href={item.href}
      className={cn(
        "flex items-center gap-1 truncate rounded px-1 py-0.5 text-left hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-primary",
        compact ? "text-[11px]" : "text-sm",
        item.cancelled && "line-through text-muted-foreground",
      )}
      title={`${item.title} · ${item.committeeName} · ${item.label}`}
    >
      <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: item.color }} aria-hidden="true" />
      {!item.all_day && <span className="shrink-0 tabular-nums text-muted-foreground">{istanbulTime(item.starts_at)}</span>}
      {item.kind === "gorev" && <AlarmClock className="h-3 w-3 shrink-0 text-muted-foreground" aria-label="Görev son tarihi" />}
      <span className="truncate">{item.title}</span>
    </Link>
  );
}

export default function CommitteeCalendarPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { loading: accessLoading, user, access } = useCommitteeAccess();
  const today = todayInIstanbul();

  const [view, setView] = useState<View>("ay");
  const [anchor, setAnchor] = useState(today);
  const [committeeFilter, setCommitteeFilter] = useState<string>(ALL);
  const [kindFilter, setKindFilter] = useState<string>(ALL);
  const [onlyMine, setOnlyMine] = useState(false);
  const [committees, setCommittees] = useState<Committee[]>([]);
  const [items, setItems] = useState<CalItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Küçük ekranda ay ızgarası okunmuyor: ajanda ile başla.
  useEffect(() => {
    if (window.matchMedia("(max-width: 640px)").matches) setView("ajanda");
  }, []);
  useEffect(() => {
    if (typeof router.query.komite === "string") setCommitteeFilter(router.query.komite);
  }, [router.query.komite]);

  const days = useMemo(() => {
    if (view === "hafta") return weekDays(anchor);
    if (view === "ay") return monthGrid(monthStartOf(anchor)).flat();
    const first = monthStartOf(anchor);
    const last = addDays(addMonths(first, 1), -1);
    const list: string[] = [];
    for (let d = first; d <= last; d = addDays(d, 1)) list.push(d);
    return list;
  }, [view, anchor]);

  const myCommitteeIds = useMemo(() => new Set(access.memberships.map((m) => m.committeeId)), [access.memberships]);

  const load = useCallback(async () => {
    if (!access.period || !user) return;
    const { from, to } = rangeForDays(days);
    try {
      const [activities, tasks] = await Promise.all([
        committeeMeetingService.listCalendarActivities(access.period.id, from, to),
        committeeMeetingService.listCalendarTasks(access.period.id, days[0], days[days.length - 1]),
      ]);
      setItems([
        ...activities.map<CalItem>((a) => ({
          key: `a-${a.id}`,
          title: a.title,
          starts_at: a.starts_at,
          ends_at: a.ends_at,
          all_day: a.all_day,
          color: a.committee?.color ?? "#64748b",
          href: `/komiteler/toplantilar/${a.id}`,
          label: ACTIVITY_KIND_LABELS[a.kind],
          committeeName: a.committee?.name ?? "",
          committeeSlug: a.committee?.slug ?? "",
          kind: a.kind,
          cancelled: a.status === "iptal",
          mine: myCommitteeIds.has(a.committee_id),
        })),
        ...tasks.map<CalItem>((t) => ({
          key: `t-${t.id}`,
          title: t.title,
          ...dueDateAsTimedItem(t.due_on),
          color: t.committee?.color ?? "#64748b",
          href: `/komiteler/${encodeURIComponent(t.committee?.slug ?? "")}?sekme=gorevler`,
          label: t.status === "tamamlandi" ? "Görev (tamamlandı)" : "Görev son tarihi",
          committeeName: t.committee?.name ?? "",
          committeeSlug: t.committee?.slug ?? "",
          kind: "gorev",
          cancelled: t.status === "tamamlandi",
          mine: t.assignee_ids.includes(user.id),
        })),
      ]);
    } catch (e) {
      toast({ title: "Takvim yüklenemedi", description: (e as Error).message, variant: "destructive" });
    }
  }, [access.period, user, days, myCommitteeIds, toast]);

  useEffect(() => {
    if (accessLoading) return;
    load().finally(() => setLoading(false));
  }, [accessLoading, load]);

  useEffect(() => {
    if (access.period) committeeService.listCommittees(access.period.id).then(({ data }) => setCommittees(data));
  }, [access.period]);

  const visible = useMemo(
    () =>
      items.filter(
        (i) =>
          (committeeFilter === ALL || i.committeeSlug === committeeFilter) &&
          (kindFilter === ALL || (kindFilter === TASKS ? i.kind === "gorev" : i.kind === kindFilter)) &&
          (!onlyMine || i.mine),
      ),
    [items, committeeFilter, kindFilter, onlyMine],
  );
  const byDay = useMemo(() => itemsByDay(visible, days), [visible, days]);

  const shift = (delta: number) =>
    setAnchor((a) => (view === "hafta" ? addDays(a, 7 * delta) : addMonths(monthStartOf(a), delta)));

  const heading =
    view === "hafta" ? `${formatPeriodDate(days[0])} – ${formatPeriodDate(days[6])}` : monthTitle(monthStartOf(anchor));

  if (accessLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <>
      <SEO title="Takvim - Komiteler - Mezunlar Derneği" description="Komite faaliyetleri takvimi" />
      <div className="min-h-screen bg-background">
        <Navigation />
        {!hasCommitteeModuleAccess(access) || !access.period ? (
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
              <h1 className="flex items-center gap-2 text-3xl font-heading font-bold">
                <CalendarDays className="h-7 w-7 text-primary" aria-hidden="true" />
                Takvim
              </h1>

              <div className="flex flex-wrap items-end gap-3">
                <div className="space-y-1">
                  <Label htmlFor="calendar-committee">Komite</Label>
                  <Select value={committeeFilter} onValueChange={setCommitteeFilter}>
                    <SelectTrigger id="calendar-committee" className="w-56">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ALL}>Tüm komiteler</SelectItem>
                      {committees.map((c) => (
                        <SelectItem key={c.id} value={c.slug}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="calendar-kind">Tür</Label>
                  <Select value={kindFilter} onValueChange={setKindFilter}>
                    <SelectTrigger id="calendar-kind" className="w-48">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ALL}>Tümü</SelectItem>
                      {ACTIVITY_KINDS.map((k) => (
                        <SelectItem key={k} value={k}>
                          {ACTIVITY_KIND_LABELS[k]}
                        </SelectItem>
                      ))}
                      <SelectItem value={TASKS}>Görev son tarihleri</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-center gap-2 pb-2">
                  <Switch id="calendar-mine" checked={onlyMine} onCheckedChange={setOnlyMine} />
                  <Label htmlFor="calendar-mine">Yalnızca benim</Label>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="icon" onClick={() => shift(-1)} aria-label="Önceki">
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <Button variant="outline" onClick={() => setAnchor(today)}>
                    Bugün
                  </Button>
                  <Button variant="outline" size="icon" onClick={() => shift(1)} aria-label="Sonraki">
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                  <h2 className="ml-2 text-xl font-semibold capitalize" aria-live="polite">
                    {heading}
                  </h2>
                </div>
                <ToggleGroup type="single" value={view} onValueChange={(v) => v && setView(v as View)} aria-label="Görünüm">
                  <ToggleGroupItem value="ay">Ay</ToggleGroupItem>
                  <ToggleGroupItem value="hafta">Hafta</ToggleGroupItem>
                  <ToggleGroupItem value="ajanda">Ajanda</ToggleGroupItem>
                </ToggleGroup>
              </div>

              {loading ? (
                <div className="flex justify-center py-12">
                  <Loader2 className="h-6 w-6 animate-spin text-primary" aria-label="Yükleniyor" />
                </div>
              ) : view === "ajanda" ? (
                <Card>
                  <CardContent className="divide-y p-0">
                    {days.filter((d) => (byDay.get(d) ?? []).length > 0).length === 0 && (
                      <p className="p-6 text-muted-foreground">Bu ay için kayıt yok.</p>
                    )}
                    {days
                      .filter((d) => (byDay.get(d) ?? []).length > 0)
                      .map((d) => (
                        <section key={d} aria-label={formatPeriodDate(d)} className="flex flex-col gap-2 p-4 sm:flex-row">
                          <h3 className={cn("w-40 shrink-0 font-medium", d === today && "text-primary")}>
                            {formatPeriodDate(d)}
                            <span className="block text-sm font-normal text-muted-foreground">
                              {WEEKDAY_LABELS[(new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7]}
                            </span>
                          </h3>
                          <ul className="min-w-0 flex-1 space-y-1">
                            {(byDay.get(d) ?? []).map((item) => (
                              <li key={item.key} className="flex flex-wrap items-center gap-x-2">
                                <ItemChip item={item} />
                                <span className="text-xs text-muted-foreground">
                                  {item.committeeName} · {item.label}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </section>
                      ))}
                  </CardContent>
                </Card>
              ) : (
                <div className="overflow-hidden rounded-lg border">
                  <div className="grid grid-cols-7 border-b bg-muted/50 text-center text-xs font-medium">
                    {WEEKDAY_LABELS.map((d) => (
                      <div key={d} className="py-2">
                        {d}
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-7">
                    {days.map((d) => {
                      const dayItems = byDay.get(d) ?? [];
                      const outside = view === "ay" && d.slice(0, 7) !== anchor.slice(0, 7);
                      const limit = view === "ay" ? 3 : 50;
                      return (
                        <div
                          key={d}
                          className={cn(
                            "min-h-24 space-y-0.5 border-b border-r p-1",
                            view === "hafta" && "min-h-64",
                            outside && "bg-muted/30 text-muted-foreground",
                          )}
                        >
                          <div
                            className={cn(
                              "mb-1 flex h-6 w-6 items-center justify-center rounded-full text-xs",
                              d === today && "bg-primary font-semibold text-primary-foreground",
                            )}
                          >
                            {Number(d.slice(8))}
                          </div>
                          {dayItems.slice(0, limit).map((item) => (
                            <ItemChip key={item.key} item={item} compact />
                          ))}
                          {dayItems.length > limit && (
                            <button
                              type="button"
                              className="px-1 text-[11px] text-primary hover:underline"
                              onClick={() => {
                                setAnchor(d);
                                setView("hafta");
                              }}
                            >
                              +{dayItems.length - limit} daha
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </main>
        )}
      </div>
    </>
  );
}

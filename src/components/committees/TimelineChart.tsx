import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatPeriodDate } from "@/lib/committees/format";
import {
  TIMELINE_SPANS,
  barPosition,
  monthTicks,
  timelineWindow,
  todayPosition,
  windowLabel,
  type ResolvedSpan,
  type TimelineSpan,
  type TimelineTone,
} from "@/lib/committees/timeline";
import { cn } from "@/lib/utils";

// Zaman çizelgesi (Faz 5d): proje ve görev çubukları. Yeni kütüphane yok;
// konumlar yüzdeyle (src/lib/committees/timeline.ts). Dar ekranda yatay
// kaydırılır, ad sütunu sabit kalır. Her çubuğun metin karşılığı ekran
// okuyucuya ve fareyle üzerine gelene verilir.

export interface TimelineRow {
  id: string;
  label: string;
  href?: string;
  kind: "project" | "task";
  span: ResolvedSpan | null;
  tone: TimelineTone;
  statusLabel: string;
}

export interface TimelineGroup {
  id: string;
  /** Verilirse grup başlığı satırı çizilir (YK panelinde komite adı). */
  title?: string;
  color?: string;
  rows: TimelineRow[];
}

const TONE_CLASSES: Record<TimelineTone, string> = {
  planned: "bg-primary/35",
  active: "bg-primary",
  waiting: "bg-amber-500",
  done: "bg-emerald-600/70",
  cancelled: "bg-muted-foreground/40",
  overdue: "bg-destructive",
};

const LEGEND: { tone: TimelineTone; label: string }[] = [
  { tone: "planned", label: "Planlandı / yapılacak" },
  { tone: "active", label: "Devam ediyor" },
  { tone: "waiting", label: "Beklemede / engelli" },
  { tone: "overdue", label: "Gecikmiş" },
  { tone: "done", label: "Tamamlandı" },
];

function spanText(span: ResolvedSpan): string {
  if (span.shape === "end") return `son tarih ${formatPeriodDate(span.end)}`;
  if (span.shape === "start") return `başlangıç ${formatPeriodDate(span.start)}`;
  return `${formatPeriodDate(span.start)} – ${formatPeriodDate(span.end)}`;
}

interface TimelineChartProps {
  groups: TimelineGroup[];
  today: string;
  emptyText: string;
}

export function TimelineChart({ groups, today, emptyText }: TimelineChartProps) {
  const [span, setSpan] = useState<TimelineSpan>(6);
  const [offset, setOffset] = useState(0);
  const range = useMemo(() => timelineWindow(today, span, offset), [today, span, offset]);
  const ticks = useMemo(() => monthTicks(range), [range]);
  const todayLeft = todayPosition(today, range);

  const visibleGroups = groups.filter((g) => g.rows.length > 0);
  const undated = groups.reduce((n, g) => n + g.rows.filter((r) => !r.span).length, 0);
  const dated = visibleGroups.map((g) => ({ ...g, rows: g.rows.filter((r) => r.span) })).filter((g) => g.rows.length > 0);

  const grid = (
    <>
      {ticks.map((t) => (
        <span key={t.key} className="absolute inset-y-0 border-l border-border/60" style={{ left: `${t.left}%` }} aria-hidden="true" />
      ))}
      {todayLeft !== null && (
        <span className="absolute inset-y-0 w-px bg-destructive/70" style={{ left: `${todayLeft}%` }} aria-hidden="true" />
      )}
    </>
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon" onClick={() => setOffset((o) => o - 1)} aria-label="Önceki aralık">
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </Button>
          <Button variant="outline" size="sm" onClick={() => setOffset(0)} disabled={offset === 0}>
            Bugün
          </Button>
          <Button variant="outline" size="icon" onClick={() => setOffset((o) => o + 1)} aria-label="Sonraki aralık">
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Button>
          <span className="ml-2 text-sm font-medium" aria-live="polite">
            {windowLabel(range)}
          </span>
        </div>
        <div className="flex gap-1" role="group" aria-label="Aralık uzunluğu">
          {TIMELINE_SPANS.map((s) => (
            <Button
              key={s}
              variant={s === span ? "default" : "outline"}
              size="sm"
              aria-pressed={s === span}
              onClick={() => {
                setSpan(s);
                setOffset(0);
              }}
            >
              {s} ay
            </Button>
          ))}
        </div>
      </div>

      {dated.length === 0 ? (
        <p className="rounded-lg border p-6 text-sm text-muted-foreground">{emptyText}</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <div className="-mb-px min-w-[720px]">
            <div className="flex border-b bg-muted/40 text-xs text-muted-foreground">
              <div className="sticky left-0 z-10 w-36 shrink-0 sm:w-56 bg-muted px-3 py-2 font-medium">Ad</div>
              <div className="relative flex-1" aria-hidden="true">
                {ticks.map((t) => (
                  <span
                    key={t.key}
                    className="absolute inset-y-0 truncate border-l border-border/60 px-1.5 py-2"
                    style={{ left: `${t.left}%`, width: `${t.width}%` }}
                  >
                    {t.label}
                    {t.year !== null && ` ${t.year}`}
                  </span>
                ))}
              </div>
            </div>

            <ul>
              {dated.map((group) => (
                <li key={group.id}>
                  {group.title && (
                    <div className="flex border-b bg-muted/20">
                      <div className="sticky left-0 z-10 flex w-36 shrink-0 sm:w-56 items-center gap-2 bg-muted px-3 py-1.5 text-sm font-semibold">
                        {group.color && (
                          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: group.color }} aria-hidden="true" />
                        )}
                        <span className="truncate">{group.title}</span>
                      </div>
                      <div className="relative flex-1">{grid}</div>
                    </div>
                  )}
                  <ul>
                    {group.rows.map((row) => {
                      const s = row.span as ResolvedSpan;
                      const bar = barPosition(s, range);
                      const description = `${row.kind === "project" ? "Proje" : "Görev"}: ${spanText(s)}, ${row.statusLabel}`;
                      const single = s.shape !== "range";
                      return (
                        <li key={row.id} className="flex border-b">
                          <div
                            className={cn(
                              "sticky left-0 z-10 w-36 shrink-0 sm:w-56 bg-background px-3 py-1.5 text-sm",
                              row.kind === "task" && "pl-7 text-muted-foreground",
                              row.kind === "project" && "font-medium",
                            )}
                          >
                            {row.href ? (
                              <Link
                                href={row.href}
                                className={cn("block truncate hover:underline", row.tone === "cancelled" && "line-through")}
                                title={row.label}
                              >
                                {row.label}
                              </Link>
                            ) : (
                              <span className={cn("block truncate", row.tone === "cancelled" && "line-through")} title={row.label}>
                                {row.label}
                              </span>
                            )}
                            <span className="sr-only">{description}</span>
                          </div>
                          <div className="relative min-h-[2rem] flex-1" title={`${row.label} — ${description}`}>
                            {grid}
                            {bar === null ? (
                              <span className="absolute inset-y-0 left-2 flex items-center text-xs italic text-muted-foreground">
                                {s.end < range.start ? "← bu aralıktan önce" : "bu aralıktan sonra →"}
                              </span>
                            ) : single ? (
                              <span
                                className={cn(
                                  "absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 border-2 border-background",
                                  s.shape === "end" ? "rotate-45" : "rounded-full",
                                  TONE_CLASSES[row.tone],
                                )}
                                style={{ left: `${bar.left + bar.width / 2}%` }}
                                aria-hidden="true"
                              />
                            ) : (
                              <span
                                className={cn(
                                  "absolute top-1/2 -translate-y-1/2 rounded",
                                  row.kind === "project" ? "h-4" : "h-2.5",
                                  bar.clippedStart && "rounded-l-none",
                                  bar.clippedEnd && "rounded-r-none",
                                  TONE_CLASSES[row.tone],
                                )}
                                style={{ left: `${bar.left}%`, width: `max(${bar.width}%, 4px)` }}
                                aria-hidden="true"
                              />
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {LEGEND.map((l) => (
          <span key={l.tone} className="flex items-center gap-1.5">
            <span className={cn("h-2.5 w-4 rounded-sm", TONE_CLASSES[l.tone])} aria-hidden="true" />
            {l.label}
          </span>
        ))}
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rotate-45 bg-primary" aria-hidden="true" />
          Yalnız son tarih
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-px bg-destructive/70" aria-hidden="true" />
          Bugün
        </span>
      </div>
      {undated > 0 && (
        <p className="text-xs text-muted-foreground">
          Tarihi girilmemiş {undated} kayıt çizelgede gösterilmiyor; başlangıç ya da bitiş tarihi eklenince görünür.
        </p>
      )}
    </div>
  );
}

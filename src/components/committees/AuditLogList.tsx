import Link from "next/link";
import { History } from "lucide-react";
import { changedFieldsText, describeAudit } from "@/lib/committees/audit";
import type { AuditEntryRow } from "@/services/committeeReportService";

// Değişiklik geçmişi satırları: "Ayşe Y. · Görev güncelledi: Saha kirala
// (değişen: son tarih) · 4 Ara 14:05". showCommittee: YK panelinde komite adı.

const timeFormatter = new Intl.DateTimeFormat("tr-TR", {
  timeZone: "Europe/Istanbul",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function AuditLogList({
  entries,
  showCommittee = false,
  emptyText = "Henüz kayıtlı değişiklik yok.",
}: {
  entries: AuditEntryRow[];
  showCommittee?: boolean;
  emptyText?: string;
}) {
  if (entries.length === 0) {
    return (
      <p className="flex items-center gap-2 p-4 text-sm text-muted-foreground">
        <History className="h-4 w-4" aria-hidden="true" />
        {emptyText}
      </p>
    );
  }
  return (
    <ol className="divide-y">
      {entries.map((e) => {
        const fields = e.action === "guncelledi" ? changedFieldsText(e.diff) : null;
        return (
          <li key={e.id} className="flex flex-col gap-0.5 px-4 py-3 text-sm sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
            <div className="min-w-0">
              {showCommittee && e.committee && (
                <Link
                  href={`/komiteler/${encodeURIComponent(e.committee.slug)}`}
                  className="mr-2 inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:underline"
                >
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: e.committee.color }} aria-hidden="true" />
                  {e.committee.name}
                </Link>
              )}
              <span className="font-medium">{e.actor?.full_name ?? "Sistem"}</span>{" "}
              <span className="break-words">{describeAudit(e)}</span>
              {fields && <span className="text-muted-foreground"> (değişen: {fields})</span>}
            </div>
            <time dateTime={e.created_at} className="shrink-0 text-xs text-muted-foreground">
              {timeFormatter.format(new Date(e.created_at))}
            </time>
          </li>
        );
      })}
    </ol>
  );
}

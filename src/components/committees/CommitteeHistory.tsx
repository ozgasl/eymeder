import { useEffect, useState } from "react";
import { History, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AuditLogList } from "@/components/committees/AuditLogList";
import { committeeReportService, type AuditEntryRow } from "@/services/committeeReportService";

// Komitenin son değişiklikleri ("kim neyi değiştirdi"). Komiteyi gören herkes görür.

const PAGE = 15;

export function CommitteeHistory({ committeeId }: { committeeId: string }) {
  const [entries, setEntries] = useState<AuditEntryRow[] | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    committeeReportService
      .listAudit({ committeeId, limit: limit + 1 })
      .then((rows) => !cancelled && setEntries(rows))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [committeeId, limit]);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <History className="h-5 w-5 text-primary" aria-hidden="true" />
          Son Değişiklikler
        </CardTitle>
      </CardHeader>
      <CardContent className="p-0 pb-2">
        {failed ? (
          <p className="p-4 text-sm text-muted-foreground">Değişiklik geçmişi yüklenemedi.</p>
        ) : entries === null ? (
          <div className="flex justify-center py-6">
            <Loader2 className="h-5 w-5 animate-spin text-primary" aria-label="Yükleniyor" />
          </div>
        ) : (
          <>
            <AuditLogList entries={entries.slice(0, limit)} />
            {entries.length > limit && (
              <div className="px-4 pt-2">
                <Button variant="ghost" size="sm" onClick={() => setLimit((l) => l + PAGE)}>
                  Daha fazla göster
                </Button>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

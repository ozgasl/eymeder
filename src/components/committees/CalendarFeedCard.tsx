import { useEffect, useState } from "react";
import { CalendarSync, Copy, Loader2, RefreshCw, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { formatPeriodDate } from "@/lib/committees/format";
import { istanbulDate } from "@/lib/committees/calendar";
import { committeeMeetingService } from "@/services/committeeMeetingService";

// Kişisel takvim aboneliği (ICS). Bağlantı yalnızca oluşturulduğunda
// gösterilir (sunucuda özeti saklanır); kaybedilirse yenisi oluşturulur ve
// eskisi geçersiz olur.

export function CalendarFeedCard() {
  const { toast } = useToast();
  const [status, setStatus] = useState<{ active: boolean; createdAt: string | null } | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    committeeMeetingService.getFeedStatus().then(setStatus);
  }, []);

  const create = async () => {
    if (status?.active && !window.confirm("Yeni bağlantı oluşturulursa eski bağlantı çalışmayı bırakır. Devam edilsin mi?")) return;
    setBusy(true);
    try {
      const result = await committeeMeetingService.createFeed();
      setUrl(result.url);
      setStatus({ active: true, createdAt: new Date().toISOString() });
    } catch (e) {
      toast({ title: "Bağlantı oluşturulamadı", description: (e as Error).message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const revoke = async () => {
    if (!window.confirm("Takvim aboneliği kapatılsın mı? Takvim uygulamanız artık güncellenmez.")) return;
    setBusy(true);
    try {
      await committeeMeetingService.revokeFeed();
      setUrl(null);
      setStatus({ active: false, createdAt: null });
      toast({ title: "Abonelik kapatıldı" });
    } catch (e) {
      toast({ title: "Kapatılamadı", description: (e as Error).message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    if (!url) return;
    await navigator.clipboard.writeText(url);
    toast({ title: "Bağlantı kopyalandı" });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <CalendarSync className="h-5 w-5 text-primary" aria-hidden="true" />
          Takvimime ekle
        </CardTitle>
        <CardDescription>
          Komitelerinizin faaliyetleri ve size atanan görevlerin son tarihleri Google Takvim, Apple Takvim veya
          Outlook'ta kendiliğinden güncellenir. Bağlantıyı kimseyle paylaşmayın.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {url && (
          <div className="space-y-2">
            <div className="flex gap-2">
              <Input value={url} readOnly aria-label="Takvim abonelik bağlantısı" onFocus={(e) => e.currentTarget.select()} />
              <Button type="button" variant="outline" onClick={copy}>
                <Copy className="mr-2 h-4 w-4" aria-hidden="true" />
                Kopyala
              </Button>
            </div>
            <p className="text-sm text-muted-foreground">
              Bu bağlantı yalnızca şimdi gösteriliyor. Takvim uygulamanızda "URL ile takvim ekle / abone ol" seçeneğine
              yapıştırın.
            </p>
          </div>
        )}
        {!url && status?.active && status.createdAt && (
          <p className="text-sm text-muted-foreground">
            {formatPeriodDate(istanbulDate(status.createdAt))} tarihinde oluşturulmuş bir aboneliğiniz var.
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={create} disabled={busy || status === null}>
            {busy ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <RefreshCw className="mr-2 h-4 w-4" aria-hidden="true" />
            )}
            {status?.active ? "Yeni bağlantı oluştur" : "Abonelik bağlantısı oluştur"}
          </Button>
          {status?.active && (
            <Button type="button" variant="ghost" onClick={revoke} disabled={busy}>
              <XCircle className="mr-2 h-4 w-4" aria-hidden="true" />
              Aboneliği kapat
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

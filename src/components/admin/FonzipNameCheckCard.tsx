import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import type { NameCheckReport, NameCheckRow } from "@/lib/fonzipNameCheck";

const RESULT_LABEL: Record<NameCheckRow["result"], string> = {
  match: "eşleşiyor",
  partial: "kısmen (ad ya da soyad)",
  mismatch: "eşleşmiyor",
  unknown: "Fonzip'te ad yok",
};

function RowList({ rows }: { rows: NameCheckRow[] }) {
  return (
    <ul className="mt-1 space-y-1 text-muted-foreground">
      {rows.map((r) => (
        <li key={r.profileId}>
          <strong className="text-foreground">{r.ourName?.trim() || "(adsız)"}</strong> ↔ Fonzip: {r.fonzipName || "(ad yok)"}
          {" · "}
          {RESULT_LABEL[r.result]}
          {" · "}
          {r.via === "membership_no" ? `no ${r.membershipNo}` : "e-posta ile"}
          {r.emailMatches ? " · e-posta aynı" : ""}
          {r.tier === "dernek_uyesi" ? " · dernek üyesi" : ""}
        </li>
      ))}
    </ul>
  );
}

/**
 * Staff tool, read-only: compares each member's name with the name on the
 * Fonzip record they're paired with. Measures what a "membership number must
 * also match the name" rule would do before it is switched on.
 */
export function FonzipNameCheckCard() {
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<NameCheckReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch("/api/admin/fonzip-name-check", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token || ""}` },
        body: "{}",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Kontrol başarısız oldu.");
      setReport(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const c = report?.counts;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Fonzip isim kontrolü (rapor)</CardTitle>
        <CardDescription>
          Her üyenin adını eşleştiği Fonzip kaydındaki adla karşılaştırır; hiçbir şey yazılmaz. Kural: okul
          numarasıyla bulunan Fonzip kaydı, ilk adı üyenin adında geçiyorsa ya da e-postası aynıysa üyeye ait
          sayılır (soyadı evlilikle değişebilir). Tutmayanlar otomatik dernek üyesi yapılmaz.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <Button variant="outline" onClick={run} disabled={busy}>
          {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
          Raporu çalıştır
        </Button>

        {error && <p className="text-sm text-destructive">{error}</p>}

        {report && c && (
          <div className="space-y-3 text-sm">
            <ul className="list-disc pl-5 text-muted-foreground">
              <li>
                {report.fonzipUsers} Fonzip kullanıcısı, {report.profiles} profil: {report.paired} eşleşti, {report.unpaired} eşleşmedi
                {" "}(ad alanı: {report.fonzipNameFields})
              </li>
              <li>
                Okul numarasıyla eşleşen: {c.membership_no.match} ad eşleşiyor, {c.membership_no.partial} kısmen,{" "}
                {c.membership_no.mismatch} eşleşmiyor, {c.membership_no.unknown} Fonzip'te ad yok
              </li>
              <li>
                E-postayla eşleşen: {c.email.match} ad eşleşiyor, {c.email.partial} kısmen, {c.email.mismatch} eşleşmiyor,{" "}
                {c.email.unknown} Fonzip'te ad yok
              </li>
            </ul>

            <div>
              <p className="font-medium">
                Kurala takılan dernek üyeleri ({report.wouldFailToday.length})
              </p>
              <p className="text-muted-foreground">
                Okul numarasıyla eşleşip Fonzip kaydındaki ilk adı da e-postası da tutmayan dernek üyeleri. Bir sonraki
                Fonzip kontrolünde üyelikleri otomatik doğrulanmaz; elle bakılmalı.
              </p>
              {report.wouldFailToday.length > 0 ? <RowList rows={report.wouldFailToday} /> : <p className="text-muted-foreground">Yok.</p>}
            </div>

            <details>
              <summary className="cursor-pointer">Tam eşleşmeyen tüm eşleşmeler ({report.needsReview.length})</summary>
              <RowList rows={report.needsReview} />
            </details>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

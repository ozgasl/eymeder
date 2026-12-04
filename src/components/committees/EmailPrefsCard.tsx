import { useEffect, useRef, useState } from "react";
import { Mail } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { EMAIL_PREFS_ANCHOR, type EmailPrefs } from "@/lib/committees/emailPrefs";

// Komite e-posta tercihleri (Faz 5c), profil sayfasında. Yalnızca komite
// e-postası alabilecek kişilere görünür (komite üyesi, YK/DK, yönetici).
// Anahtar değişince hemen kaydedilir; uygulama içi bildirimler sürer.

const API = "/api/committees/email-prefs";

async function authHeader() {
  const { data: { session } } = await supabase.auth.getSession();
  return { Authorization: `Bearer ${session?.access_token || ""}` };
}

const OPTIONS: { key: keyof EmailPrefs; label: string; hint: string }[] = [
  {
    key: "instant",
    label: "Anlık e-postalar",
    hint: "Size görev atandığında, toplantıya çağrıldığınızda ya da toplantı değiştiğinde, tutanak yayınlandığında.",
  },
  {
    key: "digest",
    label: "Sabah özeti",
    hint: "Her sabah 08:00'de gecikmiş ve yaklaşan görevleriniz ile yarınki toplantılarınız (iş yoksa gönderilmez).",
  },
];

export function EmailPrefsCard() {
  const { toast } = useToast();
  const [prefs, setPrefs] = useState<EmailPrefs | null>(null);
  const [saving, setSaving] = useState(false);
  const card = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const res = await fetch(API, { headers: await authHeader() });
      if (!res.ok || cancelled) return;
      const data: EmailPrefs & { relevant: boolean } = await res.json();
      if (data.relevant) setPrefs({ instant: data.instant, digest: data.digest });
    })().catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  // E-postadaki bağlantı (#e-posta-tercihleri) kart yüklendikten sonra kaydırsın.
  useEffect(() => {
    if (prefs && window.location.hash === `#${EMAIL_PREFS_ANCHOR}`) {
      card.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [prefs]);

  if (!prefs) return null;

  const change = async (key: keyof EmailPrefs, value: boolean) => {
    const before = prefs;
    const next = { ...prefs, [key]: value };
    setPrefs(next);
    setSaving(true);
    try {
      const res = await fetch(API, {
        method: "PUT",
        headers: { "Content-Type": "application/json", ...(await authHeader()) },
        body: JSON.stringify(next),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Kaydedilemedi.");
      toast({ title: value ? "E-postalar açıldı" : "E-postalar kapatıldı" });
    } catch (e) {
      setPrefs(before);
      toast({ title: "Tercih kaydedilemedi", description: (e as Error).message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card id={EMAIL_PREFS_ANCHOR} ref={card} className="mx-auto mb-6 max-w-3xl scroll-mt-24">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Mail className="h-6 w-6" aria-hidden="true" />
          Komite e-postaları
        </CardTitle>
        <CardDescription>
          Hangi komite e-postalarını alacağınızı seçin. Kapatsanız da bildirimler sitede (zil simgesi) görünmeye devam eder.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {OPTIONS.map((o) => (
          <div key={o.key} className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <Label htmlFor={`email-pref-${o.key}`} className="text-base">
                {o.label}
              </Label>
              <p id={`email-pref-${o.key}-hint`} className="text-sm text-muted-foreground">
                {o.hint}
              </p>
            </div>
            <Switch
              id={`email-pref-${o.key}`}
              checked={prefs[o.key]}
              onCheckedChange={(v) => change(o.key, v)}
              disabled={saving}
              aria-describedby={`email-pref-${o.key}-hint`}
            />
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

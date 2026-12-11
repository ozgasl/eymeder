import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Eye } from "lucide-react";

type Pref = "show_email" | "show_phone";

// Üye, e-posta ve telefonunu diğer dernek üyelerinden gizleyebilir.
// Kendisi ve yönetim her zaman görür (member_profiles görünümü uygular).
export function PrivacyPreferencesCard() {
  const { toast } = useToast();
  const [userId, setUserId] = useState<string | null>(null);
  const [prefs, setPrefs] = useState<Record<Pref, boolean>>({ show_email: true, show_phone: true });
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState<Pref | null>(null);

  useEffect(() => {
    (async () => {
      const { data: auth } = await supabase.auth.getUser();
      const id = auth.user?.id;
      if (!id) return;
      setUserId(id);
      const { data } = await supabase.from("profiles").select("show_email, show_phone").eq("id", id).maybeSingle();
      if (data) {
        setPrefs({ show_email: data.show_email !== false, show_phone: data.show_phone !== false });
        setLoaded(true);
      }
    })();
  }, []);

  const toggle = async (key: Pref, value: boolean) => {
    if (!userId) return;
    setSaving(key);
    const previous = prefs[key];
    setPrefs((p) => ({ ...p, [key]: value }));
    const { error } = await supabase.from("profiles").update(key === "show_email" ? { show_email: value } : { show_phone: value }).eq("id", userId);
    setSaving(null);
    if (error) {
      setPrefs((p) => ({ ...p, [key]: previous }));
      toast({ title: "Kaydedilemedi", description: "Tercih güncellenemedi, lütfen tekrar deneyin.", variant: "destructive" });
    } else {
      toast({ title: "Gizlilik tercihi güncellendi" });
    }
  };

  if (!loaded) return null;

  const rows: { key: Pref; label: string; desc: string }[] = [
    { key: "show_email", label: "E-posta adresimi üyelere göster", desc: "Kapalıyken diğer üyeler e-postanı göremez." },
    { key: "show_phone", label: "Telefon numaramı üyelere göster", desc: "Kapalıyken diğer üyeler telefonunu göremez." },
  ];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Eye className="h-5 w-5" aria-hidden="true" /> Gizlilik Tercihleri
        </CardTitle>
        <CardDescription>İletişim bilgilerinin kimlere görüneceğini sen belirlersin. Dernek yönetimi üyelik işlemleri için bu bilgilere erişmeye devam eder.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {rows.map((r) => (
          <div key={r.key} className="flex items-center justify-between gap-4">
            <div>
              <Label htmlFor={r.key}>{r.label}</Label>
              <p className="text-sm text-muted-foreground">{r.desc}</p>
            </div>
            <Switch id={r.key} checked={prefs[r.key]} disabled={saving === r.key} onCheckedChange={(v) => toggle(r.key, v)} />
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

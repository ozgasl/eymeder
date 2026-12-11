import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { buildPersonalDataExport, personalDataFileName } from "@/lib/personalDataExport";
import { Download, Loader2, Mail, ShieldCheck } from "lucide-react";

const DELETION_MAILTO =
  "mailto:info@eymeder.com?subject=" +
  encodeURIComponent("KVKK - Hesap ve Veri Silme Talebi") +
  "&body=" +
  encodeURIComponent(
    "Merhaba,\n\nEYMeder hesabımın ve kişisel verilerimin silinmesini talep ediyorum.\n\nAd Soyad:\nKayıtlı e-posta:\n"
  );

// KVKK Madde 11: lets the member download a copy of their own data. All
// queries run with the member's session, so RLS limits results to own rows.
export function PrivacyDataCard() {
  const { toast } = useToast();
  const [exporting, setExporting] = useState(false);

  const handleExport = async () => {
    setExporting(true);
    try {
      const { data: auth } = await supabase.auth.getUser();
      const userId = auth.user?.id;
      if (!userId) {
        toast({ title: "Oturum bulunamadı", description: "Lütfen tekrar giriş yapın.", variant: "destructive" });
        return;
      }

      const [
        profile,
        universities,
        orders,
        jobApplications,
        mentorship,
        attendance,
        connections,
        posts,
        testimonials,
        messages,
        notifications,
      ] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
        supabase.from("profile_universities").select("*").eq("profile_id", userId),
        supabase.from("orders").select("*").eq("user_id", userId),
        supabase.from("job_applications").select("*").eq("applicant_id", userId),
        supabase.from("mentorship_requests").select("*").or(`mentor_id.eq.${userId},mentee_id.eq.${userId}`),
        supabase.from("event_attendees").select("*").eq("user_id", userId),
        supabase.from("connections").select("*").or(`requester_id.eq.${userId},receiver_id.eq.${userId}`),
        supabase.from("posts").select("*").eq("user_id", userId),
        supabase.from("testimonials").select("*").eq("user_id", userId),
        supabase.from("messages").select("*").or(`sender_id.eq.${userId},receiver_id.eq.${userId}`),
        supabase.from("notifications").select("*").eq("user_id", userId),
      ]);

      const orderIds = (orders.data ?? []).map((o) => o.id);
      const orderItems = orderIds.length
        ? await supabase.from("order_items").select("*").in("order_id", orderIds)
        : { data: [], error: null };

      const payload = buildPersonalDataExport(userId, {
        profile,
        universities,
        orders,
        order_items: orderItems,
        job_applications: jobApplications,
        mentorship_requests: mentorship,
        event_attendance: attendance,
        connections,
        posts,
        testimonials,
        messages,
        notifications,
      });

      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = personalDataFileName();
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);

      toast({
        title: "Verileriniz indirildi",
        description: payload.errors.length
          ? `Bazı bölümler alınamadı: ${payload.errors.join(", ")}`
          : "Tüm kişisel verileriniz JSON dosyası olarak indirildi.",
      });
    } catch (error) {
      console.error("Personal data export failed:", error);
      toast({ title: "Hata", description: "Verileriniz indirilemedi. Lütfen tekrar deneyin.", variant: "destructive" });
    } finally {
      setExporting(false);
    }
  };

  return (
    <Card className="max-w-3xl mx-auto mt-6">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          Gizlilik ve Kişisel Verilerim
        </CardTitle>
        <CardDescription>
          KVKK kapsamında platformda tuttuğumuz kişisel verilerinizin bir kopyasını indirebilir veya silinmesini talep
          edebilirsiniz.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col sm:flex-row gap-3">
        <Button onClick={handleExport} disabled={exporting} aria-busy={exporting}>
          {exporting ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Download className="mr-2 h-4 w-4" aria-hidden="true" />
          )}
          {exporting ? "Hazırlanıyor..." : "Verilerimi İndir (JSON)"}
        </Button>
        <Button variant="outline" asChild>
          <a href={DELETION_MAILTO}>
            <Mail className="mr-2 h-4 w-4" aria-hidden="true" />
            Hesap Silme Talebi
          </a>
        </Button>
      </CardContent>
    </Card>
  );
}

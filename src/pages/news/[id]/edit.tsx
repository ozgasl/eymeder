import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import { SEO } from "@/components/SEO";
import { Navigation } from "@/components/Navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { NewsForm, type NewsFormValues } from "@/components/NewsForm";
import { useToast } from "@/hooks/use-toast";
import { newsService } from "@/services/newsService";
import { useAccessControl } from "@/hooks/useAccessControl";
import { AccessRestricted } from "@/components/AccessRestricted";
import { ArrowLeft, Loader2, Pencil } from "lucide-react";
import type { Tables } from "@/integrations/supabase/types";

type NewsRow = Tables<"news">;

export default function EditNewsPage() {
  const router = useRouter();
  const { id } = router.query;
  const { toast } = useToast();
  const { loading: accessLoading, user, isStaff } = useAccessControl();

  const [fetching, setFetching] = useState(true);
  const [saving, setSaving] = useState(false);
  const [news, setNews] = useState<NewsRow | null>(null);

  useEffect(() => {
    if (!router.isReady) return;
    if (typeof id !== "string" || !id) {
      setFetching(false);
      return;
    }

    let active = true;
    newsService.getNewsById(id, { incrementView: false }).then(({ data, error }) => {
      if (!active) return;
      if (!error && data) {
        setNews(data);
      }
      setFetching(false);
    });

    return () => {
      active = false;
    };
  }, [router.isReady, id]);

  const canEdit = Boolean(news && (isStaff || (user?.id && news.author_id === user.id)));

  const handleSubmit = async (values: NewsFormValues) => {
    if (!news) return;
    setSaving(true);
    const { data, error } = await newsService.updateNews(news.id, {
      title: values.title,
      content: values.content,
      cover_image_url: values.cover_image_url || null,
      published: values.published,
    });
    setSaving(false);

    if (error || !data) {
      toast({
        title: "Kaydedilemedi",
        description: error?.message || "Haber güncellenemedi.",
        variant: "destructive",
      });
      return;
    }

    toast({ title: "Haber güncellendi" });
    router.push(`/news/${news.id}`);
  };

  if (accessLoading || fetching) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!news) {
    return (
      <>
        <SEO title="Haber Bulunamadı" />
        <div className="min-h-screen bg-background">
          <Navigation />
          <main className="container py-12">
            <Card className="max-w-lg mx-auto">
              <CardContent className="py-12 text-center space-y-4">
                <h1 className="text-2xl font-bold">Haber bulunamadı</h1>
                <p className="text-muted-foreground">Düzenlemek istediğiniz haber kaldırılmış veya erişilemiyor olabilir.</p>
                <Button onClick={() => router.push("/news")}>Haberlere Dön</Button>
              </CardContent>
            </Card>
          </main>
        </div>
      </>
    );
  }

  if (!canEdit) {
    return (
      <>
        <SEO title="Yetkisiz Erişim" />
        <div className="min-h-screen bg-background">
          <Navigation />
          <AccessRestricted variant="staff" featureName="Haber düzenleme" />
        </div>
      </>
    );
  }

  return (
    <>
      <SEO title={`Düzenle: ${news.title}`} />
      <div className="min-h-screen bg-background">
        <Navigation />
        <main className="container py-8">
          <div className="max-w-2xl mx-auto">
            <Button variant="ghost" onClick={() => router.push(`/news/${news.id}`)} className="mb-4">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Habere Dön
            </Button>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Pencil className="h-5 w-5" />
                  Haberi Düzenle
                </CardTitle>
              </CardHeader>
              <CardContent>
                <NewsForm
                  initialValues={{
                    title: news.title,
                    content: news.content,
                    cover_image_url: news.cover_image_url ?? "",
                    published: news.published ?? true,
                  }}
                  submitLabel="Değişiklikleri Kaydet"
                  submitting={saving}
                  onSubmit={handleSubmit}
                  onCancel={() => router.push(`/news/${news.id}`)}
                />
              </CardContent>
            </Card>
          </div>
        </main>
      </div>
    </>
  );
}

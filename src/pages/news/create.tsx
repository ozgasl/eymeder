import { useState } from "react";
import { useRouter } from "next/router";
import { SEO } from "@/components/SEO";
import { Navigation } from "@/components/Navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { NewsForm, type NewsFormValues } from "@/components/NewsForm";
import { useToast } from "@/hooks/use-toast";
import { newsService } from "@/services/newsService";
import { useAccessControl } from "@/hooks/useAccessControl";
import { AccessRestricted } from "@/components/AccessRestricted";
import { Loader2, Newspaper } from "lucide-react";

export default function CreateNewsPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { loading, isStaff } = useAccessControl();
  const [creating, setCreating] = useState(false);

  const handleSubmit = async (values: NewsFormValues) => {
    setCreating(true);
    const { data, error } = await newsService.createNews({
      title: values.title,
      content: values.content,
      cover_image_url: values.cover_image_url || null,
      published: values.published,
    });
    setCreating(false);

    if (error || !data) {
      toast({
        title: "Hata",
        description: "Haber oluşturulamadı.",
        variant: "destructive",
      });
      return;
    }

    toast({
      title: "Başarılı",
      description: values.published ? "Haber yayınlandı." : "Haber taslak olarak kaydedildi.",
    });
    router.push(`/news/${data.id}`);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!isStaff) {
    return (
      <>
        <SEO title="Haber Ekle" />
        <div className="min-h-screen bg-background">
          <Navigation />
          <AccessRestricted variant="staff" featureName="Haber paylaşımı" />
        </div>
      </>
    );
  }

  return (
    <>
      <SEO title="Haber Ekle" />
      <div className="min-h-screen bg-background">
        <Navigation />
        <main className="container py-8">
          <div className="max-w-2xl mx-auto">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Newspaper className="h-6 w-6" />
                  Yeni Haber Ekle
                </CardTitle>
              </CardHeader>
              <CardContent>
                <NewsForm
                  submitLabel="Yayınla"
                  submitting={creating}
                  onSubmit={handleSubmit}
                  onCancel={() => router.push("/news")}
                />
              </CardContent>
            </Card>
          </div>
        </main>
      </div>
    </>
  );
}
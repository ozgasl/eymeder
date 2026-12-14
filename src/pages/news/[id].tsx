import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { SEO } from "@/components/SEO";
import { Navigation } from "@/components/Navigation";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAccessControl } from "@/hooks/useAccessControl";
import { useToast } from "@/hooks/use-toast";
import { newsService } from "@/services/newsService";
import { safeHttpUrl } from "@/lib/safeUrl";
import { Loader2, Calendar, Eye, ArrowLeft, Pencil, Trash2 } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { tr } from "date-fns/locale";

export default function NewsDetailPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { id } = router.query;
  const { user, isStaff } = useAccessControl({ redirectIfUnauthenticated: false });
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [news, setNews] = useState<any>(null);

  useEffect(() => {
    if (!router.isReady) return;
    if (typeof id !== "string" || !id) {
      setLoading(false);
      return;
    }
    let active = true;
    newsService.getNewsById(id).then(({ data, error }) => {
      if (!active) return;
      if (!error && data) setNews(data);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [router.isReady, id]);

  const handleDelete = async () => {
    if (!news || deleting) return;
    if (!confirm(`"${news.title}" haberi silinsin mi? Bu işlem geri alınamaz.`)) return;

    setDeleting(true);
    const { error } = await newsService.deleteNews(news.id);
    setDeleting(false);

    if (error) {
      toast({
        title: "Silinemedi",
        description: error.message || "Haber silinemedi.",
        variant: "destructive",
      });
      return;
    }

    toast({ title: "Haber silindi" });
    router.push("/news");
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!news) {
    return (
      <>
        <SEO title="Haber Bulunamadı - Eyüboğlu Mezunlar Derneği" />
        <div className="min-h-screen bg-background">
          <Navigation />
          <main className="container py-12">
            <Card className="max-w-lg mx-auto">
              <CardContent className="py-12 text-center space-y-4">
                <h1 className="text-2xl font-bold">Haber bulunamadı</h1>
                <p className="text-muted-foreground">Aradığınız haber kaldırılmış veya bağlantı geçersiz olabilir.</p>
                <Button onClick={() => router.push("/news")}>Haberlere Dön</Button>
              </CardContent>
            </Card>
          </main>
        </div>
      </>
    );
  }

  const coverUrl = safeHttpUrl(news.cover_image_url);
  const canEdit = Boolean(isStaff || (user?.id && news.author_id === user.id));

  return (
    <>
      <SEO title={news.title} description={(news.content ?? "").substring(0, 150)} />
      <div className="min-h-screen bg-background">
        <Navigation />
        <main className="container py-8">
          <div className="max-w-4xl mx-auto">
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
              <Button variant="ghost" onClick={() => router.push("/news")}>
                <ArrowLeft className="h-4 w-4 mr-2" />
                Haberlere Dön
              </Button>
              {canEdit && (
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="sm" asChild>
                    <Link href={`/news/${news.id}/edit`}>
                      <Pencil className="h-4 w-4 mr-2" />
                      Düzenle
                    </Link>
                  </Button>
                  <Button variant="destructive" size="sm" disabled={deleting} onClick={handleDelete}>
                    {deleting ? (
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    ) : (
                      <Trash2 className="h-4 w-4 mr-2" />
                    )}
                    Sil
                  </Button>
                </div>
              )}
            </div>

            <Card>
              {coverUrl && (
                <div className="bg-muted/40 flex items-center justify-center overflow-hidden rounded-t-lg border-b">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={coverUrl}
                    alt={news.title}
                    className="w-full max-h-[75vh] h-auto object-contain"
                  />
                </div>
              )}
              <CardContent className="p-6 sm:p-8">
                <div className="flex flex-wrap items-center gap-2 mb-4">
                  <h1 className="text-3xl sm:text-4xl font-bold">{news.title}</h1>
                  {news.published === false && <Badge variant="secondary">Taslak</Badge>}
                </div>

                <div className="flex items-center gap-4 mb-8 pb-6 border-b">
                  <Avatar className="h-10 w-10">
                    <AvatarImage src={news.profiles?.avatar_url} />
                    <AvatarFallback>{news.profiles?.full_name?.charAt(0)}</AvatarFallback>
                  </Avatar>
                  <div className="flex-1">
                    <div className="font-medium">{news.profiles?.full_name}</div>
                    <div className="text-sm text-muted-foreground flex items-center gap-3">
                      <span className="flex items-center gap-1">
                        <Calendar className="h-3 w-3" />
                        {formatDistanceToNow(new Date(news.created_at), { addSuffix: true, locale: tr })}
                      </span>
                      <span className="flex items-center gap-1">
                        <Eye className="h-3 w-3" />
                        {news.views_count || 0} görüntüleme
                      </span>
                    </div>
                  </div>
                </div>

                <div className="prose prose-lg max-w-none">
                  {news.content.split("\n").map((paragraph: string, i: number) => (
                    <p key={i} className="mb-4 text-foreground leading-relaxed">
                      {paragraph}
                    </p>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </main>
      </div>
    </>
  );
}
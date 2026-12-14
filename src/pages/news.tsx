import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import { SEO } from "@/components/SEO";
import { Navigation } from "@/components/Navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useAccessControl } from "@/hooks/useAccessControl";
import { newsService } from "@/services/newsService";
import { safeHttpUrl } from "@/lib/safeUrl";
import { Newspaper, Eye, Calendar, Loader2, Plus, Pencil } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { tr } from "date-fns/locale";

export default function NewsPage() {
  const router = useRouter();
  const { user, isStaff } = useAccessControl({ redirectIfUnauthenticated: false });
  const [loading, setLoading] = useState(true);
  const [news, setNews] = useState<any[]>([]);

  useEffect(() => {
    let active = true;
    newsService.getAllNews().then(({ data, error }) => {
      if (!active) return;
      if (!error && data) {
        setNews(data);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <>
      <SEO title="Mezunlarımızdan Haberler" description="Eyüboğlu mezunlarından haberler" />
      <div className="min-h-screen bg-background">
        <Navigation />
        <main className="container py-8">
          <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="text-3xl font-bold mb-2 flex items-center gap-2">
                <Newspaper className="h-8 w-8" />
                Mezunlarımızdan Haberler
              </h1>
              <p className="text-muted-foreground">Eyüboğlu mezunlarının başarı hikayeleri ve haberler</p>
            </div>
            {isStaff && (
              <Button onClick={() => router.push("/news/create")}>
                <Plus className="h-4 w-4 mr-2" />
                Haber Ekle
              </Button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {news.map((item) => {
              const coverUrl = safeHttpUrl(item.cover_image_url);
              const canEdit = Boolean(isStaff || (user?.id && item.author_id === user.id));

              return (
                <Card
                  key={item.id}
                  className="overflow-hidden hover:shadow-lg transition-shadow cursor-pointer flex flex-col relative"
                  onClick={() => router.push(`/news/${item.id}`)}
                >
                  {coverUrl && (
                    <div className="aspect-[4/3] bg-muted/40 flex items-center justify-center overflow-hidden border-b">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={coverUrl}
                        alt={item.title}
                        loading="lazy"
                        className="w-full h-full object-contain"
                      />
                    </div>
                  )}
                  <CardHeader className="flex-row items-start justify-between gap-2 space-y-0">
                    <CardTitle className="line-clamp-2">{item.title}</CardTitle>
                    {canEdit && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 shrink-0"
                        asChild
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Link href={`/news/${item.id}/edit`} aria-label={`${item.title}: düzenle`}>
                          <Pencil className="h-4 w-4" />
                        </Link>
                      </Button>
                    )}
                  </CardHeader>
                  <CardContent className="flex-1 flex flex-col justify-between">
                    <p className="text-muted-foreground text-sm line-clamp-3 mb-4">
                      {item.content.length > 150 ? `${item.content.substring(0, 150)}...` : item.content}
                    </p>
                    <div className="flex items-center justify-between text-sm text-muted-foreground">
                      <div className="flex items-center gap-2 min-w-0">
                        <Avatar className="h-6 w-6 shrink-0">
                          <AvatarImage src={item.profiles?.avatar_url} />
                          <AvatarFallback className="text-xs">{item.profiles?.full_name?.charAt(0)}</AvatarFallback>
                        </Avatar>
                        <span className="truncate">{item.profiles?.full_name}</span>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="flex items-center gap-1">
                          <Eye className="h-3 w-3" />
                          {item.views_count || 0}
                        </span>
                        <span className="flex items-center gap-1">
                          <Calendar className="h-3 w-3" />
                          {formatDistanceToNow(new Date(item.created_at), { addSuffix: true, locale: tr })}
                        </span>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          {news.length === 0 && (
            <Card>
              <CardContent className="p-12 text-center">
                <Newspaper className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                <p className="text-muted-foreground">Henüz haber yok</p>
                {isStaff && (
                  <Button className="mt-4" onClick={() => router.push("/news/create")}>
                    <Plus className="h-4 w-4 mr-2" />
                    İlk Haberi Ekle
                  </Button>
                )}
              </CardContent>
            </Card>
          )}
        </main>
      </div>
    </>
  );
}
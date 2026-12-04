import Link from "next/link";
import { Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

// Komite modülü yalnızca komite üyelerine, YK/DK kadrosuna ve adminlere açık.
// Diğer üyelere "yasak" yerine nasıl dahil olunacağını anlatır: üyeleri
// komite başkanı ekler (kullanıcı kararı, 2026-12-04).
export function CommitteeAccessDenied({ notFound = false }: { notFound?: boolean }) {
  return (
    <main className="container py-16 flex justify-center">
      <Card className="max-w-md w-full text-center">
        <CardHeader>
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-muted">
            <Users className="h-7 w-7 text-primary" aria-hidden="true" />
          </div>
          <CardTitle>{notFound ? "Komite bulunamadı" : "Komite çalışmaları komite üyelerine özel"}</CardTitle>
          <CardDescription>
            {notFound
              ? "Bu komite yok ya da komitenin çalışmalarını görüntüleme yetkiniz bulunmuyor."
              : "Bu alanı komite üyeleri ile Yönetim ve Denetim Kurulu üyeleri görür. Bir komitede görev almak istiyorsanız komite başkanıyla iletişime geçin; üyeleri komite başkanı ekler."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild variant="outline">
            <Link href={notFound ? "/komiteler" : "/"}>{notFound ? "Komitelere dön" : "Ana sayfaya dön"}</Link>
          </Button>
        </CardContent>
      </Card>
    </main>
  );
}

import React from "react";
import Link from "next/link";
import { SEO } from "@/components/SEO";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <>
      <SEO title="404 - Sayfa Bulunamadı | Eyüboğlu Mezunlar Derneği" description="Aradığınız sayfa bulunamadı." />

      <main className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="text-center space-y-4 max-w-md">
          <h1 className="text-5xl font-bold text-foreground">404</h1>
          <h2 className="text-xl font-semibold text-foreground">Sayfa Bulunamadı</h2>
          <p className="text-muted-foreground">
            Aradığınız sayfa taşınmış, silinmiş veya hiç var olmamış olabilir.
          </p>
          <Button asChild>
            <Link href="/">Ana Sayfaya Dön</Link>
          </Button>
        </div>
      </main>
    </>
  );
}

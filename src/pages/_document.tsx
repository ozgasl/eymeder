import { cn } from "@/lib/utils";
import { Html, Head, Main, NextScript, type DocumentProps } from "next/document";
import { SEOElements } from "@/components/SEO";
import type { LinkPreview } from "@/lib/eventShare";

export default function Document(props: DocumentProps) {
  // Bir sayfa getServerSideProps ile linkPreview verirse (ör. etkinlik
  // sayfası) önizleme botları varsayılan yerine onu görür.
  const preview = props.__NEXT_DATA__?.props?.pageProps?.linkPreview as LinkPreview | null | undefined;
  return (
    <Html lang="tr">
      <Head>
        <SEOElements {...(preview ?? {})} />
      </Head>
      <body
        className={cn(
          "min-h-screen w-full scroll-smooth bg-background text-foreground antialiased"
        )}
      >
        <Main />
        <NextScript />
      </body>
    </Html>
  );
}

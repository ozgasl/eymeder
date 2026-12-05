import { cn } from "@/lib/utils";
import { Html, Head, Main, NextScript, type DocumentProps } from "next/document";
import { SEOElements } from "@/components/SEO";
import type { LinkPreview } from "@/lib/eventShare";

export default function Document(props: DocumentProps) {
  // Bir sayfa getServerSideProps ile linkPreview verirse (ör. etkinlik
  // sayfası) önizleme botları varsayılan yerine onu görür.
  const preview = props.__NEXT_DATA__?.props?.pageProps?.linkPreview as LinkPreview | null | undefined;
  return (
    <Html lang="en">
      <Head>
        <SEOElements {...(preview ?? {})} />
        {/*
          CRITICAL: DO NOT REMOVE THIS SCRIPT
          The Softgen AI monitoring script is essential for core app functionality.
          The application will not function without it.
        */}
        <script
          src="https://cdn.softgen.ai/script.js"
          async
          data-softgen-monitoring="true"
        />
      </Head>
      <body
        className={cn(
          "min-h-screen w-full scroll-smooth bg-background text-foreground antialiased"
        )}
      >
        <Main />
        <NextScript />

        {/* Visual Editor Script */}
        {process.env.NODE_ENV === "development" && (
          <script
            src="https://cdn.softgen.dev/visual-editor.min.js"
            async
            data-softgen-visual-editor="true"
          />
        )}
      </body>
    </Html>
  );
}

import { useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";
import { Button } from "@/components/ui/button";

const DISMISS_KEY = "eymeder.installPrompt.dismissedAt";
const SNOOZE_MS = 30 * 24 * 60 * 60 * 1000;

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

// Service worker kaydı + "ana ekrana ekle" ipucu.
// Android/Chrome: yerel yükleme penceresi. iOS Safari: elle ekleme talimatı.
export function InstallPrompt() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }

    const standalone =
      window.matchMedia("(display-mode: standalone)").matches || (navigator as any).standalone === true;
    if (standalone) return;
    const dismissed = Number(localStorage.getItem(DISMISS_KEY) || 0);
    if (dismissed && Date.now() - dismissed < SNOOZE_MS) return;

    const ua = navigator.userAgent;
    const isIos = /iPhone|iPad|iPod/.test(ua) && !/CriOS|FxiOS/.test(ua);
    if (isIos) {
      setIos(true);
      setHidden(false);
    }

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
      setHidden(false);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", () => setHidden(true));
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  if (hidden || (!deferred && !ios)) return null;

  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY, String(Date.now()));
    setHidden(true);
  };

  const install = async () => {
    if (!deferred) return;
    await deferred.prompt();
    await deferred.userChoice;
    setDeferred(null);
    setHidden(true);
  };

  return (
    <div role="dialog" aria-label="Uygulamayı yükle" className="fixed bottom-4 left-4 right-20 z-40 mx-auto max-w-md rounded-lg border bg-card p-4 shadow-lg">
      <button type="button" onClick={dismiss} aria-label="Kapat" className="absolute right-2 top-2 text-muted-foreground hover:text-foreground">
        <X className="h-4 w-4" />
      </button>
      <p className="pr-6 text-sm font-medium">EYB Network'ü ana ekrana ekle</p>
      {deferred ? (
        <>
          <p className="mt-1 text-sm text-muted-foreground">Uygulama gibi hızlıca aç.</p>
          <Button size="sm" className="mt-3" onClick={install}>
            <Download className="mr-2 h-4 w-4" aria-hidden="true" /> Yükle
          </Button>
        </>
      ) : (
        <p className="mt-1 text-sm text-muted-foreground">
          Safari'de <Share className="inline h-4 w-4" aria-label="Paylaş" /> düğmesine, ardından "Ana Ekrana Ekle"ye dokun.
        </p>
      )}
    </div>
  );
}

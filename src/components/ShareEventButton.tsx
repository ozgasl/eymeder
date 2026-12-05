import { useEffect, useState } from "react";
import { Copy, MessageCircle, Share2 } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useToast } from "@/hooks/use-toast";
import { buildEventShareText, eventUrl, whatsappShareUrl, type ShareableEvent } from "@/lib/eventShare";

interface Props {
  event: ShareableEvent;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  className?: string;
  /** Yalnızca simge (etkinlik kartlarında yer dar). */
  iconOnly?: boolean;
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Eski tarayıcılar / izin verilmeyen bağlamlar için.
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  }
}

/**
 * Etkinliği paylaşma menüsü: WhatsApp, bağlantıyı kopyala ve (telefonda)
 * cihazın kendi paylaşım ekranı.
 */
export function ShareEventButton({ event, variant = "outline", size = "sm", className, iconOnly = false }: Props) {
  const { toast } = useToast();
  const [canNativeShare, setCanNativeShare] = useState(false);

  useEffect(() => {
    setCanNativeShare(typeof navigator !== "undefined" && typeof navigator.share === "function");
  }, []);

  const url = () => eventUrl(event.id, window.location.origin);
  const text = () => buildEventShareText(event, url());

  const shareWhatsApp = () => {
    window.open(whatsappShareUrl(text()), "_blank", "noopener,noreferrer");
  };

  const copyLink = async () => {
    const ok = await copyText(url());
    toast(
      ok
        ? { title: "Bağlantı kopyalandı", description: "İstediğiniz yere yapıştırabilirsiniz." }
        : { title: "Kopyalanamadı", description: url(), variant: "destructive" },
    );
  };

  const shareNative = async () => {
    try {
      // Metnin içinde bağlantı zaten var; url'i ayrıca vermek bazı uygulamalarda
      // bağlantıyı iki kez yazdırıyor.
      await navigator.share({ title: event.title, text: text() });
    } catch (err) {
      if ((err as Error)?.name !== "AbortError") void copyLink();
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant={variant}
          size={iconOnly ? "icon" : size}
          className={className}
          aria-label={iconOnly ? `${event.title} etkinliğini paylaş` : undefined}
          title={iconOnly ? "Paylaş" : undefined}
        >
          <Share2 className={iconOnly ? "h-4 w-4" : "mr-2 h-4 w-4"} aria-hidden="true" />
          {!iconOnly && "Paylaş"}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={shareWhatsApp}>
          <MessageCircle className="mr-2 h-4 w-4 text-green-600" aria-hidden="true" />
          WhatsApp&apos;ta paylaş
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void copyLink()}>
          <Copy className="mr-2 h-4 w-4" aria-hidden="true" />
          Bağlantıyı kopyala
        </DropdownMenuItem>
        {canNativeShare && (
          <DropdownMenuItem onSelect={() => void shareNative()}>
            <Share2 className="mr-2 h-4 w-4" aria-hidden="true" />
            Diğer uygulamalar…
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

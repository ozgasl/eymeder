import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { qrCodeService } from "@/services/qrCodeService";
import { buildEventTicketPayload } from "@/lib/eventCheckIn";
import { CheckCircle2, Loader2, QrCode } from "lucide-react";

interface EventTicketDialogProps {
  eventId: string;
  eventTitle: string;
  eventDate: string;
  eventLocation?: string | null;
  checkedInAt?: string | null;
}

export function EventTicketDialog({
  eventId,
  eventTitle,
  eventDate,
  eventLocation,
  checkedInAt,
}: EventTicketDialogProps) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [memberQr, setMemberQr] = useState<string | null>(null);

  useEffect(() => {
    if (!open || memberQr) return;
    let active = true;
    setLoading(true);
    qrCodeService
      .getMyQRCode()
      .then(({ data }) => {
        if (active && data?.qr_code) {
          setMemberQr(data.qr_code);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, memberQr]);

  const ticketPayload = memberQr ? buildEventTicketPayload(eventId, memberQr) : null;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="gap-2">
          <QrCode className="h-4 w-4" aria-hidden="true" />
          QR Biletimi Göster
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Etkinlik Giriş Biletiniz</DialogTitle>
          <DialogDescription>
            Etkinlik girişinde bu QR kodu görevliye okutabilirsiniz.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col items-center space-y-4 py-2 text-center">
          <div className="space-y-1">
            <p className="font-semibold text-base">{eventTitle}</p>
            <p className="text-xs text-muted-foreground">
              {new Date(eventDate).toLocaleDateString("tr-TR", {
                day: "numeric",
                month: "long",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })}
              {eventLocation ? ` · ${eventLocation}` : ""}
            </p>
          </div>

          {checkedInAt && (
            <Badge className="gap-1.5 bg-emerald-600 hover:bg-emerald-600 text-white">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              Giriş Yapıldı (
              {new Date(checkedInAt).toLocaleTimeString("tr-TR", {
                hour: "2-digit",
                minute: "2-digit",
              })}
              )
            </Badge>
          )}

          {loading ? (
            <div className="flex h-52 w-52 items-center justify-center rounded-xl border bg-muted/30">
              <Loader2 className="h-7 w-7 animate-spin text-primary" aria-label="Bilet yükleniyor" />
            </div>
          ) : ticketPayload ? (
            <>
              <div className="rounded-2xl border bg-white p-4 shadow-sm">
                <QRCodeSVG value={ticketPayload} size={208} level="M" includeMargin={false} />
              </div>
              <div className="space-y-0.5">
                <p className="text-xs text-muted-foreground">Üye Kodu (manuel giriş için)</p>
                <p className="font-mono text-sm font-semibold tracking-wider select-all">
                  {memberQr}
                </p>
              </div>
            </>
          ) : (
            <p className="text-sm text-destructive py-6">
              QR kodunuz şu anda yüklenemedi. Lütfen sayfayı yenileyip tekrar deneyin.
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

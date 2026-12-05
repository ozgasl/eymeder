import { useEffect, useState } from "react";
import Link from "next/link";
import { ExternalLink, Globe, Loader2, Pencil, Send, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { ShareEventButton } from "@/components/ShareEventButton";
import { PUBLISHABLE_KINDS, PUBLISH_STATE_LABELS, publishBlocker, publishState } from "@/lib/committees/publish";
import { todayInIstanbul } from "@/lib/committees/tasks";
import { committeeMeetingService, type MeetingDetail } from "@/services/committeeMeetingService";

// Faaliyeti sitenin Etkinlikler sayfasına gönderme (Faz 5a). Başlık, tarih ve
// yer faaliyetten gelir ve faaliyet düzenlenince güncellenir; burada yalnızca
// herkese açık açıklama ve kapasite girilir. Yayın, yönetimin onayıyla olur.

interface PublishEventCardProps {
  meeting: MeetingDetail;
  canEdit: boolean;
  onSaved: () => Promise<void> | void;
}

function PublishDialog({
  open,
  onOpenChange,
  meeting,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  meeting: MeetingDetail;
  onSaved: () => Promise<void> | void;
}) {
  const { toast } = useToast();
  const existing = meeting.published_event;
  const [description, setDescription] = useState("");
  const [capacity, setCapacity] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setDescription(existing ? (existing.description ?? "") : (meeting.description ?? ""));
    setCapacity(existing?.capacity ? String(existing.capacity) : "");
  }, [open, existing, meeting.description]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cap = capacity.trim() ? Number(capacity) : null;
    if (cap !== null && (!Number.isInteger(cap) || cap < 1 || cap > 100000)) {
      return setError("Kapasite 1 ile 100.000 arasında bir tam sayı olmalı.");
    }
    setSaving(true);
    setError(null);
    try {
      const input = { description: description.trim() || null, capacity: cap };
      if (existing) {
        await committeeMeetingService.updatePublishedEvent(meeting.id, input);
        toast({ title: "Etkinlik güncellendi" });
      } else {
        await committeeMeetingService.publishEvent(meeting.id, input);
        toast({ title: "Etkinlik onaya gönderildi", description: "Yönetim onaylayınca Etkinlikler sayfasında görünecek." });
      }
      onOpenChange(false);
      await onSaved();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{existing ? "Etkinlik Bilgileri" : "Etkinliklere Gönder"}</DialogTitle>
          <DialogDescription>
            Başlık, tarih ve yer faaliyetten alınır; faaliyeti düzenlediğinizde etkinlik de güncellenir.
            {!existing && " Etkinlik, yönetim onayladıktan sonra herkese görünür."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="event-description">Herkese açık açıklama</Label>
            <Textarea
              id="event-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={5}
              maxLength={5000}
              placeholder="Etkinliği mezunlara tanıtan metin"
            />
            <p className="text-xs text-muted-foreground">
              Faaliyetin kendi açıklaması komite içidir ve yayınlanmaz; burada yazdığınız metin görünür.
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="event-capacity">Kapasite (isteğe bağlı)</Label>
            <Input
              id="event-capacity"
              type="number"
              inputMode="numeric"
              min={1}
              max={100000}
              value={capacity}
              onChange={(e) => setCapacity(e.target.value)}
              className="w-40"
            />
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
              {existing ? "Kaydet" : "Onaya gönder"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function PublishEventCard({ meeting, canEdit, onSaved }: PublishEventCardProps) {
  const { toast } = useToast();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [removing, setRemoving] = useState(false);
  const event = meeting.published_event;
  const state = publishState(event);

  // Toplantı ve son tarih iç kayıttır; yayınlanmamışsa kart hiç gösterilmez.
  if (!event && !PUBLISHABLE_KINDS.includes(meeting.kind)) return null;
  // Salt okuyanlar için yayınlanmamış faaliyette söylenecek bir şey yok.
  if (!event && !canEdit) return null;

  const blocker = event ? null : publishBlocker(meeting, todayInIstanbul());
  const going = event?.attendees.filter((a) => a.status === "attending").length ?? 0;
  const maybe = event?.attendees.filter((a) => a.status === "maybe").length ?? 0;

  const remove = async () => {
    const warning =
      state === "yayinda"
        ? "Etkinlik Etkinlikler sayfasından kaldırılsın mı? Katılım bildirimleri silinir ve katılacağını bildirenlere haber verilir."
        : "Onay bekleyen etkinlik geri çekilsin mi?";
    if (!window.confirm(warning)) return;
    setRemoving(true);
    try {
      await committeeMeetingService.unpublishEvent(meeting.id);
      toast({ title: state === "yayinda" ? "Etkinlik kaldırıldı" : "Etkinlik geri çekildi" });
      await onSaved();
    } catch (err) {
      toast({ title: "İşlem tamamlanamadı", description: (err as Error).message, variant: "destructive" });
    } finally {
      setRemoving(false);
    }
  };

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
        <CardTitle className="flex items-center gap-2 text-lg">
          <Globe className="h-5 w-5 text-primary" aria-hidden="true" />
          Etkinlikler Sayfası
        </CardTitle>
        <Badge variant={state === "yayinda" ? "default" : state === "onay_bekliyor" ? "secondary" : "outline"}>
          {PUBLISH_STATE_LABELS[state]}
        </Badge>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {!event ? (
          <>
            <p className="text-muted-foreground">
              Bu faaliyeti yalnızca komite ve Yönetim Kurulu görüyor. Tüm mezunlara duyurmak için sitenin Etkinlikler
              sayfasına gönderebilirsiniz; yönetim onayladıktan sonra yayınlanır.
            </p>
            {blocker ? (
              <p className="text-muted-foreground">{blocker}</p>
            ) : (
              <Button onClick={() => setDialogOpen(true)}>
                <Send className="mr-2 h-4 w-4" aria-hidden="true" />
                Etkinliklere gönder
              </Button>
            )}
          </>
        ) : (
          <>
            {state === "onay_bekliyor" && (
              <p className="text-muted-foreground">Yönetimin onayını bekliyor. Onaylanınca tüm mezunlar görebilecek.</p>
            )}
            {state === "yayinda" && (
              <p>
                <strong className="tabular-nums">{going}</strong> kişi katılacak
                {maybe > 0 && (
                  <>
                    , <strong className="tabular-nums">{maybe}</strong> kişi belki
                  </>
                )}
                {event.capacity ? ` · kapasite ${event.capacity}` : ""}
              </p>
            )}
            {event.description && <p className="whitespace-pre-wrap text-muted-foreground line-clamp-4">{event.description}</p>}
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline" size="sm">
                <Link href={`/events/${encodeURIComponent(event.id)}`}>
                  <ExternalLink className="mr-2 h-4 w-4" aria-hidden="true" />
                  Etkinlik sayfası
                </Link>
              </Button>
              {state === "yayinda" && (
                <ShareEventButton
                  event={{ id: event.id, title: meeting.title, event_date: meeting.starts_at, location: meeting.location }}
                />
              )}
              {canEdit && (
                <>
                  <Button variant="outline" size="sm" onClick={() => setDialogOpen(true)}>
                    <Pencil className="mr-2 h-4 w-4" aria-hidden="true" />
                    Açıklama ve kapasite
                  </Button>
                  <Button variant="ghost" size="sm" className="text-destructive" onClick={remove} disabled={removing}>
                    {removing ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Trash2 className="mr-2 h-4 w-4" aria-hidden="true" />
                    )}
                    {state === "yayinda" ? "Etkinliklerden kaldır" : "Geri çek"}
                  </Button>
                </>
              )}
            </div>
          </>
        )}
      </CardContent>
      {canEdit && <PublishDialog open={dialogOpen} onOpenChange={setDialogOpen} meeting={meeting} onSaved={onSaved} />}
    </Card>
  );
}

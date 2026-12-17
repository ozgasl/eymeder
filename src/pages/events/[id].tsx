import { useEffect, useState } from "react";
import type { GetServerSideProps } from "next";
import { useRouter } from "next/router";
import { createClient } from "@supabase/supabase-js";
import Link from "next/link";
import { SEO } from "@/components/SEO";
import { Navigation } from "@/components/Navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { eventService } from "@/services/eventService";
import { useAccessControl } from "@/hooks/useAccessControl";
import { useToast } from "@/hooks/use-toast";
import { ShareEventButton } from "@/components/ShareEventButton";
import { EventTicketDialog } from "@/components/events/EventTicketDialog";
import { EventCheckInPanel } from "@/components/events/EventCheckInPanel";
import { eventLinkPreview, type LinkPreview } from "@/lib/eventShare";
import { downloadCsv } from "@/lib/csvExport";
import { Loader2, Calendar, MapPin, Users, Check, X, HelpCircle, Download, CheckCircle2, Video } from "lucide-react";

interface PageProps {
  /** Bağlantı önizlemesi; _document bunu sunucu HTML'indeki og: etiketlerine yazar. */
  linkPreview: LinkPreview | null;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// WhatsApp vb. önizleme botları JavaScript çalıştırmaz; sayfa verisini
// istemcide çektiği için başlık/tarih ancak sunucuda okunursa önizlemeye
// girer. Yalnızca onaylı (herkese açık) etkinlik okunur, anon anahtarla.
export const getServerSideProps: GetServerSideProps<PageProps> = async ({ params, req, res }) => {
  const id = typeof params?.id === "string" ? params.id : "";
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!UUID_RE.test(id) || !url || !key) return { props: { linkPreview: null } };

  try {
    const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data } = await client
      .from("events")
      .select("id, title, description, event_date, location, image_url")
      .eq("id", id)
      .eq("is_approved", true)
      .abortSignal(AbortSignal.timeout(3000))
      .maybeSingle();
    if (!data) return { props: { linkPreview: null } };

    const host = (req.headers["x-forwarded-host"] as string | undefined) ?? req.headers.host;
    const origin = process.env.NEXT_PUBLIC_SITE_URL || `https://${host}`;
    res.setHeader("Cache-Control", "public, s-maxage=60, stale-while-revalidate=300");
    return { props: { linkPreview: eventLinkPreview(data, origin) } };
  } catch {
    return { props: { linkPreview: null } };
  }
};

export default function EventDetailPage({ linkPreview }: PageProps) {
  const router = useRouter();
  const { toast } = useToast();
  const { id } = router.query;
  const { user, isStaff } = useAccessControl({ redirectIfUnauthenticated: false });

  const [loading, setLoading] = useState(true);
  const [event, setEvent] = useState<any>(null);
  const [userRSVP, setUserRSVP] = useState<any>(null);
  const [rsvpLoading, setRsvpLoading] = useState(false);
  const [rpcCanManageCheckIn, setRpcCanManageCheckIn] = useState(false);

  useEffect(() => {
    if (id && typeof id === "string") {
      loadEvent();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, user?.id]);

  const loadEvent = async () => {
    if (!id || typeof id !== "string") return;

    const { data, error } = await eventService.getEventById(id);
    if (!error && data) {
      setEvent(data);
      loadUserRSVP(id);
      if (user?.id) {
        eventService.canManageEventCheckIn(user.id, id).then(setRpcCanManageCheckIn);
      } else {
        setRpcCanManageCheckIn(false);
      }
    }
    setLoading(false);
  };

  const loadUserRSVP = async (eventId: string) => {
    const { data } = await eventService.getUserRSVP(eventId);
    setUserRSVP(data);
  };

  const handleRSVP = async (status: "attending" | "maybe" | "not_attending") => {
    if (!id || typeof id !== "string") return;
    if (!user) {
      router.push("/auth/login");
      return;
    }

    if (status === "attending" && event?.capacity && userRSVP?.status !== "attending") {
      const currentAttending = (event.event_attendees ?? []).filter((a: any) => a.status === "attending").length;
      if (currentAttending >= event.capacity) {
        toast({
          title: "Kontenjan Dolu",
          description: "Bu etkinliğin katılımcı kontenjanı dolmuştur.",
          variant: "destructive",
        });
        return;
      }
    }

    setRsvpLoading(true);

    const { error } = await eventService.rsvpToEvent(id, status);

    if (error) {
      toast({
        title: "Hata",
        description: "RSVP kaydedilemedi",
        variant: "destructive",
      });
    } else {
      toast({
        title: "Başarılı",
        description: "Katılım durumunuz güncellendi",
      });
      loadEvent();
    }

    setRsvpLoading(false);
  };

  const handleRemoveRSVP = async () => {
    if (!id || typeof id !== "string") return;
    if (!user) {
      router.push("/auth/login");
      return;
    }

    setRsvpLoading(true);

    const { error } = await eventService.removeRSVP(id);

    if (error) {
      toast({
        title: "Hata",
        description: "RSVP iptal edilemedi",
        variant: "destructive",
      });
    } else {
      toast({
        title: "Başarılı",
        description: "Katılım durumunuz iptal edildi",
      });
      loadEvent();
    }

    setRsvpLoading(false);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!event) {
    return (
      <div className="min-h-screen bg-background">
        <Navigation />
        <main className="container py-8">
          <Card>
            <CardContent className="py-12 text-center">
              <p className="text-muted-foreground">Etkinlik bulunamadı</p>
              <Button asChild className="mt-4">
                <Link href="/events">Etkinliklere Dön</Link>
              </Button>
            </CardContent>
          </Card>
        </main>
      </div>
    );
  }

  const attendees = event.event_attendees || [];
  const attendingCount = attendees.filter((a: any) => a.status === "attending").length;
  const canManageEvent = Boolean(
    isStaff || (user && event.organizer_id === user.id) || rpcCanManageCheckIn
  );

  return (
    <>
      <SEO
        title={`${event.title} - Mezunlar Derneği`}
        description={linkPreview?.description || event.description || "Etkinlik detayları"}
        image={linkPreview?.image}
        url={linkPreview?.url}
      />
      
      <div className="min-h-screen bg-background">
        <Navigation />

        <main className="container py-8">
          <div className="max-w-4xl mx-auto space-y-6">
            <Button variant="ghost" asChild>
              <Link href="/events">← Etkinliklere Dön</Link>
            </Button>

            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 space-y-2">
                    {event.is_approved !== true && (
                      <Badge variant="secondary">Onay bekliyor — henüz herkese görünmüyor</Badge>
                    )}
                    <CardTitle className="text-3xl font-heading">{event.title}</CardTitle>
                    <div className="flex flex-wrap gap-3 text-sm text-muted-foreground">
                      <div className="flex items-center gap-2">
                        <Calendar className="h-4 w-4" />
                        {new Date(event.event_date).toLocaleDateString("tr-TR", {
                          day: "numeric",
                          month: "long",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </div>
                      {event.location && (
                        <div className="flex items-center gap-2">
                          <MapPin className="h-4 w-4" />
                          {event.location}
                        </div>
                      )}
                      {user && (
                        <div className="flex items-center gap-2">
                          <Users className="h-4 w-4" />
                          {attendingCount} katılımcı
                          {event.capacity && ` / ${event.capacity}`}
                        </div>
                      )}
                    </div>
                  </div>
                  {/* Onay bekleyen etkinlik başkalarına görünmez; paylaşılan bağlantı boş açılırdı. */}
                  {event.is_approved === true && <ShareEventButton event={event} />}
                </div>
              </CardHeader>

              <CardContent className="space-y-6">
                {event.online_url && (
                  <div className="rounded-lg border bg-muted/40 p-4">
                    <h3 className="font-semibold mb-2 flex items-center gap-2">
                      <Video className="h-4 w-4" aria-hidden="true" />
                      Çevrim İçi Katılım
                    </h3>
                    <div className="flex flex-wrap items-center gap-3">
                      <Button asChild className="gap-2">
                        <a href={event.online_url} target="_blank" rel="noopener noreferrer">
                          <Video className="h-4 w-4" aria-hidden="true" />
                          Toplantıya Katıl
                        </a>
                      </Button>
                      <a
                        href={event.online_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="break-all text-sm text-primary hover:underline"
                      >
                        {event.online_url}
                      </a>
                    </div>
                  </div>
                )}

                {event.description && (
                  <div>
                    <h3 className="font-semibold mb-2">Açıklama</h3>
                    <p className="text-muted-foreground whitespace-pre-wrap">{event.description}</p>
                  </div>
                )}

                <div>
                  <h3 className="font-semibold mb-3">Katılım Durumunuz</h3>
                  {userRSVP ? (
                    <div className="flex flex-wrap items-center gap-3">
                      <Badge 
                        variant={userRSVP.status === "attending" ? "default" : "secondary"}
                        className="gap-1"
                      >
                        {userRSVP.status === "attending" && <Check className="h-3 w-3" />}
                        {userRSVP.status === "maybe" && <HelpCircle className="h-3 w-3" />}
                        {userRSVP.status === "not_attending" && <X className="h-3 w-3" />}
                        {userRSVP.status === "attending" && "Katılacağım"}
                        {userRSVP.status === "maybe" && "Belki"}
                        {userRSVP.status === "not_attending" && "Katılamıyorum"}
                      </Badge>
                      {userRSVP.checked_in_at && (
                        <Badge className="gap-1 bg-emerald-600 hover:bg-emerald-600 text-white">
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          Giriş Yapıldı (
                          {new Date(userRSVP.checked_in_at).toLocaleTimeString("tr-TR", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                          )
                        </Badge>
                      )}
                      {userRSVP.status === "attending" && (
                        <EventTicketDialog
                          eventId={event.id}
                          eventTitle={event.title}
                          eventDate={event.event_date}
                          eventLocation={event.location}
                          checkedInAt={userRSVP.checked_in_at}
                        />
                      )}
                      <Button 
                        variant="ghost" 
                        size="sm"
                        onClick={handleRemoveRSVP}
                        disabled={rsvpLoading}
                      >
                        İptal Et
                      </Button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-3">
                      <Button
                        onClick={() => handleRSVP("attending")}
                        disabled={rsvpLoading}
                        className="gap-2"
                      >
                        <Check className="h-4 w-4" />
                        Katılacağım
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() => handleRSVP("maybe")}
                        disabled={rsvpLoading}
                        className="gap-2"
                      >
                        <HelpCircle className="h-4 w-4" />
                        Belki
                      </Button>
                      <Button
                        variant="ghost"
                        onClick={() => handleRSVP("not_attending")}
                        disabled={rsvpLoading}
                        className="gap-2"
                      >
                        <X className="h-4 w-4" />
                        Katılamıyorum
                      </Button>
                    </div>
                  )}
                </div>

                {attendees.length > 0 && (
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                      <h3 className="font-semibold">
                        Katılımcılar ({attendingCount})
                      </h3>
                      {canManageEvent && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="gap-2"
                          onClick={() => {
                            const statusLabel: Record<string, string> = {
                              attending: "Katılıyor",
                              maybe: "Belki",
                              not_attending: "Katılmıyor",
                            };
                            const slug = String(event.title || "etkinlik")
                              .toLocaleLowerCase("tr-TR")
                              .replace(/[^a-z0-9ğüşıöç]+/gi, "-")
                              .replace(/^-+|-+$/g, "")
                              .slice(0, 40) || "etkinlik";
                            downloadCsv(
                              `katilimcilar-${slug}.csv`,
                              [
                                "Ad Soyad",
                                "Katılım Durumu",
                                "Giriş Durumu",
                                "Giriş Saati",
                                "Dönem",
                                "Meslek",
                                "E-posta",
                                "Telefon",
                              ],
                              attendees.map((a: any) => [
                                a.user?.full_name || "",
                                statusLabel[a.status] || a.status || "",
                                a.checked_in_at ? "Giriş Yaptı" : "Giriş Yapmadı",
                                a.checked_in_at
                                  ? new Date(a.checked_in_at).toLocaleString("tr-TR")
                                  : "",
                                a.user?.graduation_year ?? "",
                                a.user?.profession || "",
                                a.user?.email || "",
                                a.user?.phone || "",
                              ])
                            );
                          }}
                        >
                          <Download className="h-4 w-4" />
                          Katılımcıları CSV İndir ({attendees.length})
                        </Button>
                      )}
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {attendees
                        .filter((a: any) => a.status === "attending")
                        .map((attendee: any) => (
                          <div
                            key={attendee.id}
                            className="flex items-center justify-between gap-3 p-3 rounded-lg border"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <Avatar className="h-10 w-10">
                                <AvatarImage src={attendee.user?.avatar_url} />
                                <AvatarFallback className="bg-primary text-primary-foreground">
                                  {attendee.user?.full_name?.charAt(0).toUpperCase()}
                                </AvatarFallback>
                              </Avatar>
                              <div className="min-w-0">
                                <p className="font-medium truncate">{attendee.user?.full_name}</p>
                              </div>
                            </div>
                            {canManageEvent && attendee.checked_in_at && (
                              <Badge variant="outline" className="gap-1 border-emerald-500 text-emerald-700 dark:text-emerald-400 shrink-0">
                                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                                Giriş Yaptı
                              </Badge>
                            )}
                          </div>
                        ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            {canManageEvent && (
              <EventCheckInPanel
                eventId={event.id}
                attendees={attendees}
                onUpdated={loadEvent}
              />
            )}
          </div>
        </main>
      </div>
    </>
  );
}
import { useCallback, useEffect, useRef, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { eventService } from "@/services/eventService";
import { computeCheckInStats, parseEventQrInput } from "@/lib/eventCheckIn";
import { useToast } from "@/hooks/use-toast";
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  Loader2,
  QrCode,
  RotateCcw,
  Search,
  UserCheck,
  XCircle,
} from "lucide-react";

interface AttendeeRow {
  id: string;
  user_id?: string | null;
  status?: string | null;
  checked_in_at?: string | null;
  user?: {
    id?: string;
    full_name?: string | null;
    graduation_year?: number | null;
    profession?: string | null;
  } | null;
}

interface EventCheckInPanelProps {
  eventId: string;
  attendees: AttendeeRow[];
  onUpdated: () => void;
}

type ScanBanner = {
  tone: "success" | "warning" | "error";
  title: string;
  detail?: string;
};

export function EventCheckInPanel({ eventId, attendees, onUpdated }: EventCheckInPanelProps) {
  const { toast } = useToast();
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [banner, setBanner] = useState<ScanBanner | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const lastScanRef = useRef<{ value: string; at: number }>({ value: "", at: 0 });
  const processingScanRef = useRef(false);

  const stopCamera = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const handleQrToken = useCallback(
    async (rawToken: string) => {
      const parsed = parseEventQrInput(rawToken, eventId);
      if (!parsed.ok) {
        if (parsed.reason === "wrong_event") {
          setBanner({
            tone: "error",
            title: "Farklı etkinlik bileti",
            detail: "Okutulan QR bilet bu etkinliğe ait değil.",
          });
        } else if (parsed.reason === "invalid_format") {
          setBanner({
            tone: "error",
            title: "Geçersiz QR kod",
            detail: "EYMeder etkinlik bileti veya üye QR kodu (EYMDER-...) bekleniyor.",
          });
        }
        return false;
      }

      setSubmitting(true);
      try {
        const res = await eventService.checkInAttendee({
          eventId,
          qrToken: rawToken.trim(),
        });

        if (!res.ok) {
          setBanner({
            tone: "error",
            title: "Giriş yapılamadı",
            detail: res.error || "Üye doğrulanamadı.",
          });
          return false;
        }

        const label = res.graduation_year
          ? `${res.full_name || "Üye"} ('${String(res.graduation_year).slice(-2)})`
          : res.full_name || "Üye";

        if (res.already_checked_in) {
          const timeText = res.checked_in_at
            ? new Date(res.checked_in_at).toLocaleTimeString("tr-TR", {
                hour: "2-digit",
                minute: "2-digit",
              })
            : "";
          setBanner({
            tone: "warning",
            title: `Zaten giriş yapılmış: ${label}`,
            detail: timeText ? `İlk giriş saati: ${timeText}` : undefined,
          });
        } else {
          setBanner({
            tone: "success",
            title: `Giriş onaylandı: ${label}`,
            detail: res.walk_in
              ? "Ön kaydı yoktu; kapı girişiyle katılımcı listesine eklendi."
              : "Katılımcı girişi kaydedildi.",
          });
          onUpdated();
        }
        return true;
      } finally {
        setSubmitting(false);
      }
    },
    [eventId, onUpdated]
  );

  useEffect(() => {
    if (!cameraOpen) {
      stopCamera();
      return;
    }

    let cancelled = false;
    setCameraError(null);

    const start = async () => {
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        setCameraError("Tarayıcınız kamera erişimini desteklemiyor. Manuel kod girişini kullanabilirsiniz.");
        setCameraOpen(false);
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }

        const NativeDetector = (window as any).BarcodeDetector;
        const detector = NativeDetector ? new NativeDetector({ formats: ["qr_code"] }) : null;
        const jsQrModule = detector ? null : await import("jsqr");
        const jsQR = jsQrModule?.default;

        if (cancelled) return;

        timerRef.current = window.setInterval(async () => {
          if (processingScanRef.current) return;
          const video = videoRef.current;
          if (!video || video.readyState < 2 || video.videoWidth === 0) return;

          processingScanRef.current = true;
          try {
            let detected: string | null = null;
            if (detector) {
              const codes = await detector.detect(video);
              if (codes && codes.length > 0 && codes[0].rawValue) {
                detected = String(codes[0].rawValue);
              }
            } else if (jsQR) {
              const canvas = canvasRef.current ?? document.createElement("canvas");
              canvasRef.current = canvas;
              canvas.width = video.videoWidth;
              canvas.height = video.videoHeight;
              const ctx = canvas.getContext("2d", { willReadFrequently: true });
              if (ctx) {
                ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
                const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
                const code = jsQR(img.data, img.width, img.height, {
                  inversionAttempts: "dontInvert",
                });
                if (code?.data) {
                  detected = code.data;
                }
              }
            }

            if (detected) {
              const now = Date.now();
              if (
                lastScanRef.current.value === detected &&
                now - lastScanRef.current.at < 3500
              ) {
                return;
              }
              lastScanRef.current = { value: detected, at: now };
              await handleQrToken(detected);
            }
          } catch {
            // Transient frame decode errors are safe to ignore while streaming.
          } finally {
            processingScanRef.current = false;
          }
        }, 220);
      } catch {
        if (!cancelled) {
          setCameraError(
            "Kamera açılamadı. Kamera iznini kontrol edin veya aşağıdan manuel kod / isim ile giriş işaretleyin."
          );
          setCameraOpen(false);
        }
      }
    };

    start();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [cameraOpen, handleQrToken, stopCamera]);

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    const ok = await handleQrToken(manualCode);
    if (ok) {
      setManualCode("");
    }
  };

  const handleToggleUser = async (userId: string, undo: boolean) => {
    setBusyUserId(userId);
    try {
      const res = await eventService.checkInAttendee({
        eventId,
        attendeeUserId: userId,
        undo,
      });
      if (!res.ok) {
        toast({
          title: "İşlem başarısız",
          description: res.error || "Katılımcı durumu güncellenemedi.",
          variant: "destructive",
        });
        return;
      }
      toast({
        title: undo ? "Giriş geri alındı" : "Giriş kaydedildi",
        description: res.full_name || undefined,
      });
      onUpdated();
    } finally {
      setBusyUserId(null);
    }
  };

  const stats = computeCheckInStats(attendees);
  const normalizedQuery = searchQuery.trim().toLocaleLowerCase("tr-TR");
  const eligibleAttendees = attendees.filter(
    (a) => a.status === "attending" || a.status === "maybe" || Boolean(a.checked_in_at)
  );
  const filteredAttendees = normalizedQuery
    ? eligibleAttendees.filter((a) => {
        const name = (a.user?.full_name || "").toLocaleLowerCase("tr-TR");
        const year = String(a.user?.graduation_year ?? "");
        return name.includes(normalizedQuery) || year.includes(normalizedQuery);
      })
    : eligibleAttendees;

  return (
    <Card className="border-primary/30">
      <CardHeader className="pb-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg">
              <QrCode className="h-5 w-5 text-primary" aria-hidden="true" />
              Kapı Giriş Kontrolü (QR Check-in)
            </CardTitle>
            <CardDescription>
              Katılımcıların QR biletini okutun, üye kodunu girin veya listeden işaretleyin.
            </CardDescription>
          </div>
          <Badge variant="secondary" className="text-sm px-3 py-1">
            Giriş Yapan: {stats.checkedInCount} / {stats.attendingCount} (%{stats.checkInRate})
          </Badge>
        </div>

        <div
          className="h-2 w-full overflow-hidden rounded-full bg-muted mt-2"
          role="progressbar"
          aria-valuenow={stats.checkInRate}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Etkinlik giriş oranı"
        >
          <div
            className="h-full bg-emerald-600 transition-all"
            style={{ width: `${Math.min(100, stats.checkInRate)}%` }}
          />
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            variant={cameraOpen ? "destructive" : "default"}
            onClick={() => setCameraOpen((prev) => !prev)}
            className="gap-2"
          >
            {cameraOpen ? (
              <>
                <CameraOff className="h-4 w-4" aria-hidden="true" />
                Kamerayı Kapat
              </>
            ) : (
              <>
                <Camera className="h-4 w-4" aria-hidden="true" />
                Kamerayla QR Okut
              </>
            )}
          </Button>

          <form onSubmit={handleManualSubmit} className="flex flex-1 min-w-[240px] gap-2">
            <Input
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="Üye kodu (EYMDER-...) veya QR metni"
              aria-label="Manuel QR veya üye kodu"
            />
            <Button type="submit" variant="secondary" disabled={submitting || !manualCode.trim()}>
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Onayla"}
            </Button>
          </form>
        </div>

        {cameraError && (
          <p className="text-sm text-destructive" role="alert">
            {cameraError}
          </p>
        )}

        {cameraOpen && (
          <div className="overflow-hidden rounded-xl border bg-black max-w-sm mx-auto">
            <video
              ref={videoRef}
              className="w-full aspect-square object-cover"
              playsInline
              muted
            />
          </div>
        )}

        {banner && (
          <div
            role="status"
            className={
              "flex items-start gap-3 rounded-lg border p-3 text-sm " +
              (banner.tone === "success"
                ? "border-emerald-300 bg-emerald-50 text-emerald-950 dark:bg-emerald-950/30 dark:text-emerald-100"
                : banner.tone === "warning"
                ? "border-amber-300 bg-amber-50 text-amber-950 dark:bg-amber-950/30 dark:text-amber-100"
                : "border-red-300 bg-red-50 text-red-950 dark:bg-red-950/30 dark:text-red-100")
            }
          >
            {banner.tone === "success" && (
              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
            )}
            {banner.tone === "warning" && (
              <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
            )}
            {banner.tone === "error" && (
              <XCircle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
            )}
            <div>
              <p className="font-semibold">{banner.title}</p>
              {banner.detail && <p className="text-xs opacity-90 mt-0.5">{banner.detail}</p>}
            </div>
          </div>
        )}

        {eligibleAttendees.length > 0 && (
          <div className="space-y-2 pt-2 border-t">
            <div className="relative">
              <Search
                className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Katılımcı adı veya dönem ile hızlı ara..."
                className="pl-9"
                aria-label="Katılımcı ara"
              />
            </div>

            <div className="max-h-72 overflow-y-auto divide-y rounded-lg border">
              {filteredAttendees.length === 0 ? (
                <p className="p-4 text-center text-sm text-muted-foreground">
                  Eşleşen katılımcı bulunamadı.
                </p>
              ) : (
                filteredAttendees.map((attendee) => {
                  const attendeeUserId = attendee.user_id || attendee.user?.id;
                  const isCheckedIn = Boolean(attendee.checked_in_at);
                  const isBusy = Boolean(attendeeUserId && busyUserId === attendeeUserId);

                  return (
                    <div
                      key={attendee.id}
                      className="flex flex-wrap items-center justify-between gap-2 p-2.5 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-medium truncate">
                          {attendee.user?.full_name || "Üye"}
                          {attendee.user?.graduation_year
                            ? ` ('${String(attendee.user.graduation_year).slice(-2)})`
                            : ""}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {isCheckedIn && attendee.checked_in_at
                            ? `Giriş yaptı · ${new Date(attendee.checked_in_at).toLocaleTimeString(
                                "tr-TR",
                                { hour: "2-digit", minute: "2-digit" }
                              )}`
                            : attendee.status === "maybe"
                            ? "Belki"
                            : "Bekleniyor"}
                        </p>
                      </div>

                      {attendeeUserId && (
                        <Button
                          type="button"
                          size="sm"
                          variant={isCheckedIn ? "ghost" : "outline"}
                          disabled={isBusy}
                          onClick={() => handleToggleUser(attendeeUserId, isCheckedIn)}
                          className="gap-1.5"
                        >
                          {isBusy ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : isCheckedIn ? (
                            <>
                              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                              Geri Al
                            </>
                          ) : (
                            <>
                              <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                              Giriş İşaretle
                            </>
                          )}
                        </Button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

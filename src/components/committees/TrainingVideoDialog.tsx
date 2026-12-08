import { useRef, useState } from "react";
import { PlayCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import {
  TRAINING_CHAPTERS,
  TRAINING_VIDEO_POSTER,
  TRAINING_VIDEO_SRC,
  chapterIndexAt,
  formatChapterTime,
} from "@/lib/committees/trainingVideo";

/** Komiteler sayfasındaki "Nasıl kullanılır?" butonu ve eğitim videosu penceresi. */
export function TrainingVideoDialog() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [current, setCurrent] = useState(0);

  const jumpTo = (seconds: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = seconds;
    void video.play().catch(() => {
      // Tarayıcı otomatik oynatmayı engellerse kullanıcı oynat düğmesine basar.
    });
  };

  return (
    <Dialog onOpenChange={(open) => !open && setCurrent(0)}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <PlayCircle className="mr-2 h-4 w-4" aria-hidden="true" />
          Nasıl kullanılır?
          <span className="ml-1 text-muted-foreground">(10 dk)</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[95vh] max-w-4xl overflow-y-auto p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle>Komite &amp; Proje Takip: kullanım eğitimi</DialogTitle>
          <DialogDescription>
            Komiteler, projeler, görevler ve toplantıların nasıl yönetildiğini 10 dakikada anlatan video. Bir bölüme
            tıklayarak doğrudan o konuya geçebilirsiniz.
          </DialogDescription>
        </DialogHeader>

        <video
          ref={videoRef}
          src={TRAINING_VIDEO_SRC}
          poster={TRAINING_VIDEO_POSTER}
          controls
          playsInline
          preload="none"
          className="aspect-video w-full rounded-md bg-muted"
          onTimeUpdate={(e) => setCurrent(chapterIndexAt(e.currentTarget.currentTime))}
        >
          Tarayıcınız video oynatmayı desteklemiyor.
        </video>

        <nav aria-label="Video bölümleri">
          <ol className="grid gap-1 sm:grid-cols-2">
            {TRAINING_CHAPTERS.map((chapter, i) => (
              <li key={chapter.start}>
                <button
                  type="button"
                  onClick={() => jumpTo(chapter.start)}
                  aria-current={i === current ? "true" : undefined}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm transition-colors hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                    i === current && "bg-muted font-medium",
                  )}
                >
                  <span className="w-10 shrink-0 tabular-nums text-muted-foreground">
                    {formatChapterTime(chapter.start)}
                  </span>
                  {chapter.title}
                </button>
              </li>
            ))}
          </ol>
        </nav>
      </DialogContent>
    </Dialog>
  );
}

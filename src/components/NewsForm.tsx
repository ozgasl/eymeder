import { useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { newsService } from "@/services/newsService";
import { acceptAttribute, GALLERY_PHOTO_UPLOAD, validateUpload } from "@/lib/fileUpload";
import { safeHttpUrl } from "@/lib/safeUrl";
import { ImageOff, Loader2, Upload, X } from "lucide-react";

export interface NewsFormValues {
  title: string;
  content: string;
  cover_image_url: string;
  published: boolean;
}

interface NewsFormProps {
  initialValues?: Partial<NewsFormValues>;
  submitLabel: string;
  submitting: boolean;
  onSubmit: (values: NewsFormValues) => Promise<void> | void;
  onCancel: () => void;
}

export function NewsForm({
  initialValues,
  submitLabel,
  submitting,
  onSubmit,
  onCancel,
}: NewsFormProps) {
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [title, setTitle] = useState(initialValues?.title ?? "");
  const [content, setContent] = useState(initialValues?.content ?? "");
  const [coverImage, setCoverImage] = useState(initialValues?.cover_image_url ?? "");
  const [published, setPublished] = useState(initialValues?.published ?? true);
  const [uploading, setUploading] = useState(false);
  const [localPreview, setLocalPreview] = useState<string | null>(null);

  const previewUrl = localPreview || safeHttpUrl(coverImage);

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;

    const validation = validateUpload(file, GALLERY_PHOTO_UPLOAD);
    if (!validation.ok) {
      toast({ title: "Dosya kabul edilmedi", description: validation.message, variant: "destructive" });
      return;
    }

    const blobUrl = URL.createObjectURL(file);
    setLocalPreview(blobUrl);
    setUploading(true);

    const { url, error } = await newsService.uploadCoverImage(file);

    setUploading(false);
    URL.revokeObjectURL(blobUrl);
    setLocalPreview(null);

    if (error || !url) {
      toast({
        title: "Görsel yüklenemedi",
        description: error?.message || "Bilinmeyen bir hata oluştu.",
        variant: "destructive",
      });
      return;
    }

    setCoverImage(url);
    toast({ title: "Kapak görseli yüklendi" });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    const trimmedContent = content.trim();
    const trimmedCover = coverImage.trim();

    if (!trimmedTitle || !trimmedContent) {
      toast({
        title: "Hata",
        description: "Lütfen başlık ve içerik girin.",
        variant: "destructive",
      });
      return;
    }

    if (trimmedCover && !safeHttpUrl(trimmedCover)) {
      toast({
        title: "Geçersiz görsel bağlantısı",
        description: "Kapak görseli adresi http:// veya https:// ile başlamalıdır.",
        variant: "destructive",
      });
      return;
    }

    await onSubmit({
      title: trimmedTitle,
      content: trimmedContent,
      cover_image_url: trimmedCover,
      published,
    });
  };

  const busy = submitting || uploading;

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="space-y-2">
        <Label htmlFor="news-title">Başlık *</Label>
        <Input
          id="news-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Haber başlığı"
          disabled={busy}
          required
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="news-cover">Kapak Görseli (opsiyonel)</Label>
        <div className="rounded-md border bg-muted/40 overflow-hidden flex items-center justify-center min-h-[160px] max-h-72">
          {previewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={previewUrl}
              alt="Kapak görseli önizleme"
              className="max-h-72 w-auto max-w-full object-contain"
            />
          ) : (
            <div className="flex flex-col items-center gap-1 py-8 text-xs text-muted-foreground">
              <ImageOff className="h-6 w-6" aria-hidden="true" />
              <span>Kapak görseli seçilmedi</span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
          >
            {uploading ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" aria-hidden="true" />
            ) : (
              <Upload className="h-4 w-4 mr-2" aria-hidden="true" />
            )}
            Görsel Yükle
          </Button>
          {coverImage && !uploading && (
            <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => setCoverImage("")}>
              <X className="h-4 w-4 mr-2" aria-hidden="true" /> Görseli Kaldır
            </Button>
          )}
          <span className="text-xs text-muted-foreground">
            {GALLERY_PHOTO_UPLOAD.formatLabel} · en fazla 10 MB
          </span>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept={acceptAttribute(GALLERY_PHOTO_UPLOAD)}
          className="hidden"
          onChange={handleFileChange}
        />

        <Input
          id="news-cover"
          type="url"
          value={coverImage}
          onChange={(e) => setCoverImage(e.target.value)}
          placeholder="ya da görsel adresini yapıştırın (https://...)"
          disabled={busy}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="news-content">İçerik *</Label>
        <Textarea
          id="news-content"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Haber içeriği..."
          rows={12}
          disabled={busy}
          required
        />
      </div>

      <div className="flex items-center justify-between rounded-md border p-3">
        <div>
          <Label htmlFor="news-published">Yayında</Label>
          <p className="text-xs text-muted-foreground">
            Kapalıyken haber taslak olarak kalır, yalnızca yönetim ekibi görür.
          </p>
        </div>
        <Switch id="news-published" checked={published} onCheckedChange={setPublished} disabled={busy} />
      </div>

      <div className="flex gap-2">
        <Button type="submit" disabled={busy} className="flex-1">
          {submitting && <Loader2 className="h-4 w-4 animate-spin mr-2" aria-hidden="true" />}
          {submitLabel}
        </Button>
        <Button type="button" variant="outline" disabled={busy} onClick={onCancel}>
          İptal
        </Button>
      </div>
    </form>
  );
}

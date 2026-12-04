import { useRef, useState } from "react";
import { Download, FileText, Loader2, MessageSquare, Paperclip, Pencil, Trash2, Upload } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { initials } from "@/components/committees/MemberPicker";
import { useToast } from "@/hooks/use-toast";
import { ISTANBUL_TZ } from "@/lib/committees/calendar";
import {
  ACCEPT_ATTRIBUTE,
  MAX_COMMENT_LENGTH,
  MAX_FILES_PER_TASK,
  canEditComment,
  canRemoveOwnOrChair,
  formatBytes,
} from "@/lib/committees/taskFiles";
import { committeeTaskService, type TaskAttachment, type TaskComment } from "@/services/committeeTaskService";

// Görev sayfasının yorum ve ek bölümleri (Faz 5b). Yazma yalnızca komite
// üyelerinde (canContribute); YK/DK/admin okur ve dosya indirir.

const when = (iso: string) =>
  new Date(iso).toLocaleString("tr-TR", {
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: ISTANBUL_TZ,
  });

interface Viewer {
  userId: string;
  isChair: boolean;
  canContribute: boolean;
}

export function TaskAttachments({
  taskId,
  files,
  viewer,
  onChanged,
}: {
  taskId: string;
  files: TaskAttachment[];
  viewer: Viewer;
  onChanged: () => Promise<void> | void;
}) {
  const { toast } = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const upload = async (list: FileList | null) => {
    if (!list || list.length === 0) return;
    setUploading(true);
    let count = files.length;
    try {
      for (const file of Array.from(list)) {
        try {
          await committeeTaskService.uploadAttachment(taskId, file, count);
          count += 1;
        } catch (e) {
          toast({ title: `${file.name} yüklenemedi`, description: (e as Error).message, variant: "destructive" });
        }
      }
      await onChanged();
    } finally {
      setUploading(false);
      if (input.current) input.current.value = "";
    }
  };

  const open = async (file: TaskAttachment) => {
    setBusyId(file.id);
    try {
      const url = await committeeTaskService.attachmentUrl(file.id);
      window.location.assign(url);
    } catch (e) {
      toast({ title: "Dosya açılamadı", description: (e as Error).message, variant: "destructive" });
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (file: TaskAttachment) => {
    if (!window.confirm(`"${file.file_name}" silinsin mi?`)) return;
    setBusyId(file.id);
    try {
      await committeeTaskService.deleteAttachment(file.id);
      toast({ title: "Dosya silindi" });
      await onChanged();
    } catch (e) {
      toast({ title: "Dosya silinemedi", description: (e as Error).message, variant: "destructive" });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
        <CardTitle className="flex items-center gap-2 text-lg">
          <Paperclip className="h-5 w-5 text-primary" aria-hidden="true" />
          Ekler ({files.length})
        </CardTitle>
        {viewer.canContribute && files.length < MAX_FILES_PER_TASK && (
          <>
            <input
              ref={input}
              id={`task-files-${taskId}`}
              type="file"
              multiple
              accept={ACCEPT_ATTRIBUTE}
              className="sr-only"
              onChange={(e) => upload(e.target.files)}
              disabled={uploading}
            />
            <Button variant="outline" size="sm" onClick={() => input.current?.click()} disabled={uploading}>
              {uploading ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Upload className="mr-2 h-4 w-4" aria-hidden="true" />
              )}
              Dosya ekle
            </Button>
          </>
        )}
      </CardHeader>
      <CardContent className="p-0 pb-2">
        {files.length === 0 ? (
          <p className="px-6 pb-4 text-sm text-muted-foreground">
            Henüz dosya yok.
            {viewer.canContribute && " PDF, görsel, Office/LibreOffice belgesi, TXT veya CSV ekleyebilirsiniz (en fazla 10 MB)."}
          </p>
        ) : (
          <ul className="divide-y">
            {files.map((f) => (
              <li key={f.id} className="flex items-center gap-3 px-6 py-3 text-sm">
                <FileText className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => open(f)}
                    className="block max-w-full truncate text-left font-medium text-primary hover:underline"
                    disabled={busyId === f.id}
                  >
                    {f.file_name}
                  </button>
                  <p className="text-xs text-muted-foreground">
                    {formatBytes(f.size_bytes)} · {f.uploader?.full_name ?? "Eski üye"} · {when(f.created_at)}
                  </p>
                </div>
                <Button variant="ghost" size="icon" onClick={() => open(f)} disabled={busyId === f.id} aria-label={`${f.file_name} indir`}>
                  {busyId === f.id ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Download className="h-4 w-4" aria-hidden="true" />
                  )}
                </Button>
                {viewer.canContribute &&
                  canRemoveOwnOrChair({ isChair: viewer.isChair, userId: viewer.userId, ownerId: f.uploaded_by }) && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-destructive"
                      onClick={() => remove(f)}
                      disabled={busyId === f.id}
                      aria-label={`${f.file_name} sil`}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  )}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function CommentItem({
  comment,
  viewer,
  onChanged,
}: {
  comment: TaskComment;
  viewer: Viewer;
  onChanged: () => Promise<void> | void;
}) {
  const { toast } = useToast();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(comment.body);
  const [busy, setBusy] = useState(false);
  const mine = canEditComment(viewer.userId, comment.author_id);
  const canRemove =
    viewer.canContribute && canRemoveOwnOrChair({ isChair: viewer.isChair, userId: viewer.userId, ownerId: comment.author_id });

  const save = async () => {
    if (!text.trim()) return;
    setBusy(true);
    try {
      await committeeTaskService.updateComment(comment.id, text.trim());
      setEditing(false);
      await onChanged();
    } catch (e) {
      toast({ title: "Yorum kaydedilemedi", description: (e as Error).message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!window.confirm("Yorum silinsin mi?")) return;
    setBusy(true);
    try {
      await committeeTaskService.deleteComment(comment.id);
      await onChanged();
    } catch (e) {
      toast({ title: "Yorum silinemedi", description: (e as Error).message, variant: "destructive" });
      setBusy(false);
    }
  };

  return (
    <li className="flex gap-3 px-6 py-4">
      <Avatar className="h-8 w-8 shrink-0">
        <AvatarImage src={comment.author?.avatar_url ?? undefined} alt="" />
        <AvatarFallback className="text-xs">{initials(comment.author?.full_name)}</AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1 space-y-1">
        <p className="text-sm">
          <span className="font-medium">{comment.author?.full_name ?? "Eski üye"}</span>{" "}
          <span className="text-xs text-muted-foreground">
            {when(comment.created_at)}
            {comment.edited_at && " · düzenlendi"}
          </span>
        </p>
        {editing ? (
          <div className="space-y-2">
            <Label htmlFor={`comment-edit-${comment.id}`} className="sr-only">
              Yorumu düzenle
            </Label>
            <Textarea
              id={`comment-edit-${comment.id}`}
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={3}
              maxLength={MAX_COMMENT_LENGTH}
            />
            <div className="flex gap-2">
              <Button size="sm" onClick={save} disabled={busy || !text.trim()}>
                {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
                Kaydet
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setText(comment.body);
                  setEditing(false);
                }}
                disabled={busy}
              >
                Vazgeç
              </Button>
            </div>
          </div>
        ) : (
          <p className="whitespace-pre-wrap break-words text-sm">{comment.body}</p>
        )}
        {!editing && viewer.canContribute && (mine || canRemove) && (
          <div className="flex gap-1">
            {mine && (
              <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => setEditing(true)} disabled={busy}>
                <Pencil className="mr-1 h-3 w-3" aria-hidden="true" />
                Düzenle
              </Button>
            )}
            {canRemove && (
              <Button variant="ghost" size="sm" className="h-7 px-2 text-xs text-destructive" onClick={remove} disabled={busy}>
                <Trash2 className="mr-1 h-3 w-3" aria-hidden="true" />
                Sil
              </Button>
            )}
          </div>
        )}
      </div>
    </li>
  );
}

export function TaskComments({
  taskId,
  comments,
  viewer,
  onChanged,
}: {
  taskId: string;
  comments: TaskComment[];
  viewer: Viewer;
  onChanged: () => Promise<void> | void;
}) {
  const { toast } = useToast();
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setSending(true);
    try {
      await committeeTaskService.addComment(taskId, text.trim());
      setText("");
      await onChanged();
    } catch (err) {
      toast({ title: "Yorum gönderilemedi", description: (err as Error).message, variant: "destructive" });
    } finally {
      setSending(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <MessageSquare className="h-5 w-5 text-primary" aria-hidden="true" />
          Yorumlar ({comments.length})
        </CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        {comments.length === 0 ? (
          <p className="px-6 pb-4 text-sm text-muted-foreground">Henüz yorum yok.</p>
        ) : (
          <ul className="divide-y border-t">
            {comments.map((c) => (
              <CommentItem key={c.id} comment={c} viewer={viewer} onChanged={onChanged} />
            ))}
          </ul>
        )}
        {viewer.canContribute ? (
          <form onSubmit={send} className="space-y-2 border-t p-6">
            <Label htmlFor={`comment-new-${taskId}`}>Yorum yaz</Label>
            <Textarea
              id={`comment-new-${taskId}`}
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={3}
              maxLength={MAX_COMMENT_LENGTH}
              placeholder="Gelişmeyi, soruyu ya da notu yazın. Sorumlular ve başkan bildirim alır."
            />
            <Button type="submit" disabled={sending || !text.trim()}>
              {sending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
              Gönder
            </Button>
          </form>
        ) : (
          <p className="border-t px-6 py-4 text-sm text-muted-foreground">Yorumları yalnızca komite üyeleri yazabilir.</p>
        )}
      </CardContent>
    </Card>
  );
}

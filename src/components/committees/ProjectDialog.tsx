import { useEffect, useState } from "react";
import { DatePickerField } from "@/components/DatePickerField";
import { Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { PROJECT_STATUSES, PROJECT_STATUS_LABELS, type ProjectStatus } from "@/lib/committees/tasks";
import type { CommitteeMemberRow } from "@/services/committeeService";
import type { CommitteeProject, ProjectInput } from "@/services/committeeWorkService";

const NO_OWNER = "__none__";

interface ProjectDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: CommitteeProject | null;
  members: CommitteeMemberRow[];
  onSave: (input: ProjectInput) => Promise<void>;
  onDelete?: () => Promise<void>;
}

const emptyInput: ProjectInput = {
  title: "",
  description: null,
  ownerId: null,
  status: "planlandi",
  startsOn: null,
  endsOn: null,
};

export function ProjectDialog({ open, onOpenChange, project, members, onSave, onDelete }: ProjectDialogProps) {
  const [form, setForm] = useState<ProjectInput>(emptyInput);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setForm(
      project
        ? {
            title: project.title,
            description: project.description,
            ownerId: project.owner_id,
            status: project.status,
            startsOn: project.starts_on,
            endsOn: project.ends_on,
          }
        : emptyInput,
    );
  }, [open, project]);

  const set = <K extends keyof ProjectInput>(key: K, value: ProjectInput[K]) => setForm((f) => ({ ...f, [key]: value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.title.trim().length < 2) return setError("Proje adı en az 2 karakter olmalı.");
    if (form.startsOn && form.endsOn && form.endsOn < form.startsOn) return setError("Bitiş tarihi başlangıçtan önce olamaz.");
    setSaving(true);
    setError(null);
    try {
      await onSave({ ...form, title: form.title.trim(), description: form.description?.trim() || null });
      onOpenChange(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!onDelete || !window.confirm("Proje ve projedeki tüm görevler silinsin mi? Bu işlem geri alınamaz.")) return;
    setSaving(true);
    try {
      await onDelete();
      onOpenChange(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{project ? "Projeyi Düzenle" : "Yeni Proje"}</DialogTitle>
          <DialogDescription>Proje, komitenin bu dönemki işlerini bir başlık altında toplar.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="project-title">Proje adı</Label>
            <Input id="project-title" value={form.title} onChange={(e) => set("title", e.target.value)} maxLength={200} required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="project-description">Açıklama</Label>
            <Textarea
              id="project-description"
              value={form.description ?? ""}
              onChange={(e) => set("description", e.target.value)}
              rows={3}
              maxLength={5000}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="project-owner">Proje sorumlusu</Label>
              <Select value={form.ownerId ?? NO_OWNER} onValueChange={(v) => set("ownerId", v === NO_OWNER ? null : v)}>
                <SelectTrigger id="project-owner">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_OWNER}>Belirlenmedi</SelectItem>
                  {members.map((m) => (
                    <SelectItem key={m.user_id} value={m.user_id}>
                      {m.member?.full_name ?? "İsimsiz üye"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="project-status">Durum</Label>
              <Select value={form.status} onValueChange={(v) => set("status", v as ProjectStatus)}>
                <SelectTrigger id="project-status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PROJECT_STATUSES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {PROJECT_STATUS_LABELS[s]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="project-starts">Başlangıç</Label>
              <DatePickerField id="project-starts" clearable value={form.startsOn} onChange={(v) => set("startsOn", v || null)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="project-ends">Bitiş</Label>
              <DatePickerField id="project-ends" clearable value={form.endsOn} onChange={(v) => set("endsOn", v || null)} />
            </div>
          </div>

          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}

          <DialogFooter className="gap-2 sm:justify-between">
            {project && onDelete ? (
              <Button type="button" variant="ghost" className="text-destructive" onClick={remove} disabled={saving}>
                <Trash2 className="mr-2 h-4 w-4" aria-hidden="true" />
                Sil
              </Button>
            ) : (
              <span />
            )}
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
              Kaydet
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

import { useEffect, useState } from "react";
import { DatePickerField } from "@/components/DatePickerField";
import Link from "next/link";
import { ArrowRight, Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  TASK_PRIORITIES,
  TASK_PRIORITY_LABELS,
  TASK_STATUSES,
  TASK_STATUS_LABELS,
  type TaskPriority,
  type TaskStatus,
} from "@/lib/committees/tasks";
import type { CommitteeMemberRow } from "@/services/committeeService";
import type { CommitteeProject, CommitteeTask, TaskInput } from "@/services/committeeWorkService";

const NO_PROJECT = "__none__";

interface TaskDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** null: yeni görev. */
  task: CommitteeTask | null;
  defaultProjectId?: string | null;
  projects: CommitteeProject[];
  members: CommitteeMemberRow[];
  onSave: (input: TaskInput) => Promise<void>;
  onDelete?: () => Promise<void>;
  /** Görev sayfası (yorumlar, dosyalar); düzenlemede bağlantı olarak gösterilir. */
  pageHref?: string;
}

const emptyInput = (projectId: string | null): TaskInput => ({
  projectId,
  title: "",
  description: null,
  status: "yapilacak",
  priority: "normal",
  startsOn: null,
  dueOn: null,
  assigneeIds: [],
});

export function TaskDialog({
  open,
  onOpenChange,
  task,
  defaultProjectId,
  projects,
  members,
  onSave,
  onDelete,
  pageHref,
}: TaskDialogProps) {
  const [form, setForm] = useState<TaskInput>(emptyInput(null));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setForm(
      task
        ? {
            projectId: task.project_id,
            title: task.title,
            description: task.description,
            status: task.status,
            priority: task.priority,
            startsOn: task.starts_on,
            dueOn: task.due_on,
            // Komiteden ayrılmış eski sorumlular listede görünmez; kaydederken düşer.
            assigneeIds: task.assignee_ids.filter((id) => members.some((m) => m.user_id === id)),
          }
        : emptyInput(defaultProjectId ?? null),
    );
  }, [open, task, defaultProjectId, members]);

  const set = <K extends keyof TaskInput>(key: K, value: TaskInput[K]) => setForm((f) => ({ ...f, [key]: value }));

  const toggleAssignee = (userId: string, checked: boolean) =>
    set("assigneeIds", checked ? [...form.assigneeIds, userId] : form.assigneeIds.filter((id) => id !== userId));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.title.trim().length < 2) return setError("Görev adı en az 2 karakter olmalı.");
    if (form.startsOn && form.dueOn && form.dueOn < form.startsOn) return setError("Son tarih başlangıçtan önce olamaz.");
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
    if (!onDelete || !window.confirm("Görev silinsin mi? Bu işlem geri alınamaz.")) return;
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
          <DialogTitle>{task ? "Görevi Düzenle" : "Yeni Görev"}</DialogTitle>
          <DialogDescription>Yeni atanan sorumlulara uygulama içi bildirim gider.</DialogDescription>
          {task && pageHref && (
            <Link href={pageHref} className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
              Görev sayfası: yorumlar ve dosya ekleri
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          )}
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="task-title">Görev</Label>
            <Input id="task-title" value={form.title} onChange={(e) => set("title", e.target.value)} maxLength={200} required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="task-description">Açıklama</Label>
            <Textarea
              id="task-description"
              value={form.description ?? ""}
              onChange={(e) => set("description", e.target.value)}
              rows={3}
              maxLength={5000}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="task-project">Proje</Label>
              <Select value={form.projectId ?? NO_PROJECT} onValueChange={(v) => set("projectId", v === NO_PROJECT ? null : v)}>
                <SelectTrigger id="task-project">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_PROJECT}>Projesiz (genel iş)</SelectItem>
                  {projects.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="task-priority">Öncelik</Label>
              <Select value={form.priority} onValueChange={(v) => set("priority", v as TaskPriority)}>
                <SelectTrigger id="task-priority">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TASK_PRIORITIES.map((p) => (
                    <SelectItem key={p} value={p}>
                      {TASK_PRIORITY_LABELS[p]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="task-starts">Başlangıç</Label>
              <DatePickerField id="task-starts" clearable value={form.startsOn} onChange={(v) => set("startsOn", v || null)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="task-due">Son tarih</Label>
              <DatePickerField id="task-due" clearable value={form.dueOn} onChange={(v) => set("dueOn", v || null)} />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="task-status">Durum</Label>
              <Select value={form.status} onValueChange={(v) => set("status", v as TaskStatus)}>
                <SelectTrigger id="task-status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TASK_STATUSES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {TASK_STATUS_LABELS[s]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Sorumlular</legend>
            <div className="grid max-h-48 gap-2 overflow-y-auto rounded-md border p-3 sm:grid-cols-2">
              {members.map((m) => {
                const id = `assignee-${m.user_id}`;
                return (
                  <div key={m.user_id} className="flex items-center gap-2">
                    <Checkbox
                      id={id}
                      checked={form.assigneeIds.includes(m.user_id)}
                      onCheckedChange={(c) => toggleAssignee(m.user_id, c === true)}
                    />
                    <Label htmlFor={id} className="font-normal">
                      {m.member?.full_name ?? "İsimsiz üye"}
                    </Label>
                  </div>
                );
              })}
            </div>
          </fieldset>

          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}

          <DialogFooter className="gap-2 sm:justify-between">
            {task && onDelete ? (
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

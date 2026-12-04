import { useEffect, useState } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  ACTIVITY_KINDS,
  ACTIVITY_KIND_LABELS,
  ACTIVITY_STATUSES,
  ACTIVITY_STATUS_LABELS,
  istanbulDate,
  istanbulDayStartIso,
  istanbulLocalToIso,
  isoToIstanbulLocal,
  type ActivityKind,
  type ActivityStatus,
} from "@/lib/committees/calendar";
import type { CommitteeMemberRow } from "@/services/committeeService";
import type { ActivityInput, CommitteeActivity } from "@/services/committeeMeetingService";
import type { CommitteeProject } from "@/services/committeeWorkService";
import type { CommitteeGoal } from "@/services/committeeReportService";
import { formatPeriodDate } from "@/lib/committees/format";

const NO_PROJECT = "__none__";
const NO_GOAL = "__auto__";

interface FormState {
  kind: ActivityKind;
  title: string;
  description: string;
  projectId: string | null;
  goalId: string | null;
  allDay: boolean;
  // Tüm gün: "YYYY-MM-DD"; saatli: "YYYY-MM-DDTHH:mm" (İstanbul saati).
  start: string;
  end: string;
  location: string;
  onlineUrl: string;
  status: ActivityStatus;
  inviteeIds: string[];
}

interface ActivityDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  activity: CommitteeActivity | null;
  projects: CommitteeProject[];
  members: CommitteeMemberRow[];
  goals?: CommitteeGoal[];
  onSave: (input: ActivityInput, inviteeIds: string[]) => Promise<void>;
  onDelete?: () => Promise<void>;
}

function initialState(activity: CommitteeActivity | null, members: CommitteeMemberRow[]): FormState {
  if (!activity) {
    return {
      kind: "toplanti",
      title: "",
      description: "",
      projectId: null,
      goalId: null,
      allDay: false,
      start: "",
      end: "",
      location: "",
      onlineUrl: "",
      status: "planlandi",
      // Yeni toplantıda varsayılan: tüm komite davetli.
      inviteeIds: members.map((m) => m.user_id),
    };
  }
  const toField = (iso: string | null) =>
    !iso ? "" : activity.all_day ? istanbulDate(iso) : isoToIstanbulLocal(iso);
  return {
    kind: activity.kind,
    title: activity.title,
    description: activity.description ?? "",
    projectId: activity.project_id,
    goalId: activity.goal_id,
    allDay: activity.all_day,
    start: toField(activity.starts_at),
    end: toField(activity.ends_at),
    location: activity.location ?? "",
    onlineUrl: activity.online_url ?? "",
    status: activity.status,
    inviteeIds: [],
  };
}

const EMPTY_GOALS: CommitteeGoal[] = [];

export function ActivityDialog({
  open,
  onOpenChange,
  activity,
  projects,
  members,
  goals = EMPTY_GOALS,
  onSave,
  onDelete,
}: ActivityDialogProps) {
  const [form, setForm] = useState<FormState>(() => initialState(null, []));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setForm(initialState(activity, members));
  }, [open, activity, members]);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value }));

  const toggleAllDay = (allDay: boolean) =>
    setForm((f) => ({
      ...f,
      allDay,
      // Biçim değişince değer korunur: tarih kısmı alınır ya da saat eklenir.
      start: f.start ? (allDay ? f.start.slice(0, 10) : `${f.start.slice(0, 10)}T19:00`) : "",
      end: f.end ? (allDay ? f.end.slice(0, 10) : `${f.end.slice(0, 10)}T21:00`) : "",
    }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.title.trim().length < 2) return setError("Başlık en az 2 karakter olmalı.");
    if (!form.start) return setError("Başlangıç zamanı gerekli.");
    const toIso = (value: string) => (form.allDay ? istanbulDayStartIso(value) : istanbulLocalToIso(value));
    const startsAt = toIso(form.start);
    const endsAt = form.end ? toIso(form.end) : null;
    if (endsAt && new Date(endsAt) < new Date(startsAt)) return setError("Bitiş başlangıçtan önce olamaz.");
    const onlineUrl = form.onlineUrl.trim();
    if (onlineUrl && !/^https?:\/\//i.test(onlineUrl)) return setError("Çevrim içi bağlantı http:// veya https:// ile başlamalı.");

    setSaving(true);
    setError(null);
    try {
      await onSave(
        {
          kind: form.kind,
          title: form.title.trim(),
          description: form.description.trim() || null,
          projectId: form.projectId,
          goalId: form.goalId,
          allDay: form.allDay,
          startsAt,
          endsAt,
          location: form.location.trim() || null,
          onlineUrl: onlineUrl || null,
          status: form.status,
        },
        form.kind === "toplanti" ? form.inviteeIds : [],
      );
      onOpenChange(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!onDelete || !window.confirm("Faaliyet silinsin mi? Gündem, yoklama, tutanak ve kararlar da silinir.")) return;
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

  const isNewMeeting = !activity && form.kind === "toplanti";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{activity ? "Faaliyeti Düzenle" : "Yeni Faaliyet"}</DialogTitle>
          <DialogDescription>
            Saatler İstanbul saatine göredir. Toplantının zamanı, yeri veya durumu değişirse davetlilere bildirim gider.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="activity-kind">Tür</Label>
              <Select value={form.kind} onValueChange={(v) => set("kind", v as ActivityKind)}>
                <SelectTrigger id="activity-kind">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ACTIVITY_KINDS.map((k) => (
                    <SelectItem key={k} value={k}>
                      {ACTIVITY_KIND_LABELS[k]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="activity-project">Proje</Label>
              <Select value={form.projectId ?? NO_PROJECT} onValueChange={(v) => set("projectId", v === NO_PROJECT ? null : v)}>
                <SelectTrigger id="activity-project">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_PROJECT}>Projesiz</SelectItem>
                  {projects.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="activity-title">Başlık</Label>
            <Input id="activity-title" value={form.title} onChange={(e) => set("title", e.target.value)} maxLength={200} required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="activity-description">Açıklama</Label>
            <Textarea
              id="activity-description"
              value={form.description}
              onChange={(e) => set("description", e.target.value)}
              rows={3}
              maxLength={5000}
            />
          </div>

          <div className="flex items-center gap-2">
            <Switch id="activity-all-day" checked={form.allDay} onCheckedChange={toggleAllDay} />
            <Label htmlFor="activity-all-day">Tüm gün</Label>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="activity-start">Başlangıç</Label>
              <Input
                id="activity-start"
                type={form.allDay ? "date" : "datetime-local"}
                value={form.start}
                onChange={(e) => set("start", e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="activity-end">{form.allDay ? "Son gün (isteğe bağlı)" : "Bitiş (isteğe bağlı)"}</Label>
              <Input
                id="activity-end"
                type={form.allDay ? "date" : "datetime-local"}
                value={form.end}
                onChange={(e) => set("end", e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="activity-location">Yer</Label>
              <Input id="activity-location" value={form.location} onChange={(e) => set("location", e.target.value)} maxLength={300} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="activity-url">Çevrim içi bağlantı</Label>
              <Input
                id="activity-url"
                type="url"
                placeholder="https://"
                value={form.onlineUrl}
                onChange={(e) => set("onlineUrl", e.target.value)}
                maxLength={500}
              />
            </div>
          </div>

          {goals.length > 0 && (
            <div className="space-y-2">
              <Label htmlFor="activity-goal">Hedef</Label>
              <Select value={form.goalId ?? NO_GOAL} onValueChange={(v) => set("goalId", v === NO_GOAL ? null : v)}>
                <SelectTrigger id="activity-goal">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_GOAL}>Otomatik (türüne uyan hedefe sayılır)</SelectItem>
                  {goals.map((g) => (
                    <SelectItem key={g.id} value={g.id}>
                      {g.title} · {formatPeriodDate(g.year_starts_on)}–{formatPeriodDate(g.year_ends_on)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">Faaliyet "Gerçekleşti" olunca hedef ilerlemesine sayılır.</p>
            </div>
          )}

          {activity && (
            <div className="space-y-2">
              <Label htmlFor="activity-status">Durum</Label>
              <Select value={form.status} onValueChange={(v) => set("status", v as ActivityStatus)}>
                <SelectTrigger id="activity-status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ACTIVITY_STATUSES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {ACTIVITY_STATUS_LABELS[s]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {isNewMeeting && (
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Davetliler</legend>
              <p className="text-xs text-muted-foreground">Davet listesi ve yoklama sonradan toplantı sayfasından değiştirilebilir.</p>
              <div className="grid max-h-48 gap-2 overflow-y-auto rounded-md border p-3 sm:grid-cols-2">
                {members.map((m) => {
                  const id = `invitee-${m.user_id}`;
                  return (
                    <div key={m.user_id} className="flex items-center gap-2">
                      <Checkbox
                        id={id}
                        checked={form.inviteeIds.includes(m.user_id)}
                        onCheckedChange={(c) =>
                          set(
                            "inviteeIds",
                            c === true ? [...form.inviteeIds, m.user_id] : form.inviteeIds.filter((x) => x !== m.user_id),
                          )
                        }
                      />
                      <Label htmlFor={id} className="font-normal">
                        {m.member?.full_name ?? "İsimsiz üye"}
                      </Label>
                    </div>
                  );
                })}
              </div>
            </fieldset>
          )}

          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}

          <DialogFooter className="gap-2 sm:justify-between">
            {activity && onDelete ? (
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

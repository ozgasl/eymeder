import { useEffect, useMemo, useState } from "react";
import { DatePickerField } from "@/components/DatePickerField";
import Link from "next/link";
import { ArrowDown, ArrowUp, CheckCircle2, ListPlus, Loader2, Plus, Send, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { ATTENDANCE_LABELS, ATTENDANCE_VALUES, istanbulDate, type Attendance } from "@/lib/committees/calendar";
import { formatPeriodDate } from "@/lib/committees/format";
import type { CommitteeMemberRow } from "@/services/committeeService";
import { committeeMeetingService, type MeetingDetail } from "@/services/committeeMeetingService";

// Toplantı sayfasının bölümleri. Her bölüm başkan için düzenlenebilir, diğer
// görüntüleyenler için salt okunurdur. Kayıtlar API route'larından geçer.

interface SectionProps {
  meeting: MeetingDetail;
  canEdit: boolean;
  onSaved: () => Promise<void>;
}

const move = <T,>(list: T[], index: number, delta: number): T[] => {
  const next = [...list];
  const target = index + delta;
  if (target < 0 || target >= next.length) return list;
  [next[index], next[target]] = [next[target], next[index]];
  return next;
};

function useSaver(onSaved: () => Promise<void>) {
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);
  const run = async (action: () => Promise<unknown>, success: string) => {
    setSaving(true);
    try {
      await action();
      toast({ title: success });
      await onSaved();
      return true;
    } catch (e) {
      toast({ title: "Kaydedilemedi", description: (e as Error).message, variant: "destructive" });
      return false;
    } finally {
      setSaving(false);
    }
  };
  return { saving, run };
}

// ---------------------------------------------------------------------------
// Gündem
// ---------------------------------------------------------------------------

export function MeetingAgenda({ meeting, canEdit, onSaved }: SectionProps) {
  const [items, setItems] = useState(meeting.agenda.map((a) => ({ title: a.title, notes: a.notes ?? "" })));
  const { saving, run } = useSaver(onSaved);

  useEffect(() => {
    setItems(meeting.agenda.map((a) => ({ title: a.title, notes: a.notes ?? "" })));
  }, [meeting.agenda]);

  const update = (index: number, key: "title" | "notes", value: string) =>
    setItems((list) => list.map((item, i) => (i === index ? { ...item, [key]: value } : item)));

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Gündem</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {!canEdit &&
          (meeting.agenda.length === 0 ? (
            <p className="text-muted-foreground">Gündem henüz eklenmedi.</p>
          ) : (
            <ol className="list-decimal space-y-2 pl-5">
              {meeting.agenda.map((a) => (
                <li key={a.id}>
                  <p className="font-medium">{a.title}</p>
                  {a.notes && <p className="whitespace-pre-wrap text-sm text-muted-foreground">{a.notes}</p>}
                </li>
              ))}
            </ol>
          ))}

        {canEdit && (
          <>
            {items.map((item, index) => (
              <div key={index} className="space-y-2 rounded-md border p-3">
                <div className="flex items-center gap-2">
                  <span className="w-6 text-sm text-muted-foreground">{index + 1}.</span>
                  <Input
                    value={item.title}
                    onChange={(e) => update(index, "title", e.target.value)}
                    placeholder="Gündem maddesi"
                    aria-label={`${index + 1}. gündem maddesi`}
                    maxLength={300}
                  />
                  <Button type="button" variant="ghost" size="icon" onClick={() => setItems(move(items, index, -1))} aria-label="Yukarı taşı" disabled={index === 0}>
                    <ArrowUp className="h-4 w-4" />
                  </Button>
                  <Button type="button" variant="ghost" size="icon" onClick={() => setItems(move(items, index, 1))} aria-label="Aşağı taşı" disabled={index === items.length - 1}>
                    <ArrowDown className="h-4 w-4" />
                  </Button>
                  <Button type="button" variant="ghost" size="icon" onClick={() => setItems(items.filter((_, i) => i !== index))} aria-label="Maddeyi sil">
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
                <Textarea
                  value={item.notes}
                  onChange={(e) => update(index, "notes", e.target.value)}
                  placeholder="Not (isteğe bağlı)"
                  aria-label={`${index + 1}. madde notu`}
                  rows={2}
                />
              </div>
            ))}
            <div className="flex flex-wrap justify-between gap-2">
              <Button type="button" variant="outline" onClick={() => setItems([...items, { title: "", notes: "" }])}>
                <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
                Madde ekle
              </Button>
              <Button
                type="button"
                disabled={saving}
                onClick={() =>
                  run(
                    () =>
                      committeeMeetingService.saveAgenda(
                        meeting.id,
                        items.filter((i) => i.title.trim()).map((i) => ({ title: i.title.trim(), notes: i.notes.trim() || null })),
                      ),
                    "Gündem kaydedildi",
                  )
                }
              >
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
                Gündemi kaydet
              </Button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Davetliler ve yoklama
// ---------------------------------------------------------------------------

const NOT_INVITED = "__none__";

export function MeetingAttendance({
  meeting,
  canEdit,
  onSaved,
  members,
}: SectionProps & { members: CommitteeMemberRow[] }) {
  const names = useMemo(() => new Map(members.map((m) => [m.user_id, m.member?.full_name ?? "İsimsiz üye"])), [members]);
  const initial = useMemo(
    () => new Map<string, Attendance>(meeting.attendees.map((a) => [a.user_id, a.attendance])),
    [meeting.attendees],
  );
  const [state, setState] = useState(initial);
  const { saving, run } = useSaver(onSaved);
  useEffect(() => setState(initial), [initial]);

  // Komiteden ayrılmış eski davetliler de listede kalır.
  const rows = useMemo(() => {
    const ids = [...new Set([...members.map((m) => m.user_id), ...meeting.attendees.map((a) => a.user_id)])];
    return ids.map((id) => ({ id, name: names.get(id) ?? "Komiteden ayrılmış üye" }));
  }, [members, meeting.attendees, names]);

  const counts = ATTENDANCE_VALUES.map((v) => ({ v, n: meeting.attendees.filter((a) => a.attendance === v).length })).filter(
    (c) => c.n > 0,
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Katılım</CardTitle>
        {counts.length > 0 && (
          <CardDescription>{counts.map((c) => `${c.n} ${ATTENDANCE_LABELS[c.v].toLocaleLowerCase("tr")}`).join(" · ")}</CardDescription>
        )}
      </CardHeader>
      <CardContent className="space-y-3">
        {!canEdit &&
          (meeting.attendees.length === 0 ? (
            <p className="text-muted-foreground">Davetli eklenmedi.</p>
          ) : (
            <ul className="divide-y">
              {meeting.attendees.map((a) => (
                <li key={a.user_id} className="flex items-center justify-between py-2">
                  <span>{names.get(a.user_id) ?? "Komiteden ayrılmış üye"}</span>
                  <Badge variant={a.attendance === "katildi" ? "default" : "outline"}>{ATTENDANCE_LABELS[a.attendance]}</Badge>
                </li>
              ))}
            </ul>
          ))}

        {canEdit && (
          <>
            <ul className="divide-y">
              {rows.map((row) => (
                <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span>{row.name}</span>
                  <Select
                    value={state.get(row.id) ?? NOT_INVITED}
                    onValueChange={(v) =>
                      setState((prev) => {
                        const next = new Map(prev);
                        if (v === NOT_INVITED) next.delete(row.id);
                        else next.set(row.id, v as Attendance);
                        return next;
                      })
                    }
                  >
                    <SelectTrigger className="h-8 w-40" aria-label={`${row.name} katılım durumu`}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NOT_INVITED}>Davet edilmedi</SelectItem>
                      {ATTENDANCE_VALUES.map((v) => (
                        <SelectItem key={v} value={v}>
                          {ATTENDANCE_LABELS[v]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </li>
              ))}
            </ul>
            <div className="flex justify-end">
              <Button
                type="button"
                disabled={saving}
                onClick={() =>
                  run(
                    () =>
                      committeeMeetingService.saveAttendance(
                        meeting.id,
                        [...state.entries()].map(([userId, attendance]) => ({ userId, attendance })),
                      ),
                    "Katılım kaydedildi",
                  )
                }
              >
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
                Katılımı kaydet
              </Button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Tutanak
// ---------------------------------------------------------------------------

export function MeetingMinutesSection({ meeting, canEdit, onSaved }: SectionProps) {
  const [body, setBody] = useState(meeting.minutes?.body ?? "");
  const { saving, run } = useSaver(onSaved);
  useEffect(() => setBody(meeting.minutes?.body ?? ""), [meeting.minutes]);
  const publishedAt = meeting.minutes?.published_at ?? null;
  const published = !!publishedAt;

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-lg">Tutanak</CardTitle>
          {publishedAt ? (
            <Badge>Yayınlandı · {formatPeriodDate(istanbulDate(publishedAt))}</Badge>
          ) : (
            canEdit && meeting.minutes && <Badge variant="outline">Taslak — yalnızca siz görüyorsunuz</Badge>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {!canEdit &&
          (published ? (
            <p className="whitespace-pre-wrap">{meeting.minutes?.body}</p>
          ) : (
            <p className="text-muted-foreground">Tutanak henüz yayınlanmadı.</p>
          ))}
        {canEdit && (
          <>
            <Textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={10}
              maxLength={50000}
              aria-label="Tutanak metni"
              placeholder="Toplantıda konuşulanlar…"
            />
            <div className="flex flex-wrap justify-end gap-2">
              {!published && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={saving}
                  onClick={() => run(() => committeeMeetingService.saveMinutes(meeting.id, body, false), "Taslak kaydedildi")}
                >
                  Taslağı kaydet
                </Button>
              )}
              <Button
                type="button"
                disabled={saving || body.trim().length === 0}
                onClick={() => {
                  if (!published && !window.confirm("Tutanak yayınlansın mı? Davetlilere bildirim gider ve komiteyi gören herkes okuyabilir.")) return;
                  run(
                    () => committeeMeetingService.saveMinutes(meeting.id, body, true),
                    published ? "Tutanak güncellendi" : "Tutanak yayınlandı",
                  );
                }}
              >
                {saving ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Send className="mr-2 h-4 w-4" aria-hidden="true" />
                )}
                {published ? "Güncelle" : "Yayınla"}
              </Button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Kararlar (→ görev)
// ---------------------------------------------------------------------------

interface DecisionDraft {
  id?: string;
  text: string;
  task_id: string | null;
}

export function MeetingDecisions({
  meeting,
  canEdit,
  onSaved,
  members,
  committeeSlug,
}: SectionProps & { members: CommitteeMemberRow[]; committeeSlug: string }) {
  const toDrafts = (m: MeetingDetail): DecisionDraft[] => m.decisions.map((d) => ({ id: d.id, text: d.text, task_id: d.task_id }));
  const [drafts, setDrafts] = useState<DecisionDraft[]>(toDrafts(meeting));
  const [converting, setConverting] = useState<DecisionDraft | null>(null);
  const { saving, run } = useSaver(onSaved);
  useEffect(() => setDrafts(toDrafts(meeting)), [meeting]);

  const dirty =
    drafts.length !== meeting.decisions.length || drafts.some((d, i) => d.id !== meeting.decisions[i]?.id || d.text !== meeting.decisions[i]?.text);
  const tasksLink = `/komiteler/${encodeURIComponent(committeeSlug)}?sekme=gorevler`;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Kararlar</CardTitle>
        {canEdit && <CardDescription>Kaydedilen bir kararı tek tıkla komite görevine dönüştürebilirsiniz.</CardDescription>}
      </CardHeader>
      <CardContent className="space-y-3">
        {!canEdit &&
          (meeting.decisions.length === 0 ? (
            <p className="text-muted-foreground">Karar kaydedilmedi.</p>
          ) : (
            <ol className="list-decimal space-y-2 pl-5">
              {meeting.decisions.map((d) => (
                <li key={d.id}>
                  <p className="whitespace-pre-wrap">{d.text}</p>
                  {d.task_id && (
                    <Link href={tasksLink} className="text-sm text-primary hover:underline">
                      Göreve dönüştürüldü
                    </Link>
                  )}
                </li>
              ))}
            </ol>
          ))}

        {canEdit && (
          <>
            {drafts.map((d, index) => (
              <div key={d.id ?? `new-${index}`} className="space-y-2 rounded-md border p-3">
                <div className="flex items-start gap-2">
                  <span className="mt-2 w-6 text-sm text-muted-foreground">{index + 1}.</span>
                  <Textarea
                    value={d.text}
                    onChange={(e) => setDrafts(drafts.map((x, i) => (i === index ? { ...x, text: e.target.value } : x)))}
                    rows={2}
                    maxLength={2000}
                    aria-label={`${index + 1}. karar`}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => {
                      if (d.task_id && !window.confirm("Bu karardan oluşturulan görev silinmez, yalnızca bağlantı kalkar. Devam edilsin mi?")) return;
                      setDrafts(drafts.filter((_, i) => i !== index));
                    }}
                    aria-label="Kararı sil"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
                <div className="flex justify-end">
                  {d.task_id ? (
                    <Link href={tasksLink} className="flex items-center gap-1 text-sm text-primary hover:underline">
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      Göreve dönüştürüldü
                    </Link>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!d.id || dirty}
                      title={!d.id || dirty ? "Önce kararları kaydedin" : undefined}
                      onClick={() => setConverting(d)}
                    >
                      <ListPlus className="mr-1 h-4 w-4" aria-hidden="true" />
                      Göreve dönüştür
                    </Button>
                  )}
                </div>
              </div>
            ))}
            <div className="flex flex-wrap justify-between gap-2">
              <Button type="button" variant="outline" onClick={() => setDrafts([...drafts, { text: "", task_id: null }])}>
                <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
                Karar ekle
              </Button>
              <Button
                type="button"
                disabled={saving || !dirty}
                onClick={() =>
                  run(
                    () =>
                      committeeMeetingService.saveDecisions(
                        meeting.id,
                        drafts.filter((d) => d.text.trim()).map((d) => ({ id: d.id, text: d.text.trim() })),
                      ),
                    "Kararlar kaydedildi",
                  )
                }
              >
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
                Kararları kaydet
              </Button>
            </div>
          </>
        )}
      </CardContent>

      <DecisionToTaskDialog
        decision={converting}
        members={members}
        onOpenChange={(open) => !open && setConverting(null)}
        onConverted={onSaved}
      />
    </Card>
  );
}

function DecisionToTaskDialog({
  decision,
  members,
  onOpenChange,
  onConverted,
}: {
  decision: DecisionDraft | null;
  members: CommitteeMemberRow[];
  onOpenChange: (open: boolean) => void;
  onConverted: () => Promise<void>;
}) {
  const { toast } = useToast();
  const [title, setTitle] = useState("");
  const [dueOn, setDueOn] = useState("");
  const [assigneeIds, setAssigneeIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!decision) return;
    setTitle(decision.text.length > 200 ? `${decision.text.slice(0, 197)}…` : decision.text);
    setDueOn("");
    setAssigneeIds([]);
  }, [decision]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!decision?.id) return;
    setSaving(true);
    try {
      await committeeMeetingService.decisionToTask(decision.id, {
        title: title.trim().length >= 2 ? title.trim() : undefined,
        dueOn: dueOn || null,
        assigneeIds,
      });
      toast({ title: "Görev oluşturuldu", description: assigneeIds.length > 0 ? "Sorumlulara bildirim gönderildi." : undefined });
      onOpenChange(false);
      await onConverted();
    } catch (err) {
      toast({ title: "Görev oluşturulamadı", description: (err as Error).message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={!!decision} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Kararı göreve dönüştür</DialogTitle>
          <DialogDescription>Görev komitenin Görevler panosuna "Yapılacak" olarak eklenir.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="decision-task-title">Görev</Label>
            <Input id="decision-task-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="decision-task-due">Son tarih</Label>
            <DatePickerField id="decision-task-due" clearable value={dueOn} onChange={setDueOn} />
          </div>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Sorumlular</legend>
            <div className="grid max-h-48 gap-2 overflow-y-auto rounded-md border p-3 sm:grid-cols-2">
              {members.map((m) => {
                const id = `decision-assignee-${m.user_id}`;
                return (
                  <div key={m.user_id} className="flex items-center gap-2">
                    <Checkbox
                      id={id}
                      checked={assigneeIds.includes(m.user_id)}
                      onCheckedChange={(c) =>
                        setAssigneeIds(c === true ? [...assigneeIds, m.user_id] : assigneeIds.filter((x) => x !== m.user_id))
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
          <DialogFooter>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
              Görevi oluştur
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

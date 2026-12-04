import { useEffect, useMemo, useState } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ACTIVITY_KINDS, ACTIVITY_KIND_LABELS, type ActivityKind } from "@/lib/committees/calendar";
import { formatPeriodDate } from "@/lib/committees/format";
import { periodGoalYears } from "@/lib/committees/goals";
import type { CommitteeGoal, GoalInput } from "@/services/committeeReportService";

const LINKED_ONLY = "__linked__";

interface GoalDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  goal: CommitteeGoal | null;
  period: { starts_on: string; ends_on: string };
  /** Yeni hedefte varsayılan yıl (bugünün yılı). */
  defaultYearStart?: string;
  onSave: (input: GoalInput) => Promise<void>;
  onDelete?: () => Promise<void>;
}

export function GoalDialog({ open, onOpenChange, goal, period, defaultYearStart, onSave, onDelete }: GoalDialogProps) {
  const years = useMemo(() => periodGoalYears(period), [period]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [target, setTarget] = useState("1");
  const [kind, setKind] = useState<string>(LINKED_ONLY);
  const [yearStart, setYearStart] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setTitle(goal?.title ?? "");
    setDescription(goal?.description ?? "");
    setTarget(String(goal?.target_count ?? 1));
    setKind(goal?.activity_kind ?? LINKED_ONLY);
    setYearStart(goal?.year_starts_on ?? defaultYearStart ?? years[0]?.starts_on ?? "");
  }, [open, goal, defaultYearStart, years]);

  // Düzenlenen hedefin yılı standart yıllardan biri değilse de seçilebilsin.
  const yearOptions = useMemo(() => {
    if (goal && !years.some((y) => y.starts_on === goal.year_starts_on)) {
      return [...years, { starts_on: goal.year_starts_on, ends_on: goal.year_ends_on }];
    }
    return years;
  }, [goal, years]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const count = Number(target);
    if (title.trim().length < 2) return setError("Başlık en az 2 karakter olmalı.");
    if (!Number.isInteger(count) || count < 1 || count > 1000) return setError("Hedef sayısı 1 ile 1000 arasında olmalı.");
    const year = yearOptions.find((y) => y.starts_on === yearStart);
    if (!year) return setError("Hedef yılını seçin.");
    setSaving(true);
    setError(null);
    try {
      await onSave({
        title: title.trim(),
        description: description.trim() || null,
        targetCount: count,
        activityKind: kind === LINKED_ONLY ? null : (kind as ActivityKind),
        yearStartsOn: year.starts_on,
        yearEndsOn: year.ends_on,
      });
      onOpenChange(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!onDelete || !window.confirm("Hedef silinsin mi? Bağlı faaliyetler silinmez.")) return;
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
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{goal ? "Hedefi Düzenle" : "Yeni Hedef"}</DialogTitle>
          <DialogDescription>
            İlerleme, "Gerçekleşti" olarak işaretlenen faaliyetlerden kendiliğinden hesaplanır.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="goal-title">Hedef</Label>
            <Input
              id="goal-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="ör. Büyük sosyal organizasyon"
              maxLength={200}
              required
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="goal-target">Hedef sayısı</Label>
              <Input
                id="goal-target"
                type="number"
                inputMode="numeric"
                min={1}
                max={1000}
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="goal-year">Hedef yılı</Label>
              <Select value={yearStart} onValueChange={setYearStart}>
                <SelectTrigger id="goal-year">
                  <SelectValue placeholder="Yıl seçin" />
                </SelectTrigger>
                <SelectContent>
                  {yearOptions.map((y, i) => (
                    <SelectItem key={y.starts_on} value={y.starts_on}>
                      {i + 1}. yıl ({formatPeriodDate(y.starts_on)} – {formatPeriodDate(y.ends_on)})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="goal-kind">Neler sayılır?</Label>
            <Select value={kind} onValueChange={setKind}>
              <SelectTrigger id="goal-kind">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={LINKED_ONLY}>Yalnızca bu hedefe bağlanan faaliyetler</SelectItem>
                {ACTIVITY_KINDS.map((k) => (
                  <SelectItem key={k} value={k}>
                    Her "{ACTIVITY_KIND_LABELS[k]}" faaliyeti
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              Faaliyet formundaki "Hedef" alanından bir faaliyeti doğrudan bu hedefe bağlayabilirsiniz.
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="goal-description">Açıklama</Label>
            <Textarea
              id="goal-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              maxLength={2000}
            />
          </div>

          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}

          <DialogFooter className="gap-2 sm:justify-between">
            {goal && onDelete ? (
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

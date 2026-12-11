import { useCallback, useEffect, useMemo, useState } from "react";
import { DatePickerField } from "@/components/DatePickerField";
import Link from "next/link";
import { Crown, ExternalLink, Loader2, Pencil, Trash2, UserMinus } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { MemberPicker } from "@/components/committees/MemberPicker";
import { useToast } from "@/hooks/use-toast";
import {
  BOARD_ORGAN_LABELS,
  BOARD_TITLE_LABELS,
  compareBoardPositions,
  type BoardOrgan,
  type BoardTitle,
  type CommitteeAccess,
} from "@/lib/committees/permissions";
import { formatPeriodRange } from "@/lib/committees/format";
import {
  committeeService,
  type BoardPositionRow,
  type CommitteePerson,
  type CommitteeWithMembers,
} from "@/services/committeeService";

// Komite modülünün yapı yönetimi (yalnızca admin): faaliyet dönemi, kurul
// kadrosu, komite tanımları ve başkan atama. Komite ÜYELERİNİ burada eklemek
// yok — kullanıcı kararı: üyeleri yalnızca komite başkanı ekler.

interface EditForm {
  name: string;
  purpose: string;
  duties: string;
  annual_goal: string;
  special_project: string;
  color: string;
  whatsapp_link: string;
  sort_order: string;
  is_active: boolean;
}

const toForm = (c: CommitteeWithMembers): EditForm => ({
  name: c.name,
  purpose: c.purpose ?? "",
  duties: c.duties.join("\n"),
  annual_goal: c.annual_goal ?? "",
  special_project: c.special_project ?? "",
  color: c.color,
  whatsapp_link: c.whatsapp_link ?? "",
  sort_order: String(c.sort_order),
  is_active: c.is_active,
});

export function CommitteesAdminTab() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [access, setAccess] = useState<CommitteeAccess | null>(null);
  const [committees, setCommittees] = useState<CommitteeWithMembers[]>([]);
  const [board, setBoard] = useState<BoardPositionRow[]>([]);
  const [people, setPeople] = useState<CommitteePerson[]>([]);
  const [busy, setBusy] = useState(false);

  const [periodForm, setPeriodForm] = useState({ name: "", starts_on: "", ends_on: "" });
  const [newBoard, setNewBoard] = useState<{ person: CommitteePerson | null; organ: BoardOrgan; title: BoardTitle }>({
    person: null,
    organ: "yonetim",
    title: "asil_uye",
  });
  const [editing, setEditing] = useState<CommitteeWithMembers | null>(null);
  const [editForm, setEditForm] = useState<EditForm | null>(null);

  const load = useCallback(async () => {
    const nextAccess = await committeeService.getMyAccess();
    setAccess(nextAccess);
    if (!nextAccess.isAdmin || !nextAccess.period) {
      setLoading(false);
      return;
    }
    const period = nextAccess.period;
    setPeriodForm({ name: period.name, starts_on: period.starts_on, ends_on: period.ends_on });
    const [{ data, error }, boardRows, platformPeople] = await Promise.all([
      committeeService.listCommittees(period.id),
      committeeService.listBoardPositions(period.id),
      committeeService.listPlatformMembers(),
    ]);
    if (error) toast({ title: "Komiteler yüklenemedi", description: error.message, variant: "destructive" });
    setCommittees(data);
    setBoard(boardRows);
    setPeople(platformPeople);
    setLoading(false);
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  const sortedBoard = useMemo(
    () =>
      [...board].sort(
        (a, b) =>
          compareBoardPositions(a, b) ||
          (a.member?.full_name ?? "").localeCompare(b.member?.full_name ?? "", "tr"),
      ),
    [board],
  );

  const run = async (action: () => Promise<unknown>, success: string) => {
    setBusy(true);
    try {
      await action();
      toast({ title: success });
      await load();
      return true;
    } catch (e) {
      toast({ title: "İşlem başarısız", description: (e as Error).message, variant: "destructive" });
      return false;
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  if (!access?.isAdmin) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Komiteler</CardTitle>
          <CardDescription>Komite yapısını yalnızca adminler yönetebilir.</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (!access.period) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Komiteler</CardTitle>
          <CardDescription>
            Aktif bir faaliyet dönemi tanımlı değil. Komite modülünün veritabanı migration'ı
            (20261204100000_committees_core.sql) uygulanmış mı kontrol edin.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const saveEdit = async () => {
    if (!editing || !editForm) return;
    const ok = await run(
      () =>
        committeeService.updateCommittee(editing.id, {
          name: editForm.name,
          purpose: editForm.purpose,
          duties: editForm.duties.split("\n").map((d) => d.trim()).filter(Boolean),
          annual_goal: editForm.annual_goal,
          special_project: editForm.special_project,
          color: editForm.color,
          whatsapp_link: editForm.whatsapp_link,
          sort_order: Number.parseInt(editForm.sort_order, 10) || 0,
          is_active: editForm.is_active,
        }),
      "Komite güncellendi",
    );
    if (ok) setEditing(null);
  };

  return (
    <div className="space-y-6">
      {/* DÖNEM */}
      <Card>
        <CardHeader>
          <CardTitle>Faaliyet Dönemi</CardTitle>
          <CardDescription>
            YK dönemine bağlı aktif dönem: {formatPeriodRange(access.period)}. Kurul kadrosu ve komite üyelikleri bu
            döneme aittir.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-[2fr_1fr_1fr_auto] sm:items-end">
          <div className="space-y-2">
            <Label htmlFor="period-name">Dönem adı</Label>
            <Input id="period-name" value={periodForm.name} onChange={(e) => setPeriodForm({ ...periodForm, name: e.target.value })} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="period-start">Başlangıç</Label>
            <DatePickerField id="period-start" value={periodForm.starts_on} onChange={(v) => setPeriodForm({ ...periodForm, starts_on: v })} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="period-end">Bitiş</Label>
            <DatePickerField id="period-end" value={periodForm.ends_on} onChange={(v) => setPeriodForm({ ...periodForm, ends_on: v })} />
          </div>
          <Button disabled={busy} onClick={() => run(() => committeeService.updatePeriod(periodForm), "Dönem güncellendi")}>
            Kaydet
          </Button>
        </CardContent>
      </Card>

      {/* KURUL KADROSU */}
      <Card>
        <CardHeader>
          <CardTitle>Kurul Kadrosu</CardTitle>
          <CardDescription>
            Yönetim ve Denetim Kurulu'nda (asıl ve yedek) yer alan herkes tüm komiteleri salt okunur görür.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-2">
              <Label>Kişi</Label>
              <MemberPicker
                people={people}
                onPick={(person) => setNewBoard({ ...newBoard, person })}
                label={newBoard.person?.full_name ?? "Kişi seç"}
                disabled={busy}
              />
            </div>
            <div className="space-y-2">
              <Label>Kurul</Label>
              <Select value={newBoard.organ} onValueChange={(v) => setNewBoard({ ...newBoard, organ: v as BoardOrgan })}>
                <SelectTrigger className="w-[180px]"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(Object.keys(BOARD_ORGAN_LABELS) as BoardOrgan[]).map((o) => (
                    <SelectItem key={o} value={o}>{BOARD_ORGAN_LABELS[o]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Unvan</Label>
              <Select value={newBoard.title} onValueChange={(v) => setNewBoard({ ...newBoard, title: v as BoardTitle })}>
                <SelectTrigger className="w-[180px]"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(Object.keys(BOARD_TITLE_LABELS) as BoardTitle[]).map((t) => (
                    <SelectItem key={t} value={t}>{BOARD_TITLE_LABELS[t]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button
              disabled={busy || !newBoard.person}
              onClick={async () => {
                const person = newBoard.person;
                if (!person) return;
                const ok = await run(
                  () => committeeService.addBoardPosition(person.id, newBoard.organ, newBoard.title),
                  "Kurul görevi eklendi",
                );
                if (ok) setNewBoard({ ...newBoard, person: null });
              }}
            >
              Ekle
            </Button>
          </div>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Kişi</TableHead>
                <TableHead>Kurul</TableHead>
                <TableHead>Unvan</TableHead>
                <TableHead className="w-12" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {sortedBoard.length === 0 && (
                <TableRow>
                  <TableCell colSpan={4} className="text-muted-foreground">Kurul kadrosu henüz girilmedi.</TableCell>
                </TableRow>
              )}
              {sortedBoard.map((b) => (
                <TableRow key={b.id}>
                  <TableCell className="font-medium">{b.member?.full_name}</TableCell>
                  <TableCell>{BOARD_ORGAN_LABELS[b.organ]}</TableCell>
                  <TableCell>{BOARD_TITLE_LABELS[b.title]}</TableCell>
                  <TableCell>
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={busy}
                      aria-label={`${b.member?.full_name ?? "Kişiyi"} kurul kadrosundan çıkar`}
                      onClick={() => {
                        if (window.confirm(`${b.member?.full_name} kurul kadrosundan çıkarılsın mı?`)) {
                          run(() => committeeService.removeBoardPosition(b.id), "Kurul görevi kaldırıldı");
                        }
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* KOMİTELER */}
      <Card>
        <CardHeader>
          <CardTitle>Komiteler</CardTitle>
          <CardDescription>
            Başkanı buradan atayın; üyeleri komite başkanı kendi komite sayfasından ekler. Başkan değişince eski
            başkan komitede üye olarak kalır.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Komite</TableHead>
                <TableHead>Başkan</TableHead>
                <TableHead>Üye</TableHead>
                <TableHead className="text-right">İşlemler</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {committees.map((c) => {
                const chair = c.members.find((m) => m.role === "baskan");
                return (
                  <TableRow key={c.id}>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: c.color }} aria-hidden="true" />
                        <span className="font-medium">{c.name}</span>
                        {!c.is_active && <Badge variant="outline">Pasif</Badge>}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-2">
                        <MemberPicker
                          people={people}
                          onPick={(person) => run(() => committeeService.setChair(c.id, person.id), `${person.full_name} başkan atandı`)}
                          label={chair?.member?.full_name ?? "Başkan ata"}
                          disabled={busy}
                        />
                        {chair && (
                          <Button
                            variant="ghost"
                            size="icon"
                            disabled={busy}
                            aria-label="Başkanlığı kaldır"
                            onClick={() => {
                              if (window.confirm(`${chair.member?.full_name} başkanlıktan alınsın mı? Komitede üye olarak kalır.`)) {
                                run(() => committeeService.setChair(c.id, null), "Başkanlık kaldırıldı");
                              }
                            }}
                          >
                            <UserMinus className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>{c.members.length}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon" asChild aria-label={`${c.name} sayfasını aç`}>
                          <Link href={`/komiteler/${c.slug}`}><ExternalLink className="h-4 w-4" /></Link>
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`${c.name} komitesini düzenle`}
                          onClick={() => {
                            setEditing(c);
                            setEditForm(toForm(c));
                          }}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={!!editing} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Crown className="h-5 w-5" aria-hidden="true" />
              {editing?.name}
            </DialogTitle>
            <DialogDescription>Komitenin tanım bilgileri. Komite sayfasının "Genel" sekmesinde görünür.</DialogDescription>
          </DialogHeader>
          {editForm && (
            <div className="grid gap-4">
              <div className="space-y-2">
                <Label htmlFor="c-name">Ad</Label>
                <Input id="c-name" value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="c-purpose">Amaç</Label>
                <Textarea id="c-purpose" rows={2} value={editForm.purpose} onChange={(e) => setEditForm({ ...editForm, purpose: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="c-duties">Görevler (her satıra bir görev)</Label>
                <Textarea id="c-duties" rows={6} value={editForm.duties} onChange={(e) => setEditForm({ ...editForm, duties: e.target.value })} />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="c-goal">Yıllık hedef</Label>
                  <Textarea id="c-goal" rows={2} value={editForm.annual_goal} onChange={(e) => setEditForm({ ...editForm, annual_goal: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="c-project">Özel proje</Label>
                  <Textarea id="c-project" rows={2} value={editForm.special_project} onChange={(e) => setEditForm({ ...editForm, special_project: e.target.value })} />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="c-wa">WhatsApp grup linki</Label>
                <Input id="c-wa" placeholder="https://chat.whatsapp.com/…" value={editForm.whatsapp_link} onChange={(e) => setEditForm({ ...editForm, whatsapp_link: e.target.value })} />
              </div>
              <div className="flex flex-wrap items-end gap-6">
                <div className="space-y-2">
                  <Label htmlFor="c-color">Takvim rengi</Label>
                  <Input id="c-color" type="color" className="h-10 w-20 p-1" value={editForm.color} onChange={(e) => setEditForm({ ...editForm, color: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="c-order">Sıra</Label>
                  <Input id="c-order" type="number" min={0} className="w-24" value={editForm.sort_order} onChange={(e) => setEditForm({ ...editForm, sort_order: e.target.value })} />
                </div>
                <div className="flex items-center gap-2 pb-2">
                  <Switch id="c-active" checked={editForm.is_active} onCheckedChange={(v) => setEditForm({ ...editForm, is_active: v })} />
                  <Label htmlFor="c-active">Aktif</Label>
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>Vazgeç</Button>
            <Button disabled={busy} onClick={saveEdit}>Kaydet</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

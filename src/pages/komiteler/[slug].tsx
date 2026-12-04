import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { ArrowLeft, Crown, Eye, Flag, Loader2, MessageCircle, Sparkles, Trash2 } from "lucide-react";
import { SEO } from "@/components/SEO";
import { Navigation } from "@/components/Navigation";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { CommitteeAccessDenied } from "@/components/committees/CommitteeAccessDenied";
import { CommitteeActivities } from "@/components/committees/CommitteeActivities";
import { CommitteeGoals } from "@/components/committees/CommitteeGoals";
import { CommitteeHistory } from "@/components/committees/CommitteeHistory";
import { CommitteeWork } from "@/components/committees/CommitteeWork";
import { MemberPicker, initials } from "@/components/committees/MemberPicker";
import { useCommitteeAccess } from "@/hooks/useCommitteeAccess";
import { useToast } from "@/hooks/use-toast";
import { COMMITTEE_ROLE_LABELS, resolveCommitteePermissions } from "@/lib/committees/permissions";
import {
  committeeService,
  type CommitteeMemberRow,
  type CommitteePerson,
  type CommitteeWithMembers,
} from "@/services/committeeService";

const TABS = ["genel", "projeler", "gorevler", "faaliyetler", "hedefler", "uyeler"];

export default function CommitteeDetailPage() {
  const router = useRouter();
  const slug = typeof router.query.slug === "string" ? router.query.slug : null;
  const { toast } = useToast();
  const { loading: accessLoading, user, access } = useCommitteeAccess();

  const [committee, setCommittee] = useState<CommitteeWithMembers | null>(null);
  const [loading, setLoading] = useState(true);
  const [people, setPeople] = useState<CommitteePerson[]>([]);
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<CommitteeMemberRow | null>(null);
  // ?sekme=gorevler: bildirim bağlantıları doğrudan ilgili sekmeyi açar.
  const [tab, setTab] = useState("genel");
  const requestedTab = typeof router.query.sekme === "string" ? router.query.sekme : null;
  useEffect(() => {
    if (requestedTab && TABS.includes(requestedTab)) setTab(requestedTab);
  }, [requestedTab]);

  const permissions = useMemo(
    () => (committee ? resolveCommitteePermissions(access, committee.id) : null),
    [access, committee],
  );

  const loadCommittee = useCallback(async () => {
    if (!slug || !access.period) return;
    const { data, error } = await committeeService.getCommitteeBySlug(slug, access.period.id);
    if (error) toast({ title: "Komite yüklenemedi", description: error.message, variant: "destructive" });
    setCommittee(data);
  }, [slug, access.period, toast]);

  useEffect(() => {
    if (accessLoading || !slug) return;
    if (!access.period) {
      setLoading(false);
      return;
    }
    loadCommittee().finally(() => setLoading(false));
  }, [accessLoading, slug, access.period, loadCommittee]);

  // Kişi listesi yalnızca başkan için (üye ekleme seçicisi).
  useEffect(() => {
    if (permissions?.canManageMembers && people.length === 0) {
      committeeService.listPlatformMembers().then(setPeople);
    }
  }, [permissions?.canManageMembers, people.length]);

  const memberIds = useMemo(() => new Set(committee?.members.map((m) => m.user_id) ?? []), [committee]);

  const handleAdd = async (person: CommitteePerson) => {
    if (!committee) return;
    setBusy(true);
    try {
      await committeeService.addMember(committee.id, person.id);
      toast({ title: "Üye eklendi", description: `${person.full_name} komiteye eklendi ve bilgilendirildi.` });
      await loadCommittee();
    } catch (e) {
      toast({ title: "Üye eklenemedi", description: (e as Error).message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async () => {
    if (!committee || !removing) return;
    setBusy(true);
    try {
      await committeeService.removeMember(committee.id, removing.user_id);
      toast({ title: "Üye çıkarıldı" });
      await loadCommittee();
    } catch (e) {
      toast({ title: "Üye çıkarılamadı", description: (e as Error).message, variant: "destructive" });
    } finally {
      setBusy(false);
      setRemoving(null);
    }
  };

  if (accessLoading || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <>
      <SEO title={`${committee?.name ?? "Komite"} - Mezunlar Derneği`} description="Komite çalışmaları" />
      <div className="min-h-screen bg-background">
        <Navigation />
        {!committee || !permissions?.canView ? (
          <CommitteeAccessDenied notFound />
        ) : (
          <main className="container py-8">
            <div className="max-w-5xl mx-auto space-y-6">
              <Button asChild variant="ghost" size="sm" className="-ml-2">
                <Link href="/komiteler">
                  <ArrowLeft className="mr-1 h-4 w-4" aria-hidden="true" />
                  Komiteler
                </Link>
              </Button>

              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <span className="mt-2 h-4 w-4 shrink-0 rounded-full" style={{ backgroundColor: committee.color }} aria-hidden="true" />
                  <div>
                    <h1 className="text-3xl font-heading font-bold">{committee.name}</h1>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {permissions.isChair && <Badge>{COMMITTEE_ROLE_LABELS.baskan}</Badge>}
                      {permissions.isMember && !permissions.isChair && <Badge variant="secondary">{COMMITTEE_ROLE_LABELS.uye}</Badge>}
                      {!permissions.isMember && (
                        <Badge variant="outline" className="gap-1">
                          <Eye className="h-3 w-3" aria-hidden="true" />
                          Salt okunur
                        </Badge>
                      )}
                      {!committee.is_active && <Badge variant="outline">Pasif</Badge>}
                    </div>
                  </div>
                </div>
                {committee.whatsapp_link && (
                  <Button asChild variant="outline">
                    <a href={committee.whatsapp_link} target="_blank" rel="noopener noreferrer">
                      <MessageCircle className="mr-2 h-4 w-4" aria-hidden="true" />
                      Komite WhatsApp Grubu
                    </a>
                  </Button>
                )}
              </div>

              <Tabs value={tab} onValueChange={setTab}>
                <TabsList className="flex h-auto w-full flex-wrap justify-start sm:w-auto">
                  <TabsTrigger value="genel">Genel</TabsTrigger>
                  <TabsTrigger value="projeler">Projeler</TabsTrigger>
                  <TabsTrigger value="gorevler">Görevler</TabsTrigger>
                  <TabsTrigger value="faaliyetler">Faaliyetler</TabsTrigger>
                  <TabsTrigger value="hedefler">Hedefler</TabsTrigger>
                  <TabsTrigger value="uyeler">Üyeler ({committee.members.length})</TabsTrigger>
                </TabsList>

                {access.period && user && (
                  <CommitteeWork
                    committee={committee}
                    periodId={access.period.id}
                    userId={user.id}
                    permissions={permissions}
                    onOpenTasks={() => setTab("gorevler")}
                  />
                )}
                {access.period && (
                  <CommitteeActivities committee={committee} periodId={access.period.id} permissions={permissions} />
                )}
                {access.period && (
                  <CommitteeGoals committeeId={committee.id} period={access.period} permissions={permissions} />
                )}

                <TabsContent value="genel" className="mt-6 space-y-4">
                  {committee.purpose && (
                    <Card>
                      <CardHeader>
                        <CardTitle className="text-lg">Amaç</CardTitle>
                        <CardDescription className="text-base text-foreground">{committee.purpose}</CardDescription>
                      </CardHeader>
                    </Card>
                  )}
                  <div className="grid gap-4 md:grid-cols-2">
                    {committee.duties.length > 0 && (
                      <Card className="md:row-span-2">
                        <CardHeader>
                          <CardTitle className="text-lg">Görevler</CardTitle>
                        </CardHeader>
                        <CardContent>
                          <ul className="list-disc space-y-1 pl-5">
                            {committee.duties.map((duty) => (
                              <li key={duty}>{duty}</li>
                            ))}
                          </ul>
                        </CardContent>
                      </Card>
                    )}
                    {committee.annual_goal && (
                      <Card>
                        <CardHeader>
                          <CardTitle className="flex items-center gap-2 text-lg">
                            <Flag className="h-5 w-5 text-primary" aria-hidden="true" />
                            Yıllık Hedef
                          </CardTitle>
                          <CardDescription className="text-base text-foreground">{committee.annual_goal}</CardDescription>
                        </CardHeader>
                      </Card>
                    )}
                    {committee.special_project && (
                      <Card>
                        <CardHeader>
                          <CardTitle className="flex items-center gap-2 text-lg">
                            <Sparkles className="h-5 w-5 text-primary" aria-hidden="true" />
                            Özel Proje
                          </CardTitle>
                          <CardDescription className="text-base text-foreground">{committee.special_project}</CardDescription>
                        </CardHeader>
                      </Card>
                    )}
                  </div>
                  <CommitteeHistory committeeId={committee.id} />
                </TabsContent>

                <TabsContent value="uyeler" className="mt-6 space-y-4">
                  {permissions.canManageMembers && (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <p className="text-sm text-muted-foreground">
                        Eklediğiniz kişi komitenin tüm çalışmalarını görür ve bildirim alır.
                      </p>
                      <MemberPicker
                        people={people}
                        excludeIds={memberIds}
                        onPick={handleAdd}
                        label="Üye Ekle"
                        disabled={busy}
                      />
                    </div>
                  )}
                  <Card>
                    <CardContent className="divide-y p-0">
                      {committee.members.length === 0 && (
                        <p className="p-6 text-muted-foreground">Bu dönem için henüz üye eklenmedi.</p>
                      )}
                      {committee.members.map((m) => (
                        <div key={m.id} className="flex items-center justify-between gap-3 p-4">
                          <div className="flex items-center gap-3">
                            <Avatar className="h-10 w-10">
                              <AvatarImage src={m.member?.avatar_url ?? undefined} alt="" />
                              <AvatarFallback>{initials(m.member?.full_name)}</AvatarFallback>
                            </Avatar>
                            <div>
                              <p className="font-medium">{m.member?.full_name ?? "İsimsiz üye"}</p>
                              {m.role === "baskan" && (
                                <p className="flex items-center gap-1 text-sm text-muted-foreground">
                                  <Crown className="h-3.5 w-3.5" aria-hidden="true" />
                                  {COMMITTEE_ROLE_LABELS.baskan}
                                </p>
                              )}
                            </div>
                          </div>
                          {permissions.canManageMembers && m.role !== "baskan" && (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => setRemoving(m)}
                              disabled={busy}
                              aria-label={`${m.member?.full_name ?? "Üyeyi"} komiteden çıkar`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                </TabsContent>
              </Tabs>
            </div>
          </main>
        )}
      </div>

      <AlertDialog open={!!removing} onOpenChange={(open) => !open && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Üye komiteden çıkarılsın mı?</AlertDialogTitle>
            <AlertDialogDescription>
              {removing?.member?.full_name} bu komitenin çalışmalarını artık göremeyecek; bu komitedeki görev sorumlulukları da kaldırılır.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Vazgeç</AlertDialogCancel>
            <AlertDialogAction onClick={handleRemove}>Çıkar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

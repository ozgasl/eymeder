import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import { SEO } from "@/components/SEO";
import { Navigation } from "@/components/Navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { jobService } from "@/services/jobService";
import { useAccessControl } from "@/hooks/useAccessControl";
import { safeHttpUrl } from "@/lib/safeUrl";
import { useToast } from "@/hooks/use-toast";
import {
  Loader2,
  Briefcase,
  MapPin,
  Clock,
  Building,
  Send,
  Users,
  ExternalLink,
  MessageSquare,
  GraduationCap,
} from "lucide-react";

const APPLICATION_STATUS_META: Record<
  string,
  { label: string; variant: "default" | "secondary" | "destructive" | "outline" }
> = {
  pending: { label: "Beklemede", variant: "secondary" },
  reviewed: { label: "İncelendi", variant: "outline" },
  shortlisted: { label: "Ön Seçimde", variant: "default" },
  accepted: { label: "Olumlu", variant: "default" },
  rejected: { label: "Olumsuz", variant: "destructive" },
};

export default function JobDetailPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { id } = router.query;
  const { loading: accessLoading, user, isDernekUyesi, isStaff } = useAccessControl();

  const [jobLoading, setJobLoading] = useState(true);
  const [job, setJob] = useState<any>(null);
  const [myApplication, setMyApplication] = useState<any>(null);
  const [applicants, setApplicants] = useState<any[]>([]);
  const [applicantsLoading, setApplicantsLoading] = useState(false);
  const [updatingAppId, setUpdatingAppId] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);
  const [coverLetter, setCoverLetter] = useState("");
  const [resumeUrl, setResumeUrl] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);

  useEffect(() => {
    if (!accessLoading && user && id && typeof id === "string") {
      loadJob(id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessLoading, user?.id, id]);

  const loadJob = async (jobId: string) => {
    setJobLoading(true);
    const [{ data, error }, { data: myApps }] = await Promise.all([
      jobService.getJobById(jobId),
      jobService.getMyApplications(),
    ]);

    if (!error && data) {
      setJob(data);
      const mine = (myApps || []).find((a: any) => a.job_id === jobId) || null;
      setMyApplication(mine);

      if (user && (data.posted_by === user.id || isStaff)) {
        loadApplicants(jobId);
      }
    }
    setJobLoading(false);
  };

  const loadApplicants = async (jobId: string) => {
    setApplicantsLoading(true);
    const { data, error } = await jobService.getJobApplications(jobId);
    if (!error && data) {
      setApplicants(data);
    }
    setApplicantsLoading(false);
  };

  const handleApply = async () => {
    if (!id || typeof id !== "string") return;

    const trimmedResume = resumeUrl.trim();
    if (trimmedResume && !safeHttpUrl(trimmedResume)) {
      toast({
        title: "Geçersiz bağlantı",
        description: "CV / LinkedIn bağlantısı https:// veya http:// ile başlamalıdır.",
        variant: "destructive",
      });
      return;
    }

    setApplying(true);

    const { data, error } = await jobService.applyToJob(id, {
      cover_letter: coverLetter.trim() || null,
      resume_url: trimmedResume ? safeHttpUrl(trimmedResume) : null,
    });

    if (error) {
      toast({
        title: "Hata",
        description: error.message?.includes("duplicate") ? "Zaten başvurdunuz" : "Başvuru gönderilemedi",
        variant: "destructive",
      });
    } else {
      toast({
        title: "Başarılı",
        description: "Başvurunuz gönderildi",
      });
      setMyApplication(data);
      setDialogOpen(false);
      setCoverLetter("");
      setResumeUrl("");
    }

    setApplying(false);
  };

  const handleStatusChange = async (applicationId: string, nextStatus: string) => {
    setUpdatingAppId(applicationId);
    const { error } = await jobService.updateApplicationStatus(applicationId, nextStatus);
    setUpdatingAppId(null);

    if (error) {
      toast({
        title: "Güncellenemedi",
        description: error.message || "Başvuru durumu güncellenemedi.",
        variant: "destructive",
      });
      return;
    }

    setApplicants((prev) =>
      prev.map((a) => (a.id === applicationId ? { ...a, status: nextStatus } : a))
    );
    const label = APPLICATION_STATUS_META[nextStatus]?.label ?? nextStatus;
    toast({ title: `Başvuru durumu: ${label}` });
  };

  const getJobTypeBadge = (type: string) => {
    const variants: Record<string, string> = {
      full_time: "Tam Zamanlı",
      part_time: "Yarı Zamanlı",
      contract: "Sözleşmeli",
      internship: "Staj",
    };
    return variants[type] || type;
  };

  const getExperienceLabel = (level: string) => {
    const labels: Record<string, string> = {
      entry: "Giriş Seviye",
      mid: "Orta Seviye",
      senior: "Kıdemli",
      lead: "Lider",
    };
    return labels[level] || level;
  };

  if (accessLoading || jobLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!job) {
    return (
      <div className="min-h-screen bg-background">
        <Navigation />
        <main className="container py-8">
          <Card>
            <CardContent className="py-12 text-center">
              <p className="text-muted-foreground">İş ilanı bulunamadı</p>
              <Button asChild className="mt-4">
                <Link href="/jobs">İş İlanlarına Dön</Link>
              </Button>
            </CardContent>
          </Card>
        </main>
      </div>
    );
  }

  const canReviewApplicants = !!user && (job.posted_by === user.id || isStaff);
  const myStatusMeta = myApplication
    ? APPLICATION_STATUS_META[myApplication.status] ?? {
        label: myApplication.status || "Beklemede",
        variant: "secondary" as const,
      }
    : null;

  return (
    <>
      <SEO
        title={`${job.title} - ${job.company}`}
        description={job.description?.substring(0, 150)}
      />

      <div className="min-h-screen bg-background">
        <Navigation />

        <main className="container py-8">
          <div className="max-w-4xl mx-auto space-y-6">
            <Button variant="ghost" asChild>
              <Link href="/jobs">← İş İlanlarına Dön</Link>
            </Button>

            <Card>
              <CardHeader>
                <div className="flex items-start justify-between">
                  <div className="space-y-3 flex-1">
                    <div className="flex items-center gap-3">
                      <Briefcase className="h-6 w-6 text-primary" />
                      <CardTitle className="text-3xl font-heading">{job.title}</CardTitle>
                    </div>
                    <div className="flex flex-wrap gap-3 text-sm text-muted-foreground">
                      <div className="flex items-center gap-2">
                        <Building className="h-4 w-4" />
                        <span className="font-medium">{job.company}</span>
                      </div>
                      {job.location && (
                        <div className="flex items-center gap-2">
                          <MapPin className="h-4 w-4" />
                          {job.location}
                        </div>
                      )}
                      <div className="flex items-center gap-2">
                        <Clock className="h-4 w-4" />
                        {new Date(job.created_at).toLocaleDateString("tr-TR")}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {job.job_type && (
                        <Badge variant="secondary">
                          {getJobTypeBadge(job.job_type)}
                        </Badge>
                      )}
                      {job.experience_level && (
                        <Badge variant="outline">
                          {getExperienceLabel(job.experience_level)}
                        </Badge>
                      )}
                      {job.salary_range && (
                        <Badge variant="outline">{job.salary_range}</Badge>
                      )}
                    </div>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="space-y-6">
                {job.poster && (
                  <div className="flex items-center gap-3 p-4 rounded-lg border bg-muted/30">
                    <Avatar className="h-12 w-12">
                      <AvatarImage src={job.poster.avatar_url} />
                      <AvatarFallback className="bg-primary text-primary-foreground">
                        {job.poster.full_name?.charAt(0).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <div>
                      <p className="font-medium">{job.poster.full_name}</p>
                      <p className="text-sm text-muted-foreground">
                        {[job.poster.profession, job.poster.company].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                  </div>
                )}

                <div>
                  <h3 className="font-semibold mb-2">İş Tanımı</h3>
                  <p className="text-muted-foreground whitespace-pre-wrap">{job.description}</p>
                </div>

                {job.requirements && (
                  <div>
                    <h3 className="font-semibold mb-2">Gereksinimler</h3>
                    <p className="text-muted-foreground whitespace-pre-wrap">{job.requirements}</p>
                  </div>
                )}

                {job.benefits && (
                  <div>
                    <h3 className="font-semibold mb-2">Yan Haklar</h3>
                    <p className="text-muted-foreground whitespace-pre-wrap">{job.benefits}</p>
                  </div>
                )}

                {user?.id !== job.posted_by && (
                  <div className="flex flex-wrap items-center gap-3 pt-4 border-t">
                    {myApplication ? (
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <span className="text-muted-foreground">Bu ilana başvurdunuz · Durum:</span>
                        {myStatusMeta && (
                          <Badge variant={myStatusMeta.variant}>{myStatusMeta.label}</Badge>
                        )}
                      </div>
                    ) : (
                      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                        <DialogTrigger asChild>
                          <Button className="gap-2">
                            <Send className="h-4 w-4" />
                            Başvur
                          </Button>
                        </DialogTrigger>
                        <DialogContent>
                          <DialogHeader>
                            <DialogTitle>İş Başvurusu</DialogTitle>
                            <DialogDescription>
                              {job.title} pozisyonuna başvuru yapıyorsunuz
                            </DialogDescription>
                          </DialogHeader>
                          <div className="space-y-4">
                            <div className="space-y-2">
                              <Label htmlFor="cover">Başvuru Mektubu (Opsiyonel)</Label>
                              <Textarea
                                id="cover"
                                placeholder="Neden bu pozisyon için uygun adaysınız?"
                                value={coverLetter}
                                onChange={(e) => setCoverLetter(e.target.value)}
                                rows={5}
                              />
                            </div>
                            <div className="space-y-2">
                              <Label htmlFor="resume_url">CV / LinkedIn Bağlantısı (Opsiyonel)</Label>
                              <Input
                                id="resume_url"
                                type="url"
                                placeholder="https://linkedin.com/in/..."
                                value={resumeUrl}
                                onChange={(e) => setResumeUrl(e.target.value)}
                              />
                            </div>
                            <Button
                              onClick={handleApply}
                              disabled={applying}
                              className="w-full"
                            >
                              {applying && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                              Başvuruyu Gönder
                            </Button>
                          </div>
                        </DialogContent>
                      </Dialog>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>

            {canReviewApplicants && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Users className="h-5 w-5" />
                    Başvuranlar {!applicantsLoading && `(${applicants.length})`}
                  </CardTitle>
                  <CardDescription>
                    İlana başvuran mezunları inceleyin ve başvuru durumlarını güncelleyin.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {applicantsLoading ? (
                    <div className="flex justify-center py-8">
                      <Loader2 className="h-6 w-6 animate-spin text-primary" />
                    </div>
                  ) : applicants.length === 0 ? (
                    <p className="text-sm text-muted-foreground py-4">
                      Bu ilana henüz başvuru yapılmadı.
                    </p>
                  ) : (
                    <div className="space-y-4">
                      {applicants.map((app) => {
                        const safeCv = safeHttpUrl(app.resume_url);
                        return (
                          <div
                            key={app.id}
                            className="rounded-lg border p-4 space-y-3 bg-card"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div className="flex items-start gap-3">
                                <Avatar className="h-11 w-11">
                                  <AvatarImage src={app.applicant?.avatar_url || undefined} />
                                  <AvatarFallback className="bg-primary text-primary-foreground">
                                    {app.applicant?.full_name?.charAt(0)?.toUpperCase() || "M"}
                                  </AvatarFallback>
                                </Avatar>
                                <div className="space-y-0.5">
                                  <p className="font-semibold">
                                    {app.applicant?.full_name || "Mezun"}
                                  </p>
                                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                                    {app.applicant?.profession && (
                                      <span>{app.applicant.profession}</span>
                                    )}
                                    {app.applicant?.city && <span>· {app.applicant.city}</span>}
                                    {app.applicant?.graduation_year && (
                                      <span className="inline-flex items-center gap-1">
                                        · <GraduationCap className="h-3 w-3" />
                                        {app.applicant.graduation_year}
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-xs text-muted-foreground">
                                    Başvuru:{" "}
                                    {new Date(app.applied_at).toLocaleDateString("tr-TR", {
                                      day: "numeric",
                                      month: "long",
                                      year: "numeric",
                                    })}
                                    {app.applicant?.email ? ` · ${app.applicant.email}` : ""}
                                  </p>
                                </div>
                              </div>

                              <Select
                                value={app.status || "pending"}
                                disabled={updatingAppId === app.id}
                                onValueChange={(val) => handleStatusChange(app.id, val)}
                              >
                                <SelectTrigger className="w-[155px]">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="pending">Beklemede</SelectItem>
                                  <SelectItem value="reviewed">İncelendi</SelectItem>
                                  <SelectItem value="shortlisted">Ön Seçimde</SelectItem>
                                  <SelectItem value="accepted">Olumlu</SelectItem>
                                  <SelectItem value="rejected">Olumsuz</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>

                            {app.cover_letter && (
                              <p className="text-sm text-muted-foreground bg-muted/40 rounded-md p-3 whitespace-pre-wrap">
                                {app.cover_letter}
                              </p>
                            )}

                            <div className="flex flex-wrap gap-2">
                              {safeCv && (
                                <Button variant="outline" size="sm" asChild className="gap-1.5">
                                  <a href={safeCv} target="_blank" rel="noopener noreferrer">
                                    <ExternalLink className="h-3.5 w-3.5" />
                                    CV / Profil Linki
                                  </a>
                                </Button>
                              )}
                              {isDernekUyesi && app.applicant_id && app.applicant_id !== user?.id && (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  className="gap-1.5"
                                  onClick={() => router.push(`/messages?to=${app.applicant_id}`)}
                                >
                                  <MessageSquare className="h-3.5 w-3.5" />
                                  Mesaj Gönder
                                </Button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>
            )}
          </div>
        </main>
      </div>
    </>
  );
}
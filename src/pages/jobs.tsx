import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { SEO } from "@/components/SEO";
import { Navigation } from "@/components/Navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { jobService } from "@/services/jobService";
import { useAccessControl } from "@/hooks/useAccessControl";
import { Loader2, Briefcase, MapPin, Clock, Plus, Search, FileCheck } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const trLower = (s: string | null | undefined) => (s ?? "").toLocaleLowerCase("tr-TR");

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

const DEFAULT_LOCATIONS = ["İstanbul", "Ankara", "İzmir", "Uzaktan"];

export default function JobsPage() {
  const { loading: accessLoading, user } = useAccessControl();
  const [jobsLoading, setJobsLoading] = useState(true);
  const [jobs, setJobs] = useState<any[]>([]);
  const [myApplications, setMyApplications] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [locationFilter, setLocationFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [experienceFilter, setExperienceFilter] = useState("all");

  useEffect(() => {
    if (!accessLoading && user) {
      loadData();
    }
  }, [accessLoading, user]);

  const loadData = async () => {
    setJobsLoading(true);
    const [jobsRes, appsRes] = await Promise.all([
      jobService.getAllJobs(),
      jobService.getMyApplications(),
    ]);
    if (!jobsRes.error && jobsRes.data) {
      setJobs(jobsRes.data);
    }
    if (!appsRes.error && appsRes.data) {
      setMyApplications(appsRes.data);
    }
    setJobsLoading(false);
  };

  const appliedJobIds = useMemo(
    () => new Set(myApplications.map((a) => a.job_id)),
    [myApplications]
  );

  const locationOptions = useMemo(() => {
    const seen = new Set(DEFAULT_LOCATIONS.map((l) => trLower(l)));
    const extra: string[] = [];
    for (const job of jobs) {
      const loc = (job.location ?? "").trim();
      if (!loc) continue;
      const key = trLower(loc);
      if (key === "remote") continue;
      if (!seen.has(key)) {
        seen.add(key);
        extra.push(loc);
      }
    }
    extra.sort((a, b) => a.localeCompare(b, "tr"));
    return [...DEFAULT_LOCATIONS, ...extra];
  }, [jobs]);

  const filteredJobs = useMemo(() => {
    const needle = trLower(searchQuery).trim();
    const locNeedle = trLower(locationFilter);

    return jobs.filter((job) => {
      const matchesSearch =
        !needle ||
        trLower(job.title).includes(needle) ||
        trLower(job.company).includes(needle) ||
        trLower(job.description).includes(needle) ||
        trLower(job.location).includes(needle);

      const jobLoc = trLower(job.location);
      const matchesLocation =
        locationFilter === "all" ||
        !locationFilter ||
        (locNeedle === "uzaktan"
          ? jobLoc.includes("uzaktan") || jobLoc.includes("remote")
          : jobLoc.includes(locNeedle));
      const matchesType = typeFilter === "all" || !typeFilter || job.job_type === typeFilter;
      const matchesExperience =
        experienceFilter === "all" || !experienceFilter || job.experience_level === experienceFilter;

      return matchesSearch && matchesLocation && matchesType && matchesExperience;
    });
  }, [jobs, searchQuery, locationFilter, typeFilter, experienceFilter]);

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

  if (accessLoading || jobsLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <>
      <SEO
        title="İş İlanları - Mezunlar Derneği"
        description="Mezunlar için kariyer fırsatları"
      />

      <div className="min-h-screen bg-background">
        <Navigation />

        <main className="container py-8">
          <div className="max-w-6xl mx-auto space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="text-3xl font-heading font-bold">EYB İK — İş İlanları</h1>
                <p className="text-sm text-muted-foreground mt-1">
                  Mezun ağındaki kariyer fırsatlarını keşfedin ve başvurularınızı takip edin
                </p>
              </div>
              <Button asChild>
                <Link href="/jobs/create">
                  <Plus className="mr-2 h-4 w-4" />
                  İlan Ver
                </Link>
              </Button>
            </div>

            <Tabs defaultValue="listings" className="space-y-6">
              <TabsList>
                <TabsTrigger value="listings" className="gap-2">
                  <Briefcase className="h-4 w-4" />
                  Açık İlanlar ({jobs.length})
                </TabsTrigger>
                <TabsTrigger value="applications" className="gap-2">
                  <FileCheck className="h-4 w-4" />
                  Başvurularım ({myApplications.length})
                </TabsTrigger>
              </TabsList>

              <TabsContent value="listings" className="space-y-6">
                <Card>
                  <CardContent className="pt-6 space-y-4">
                    <div className="relative">
                      <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                      <Input
                        placeholder="İş ara (pozisyon, şirket, konum...)"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="pl-9"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="location-filter">Lokasyon</Label>
                        <Select value={locationFilter} onValueChange={setLocationFilter}>
                          <SelectTrigger id="location-filter">
                            <SelectValue placeholder="Tüm lokasyonlar" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">Tümü</SelectItem>
                            {locationOptions.map((loc) => (
                              <SelectItem key={loc} value={loc}>
                                {loc}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="type-filter">Çalışma Tipi</Label>
                        <Select value={typeFilter} onValueChange={setTypeFilter}>
                          <SelectTrigger id="type-filter">
                            <SelectValue placeholder="Tüm tipler" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">Tümü</SelectItem>
                            <SelectItem value="full_time">Tam Zamanlı</SelectItem>
                            <SelectItem value="part_time">Yarı Zamanlı</SelectItem>
                            <SelectItem value="contract">Sözleşmeli</SelectItem>
                            <SelectItem value="internship">Staj</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="experience-filter">Deneyim Seviyesi</Label>
                        <Select value={experienceFilter} onValueChange={setExperienceFilter}>
                          <SelectTrigger id="experience-filter">
                            <SelectValue placeholder="Tüm seviyeler" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">Tümü</SelectItem>
                            <SelectItem value="entry">Giriş Seviye</SelectItem>
                            <SelectItem value="mid">Orta Seviye</SelectItem>
                            <SelectItem value="senior">Kıdemli</SelectItem>
                            <SelectItem value="lead">Lider</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {filteredJobs.length === 0 ? (
                  <Card>
                    <CardContent className="py-12 text-center">
                      <Briefcase className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                      <p className="text-muted-foreground">
                        {searchQuery || locationFilter !== "all" || typeFilter !== "all" || experienceFilter !== "all"
                          ? "Filtrelere uygun ilan bulunamadı"
                          : "Henüz iş ilanı yok"}
                      </p>
                    </CardContent>
                  </Card>
                ) : (
                  <div className="grid gap-4">
                    {filteredJobs.map((job) => (
                      <Card key={job.id} className="hover:shadow-lg transition-shadow">
                        <CardHeader>
                          <div className="flex items-start justify-between gap-3">
                            <div className="space-y-2 flex-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <Link href={`/jobs/${job.id}`}>
                                  <CardTitle className="text-xl hover:text-primary transition-colors cursor-pointer">
                                    {job.title}
                                  </CardTitle>
                                </Link>
                                {job.posted_by === user?.id && (
                                  <Badge variant="default">İlanım</Badge>
                                )}
                                {appliedJobIds.has(job.id) && (
                                  <Badge variant="secondary">Başvurdunuz</Badge>
                                )}
                              </div>
                              <CardDescription className="flex flex-wrap gap-3 text-sm">
                                <span className="font-medium">{job.company}</span>
                                {job.location && (
                                  <span className="flex items-center gap-1">
                                    <MapPin className="h-3 w-3" />
                                    {job.location}
                                  </span>
                                )}
                                <span className="flex items-center gap-1">
                                  <Clock className="h-3 w-3" />
                                  {new Date(job.created_at).toLocaleDateString("tr-TR")}
                                </span>
                              </CardDescription>
                            </div>
                          </div>
                        </CardHeader>
                        <CardContent>
                          <div className="flex flex-wrap gap-2 mb-4">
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
                          <p className="text-sm text-muted-foreground line-clamp-2">
                            {job.description}
                          </p>
                          <div className="mt-4 flex gap-3">
                            <Button asChild>
                              <Link href={`/jobs/${job.id}`}>
                                {job.posted_by === user?.id ? "Detay & Başvuranlar" : "Detayları Gör"}
                              </Link>
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </TabsContent>

              <TabsContent value="applications" className="space-y-4">
                {myApplications.length === 0 ? (
                  <Card>
                    <CardContent className="py-12 text-center space-y-2">
                      <FileCheck className="h-12 w-12 mx-auto text-muted-foreground" />
                      <p className="text-muted-foreground">Henüz bir iş ilanına başvurmadınız.</p>
                    </CardContent>
                  </Card>
                ) : (
                  <div className="grid gap-4">
                    {myApplications.map((app) => {
                      const statusMeta = APPLICATION_STATUS_META[app.status] ?? {
                        label: app.status || "Beklemede",
                        variant: "secondary" as const,
                      };
                      return (
                        <Card key={app.id}>
                          <CardHeader>
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div className="space-y-1">
                                <CardTitle className="text-lg">
                                  {app.job ? (
                                    <Link
                                      href={`/jobs/${app.job.id}`}
                                      className="hover:text-primary transition-colors"
                                    >
                                      {app.job.title}
                                    </Link>
                                  ) : (
                                    "Silinmiş İlan"
                                  )}
                                </CardTitle>
                                <CardDescription className="flex flex-wrap gap-3 text-sm">
                                  {app.job?.company && (
                                    <span className="font-medium">{app.job.company}</span>
                                  )}
                                  {app.job?.location && (
                                    <span className="flex items-center gap-1">
                                      <MapPin className="h-3 w-3" />
                                      {app.job.location}
                                    </span>
                                  )}
                                  <span className="flex items-center gap-1">
                                    <Clock className="h-3 w-3" />
                                    Başvuru:{" "}
                                    {new Date(app.applied_at).toLocaleDateString("tr-TR")}
                                  </span>
                                </CardDescription>
                              </div>
                              <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                            </div>
                          </CardHeader>
                          {(app.cover_letter || app.job) && (
                            <CardContent className="space-y-3">
                              {app.cover_letter && (
                                <p className="text-sm text-muted-foreground line-clamp-3 whitespace-pre-wrap">
                                  {app.cover_letter}
                                </p>
                              )}
                              {app.job && (
                                <Button variant="outline" size="sm" asChild>
                                  <Link href={`/jobs/${app.job.id}`}>İlanı Görüntüle</Link>
                                </Button>
                              )}
                            </CardContent>
                          )}
                        </Card>
                      );
                    })}
                  </div>
                )}
              </TabsContent>
            </Tabs>
          </div>
        </main>
      </div>
    </>
  );
}
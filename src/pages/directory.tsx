import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/router";
import { SEO } from "@/components/SEO";
import { Navigation } from "@/components/Navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { profileService } from "@/services/profileService";
import { useAccessControl } from "@/hooks/useAccessControl";
import { Loader2, Search, MapPin, Briefcase, GraduationCap, Building, Filter, MessageSquare, Mail, Phone, Linkedin, Twitter, Instagram, Facebook, Globe } from "lucide-react";
import { getSocialHandle } from "@/lib/socialLinks";
import { PROFESSION_GROUPS } from "@/lib/professionGroups";
import { normalizePlace } from "@/lib/placeNormalize";
import { safeHttpUrl } from "@/lib/safeUrl";

const trLower = (s: string | null | undefined) => (s ?? "").toLocaleLowerCase("tr-TR");
const PAGE_SIZE = 24;

export default function DirectoryPage() {
  const router = useRouter();
  const { loading, user, isDernekUyesi } = useAccessControl();
  const [searching, setSearching] = useState(true);
  const [members, setMembers] = useState<any[]>([]);
  const [selectedPerson, setSelectedPerson] = useState<any | null>(null);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [searchQuery, setSearchQuery] = useState("");
  const [highSchoolYearFilter, setHighSchoolYearFilter] = useState("all");
  const [cityFilter, setCityFilter] = useState("all");
  const [countryFilter, setCountryFilter] = useState("all");
  const [universityFilter, setUniversityFilter] = useState("all");
  const [professionFilter, setProfessionFilter] = useState("all");
  const [professionGroupFilter, setProfessionGroupFilter] = useState("all");
  const [companyFilter, setCompanyFilter] = useState("all");

  useEffect(() => {
    if (!loading) {
      loadMembers();
    }
  }, [loading]);

  // Ana sayfadaki "X döneminden/meslek grubundan/üniversiteden/şehirden Y üye"
  // karolarından gelen ön-filtre: /directory?graduationYear=1992, ?professionGroup=...,
  // ?university=..., ?city=...&country=... .
  useEffect(() => {
    if (!router.isReady) return;
    const { graduationYear, professionGroup, university, city, country } = router.query;
    if (typeof graduationYear === "string") setHighSchoolYearFilter(graduationYear);
    if (typeof professionGroup === "string") setProfessionGroupFilter(professionGroup);
    if (typeof university === "string") setUniversityFilter(university);
    if (typeof city === "string") setCityFilter(city);
    if (typeof country === "string") setCountryFilter(country);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    router.isReady,
    router.query.graduationYear,
    router.query.professionGroup,
    router.query.university,
    router.query.city,
    router.query.country,
  ]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [
    searchQuery,
    highSchoolYearFilter,
    cityFilter,
    countryFilter,
    universityFilter,
    professionFilter,
    professionGroupFilter,
    companyFilter,
  ]);

  const loadMembers = async () => {
    setSearching(true);
    try {
      const { data, error } = await profileService.getAllProfiles();
      if (!error && data) {
        setMembers(data);
      }
    } finally {
      setSearching(false);
    }
  };

  const filteredMembers = useMemo(() => {
    const query = trLower(searchQuery).trim();
    const normCityFilter = cityFilter !== "all" && cityFilter !== "" ? normalizePlace(cityFilter) : "";
    const normCountryFilter = countryFilter !== "all" && countryFilter !== "" ? normalizePlace(countryFilter) : "";
    const uniNeedle = trLower(universityFilter);
    const profNeedle = trLower(professionFilter);
    const compNeedle = trLower(companyFilter);

    return members.filter((member) => {
      const matchesSearch =
        !query ||
        trLower(member.full_name).includes(query) ||
        trLower(member.department).includes(query) ||
        trLower(member.profession).includes(query) ||
        trLower(member.profession_group).includes(query) ||
        trLower(member.company).includes(query) ||
        trLower(member.city).includes(query) ||
        trLower(member.country).includes(query) ||
        member.profile_universities?.some(
          (u: any) => trLower(u.university).includes(query) || trLower(u.department).includes(query)
        );

      const matchesHighSchoolYear =
        highSchoolYearFilter === "all" ||
        highSchoolYearFilter === "" ||
        member.graduation_year?.toString() === highSchoolYearFilter;
      const matchesCity = !normCityFilter || normalizePlace(member.city) === normCityFilter;
      const matchesCountry = !normCountryFilter || normalizePlace(member.country) === normCountryFilter;
      const matchesUniversity =
        universityFilter === "all" ||
        universityFilter === "" ||
        member.profile_universities?.some((u: any) => trLower(u.university).includes(uniNeedle));
      const matchesProfession =
        professionFilter === "all" ||
        professionFilter === "" ||
        trLower(member.profession).includes(profNeedle);
      const matchesProfessionGroup =
        professionGroupFilter === "all" ||
        professionGroupFilter === "" ||
        member.profession_group === professionGroupFilter;
      const matchesCompany =
        companyFilter === "all" ||
        companyFilter === "" ||
        trLower(member.company).includes(compNeedle);

      return (
        matchesSearch &&
        matchesHighSchoolYear &&
        matchesCity &&
        matchesCountry &&
        matchesUniversity &&
        matchesProfession &&
        matchesProfessionGroup &&
        matchesCompany
      );
    });
  }, [
    members,
    searchQuery,
    highSchoolYearFilter,
    cityFilter,
    countryFilter,
    universityFilter,
    professionFilter,
    professionGroupFilter,
    companyFilter,
  ]);

  const visibleMembers = useMemo(
    () => filteredMembers.slice(0, visibleCount),
    [filteredMembers, visibleCount]
  );

  // Extract unique values for dropdowns
  const {
    uniqueUniversities,
    uniqueProfessions,
    uniqueCompanies,
    uniqueCountries,
    uniqueCityOptions,
  } = useMemo(() => {
    const trSort = (a: string, b: string) => a.localeCompare(b, "tr");
    return {
      uniqueUniversities: Array.from(
        new Set(members.flatMap((m) => (m.profile_universities || []).map((u: any) => u.university)).filter(Boolean))
      ).sort(trSort),
      uniqueProfessions: Array.from(new Set(members.map((m) => m.profession).filter(Boolean))).sort(trSort),
      uniqueCompanies: Array.from(new Set(members.map((m) => m.company).filter(Boolean))).sort(trSort),
      uniqueCountries: Array.from(new Set(members.map((m) => m.country).filter(Boolean))).sort(trSort),
      uniqueCityOptions: Array.from(new Set(members.map((m) => m.city).filter(Boolean))).sort(trSort),
    };
  }, [members]);

  const sortedProfessionGroups = useMemo(
    () => [...PROFESSION_GROUPS].sort((a, b) => a.localeCompare(b, "tr")),
    []
  );

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <>
      <SEO
        title="Mezun Dizini - Mezunlar Derneği"
        description="Mezunları keşfedin, bağlantılar kurun"
      />

      <div className="min-h-screen bg-background">
        <Navigation />

        <main className="container py-8" role="main">
          <header className="mb-8">
            <h1 className="text-3xl font-heading font-bold mb-2">Mezun Dizini</h1>
            <p className="text-muted-foreground" role="status" aria-live="polite">
              {filteredMembers.length} mezun bulundu
            </p>
          </header>

          <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
            {/* Search and Filters */}
            <aside className="lg:col-span-1" role="search" aria-label="Mezun arama ve filtreleme">
              <Card className="h-fit">
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Filter className="h-5 w-5" aria-hidden="true" />
                    Filtreler
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="search">İsim, Üniversite, Meslek... Ara</Label>
                    <div className="relative">
                      <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" aria-hidden="true" />
                      <Input
                        id="search"
                        placeholder="Ara..."
                        className="pl-8"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        aria-label="İsim, üniversite, bölüm, meslek, şirket, şehir veya ülkeye göre ara"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="hs-year-filter">Mezuniyet Yılı</Label>
                    <Select value={highSchoolYearFilter} onValueChange={setHighSchoolYearFilter}>
                      <SelectTrigger id="hs-year-filter" aria-label="Mezuniyet yılına göre filtrele">
                        <SelectValue placeholder="Tüm yıllar" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Tümü</SelectItem>
                        {Array.from({ length: 50 }, (_, i) => new Date().getFullYear() - i).map(
                          (year) => (
                            <SelectItem key={year} value={year.toString()}>
                              {year}
                            </SelectItem>
                          )
                        )}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="country-filter">Ülke</Label>
                    <Select value={countryFilter} onValueChange={setCountryFilter}>
                      <SelectTrigger id="country-filter" aria-label="Ülkeye göre filtrele">
                        <SelectValue placeholder="Tüm ülkeler" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Tümü</SelectItem>
                        {uniqueCountries.map((country: any) => (
                          <SelectItem key={country} value={country}>
                            {country}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="city-filter">Şehir</Label>
                    <Select value={cityFilter} onValueChange={setCityFilter}>
                      <SelectTrigger id="city-filter" aria-label="Şehre göre filtrele">
                        <SelectValue placeholder="Tüm şehirler" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Tümü</SelectItem>
                        {uniqueCityOptions.map((city: any) => (
                          <SelectItem key={city} value={city}>
                            {city}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="uni-filter">Üniversite</Label>
                    <Select value={universityFilter} onValueChange={setUniversityFilter}>
                      <SelectTrigger id="uni-filter" aria-label="Üniversiteye göre filtrele">
                        <SelectValue placeholder="Tüm üniversiteler" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Tümü</SelectItem>
                        {uniqueUniversities.map((uni: any) => (
                          <SelectItem key={uni} value={uni}>
                            {uni}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="profession-group-filter">Meslek Grubu</Label>
                    <Select value={professionGroupFilter} onValueChange={setProfessionGroupFilter}>
                      <SelectTrigger id="profession-group-filter" aria-label="Meslek grubuna göre filtrele">
                        <SelectValue placeholder="Tüm meslek grupları" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Tümü</SelectItem>
                        {sortedProfessionGroups.map((group) => (
                          <SelectItem key={group} value={group}>
                            {group}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="profession-filter">Meslek</Label>
                    <Select value={professionFilter} onValueChange={setProfessionFilter}>
                      <SelectTrigger id="profession-filter" aria-label="Mesleğe göre filtrele">
                        <SelectValue placeholder="Tüm meslekler" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Tümü</SelectItem>
                        {uniqueProfessions.map((prof: any) => (
                          <SelectItem key={prof} value={prof}>
                            {prof}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="company-filter">Şirket</Label>
                    <Select value={companyFilter} onValueChange={setCompanyFilter}>
                      <SelectTrigger id="company-filter" aria-label="Şirkete göre filtrele">
                        <SelectValue placeholder="Tüm şirketler" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Tümü</SelectItem>
                        {uniqueCompanies.map((comp: any) => (
                          <SelectItem key={comp} value={comp}>
                            {comp}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <Button 
                    variant="outline" 
                    className="w-full focus:ring-2 focus:ring-primary focus:ring-offset-2"
                    onClick={() => {
                      setSearchQuery("");
                      setHighSchoolYearFilter("all");
                      setCityFilter("all");
                      setCountryFilter("all");
                      setUniversityFilter("all");
                      setProfessionFilter("all");
                      setProfessionGroupFilter("all");
                      setCompanyFilter("all");
                    }}
                    aria-label="Tüm filtreleri temizle"
                  >
                    Filtreleri Temizle
                  </Button>
                </CardContent>
              </Card>
            </aside>

            {/* Alumni Grid */}
            <section className="lg:col-span-3" aria-label="Mezun listesi">
              {searching ? (
                <div className="flex items-center justify-center py-12" role="status" aria-live="polite">
                  <Loader2 className="h-8 w-8 animate-spin text-primary" />
                  <span className="sr-only">Mezunlar yükleniyor...</span>
                </div>
              ) : filteredMembers.length === 0 ? (
                <Card>
                  <CardContent className="py-12 text-center">
                    <p className="text-muted-foreground">Hiç mezun bulunamadı. Filtreleri değiştirmeyi deneyin.</p>
                  </CardContent>
                </Card>
              ) : (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6" role="list">
                    {visibleMembers.map((person) => (
                      <article key={person.id} role="listitem">
                        <Card className="hover:shadow-lg transition-shadow h-full focus-within:ring-2 focus-within:ring-primary focus-within:ring-offset-2">
                          <CardHeader>
                            <div className="flex items-start gap-4">
                              <Avatar className="h-16 w-16">
                                <AvatarImage src={person.avatar_url || undefined} alt={`${person.full_name || "Kullanıcı"} profil resmi`} />
                                <AvatarFallback className="bg-primary text-primary-foreground">
                                  {person.full_name?.charAt(0) || "U"}
                                </AvatarFallback>
                              </Avatar>
                              <div className="flex-1 min-w-0">
                                <h3 className="font-heading font-semibold truncate">
                                  {person.full_name || "Anonim Kullanıcı"}
                                </h3>
                                <p className="text-sm text-muted-foreground truncate">
                                  {person.email}
                                </p>
                              </div>
                            </div>
                          </CardHeader>
                          <CardContent className="space-y-3">
                            {person.profession && (
                              <div className="flex items-center gap-2 text-sm">
                                <Briefcase className="h-4 w-4 text-muted-foreground flex-shrink-0" aria-hidden="true" />
                                <span className="truncate">{person.profession}</span>
                              </div>
                            )}
                            {person.company && (
                              <div className="flex items-center gap-2 text-sm">
                                <Building className="h-4 w-4 text-muted-foreground flex-shrink-0" aria-hidden="true" />
                                <span className="truncate">{person.company}</span>
                              </div>
                            )}
                            {person.city && (
                              <div className="flex items-center gap-2 text-sm">
                                <MapPin className="h-4 w-4 text-muted-foreground flex-shrink-0" aria-hidden="true" />
                                <span className="truncate">{person.city}</span>
                              </div>
                            )}
                            <div className="flex flex-wrap gap-2 pt-2">
                              {person.department && (
                                <Badge variant="secondary" className="text-xs">
                                  {person.department}
                                </Badge>
                              )}
                              {person.graduation_year && (
                                <Badge variant="outline" className="text-xs">
                                  <GraduationCap className="h-3 w-3 mr-1" aria-hidden="true" />
                                  {person.graduation_year}
                                </Badge>
                              )}
                            </div>
                            <Button
                              type="button"
                              variant="outline"
                              className="w-full mt-3 focus:ring-2 focus:ring-primary focus:ring-offset-2"
                              aria-label={`${person.full_name || "Üye"} profilini görüntüle`}
                              onClick={() => setSelectedPerson(person)}
                            >
                              Profili Görüntüle
                            </Button>
                          </CardContent>
                        </Card>
                      </article>
                    ))}
                  </div>

                  {visibleCount < filteredMembers.length && (
                    <div className="mt-8 flex flex-col items-center gap-2">
                      <p className="text-xs text-muted-foreground">
                        {filteredMembers.length} mezundan {visibleMembers.length} tanesi gösteriliyor
                      </p>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                      >
                        Daha Fazla Göster ({Math.min(PAGE_SIZE, filteredMembers.length - visibleCount)} daha)
                      </Button>
                    </div>
                  )}
                </>
              )}
            </section>
          </div>
        </main>
      </div>

      <Dialog open={!!selectedPerson} onOpenChange={(open) => !open && setSelectedPerson(null)}>
        {selectedPerson && (
          <DialogContent
            role="dialog"
            aria-labelledby={`profile-title-${selectedPerson.id}`}
            aria-describedby={`profile-desc-${selectedPerson.id}`}
          >
            <DialogHeader>
              <DialogTitle id={`profile-title-${selectedPerson.id}`}>Üye Profili</DialogTitle>
              <DialogDescription id={`profile-desc-${selectedPerson.id}`}>
                {selectedPerson.full_name} isimli üyenin detaylı profil bilgileri.
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col items-center gap-4 py-4">
              <Avatar className="h-24 w-24">
                <AvatarImage src={selectedPerson.avatar_url || undefined} alt={`${selectedPerson.full_name} profil resmi`} />
                <AvatarFallback className="text-2xl bg-primary text-primary-foreground">
                  {selectedPerson.full_name?.charAt(0).toUpperCase() || "U"}
                </AvatarFallback>
              </Avatar>
              <div className="text-center space-y-1">
                <h2 className="text-xl font-bold">{selectedPerson.full_name}</h2>
                {(selectedPerson.profession || selectedPerson.company) && (
                  <p className="text-muted-foreground">
                    {[selectedPerson.profession, selectedPerson.company].filter(Boolean).join(" · ")}
                  </p>
                )}
                {(selectedPerson.city || selectedPerson.country) && (
                  <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
                    <MapPin className="h-4 w-4" aria-hidden="true" />
                    {[selectedPerson.city, selectedPerson.country].filter(Boolean).join(", ")}
                  </div>
                )}
              </div>

              {selectedPerson.bio && (
                <blockquote className="w-full bg-muted/50 p-4 rounded-lg text-sm text-center italic">
                  &ldquo;{selectedPerson.bio}&rdquo;
                </blockquote>
              )}

              <div className="w-full space-y-4">
                <dl className="grid grid-cols-2 gap-4">
                  {selectedPerson.graduation_year && (
                    <div className="space-y-1">
                      <dt className="text-sm font-medium text-muted-foreground flex items-center gap-1">
                        <GraduationCap className="h-4 w-4" aria-hidden="true" /> Lise Mezuniyet
                      </dt>
                      <dd className="text-sm">{selectedPerson.graduation_year}</dd>
                    </div>
                  )}
                  {selectedPerson.profile_universities && selectedPerson.profile_universities.length > 0 && (
                    <div className="space-y-1">
                      <dt className="text-sm font-medium text-muted-foreground flex items-center gap-1">
                        <GraduationCap className="h-4 w-4" aria-hidden="true" /> Üniversite
                      </dt>
                      <dd className="text-sm space-y-0.5">
                        {selectedPerson.profile_universities.map((u: any, i: number) => (
                          <div key={i}>
                            {u.university}
                            {u.department ? ` — ${u.department}` : ""}
                            {u.status
                              ? ` (${u.status === "studying" ? "Okuyor" : "Mezun"}${u.status === "graduated" && u.graduation_year ? `, ${u.graduation_year}` : ""})`
                              : ""}
                          </div>
                        ))}
                      </dd>
                    </div>
                  )}
                  {selectedPerson.profession && (
                    <div className="space-y-1">
                      <dt className="text-sm font-medium text-muted-foreground flex items-center gap-1">
                        <Briefcase className="h-4 w-4" aria-hidden="true" /> Meslek
                      </dt>
                      <dd className="text-sm">{selectedPerson.profession}</dd>
                    </div>
                  )}
                  {selectedPerson.company && (
                    <div className="space-y-1">
                      <dt className="text-sm font-medium text-muted-foreground flex items-center gap-1">
                        <Briefcase className="h-4 w-4" aria-hidden="true" /> Şirket
                      </dt>
                      <dd className="text-sm">{selectedPerson.company}</dd>
                    </div>
                  )}
                </dl>

                <div className="border-t pt-4 space-y-3">
                  <h4 className="text-sm font-medium flex items-center gap-2">
                    <Globe className="h-4 w-4" aria-hidden="true" /> İletişim & Sosyal Medya
                  </h4>
                  <nav className="grid grid-cols-1 md:grid-cols-2 gap-3" aria-label="Sosyal medya bağlantıları">
                    {selectedPerson.email && (
                      <a href={`mailto:${selectedPerson.email}`} className="flex items-center gap-2 text-sm text-blue-600 hover:underline focus:outline-none focus:ring-2 focus:ring-primary rounded-sm">
                        <Mail className="h-4 w-4" aria-hidden="true" /> {selectedPerson.email}
                      </a>
                    )}
                    {selectedPerson.phone && (
                      <a href={`tel:${selectedPerson.phone}`} className="flex items-center gap-2 text-sm text-blue-600 hover:underline focus:outline-none focus:ring-2 focus:ring-primary rounded-sm">
                        <Phone className="h-4 w-4" aria-hidden="true" /> {selectedPerson.phone}
                      </a>
                    )}
                    {safeHttpUrl(selectedPerson.linkedin_url) && (
                      <a href={safeHttpUrl(selectedPerson.linkedin_url)!} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-sm text-blue-600 hover:underline focus:outline-none focus:ring-2 focus:ring-primary rounded-sm">
                        <Linkedin className="h-4 w-4" aria-hidden="true" /> @{getSocialHandle(selectedPerson.linkedin_url)}
                      </a>
                    )}
                    {safeHttpUrl(selectedPerson.twitter_url) && (
                      <a href={safeHttpUrl(selectedPerson.twitter_url)!} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-sm text-blue-600 hover:underline focus:outline-none focus:ring-2 focus:ring-primary rounded-sm">
                        <Twitter className="h-4 w-4" aria-hidden="true" /> @{getSocialHandle(selectedPerson.twitter_url)}
                      </a>
                    )}
                    {safeHttpUrl(selectedPerson.instagram_url) && (
                      <a href={safeHttpUrl(selectedPerson.instagram_url)!} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-sm text-blue-600 hover:underline focus:outline-none focus:ring-2 focus:ring-primary rounded-sm">
                        <Instagram className="h-4 w-4" aria-hidden="true" /> @{getSocialHandle(selectedPerson.instagram_url)}
                      </a>
                    )}
                    {safeHttpUrl(selectedPerson.facebook_url) && (
                      <a href={safeHttpUrl(selectedPerson.facebook_url)!} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-sm text-blue-600 hover:underline focus:outline-none focus:ring-2 focus:ring-primary rounded-sm">
                        <Facebook className="h-4 w-4" aria-hidden="true" /> @{getSocialHandle(selectedPerson.facebook_url)}
                      </a>
                    )}
                  </nav>
                  {isDernekUyesi && user?.id !== selectedPerson.id && (
                    <div className="pt-2">
                      <Button
                        type="button"
                        variant="default"
                        size="sm"
                        className="gap-2"
                        onClick={() => {
                          const targetId = selectedPerson.id;
                          setSelectedPerson(null);
                          router.push(`/messages?to=${targetId}`);
                        }}
                      >
                        <MessageSquare className="h-4 w-4" aria-hidden="true" />
                        Mesaj Gönder
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}
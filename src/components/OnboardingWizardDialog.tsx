import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Combobox } from "@/components/Combobox";
import { UniversityCombobox } from "@/components/UniversityCombobox";
import { profileService, type Profile } from "@/services/profileService";
import { PROFESSION_GROUPS } from "@/lib/professionGroups";
import { TURKISH_UNIVERSITIES } from "@/lib/turkishUniversities";
import { COUNTRY_NAMES, TURKEY, canonicalCountry } from "@/lib/countries";
import { TURKISH_CITIES, canonicalTurkishCity } from "@/lib/turkishCities";
import { AVATAR_UPLOAD, acceptAttribute, validateUpload } from "@/lib/fileUpload";
import { profileCompleteness } from "@/lib/memberStats";
import { onboardingStorageKey, SUGGESTED_MENTORSHIP_AREAS } from "@/lib/onboarding";
import { useToast } from "@/hooks/use-toast";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Calendar,
  Camera,
  CheckCircle2,
  Loader2,
  Plus,
  Sparkles,
  Tag,
  Users,
  X,
} from "lucide-react";

interface OnboardingWizardDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profile: Profile;
  onSaved?: () => void;
}

export function OnboardingWizardDialog({
  open,
  onOpenChange,
  profile,
  onSaved,
}: OnboardingWizardDialogProps) {
  const { toast } = useToast();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  // Step 1 fields
  const [avatarUrl, setAvatarUrl] = useState("");
  const [country, setCountry] = useState(TURKEY);
  const [city, setCity] = useState("");
  const [professionGroup, setProfessionGroup] = useState("");
  const [profession, setProfession] = useState("");
  const [company, setCompany] = useState("");

  // Step 2 fields
  const [university, setUniversity] = useState("");
  const [department, setDepartment] = useState("");
  const [isMentor, setIsMentor] = useState(false);
  const [mentorshipAreas, setMentorshipAreas] = useState<string[]>([]);
  const [customArea, setCustomArea] = useState("");
  const [mentorBio, setMentorBio] = useState("");
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      return;
    }
    if (wasOpenRef.current || !profile) return;
    wasOpenRef.current = true;

    setStep(1);
    setAvatarUrl(profile.avatar_url || "");
    const loadedCountry =
      canonicalCountry(profile.country) ??
      (profile.country === "Diğer" ? "" : profile.country || TURKEY);
    setCountry(loadedCountry);
    setCity(
      (loadedCountry === TURKEY ? canonicalTurkishCity(profile.city) : null) ??
        profile.city ??
        ""
    );
    setProfessionGroup(profile.profession_group || "");
    setProfession(profile.profession || "");
    setCompany(profile.company || "");

    const firstUni = profile.profile_universities?.[0];
    setUniversity(firstUni?.university || "");
    setDepartment(firstUni?.department || profile.department || "");
    setIsMentor(Boolean(profile.is_mentor));
    setMentorshipAreas(profile.mentorship_areas || []);
    setMentorBio(profile.mentor_bio || "");
  }, [open, profile]);

  const markDismissed = () => {
    if (typeof window !== "undefined" && profile?.id) {
      try {
        window.localStorage.setItem(onboardingStorageKey(profile.id), "done");
      } catch {
        // Ignore storage quota / private mode failures.
      }
    }
  };

  const handleClose = (nextOpen: boolean) => {
    if (!nextOpen) {
      markDismissed();
    }
    onOpenChange(nextOpen);
  };

  const handleCountryChange = (next: string) => {
    if (next === country) return;
    const cityIsProvince = TURKISH_CITIES.includes(city);
    if ((next === TURKEY && !cityIsProvince) || (country === TURKEY && cityIsProvince)) {
      setCity("");
    }
    setCountry(next);
  };

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const validation = validateUpload(file, AVATAR_UPLOAD);
    if (!validation.ok) {
      toast({ title: "Hata", description: validation.message, variant: "destructive" });
      e.target.value = "";
      return;
    }

    setUploadingAvatar(true);
    const { data, error } = await profileService.uploadAvatar(file);
    setUploadingAvatar(false);

    if (error || !data) {
      toast({
        title: "Fotoğraf yüklenemedi",
        description: error?.message || "Lütfen tekrar deneyin.",
        variant: "destructive",
      });
      return;
    }

    setAvatarUrl(data);
    toast({ title: "Fotoğraf yüklendi", description: "Profil fotoğrafınız güncellendi." });
    onSaved?.();
  };

  const toggleSuggestedArea = (area: string) => {
    setMentorshipAreas((prev) =>
      prev.includes(area) ? prev.filter((a) => a !== area) : [...prev, area]
    );
  };

  const handleAddCustomArea = () => {
    const trimmed = customArea.trim();
    if (!trimmed) return;
    if (!mentorshipAreas.includes(trimmed)) {
      setMentorshipAreas((prev) => [...prev, trimmed]);
    }
    setCustomArea("");
  };

  const saveStep1 = async () => {
    setSaving(true);
    const { error } = await profileService.updateMyProfile({
      avatar_url: avatarUrl || null,
      country: country || null,
      city: city.trim() || null,
      profession_group: professionGroup || null,
      profession: profession.trim() || null,
      company: company.trim() || null,
    });
    setSaving(false);

    if (error) {
      toast({
        title: "Kaydedilemedi",
        description: "Bilgileriniz güncellenirken bir hata oluştu.",
        variant: "destructive",
      });
      return;
    }
    onSaved?.();
    setStep(2);
  };

  const saveStep2 = async () => {
    setSaving(true);

    const { error } = await profileService.updateMyProfile({
      department: department.trim() || null,
      is_mentor: isMentor,
      mentor_bio: isMentor ? mentorBio.trim() || null : null,
      mentorship_areas: isMentor && mentorshipAreas.length > 0 ? mentorshipAreas : null,
    });

    let uniError: any = null;
    const trimmedUni = university.trim();
    if (trimmedUni) {
      const existing = profile.profile_universities ?? [];
      const rest = existing.slice(1).map((u) => ({
        university: u.university,
        department: u.department ?? null,
        status: (u.status ?? null) as "studying" | "graduated" | null,
        graduation_year: u.graduation_year ?? null,
      }));
      const firstExisting = existing[0];
      const res = await profileService.replaceMyUniversities([
        {
          university: trimmedUni,
          department: department.trim() || firstExisting?.department || null,
          status: (firstExisting?.status ?? null) as "studying" | "graduated" | null,
          graduation_year: firstExisting?.graduation_year ?? null,
        },
        ...rest,
      ]);
      uniError = res.error;
    }

    setSaving(false);

    if (error || uniError) {
      toast({
        title: "Kaydedilemedi",
        description: "Eğitim ve mentorluk bilgileriniz kaydedilemedi.",
        variant: "destructive",
      });
      return;
    }

    markDismissed();
    onSaved?.();
    setStep(3);
  };

  const liveCompleteness = profileCompleteness({
    full_name: profile.full_name,
    graduation_year: profile.graduation_year,
    phone: profile.phone,
    avatar_url: avatarUrl || profile.avatar_url,
    city: city || profile.city,
    profession: profession || profile.profession,
    company: company || profile.company,
  });

  const firstName = profile.full_name?.trim().split(/\s+/)[0];

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center justify-between pr-6">
            <Badge variant="secondary" className="gap-1">
              <Sparkles className="h-3 w-3 text-primary" aria-hidden="true" />
              Adım {step} / 3
            </Badge>
            <span className="text-xs text-muted-foreground">
              Profil doluluğu: %{liveCompleteness}
            </span>
          </div>
          <DialogTitle className="text-xl pt-1">
            {step === 1 &&
              (firstName
                ? `Aramıza hoş geldin, ${firstName}!`
                : "EYMeder Mezunlar Ağına Hoş Geldiniz!")}
            {step === 2 && "Üniversite ve Mentorluk"}
            {step === 3 && "Her Şey Hazır!"}
          </DialogTitle>
          <DialogDescription>
            {step === 1 &&
              "Dönem arkadaşlarınızın ve meslektaşlarınızın sizi bulabilmesi için temel bilgilerinizi tamamlayın."}
            {step === 2 &&
              "Üniversite bilginizi ekleyin; isterseniz bilgi ve deneyiminizi mentor olarak paylaşın."}
            {step === 3 &&
              "Profiliniz güncellendi. Şimdi mezunlar ağını keşfetmeye başlayabilirsiniz."}
          </DialogDescription>
        </DialogHeader>

        {step === 1 && (
          <div className="space-y-4 py-2">
            <div className="flex items-center gap-4">
              <Avatar className="h-16 w-16 border">
                <AvatarImage src={avatarUrl} alt={profile.full_name || "Profil fotoğrafı"} />
                <AvatarFallback className="bg-primary/10 text-primary font-semibold text-lg">
                  {(profile.full_name || "Ü").charAt(0).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <div>
                <Label
                  htmlFor="onboarding-avatar"
                  className="inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-1.5 text-sm font-medium hover:bg-muted"
                >
                  {uploadingAvatar ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Camera className="h-4 w-4" aria-hidden="true" />
                  )}
                  {uploadingAvatar ? "Yükleniyor..." : avatarUrl ? "Fotoğrafı Değiştir" : "Fotoğraf Yükle"}
                </Label>
                <input
                  id="onboarding-avatar"
                  type="file"
                  accept={acceptAttribute(AVATAR_UPLOAD)}
                  onChange={handleAvatarChange}
                  disabled={uploadingAvatar}
                  className="sr-only"
                />
                <p className="text-xs text-muted-foreground mt-1">PNG, JPG veya WebP (maks. 2 MB)</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="onboarding-country">Ülke</Label>
                <Combobox
                  id="onboarding-country"
                  value={country}
                  onChange={handleCountryChange}
                  options={COUNTRY_NAMES}
                  placeholder="Ülke seçin"
                  searchPlaceholder="Ülke ara..."
                  disablePortal
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="onboarding-city">Şehir</Label>
                {country === TURKEY ? (
                  <Combobox
                    id="onboarding-city"
                    value={city}
                    onChange={setCity}
                    options={TURKISH_CITIES}
                    placeholder="İl seçin"
                    searchPlaceholder="İl ara..."
                    disablePortal
                  />
                ) : (
                  <Input
                    id="onboarding-city"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Örn: Londra"
                  />
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="onboarding-prof-group">Meslek Grubu</Label>
              <Select
                value={professionGroup || "__none__"}
                onValueChange={(v) => setProfessionGroup(v === "__none__" ? "" : v)}
              >
                <SelectTrigger id="onboarding-prof-group">
                  <SelectValue placeholder="Meslek grubu seçin" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">Seçilmedi</SelectItem>
                  {PROFESSION_GROUPS.map((g) => (
                    <SelectItem key={g} value={g}>
                      {g}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="onboarding-profession">Meslek / Unvan</Label>
                <Input
                  id="onboarding-profession"
                  value={profession}
                  onChange={(e) => setProfession(e.target.value)}
                  placeholder="Örn: Yazılım Mühendisi"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="onboarding-company">Şirket / Kurum</Label>
                <Input
                  id="onboarding-company"
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  placeholder="Örn: ABC Teknoloji"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => handleClose(false)}
              >
                Şimdilik Geç
              </Button>
              <Button type="button" onClick={saveStep1} disabled={saving} className="gap-1.5">
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    Kaydet ve Devam Et
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </>
                )}
              </Button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="onboarding-university">Üniversite</Label>
              <UniversityCombobox
                id="onboarding-university"
                value={university}
                onChange={setUniversity}
                options={TURKISH_UNIVERSITIES}
                disablePortal
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="onboarding-department">Bölüm</Label>
              <Input
                id="onboarding-department"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                placeholder="Örn: Endüstri Mühendisliği"
              />
            </div>

            <div className="rounded-lg border p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <Label htmlFor="onboarding-mentor" className="text-sm font-semibold">
                    Mentor olmak istiyorum
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    Genç mezunlara kariyer veya uzmanlık alanınızda rehberlik edin.
                  </p>
                </div>
                <Switch
                  id="onboarding-mentor"
                  checked={isMentor}
                  onCheckedChange={setIsMentor}
                />
              </div>

              {isMentor && (
                <div className="space-y-3 pt-2 border-t">
                  <div className="space-y-1.5">
                    <Label className="text-xs">Uzmanlık Alanları</Label>
                    <div className="flex flex-wrap gap-1.5">
                      {SUGGESTED_MENTORSHIP_AREAS.map((area) => {
                        const selected = mentorshipAreas.includes(area);
                        return (
                          <button
                            key={area}
                            type="button"
                            onClick={() => toggleSuggestedArea(area)}
                            className={
                              "rounded-full border px-2.5 py-1 text-xs transition-colors " +
                              (selected
                                ? "border-primary bg-primary text-primary-foreground"
                                : "hover:bg-muted")
                            }
                          >
                            {area}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex gap-2 pt-1">
                      <Input
                        value={customArea}
                        onChange={(e) => setCustomArea(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddCustomArea();
                          }
                        }}
                        placeholder="Başka bir alan ekleyin..."
                        className="h-8 text-xs"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleAddCustomArea}
                        className="h-8"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </div>

                    {mentorshipAreas.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {mentorshipAreas.map((area) => (
                          <Badge key={area} variant="secondary" className="gap-1 text-xs">
                            {area}
                            <button
                              type="button"
                              onClick={() =>
                                setMentorshipAreas((prev) => prev.filter((a) => a !== area))
                              }
                              aria-label={`${area} alanını kaldır`}
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="onboarding-mentor-bio" className="text-xs">
                      Kısa Mentor Notu (isteğe bağlı)
                    </Label>
                    <Textarea
                      id="onboarding-mentor-bio"
                      value={mentorBio}
                      onChange={(e) => setMentorBio(e.target.value)}
                      placeholder="Hangi konularda destek verebilirsiniz?"
                      rows={2}
                      className="text-sm"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between pt-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setStep(1)}
                className="gap-1"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Geri
              </Button>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    markDismissed();
                    setStep(3);
                  }}
                >
                  Atla
                </Button>
                <Button type="button" onClick={saveStep2} disabled={saving} className="gap-1.5">
                  {saving ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <>
                      Kaydet ve İlerle
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </>
                  )}
                </Button>
              </div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4 py-2">
            <div className="rounded-xl border bg-emerald-50/70 dark:bg-emerald-950/20 p-4 flex items-center gap-3">
              <CheckCircle2 className="h-6 w-6 text-emerald-600 shrink-0" aria-hidden="true" />
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-sm">
                  Profil doluluğunuz %{liveCompleteness} seviyesinde!
                </p>
                <p className="text-xs text-muted-foreground">
                  Bilgilerinizi istediğiniz zaman Profil sayfasından güncelleyebilirsiniz.
                </p>
              </div>
            </div>

            <div className="grid gap-2.5">
              <Link
                href="/directory"
                onClick={() => handleClose(false)}
                className="flex items-center gap-3 rounded-lg border p-3 hover:bg-muted transition-colors"
              >
                <div className="rounded-lg bg-blue-100 text-blue-600 p-2">
                  <Users className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-sm">Mezun Rehberini Keşfet</p>
                  <p className="text-xs text-muted-foreground">
                    Dönem arkadaşlarınızı ve aynı şehirdeki mezunları bulun
                  </p>
                </div>
                <ArrowRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              </Link>

              <Link
                href="/events"
                onClick={() => handleClose(false)}
                className="flex items-center gap-3 rounded-lg border p-3 hover:bg-muted transition-colors"
              >
                <div className="rounded-lg bg-purple-100 text-purple-600 p-2">
                  <Calendar className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-sm">Yaklaşan Etkinliklere Göz At</p>
                  <p className="text-xs text-muted-foreground">
                    Buluşmalara katılın, QR giriş biletinizi tek tıkla alın
                  </p>
                </div>
                <ArrowRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              </Link>

              <Link
                href={profile.membership_tier === "dernek_uyesi" ? "/brands" : "/fonzip-signup"}
                onClick={() => handleClose(false)}
                className="flex items-center gap-3 rounded-lg border p-3 hover:bg-muted transition-colors"
              >
                <div className="rounded-lg bg-amber-100 text-amber-600 p-2">
                  {profile.membership_tier === "dernek_uyesi" ? (
                    <Tag className="h-5 w-5" aria-hidden="true" />
                  ) : (
                    <Award className="h-5 w-5" aria-hidden="true" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-sm">
                    {profile.membership_tier === "dernek_uyesi"
                      ? "Anlaşmalı Marka İndirimleri"
                      : "Dernek Üyeliği Avantajları"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {profile.membership_tier === "dernek_uyesi"
                      ? "Üyelere özel marka indirim kodlarınızı kullanın"
                      : "Dernek üyesi olarak komitelere, mentorluğa ve marka indirimlerine erişin"}
                  </p>
                </div>
                <ArrowRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              </Link>
            </div>

            <div className="flex justify-end pt-1">
              <Button type="button" onClick={() => handleClose(false)}>
                Tamamla
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

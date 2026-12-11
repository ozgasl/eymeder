import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import { SEO } from "@/components/SEO";
import { Navigation } from "@/components/Navigation";
import { Card, CardContent } from "@/components/ui/card";
import { StatTile } from "@/components/StatTile";
import { Button } from "@/components/ui/button";
import { authService } from "@/services/authService";
import { profileService, type HomeStats, type Profile } from "@/services/profileService";
import { highlightText, type HighlightKey, type HomeHighlights } from "@/lib/homeHighlights";
import { brandService } from "@/services/brandService";
import { useAccessControl } from "@/hooks/useAccessControl";
import { supabase } from "@/integrations/supabase/client";
import { OnboardingWizardDialog } from "@/components/OnboardingWizardDialog";
import { onboardingStorageKey, shouldAutoOpenOnboarding } from "@/lib/onboarding";
import {
  Users,
  Calendar,
  Briefcase,
  Image,
  Newspaper,
  Star,
  UsersRound,
  Award,
  MessageSquare,
  UserPlus,
  Tag,
  ArrowRight,
  ShoppingBag,
  Trophy,
  GraduationCap,
  Image as ImageIcon,
  UserCheck,
  TrendingUp,
  Lock,
  Building2,
  MapPin,
  Globe,
  UserCog
} from "lucide-react";
import { TURKEY } from "@/lib/countries";

export default function Home() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [mounted, setMounted] = useState(false);
  const [homeStats, setHomeStats] = useState<HomeStats | null>(null);
  const [highlights, setHighlights] = useState<HomeHighlights | null>(null);
  const [activeBrandCount, setActiveBrandCount] = useState<number | null>(null);
  const [myProfile, setMyProfile] = useState<Profile | null>(null);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  // Only for the brands tile's "dernek üyelerine özel" hint — /brands enforces
  // the same rule itself.
  const { isDernekUyesi, isStaff, loading: accessLoading } = useAccessControl({ redirectIfUnauthenticated: false });
  const canSeeBrands = isDernekUyesi || isStaff;
  // The directory masks profession group, city and country for everyone but
  // dernek üyesi and staff, so a tile filtering on them would land a mezun_uye
  // on an empty list. Everyone sees the count; only these members can click through.
  const canFilterByMasked = isDernekUyesi || isStaff;
  const maskedLock = !accessLoading && !canFilterByMasked && (
    <p className="mt-0.5 flex items-center gap-1 text-[11px] text-muted-foreground">
      <Lock className="h-3 w-3" aria-hidden="true" />
      Liste dernek üyelerine özel
    </p>
  );
  // Fields the signed-in member hasn't filled in (the stats need them).
  const missingProfileFields = homeStats
    ? [
        !homeStats.university && "üniversite",
        !homeStats.city && "şehir",
        !homeStats.country && "ülke",
      ].filter(Boolean)
    : [];
  const firstName: string | undefined =
    myProfile?.full_name?.trim().split(/\s+/)[0] ||
    user?.user_metadata?.full_name?.trim().split(/\s+/)[0];

  useEffect(() => {
    setMounted(true);
    checkUser();
  }, []);

  const refreshHomeProfileData = () => {
    profileService.getHomeStats().then(({ data }) => setHomeStats(data));
    profileService.getMyProfile().then(({ data }) => {
      if (!data) return;
      setMyProfile(data);
      let dismissed = false;
      try {
        dismissed = Boolean(window.localStorage.getItem(onboardingStorageKey(data.id)));
      } catch {
        dismissed = true;
      }
      if (shouldAutoOpenOnboarding(data, dismissed)) {
        setOnboardingOpen(true);
      }
    });
  };

  useEffect(() => {
    if (!user) {
      setHomeStats(null);
      setHighlights(null);
      setActiveBrandCount(null);
      setMyProfile(null);
      setOnboardingOpen(false);
      return;
    }
    refreshHomeProfileData();
    // Hata (ör. fonksiyon henüz uygulanmamış) satırları gizler, sayfayı bozmaz.
    profileService.getHomeHighlights().then(({ data, error }) => setHighlights(error ? null : data));
    brandService.countActiveBrands().then(({ count }) => setActiveBrandCount(count));
  }, [user]);

  const checkUser = async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      setUser(session?.user || null);
    } catch (e) {
      console.error(e);
    }
  };

  const menuItems = [
    {
      title: "Mezun Store",
      highlightKey: "new_products" as HighlightKey,
      description: "Eyüboğlu logolu ürünler ve hediyelik eşyalar",
      icon: ShoppingBag,
      href: "/store",
      gradient: "from-orange-500 to-red-500",
      iconBg: "bg-orange-50 text-orange-600",
    },
    {
      title: "Üyeler",
      description: "Mezun arkadaşlarınızı bulun",
      icon: Users,
      href: "/directory",
      gradient: "from-blue-500 to-blue-600",
      iconBg: "bg-blue-100 text-blue-600",
    },
    {
      title: "Etkinlikler",
      highlightKey: "upcoming_events" as HighlightKey,
      description: "Yaklaşan etkinlikler",
      icon: Calendar,
      href: "/events",
      gradient: "from-purple-500 to-purple-600",
      iconBg: "bg-purple-100 text-purple-600",
    },
    {
      title: "EYB İK",
      highlightKey: "new_jobs" as HighlightKey,
      description: "Kariyer fırsatları",
      icon: Briefcase,
      href: "/jobs",
      gradient: "from-emerald-500 to-emerald-600",
      iconBg: "bg-emerald-100 text-emerald-600",
    },
    {
      title: "Galeri",
      highlightKey: "new_media" as HighlightKey,
      description: "Fotoğraf ve videolar",
      icon: Image,
      href: "/gallery",
      gradient: "from-pink-500 to-pink-600",
      iconBg: "bg-pink-100 text-pink-600",
    },
    {
      title: "Haberler",
      highlightKey: "new_news" as HighlightKey,
      description: "Güncel haberler",
      icon: Newspaper,
      href: "/news",
      gradient: "from-orange-500 to-orange-600",
      iconBg: "bg-orange-100 text-orange-600",
    },
    {
      title: "Bir Mezun Bir Hikaye",
      highlightKey: "new_testimonials" as HighlightKey,
      description: "İlham verici hikayeler",
      icon: Star,
      href: "/testimonials",
      gradient: "from-yellow-500 to-yellow-600",
      iconBg: "bg-yellow-100 text-yellow-600",
    },
    {
      title: "Gruplar",
      highlightKey: "new_groups" as HighlightKey,
      description: "İlgi alanı grupları",
      icon: UsersRound,
      href: "/groups",
      gradient: "from-indigo-500 to-indigo-600",
      iconBg: "bg-indigo-100 text-indigo-600",
    },
    {
      title: "Mentorluk",
      highlightKey: "mentor_count" as HighlightKey,
      description: "Mentor & Mentee eşleştirme",
      icon: Award,
      href: "/mentorship",
      gradient: "from-teal-500 to-teal-600",
      iconBg: "bg-teal-100 text-teal-600",
    },
    {
      title: "Mesajlar",
      description: "Mesajlarınızı görün",
      icon: MessageSquare,
      href: "/messages",
      gradient: "from-red-500 to-red-600",
      iconBg: "bg-red-100 text-red-600",
    },
    {
      title: "Üyelik",
      description: "Derneğe üye olun",
      icon: UserPlus,
      href: "/fonzip-signup",
      gradient: "from-cyan-500 to-cyan-600",
      iconBg: "bg-cyan-100 text-cyan-600",
    },
    {
      title: "İndirimli Markalar",
      highlightKey: "new_brands" as HighlightKey,
      description: "Anlaşmalı markalardan indirim",
      icon: Tag,
      href: "/brands",
      gradient: "from-emerald-500 to-emerald-600",
      iconBg: "bg-emerald-100 text-emerald-600",
    }
  ];

  if (!mounted) return null;

  return (
    <>
      <SEO title="Eyüboğlu Mezunlar Derneği" />
      <div className="min-h-screen flex flex-col bg-background">
        <Navigation />
        
        <main className="flex-1" role="main">
          {/* Welcome Section */}
          <section className="container py-12 md:py-16" aria-labelledby="welcome-heading">
            <div className="text-center mb-12">
              <h1 id="welcome-heading" className="text-4xl md:text-5xl font-bold tracking-tight mb-4 text-transparent bg-clip-text bg-gradient-to-r from-primary to-accent">
                {firstName ? `Hoş Geldin ${firstName}` : "Hoş Geldiniz"}
              </h1>
              <p className="text-xl text-muted-foreground max-w-2xl mx-auto">
                Eyüboğlu Eğitim Kurumları Mezunlar Derneği
              </p>
              <div className="w-24 h-1 bg-gradient-to-r from-primary to-accent mx-auto mt-6 rounded-full" aria-hidden="true" />
            </div>

            {/* Membership Stats */}
            {user && (homeStats || activeBrandCount) && (
              <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 mb-8" aria-label="Üyelik istatistikleri">
                {homeStats?.cohort_year != null && homeStats.cohort_count != null && (
                  <StatTile
                    href={{ pathname: "/directory", query: { graduationYear: String(homeStats.cohort_year) } }}
                    aria-label={`${homeStats.cohort_year} döneminden ${homeStats.cohort_count} üyeyi görüntüle`}
                    icon={GraduationCap}
                    tone="bg-blue-100 text-blue-600"
                    value={`${homeStats.cohort_count} üye`}
                    label={`${homeStats.cohort_year} döneminden`}
                  />
                )}
                {homeStats?.profession_group && homeStats.profession_group_count != null && (
                  <StatTile
                    href={
                      canFilterByMasked
                        ? { pathname: "/directory", query: { professionGroup: homeStats.profession_group } }
                        : undefined
                    }
                    aria-label={`${homeStats.profession_group} meslek grubundan ${homeStats.profession_group_count} üye`}
                    icon={Briefcase}
                    tone="bg-emerald-100 text-emerald-600"
                    value={`${homeStats.profession_group_count} üye`}
                    label={`${homeStats.profession_group} meslek grubundan`}
                    footer={maskedLock}
                  />
                )}
                {/* A count of 1 is only the member themselves: nothing to show. */}
                {homeStats?.university && (homeStats.university_count ?? 0) >= 2 && (
                  <StatTile
                    href={{ pathname: "/directory", query: { university: homeStats.university } }}
                    aria-label={`${homeStats.university} üniversitesinden ${homeStats.university_count} üyeyi görüntüle`}
                    icon={Building2}
                    tone="bg-violet-100 text-violet-600"
                    value={`${homeStats.university_count} üye`}
                    label={`Aynı üniversiteden: ${homeStats.university}`}
                  />
                )}
                {homeStats?.city && (homeStats.city_count ?? 0) >= 2 && (
                  <StatTile
                    href={
                      canFilterByMasked
                        ? {
                            pathname: "/directory",
                            query: { city: homeStats.city, ...(homeStats.country ? { country: homeStats.country } : {}) },
                          }
                        : undefined
                    }
                    aria-label={`${homeStats.city} şehrinde ${homeStats.city_count} üye`}
                    icon={MapPin}
                    tone="bg-rose-100 text-rose-600"
                    value={`${homeStats.city_count} üye`}
                    label={`Aynı şehirde: ${homeStats.city}`}
                    footer={maskedLock}
                  />
                )}
                {/* Most members live in Türkiye, so "same country" only says something abroad. */}
                {homeStats?.country && homeStats.country !== TURKEY && (homeStats.country_count ?? 0) >= 2 && (
                  <StatTile
                    href={canFilterByMasked ? { pathname: "/directory", query: { country: homeStats.country } } : undefined}
                    aria-label={`${homeStats.country} ülkesinde ${homeStats.country_count} üye`}
                    icon={Globe}
                    tone="bg-sky-100 text-sky-600"
                    value={`${homeStats.country_count} üye`}
                    label={`Aynı ülkede: ${homeStats.country}`}
                    footer={maskedLock}
                  />
                )}
                {missingProfileFields.length > 0 && (
                  <StatTile
                    href="/profile"
                    aria-label={`Profilini tamamla: ${missingProfileFields.join(", ")} bilgisi eksik`}
                    icon={UserCog}
                    tone="bg-slate-100 text-slate-600"
                    value="Profilini tamamla"
                    label={`Eksik: ${missingProfileFields.join(", ")}`}
                  />
                )}
                {homeStats && (
                  <StatTile
                    icon={TrendingUp}
                    tone="bg-cyan-100 text-cyan-600"
                    value={`${homeStats.new_this_week_count} yeni üye`}
                    label="Son 1 haftada katıldı"
                  />
                )}
                {/* Shown to every signed-in member; for a mezun_uye /brands
                    answers with the "Dernek Üyesi Ol" screen. */}
                {activeBrandCount ? (
                  <StatTile
                    href="/brands"
                    aria-label={
                      canSeeBrands
                        ? `Aktif indirim veren ${activeBrandCount} anlaşmalı markayı görüntüle`
                        : `${activeBrandCount} anlaşmalı marka aktif indirim veriyor, dernek üyelerine özel`
                    }
                    icon={Tag}
                    tone="bg-amber-100 text-amber-600"
                    value={`${activeBrandCount} marka`}
                    label="Aktif indirim veriyor"
                    footer={
                      !canSeeBrands && (
                        <p className="mt-0.5 flex items-center gap-1 text-[11px] text-muted-foreground">
                          <Lock className="h-3 w-3" aria-hidden="true" />
                          Dernek üyelerine özel
                        </p>
                      )
                    }
                  />
                ) : null}
              </section>
            )}

            {/* Menu Grid */}
            <nav className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6" aria-label="Platform özellikleri">
              {menuItems.map((item) => {
                const Icon = item.icon;
                const highlight = highlightText(highlights, "highlightKey" in item ? item.highlightKey : undefined);
                return (
                  <Link href={item.href} key={item.title} aria-label={`${item.title}: ${item.description}${highlight ? `. ${highlight}` : ""}`}>
                    <Card className="group h-full overflow-hidden hover:shadow-xl transition-all duration-300 hover:-translate-y-1 border-0 ring-1 ring-border/50 bg-card cursor-pointer focus-within:ring-2 focus-within:ring-primary focus-within:ring-offset-2">
                      {/* Top Gradient Line */}
                      <div className={`h-2 w-full bg-gradient-to-r ${item.gradient}`} aria-hidden="true" />
                      
                      <CardContent className="p-6">
                        <div className="flex items-start gap-4">
                          <div className={`p-4 rounded-2xl ${item.iconBg} transition-transform duration-300 group-hover:scale-110`} aria-hidden="true">
                            <Icon className="h-8 w-8" />
                          </div>
                          <div className="flex-1 space-y-1">
                            <h3 className="font-semibold text-lg tracking-tight group-hover:text-primary transition-colors">
                              {item.title}
                            </h3>
                            <p className="text-sm text-muted-foreground leading-snug">
                              {item.description}
                            </p>
                            {highlight && (
                              <p className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${item.iconBg}`}>
                                {highlight}
                              </p>
                            )}
                          </div>
                        </div>

                        {/* Bottom Animated Line */}
                        <div className={`h-0.5 w-full bg-gradient-to-r ${item.gradient} mt-6 scale-x-0 group-hover:scale-x-100 transition-transform duration-500 origin-left rounded-full`} aria-hidden="true" />
                      </CardContent>
                    </Card>
                  </Link>
                );
              })}
            </nav>

            {/* Call to Action */}
            <section className="mt-16" aria-labelledby="cta-heading">
              <Card className="bg-gradient-to-br from-primary/10 via-background to-accent/10 border-primary/20 overflow-hidden relative">
                {/* Decorative background circles */}
                <div className="absolute top-0 right-0 -mr-16 -mt-16 w-64 h-64 rounded-full bg-primary/5 blur-3xl" aria-hidden="true" />
                <div className="absolute bottom-0 left-0 -ml-16 -mb-16 w-64 h-64 rounded-full bg-accent/5 blur-3xl" aria-hidden="true" />
                
                <CardContent className="p-8 md:p-12 text-center relative z-10">
                  <h2 id="cta-heading" className="text-2xl md:text-3xl font-bold mb-4">Mezunlar Ağına Katılın</h2>
                  <p className="text-muted-foreground max-w-2xl mx-auto mb-8 text-lg">
                    Bağlantılarınızı güçlendirin, kariyer fırsatlarını yakalayın ve dernek etkinliklerinden haberdar olun.
                  </p>
                  <div className="flex flex-col sm:flex-row justify-center gap-4">
                    <Button size="lg" asChild className="rounded-full px-8 shadow-md hover:shadow-lg transition-all hover:-translate-y-0.5 focus:ring-2 focus:ring-primary focus:ring-offset-2">
                      <Link href="/directory" className="flex items-center gap-2">
                        Mezunları Keşfet
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    </Button>
                    <Button size="lg" variant="outline" asChild className="rounded-full px-8 bg-background/50 backdrop-blur-sm border-2 hover:bg-background/80 transition-all hover:-translate-y-0.5 focus:ring-2 focus:ring-primary focus:ring-offset-2">
                      <Link href={user ? "/profile" : "/auth/signup"}>
                        {user ? "Profilini Güncelle" : "Aramıza Katıl"}
                      </Link>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </section>
          </section>
        </main>
        {myProfile && (
          <OnboardingWizardDialog
            open={onboardingOpen}
            onOpenChange={setOnboardingOpen}
            profile={myProfile}
            onSaved={refreshHomeProfileData}
          />
        )}
      </div>
    </>
  );
}
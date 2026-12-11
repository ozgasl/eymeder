import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/router";
import { SEO } from "@/components/SEO";
import { Navigation } from "@/components/Navigation";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { brandService } from "@/services/brandService";
import { brandCodeService } from "@/services/brandCodeService";
import { qrCodeService } from "@/services/qrCodeService";
import { useAccessControl } from "@/hooks/useAccessControl";
import { getBrandMapsLink } from "@/lib/brandLocation";
import { ExternalLink, Tag, QrCode, Loader2, Instagram, Twitter, MapPin, Search } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { getSocialHandle } from "@/lib/socialLinks";
import { safeHttpUrl } from "@/lib/safeUrl";
import { isCodeUsable } from "@/lib/discountCode";
import { BrandDiscountCodes, type BrandCode, type MemberCodeUsage } from "@/components/BrandDiscountCodes";
import { AccessRestricted } from "@/components/AccessRestricted";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const trLower = (s: string | null | undefined) => (s ?? "").toLocaleLowerCase("tr-TR");

export default function BrandsPage() {
  const router = useRouter();
  // The whole page is a dues-linked perk (user decision, 2026-10-01): a
  // mezun_uye gets the "become a member" screen instead of the brand list.
  // Staff keep access to the list since they manage the brands. This is a UI
  // gate — `brands` itself stays readable to every signed-in user; the codes
  // are what RLS actually protects.
  const { loading: accessLoading, isDernekUyesi, isStaff } = useAccessControl();
  const canSeeBrands = isDernekUyesi || isStaff;
  const [brands, setBrands] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [codesByBrand, setCodesByBrand] = useState<Record<string, BrandCode[]>>({});
  const [myUsages, setMyUsages] = useState<Record<string, MemberCodeUsage>>({});
  const [myUseCounts, setMyUseCounts] = useState<Record<string, number>>({});
  const [myQR, setMyQR] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showQR, setShowQR] = useState(false);

  useEffect(() => {
    if (canSeeBrands) loadBrands();
  }, [canSeeBrands]);

  // The QR code and discount codes are the perk itself, so a staff member who
  // isn't a dernek_uyesi sees the brand list but not these.
  useEffect(() => {
    if (isDernekUyesi) {
      loadMyQR();
      loadCodes();
    }
  }, [isDernekUyesi]);

  const loadBrands = async () => {
    const { data, error } = await brandService.getBrands();
    // Without this, a failed query (e.g. a column the select joins on is
    // missing) is indistinguishable from "no partner brands yet".
    if (error) {
      console.error("loadBrands failed:", error);
      setLoadError(error.message);
    }
    setBrands(data ?? []);
    setLoading(false);
  };

  const loadMyQR = async () => {
    const { data } = await qrCodeService.getMyQRCode();
    if (data) setMyQR(data);
  };

  // Codes are readable only by dernek_uyesi members and staff (RLS), so for
  // anyone else this simply comes back empty rather than failing.
  const loadCodes = async () => {
    const [{ data: codes }, { data: usages }, { data: useCounts }] = await Promise.all([
      brandCodeService.getCodes(),
      brandCodeService.getMyUsages(),
      brandCodeService.getMyRedemptionCounts(),
    ]);

    const grouped: Record<string, BrandCode[]> = {};
    for (const code of (codes ?? []) as Array<BrandCode & { brand_id: string }>) {
      if (!isCodeUsable(code)) continue;
      (grouped[code.brand_id] ??= []).push(code);
    }
    setCodesByBrand(grouped);

    setMyUsages(
      Object.fromEntries(((usages ?? []) as MemberCodeUsage[]).map((usage) => [usage.brand_code_id, usage])),
    );
    setMyUseCounts(useCounts ?? {});
  };

  const categories = useMemo(
    () =>
      Array.from(new Set(brands.map((b) => b.category).filter(Boolean) as string[])).sort((a, b) =>
        a.localeCompare(b, "tr")
      ),
    [brands]
  );

  const filteredBrands = useMemo(() => {
    const needle = trLower(searchQuery).trim();
    return brands.filter((brand) => {
      const matchesSearch =
        !needle ||
        trLower(brand.name).includes(needle) ||
        trLower(brand.description).includes(needle) ||
        trLower(brand.discount_info).includes(needle) ||
        trLower(brand.address).includes(needle) ||
        trLower(brand.category).includes(needle);
      const matchesCategory = categoryFilter === "all" || brand.category === categoryFilter;
      return matchesSearch && matchesCategory;
    });
  }, [brands, searchQuery, categoryFilter]);

  const categoryColors: Record<string, string> = {
    "Yeme-İçme": "bg-orange-100 text-orange-800 border-orange-200",
    "Giyim": "bg-purple-100 text-purple-800 border-purple-200",
    "Teknoloji": "bg-blue-100 text-blue-800 border-blue-200",
    "Sağlık": "bg-green-100 text-green-800 border-green-200",
    "Eğitim": "bg-yellow-100 text-yellow-800 border-yellow-200",
    "Diğer": "bg-gray-100 text-gray-800 border-gray-200",
  };

  if (!accessLoading && !canSeeBrands) {
    return (
      <>
        <SEO title="İndirimli Markalar - Eyüboğlu Mezunlar Derneği" />
        <div className="min-h-screen bg-background">
          <Navigation />
          <AccessRestricted featureName="İndirimli markalar" />
        </div>
      </>
    );
  }

  if (accessLoading || loading) {
    return (
      <>
        <SEO title="İndirimli Markalar - Eyüboğlu Mezunlar Derneği" />
        <div className="min-h-screen bg-background">
          <Navigation />
          <main className="container py-8">
            <div className="flex items-center justify-center h-64">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
          </main>
        </div>
      </>
    );
  }

  return (
    <>
      <SEO title="İndirimli Markalar - Eyüboğlu Mezunlar Derneği" />
      <div className="min-h-screen bg-background">
        <Navigation />
        <main className="container py-8">
          <div className="max-w-7xl mx-auto">
            {/* Header */}
            <div className="mb-8">
              <div className="flex items-center justify-between flex-wrap gap-4">
                <div>
                  <h1 className="text-4xl font-bold mb-2">İndirimli Markalar</h1>
                  <p className="text-muted-foreground">
                    Eyüboğlu mezunlarına özel indirimler ve avantajlar
                  </p>
                </div>
                {isDernekUyesi && myQR && (
                  <Button onClick={() => setShowQR(true)} size="lg" className="gap-2">
                    <QrCode className="h-5 w-5" />
                    QR Kodumu Göster
                  </Button>
                )}
              </div>
            </div>

            {/* Info Card */}
            {isDernekUyesi && myQR && (
              <Card className="mb-6 bg-gradient-to-r from-primary/10 via-accent/10 to-primary/10 border-primary/20">
                <CardContent className="pt-6">
                  <div className="flex items-start gap-4">
                    <div className="bg-primary/10 p-3 rounded-full">
                      <Tag className="h-6 w-6 text-primary" />
                    </div>
                    <div>
                      <h3 className="font-semibold mb-2">Nasıl İndirim Alırım?</h3>
                      <p className="text-sm text-muted-foreground mb-2">
                        Markanın kartındaki indirim kodunu kasada söyleyin; kodu olmayan markalarda
                        QR kodunuzu göstererek indirimden yararlanın.
                      </p>
                      <p className="text-xs text-muted-foreground">
                        <strong>QR Kodunuz:</strong> {myQR.qr_code}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Search & Category Filters */}
            {brands.length > 0 && (
              <div className="mb-6 flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  <Input
                    placeholder="Marka, indirim, kategori veya konum ara..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-9"
                  />
                </div>
                {categories.length > 0 && (
                  <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                    <SelectTrigger className="w-full sm:w-[220px]" aria-label="Kategoriye göre filtrele">
                      <SelectValue placeholder="Tüm kategoriler" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Tüm kategoriler ({brands.length})</SelectItem>
                      {categories.map((cat) => (
                        <SelectItem key={cat} value={cat}>
                          {cat}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>
            )}

            {/* Brands Grid */}
            {brands.length === 0 ? (
              <Card>
                <CardContent className="py-12 text-center">
                  <Tag className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
                  {loadError ? (
                    <>
                      <h3 className="font-semibold mb-2">Markalar Yüklenemedi</h3>
                      <p className="text-sm text-muted-foreground">
                        Bir sorun oluştu, lütfen sayfayı yenileyin. Sürerse bize bildirin.
                      </p>
                    </>
                  ) : (
                    <>
                      <h3 className="font-semibold mb-2">Henüz Anlaşmalı Marka Yok</h3>
                      <p className="text-sm text-muted-foreground">
                        Yakında mezunlarımıza özel indirimler eklenecek!
                      </p>
                    </>
                  )}
                </CardContent>
              </Card>
            ) : filteredBrands.length === 0 ? (
              <Card>
                <CardContent className="py-12 text-center space-y-3">
                  <Tag className="h-10 w-10 mx-auto text-muted-foreground" />
                  <p className="text-muted-foreground">Aramanıza uygun anlaşmalı marka bulunamadı.</p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSearchQuery("");
                      setCategoryFilter("all");
                    }}
                  >
                    Filtreleri Temizle
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredBrands.map((brand) => (
                  <Card key={brand.id} className="hover:shadow-lg transition-all duration-300 overflow-hidden group">
                    {/* Brand Logo */}
                    {brand.logo_url && (
                      <div className="h-48 bg-gradient-to-br from-gray-50 to-gray-100 flex items-center justify-center p-6">
                        <img
                          src={brand.logo_url}
                          alt={brand.name}
                          loading="lazy"
                          className="max-h-full max-w-full object-contain"
                        />
                      </div>
                    )}
                    
                    <CardHeader>
                      <div className="flex items-start justify-between gap-2">
                        <CardTitle className="text-xl">{brand.name}</CardTitle>
                        {brand.category && (
                          <Badge
                            variant="outline"
                            className={categoryColors[brand.category] || categoryColors["Diğer"]}
                          >
                            {brand.category}
                          </Badge>
                        )}
                      </div>
                      {brand.description && (
                        <CardDescription>{brand.description}</CardDescription>
                      )}
                      {(safeHttpUrl(brand.instagram_url) || safeHttpUrl(brand.twitter_url)) && (
                        <div className="flex items-center gap-3 pt-1">
                          {safeHttpUrl(brand.instagram_url) && (
                            <a href={safeHttpUrl(brand.instagram_url)!} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground hover:underline">
                              <Instagram className="h-4 w-4" /> @{getSocialHandle(brand.instagram_url)}
                            </a>
                          )}
                          {safeHttpUrl(brand.twitter_url) && (
                            <a href={safeHttpUrl(brand.twitter_url)!} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground hover:underline">
                              <Twitter className="h-4 w-4" /> @{getSocialHandle(brand.twitter_url)}
                            </a>
                          )}
                        </div>
                      )}
                    </CardHeader>

                    <CardContent className="space-y-4">
                      {/* Discount Info */}
                      <div className="bg-gradient-to-r from-green-50 to-emerald-50 border border-green-200 rounded-lg p-4">
                        <div className="flex items-start gap-2">
                          <Tag className="h-5 w-5 text-green-600 mt-0.5" />
                          <div>
                            <p className="font-semibold text-green-900 text-sm mb-1">
                              Mezun İndirimi
                            </p>
                            <p className="text-sm text-green-700">
                              {brand.discount_info}
                            </p>
                          </div>
                        </div>
                      </div>

                      {isDernekUyesi && (
                        <BrandDiscountCodes
                          codes={codesByBrand[brand.id] ?? []}
                          usages={myUsages}
                          useCounts={myUseCounts}
                          onIssued={loadCodes}
                        />
                      )}

                      {brand.connected_member?.full_name && (
                        <p className="text-xs text-muted-foreground">
                          Bağlantılı mezun: <span className="font-medium">{brand.connected_member.full_name}</span>
                        </p>
                      )}

                      {getBrandMapsLink(brand) && (
                        <a
                          href={getBrandMapsLink(brand)!}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-start gap-2 text-sm text-muted-foreground hover:text-foreground hover:underline"
                        >
                          <MapPin className="h-4 w-4 mt-0.5 shrink-0" />
                          <span>{brand.address || "Haritada göster"}</span>
                        </a>
                      )}

                      {/* Website Link */}
                      {safeHttpUrl(brand.website_url) && (
                        <Button
                          variant="outline"
                          className="w-full gap-2"
                          asChild
                        >
                          <a
                            href={safeHttpUrl(brand.website_url)!}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Web Sitesine Git
                            <ExternalLink className="h-4 w-4" />
                          </a>
                        </Button>
                      )}
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </div>
        </main>

        {/* QR Code Dialog */}
        {myQR && (
          <Dialog open={showQR} onOpenChange={setShowQR}>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>QR Kodunuz</DialogTitle>
                <DialogDescription>
                  Bu kodu anlaşmalı markalarda göstererek indirim alın
                </DialogDescription>
              </DialogHeader>
              <div className="flex flex-col items-center gap-4 py-4">
                {/* QR Code Display */}
                <div className="bg-white p-6 rounded-lg border-4 border-primary">
                  <div className="text-center space-y-4">
                    <QRCodeSVG value={myQR.qr_code} size={160} className="mx-auto" />
                    <div>
                      <p className="font-mono text-2xl font-bold text-primary">
                        {myQR.qr_code}
                      </p>
                      <p className="text-xs text-muted-foreground mt-2">
                        Eyüboğlu Mezunlar Derneği Üye QR Kodu
                      </p>
                    </div>
                  </div>
                </div>
                <p className="text-sm text-center text-muted-foreground">
                  QR kodunuzu screenshot alarak kaydedebilir veya mağazalarda telefonunuzdan gösterebilirsiniz.
                </p>
              </div>
            </DialogContent>
          </Dialog>
        )}
      </div>
    </>
  );
}
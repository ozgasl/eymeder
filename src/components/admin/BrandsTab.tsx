import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { TabsContent } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { brandService } from "@/services/brandService";
import { BrandCodesManager } from "@/components/admin/BrandCodesManager";
import { LogoUploadField } from "@/components/admin/LogoUploadField";
import { buildSocialUrl, getSocialHandle } from "@/lib/socialLinks";
import { safeHttpUrl } from "@/lib/safeUrl";
import { Plus, Trash2, Eye, EyeOff, Save, X, Edit2, Instagram, Twitter, MapPin } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { getBrandMapsLink } from "@/lib/brandLocation";


interface BrandsTabProps {
  brands: any[];
  users: any[];
  loadBrands: () => Promise<void> | void;
}

export function BrandsTab({ brands, users, loadBrands }: BrandsTabProps) {
  const { toast } = useToast();
  const [editingBrand, setEditingBrand] = useState<any>(null);
  const [newBrand, setNewBrand] = useState({
    name: "",
    category: "Diğer",
    description: "",
    discount_info: "",
    logo_url: "",
    website_url: "",
    instagram_url: "",
    twitter_url: "",
    address: "",
    maps_url: "",
    connected_member_id: "",
    is_active: true,
    display_order: 0,
  });
  const handleCreateBrand = async () => {
    if (!newBrand.name || !newBrand.discount_info) {
      toast({ title: "Hata", description: "Marka adı ve indirim bilgisi gerekli", variant: "destructive" });
      return;
    }

    const { error } = await brandService.createBrand({
      ...newBrand,
      instagram_url: newBrand.instagram_url ? buildSocialUrl("instagram", newBrand.instagram_url) : null,
      twitter_url: newBrand.twitter_url ? buildSocialUrl("twitter", newBrand.twitter_url) : null,
      address: newBrand.address.trim() || null,
      maps_url: newBrand.maps_url.trim() || null,
      connected_member_id: newBrand.connected_member_id || null,
    });
    if (!error) {
      toast({ title: "Marka eklendi" });
      setNewBrand({
        name: "", category: "Diğer", description: "", discount_info: "",
        logo_url: "", website_url: "", instagram_url: "", twitter_url: "", address: "", maps_url: "", connected_member_id: "",
        is_active: true, display_order: 0,
      });
      loadBrands();
    } else {
      toast({ title: "Hata", description: error.message, variant: "destructive" });
    }
  };

  const handleUpdateBrand = async () => {
    if (!editingBrand) return;
    // Captured before the write: if the logo changed, the file it replaced is
    // deleted only AFTER the row stops pointing at it, so a failed save (or a
    // cancelled edit) never leaves a brand showing a missing image.
    const previousLogoUrl = brands.find((brand) => brand.id === editingBrand.id)?.logo_url as
      | string
      | null
      | undefined;
    const { connected_member, ...editableFields } = editingBrand;
    const { error } = await brandService.updateBrand(editingBrand.id, {
      ...editableFields,
      instagram_url: editingBrand.instagram_url ? buildSocialUrl("instagram", editingBrand.instagram_url) : null,
      twitter_url: editingBrand.twitter_url ? buildSocialUrl("twitter", editingBrand.twitter_url) : null,
      address: editingBrand.address?.trim() || null,
      maps_url: editingBrand.maps_url?.trim() || null,
      connected_member_id: editingBrand.connected_member_id || null,
    });
    if (!error) {
      if (previousLogoUrl && previousLogoUrl !== editingBrand.logo_url) {
        await brandService.deleteLogo(previousLogoUrl);
      }
      toast({ title: "Marka güncellendi" });
      setEditingBrand(null);
      loadBrands();
    } else {
      toast({ title: "Hata", description: error.message, variant: "destructive" });
    }
  };

  const handleDeleteBrand = async (id: string) => {
    if (!confirm("Bu markayı silmek istediğinizden emin misiniz?")) return;
    const logoUrl = brands.find((brand) => brand.id === id)?.logo_url as string | null | undefined;
    const { error } = await brandService.deleteBrand(id);
    if (!error) {
      // Only ever removes a file from our own bucket (see deleteLogo).
      await brandService.deleteLogo(logoUrl);
      toast({ title: "Marka silindi" });
      loadBrands();
    } else {
      toast({ title: "Hata", description: error.message, variant: "destructive" });
    }
  };

  const handleToggleBrand = async (id: string, isActive: boolean) => {
    const { error } = await brandService.toggleBrandStatus(id, isActive);
    if (!error) {
      toast({ title: isActive ? "Marka aktif edildi" : "Marka pasif edildi" });
      loadBrands();
    } else {
      toast({ title: "Hata", description: error.message, variant: "destructive" });
    }
  };
  return (
      <TabsContent value="brands" className="space-y-6 mt-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Plus className="h-5 w-5" /> Yeni Marka Ekle</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Mezunlara indirim veren bir firmayı buraya ekleyin. İndirim bilgisini
              &quot;%15 indirim&quot; gibi oranı belirtecek şekilde yazın: aşağıdaki kod üretici
              oranı bu alandan okuyor. Sosyal medya alanlarına sadece kullanıcı adını yazın
              (@ veya tam adres gerekmez). Bağlantılı Mezun, indirimi sağlayan ya da aracı olan
              üyeyi işaretlemek için; adı marka kartında görünür. Marka eklendikten sonra
              indirim kodunu sayfanın altındaki &quot;Yeni İndirim Kodu&quot; bölümünden tanımlayın.
              Logoyu ya dosya olarak yükleyin ya da markanın kendi sitesindeki adresi yapıştırın;
              logo değiştirildiğinde eskisi kayıt güncellendikten sonra silinir.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Marka Adı *</Label>
                <Input value={newBrand.name} onChange={(e) => setNewBrand({ ...newBrand, name: e.target.value })} placeholder="Örn: Starbucks" />
              </div>
              <div className="space-y-2">
                <Label>Kategori</Label>
                <Select value={newBrand.category} onValueChange={(val) => setNewBrand({ ...newBrand, category: val })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Yeme-İçme">Yeme-İçme</SelectItem>
                    <SelectItem value="Giyim">Giyim</SelectItem>
                    <SelectItem value="Teknoloji">Teknoloji</SelectItem>
                    <SelectItem value="Sağlık">Sağlık</SelectItem>
                    <SelectItem value="Eğitim">Eğitim</SelectItem>
                    <SelectItem value="Diğer">Diğer</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <Label>Açıklama</Label>
              <Textarea value={newBrand.description} onChange={(e) => setNewBrand({ ...newBrand, description: e.target.value })} rows={2} />
            </div>
            <div className="space-y-2">
              <Label>İndirim Bilgisi *</Label>
              <Input value={newBrand.discount_info} onChange={(e) => setNewBrand({ ...newBrand, discount_info: e.target.value })} placeholder="Örn: %15 indirim" />
            </div>
            <LogoUploadField
              value={newBrand.logo_url}
              onChange={(url) => setNewBrand({ ...newBrand, logo_url: url })}
              brandName={newBrand.name}
            />
            <div className="space-y-2">
              <Label>Website URL</Label>
              <Input value={newBrand.website_url} onChange={(e) => setNewBrand({ ...newBrand, website_url: e.target.value })} />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="flex items-center gap-2"><Instagram className="h-4 w-4" /> Instagram</Label>
                <Input value={newBrand.instagram_url} onChange={(e) => setNewBrand({ ...newBrand, instagram_url: e.target.value })} placeholder="kullaniciadi" />
              </div>
              <div className="space-y-2">
                <Label className="flex items-center gap-2"><Twitter className="h-4 w-4" /> X (Twitter)</Label>
                <Input value={newBrand.twitter_url} onChange={(e) => setNewBrand({ ...newBrand, twitter_url: e.target.value })} placeholder="kullaniciadi" />
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="flex items-center gap-2"><MapPin className="h-4 w-4" /> Adres</Label>
                <Input value={newBrand.address} onChange={(e) => setNewBrand({ ...newBrand, address: e.target.value })} placeholder="Mahalle, cadde, ilçe/il" />
              </div>
              <div className="space-y-2">
                <Label>Google Haritalar Bağlantısı</Label>
                <Input value={newBrand.maps_url} onChange={(e) => setNewBrand({ ...newBrand, maps_url: e.target.value })} placeholder="Haritalar > Paylaş > bağlantıyı yapıştır (opsiyonel)" />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Bağlantılı Mezun</Label>
              <Select value={newBrand.connected_member_id || "none"} onValueChange={(val) => setNewBrand({ ...newBrand, connected_member_id: val === "none" ? "" : val })}>
                <SelectTrigger><SelectValue placeholder="Seçin" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Yok</SelectItem>
                  {[...users].sort((a, b) => (a.full_name || "").localeCompare(b.full_name || "", "tr")).map((u) => (
                    <SelectItem key={u.id} value={u.id}>{u.full_name || u.email}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button onClick={handleCreateBrand} className="w-full"><Plus className="h-4 w-4 mr-2" /> Marka Ekle</Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Mevcut Markalar ({brands.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Göz ikonu markayı pasif eder: pasif marka üye sayfasında hiç görünmez, ama
              kodları ve kullanım kayıtları korunur — bir anlaşmayı geçici olarak durdurmak
              için bunu kullanın. Kalem ikonu bilgileri düzenler. Çöp kutusu markayı kalıcı
              olarak siler ve markanın TÜM indirim kodlarını, kullanım kayıtlarıyla birlikte
              götürür; bu yüzden silmek yerine pasif etmeyi tercih edin.
            </p>
            {brands.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">Henüz marka eklenmemiş</p>
            ) : (
              <div className="space-y-4">
                {brands.map((brand) => (
                  <Card key={brand.id}>
                    <CardContent className="pt-6">
                      {editingBrand?.id === brand.id ? (
                        <div className="space-y-4">
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <Input value={editingBrand.name} onChange={(e) => setEditingBrand({ ...editingBrand, name: e.target.value })} />
                            <Select value={editingBrand.category} onValueChange={(val) => setEditingBrand({ ...editingBrand, category: val })}>
                              <SelectTrigger><SelectValue /></SelectTrigger>
                              <SelectContent>
                                <SelectItem value="Yeme-İçme">Yeme-İçme</SelectItem>
                                <SelectItem value="Giyim">Giyim</SelectItem>
                                <SelectItem value="Teknoloji">Teknoloji</SelectItem>
                                <SelectItem value="Sağlık">Sağlık</SelectItem>
                                <SelectItem value="Eğitim">Eğitim</SelectItem>
                                <SelectItem value="Diğer">Diğer</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <Textarea value={editingBrand.description || ""} onChange={(e) => setEditingBrand({ ...editingBrand, description: e.target.value })} rows={2} />
                          <Input value={editingBrand.discount_info} onChange={(e) => setEditingBrand({ ...editingBrand, discount_info: e.target.value })} />
                          <LogoUploadField
                            value={editingBrand.logo_url || ""}
                            onChange={(url) => setEditingBrand({ ...editingBrand, logo_url: url })}
                            brandName={editingBrand.name || ""}
                          />
                          <Input value={editingBrand.website_url || ""} onChange={(e) => setEditingBrand({ ...editingBrand, website_url: e.target.value })} placeholder="Website URL" />
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <Input value={editingBrand.instagram_url || ""} onChange={(e) => setEditingBrand({ ...editingBrand, instagram_url: e.target.value })} placeholder="Instagram kullanıcı adı" />
                            <Input value={editingBrand.twitter_url || ""} onChange={(e) => setEditingBrand({ ...editingBrand, twitter_url: e.target.value })} placeholder="X kullanıcı adı" />
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <Input value={editingBrand.address || ""} onChange={(e) => setEditingBrand({ ...editingBrand, address: e.target.value })} placeholder="Adres" />
                            <Input value={editingBrand.maps_url || ""} onChange={(e) => setEditingBrand({ ...editingBrand, maps_url: e.target.value })} placeholder="Google Haritalar bağlantısı (opsiyonel)" />
                          </div>
                          <Select value={editingBrand.connected_member_id || "none"} onValueChange={(val) => setEditingBrand({ ...editingBrand, connected_member_id: val === "none" ? "" : val })}>
                            <SelectTrigger><SelectValue placeholder="Bağlantılı mezun seçin" /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="none">Yok</SelectItem>
                              {[...users].sort((a, b) => (a.full_name || "").localeCompare(b.full_name || "", "tr")).map((u) => (
                                <SelectItem key={u.id} value={u.id}>{u.full_name || u.email}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <div className="flex gap-2">
                            <Button onClick={handleUpdateBrand} size="sm"><Save className="h-4 w-4 mr-2" /> Kaydet</Button>
                            <Button onClick={() => setEditingBrand(null)} size="sm" variant="outline"><X className="h-4 w-4 mr-2" /> İptal</Button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-start justify-between gap-4">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-3 mb-2">
                              <h3 className="font-semibold text-lg">{brand.name}</h3>
                              <Badge variant="outline">{brand.category}</Badge>
                              {!brand.is_active && <Badge variant="secondary">Pasif</Badge>}
                            </div>
                            {brand.description && <p className="text-sm text-muted-foreground mb-2">{brand.description}</p>}
                            <p className="text-sm font-medium text-green-600">{brand.discount_info}</p>
                            <div className="flex flex-wrap items-center gap-3 mt-2 text-sm text-muted-foreground">
                              {safeHttpUrl(brand.instagram_url) && (
                                <a href={safeHttpUrl(brand.instagram_url)!} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 hover:underline">
                                  <Instagram className="h-3.5 w-3.5" /> @{getSocialHandle(brand.instagram_url)}
                                </a>
                              )}
                              {safeHttpUrl(brand.twitter_url) && (
                                <a href={safeHttpUrl(brand.twitter_url)!} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 hover:underline">
                                  <Twitter className="h-3.5 w-3.5" /> @{getSocialHandle(brand.twitter_url)}
                                </a>
                              )}
                              {getBrandMapsLink(brand) && (
                                <a href={getBrandMapsLink(brand)!} target="_blank" rel="noreferrer" className="flex items-center gap-1 hover:underline">
                                  <MapPin className="h-3.5 w-3.5" /> {brand.address || "Konum"}
                                </a>
                              )}
                              {brand.connected_member?.full_name && (
                                <span>Bağlantılı mezun: {brand.connected_member.full_name}</span>
                              )}
                            </div>
                          </div>
                          <div className="flex gap-2">
                            <Button size="sm" variant="outline" onClick={() => handleToggleBrand(brand.id, !brand.is_active)}>
                              {brand.is_active ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                            </Button>
                            <Button size="sm" variant="outline" onClick={() => setEditingBrand({
                              ...brand,
                              instagram_url: getSocialHandle(brand.instagram_url),
                              twitter_url: getSocialHandle(brand.twitter_url),
                              connected_member_id: brand.connected_member_id || "",
                            })}><Edit2 className="h-4 w-4" /></Button>
                            <Button size="sm" variant="destructive" onClick={() => handleDeleteBrand(brand.id)}><Trash2 className="h-4 w-4" /></Button>
                          </div>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <BrandCodesManager brands={brands} />
      </TabsContent>
  );
}

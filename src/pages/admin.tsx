import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import Head from "next/head";
import { SEO } from "@/components/SEO";
import { Navigation } from "@/components/Navigation";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { profileService } from "@/services/profileService";
import { productService } from "@/services/productService";
import { orderService } from "@/services/orderService";
import { authService } from "@/services/authService";
import { brandService } from "@/services/brandService";
import { BrandCodesManager } from "@/components/admin/BrandCodesManager";
import { LogoUploadField } from "@/components/admin/LogoUploadField";
import { FonzipProbeCard } from "@/components/admin/FonzipProbeCard";
import { FonzipLocationSyncCard } from "@/components/admin/FonzipLocationSyncCard";
import { FonzipNameCheckCard } from "@/components/admin/FonzipNameCheckCard";
import { AdminContentTab } from "@/components/admin/AdminContentTab";
import { CommitteesAdminTab } from "@/components/admin/CommitteesAdminTab";
import { supabase } from "@/integrations/supabase/client";
import { buildSocialUrl, getSocialHandle } from "@/lib/socialLinks";
import { safeHttpUrl } from "@/lib/safeUrl";
import { downloadCsv } from "@/lib/csvExport";
import { computeMemberStats, memberCsvRows, MEMBER_CSV_HEADERS } from "@/lib/memberStats";
import { StatTile } from "@/components/StatTile";
import { 
  Users, 
  Calendar, 
  Briefcase, 
  Newspaper, 
  ShieldCheck, 
  Loader2, 
  UserPlus,
  Package,
  ShoppingCart,
  Plus,
  Edit,
  Trash2,
  Eye,
  EyeOff,
  Save,
  X,
  Edit2,
  Shield,
  Tag,
  RefreshCw,
  Instagram,
  Twitter,
  MapPin,
  Star,
  Search,
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
  Network,
  Download,
  UserCheck,
  TrendingUp,
  ClipboardCheck
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { getBrandMapsLink } from "@/lib/brandLocation";
import { getDisplayFonzipTags } from "@/lib/fonzipTags";
import {
  DEFAULT_USER_FILTERS,
  USER_FILTER_TAGS,
  matchesUserFilters,
  sortUsers,
  type SortDirection,
  type UserSortKey,
} from "@/lib/adminUserTable";
import {
  PRODUCT_CATEGORIES,
  PRODUCT_SIZES,
  categoryUsesGraduationYear,
  categoryUsesSizes,
  totalStock,
} from "@/lib/productOptions";
import { ProductImageField } from "@/components/admin/ProductImageField";
import { ProductSizeStockEditor, type SizeStockMap } from "@/components/admin/ProductSizeStockEditor";

/** "S: 4 · M: 10" — the sizes a clothing product is sold in, in size order. */
function sizeSummary(variants: { size: string; stock_quantity: number }[] | null | undefined): string {
  return PRODUCT_SIZES.map((size) => ({ size, v: (variants ?? []).find((x) => x.size === size) }))
    .filter((x) => x.v)
    .map((x) => `${x.size}: ${x.v!.stock_quantity}`)
    .join(" · ");
}

export default function AdminPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<string>("users");
  
  // States
  const [users, setUsers] = useState<any[]>([]);
  const [brands, setBrands] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);

  // Loading states
  const [loading, setLoading] = useState(true);
  const [recheckingUserId, setRecheckingUserId] = useState<string | null>(null);
  const [userFilters, setUserFilters] = useState(DEFAULT_USER_FILTERS);
  const [userSort, setUserSort] = useState<{ key: UserSortKey; direction: SortDirection }>({
    key: "created_at",
    direction: "desc",
  });

  const isUserFilterActive = JSON.stringify(userFilters) !== JSON.stringify(DEFAULT_USER_FILTERS);
  const visibleUsers = sortUsers(
    users.filter((u) => matchesUserFilters(u, userFilters)),
    userSort.key,
    userSort.direction
  );
  const memberStats = computeMemberStats(users, orders);

  const toggleUserSort = (key: UserSortKey) =>
    setUserSort((prev) =>
      prev.key === key ? { key, direction: prev.direction === "asc" ? "desc" : "asc" } : { key, direction: "asc" }
    );

  const renderSortableHead = (label: string, key: UserSortKey) => {
    const Icon = userSort.key !== key ? ArrowUpDown : userSort.direction === "asc" ? ArrowUp : ArrowDown;
    return (
      <TableHead>
        <button
          type="button"
          onClick={() => toggleUserSort(key)}
          className="inline-flex items-center gap-1 hover:text-foreground"
        >
          {label}
          <Icon className={`h-3.5 w-3.5 ${userSort.key === key ? "" : "opacity-40"}`} />
        </button>
      </TableHead>
    );
  };

  // Form states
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

  // Product form
  const [productDialogOpen, setProductDialogOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<any>(null);
  const [productName, setProductName] = useState("");
  const [productDescription, setProductDescription] = useState("");
  const [productPrice, setProductPrice] = useState("");
  const [productStock, setProductStock] = useState("");
  const [productSizeStock, setProductSizeStock] = useState<SizeStockMap>({});
  const [productImageUrl, setProductImageUrl] = useState("");
  const [productCategory, setProductCategory] = useState("");
  const [productIsActive, setProductIsActive] = useState(true);

  useEffect(() => {
    checkAdminAccess();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const checkAdminAccess = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) {
      router.push("/auth/login");
      return;
    }

    const { data: role, error: roleError } = await supabase
      .from("roles")
      .select("*")
      .eq("user_id", session.user.id)
      .maybeSingle();

    if (roleError) {
      console.error("Rol kontrolü başarısız:", roleError);
      toast({ title: "Hata", description: "Rol bilgisi alınamadı, lütfen daha sonra tekrar deneyin.", variant: "destructive" });
      router.push("/");
      return;
    }

    if (!role || (role.role !== "admin" && role.role !== "moderator")) {
      toast({ title: "Erişim Reddedildi", description: "Bu sayfayı görüntüleme yetkiniz yok.", variant: "destructive" });
      router.push("/");
      return;
    }

    loadData();
  };

  const loadData = async () => {
    await Promise.all([loadUsers(), loadBrands(), loadProducts(), loadOrders()]);
    setLoading(false);
  };

  const loadUsers = async () => {
    const { data: profiles } = await profileService.getAllProfiles();
    
    if (profiles) {
      // Load roles for all users
      const { data: rolesData } = await supabase
        .from("roles")
        .select("*");

      const usersWithRoles = profiles.map((profile: any) => {
        const userRole = rolesData?.find(r => r.user_id === profile.id);
        return {
          ...profile,
          role: userRole?.role || "member",
          is_admin: userRole?.role === "admin",
          is_moderator: userRole?.role === "moderator"
        };
      });

      setUsers(usersWithRoles);
    }
  };

  const loadBrands = async () => {
    const { data, error } = await brandService.getAllBrands();
    // An empty list and a failed query look identical once the error is
    // dropped: a missing column on `brands` fails the whole select (it joins
    // profiles over connected_member_id), and the panel then just showed
    // "no brands" with nothing to explain it.
    if (error) {
      console.error("loadBrands failed:", error);
      toast({
        title: "Markalar yüklenemedi",
        description: error.message,
        variant: "destructive",
      });
      return;
    }
    setBrands(data ?? []);
  };

  const loadProducts = async () => {
    const { data } = await productService.getAllProducts();
    if (data) setProducts(data);
  };

  const loadOrders = async () => {
    const { data } = await orderService.getAllOrders();
    if (data) setOrders(data);
  };

  const callAdminApi = async (path: string, body: Record<string, unknown>) => {
    const { data: { session } } = await supabase.auth.getSession();
    const res = await fetch(path, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session?.access_token || ""}`,
      },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "İşlem başarısız oldu.");
    }
    return data;
  };

  const handleMembershipTierUpdate = async (userId: string, tier: string) => {
    try {
      await callAdminApi("/api/admin/membership-tier", { userId, tier });
      toast({ title: "Üyelik tipi güncellendi" });
      loadUsers();
    } catch (err: any) {
      toast({ title: "Hata", description: err.message, variant: "destructive" });
    }
  };

  const handleRecheckFonzip = async (userId: string) => {
    setRecheckingUserId(userId);
    try {
      const data = await callAdminApi("/api/admin/recheck-fonzip", { userId });
      toast({
        title: "Fonzip kontrolü tamamlandı",
        description: data.isMember
          ? "Dernek Üyesi/Yönetim etiketi bulundu, dernek üyesi olarak işaretlendi."
          : "Fonzip'te eşleşme bulunamadı veya ilgili etiket yok, mezun üye olarak işaretlendi.",
      });
      loadUsers();
    } catch (err: any) {
      toast({ title: "Hata", description: err.message, variant: "destructive" });
    } finally {
      setRecheckingUserId(null);
    }
  };

  const handleRoleUpdate = async (userId: string, newRole: string) => {
    try {
      // Check if user already has a role entry
      const { data: existingRole } = await supabase
        .from("roles")
        .select("*")
        .eq("user_id", userId)
        .single();

      if (existingRole) {
        // Update existing role
        const { error } = await supabase
          .from("roles")
          .update({ role: newRole })
          .eq("user_id", userId);

        if (error) {
          toast({ title: "Hata", description: error.message, variant: "destructive" });
        } else {
          toast({ title: "Rol güncellendi" });
          loadUsers();
        }
      } else {
        // Insert new role
        const { error } = await supabase
          .from("roles")
          .insert({ user_id: userId, role: newRole });

        if (error) {
          toast({ title: "Hata", description: error.message, variant: "destructive" });
        } else {
          toast({ title: "Rol eklendi" });
          loadUsers();
        }
      }
    } catch (err: any) {
      toast({ title: "Hata", description: err.message, variant: "destructive" });
    }
  };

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

  const openProductDialog = (product?: any) => {
    if (product) {
      setEditingProduct(product);
      setProductName(product.name);
      setProductDescription(product.description || "");
      setProductPrice(product.price.toString());
      setProductStock((product.stock_quantity ?? 0).toString());
      setProductSizeStock(
        Object.fromEntries(
          ((product.product_variants ?? []) as { size: string; stock_quantity: number }[]).map((v) => [
            v.size,
            v.stock_quantity.toString(),
          ]),
        ),
      );
      setProductImageUrl(product.image_url || "");
      setProductCategory(product.category || "");
      setProductIsActive(product.is_active);
    } else {
      setEditingProduct(null);
      setProductName("");
      setProductDescription("");
      setProductPrice("");
      setProductStock("");
      setProductSizeStock({});
      setProductImageUrl("");
      setProductCategory("");
      setProductIsActive(true);
    }
    setProductDialogOpen(true);
  };

  const handleSaveProduct = async () => {
    const fail = (description: string) =>
      toast({ title: "Hata", description, variant: "destructive" });

    const usesSizes = categoryUsesSizes(productCategory);
    const price = parseFloat(productPrice);

    if (!productName.trim()) return fail("Lütfen ürün adını girin");
    if (!productCategory) return fail("Lütfen bir kategori seçin");
    if (!(price > 0)) return fail("Fiyat 0'dan büyük olmalıdır");

    // Clothing keeps stock per size; every other category has a single number.
    let variants: { size: string; stock_quantity: number }[] = [];
    let stockQuantity = 0;
    if (usesSizes) {
      variants = PRODUCT_SIZES.filter((size) => size in productSizeStock).map((size) => ({
        size,
        stock_quantity: Number(productSizeStock[size]),
      }));
      if (variants.length === 0) return fail("Giyim ürünleri için en az bir beden seçin");
      if (variants.some((v) => !Number.isInteger(v.stock_quantity) || v.stock_quantity < 0)) {
        return fail("Beden stokları 0 veya daha büyük tam sayı olmalıdır");
      }
      // Keep the product's own column in step, for anything that reads it directly.
      stockQuantity = variants.reduce((sum, v) => sum + v.stock_quantity, 0);
    } else {
      stockQuantity = Number(productStock);
      if (productStock.trim() === "" || !Number.isInteger(stockQuantity) || stockQuantity < 0) {
        return fail("Stok adedi 0 veya daha büyük tam sayı olmalıdır");
      }
    }

    const productData = {
      name: productName.trim(),
      description: productDescription,
      price,
      stock_quantity: stockQuantity,
      image_url: productImageUrl,
      category: productCategory,
      is_active: productIsActive,
    };

    const result = editingProduct
      ? await productService.updateProduct(editingProduct.id, productData)
      : await productService.createProduct(productData);
    if (result.error || !result.data) {
      fail(result.error?.message || "Ürün kaydedilemedi");
      return;
    }

    // Sizes follow the category: written for clothing, cleared for anything else.
    const { error: variantError } = await productService.saveVariants(result.data.id, usesSizes ? variants : []);
    if (variantError) {
      toast({
        title: "Ürün kaydedildi, bedenler kaydedilemedi",
        description: variantError.message,
        variant: "destructive",
      });
      loadProducts();
      return;
    }

    // The row no longer points at the old photo, so an uploaded one can go.
    if (editingProduct && editingProduct.image_url && editingProduct.image_url !== productImageUrl) {
      productService.removeImage(editingProduct.image_url);
    }

    toast({ title: editingProduct ? "Ürün güncellendi" : "Ürün oluşturuldu" });
    loadProducts();
    setProductDialogOpen(false);
  };

  const handleDeleteProduct = async (id: string) => {
    if (!confirm("Bu ürünü silmek istediğinizden emin misiniz?")) return;
    const { error } = await productService.deleteProduct(id);
    if (error) {
      toast({ title: "Hata", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Ürün silindi" });
      loadProducts();
    }
  };

  const handleToggleProductStatus = async (id: string, isActive: boolean) => {
    const { error } = await productService.toggleProductStatus(id, isActive);
    if (error) {
      toast({ title: "Hata", description: error.message, variant: "destructive" });
    } else {
      toast({ title: isActive ? "Ürün aktif edildi" : "Ürün pasif edildi" });
      loadProducts();
    }
  };

  const handleUpdateOrderStatus = async (orderId: string, status: string) => {
    const { error } = await orderService.updateOrderStatus(orderId, status as any);
    if (error) {
      toast({ title: "Hata", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Sipariş durumu güncellendi" });
      loadOrders();
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <>
      <SEO title="Admin Panel - Mezunlar Derneği" description="Yönetim paneli" />
      
      <div className="min-h-screen bg-background">
        <Navigation />

        <main className="container py-8">
          <div className="max-w-6xl mx-auto space-y-6">
            <div className="flex items-center justify-between">
              <h1 className="text-3xl font-heading font-bold">Admin Panel</h1>
            </div>

            {/* GENEL BAKIŞ */}
            <div className="grid grid-cols-2 gap-3 md:grid-cols-5" aria-label="Genel bakış">
              <StatTile icon={Users} tone="bg-blue-100 text-blue-600" value={String(memberStats.total)} label="Toplam Kullanıcı" />
              <StatTile
                icon={UserCheck}
                tone="bg-emerald-100 text-emerald-600"
                value={`${memberStats.dernekUyesi} (%${memberStats.dernekUyesiRatio})`}
                label="Dernek Üyesi"
              />
              <StatTile icon={TrendingUp} tone="bg-violet-100 text-violet-600" value={String(memberStats.newLast30Days)} label="Son 30 Günde Yeni" />
              <StatTile icon={ClipboardCheck} tone="bg-amber-100 text-amber-600" value={`%${memberStats.profileCompleteness}`} label="Ort. Profil Doluluğu" />
              <StatTile icon={ShoppingCart} tone="bg-rose-100 text-rose-600" value={String(memberStats.pendingOrders)} label="Bekleyen Sipariş" />
            </div>

            {/* SEKMELER */}
            <Tabs defaultValue="users" className="space-y-6">
              <TabsList className="grid h-auto w-full grid-cols-2 gap-1 sm:grid-cols-3 md:grid-cols-5">
                <TabsTrigger value="users" className="flex items-center gap-2">
                  <Users className="h-4 w-4" />
                  Kullanıcılar
                </TabsTrigger>
                <TabsTrigger value="events" className="flex items-center gap-2">
                  <Calendar className="h-4 w-4" />
                  Etkinlikler
                </TabsTrigger>
                <TabsTrigger value="jobs" className="flex items-center gap-2">
                  <Briefcase className="h-4 w-4" />
                  İş İlanları
                </TabsTrigger>
                <TabsTrigger value="news" className="flex items-center gap-2">
                  <Newspaper className="h-4 w-4" />
                  Haberler
                </TabsTrigger>
                <TabsTrigger value="testimonials" className="flex items-center gap-2">
                  <Star className="h-4 w-4" />
                  Hikayeler
                </TabsTrigger>
                <TabsTrigger value="brands" className="flex items-center gap-2">
                  <Tag className="h-4 w-4" />
                  Markalar
                </TabsTrigger>
                <TabsTrigger value="products" className="flex items-center gap-2">
                  <Package className="h-4 w-4" />
                  Ürünler
                </TabsTrigger>
                <TabsTrigger value="orders" className="flex items-center gap-2">
                  <ShoppingCart className="h-4 w-4" />
                  Siparişler
                </TabsTrigger>
                <TabsTrigger value="roles" className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4" />
                  Yetkiler
                </TabsTrigger>
                <TabsTrigger value="committees" className="flex items-center gap-2">
                  <Network className="h-4 w-4" />
                  Komiteler
                </TabsTrigger>
              </TabsList>

              {/* KOMİTELER (yalnızca admin; bileşen kendisi kontrol eder) */}
              <TabsContent value="committees" className="mt-6">
                <CommitteesAdminTab />
              </TabsContent>

              {/* SEKME 2-5: ETKİNLİKLER, İŞ İLANLARI, HABERLER, HİKAYELER */}
              <TabsContent value="events" className="mt-6">
                <AdminContentTab kind="events" />
              </TabsContent>
              <TabsContent value="jobs" className="mt-6">
                <AdminContentTab kind="jobs" />
              </TabsContent>
              <TabsContent value="news" className="mt-6">
                <AdminContentTab kind="news" />
              </TabsContent>
              <TabsContent value="testimonials" className="mt-6">
                <AdminContentTab kind="testimonials" />
              </TabsContent>

              {/* SEKME 1: KULLANICILAR */}
              <TabsContent value="users" className="space-y-4 mt-6">
                <FonzipProbeCard />
                <FonzipLocationSyncCard />
                <FonzipNameCheckCard />
                <Card>
                  <CardHeader>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <CardTitle>
                        Sistemdeki Kullanıcılar (
                        {isUserFilterActive ? `${visibleUsers.length} / ${users.length}` : users.length})
                      </CardTitle>
                      <Button
                        variant="outline"
                        size="sm"
                        className="gap-2"
                        disabled={visibleUsers.length === 0}
                        onClick={() =>
                          downloadCsv(
                            `eymeder-uyeler-${new Date().toISOString().slice(0, 10)}.csv`,
                            MEMBER_CSV_HEADERS,
                            memberCsvRows(visibleUsers)
                          )
                        }
                      >
                        <Download className="h-4 w-4" aria-hidden="true" />
                        {isUserFilterActive ? "Filtrelenenleri CSV İndir" : "Üyeleri CSV İndir"}
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="flex flex-wrap items-center gap-3 mb-4">
                      <div className="relative flex-1 min-w-[220px]">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <Input
                          value={userFilters.search}
                          onChange={(e) => setUserFilters({ ...userFilters, search: e.target.value })}
                          placeholder="Ad, e-posta, telefon, okul no veya mezuniyet yılı ara..."
                          className="pl-9"
                        />
                      </div>
                      <Select value={userFilters.tier} onValueChange={(val) => setUserFilters({ ...userFilters, tier: val })}>
                        <SelectTrigger className="w-[170px]"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">Tüm üyelik tipleri</SelectItem>
                          <SelectItem value="dernek_uyesi">Dernek Üyesi</SelectItem>
                          <SelectItem value="mezun_uye">Mezun Üye</SelectItem>
                        </SelectContent>
                      </Select>
                      <Select value={userFilters.fonzipStatus} onValueChange={(val) => setUserFilters({ ...userFilters, fonzipStatus: val })}>
                        <SelectTrigger className="w-[190px]"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">Tüm Fonzip durumları</SelectItem>
                          <SelectItem value="var">Dernek Üyeliği: Var</SelectItem>
                          <SelectItem value="yok">Dernek Üyeliği: Yok</SelectItem>
                          <SelectItem value="unchecked">Hiç kontrol edilmedi</SelectItem>
                        </SelectContent>
                      </Select>
                      <Select value={userFilters.tag} onValueChange={(val) => setUserFilters({ ...userFilters, tag: val })}>
                        <SelectTrigger className="w-[170px]"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">Tüm etiketler</SelectItem>
                          {USER_FILTER_TAGS.map((tag) => (
                            <SelectItem key={tag} value={tag}>{tag}</SelectItem>
                          ))}
                          <SelectItem value="none">Etiketsiz</SelectItem>
                        </SelectContent>
                      </Select>
                      {isUserFilterActive && (
                        <Button variant="ghost" size="sm" onClick={() => setUserFilters(DEFAULT_USER_FILTERS)} className="gap-1">
                          <X className="h-3.5 w-3.5" /> Temizle
                        </Button>
                      )}
                    </div>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          {renderSortableHead("Ad Soyad", "full_name")}
                          {renderSortableHead("Email", "email")}
                          {renderSortableHead("Üyelik Tipi", "membership_tier")}
                          <TableHead>Fonzip</TableHead>
                          {renderSortableHead("Dernek Üyeliği", "fonzip_membership_status")}
                          <TableHead>Fonzip Etiketleri</TableHead>
                          {renderSortableHead("Kayıt Tarihi", "created_at")}
                          {renderSortableHead("Fonzip Son Güncelleme", "fonzip_checked_at")}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {visibleUsers.length === 0 && (
                          <TableRow>
                            <TableCell colSpan={8} className="text-center text-muted-foreground py-8">
                              Aramanızla eşleşen kullanıcı bulunamadı.
                            </TableCell>
                          </TableRow>
                        )}
                        {visibleUsers.map((u) => (
                          <TableRow key={u.id}>
                            <TableCell className="font-medium">{u.full_name || 'İsimsiz'}</TableCell>
                            <TableCell>{u.email}</TableCell>
                            <TableCell>
                              <Select
                                value={u.membership_tier}
                                onValueChange={(val) => handleMembershipTierUpdate(u.id, val)}
                              >
                                <SelectTrigger className="w-[160px]">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="dernek_uyesi">Dernek Üyesi</SelectItem>
                                  <SelectItem value="mezun_uye">Mezun Üye</SelectItem>
                                </SelectContent>
                              </Select>
                            </TableCell>
                            <TableCell>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleRecheckFonzip(u.id)}
                                disabled={recheckingUserId === u.id}
                                className="gap-2"
                              >
                                {recheckingUserId === u.id ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <RefreshCw className="h-3.5 w-3.5" />
                                )}
                                Yeniden Kontrol Et
                              </Button>
                            </TableCell>
                            <TableCell>
                              {u.fonzip_membership_status ? (
                                <Badge variant={u.fonzip_membership_status === "var" ? "default" : "secondary"}>
                                  {u.fonzip_membership_status === "var" ? "Var" : "Yok"}
                                </Badge>
                              ) : (
                                <span className="text-sm text-muted-foreground">—</span>
                              )}
                            </TableCell>
                            <TableCell>
                              {getDisplayFonzipTags(u.fonzip_tags).length > 0 ? (
                                <div className="flex flex-wrap gap-1">
                                  {getDisplayFonzipTags(u.fonzip_tags).map((tag) => (
                                    <Badge key={tag} variant="outline">{tag}</Badge>
                                  ))}
                                </div>
                              ) : (
                                <span className="text-sm text-muted-foreground">—</span>
                              )}
                            </TableCell>
                            <TableCell>{new Date(u.created_at).toLocaleDateString('tr-TR')}</TableCell>
                            <TableCell>
                              {u.fonzip_checked_at ? (
                                new Date(u.fonzip_checked_at).toLocaleString('tr-TR')
                              ) : (
                                <span className="text-sm text-muted-foreground">Hiç kontrol edilmedi</span>
                              )}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>
              </TabsContent>

              {/* SEKME 2: ROLLER */}
              <TabsContent value="roles" className="space-y-4 mt-6">
                <Card>
                  <CardHeader>
                    <CardTitle>Kullanıcı Rolleri</CardTitle>
                    <CardDescription>Sistemdeki yöneticileri ve moderatörleri belirleyin</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Kullanıcı</TableHead>
                          <TableHead>Mevcut Rol</TableHead>
                          <TableHead>Rol Değiştir</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {users.map((u) => (
                          <TableRow key={u.id}>
                            <TableCell>
                              <div>
                                <p className="font-medium">{u.full_name}</p>
                                <p className="text-sm text-muted-foreground">{u.email}</p>
                              </div>
                            </TableCell>
                            <TableCell>
                              <Badge variant={u.role === "admin" ? "default" : u.role === "moderator" ? "secondary" : "outline"}>
                                {u.role === "admin" ? "Admin" : u.role === "moderator" ? "Moderatör" : "Kullanıcı"}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              <Select
                                value={u.role || "member"}
                                onValueChange={(val) => handleRoleUpdate(u.id, val)}
                              >
                                <SelectTrigger className="w-[150px]">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="member">Kullanıcı</SelectItem>
                                  <SelectItem value="moderator">Moderatör</SelectItem>
                                  <SelectItem value="admin">Admin</SelectItem>
                                </SelectContent>
                              </Select>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>
              </TabsContent>

              {/* SEKME 3: MARKALAR */}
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

              {/* Products Tab */}
              <TabsContent value="products">
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between">
                    <div>
                      <CardTitle>Ürün Yönetimi</CardTitle>
                      <CardDescription>Mezun Store ürünlerini yönetin</CardDescription>
                    </div>
                    <Dialog open={productDialogOpen} onOpenChange={setProductDialogOpen}>
                      <DialogTrigger asChild>
                        <Button onClick={() => openProductDialog()}>
                          <Plus className="h-4 w-4 mr-2" />
                          Yeni Ürün
                        </Button>
                      </DialogTrigger>
                      <DialogContent className="max-w-2xl max-h-[90dvh] overflow-y-auto overscroll-contain">
                        <DialogHeader>
                          <DialogTitle>{editingProduct ? "Ürünü Düzenle" : "Yeni Ürün Ekle"}</DialogTitle>
                          <DialogDescription>
                            Mezun Store için ürün bilgilerini girin
                          </DialogDescription>
                        </DialogHeader>
                        <div className="space-y-4">
                          <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                              <Label htmlFor="product_name">Ürün Adı *</Label>
                              <Input
                                id="product_name"
                                value={productName}
                                onChange={(e) => setProductName(e.target.value)}
                                placeholder="Eyüboğlu Tişört"
                              />
                            </div>
                            <div className="space-y-2">
                              <Label htmlFor="product_category">Kategori *</Label>
                              <Select value={productCategory} onValueChange={setProductCategory}>
                                <SelectTrigger id="product_category">
                                  <SelectValue placeholder="Kategori seçin" />
                                </SelectTrigger>
                                <SelectContent>
                                  {PRODUCT_CATEGORIES.map((category) => (
                                    <SelectItem key={category} value={category}>
                                      {category}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          </div>
                          <div className="space-y-2">
                            <Label htmlFor="product_description">Açıklama</Label>
                            <Textarea
                              id="product_description"
                              value={productDescription}
                              onChange={(e) => setProductDescription(e.target.value)}
                              rows={3}
                              placeholder="Ürün açıklaması..."
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                              <Label htmlFor="product_price">Fiyat (₺) *</Label>
                              <Input
                                id="product_price"
                                type="number"
                                step="0.01"
                                value={productPrice}
                                onChange={(e) => setProductPrice(e.target.value)}
                                placeholder="199.99"
                              />
                            </div>
                            {!categoryUsesSizes(productCategory) && (
                              <div className="space-y-2">
                                <Label htmlFor="product_stock">Stok Adedi *</Label>
                                <Input
                                  id="product_stock"
                                  type="number"
                                  min={0}
                                  step={1}
                                  value={productStock}
                                  onChange={(e) => setProductStock(e.target.value)}
                                  placeholder="50"
                                />
                              </div>
                            )}
                          </div>
                          {categoryUsesSizes(productCategory) && (
                            <ProductSizeStockEditor value={productSizeStock} onChange={setProductSizeStock} />
                          )}
                          {categoryUsesGraduationYear(productCategory) && (
                            <p className="text-sm text-muted-foreground">
                              Mezuniyet yılını alıcı sipariş verirken seçer; burada girmeniz gerekmez.
                            </p>
                          )}
                          <ProductImageField
                            value={productImageUrl}
                            onChange={setProductImageUrl}
                            productName={productName}
                          />
                          <div className="flex items-center justify-between">
                            <div className="space-y-0.5">
                              <Label htmlFor="product_active">Aktif</Label>
                              <p className="text-sm text-muted-foreground">
                                Ürün mağazada görünsün mü?
                              </p>
                            </div>
                            <Switch
                              id="product_active"
                              checked={productIsActive}
                              onCheckedChange={setProductIsActive}
                            />
                          </div>
                          <div className="flex gap-3">
                            <Button onClick={handleSaveProduct} className="flex-1">
                              {editingProduct ? "Güncelle" : "Oluştur"}
                            </Button>
                            <Button variant="outline" onClick={() => setProductDialogOpen(false)} className="flex-1">
                              İptal
                            </Button>
                          </div>
                        </div>
                      </DialogContent>
                    </Dialog>
                  </CardHeader>
                  <CardContent>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Ürün</TableHead>
                          <TableHead>Kategori</TableHead>
                          <TableHead>Fiyat</TableHead>
                          <TableHead>Stok</TableHead>
                          <TableHead>Durum</TableHead>
                          <TableHead className="text-right">İşlemler</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {products.map((product) => (
                          <TableRow key={product.id}>
                            <TableCell>
                              <div className="flex items-center gap-3">
                                {product.image_url && (
                                  <img
                                    src={product.image_url}
                                    alt={product.name}
                                    className="h-10 w-10 rounded object-cover"
                                  />
                                )}
                                <div>
                                  <p className="font-medium">{product.name}</p>
                                  <p className="text-sm text-muted-foreground line-clamp-1">
                                    {product.description}
                                  </p>
                                </div>
                              </div>
                            </TableCell>
                            <TableCell>
                              {product.category && (
                                <Badge variant="outline">{product.category}</Badge>
                              )}
                            </TableCell>
                            <TableCell>{product.price.toLocaleString("tr-TR")} ₺</TableCell>
                            <TableCell>
                              <Badge variant={totalStock(product) > 10 ? "default" : "destructive"}>
                                {totalStock(product)} adet
                              </Badge>
                              {categoryUsesSizes(product.category) && (
                                <p className="mt-1 text-xs text-muted-foreground">
                                  {sizeSummary(product.product_variants) || "Beden yok"}
                                </p>
                              )}
                            </TableCell>
                            <TableCell>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleToggleProductStatus(product.id, !product.is_active)}
                              >
                                {product.is_active ? (
                                  <Eye className="h-4 w-4 text-green-600" />
                                ) : (
                                  <EyeOff className="h-4 w-4 text-muted-foreground" />
                                )}
                              </Button>
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="flex justify-end gap-2">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => openProductDialog(product)}
                                >
                                  <Edit className="h-4 w-4" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => handleDeleteProduct(product.id)}
                                >
                                  <Trash2 className="h-4 w-4 text-destructive" />
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>
              </TabsContent>

              {/* Orders Tab */}
              <TabsContent value="orders">
                <Card>
                  <CardHeader>
                    <CardTitle>Sipariş Yönetimi</CardTitle>
                    <CardDescription>Tüm siparişleri görüntüleyin ve yönetin</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Sipariş No</TableHead>
                          <TableHead>Kullanıcı</TableHead>
                          <TableHead>Toplam</TableHead>
                          <TableHead>Ödeme</TableHead>
                          <TableHead>Durum</TableHead>
                          <TableHead>Tarih</TableHead>
                          <TableHead className="text-right">İşlemler</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {orders.map((order) => (
                          <TableRow key={order.id}>
                            <TableCell className="font-mono text-sm">
                              {order.order_number || order.id.slice(0, 8)}
                            </TableCell>
                            <TableCell>
                              {order.profiles?.full_name || order.profiles?.email}
                            </TableCell>
                            <TableCell className="font-medium">
                              {Number(order.total_amount).toLocaleString("tr-TR")} ₺
                            </TableCell>
                            <TableCell>
                              <Badge variant="outline">
                                {order.payment_method === "bank_transfer" ? "Havale" : "Kredi Kartı"}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              <Select
                                value={order.status}
                                onValueChange={(val) => handleUpdateOrderStatus(order.id, val)}
                              >
                                <SelectTrigger className="w-[165px]">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="pending">Bekliyor</SelectItem>
                                  <SelectItem value="confirmed">Onaylandı (Ödendi)</SelectItem>
                                  <SelectItem value="processing">Hazırlanıyor</SelectItem>
                                  <SelectItem value="shipped">Kargoda</SelectItem>
                                  <SelectItem value="delivered">Teslim Edildi</SelectItem>
                                  <SelectItem value="cancelled">İptal</SelectItem>
                                </SelectContent>
                              </Select>
                            </TableCell>
                            <TableCell className="text-sm text-muted-foreground">
                              {new Date(order.created_at).toLocaleDateString("tr-TR")}
                            </TableCell>
                            <TableCell className="text-right">
                              <Dialog>
                                <DialogTrigger asChild>
                                  <Button variant="outline" size="sm">Detay</Button>
                                </DialogTrigger>
                                <DialogContent className="max-w-2xl max-h-[90dvh] overflow-y-auto overscroll-contain">
                                  <DialogHeader>
                                    <DialogTitle>Sipariş Detayları</DialogTitle>
                                    <DialogDescription>
                                      Sipariş No: {order.order_number || order.id}
                                    </DialogDescription>
                                  </DialogHeader>
                                  <div className="space-y-4">
                                    <div>
                                      <h4 className="font-semibold mb-2">Sipariş Kalemleri</h4>
                                      {Array.isArray(order.order_items) && order.order_items.length > 0 ? (
                                        <div className="border rounded-md divide-y">
                                          {order.order_items.map((item: any) => (
                                            <div key={item.id} className="p-3 flex items-center justify-between gap-4 text-sm">
                                              <div>
                                                <p className="font-medium">{item.products?.name || "Ürün"}</p>
                                                <p className="text-xs text-muted-foreground">
                                                  {[
                                                    item.size ? `Beden: ${item.size}` : null,
                                                    item.graduation_year ? `Dönem: ${item.graduation_year}` : null,
                                                    `Adet: ${item.quantity}`,
                                                  ].filter(Boolean).join(" · ")}
                                                </p>
                                              </div>
                                              <p className="font-medium whitespace-nowrap">
                                                {Number(item.total_price).toLocaleString("tr-TR")} ₺
                                              </p>
                                            </div>
                                          ))}
                                        </div>
                                      ) : (
                                        <p className="text-sm text-muted-foreground">Sipariş kalemi bulunamadı.</p>
                                      )}
                                      <p className="text-sm font-semibold mt-2 text-right">
                                        Toplam: {Number(order.total_amount).toLocaleString("tr-TR")} ₺
                                      </p>
                                    </div>
                                    <div>
                                      <h4 className="font-semibold mb-2">Müşteri Bilgileri</h4>
                                      <p className="text-sm">
                                        <strong>Ad:</strong> {order.profiles?.full_name}
                                      </p>
                                      <p className="text-sm">
                                        <strong>Email:</strong> {order.profiles?.email}
                                      </p>
                                      <p className="text-sm">
                                        <strong>Telefon:</strong> {order.shipping_phone}
                                      </p>
                                      <p className="text-sm">
                                        <strong>Ödeme Durumu:</strong> {order.payment_status}
                                      </p>
                                      {safeHttpUrl(order.payment_proof_url) && (
                                        <p className="text-sm">
                                          <strong>Dekont:</strong>{" "}
                                          <a
                                            href={safeHttpUrl(order.payment_proof_url)!}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="text-primary underline"
                                          >
                                            Dekontu Görüntüle
                                          </a>
                                        </p>
                                      )}
                                    </div>
                                    <div>
                                      <h4 className="font-semibold mb-2">Teslimat Adresi</h4>
                                      <p className="text-sm">{order.shipping_address}</p>
                                      <p className="text-sm">
                                        {order.shipping_city} {order.shipping_zip}
                                      </p>
                                    </div>
                                    {order.notes && (
                                      <div>
                                        <h4 className="font-semibold mb-2">Sipariş Notu</h4>
                                        <p className="text-sm text-muted-foreground">{order.notes}</p>
                                      </div>
                                    )}
                                  </div>
                                </DialogContent>
                              </Dialog>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>
              </TabsContent>
            </Tabs>
          </div>
        </main>
      </div>
    </>
  );
}
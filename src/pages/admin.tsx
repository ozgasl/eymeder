import { useEffect, useState } from "react";

import { useRouter } from "next/router";

import { SEO } from "@/components/SEO";

import { Navigation } from "@/components/Navigation";

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";

import { Button } from "@/components/ui/button";

import { Input } from "@/components/ui/input";

import { Badge } from "@/components/ui/badge";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

import { profileService } from "@/services/profileService";

import { productService } from "@/services/productService";

import { orderService } from "@/services/orderService";

import { brandService } from "@/services/brandService";

import { FonzipProbeCard } from "@/components/admin/FonzipProbeCard";

import { FonzipLocationSyncCard } from "@/components/admin/FonzipLocationSyncCard";

import { FonzipNameCheckCard } from "@/components/admin/FonzipNameCheckCard";

import { BrandsTab } from "@/components/admin/BrandsTab";

import { ProductsTab } from "@/components/admin/ProductsTab";

import { OrdersTab } from "@/components/admin/OrdersTab";

import { AdminContentTab } from "@/components/admin/AdminContentTab";

import { CommitteesAdminTab } from "@/components/admin/CommitteesAdminTab";

import { supabase } from "@/integrations/supabase/client";

import { downloadCsv } from "@/lib/csvExport";

import { computeMemberStats, memberCsvRows, MEMBER_CSV_HEADERS } from "@/lib/memberStats";

import { StatTile } from "@/components/StatTile";

import { Users, Calendar, Briefcase, Newspaper, ShieldCheck, Loader2, Package, ShoppingCart, X, Tag, RefreshCw, Star, Search, ArrowUp, ArrowDown, ArrowUpDown, Network, Download, UserCheck, TrendingUp, ClipboardCheck } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

import { getDisplayFonzipTags } from "@/lib/fonzipTags";

import {
  DEFAULT_USER_FILTERS,
  USER_FILTER_TAGS,
  matchesUserFilters,
  sortUsers,
  type SortDirection,
  type UserSortKey,
} from "@/lib/adminUserTable";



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

  // Product form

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
              <BrandsTab brands={brands} users={users} loadBrands={loadBrands} />

              {/* Products Tab */}
              <ProductsTab products={products} loadProducts={loadProducts} />

              {/* Orders Tab */}
              <OrdersTab orders={orders} loadOrders={loadOrders} />
            </Tabs>
          </div>
        </main>
      </div>
    </>
  );
}
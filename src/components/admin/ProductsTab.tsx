import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { TabsContent } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { productService } from "@/services/productService";
import { Plus, Edit, Trash2, Eye, EyeOff } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { PRODUCT_CATEGORIES, PRODUCT_SIZES, categoryUsesGraduationYear, categoryUsesSizes, totalStock } from "@/lib/productOptions";
import { ProductImageField } from "@/components/admin/ProductImageField";
import { ProductSizeStockEditor, type SizeStockMap } from "@/components/admin/ProductSizeStockEditor";

/** "S: 4 · M: 10" — the sizes a clothing product is sold in, in size order. */
function sizeSummary(variants: { size: string; stock_quantity: number }[] | null | undefined): string {
  return PRODUCT_SIZES.map((size) => ({ size, v: (variants ?? []).find((x) => x.size === size) }))
    .filter((x) => x.v)
    .map((x) => `${x.size}: ${x.v!.stock_quantity}`)
    .join(" · ");
}
interface ProductsTabProps {
  products: any[];
  loadProducts: () => Promise<void> | void;
}

export function ProductsTab({ products, loadProducts }: ProductsTabProps) {
  const { toast } = useToast();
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
  return (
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
  );
}

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { TabsContent } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { orderService } from "@/services/orderService";
import { safeHttpUrl } from "@/lib/safeUrl";
import { useToast } from "@/hooks/use-toast";


interface OrdersTabProps {
  orders: any[];
  loadOrders: () => Promise<void> | void;
}

export function OrdersTab({ orders, loadOrders }: OrdersTabProps) {
  const { toast } = useToast();

  const handleUpdateOrderStatus = async (orderId: string, status: string) => {
    const { error } = await orderService.updateOrderStatus(orderId, status as any);
    if (error) {
      toast({ title: "Hata", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Sipariş durumu güncellendi" });
      loadOrders();
    }
  };
  return (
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
  );
}

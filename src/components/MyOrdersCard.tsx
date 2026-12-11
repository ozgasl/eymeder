import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { orderService } from "@/services/orderService";
import { describeLineOptions } from "@/lib/cartOptions";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Package, ShoppingBag, XCircle } from "lucide-react";

const ORDER_STATUS_META: Record<
  string,
  { label: string; variant: "default" | "secondary" | "destructive" | "outline" }
> = {
  pending: { label: "Bekliyor", variant: "secondary" },
  confirmed: { label: "Onaylandı", variant: "default" },
  processing: { label: "Hazırlanıyor", variant: "default" },
  shipped: { label: "Kargoda", variant: "default" },
  delivered: { label: "Teslim Edildi", variant: "default" },
  cancelled: { label: "İptal Edildi", variant: "destructive" },
};

const PAYMENT_STATUS_LABEL: Record<string, string> = {
  pending: "Ödeme Bekliyor",
  paid: "Ödendi",
  failed: "Başarısız",
  refunded: "İade Edildi",
};

export function MyOrdersCard() {
  const { toast } = useToast();
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    const { data, error } = await orderService.getMyOrders();
    if (!error && data) {
      setOrders(data);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const handleCancel = async (orderId: string, orderNo: string) => {
    if (!confirm(`${orderNo} numaralı siparişi iptal etmek istediğinize emin misiniz?`)) {
      return;
    }

    setCancellingId(orderId);
    const { error } = await orderService.cancelOrder(orderId);
    setCancellingId(null);

    if (error) {
      toast({
        title: "İptal edilemedi",
        description: error.message || "Sipariş iptal edilirken bir hata oluştu.",
        variant: "destructive",
      });
      return;
    }

    toast({
      title: "Sipariş iptal edildi",
      description: `${orderNo} numaralı siparişiniz iptal edildi.`,
    });
    loadOrders();
  };

  return (
    <Card id="siparislerim" className="max-w-3xl mx-auto mt-6 scroll-mt-24">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-4 space-y-0">
        <div className="space-y-1">
          <CardTitle className="flex items-center gap-2">
            <ShoppingBag className="h-5 w-5" aria-hidden="true" />
            Siparişlerim {!loading && orders.length > 0 && `(${orders.length})`}
          </CardTitle>
          <CardDescription>Mezun Store üzerinden verdiğiniz siparişlerin durumu</CardDescription>
        </div>
        <Button variant="outline" size="sm" asChild>
          <Link href="/store">Mezun Store&apos;a Git</Link>
        </Button>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        ) : orders.length === 0 ? (
          <div className="py-6 text-center space-y-3">
            <Package className="h-10 w-10 mx-auto text-muted-foreground" aria-hidden="true" />
            <p className="text-sm text-muted-foreground">Henüz bir siparişiniz bulunmuyor.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {orders.map((order) => {
              const orderNo = order.order_number || order.id.slice(0, 8);
              const statusMeta = ORDER_STATUS_META[order.status] ?? {
                label: order.status || "Bilinmiyor",
                variant: "outline" as const,
              };
              const paymentLabel =
                PAYMENT_STATUS_LABEL[order.payment_status] ?? order.payment_status ?? "";

              return (
                <div
                  key={order.id}
                  className="rounded-lg border p-4 space-y-3 bg-card"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-semibold">{orderNo}</span>
                        <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                        {paymentLabel && (
                          <Badge variant="outline" className="text-xs">
                            {paymentLabel}
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">
                        {new Date(order.created_at).toLocaleDateString("tr-TR", {
                          day: "numeric",
                          month: "long",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}{" "}
                        · {order.payment_method === "bank_transfer" ? "Havale / EFT" : "Kredi Kartı"}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold text-base">
                        {Number(order.total_amount ?? 0).toLocaleString("tr-TR")} ₺
                      </p>
                    </div>
                  </div>

                  {Array.isArray(order.order_items) && order.order_items.length > 0 && (
                    <div className="border-t pt-3 space-y-1.5">
                      {order.order_items.map((item: any) => {
                        const opts = describeLineOptions({
                          size: item.size ?? item.product_variants?.size ?? undefined,
                          graduation_year: item.graduation_year ?? undefined,
                        });
                        return (
                          <div
                            key={item.id}
                            className="flex flex-wrap items-center justify-between gap-2 text-sm"
                          >
                            <div className="min-w-0">
                              <span className="font-medium">
                                {item.products?.name || "Ürün"}
                              </span>
                              {opts && (
                                <span className="text-xs text-muted-foreground ml-1.5">
                                  ({opts})
                                </span>
                              )}
                              <span className="text-muted-foreground ml-1.5">
                                × {item.quantity}
                              </span>
                            </div>
                            <span className="text-muted-foreground whitespace-nowrap">
                              {Number(
                                item.total_price ?? (item.unit_price ?? 0) * item.quantity
                              ).toLocaleString("tr-TR")}{" "}
                              ₺
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {order.status === "pending" && (
                    <div className="border-t pt-3 flex flex-wrap items-center justify-between gap-3">
                      {order.payment_method === "bank_transfer" ? (
                        <p className="text-xs text-muted-foreground">
                          Havale dekontunu <span className="font-medium">info@eymeder.com</span> adresine
                          sipariş numaranızla iletebilirsiniz.
                        </p>
                      ) : (
                        <span />
                      )}
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="text-destructive hover:text-destructive gap-1.5"
                        disabled={cancellingId === order.id}
                        onClick={() => handleCancel(order.id, orderNo)}
                      >
                        {cancellingId === order.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <XCircle className="h-3.5 w-3.5" />
                        )}
                        Siparişi İptal Et
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

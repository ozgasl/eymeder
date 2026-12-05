# Ana sayfa kartlarına "yenilik" açıklamaları — Plan

Hedef: `src/pages/index.tsx` menü kartlarında, ilgili bölümdeki son 2 haftanın
yeni içeriğini (ya da Etkinlikler için gelecek 1 ayın etkinliklerini) sayan kısa
bir satır göstermek.

## Kararlar (kullanıcı onaylı)

- Sayı 0 ise ek satır **gizlenir**; kartın mevcut açıklaması aynen kalır.
- Gruplar: **özel (`is_private`) gruplar sayılmaz.**
- Mentorluk: "yeni" değil, **toplam mentor sayısı** (`is_mentor = true`). Migration gerekmez.

## Kapsam ve sayım kuralları

Pencere: son 14 gün (`created_at >= now() - 14 days`); Etkinlikler: `event_date` bugünden +30 güne.

| Kart | Tablo | Filtre | Metin |
|---|---|---|---|
| Mezun Store | `products` | `is_active`, 14 gün `created_at` | "N yeni ürün eklendi" |
| Etkinlikler | `events` | `is_approved`, `event_date` ∈ [şimdi, +30 gün] | "Önümüzdeki 1 ay içinde N etkinlik" |
| EYB İK | `job_postings` | `is_active`, 14 gün; (bitmiş `application_deadline` hariç) | "N yeni ilan" |
| Galeri | `media_gallery` | 14 gün | "N yeni görsel eklendi" |
| Haberler | `news` | `published`, 14 gün | "N yeni haber" |
| Bir Mezun Bir Hikaye | `testimonials` | `approved`, 14 gün | "N yeni hikaye" |
| Gruplar | `groups` | `is_private = false`, 14 gün | "N yeni grup" |
| Mentorluk | `member_profiles` | `is_mentor` | "N mentor sizi bekliyor" |
| İndirimli Markalar | `brands` | `is_active`, 14 gün | "N yeni anlaşmalı marka" |

Tekil/çoğul: "1 yeni ürün eklendi" / "2 yeni ürün eklendi" — Türkçede sayıdan sonra
çoğul eki gelmez, tek şablon yeterli. Galeri için video da "görsel" sayılacak mı:
`media_type` ayrımı yapılmaz, metin "yeni görsel/video" yerine kullanıcının örneğindeki
"görsel" olarak kalır (istenirse sonradan ayrılır).

## Kritik tuzaklar

1. **RLS tek başına filtre değildir.** Staff/organizatör onaysız etkinlik, pasif ilan,
   yayınlanmamış haber görebilir; sayım sorgularında `is_approved/published/approved/is_active`
   filtreleri **açıkça** yazılmalı (bkz. `eventService.getEvents`). Aksi halde admin
   ana sayfada herkesten farklı sayı görür.
2. **Giriş yapmamış ziyaretçi.** Ana sayfa anon açık; bazı tablolar anon'a kapalı olabilir.
   Mevcut desen (`homeStats`, `activeBrandCount`) yalnızca `user` varsa yükleniyor — aynı
   deseni koru; anon kullanıcıda satırlar gösterilmez (sorgu hatası/0 → gizli).
3. **Üyelik kısıtları.** `/brands` yalnızca dernek üyesi + staff'a açık, `/directory` maskeli.
   Sayı herkese gösterilir ama kartın altına mevcut "dernek üyelerine özel" ipucu mantığı
   korunur (indirimli markalar için).
4. **Tek bir hata kartı bozmamalı.** Her sayım bağımsız; biri hata verirse sadece o satır
   gizlenir (`Promise.allSettled`).
5. **Saat dilimi.** Pencereler istemci saatiyle değil sunucu `now()` ile hesaplanırsa
   tutarlıdır; RPC bunu sağlar.

## Mimari

**Tek SECURITY INVOKER RPC değil, tek `SECURITY DEFINER` RPC önerilir:**
`get_home_highlights()` → tek satır, 9 integer kolon. Gerekçe: 9 ayrı `count: exact, head`
isteği ana sayfa açılışını yavaşlatır; mevcut `get_home_stats()` (20260913120000) ile aynı
desen; yalnızca sayı döndürdüğü için maskelemeyi sızdırmaz. `SECURITY DEFINER` olduğundan
filtreler (onaylı/aktif/özel değil) RPC içinde sabit yazılır — RLS'e güvenilmez.
`GRANT EXECUTE ... TO authenticated` (anon'a verilmez, `auth.uid()` olmadan zaten boş).

Alternatif (reddedildi): istemciden 9 count sorgusu — daha basit ama 9 round-trip ve
RLS'e bağımlı sapma riski.

## Adımlar

1. **Migration** `supabase/migrations/2026120X..._home_highlights_rpc.sql`:
   `get_home_highlights()` + GRANT; yanına geri alma notu (DROP FUNCTION).
   Performans için gerekirse `created_at` indexleri (products, media_gallery, groups,
   testimonials, brands; çoğu küçük tablo, muhtemelen gereksiz — `EXPLAIN` ile kontrol).
2. **Servis**: `profileService` yanına `getHomeHighlights()` (veya yeni
   `src/services/homeService.ts`) + `HomeHighlights` tipi; `database.types.ts` /
   `types.ts` Functions bölümüne imza eklenir.
3. **Saf yardımcı + test**: `src/lib/homeHighlights.ts` — sayıdan metne çeviren
   `highlightText(key, count): string | null` (0/null → `null`). `vitest` ile test
   (0 gizler, 1, çoğul, Etkinlikler farklı cümle, Mentorluk farklı cümle).
4. **UI**: `index.tsx` — `menuItems`'a `highlightKey` alanı; kart içinde açıklamanın
   altına küçük vurgulu satır (renk `item.iconBg` tonu, `aria-label`'a eklenir).
   Yükleme sırasında iskelet/boş (layout kayması olmaması için satır yüksekliği sabit).
5. **Doğrulama**: `npm run lint`, `npm test`, `npm run build`; Playwright ile ana sayfa
   ekran görüntüsü (giriş yapmış/yapmamış); Supabase'de RPC'yi SQL ile elle çalıştırıp
   sayıları tablolarla çapraz kontrol.
6. **Dağıtım sırası**: önce migration prod Supabase'de (`hphimagmntysakwhwdss`)
   uygulanmalı, sonra UI deploy; RPC yokken UI hatayı yutup satırları gizler (güvenli).

## Açık riskler / sonra

- "Yeni mentor" istenirse `profiles.mentor_since` kolonu + trigger gerekir (şimdilik yok).
- Galeri'de foto/video ayrımı istenirse metin ikiye bölünür.
- Sayılar sayfa açılışında hesaplanır, önbellek yok; trafik artarsa RPC sonucu kısa süreli
  önbelleğe alınabilir.

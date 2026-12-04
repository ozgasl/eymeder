# Komite & Proje Takip Modülü — Plan

> Durum: **ONAYLANDI — Faz 1–4 (PR #58–#61) ve 5a–5b (PR #62–#63) tamam; 5c (PR #64) tamam; 5d zaman çizelgesi uygulanıyor.** Kullanıcı kararları 2026-12-04 oturumunda
> iki turda alındı (Bölüm 2). Açık soru kalmadı.

**Amaç:** EYMEDER komitelerinin ve genel dernek işlerinin proje, görev, faaliyet ve
toplantılarını; sorumlular bazında, bir takvim üzerinde takip etmek. Komitelerin
yıllık hedeflerine ilerlemeyi ölçmek ve Yönetim Kurulu'na (YK) raporlamak.

**Kaynaklar:** Kullanıcının paylaştığı "EYMEDER Komite Yapılanması" metni (amaç,
görevler, yıllık hedefler, özel projeler) + "Komite Organizasyon Şeması" PDF'i
(komite sorumluları/üyeleri, YK ve Denetim Kurulu kadrosu).

---

## 1. Kavramsal model

```
Faaliyet Dönemi (YK dönemine bağlı, tek bir aktif dönem)
 ├─ Kurul Görevleri: YK (asıl/yedek) ve Denetim Kurulu kadrosu
 └─ Komite (13 komite + "Yönetim Kurulu / Genel İşler")
     ├─ Üyeler: Başkan (sorumlu) · Üye
     ├─ Hedefler: "en az 4 büyük + 6 küçük sosyal organizasyon" → sayaçlı
     ├─ Proje: "MezunFest 2027", "EYMEDER Mentor Programı" …
     │   ├─ Görevler (sorumlu(lar), son tarih, durum, öncelik)
     │   └─ Faaliyetler (takvimde tarihli: organizasyon, son teslim …)
     └─ Toplantılar (faaliyet türü) → gündem · katılım · tutanak · kararlar
                                         └─ karar → görev'e dönüştürülebilir
```

- **Görev** = yapılacak iş. Sorumlusu ve son tarihi var, Kanban'da ilerler
  (Yapılacak → Devam Ediyor → Tamamlandı; ayrıca Beklemede/Engelli).
- **Faaliyet** = takvimde tarih/saatte gerçekleşen şey. Türü bir hedefe bağlıysa
  (ör. "büyük sosyal organizasyon") ve durumu "Gerçekleşti" ise hedef sayacını
  otomatik artırır.
- **Toplantı** = türü `toplanti` olan faaliyet + gündem, katılım, tutanak, kararlar.
- **"Yönetim Kurulu / Genel İşler"** sahte bir komite olarak modellenir: komiteye
  ait olmayan dernek işleri burada takip edilir, üyeleri YK'dır.

## 2. Kullanıcı kararları (2026-12-04)

| # | Soru | Karar |
|---|---|---|
| 1 | Görünürlük | Yalnızca **ilgili komitenin üyeleri ve YK** görür |
| 2 | Katılım | **Sadece komite üyeleri**; açık başvuru yok, **üyeleri yalnızca başkan ekler** (ikinci tur, A) |
| 3 | Sorumlu | Her zaman **platformda kayıtlı** biri (`profiles`) |
| 4 | Yetki | **Komite başkanı** kendi komitesinde her şeyi yönetir; **üyeler yalnızca kendi görevlerinin durumunu** günceller |
| 5 | Toplantı | **Gündem, karar ve tutanak** kaydı istenir |
| 6 | Bildirim | **Uygulama içi + e-posta** yeterli |
| 7 | Dönem | **YK dönemine bağlı "faaliyet dönemi"** kavramı olacak |
| 8 | Başlangıç verisi | Organizasyon şeması PDF'i (Bölüm 9) |
| B | "YK" kapsamı | YK **asıl + yedek** üyeleri **ve Denetim Kurulu** (asıl + yedek) tüm komiteleri görür |
| C | Platform admini | YK'da olmasa da **admin** (`roles.role = 'admin'`) tüm komite içeriğini görür; moderatör görmez |
| D | YK yazma yetkisi | YK diğer komiteleri **sadece görür**; kendi işlerini "Yönetim Kurulu / Genel İşler" komitesinde yürütür |
| E | Dönem | Mevcut YK dönemi **19.09.2026 – 19.09.2028** |
| F | Tutanak | **Başkanın yayınlaması yeterli**, katılımcı onayı yok |

Varsayım (E'den türetildi, itiraz gelmedikçe geçerli): **faaliyet yılı dönem
yıldönümünden başlar** — 1. yıl 19.09.2026–18.09.2027, 2. yıl 19.09.2027–19.09.2028.
Yıllık hedefler bu yıllara göre sayılır.

Kararlardan çıkan zorunlu kurallar:
- Görev sorumlusu **o komitenin üyesi** (ya da YK) olmak zorunda — aksi halde
  kendisine atanan görevi göremez (karar 1 + 3).
- Takvim **herkese açık değil**; her kullanıcı sadece görebildiği komitelerin
  kayıtlarını görür. Herkese açık duyuru gerekiyorsa faaliyet `/events`'e
  "yayınlanır" (Faz 5).

## 3. Yetki matrisi

Yeni, üçüncü bir yetki ekseni: **komite rolü** (`committee_members.role`) ve
**kurul görevi** (`board_positions`). Mevcut `roles.role` (admin/moderator) ve
`membership_tier` ile karışmaz.

| İşlem | Platform admin | YK üyesi | Komite başkanı | Komite üyesi | Diğer |
|---|---|---|---|---|---|
| Dönem, kurul kadrosu, komite tanımı, başkan atama | ✅ | — | — | — | — |
| Komiteyi ve tüm içeriğini görme | ✅ | ✅ (tüm komiteler; YK + DK, asıl + yedek) | ✅ (kendi) | ✅ (kendi) | ❌ |
| Komiteye üye ekleme/çıkarma | ✅ | — | ✅ (kendi) | — | — |
| Hedef / proje / görev / faaliyet / toplantı oluşturma-düzenleme-silme | — | — | ✅ (kendi) | — | — |
| Görev durumunu güncelleme | — | — | ✅ | ✅ (yalnızca **kendine atanmış** görev) | — |
| Toplantı tutanağı ve kararlarını yazma | — | — | ✅ | — | — |
| YK paneli / dönem raporu | ✅ | ✅ | — | — | — |

"Platform admin" = `roles.role = 'admin'`. Moderatör bu modülde yetkisizdir.
YK üyeleri başka komitelerde yalnızca okur (karar D); bir YK üyesi aynı zamanda bir
komitenin başkanıysa o komitede başkan yetkisiyle yazar.

## 4. Veri modeli (Supabase)

Tüm tablolar `public` şemasında, `committee_` / `meeting_` önekli. Zaman damgaları
`timestamptz`, gösterim `Europe/Istanbul`.

| Tablo | Ana kolonlar | Not |
|---|---|---|
| `activity_periods` | `name` ("2025–2028 Dönemi"), `starts_on`, `ends_on`, `is_active` | Tek aktif dönem: partial unique index `WHERE is_active` |
| `board_positions` | `period_id`, `user_id`→profiles, `organ` (`yonetim`/`denetim`), `title` (`baskan`/`baskan_yardimcisi`/`sekreter`/`sayman`/`asil_uye`/`yedek_uye`) | Kurul kadrosu dönem başına |
| `committees` | `slug`, `name`, `purpose`, `duties text[]`, `special_project`, `color`, `whatsapp_link`, `sort_order`, `is_board_committee bool` | Dönemden bağımsız kalıcı tanım |
| `committee_members` | `committee_id`, `period_id`, `user_id`, `role` (`baskan`/`uye`), `joined_at` | UNIQUE(committee, period, user); bir kişi birden fazla komitede olabilir |
| `committee_goals` | `committee_id`, `period_id`, `title`, `target_count`, `activity_kind`, `year_starts_on`, `year_ends_on` | İlerleme = eşleşen "Gerçekleşti" faaliyet sayısı (hesaplanır, sayaç kolonu YOK) |
| `committee_projects` | `committee_id`, `period_id`, `title`, `description`, `owner_id`, `status` (`planlandi`/`devam`/`beklemede`/`tamamlandi`/`iptal`), `starts_on`, `ends_on`, `goal_id?` | |
| `committee_tasks` | `committee_id`, `project_id?`, `title`, `description`, `status` (`yapilacak`/`devam`/`engelli`/`tamamlandi`), `priority` (`dusuk`/`normal`/`yuksek`), `starts_on?`, `due_on?`, `completed_at`, `created_by`, `source_decision_id?`, `sort_order` | Projesiz görev mümkün (komite geneli) |
| `committee_task_assignees` | `task_id`, `user_id` | Çoklu sorumlu |
| `committee_activities` | `committee_id`, `project_id?`, `kind` (`toplanti`/`organizasyon_buyuk`/`organizasyon_kucuk`/`etkinlik`/`son_tarih`/`diger`), `title`, `description`, `starts_at`, `ends_at`, `all_day`, `location`, `online_url`, `status` (`planlandi`/`gerceklesti`/`iptal`), `goal_id?`, `published_event_id?`→events | Takvimin ana kaynağı |
| `meeting_agenda_items` | `activity_id`, `position`, `title`, `notes` | |
| `meeting_attendees` | `activity_id`, `user_id`, `attendance` (`davetli`/`katildi`/`mazeretli`/`katilmadi`) | |
| `meeting_minutes` | `activity_id` (PK), `body` (markdown), `published_at`, `published_by` | Yayınlanınca katılımcılara bildirim |
| `meeting_decisions` | `activity_id`, `position`, `text`, `task_id?` | "Görev'e dönüştür" bağlantısı |
| `committee_audit_log` | `committee_id`, `actor_id`, `entity`, `entity_id`, `action`, `diff jsonb`, `created_at` | Append-only; YK raporu ve "kim neyi değiştirdi" (Faz 4) |
| `calendar_feed_tokens` | `user_id`, `token_hash`, `created_at`, `revoked_at` | Kişisel ICS aboneliği (Faz 3) |

`database.types.ts` her migration sonrası yeniden üretilir.

## 5. Güvenlik mimarisi (proje hafızasındaki derslere göre)

1. **Okuma: RLS ile client'tan.** SECURITY DEFINER yardımcılar
   (`security_hardening_step2` desenine uygun: `check_user_id = auth.uid()` koşulu
   ile, başkasının yetkisini sorgulama sızıntısı yok):
   - `can_view_all_committees(uid)` — `is_admin(uid)` VEYA aktif dönemde
     `board_positions`'ta herhangi bir kaydı var (YK/DK, asıl/yedek)
   - `is_committee_member(uid, committee_id)` — aktif dönemde üye mi
   - `is_committee_chair(uid, committee_id)`
   - `can_view_committee(uid, committee_id)` = `can_view_all_committees` OR member
   Her tablonun SELECT politikası `can_view_committee(auth.uid(), committee_id)`.
   Alt tablolar (`meeting_*`, `committee_task_assignees`) için de aynı kontrol
   parent üzerinden — **self-referencing policy yazma** (42P17 dersi).
2. **Yazma: yalnızca API route'larından (service role).** `authenticated` rolüne
   INSERT/UPDATE/DELETE politikası **hiç verilmez** (`brand_code_usages` deseni).
   Gerekçe: (a) karar 4'teki "üye sadece kendi görevinin **durumunu**" kuralı kolon
   seviyesinde RLS ile güvenilir kurulamıyor (kolon REVOKE dersi); (b) bildirim,
   e-posta ve audit log yazma sunucuda tek yerden yapılmalı.
   - Yeni yardımcı: `src/lib/requireCommitteeRole.ts` (`requireStaff` gibi):
     token → kullanıcı → aktif dönem → rol (`chair` / `member` / `assignee` / `board`).
3. **profiles ifşası:** Kişi seçiciler ve listeler `member_profiles` view'ini
   kullanır; ad, avatar dışında kolon çekilmez.
4. **Migration'lar uygulandıktan sonra doğrulanır** (`pg_policies`, `has_table_privilege`
   ve PostgREST şema önbelleği yenileme — "uyguladım ≠ uygulandı" dersi).

## 6. API route'ları

`src/pages/api/committees/…` altında, hepsi `requireCommitteeRole` ile:

| Route | Rol | İş |
|---|---|---|
| `members` POST/DELETE | başkan | üye ekle/çıkar → bildirim |
| `projects` POST/PATCH/DELETE | başkan | |
| `tasks` POST/PATCH/DELETE | başkan | atama değişince → bildirim + e-posta |
| `tasks/[id]/status` PATCH | başkan **veya atanan** | yalnızca `status` alanı; tamamlanınca başkana bildirim |
| `activities` POST/PATCH/DELETE | başkan | toplantıysa davetlilere bildirim |
| `meetings/[id]/agenda` / `attendance` / `minutes` / `decisions` | başkan | tutanak yayını → katılımcılara bildirim |
| `meetings/decisions/[id]/to-task` POST | başkan | kararı göreve dönüştür |
| `goals` POST/PATCH/DELETE | başkan | |
| `admin/committees/*` | staff (`requireStaff`) | dönem, kurul kadrosu, komite, başkan atama |
| `cron/committee-reminders` GET | `CRON_SECRET` | günlük hatırlatma (Faz 4) |
| `calendar/[token].ics` GET | token | kişisel ICS akışı (Faz 3) |

## 7. Ekranlar

| Yol | İçerik |
|---|---|
| `/komiteler` | Görebildiğim komitelerin kartları: başkan, üye sayısı, hedef ilerlemesi, açık/gecikmiş görev sayısı |
| `/komiteler/[slug]` | Sekmeler: **Genel** (amaç, görevler, özel proje, WhatsApp) · **Projeler** · **Görevler** (Kanban + liste) · **Toplantılar** · **Hedefler** · **Üyeler** |
| `/komiteler/projeler/[id]` | Proje detayı: görevler (Kanban), faaliyetler, ilerleme % |
| `/komiteler/toplantilar/[id]` | Gündem, katılım yoklaması, tutanak (markdown), kararlar (→ görev) |
| `/komiteler/takvim` | **Ay / Hafta / Ajanda** görünümleri; komite renkleri; filtre: komite, kişi, tür, durum, "sadece benim"; faaliyetler + görev son tarihleri |
| `/komiteler/islerim` | Bana atanmış görevler (gecikmiş / bu hafta / sonra), katılacağım toplantılar, ICS abonelik linki |
| `/komiteler/yk` | (YK) Tüm komiteler: hedef ilerlemesi, gecikmiş işler, son 30 günün toplantıları; yazdırılabilir **dönem raporu** |
| `admin.tsx` → "Komiteler" sekmesi | Dönem, kurul kadrosu, komite tanımları, başkan atama (`TabsTrigger`'ı unutma dersi) |

- Navigation: "Komitelerim" menü öğesi yalnızca komite üyesi veya YK olana görünür
  (sadece UX; güvenlik RLS'te).
- Takvim için yeni kütüphane eklenmez: `date-fns` ile ay ızgarası + ajanda listesi.
  Haftalık zaman çizelgesi gerekirse Faz 5'te değerlendirilir.
- Mobil öncelikli: Kanban mobilde sütun sekmeleri / liste görünümü.

## 8. Bildirimler

- **Uygulama içi:** mevcut `notifications` tablosu, yeni `type` değerleri:
  `komite_uyelik`, `gorev_atandi`, `gorev_tamamlandi`, `gorev_yaklasiyor`,
  `gorev_gecikti`, `toplanti_daveti`, `toplanti_degisti`, `tutanak_yayinlandi`.
  `link` ilgili sayfaya gider.
- **E-posta:** `src/lib/mailer.ts`'e yeni şablonlar (aynı Gmail göndereni,
  production dışında log). Anlık: görev atama, toplantı daveti, tutanak.
  **Günlük özet** (Vercel Cron, günde 1 kez sabah 08:00 TR): yarın/3 gün içinde
  son tarihi olan ve gecikmiş görevler — kişi başı tek e-posta, boşsa gönderilmez.
- Gmail günlük gönderim sınırı (~500) bu ölçek için (≈30 kişi) yeterli.
- Kullanıcı bazında e-posta tercihi (kapat/aç) Faz 5.

## 9. Başlangıç verisi

**Migration ile (kişisel veri içermez):** 13 komite + "Yönetim Kurulu / Genel
İşler"; adlar şemadaki gibi (ör. "Spor ve Sportif Etkinlikler", "Eğitim &
Akademik Gelişim"); amaç, görev listeleri, özel projeler ve yıllık hedefler
metinden:

| Komite | Hedef(ler) / özel proje |
|---|---|
| Sosyal Etkinlikler | 4 büyük + 6 küçük sosyal organizasyon |
| Networking & İş Geliştirme | 4 networking buluşması + 2 büyük iş dünyası etkinliği |
| Kariyer & Mentorluk | "EYMEDER Mentor Programı" |
| Genç Mezunlar | Gelecekteki yönetici/gönüllü kadrosu |
| Kültür & Sanat | "EYB Mezunları Kültür-Sanat Buluşmaları" |
| Spor ve Sportif Etkinlikler | 4 spor organizasyonu + düzenli yürüyüş/koşu grupları |
| İletişim & Sosyal Medya | "EYB Mezun Hikâyeleri" (aylık → 12/yıl) |
| Dijital Network & Teknoloji | (Networking ile koordineli) |
| Üye İlişkileri & Üyelik | "Her Mezuna Ulaşalım" |
| Okul & Mezun İlişkileri | "Mezundan Öğrenciye" |
| Sponsorluk & Kurumsal İlişkiler | "EYB Business Network" |
| Sosyal Sorumluluk | "EYB Mezunları Sosyal Sorumluluk Fonu" |
| Eğitim & Akademik Gelişim | (metin yok — eğitim/atölye programı) |

Özel projeler aynı zamanda ilk `committee_projects` kaydı olarak açılır.

**Repoya GİRMEYEN tek seferlik SQL ile (kişisel veri):** kurul kadrosu
(YK 7 asıl + 5 yedek, DK 3 asıl + 3 yedek) ve 13 komitenin başkan/üye atamaları
(şemada **30 farklı kişi**). Kişiler `profiles.full_name` ile eşleştirilir
(`TRIM` + Türkçe büyük/küçük harf normalizasyonu — serbest metin dersi);
script önce **eşleşmeyenleri raporlar**, sonra yalnızca eşleşenleri yazar.
Platformda kaydı olmayanlara (karar 3) kayıt daveti gönderilir; kaydolunca
admin sekmesinden eklenir.

Şemadan dikkat çekenler:
- Orhun Güngördü iki komitenin başkanı (Spor, Üye İlişkileri); Rahşan Pektaş iki
  komitenin başkanı (Okul & Mezun, Sponsorluk) — model destekliyor.
- Banu Biçer Özkul 3, Serra Özkaya ve Melis Zararsız 2'şer komitede.
- Kariyer & Mentorluk sorumlusu Yiğit Taşyumruk **Denetim Kurulu** başkanı; Eğitim
  sorumlusu Aysın Gün **kurul dışı**; ikisi de kendi komitesini başkan olarak yönetir (DK zaten tümünü görür, karar B).

## 10. Fazlar

| Faz | Kapsam | Çıktı |
|---|---|---|
| **1. Temel** | Migration'lar (dönem, kurul, komite, üyelik) + RLS yardımcıları; seed; admin "Komiteler" sekmesi; `/komiteler` ve `/komiteler/[slug]` (Genel + Üyeler); `requireCommitteeRole`; menü öğesi | Herkes kendi komitesini görür |
| **2. İş takibi** | Projeler, görevler, çoklu sorumlu, Kanban + liste, `tasks/[id]/status`, `/komiteler/islerim`, anlık uygulama içi bildirim | Komiteler iş girmeye başlar |
| **3. Takvim & toplantı** | Faaliyetler, `/komiteler/takvim` (ay/hafta/ajanda + filtreler), toplantı sayfası (gündem, yoklama, tutanak, kararlar → görev), ICS indir + kişisel ICS akışı | Tam takvim ve toplantı yönetimi |
| **4. Hedef, rapor, e-posta** | Hedef ilerlemesi, `/komiteler/yk` paneli + yazdırılabilir dönem raporu, audit log, e-posta şablonları + günlük özet cron'u | YK raporlaması |
| **5. Genişleme** | Faaliyeti `/events`'e yayınlama, komiteler arası ortak proje, görev yorumları/dosya ekleri, e-posta tercihleri, Gantt/zaman çizelgesi | İhtiyaca göre |

İlk 3 faz bitince sistem gerçek kullanıma hazırdır. Her faz ayrı PR.

**Faz 5 kapsamı (kullanıcı kararı, 2026-12-04):** komiteler arası ortak proje
seçilmedi. Diğer dördü sırayla ayrı PR:

- **5a — Etkinliklere yayınlama.** Yalnızca planlanmış, bugün veya ileri tarihli
  `organizasyon_buyuk` / `organizasyon_kucuk` / `etkinlik` / `diger` faaliyetler
  (toplantı ve son tarih iç kayıttır). Başkan gönderir → onaysız `events` satırı
  (organizer = başkan) → **admin/moderatör mevcut admin "Etkinlikler" sekmesinden
  onaylar** (kullanıcı kararı: admin onayı). Başlık/tarih/yer faaliyetten gelir ve
  faaliyet düzenlenince eşitlenir; iptal edilen faaliyetin etkinliği silinmez, başlığı
  "İPTAL: " ile işaretlenir. Herkese açık açıklama ve kapasite yalnızca etkinlikte.
  Zaman/yer değişir ya da iptal olursa katılacağını bildirenlere bildirim. Yayındaki
  faaliyet silinemez (önce etkinlikten kaldırılır). DB trigger'ı staff olmayanın
  `is_approved`'ı değiştirmesini ve komiteye bağlı etkinliği istemciden düzenlemesini
  engeller.
- **5b — Görev yorumları ve ekler.** Yeni görev sayfası `/komiteler/gorevler/[id]`
  (görev bildirimleri artık buraya gider). Yorum ve dosyayı komite üyeleri ekler; YK/DK/
  admin okur ve indirir (karar D). Yorumu yazanı düzenler, yazanı ya da başkan siler;
  dosyada da aynı. Yeni yorumda sorumlular, başkan ve önceki yorumcular uygulama içi
  bildirim alır (e-posta yok). Dosyalar özel `committee-files` bucket'ında; istemciye
  storage politikası yok, yükleme/indirme API'nin verdiği imzalı URL'lerle. Sınır:
  10 MB, görev başına 20 dosya; PDF, görsel, Office/LibreOffice, TXT, CSV (tür uzantıdan).
- **5c — E-posta tercihleri.** Profil sayfasında "Komite e-postaları" kartı: **anlık
  e-postalar** (görev atama, toplantı daveti/değişikliği, tutanak, yayın onayı) ve
  **sabah özeti** ayrı ayrı açılıp kapanır; varsayılan ikisi de açık. Uygulama içi
  bildirimler tercihten etkilenmez. Kart yalnızca komite e-postası alabilecek kişilere
  (komite üyesi, YK/DK, admin/moderatör) görünür. Her komite e-postasının altında
  tercih bağlantısı (`/profile#e-posta-tercihleri`).
- **5d — Zaman çizelgesi.** Yeni kütüphane yok; çubuklar yüzdeyle konumlanır
  (`src/lib/committees/timeline.ts`). Komite sayfası → Projeler sekmesinde "Kartlar /
  Zaman çizelgesi" seçimi: her projenin çubuğu ve altında görevleri, en sonda projesiz
  görevler. YK paneli: tüm komitelerin projeleri komite başlıklarıyla (görevler komite
  sayfasında). 3/6/12 aylık pencere, ileri/geri ve "Bugün"; bugün çizgisi. Renk durumdan
  (bitişi geçen açık proje/görev gecikmiş). Tek tarihli kayıt işaret olarak, tarihsizler
  sayı olarak gösterilir. Veritabanı değişikliği yok.

## 11. Test & doğrulama

- **Vitest (saf fonksiyonlar, `src/lib/committees/`):** yetki çözümü
  (rol → izinler), görev durum geçişleri, hedef ilerleme hesabı, takvim ızgarası
  üretimi (ay başı/haftanın pazartesi başlaması, TR saat dilimi, gün taşan
  faaliyetler), hatırlatma seçimi (yaklaşan/gecikmiş), ICS üretimi (escape,
  UTC dönüşümü), isim normalizasyonu (seed eşleştirme).
- **RLS doğrulaması:** her migration sonrası 3 test kullanıcısıyla (başkan, üye,
  komite dışı) SELECT/INSERT denemeleri — komite dışı 0 satır, üye yazamaz.
- **Playwright:** takvim, Kanban, toplantı sayfası ekran görüntüsü (mobil + masaüstü).

## 12. Açık sorular

Yok — ilk turdaki A–F soruları 2026-12-04'te cevaplandı (Bölüm 2).

-- Bildirim türü kısıtı komite modülünün türlerini içermiyordu.
--
-- notifications.type ilk migration'dan (20260411190644) beri yalnızca 7 tür
-- kabul ediyor. Komite modülü (Faz 1–4) bildirimlerini service role ile
-- komite_uyelik, gorev_atandi, toplanti_daveti … türleriyle yazıyor; kısıt
-- bu satırları reddettiği için uygulama içi komite bildirimlerinin HİÇBİRİ
-- yazılamadı (hata yalnızca sunucu loguna düştü, işlem geri alınmadı).
--
-- Kısıt yeniden kuruluyor: eski 7 tür + komite türleri + Faz 5 türleri
-- (etkinlik onayı/değişikliği, görev yorumu). Yeni tür eklerken bu liste ve
-- src/lib/committees/notify.ts birlikte güncellenmeli.
--
-- Geri alma: kısıtı eski 7 türlük listeyle yeniden kurmak (önce o türlerin
-- dışındaki satırlar silinmeli).

ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS notifications_type_check;
ALTER TABLE public.notifications ADD CONSTRAINT notifications_type_check CHECK (
  type IN (
    'message', 'event_rsvp', 'job_application', 'mentorship_request', 'group_join', 'post_like', 'comment',
    'komite_uyelik', 'komite_baskanlik',
    'gorev_atandi', 'gorev_tamamlandi', 'gorev_yaklasiyor', 'gorev_gecikti', 'gorev_yorum',
    'toplanti_daveti', 'toplanti_degisti', 'tutanak_yayinlandi',
    'etkinlik_onay', 'etkinlik_degisti'
  )
);

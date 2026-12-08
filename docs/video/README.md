# Komite & Proje Takip eğitim videosu

`komite-egitim.mp4`: 10 dk 39 sn, 1920x1080, Türkçe yapay zekâ seslendirmesi (Microsoft Edge `tr-TR-EmelNeural`, %110 hız).
Kaynak: Aralık 2026 kullanım eğitimi sunumu (`komite-egitim.html`).

| Yol | İçerik |
|---|---|
| `komite-egitim-video-senaryosu.md` | Senaryo: 27 sahne, her sahnenin görseli ve anlatım metni |
| `gorseller/` | Eğitimdeki ekran görüntüleri (`01`–`29`, örnek verili) ve logo |
| `ses/sahne-*.mp3`, `ses/sahneler.json` | Sahne başına seslendirme ve süreleri |
| `kareler/` | Sahne kareleri (PNG) ve `kareler.json` (sahne → kare eşlemesi) |
| `araclar/` | Videoyu yeniden üreten betikler |

MP4 ve MP3 dosyaları Git LFS ile saklanıyor (`git lfs install` gerekir).

## Yeniden üretmek

Windows'ta Microsoft Edge kurulu olmalı (kareler headless Edge ile çiziliyor).

```powershell
cd docs/video/araclar
npm install
npm run ses       # senaryodaki anlatımı seslendirir (ses/ klasörüne)
npm run kareler   # sahne karelerini üretir (kareler/ klasörüne)
npm run video     # sahneleri birleştirip komite-egitim.mp4'ü yazar
```

Tek sahneyi değiştirmek için: senaryoda metni düzeltin, `npm run ses` çalıştırın (tüm sahneleri yeniden seslendirir), sonra yalnızca o sahneyi birleştirin:

```powershell
node video.mjs .. 2.5
```

Bu komut `_parcalar/` altındaki diğer sahne parçalarını kullanır. Parçalar repoda tutulmadığı için temiz bir klonda önce `npm run video` ile hepsini üretin. Kart içerikleri (başlık, roller tablosu, SSS…) `kareler.mjs` içinde yazılı.

**Not:** Seslendirme, Edge'in sesli okuma servisini kullanan resmi olmayan `msedge-tts` paketiyle yapılıyor; Microsoft bu yolu ileride kapatabilir.

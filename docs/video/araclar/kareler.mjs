// Her sahne için 1920x1080 PNG kareleri üretir: HTML yazar, headless Edge ile ekran görüntüsü alır.
// Kullanım: node kareler.mjs <docs/video klasörü>
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const VIDEO = process.argv[2];
const IMG = path.join(VIDEO, "gorseller");
const OUT = path.join(VIDEO, "kareler");
const HTML = path.join(OUT, "_html");
fs.mkdirSync(HTML, { recursive: true });
const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
// Açık Edge oturumuna bağlanmasın diye ayrı, geçici bir profil.
const PROFILE = path.join(os.tmpdir(), "eymeder-video-edge-profil");
const img = (n) => pathToFileURL(path.join(IMG, n)).href;

const CHAPTERS = {
  0: "GİRİŞ",
  1: "BAŞLARKEN",
  2: "PROJELER VE GÖREVLER",
  3: "TOPLANTILAR VE FAALİYETLER",
  4: "KİŞİSEL ARAÇLAR",
  5: "YÖNETİM KURULU İÇİN",
  6: "KAPANIŞ",
};

const CSS = `
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1920px;height:1080px;overflow:hidden}
body{font-family:"Segoe UI",system-ui,sans-serif;background:#f8fafc;color:#0f172a;display:flex;flex-direction:column}
.top{height:128px;padding:30px 72px 0;display:flex;justify-content:space-between;align-items:flex-start}
.kicker{font-size:20px;font-weight:700;letter-spacing:.14em;color:#2563eb}
.title{font-size:46px;font-weight:700;margin-top:4px;color:#0f172a}
.brand{font-size:20px;color:#64748b;margin-top:6px}
.brand b{color:#1e3a8a}
.stage{flex:1;display:flex;align-items:center;justify-content:center;gap:48px;padding:16px 72px 44px}
.shot{background:#fff;border:1px solid #e2e8f0;border-radius:18px;box-shadow:0 18px 50px rgba(15,23,42,.12);padding:18px;display:flex}
.shot img{display:block;object-fit:contain;border-radius:8px}
.col{display:flex;flex-direction:column;gap:36px;align-items:center}
.card{background:#fff;border:1px solid #e2e8f0;border-radius:24px;box-shadow:0 18px 50px rgba(15,23,42,.10)}
`;

const page = (body) => `<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8"><style>${CSS}</style></head><body>${body}</body></html>`;
const header = (ch, title) =>
  `<div class="top"><div><div class="kicker">${CHAPTERS[ch]}</div><div class="title">${title}</div></div>` +
  `<div class="brand"><b>EYMEDER</b> · Komite &amp; Proje Takip</div></div>`;

// Ekran görüntüsü karesi. maxScale: küçük görselleri bulanıklaştırmamak için büyütme sınırı.
function shotFrame(ch, title, files, { layout = "row", maxScale = 1.5 } = {}) {
  const sizes = files.map((f) => jpegSize(path.join(IMG, f)));
  const availW = 1920 - 144 - 36 * files.length - (layout === "row" ? 48 * (files.length - 1) : 0);
  const availH = 1080 - 128 - 60 - 36 - (layout === "col" ? 36 * (files.length - 1) + 36 * (files.length - 1) : 0);
  let tags;
  if (layout === "row") {
    const sumW = sizes.reduce((a, s) => a + s.w, 0);
    const maxH = Math.max(...sizes.map((s) => s.h));
    const k = Math.min(availW / sumW, availH / maxH, maxScale);
    tags = files.map((f, i) => `<div class="shot"><img src="${img(f)}" width="${Math.round(sizes[i].w * k)}" height="${Math.round(sizes[i].h * k)}"></div>`);
    return page(header(ch, title) + `<div class="stage">${tags.join("")}</div>`);
  }
  const sumH = sizes.reduce((a, s) => a + s.h, 0);
  const maxW = Math.max(...sizes.map((s) => s.w));
  const k = Math.min(availW / maxW, availH / sumH, maxScale);
  tags = files.map((f, i) => `<div class="shot"><img src="${img(f)}" width="${Math.round(sizes[i].w * k)}" height="${Math.round(sizes[i].h * k)}"></div>`);
  return page(header(ch, title) + `<div class="stage"><div class="col">${tags.join("")}</div></div>`);
}

function jpegSize(file) {
  const b = fs.readFileSync(file);
  let i = 2;
  while (i < b.length) {
    if (b[i] !== 0xff) { i++; continue; }
    const m = b[i + 1];
    if (m >= 0xc0 && m <= 0xc3) return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) };
    i += 2 + b.readUInt16BE(i + 2);
  }
  throw new Error("boyut okunamadı: " + file);
}

// --- Metin kartları ---
const titleCard = () => page(`
<div style="flex:1;display:flex;align-items:center;justify-content:center">
 <div class="card" style="width:1500px;padding:80px 100px;display:flex;align-items:center;gap:80px">
  <img src="${img("logo.jpg")}" style="width:640px;margin:-40px -30px">
  <div>
   <div class="kicker" style="font-size:24px">EYMEDER · KULLANIM EĞİTİMİ</div>
   <div style="font-size:84px;font-weight:800;line-height:1.05;margin:18px 0 26px;color:#1e3a8a">Komite &amp;<br>Proje Takip</div>
   <div style="font-size:30px;color:#475569;line-height:1.4">Komiteler, projeler, görevler,<br>toplantılar ve hedefler tek yerde.</div>
   <div style="margin-top:34px;display:inline-block;background:#eff6ff;color:#2563eb;font-weight:700;font-size:26px;padding:12px 26px;border-radius:999px">Menü › Komiteler</div>
  </div>
 </div>
</div>`);

const li = (icon, color, t) =>
  `<li style="display:flex;gap:18px;align-items:flex-start;font-size:34px;line-height:1.35;margin-bottom:30px"><span style="color:${color};font-weight:800;width:30px;flex:none">${icon}</span><span>${t}</span></li>`;
const beforeAfter = () => {
  const before = ["Görevler WhatsApp mesajlarında kayboluyor", "Kim neyi, ne zamana kadar yapacak belirsiz", "Toplantı kararları farklı dosyalarda", "YK durumu tek tek sorarak öğreniyor", "Dönem sonu raporu elle derleniyor"];
  const after = ["Her görevin sorumlusu, son tarihi ve durumu var", "Yorumlar ve dosyalar görevin içinde", "Gündem, katılım, tutanak ve kararlar toplantı sayfasında", "YK Paneli tüm komiteleri tek ekranda gösteriyor", "Dönem raporu tek tıkla hazır"];
  return page(header(0, "Bu modül neyi çözüyor?") + `
<div class="stage" style="flex-direction:column;gap:48px">
 <div style="display:flex;gap:48px;width:100%">
  <div class="card" style="flex:1;padding:48px 56px"><div style="font-size:26px;font-weight:700;color:#e11d48;letter-spacing:.1em;margin-bottom:30px">BUGÜNE KADAR</div><ul style="list-style:none">${before.map((t) => li("✕", "#e11d48", t)).join("")}</ul></div>
  <div class="card" style="flex:1;padding:48px 56px;border-color:#bfdbfe"><div style="font-size:26px;font-weight:700;color:#059669;letter-spacing:.1em;margin-bottom:30px">ARTIK</div><ul style="list-style:none">${after.map((t) => li("✓", "#059669", t)).join("")}</ul></div>
 </div>
 <div style="text-align:center;font-size:28px;color:#1e3a8a;font-weight:600">WhatsApp grupları sohbet için kalabilir; karar, görev ve dosyanın yeri artık burası.</div>
</div>`);
};

const rolesTable = () => {
  const Y = `<span style="color:#059669;font-weight:800">✓</span>`;
  const N = `<span style="color:#cbd5e1">–</span>`;
  const rows = [
    ["Kendi komitesini görme", Y, Y, Y, Y],
    ["Diğer komiteleri görme", N, N, Y, Y],
    ["Görevin durumunu değiştirme", "kendi görevi", Y, N, Y],
    ["Görevlere yorum ve dosya ekleme", Y, Y, N, Y],
    ["Proje, görev, faaliyet, hedef oluşturma", N, Y, N, Y],
    ["Gündem, katılım, tutanak, kararlar", N, Y, N, Y],
    ["Komiteye üye ekleme / çıkarma", N, Y, N, Y],
    ["Faaliyeti Etkinlikler'e gönderme", N, Y, N, Y],
    ["Etkinlik yayınını onaylama, başkan atama", N, N, N, Y],
    ["YK Paneli ve dönem raporu", N, N, Y, Y],
  ];
  const td = (c, i) => `<td style="padding:13px 20px;border-top:1px solid #e2e8f0;${i ? "text-align:center;font-size:30px" : "font-size:26px"}${typeof c === "string" && c.length > 3 && i ? ";font-size:20px;color:#475569" : ""}">${c}</td>`;
  return page(header(1, "Roller ve yetkiler") + `
<div class="stage" style="flex-direction:column;gap:22px">
 <div class="card" style="padding:18px 30px;width:1700px">
  <table style="width:100%;border-collapse:collapse">
   <tr style="font-size:22px;font-weight:700;color:#1e3a8a"><th style="text-align:left;padding:12px 20px">&nbsp;</th><th>Komite üyesi</th><th>Komite başkanı</th><th>YK / DK üyesi</th><th style="background:#eff6ff;border-radius:10px">Admin</th></tr>
   ${rows.map((r) => `<tr>${r.map(td).join("")}</tr>`).join("")}
  </table>
 </div>
 <div style="font-size:22px;color:#475569">YK/DK üyeleri tüm komiteleri yalnızca okur. Adminler her komitede başkanla aynı yetkiye sahiptir.</div>
</div>`);
};

const step = (n, t, d) =>
  `<div class="card" style="flex:1;padding:44px 40px;text-align:center"><div style="width:84px;height:84px;border-radius:50%;background:#2563eb;color:#fff;font-size:40px;font-weight:800;display:flex;align-items:center;justify-content:center;margin:0 auto 26px">${n}</div><div style="font-size:34px;font-weight:700;margin-bottom:16px">${t}</div><div style="font-size:24px;color:#475569;line-height:1.45">${d}</div></div>`;
const arrow = `<div style="font-size:60px;color:#94a3b8;align-self:center">→</div>`;
const publishFlow = () => page(header(3, "Faaliyeti Etkinlikler'de yayınlamak") + `
<div class="stage" style="flex-direction:column;gap:40px">
 <div style="display:flex;gap:28px;width:1700px">
  ${step(1, "Başkan gönderir", "Faaliyet sayfasında “Etkinliklere gönder”; açıklama ve kapasite girilir.")}${arrow}
  ${step(2, "Admin onaylar", "Onaya kadar kartta “Onay bekliyor” görünür.")}${arrow}
  ${step(3, "Mezunlar katılır", "Etkinlik sitenin Etkinlikler sayfasında yayında; katılım sayıları karta yansır.")}
 </div>
 <div style="font-size:24px;color:#475569">Toplantılar ve son tarihler yayınlanamaz; yalnızca ileri tarihli, planlanmış faaliyetler gönderilir.</div>
</div>`);

const rhythmCol = (who, when, items) =>
  `<div class="card" style="flex:1;padding:44px 44px"><div style="font-size:34px;font-weight:800;color:#1e3a8a">${who}</div><div style="font-size:20px;font-weight:700;letter-spacing:.1em;color:#2563eb;margin:8px 0 30px">${when}</div><ul style="list-style:none">${items.map((t) => li("•", "#2563eb", t)).join("")}</ul></div>`;
const rhythm = () => page(header(6, "Çalışma ritmi") + `
<div class="stage"><div style="display:flex;gap:48px;width:100%">
 ${rhythmCol("Komite üyesi", "HAFTADA BİRKAÇ KEZ", ["İşlerim'e bakın, gecikmişleri önceliklendirin", "Görevin durumunu güncelleyin", "Gelişmeyi ve dosyaları görevin altına yazın"])}
 ${rhythmCol("Komite başkanı", "HER TOPLANTIDA", ["Toplantıdan önce gündemi girin", "48 saat içinde katılım, tutanak, kararlar", "Kararları göreve dönüştürün", "Biten faaliyeti “Gerçekleşti” yapın"])}
 ${rhythmCol("YK / DK", "YK TOPLANTISI ÖNCESİ", ["YK Paneli'nde gecikmelere bakın", "Hedef ilerlemesini inceleyin", "Gerektiğinde dönem raporunu yazdırın"])}
</div></div>`);

const qa = (q, a) =>
  `<div class="card" style="padding:36px 44px"><div style="font-size:30px;font-weight:700;margin-bottom:14px">${q}</div><div style="font-size:25px;color:#475569;line-height:1.45">${a}</div></div>`;
const faq = () => page(header(6, "Sık sorulanlar") + `
<div class="stage"><div style="display:grid;grid-template-columns:1fr 1fr;gap:32px;width:1760px">
 ${qa("Menüde “Komiteler” görünmüyor.", "Henüz bir komiteye eklenmemişsiniz. Başkanınızdan sizi eklemesini isteyin.")}
 ${qa("Hedef ilerlemesi artmıyor.", "Faaliyetin durumunu “Gerçekleşti” yapın; türü hedefle uyuşmalı.")}
 ${qa("Etkinlik sitede görünmüyor.", "Admin onayı sürüyor; kartta “Onay bekliyor” yazar.")}
 ${qa("Çok e-posta geliyor.", "Profil › Komite e-postaları kartından kapatabilirsiniz; zil bildirimleri sürer.")}
</div></div>`);

const rule = (a, b) => `<div style="display:flex;gap:18px;align-items:center;font-size:32px;margin-bottom:22px"><b style="color:#1e3a8a">${a}</b><span style="color:#94a3b8">→</span><span>${b}</span></div>`;
const endCard = () => page(`
<div style="flex:1;display:flex;align-items:center;justify-content:center">
 <div class="card" style="width:1500px;padding:70px 100px;display:flex;gap:80px;align-items:center">
  <div style="flex:1">
   <div class="kicker" style="font-size:24px">BAŞLAMAK İÇİN</div>
   <div style="font-size:54px;font-weight:800;color:#1e3a8a;margin:14px 0 40px;white-space:nowrap">Menü › Komiteler › İşlerim</div>
   ${rule("Görev", "sorumlu + son tarih")}${rule("Gelişme", "görevin altına yorum")}${rule("Toplantı", "gündem, tutanak, karar")}${rule("Biten faaliyet", "“Gerçekleşti”")}
  </div>
  <img src="${img("logo.jpg")}" style="width:460px;margin:-30px -30px">
 </div>
</div>`);

// Sahne → kareler. Her kare: [dosya adı, html, ağırlık (sahne süresindeki payı)]
const S = (ch, title, files, opt) => shotFrame(ch, title, files, opt);
const plan = {
  "0.1": [titleCard()],
  "0.2": [beforeAfter()],
  "1.1": [rolesTable()],
  "1.2": [S(1, "Komiteler sayfası", ["01.jpg"])],
  "1.3": [S(1, "Komite sayfası ve sekmeler", ["02.jpg"])],
  "2.1": [S(2, "Projeler", ["03.jpg"])],
  "2.2": [S(2, "Zaman çizelgesi", ["04.jpg"])],
  "2.3": [S(2, "Görevler panosu", ["05.jpg"])],
  "2.4": [S(2, "Yeni görev oluşturma", ["06.jpg"])],
  "2.5": [S(2, "Görev sayfası: yorumlar ve dosyalar", ["07.jpg"]), S(2, "Görev sayfası: yorumlar ve dosyalar", ["08.jpg"])],
  "3.1": [S(3, "Faaliyetler", ["09.jpg"])],
  "3.2": [S(3, "Yeni toplantı veya faaliyet", ["10.jpg"])],
  "3.3": [S(3, "Toplantı sayfası: gündem", ["11.jpg"])],
  "3.4": [S(3, "Katılım", ["12.jpg"]), S(3, "Tutanak ve kararlar", ["13.jpg"])],
  "3.5": [S(3, "Faaliyeti Etkinlikler'de yayınlamak", ["14.jpg", "15.jpg"], { layout: "col" }), publishFlow()],
  "3.6": [S(3, "Hedefler", ["16.jpg"])],
  "3.7": [S(3, "Üyeler", ["17.jpg"])],
  "4.1": [S(4, "İşlerim", ["18.jpg"])],
  "4.2": [S(4, "Ortak takvim", ["19.jpg"]), S(4, "Takvim aboneliği", ["20.jpg"])],
  "4.3": [S(4, "Bildirimler", ["21.jpg"]), S(4, "E-posta tercihleri", ["22.jpg"])],
  "4.4": [S(4, "Mobilde de aynı ekranlar", ["23.jpg", "24.jpg", "25.jpg"])],
  "5.1": [S(5, "YK Paneli", ["26.jpg"])],
  "5.2": [S(5, "Proje zaman çizelgesi", ["27.jpg"]), S(5, "Gecikmeler ve son değişiklikler", ["28.jpg"])],
  "5.3": [S(5, "Dönem faaliyet raporu", ["29.jpg"])],
  "6.1": [rhythm()],
  "6.2": [faq()],
  "6.3": [endCard()],
};

const index = {};
for (const [id, frames] of Object.entries(plan)) {
  index[id] = [];
  frames.forEach((html, i) => {
    const name = `sahne-${id}-${i + 1}`;
    const htmlFile = path.join(HTML, name + ".html");
    const png = path.join(OUT, name + ".png");
    fs.writeFileSync(htmlFile, html);
    fs.rmSync(png, { force: true });
    execFileSync(EDGE, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1",
      `--user-data-dir=${PROFILE}`, "--window-size=1920,1080", "--allow-file-access-from-files",
      `--screenshot=${png}`, pathToFileURL(htmlFile).href], { stdio: "ignore" });
    // Edge komut döndükten sonra yazabiliyor: dosya oluşup boyutu sabitlenene kadar bekle.
    let last = -1;
    for (let t = 0; t < 120; t++) {
      const size = fs.existsSync(png) ? fs.statSync(png).size : -1;
      if (size > 0 && size === last) break;
      last = size;
      execFileSync("node", ["-e", "setTimeout(()=>{},250)"]);
    }
    if (!fs.existsSync(png)) throw new Error("kare üretilemedi: " + name);
    index[id].push(name + ".png");
  });
  console.log(id, index[id].length, "kare");
}
fs.writeFileSync(path.join(OUT, "kareler.json"), JSON.stringify(index, null, 2));

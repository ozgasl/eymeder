// Senaryodaki her sahnenin anlatımını Emel sesiyle, %110 hızda MP3'e çevirir.
// Kullanım: node seslendir.mjs <senaryo.md> <çıktı klasörü>
import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";
import fs from "node:fs";

const [mdPath, outDir] = process.argv.slice(2);
const md = fs.readFileSync(mdPath, "utf8");

const scenes = [];
let cur = null;
for (const line of md.split(/\r?\n/)) {
  const h = line.match(/^### Sahne (\d+\.\d+): (.+)$/);
  if (h) {
    cur = { id: h[1], title: h[2], text: "" };
    scenes.push(cur);
    continue;
  }
  if (line.startsWith("## ")) cur = null;
  const n = line.match(/^\s*> (.+)$/);
  if (cur && n) cur.text += (cur.text ? " " : "") + n[1].trim();
}

fs.mkdirSync(outDir, { recursive: true });
const BITRATE = 96000;
const manifest = [];
for (const s of scenes) {
  let buf = null;
  for (let attempt = 1; attempt <= 3 && !buf; attempt++) {
    try {
      const tts = new MsEdgeTTS();
      await tts.setMetadata("tr-TR-EmelNeural", OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3);
      const { audioStream } = tts.toStream(s.text, { rate: "+10%" });
      const chunks = [];
      await new Promise((res, rej) => {
        audioStream.on("data", (c) => chunks.push(c));
        audioStream.on("end", res);
        audioStream.on("error", rej);
      });
      tts.close();
      if (chunks.length) buf = Buffer.concat(chunks);
    } catch (e) {
      console.error(`sahne ${s.id} deneme ${attempt}: ${e.message}`);
    }
  }
  if (!buf) throw new Error(`sahne ${s.id} üretilemedi`);
  const file = `sahne-${s.id}.mp3`;
  fs.writeFileSync(`${outDir}/${file}`, buf);
  const seconds = Math.round(((buf.length * 8) / BITRATE) * 10) / 10;
  manifest.push({ id: s.id, title: s.title, file, seconds, words: s.text.split(/\s+/).length });
  console.log(s.id, seconds + "s", s.title);
}
fs.writeFileSync(`${outDir}/sahneler.json`, JSON.stringify(manifest, null, 2));
const total = manifest.reduce((a, m) => a + m.seconds, 0);
console.log(`TOPLAM ${scenes.length} sahne, ${Math.floor(total / 60)} dk ${Math.round(total % 60)} sn`);

// Kareleri ve sahne seslerini birleştirip tek MP4 üretir.
// Kullanım: node video.mjs <docs/video klasörü> [sahne id'leri, virgülle; boşsa hepsi]
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import ffmpeg from "ffmpeg-static";

const VIDEO = process.argv[2];
const only = process.argv[3] ? process.argv[3].split(",") : null;
const SES = path.join(VIDEO, "ses");
const KARE = path.join(VIDEO, "kareler");
const PARCA = path.join(VIDEO, "_parcalar");
fs.mkdirSync(PARCA, { recursive: true });

const FPS = 30;
const LEAD = 0.4; // ses başlamadan önceki sessiz süre
const TAIL = 0.8; // ses bittikten sonra
const XF = 0.5; // aynı sahnedeki kareler arası geçiş
const FADE = 0.3; // sahne başı/sonu beyaza geçiş
const BG = "0xf8fafc";

const scenes = JSON.parse(fs.readFileSync(path.join(SES, "sahneler.json"), "utf8"));
const frames = JSON.parse(fs.readFileSync(path.join(KARE, "kareler.json"), "utf8"));

function audioSeconds(file) {
  let out = "";
  try {
    execFileSync(ffmpeg, ["-hide_banner", "-i", file], { encoding: "utf8", stdio: ["ignore", "ignore", "pipe"] });
  } catch (e) {
    out = String(e.stderr);
  }
  const m = out.match(/Duration: (\d+):(\d+):([\d.]+)/);
  if (!m) throw new Error("süre okunamadı: " + file);
  return +m[1] * 3600 + +m[2] * 60 + +m[3];
}

const list = [];
let k = 0;
for (const s of scenes) {
  const out = path.join(PARCA, `sahne-${s.id}.mp4`);
  list.push(out);
  if (only && !only.includes(s.id)) { k += frames[s.id].length; continue; }
  const audio = path.join(SES, s.file);
  const D = LEAD + audioSeconds(audio) + TAIL;
  const pngs = frames[s.id].map((f) => path.join(KARE, f));
  const n = pngs.length;
  const L = (D + (n - 1) * XF) / n;

  const args = ["-hide_banner", "-loglevel", "error", "-y"];
  for (const p of pngs) args.push("-loop", "1", "-framerate", String(FPS), "-t", L.toFixed(3), "-i", p);
  args.push("-i", audio);

  const parts = [];
  pngs.forEach((_, i) => {
    const F = Math.round(L * FPS);
    // Kareler sırayla hafif yakınlaşır / uzaklaşır (Ken Burns), %4.
    const z = (k + i) % 2 === 0 ? `1+0.04*on/${F}` : `1.04-0.04*on/${F}`;
    parts.push(`[${i}:v]scale=3840:2160,zoompan=z='${z}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=1920x1080:fps=${FPS},setsar=1,format=yuv420p[v${i}]`);
  });
  let last = "v0";
  for (let i = 1; i < n; i++) {
    const off = (i * (L - XF)).toFixed(3);
    parts.push(`[${last}][v${i}]xfade=transition=fade:duration=${XF}:offset=${off}[x${i}]`);
    last = `x${i}`;
  }
  parts.push(`[${last}]trim=0:${D.toFixed(3)},setpts=PTS-STARTPTS,fade=t=in:st=0:d=${FADE}:color=${BG},fade=t=out:st=${(D - FADE).toFixed(3)}:d=${FADE}:color=${BG}[v]`);
  parts.push(`[${n}:a]aresample=48000,adelay=${Math.round(LEAD * 1000)}:all=1,apad,atrim=0:${D.toFixed(3)}[a]`);

  args.push("-filter_complex", parts.join(";"), "-map", "[v]", "-map", "[a]",
    "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-r", String(FPS), "-pix_fmt", "yuv420p",
    "-c:a", "aac", "-b:a", "160k", "-ac", "2", "-ar", "48000", out);
  execFileSync(ffmpeg, args, { stdio: "inherit" });
  console.log(s.id, D.toFixed(1) + "s", n, "kare");
  k += n;
}

const listFile = path.join(PARCA, "liste.txt");
fs.writeFileSync(listFile, list.map((f) => `file '${f.replace(/\\/g, "/")}'`).join("\n"));
const final = path.join(VIDEO, "komite-egitim.mp4");
execFileSync(ffmpeg, ["-hide_banner", "-loglevel", "error", "-y", "-f", "concat", "-safe", "0", "-i", listFile,
  "-c", "copy", "-movflags", "+faststart", final], { stdio: "inherit" });
console.log("BİTTİ", final, (fs.statSync(final).size / 1024 / 1024).toFixed(1) + " MB");

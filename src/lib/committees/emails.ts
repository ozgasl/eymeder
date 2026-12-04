import { formatActivityWhen, formatPeriodDate } from "./format";
import { daysBetween } from "./tasks";
import type { PersonDigest } from "./digest";

// Komite e-postalarının metinleri (düz metin; mevcut mailer gibi). Saf
// fonksiyonlar: gönderim src/lib/committees/committeeMail.ts'de.

export interface EmailContent {
  subject: string;
  text: string;
}

const SIGNATURE = ["", "—", "EYMEDER Komiteler", "Bu e-posta komite üyeliğiniz nedeniyle gönderildi."];

export function absoluteUrl(path: string, baseUrl: string): string {
  return `${baseUrl.replace(/\/+$/, "")}${path.startsWith("/") ? path : `/${path}`}`;
}

export function taskAssignedEmail(input: {
  taskTitle: string;
  committeeName: string;
  dueOn: string | null;
  url: string;
}): EmailContent {
  return {
    subject: `Yeni görev: ${input.taskTitle}`,
    text: [
      `${input.committeeName} komitesinde size bir görev atandı.`,
      "",
      `Görev: ${input.taskTitle}`,
      ...(input.dueOn ? [`Son tarih: ${formatPeriodDate(input.dueOn)}`] : []),
      "",
      `Görevi görmek için: ${input.url}`,
      ...SIGNATURE,
    ].join("\n"),
  };
}

export function meetingInviteEmail(input: {
  title: string;
  committeeName: string;
  activity: { starts_at: string; ends_at: string | null; all_day: boolean };
  location: string | null;
  onlineUrl: string | null;
  url: string;
}): EmailContent {
  return {
    subject: `Toplantı daveti: ${input.title}`,
    text: [
      `${input.committeeName} komitesi toplantısına davet edildiniz.`,
      "",
      `Toplantı: ${input.title}`,
      `Zaman: ${formatActivityWhen(input.activity)}`,
      ...(input.location ? [`Yer: ${input.location}`] : []),
      ...(input.onlineUrl ? [`Çevrim içi: ${input.onlineUrl}`] : []),
      "",
      `Gündem ve ayrıntılar: ${input.url}`,
      ...SIGNATURE,
    ].join("\n"),
  };
}

export function minutesPublishedEmail(input: { title: string; committeeName: string; url: string }): EmailContent {
  return {
    subject: `Tutanak yayınlandı: ${input.title}`,
    text: [
      `${input.committeeName} komitesinin "${input.title}" toplantısının tutanağı yayınlandı.`,
      "",
      `Tutanak ve kararlar: ${input.url}`,
      ...SIGNATURE,
    ].join("\n"),
  };
}

export function eventApprovalEmail(input: {
  title: string;
  committeeName: string;
  activity: { starts_at: string; ends_at: string | null; all_day: boolean };
  url: string;
}): EmailContent {
  return {
    subject: `Onay bekleyen etkinlik: ${input.title}`,
    text: [
      `${input.committeeName} komitesi bir faaliyetini sitenin Etkinlikler sayfasında yayınlamak istiyor.`,
      "",
      `Etkinlik: ${input.title}`,
      `Zaman: ${formatActivityWhen(input.activity)}`,
      "",
      `Onaylamak için admin panelinde Etkinlikler sekmesini açın: ${input.url}`,
      "",
      "—",
      "EYMEDER Komiteler",
      "Bu e-posta site yönetici yetkiniz nedeniyle gönderildi.",
    ].join("\n"),
  };
}

function dueText(due: string, today: string): string {
  const diff = daysBetween(today, due);
  if (diff < 0) return `${-diff} gün gecikti`;
  if (diff === 0) return "bugün";
  if (diff === 1) return "yarın";
  return `${diff} gün sonra`;
}

export function dailyDigestEmail(input: {
  digest: PersonDigest;
  today: string;
  baseUrl: string;
}): EmailContent {
  const { digest, today, baseUrl } = input;
  const lines: string[] = ["Günaydın, komite işlerinizin özeti:"];
  const taskLine = (t: PersonDigest["overdue"][number]) =>
    `• ${t.title} — ${t.committee.name} (son tarih ${t.due_on ? `${formatPeriodDate(t.due_on)}, ${dueText(t.due_on, today)}` : "yok"})`;
  if (digest.overdue.length > 0) {
    lines.push("", `GECİKMİŞ GÖREVLER (${digest.overdue.length})`, ...digest.overdue.map(taskLine));
  }
  if (digest.dueSoon.length > 0) {
    lines.push("", `YAKLAŞAN GÖREVLER (${digest.dueSoon.length})`, ...digest.dueSoon.map(taskLine));
  }
  if (digest.meetingsTomorrow.length > 0) {
    lines.push(
      "",
      `YARINKİ TOPLANTILAR (${digest.meetingsTomorrow.length})`,
      ...digest.meetingsTomorrow.map((m) => `• ${m.title} — ${m.committee.name}, ${formatActivityWhen(m)}`),
    );
  }
  lines.push("", `Tüm işleriniz: ${absoluteUrl("/komiteler/islerim", baseUrl)}`, ...SIGNATURE);

  const parts: string[] = [];
  if (digest.overdue.length > 0) parts.push(`${digest.overdue.length} gecikmiş görev`);
  if (digest.dueSoon.length > 0) parts.push(`${digest.dueSoon.length} yaklaşan görev`);
  if (digest.meetingsTomorrow.length > 0) parts.push(`${digest.meetingsTomorrow.length} toplantı`);
  return { subject: `Komite özeti: ${parts.join(", ")}`, text: lines.join("\n") };
}

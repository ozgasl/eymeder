import { addDays, istanbulDate } from "./calendar";
import { daysBetween, type TaskStatus } from "./tasks";

// Günlük hatırlatmaların saf seçimi (cron/committee-reminders).
//   * Uygulama içi bildirim: son tarihi yarın olan görev → "gorev_yaklasiyor";
//     son tarihi dün olan (ilk gecikme günü) → "gorev_gecikti". Her görev için
//     her olay bir kez.
//   * E-posta özeti: kişi başı tek e-posta — gecikmiş görevler, 3 gün içinde
//     (bugün dahil) son tarihi olanlar ve yarınki toplantılar. Boşsa gönderilmez.

export const DIGEST_HORIZON_DAYS = 3;

export interface DigestTask {
  id: string;
  title: string;
  status: TaskStatus;
  due_on: string | null;
  committee: { name: string; slug: string };
  assigneeIds: string[];
}

export interface DigestMeeting {
  id: string;
  title: string;
  starts_at: string;
  ends_at: string | null;
  all_day: boolean;
  committee: { name: string };
  /** Toplantıya beklenenler (mazeretli olanlar hariç). */
  attendeeIds: string[];
}

export interface PersonDigest {
  overdue: DigestTask[];
  dueSoon: DigestTask[];
  meetingsTomorrow: DigestMeeting[];
}

export interface ReminderNotification {
  userId: string;
  type: "gorev_yaklasiyor" | "gorev_gecikti";
  task: DigestTask;
}

const isOpen = (t: DigestTask) => t.status !== "tamamlandi" && !!t.due_on;

const byDue = (a: DigestTask, b: DigestTask) =>
  (a.due_on ?? "").localeCompare(b.due_on ?? "") || a.title.localeCompare(b.title, "tr");

export function reminderNotifications(tasks: DigestTask[], today: string): ReminderNotification[] {
  const out: ReminderNotification[] = [];
  for (const task of tasks) {
    if (!isOpen(task) || !task.due_on) continue;
    const diff = daysBetween(today, task.due_on);
    const type = diff === 1 ? "gorev_yaklasiyor" : diff === -1 ? "gorev_gecikti" : null;
    if (!type) continue;
    for (const userId of new Set(task.assigneeIds)) out.push({ userId, type, task });
  }
  return out;
}

export function buildDigests(tasks: DigestTask[], meetings: DigestMeeting[], today: string): Map<string, PersonDigest> {
  const digests = new Map<string, PersonDigest>();
  const get = (userId: string) => {
    let d = digests.get(userId);
    if (!d) {
      d = { overdue: [], dueSoon: [], meetingsTomorrow: [] };
      digests.set(userId, d);
    }
    return d;
  };
  const horizon = addDays(today, DIGEST_HORIZON_DAYS);
  for (const task of tasks) {
    if (!isOpen(task) || !task.due_on) continue;
    const bucket = task.due_on < today ? "overdue" : task.due_on <= horizon ? "dueSoon" : null;
    if (!bucket) continue;
    for (const userId of new Set(task.assigneeIds)) get(userId)[bucket].push(task);
  }
  const tomorrow = addDays(today, 1);
  for (const meeting of meetings) {
    if (istanbulDate(meeting.starts_at) !== tomorrow) continue;
    for (const userId of new Set(meeting.attendeeIds)) get(userId).meetingsTomorrow.push(meeting);
  }
  digests.forEach((d) => {
    d.overdue.sort(byDue);
    d.dueSoon.sort(byDue);
    d.meetingsTomorrow.sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  });
  return digests;
}

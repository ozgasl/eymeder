// Komite projeleri ve görevlerinin saf kuralları: durumlar, gecikme, "İşlerim"
// gruplaması, sorumlu farkı, ilerleme. Hem arayüz hem API route'ları buradan
// karar verir; tarih hesapları Europe/Istanbul gününe göredir.

export type TaskStatus = "yapilacak" | "devam" | "engelli" | "tamamlandi";
export type TaskPriority = "dusuk" | "normal" | "yuksek";
export type ProjectStatus = "planlandi" | "devam" | "beklemede" | "tamamlandi" | "iptal";

export const TASK_STATUSES: readonly TaskStatus[] = ["yapilacak", "devam", "engelli", "tamamlandi"];
export const TASK_PRIORITIES: readonly TaskPriority[] = ["yuksek", "normal", "dusuk"];
export const PROJECT_STATUSES: readonly ProjectStatus[] = ["planlandi", "devam", "beklemede", "tamamlandi", "iptal"];

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  yapilacak: "Yapılacak",
  devam: "Devam Ediyor",
  engelli: "Beklemede / Engelli",
  tamamlandi: "Tamamlandı",
};

export const TASK_PRIORITY_LABELS: Record<TaskPriority, string> = {
  yuksek: "Yüksek",
  normal: "Normal",
  dusuk: "Düşük",
};

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  planlandi: "Planlandı",
  devam: "Devam Ediyor",
  beklemede: "Beklemede",
  tamamlandi: "Tamamlandı",
  iptal: "İptal",
};

export const isTaskStatus = (v: unknown): v is TaskStatus => TASK_STATUSES.includes(v as TaskStatus);
export const isTaskPriority = (v: unknown): v is TaskPriority => TASK_PRIORITIES.includes(v as TaskPriority);
export const isProjectStatus = (v: unknown): v is ProjectStatus => PROJECT_STATUSES.includes(v as ProjectStatus);

export interface TaskLike {
  status: TaskStatus;
  priority: TaskPriority;
  due_on: string | null;
  title: string;
}

/** İstanbul'da bugünün tarihi, "YYYY-MM-DD". Sunucu UTC'de çalışsa da gün kaymaz. */
export function todayInIstanbul(now: Date = new Date()): string {
  // en-CA biçimi zaten YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Istanbul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** İki "YYYY-MM-DD" arasındaki gün farkı (b - a). Saat dilimi/DST'den etkilenmez. */
export function daysBetween(a: string, b: string): number {
  const toUtc = (d: string) => {
    const [y, m, day] = d.split("-").map(Number);
    return Date.UTC(y, m - 1, day);
  };
  return Math.round((toUtc(b) - toUtc(a)) / 86_400_000);
}

export function isOverdue(task: Pick<TaskLike, "status" | "due_on">, today: string): boolean {
  return task.status !== "tamamlandi" && !!task.due_on && task.due_on < today;
}

/** "3 gün gecikti", "Bugün", "Yarın", "5 gün kaldı" — kartlarda kısa son tarih metni. */
export function dueLabel(due: string | null, today: string): string | null {
  if (!due) return null;
  const diff = daysBetween(today, due);
  if (diff < 0) return `${-diff} gün gecikti`;
  if (diff === 0) return "Bugün";
  if (diff === 1) return "Yarın";
  return `${diff} gün kaldı`;
}

const PRIORITY_RANK: Record<TaskPriority, number> = { yuksek: 0, normal: 1, dusuk: 2 };

/** Sıralama: son tarihi yakın olan önce (tarihsizler sonda), sonra öncelik, sonra ad. */
export function compareTasks(a: TaskLike, b: TaskLike): number {
  if (a.due_on !== b.due_on) {
    if (!a.due_on) return 1;
    if (!b.due_on) return -1;
    return a.due_on < b.due_on ? -1 : 1;
  }
  const p = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
  if (p !== 0) return p;
  return a.title.localeCompare(b.title, "tr");
}

export type MyTaskBucket = "gecikmis" | "bugun" | "bu_hafta" | "sonra" | "tarihsiz" | "tamamlandi";

export const MY_TASK_BUCKET_LABELS: Record<MyTaskBucket, string> = {
  gecikmis: "Gecikmiş",
  bugun: "Bugün",
  bu_hafta: "Önümüzdeki 7 gün",
  sonra: "Daha sonra",
  tarihsiz: "Son tarihi yok",
  tamamlandi: "Tamamlanan",
};

export function myTaskBucket(task: Pick<TaskLike, "status" | "due_on">, today: string): MyTaskBucket {
  if (task.status === "tamamlandi") return "tamamlandi";
  if (!task.due_on) return "tarihsiz";
  const diff = daysBetween(today, task.due_on);
  if (diff < 0) return "gecikmis";
  if (diff === 0) return "bugun";
  if (diff <= 7) return "bu_hafta";
  return "sonra";
}

/** "İşlerim" için kova kova gruplar; boş kovalar atlanır, kovalar sabit sırada. */
export function groupMyTasks<T extends TaskLike>(tasks: T[], today: string): { bucket: MyTaskBucket; tasks: T[] }[] {
  const order: MyTaskBucket[] = ["gecikmis", "bugun", "bu_hafta", "sonra", "tarihsiz", "tamamlandi"];
  return order
    .map((bucket) => ({
      bucket,
      tasks: tasks.filter((t) => myTaskBucket(t, today) === bucket).sort(compareTasks),
    }))
    .filter((g) => g.tasks.length > 0);
}

export function projectProgress(tasks: Pick<TaskLike, "status">[]): { done: number; total: number; percent: number } {
  const total = tasks.length;
  const done = tasks.filter((t) => t.status === "tamamlandi").length;
  return { done, total, percent: total === 0 ? 0 : Math.round((done / total) * 100) };
}

/** Görev düzenlenirken sorumlu listesindeki değişiklik: kime "atandınız" bildirimi gidecek. */
export function diffAssignees(previous: readonly string[], next: readonly string[]): { added: string[]; removed: string[] } {
  const prev = new Set(previous);
  const nxt = new Set(next);
  return {
    added: [...nxt].filter((id) => !prev.has(id)),
    removed: [...prev].filter((id) => !nxt.has(id)),
  };
}

/**
 * Sorumlu, görevi görebilmeli: o komitenin aktif dönem üyesi olmak zorunda
 * (karar: sorumlu platformda kayıtlı biri + görünürlük yalnızca komite/kurul).
 * Komitede olmayan id'leri döndürür; boşsa liste geçerli.
 */
export function invalidAssignees(assigneeIds: readonly string[], committeeMemberIds: ReadonlySet<string>): string[] {
  return [...new Set(assigneeIds)].filter((id) => !committeeMemberIds.has(id));
}

/**
 * Görev durumunu kim değiştirebilir: komite başkanı her görevde, üye yalnızca
 * kendisine atanmış görevde (karar 4). YK/admin salt okunur.
 */
export function canChangeTaskStatus(params: {
  isChair: boolean;
  userId: string;
  assigneeIds: readonly string[];
}): boolean {
  return params.isChair || params.assigneeIds.includes(params.userId);
}

/** Durum değişince completed_at: tamamlandıya geçerken şimdi, çıkarken null, aksi halde aynen. */
export function nextCompletedAt(
  previous: { status: TaskStatus; completed_at: string | null },
  nextStatus: TaskStatus,
  now: Date = new Date(),
): string | null {
  if (nextStatus !== "tamamlandi") return null;
  if (previous.status === "tamamlandi" && previous.completed_at) return previous.completed_at;
  return now.toISOString();
}

import { supabase } from "@/integrations/supabase/client";
import { callApi } from "@/services/committeeService";
import type { ActivityKind, ActivityStatus, Attendance } from "@/lib/committees/calendar";
import type { TaskStatus } from "@/lib/committees/tasks";

// Komite faaliyetleri (takvim) ve toplantılar. Okuma client'tan RLS ile,
// yazma /api/committees/** route'larından. Tutanak taslağını RLS yalnızca
// başkana gösterir; diğerleri için tutanak yayınlanana kadar null gelir.

export interface CommitteeRef {
  id: string;
  slug: string;
  name: string;
  color: string;
}

export interface CommitteeActivity {
  id: string;
  committee_id: string;
  project_id: string | null;
  goal_id: string | null;
  kind: ActivityKind;
  title: string;
  description: string | null;
  starts_at: string;
  ends_at: string | null;
  all_day: boolean;
  location: string | null;
  online_url: string | null;
  status: ActivityStatus;
  published_event_id: string | null;
}

export interface CalendarActivity extends CommitteeActivity {
  committee: CommitteeRef | null;
}

export interface CalendarTask {
  id: string;
  committee_id: string;
  title: string;
  status: TaskStatus;
  due_on: string;
  committee: CommitteeRef | null;
  assignee_ids: string[];
}

export interface AgendaItem {
  id: string;
  position: number;
  title: string;
  notes: string | null;
}

export interface MeetingAttendee {
  user_id: string;
  attendance: Attendance;
}

export interface MeetingDecision {
  id: string;
  position: number;
  text: string;
  task_id: string | null;
}

export interface MeetingMinutes {
  body: string;
  published_at: string | null;
}

/** Faaliyetten /events'e açılmış etkinlik (Faz 5a). */
export interface PublishedEvent {
  id: string;
  is_approved: boolean | null;
  description: string | null;
  capacity: number | null;
  attendees: { status: string | null }[];
}

export interface MeetingDetail extends CalendarActivity {
  period_id: string;
  published_event: PublishedEvent | null;
  agenda: AgendaItem[];
  attendees: MeetingAttendee[];
  decisions: MeetingDecision[];
  minutes: MeetingMinutes | null;
}

export interface UpcomingMeeting extends CalendarActivity {
  my_attendance: Attendance;
}

export interface ActivityInput {
  projectId: string | null;
  goalId: string | null;
  kind: ActivityKind;
  title: string;
  description: string | null;
  startsAt: string;
  endsAt: string | null;
  allDay: boolean;
  location: string | null;
  onlineUrl: string | null;
  status: ActivityStatus;
}

const ACTIVITY_COLUMNS =
  "id, committee_id, project_id, goal_id, kind, title, description, starts_at, ends_at, all_day, location, online_url, status, published_event_id";
const COMMITTEE_EMBED = "committee:committees(id, slug, name, color)";

async function authHeader() {
  const { data: { session } } = await supabase.auth.getSession();
  return { Authorization: `Bearer ${session?.access_token || ""}` };
}

export const committeeMeetingService = {
  async listActivities(committeeId: string, periodId: string): Promise<CommitteeActivity[]> {
    const { data, error } = await supabase
      .from("committee_activities")
      .select(ACTIVITY_COLUMNS)
      .eq("committee_id", committeeId)
      .eq("period_id", periodId)
      .order("starts_at", { ascending: true });
    if (error) throw new Error(error.message);
    return (data ?? []) as CommitteeActivity[];
  },

  /**
   * Takvim aralığına değen faaliyetler (görebildiğim tüm komitelerden).
   * Aralığa sonradan uzanan çok günlü faaliyetler için başlangıç 62 gün geriden alınır.
   */
  async listCalendarActivities(periodId: string, from: string, to: string): Promise<CalendarActivity[]> {
    const lookback = new Date(new Date(from).getTime() - 62 * 86_400_000).toISOString();
    const { data, error } = await supabase
      .from("committee_activities")
      .select(`${ACTIVITY_COLUMNS}, ${COMMITTEE_EMBED}`)
      .eq("period_id", periodId)
      .gte("starts_at", lookback)
      .lt("starts_at", to)
      .order("starts_at", { ascending: true })
      .limit(2000);
    if (error) throw new Error(error.message);
    const fromMs = new Date(from).getTime();
    return ((data ?? []) as unknown as CalendarActivity[]).filter(
      (a) => new Date(a.ends_at ?? a.starts_at).getTime() >= fromMs,
    );
  },

  /** Aralıktaki son tarihli görevler (tarih metinleri: "YYYY-MM-DD"). */
  async listCalendarTasks(periodId: string, fromDate: string, toDate: string): Promise<CalendarTask[]> {
    const { data, error } = await supabase
      .from("committee_tasks")
      .select(`id, committee_id, title, status, due_on, ${COMMITTEE_EMBED}, assignees:committee_task_assignees(user_id)`)
      .eq("period_id", periodId)
      .gte("due_on", fromDate)
      .lte("due_on", toDate)
      .limit(2000);
    if (error) throw new Error(error.message);
    type Row = Omit<CalendarTask, "assignee_ids"> & { assignees: { user_id: string }[] | null };
    return ((data ?? []) as unknown as Row[]).map(({ assignees, ...rest }) => ({
      ...rest,
      assignee_ids: (assignees ?? []).map((a) => a.user_id),
    }));
  },

  async getMeeting(activityId: string): Promise<MeetingDetail | null> {
    const { data, error } = await supabase
      .from("committee_activities")
      .select(
        `${ACTIVITY_COLUMNS}, period_id, ${COMMITTEE_EMBED},
         agenda:meeting_agenda_items(id, position, title, notes),
         attendees:meeting_attendees(user_id, attendance),
         decisions:meeting_decisions(id, position, text, task_id),
         minutes:meeting_minutes(body, published_at),
         published_event:events!committee_activities_published_event_id_fkey(id, is_approved, description, capacity, attendees:event_attendees(status))`,
      )
      .eq("id", activityId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return null;
    const row = data as unknown as MeetingDetail & {
      minutes: MeetingMinutes | MeetingMinutes[] | null;
      published_event: PublishedEvent | PublishedEvent[] | null;
    };
    const publishedEvent = Array.isArray(row.published_event) ? (row.published_event[0] ?? null) : row.published_event;
    const minutes = Array.isArray(row.minutes) ? (row.minutes[0] ?? null) : row.minutes;
    return {
      ...row,
      minutes,
      published_event: publishedEvent ? { ...publishedEvent, attendees: publishedEvent.attendees ?? [] } : null,
      agenda: [...(row.agenda ?? [])].sort((a, b) => a.position - b.position),
      decisions: [...(row.decisions ?? [])].sort((a, b) => a.position - b.position),
      attendees: row.attendees ?? [],
    };
  },

  /** Davetli olduğum, henüz başlamamış (veya bugün başlamış) toplantılar. */
  async listMyUpcomingMeetings(userId: string, periodId: string): Promise<UpcomingMeeting[]> {
    const since = new Date(Date.now() - 12 * 3_600_000).toISOString();
    const { data, error } = await supabase
      .from("committee_activities")
      .select(`${ACTIVITY_COLUMNS}, ${COMMITTEE_EMBED}, me:meeting_attendees!inner(user_id, attendance)`)
      .eq("period_id", periodId)
      .eq("me.user_id", userId)
      .neq("status", "iptal")
      .gte("starts_at", since)
      .order("starts_at", { ascending: true })
      .limit(20);
    if (error) throw new Error(error.message);
    type Row = CalendarActivity & { me: MeetingAttendee[] };
    return ((data ?? []) as unknown as Row[]).map(({ me, ...rest }) => ({
      ...rest,
      my_attendance: me[0]?.attendance ?? "davetli",
    }));
  },

  createActivity: (committeeId: string, input: ActivityInput & { inviteeIds: string[] }) =>
    callApi("/api/committees/activities", "POST", { committeeId, ...input }),
  updateActivity: (activityId: string, input: Partial<ActivityInput>) =>
    callApi("/api/committees/activities", "PATCH", { activityId, ...input }),
  deleteActivity: (activityId: string) => callApi("/api/committees/activities", "DELETE", { activityId }),

  publishEvent: (activityId: string, input: { description: string | null; capacity: number | null }) =>
    callApi("/api/committees/publish-event", "POST", { activityId, ...input }),
  updatePublishedEvent: (activityId: string, input: { description: string | null; capacity: number | null }) =>
    callApi("/api/committees/publish-event", "PATCH", { activityId, ...input }),
  unpublishEvent: (activityId: string) => callApi("/api/committees/publish-event", "DELETE", { activityId }),

  saveAgenda: (activityId: string, items: { title: string; notes: string | null }[]) =>
    callApi("/api/committees/meetings/agenda", "POST", { activityId, items }),
  saveAttendance: (activityId: string, attendees: { userId: string; attendance: Attendance }[]) =>
    callApi("/api/committees/meetings/attendance", "POST", { activityId, attendees }),
  saveMinutes: (activityId: string, body: string, publish: boolean) =>
    callApi("/api/committees/meetings/minutes", "POST", { activityId, body, publish }),
  saveDecisions: (activityId: string, decisions: { id?: string; text: string }[]) =>
    callApi("/api/committees/meetings/decisions", "POST", { activityId, decisions }),
  decisionToTask: (decisionId: string, input: { title?: string; dueOn: string | null; assigneeIds: string[] }) =>
    callApi("/api/committees/meetings/decisions/to-task", "POST", { decisionId, ...input }),

  async getFeedStatus(): Promise<{ active: boolean; createdAt: string | null }> {
    const res = await fetch("/api/committees/calendar/token", { headers: await authHeader() });
    if (!res.ok) return { active: false, createdAt: null };
    return res.json();
  },
  createFeed: (): Promise<{ url: string }> => callApi("/api/committees/calendar/token", "POST", {}),
  revokeFeed: () => callApi("/api/committees/calendar/token", "DELETE", {}),
};

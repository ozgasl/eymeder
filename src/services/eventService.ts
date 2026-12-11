import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

type Event = Database["public"]["Tables"]["events"]["Row"];
type EventInsert = Database["public"]["Tables"]["events"]["Insert"];
type EventUpdate = Database["public"]["Tables"]["events"]["Update"];
type EventAttendee = Database["public"]["Tables"]["event_attendees"]["Row"];

export const eventService = {
  // Get all events
  async getEvents(): Promise<{ data: Event[] | null; error: any }> {
    const { data, error } = await supabase
      .from("events")
      .select(`
        *,
        profiles:member_profiles!events_organizer_id_fkey(id, full_name, avatar_url),
        event_attendees(count)
      `)
      // Herkese açık liste yalnızca onaylı etkinlikler. RLS düzenleyiciye,
      // yöneticilere ve komite etkinliğinde komiteye onaysızı da gösterir;
      // onlar onaysız etkinliği admin panelinden / komite sayfasından görür.
      .eq("is_approved", true)
      .order("event_date", { ascending: true });

    return { data: Array.isArray(data) ? data : [], error };
  },

  // Get upcoming events
  async getUpcomingEvents(limit = 50): Promise<{ data: Event[] | null; error: any }> {
    const { data, error } = await supabase
      .from("events")
      .select(`
        *,
        profiles:member_profiles!events_organizer_id_fkey(id, full_name, avatar_url),
        event_attendees(count)
      `)
      .eq("is_approved", true)
      .gte("event_date", new Date().toISOString())
      .order("event_date", { ascending: true })
      .limit(limit);

    return { data: Array.isArray(data) ? data : [], error };
  },

  // Get past events (archive)
  async getPastEvents(limit = 50): Promise<{ data: Event[] | null; error: any }> {
    const { data, error } = await supabase
      .from("events")
      .select(`
        *,
        profiles:member_profiles!events_organizer_id_fkey(id, full_name, avatar_url),
        event_attendees(count)
      `)
      .eq("is_approved", true)
      .lt("event_date", new Date().toISOString())
      .order("event_date", { ascending: false })
      .limit(limit);

    return { data: Array.isArray(data) ? data : [], error };
  },

  async getEventById(eventId: string) {
    const withCheckIn = await supabase
      .from("events")
      .select(`
        *,
        organizer:member_profiles!events_organizer_id_fkey(id, full_name, avatar_url),
        event_attendees(
          id,
          user_id,
          status,
          created_at,
          checked_in_at,
          user:member_profiles!event_attendees_user_id_fkey(id, full_name, avatar_url, graduation_year, profession, email, phone)
        )
      `)
      .eq("id", eventId)
      .single();

    // Pre-migration safety: if `checked_in_at` is not yet live on DB during deploy window, fall back cleanly.
    if (withCheckIn.error && String(withCheckIn.error.message || "").includes("checked_in_at")) {
      const legacy = await supabase
        .from("events")
        .select(`
          *,
          organizer:member_profiles!events_organizer_id_fkey(id, full_name, avatar_url),
          event_attendees(
            id,
            user_id,
            status,
            created_at,
            user:member_profiles!event_attendees_user_id_fkey(id, full_name, avatar_url, graduation_year, profession, email, phone)
          )
        `)
        .eq("id", eventId)
        .single();
      return { data: legacy.data, error: legacy.error };
    }

    return { data: withCheckIn.data, error: withCheckIn.error };
  },

  async canManageEventCheckIn(userId: string, eventId: string): Promise<boolean> {
    const { data, error } = await supabase.rpc("can_manage_event_checkin", {
      p_user_id: userId,
      p_event_id: eventId,
    });
    if (error) return false;
    return Boolean(data);
  },

  async checkInAttendee(params: {
    eventId: string;
    qrToken?: string | null;
    attendeeUserId?: string | null;
    undo?: boolean;
  }): Promise<{
    ok: boolean;
    code?: string;
    error?: string;
    already_checked_in?: boolean;
    walk_in?: boolean;
    user_id?: string;
    full_name?: string;
    graduation_year?: number | null;
    checked_in_at?: string | null;
  }> {
    const { data, error } = await supabase.rpc("check_in_event_attendee", {
      p_event_id: params.eventId,
      p_qr_token: params.qrToken ?? null,
      p_attendee_user_id: params.attendeeUserId ?? null,
      p_undo: params.undo ?? false,
    });
    if (error) {
      return { ok: false, error: error.message || "Giriş işlemi başarısız oldu." };
    }
    if (data && typeof data === "object" && !Array.isArray(data)) {
      return data as any;
    }
    return { ok: false, error: "Beklenmeyen sunucu yanıtı." };
  },

  // Create event
  async createEvent(event: any): Promise<{ data: Event | null; error: any }> {
    try {
      // Combine date and time into event_date timestamp in Turkey time (UTC+03:00)
      let eventDate = event.date;
      if (event.time) {
        eventDate = `${event.date}T${event.time}:00+03:00`;
      } else {
        eventDate = `${event.date}T00:00:00+03:00`;
      }

      // Map form fields to database columns
      const dbEvent = {
        title: event.title,
        description: event.description || null,
        event_date: eventDate,
        location: event.location || null,
        capacity: event.max_attendees || null,
        image_url: event.image_url || null,
        organizer_id: event.organizer_id,
        is_approved: true, // Default to approved so it shows up immediately
      };

      const { data, error } = await supabase
        .from("events")
        .insert(dbEvent)
        .select()
        .single();

      return { data, error };
    } catch (err: any) {
      console.error("createEvent service error:", err);
      return { data: null, error: err };
    }
  },

  async updateEvent(eventId: string, updates: EventUpdate) {
    const { data, error } = await supabase
      .from("events")
      .update(updates)
      .eq("id", eventId)
      .select()
      .single();

    return { data, error };
  },

  async deleteEvent(eventId: string) {
    const { error } = await supabase
      .from("events")
      .delete()
      .eq("id", eventId);

    return { error };
  },

  async rsvpToEvent(eventId: string, status: "attending" | "maybe" | "not_attending") {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { data: null, error: new Error("Kullanıcı oturumu bulunamadı") };

    const { data, error } = await supabase
      .from("event_attendees")
      .upsert(
        {
          event_id: eventId,
          user_id: user.id,
          status,
        },
        { onConflict: "event_id,user_id" }
      )
      .select()
      .single();

    return { data, error };
  },

  async removeRSVP(eventId: string) {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { error: new Error("Kullanıcı oturumu bulunamadı") };

    const { error } = await supabase
      .from("event_attendees")
      .delete()
      .eq("event_id", eventId)
      .eq("user_id", user.id);

    return { error };
  },

  async getUserRSVP(eventId: string) {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { data: null, error: null };

    const { data, error } = await supabase
      .from("event_attendees")
      .select("*")
      .eq("event_id", eventId)
      .eq("user_id", user.id)
      .maybeSingle();

    return { data, error };
  },

  async getMyEvents() {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { data: [], error: null };

    const { data, error } = await supabase
      .from("events")
      .select(`
        *,
        event_attendees(count)
      `)
      .eq("organizer_id", user.id)
      .order("event_date", { ascending: false });

    return { data, error };
  },
};
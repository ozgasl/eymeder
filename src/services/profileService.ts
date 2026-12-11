import { supabase } from "@/integrations/supabase/client";
import type { Database, Tables } from "@/integrations/supabase/types";
import type { HomeHighlights } from "@/lib/homeHighlights";
import {
  AVATAR_UPLOAD,
  buildObjectPath,
  describeStorageFailure,
  validateUpload,
} from "@/lib/fileUpload";

export interface Profile {
  id: string;
  email: string | null;
  full_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  graduation_year: number | null;
  high_school_graduation_year: number | null;
  school_number: string | null;
  membership_tier: string;
  fonzip_membership_status: string | null;
  fonzip_tags: string | null;
  fonzip_checked_at: string | null;
  department: string | null;
  profession: string | null;
  profession_group: string | null;
  company: string | null;
  country: string | null;
  city: string | null;
  phone: string | null;
  linkedin_url: string | null;
  twitter_url: string | null;
  instagram_url: string | null;
  facebook_url: string | null;
  is_mentor: boolean;
  mentor_bio: string | null;
  mentorship_areas: string[] | null;
  created_at: string;
  updated_at: string;
  // Not a `profiles` column — attached by getMyProfile/getProfileById/
  // getAllProfiles from profile_universities (own rows) or
  // member_profile_universities (someone else's, column-masked).
  profile_universities?: ProfileUniversity[];
}

export interface HomeStats {
  cohort_year: number | null;
  cohort_count: number | null;
  profession_group: string | null;
  profession_group_count: number | null;
  new_this_week_count: number;
  // The member's most shared university / city / country and how many
  // members share it (themselves included); null when they haven't filled
  // the field in.
  university: string | null;
  university_count: number | null;
  city: string | null;
  city_count: number | null;
  country: string | null;
  country_count: number | null;
}

export interface ProfileUniversity {
  id: string;
  profile_id: string;
  university: string;
  department: string | null;
  // "studying" | "graduated" in practice (DB CHECK constraint), typed as
  // string here because the generated Supabase Row type doesn't narrow it.
  status: string | null;
  graduation_year: number | null;
  sort_order: number;
  created_at: string;
}

export interface ProfileUniversityInput {
  university: string;
  department: string | null;
  status: "studying" | "graduated" | null;
  graduation_year: number | null;
}

export interface ProfileUpdate {
  full_name?: string;
  avatar_url?: string | null;
  bio?: string | null;
  department?: string | null;
  profession?: string | null;
  profession_group?: string | null;
  company?: string | null;
  country?: string | null;
  city?: string | null;
  phone?: string | null;
  linkedin_url?: string | null;
  twitter_url?: string | null;
  instagram_url?: string | null;
  facebook_url?: string | null;
  is_mentor?: boolean;
  mentor_bio?: string | null;
  mentorship_areas?: string[] | null;
}

export interface SearchFilters {
  searchTerm?: string;
  graduation_year?: number;
  department?: string;
  profession?: string;
  profession_group?: string;
  city?: string;
}

function normalizeProfile(
  row: Tables<"profiles"> | Database["public"]["Views"]["member_profiles"]["Row"],
  universities: ProfileUniversity[] = []
): Profile {
  return {
    ...row,
    id: row.id ?? "",
    email: row.email ?? null,
    membership_tier: row.membership_tier ?? "mezun_uye",
    is_mentor: Boolean(row.is_mentor),
    created_at: row.created_at ?? "",
    updated_at: row.updated_at ?? "",
    profile_universities: universities,
  };
}

function normalizeUniversity(
  u: Tables<"profile_universities"> | Database["public"]["Views"]["member_profile_universities"]["Row"]
): ProfileUniversity {
  return {
    id: u.id ?? "",
    profile_id: u.profile_id ?? "",
    university: u.university ?? "",
    department: u.department ?? null,
    status: u.status ?? null,
    graduation_year: u.graduation_year ?? null,
    sort_order: u.sort_order ?? 0,
    created_at: u.created_at ?? "",
  };
}

export const profileService = {
  // Get current user's profile
  // Deliberately reads `profiles`, not `member_profiles`: this is the member's
  // OWN row, which the narrowed SELECT policy (20260911130000) always allows
  // and which the profile edit form needs unmasked. The same goes for
  // updateMyProfile below, Navigation and useAccessControl (own
  // membership_tier) and gamificationService.checkAndAwardBadges (own row).
  // Every read of SOMEONE ELSE goes through the view.
  async getMyProfile(): Promise<{ data: Profile | null; error: any }> {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      
      if (!user) {
        return { data: null, error: new Error("Kullanıcı oturumu bulunamadı") };
      }

      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .single();

      if (error || !data) {
        return { data: null, error };
      }

      // Own rows: read `profile_universities` directly, not the masked view —
      // same reasoning as reading `profiles` instead of `member_profiles` above.
      const { data: universities } = await supabase
        .from("profile_universities")
        .select("*")
        .eq("profile_id", user.id)
        .order("sort_order", { ascending: true });

      return { data: normalizeProfile(data, (universities || []).map(normalizeUniversity)), error };
    } catch (error: any) {
      console.error("Get my profile error:", error);
      return { data: null, error };
    }
  },

  // Get profile by ID
  //
  // Read through `member_profiles`, never `profiles`: this is how a member
  // looks at SOMEONE ELSE, and the view is what decides which of that member's
  // columns they may see. It exposes exactly the same column set, so the shape
  // is unchanged — a member without the "Dernek Üyesi" tag simply gets null
  // where the table would have had an e-mail or a phone number.
  async getProfileById(userId: string): Promise<{ data: Profile | null; error: any }> {
    try {
      const { data, error } = await supabase
        .from("member_profiles")
        .select("*")
        .eq("id", userId)
        .single();

      if (error || !data) {
        return { data: null, error };
      }

      // Someone else's rows go through the masked view, same as the profile
      // itself came through member_profiles rather than profiles.
      const { data: universities } = await supabase
        .from("member_profile_universities")
        .select("*")
        .eq("profile_id", userId)
        .order("sort_order", { ascending: true });

      return { data: normalizeProfile(data, (universities || []).map(normalizeUniversity)), error };
    } catch (error: any) {
      console.error("Get profile by ID error:", error);
      return { data: null, error };
    }
  },

  // Update current user's profile
  // Note: there is deliberately no "update any profile" helper. profiles RLS
  // only lets a member write their own row, and staff changes go through the
  // admin API routes with the service role.
  async updateMyProfile(updates: ProfileUpdate): Promise<{ data: Profile | null; error: any }> {
    const { data: { user } } = await supabase.auth.getUser();
    
    if (!user) return { data: null, error: { message: "Not authenticated" } };

    const { data, error } = await supabase
      .from("profiles")
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq("id", user.id)
      .select()
      .single();

    return { data: data ? normalizeProfile(data) : null, error };
  },

  // Replace the signed-in member's university list. Delete-then-insert rather
  // than diffing: a member edits a handful of rows at a time in one form
  // submit, so there's no meaningful "which row is which" to preserve, and a
  // full replace is simpler than upserting against ids the UI doesn't track
  // between adds/removes/reorders.
  async replaceMyUniversities(
    universities: ProfileUniversityInput[]
  ): Promise<{ error: any }> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { error: { message: "Not authenticated" } };

    const { error: deleteError } = await supabase
      .from("profile_universities")
      .delete()
      .eq("profile_id", user.id);

    if (deleteError) {
      console.error("Replace my universities (delete) error:", deleteError);
      return { error: deleteError };
    }

    if (universities.length === 0) {
      return { error: null };
    }

    const { error: insertError } = await supabase
      .from("profile_universities")
      .insert(
        universities.map((u, index) => ({
          ...u,
          profile_id: user.id,
          sort_order: index,
        }))
      );

    if (insertError) {
      console.error("Replace my universities (insert) error:", insertError);
    }
    return { error: insertError };
  },

  // Universities already on file across all members, for the university
  // combobox: any member who types one not in the static seed list
  // (src/lib/turkishUniversities.ts) makes it a suggestion for everyone else
  // from then on. Reads member_profile_universities (university name is
  // unmasked there for any signed-in member), not profile_universities,
  // since a member who isn't a dues-paying member can't read others' rows
  // from the base table directly.
  async getKnownUniversities(): Promise<{ data: string[]; error: any }> {
    try {
      const { data, error } = await supabase
        .from("member_profile_universities")
        .select("university")
        .not("university", "is", null);

      if (error) {
        return { data: [], error };
      }

      const unique = [...new Set((data || []).map((u) => u.university).filter(Boolean) as string[])];
      return { data: unique, error: null };
    } catch (error: any) {
      console.error("Get known universities error:", error);
      return { data: [], error };
    }
  },

  // Search and filter alumni directory
  async searchAlumni(filters: SearchFilters = {}): Promise<{ data: Profile[]; error: any }> {
    try {
      let query = supabase
        .from("member_profiles")
        .select("*")
        .order("created_at", { ascending: false });

      // Filters run against the view's columns, so a masked column cannot be
      // used as an oracle: searching by e-mail returns nothing for a member
      // who is not allowed to see e-mail addresses, rather than confirming
      // that some address is registered here.
      if (filters.searchTerm) {
        query = query.or(`full_name.ilike.%${filters.searchTerm}%,email.ilike.%${filters.searchTerm}%`);
      }

      if (filters.graduation_year) {
        query = query.eq("graduation_year", filters.graduation_year);
      }

      if (filters.department) {
        query = query.ilike("department", `%${filters.department}%`);
      }

      if (filters.profession) {
        query = query.ilike("profession", `%${filters.profession}%`);
      }

      if (filters.city) {
        query = query.ilike("city", `%${filters.city}%`);
      }

      const { data, error } = await query;

      return { data: (data || []).map((row) => normalizeProfile(row)), error };
    } catch (error: any) {
      console.error("Search alumni error:", error);
      return { data: [], error };
    }
  },

  // Get all unique departments for filter options
  async getDepartments(): Promise<{ data: string[]; error: any }> {
    try {
      const { data, error } = await supabase
        .from("member_profiles")
        .select("department")
        .not("department", "is", null)
        .order("department");

      if (error) {
        return { data: [], error };
      }

      const uniqueDepartments = [
        ...new Set((data?.map((p) => p.department) || []).filter((v): v is string => Boolean(v))),
      ];
      return { data: uniqueDepartments, error: null };
    } catch (error: any) {
      console.error("Get departments error:", error);
      return { data: [], error };
    }
  },

  // Get all unique cities for filter options
  async getCities(): Promise<{ data: string[]; error: any }> {
    try {
      const { data, error } = await supabase
        .from("member_profiles")
        .select("city")
        .not("city", "is", null)
        .order("city");

      if (error) {
        return { data: [], error };
      }

      const uniqueCities = [
        ...new Set((data?.map((p) => p.city) || []).filter((v): v is string => Boolean(v))),
      ];
      return { data: uniqueCities, error: null };
    } catch (error: any) {
      console.error("Get cities error:", error);
      return { data: [], error };
    }
  },

  // Upload avatar
  //
  // Nothing calls this yet — the profile page takes an avatar URL as text — but
  // it is validated all the same, so whoever wires up a real picker doesn't
  // inherit an unchecked upload. The `avatars` bucket enforces the same limits
  // (see 20260908200000_avatars_media_bucket_limits.sql), which is what protects
  // the bucket regardless of which code path uploads.
  async uploadAvatar(file: File): Promise<{ data: string | null; error: any }> {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      
      if (!user) {
        return { data: null, error: new Error("Kullanıcı oturumu bulunamadı") };
      }

      const validation = validateUpload(file, AVATAR_UPLOAD);
      if (!validation.ok) {
        return { data: null, error: new Error(validation.message) };
      }

      // Extension from the MIME type, not from the browser-reported file name.
      const filePath = buildObjectPath(user.id, file.type, AVATAR_UPLOAD);

      const { error: uploadError } = await supabase.storage
        .from(AVATAR_UPLOAD.bucket)
        .upload(filePath, file, { contentType: file.type });

      if (uploadError) {
        return {
          data: null,
          error: new Error(describeStorageFailure(AVATAR_UPLOAD.bucket, uploadError)),
        };
      }

      const { data: { publicUrl } } = supabase.storage
        .from(AVATAR_UPLOAD.bucket)
        .getPublicUrl(filePath);

      // Update profile with new avatar URL
      await this.updateMyProfile({ avatar_url: publicUrl });

      return { data: publicUrl, error: null };
    } catch (error: any) {
      console.error("Upload avatar error:", error);
      return { data: null, error };
    }
  },

  // Get all profiles
  //
  // The directory and the admin panel both read this. Through the view an
  // admin still gets every column (member_sees_full_profile is true for
  // staff), while a member without the "Dernek Üyesi" tag gets a directory of
  // names, schools and graduation years — which is the rule.
  //
  // Paginated in 500-row windows to avoid PostgREST's default 1000-row ceiling,
  // and university lookups are chunked in 200-UUID batches to avoid 414 URI Too Long.
  async getAllProfiles(): Promise<{ data: Profile[]; error: any }> {
    try {
      const PAGE_SIZE = 500;
      const UNIVERSITY_BATCH_SIZE = 200;
      const allProfiles: any[] = [];

      for (let from = 0; ; from += PAGE_SIZE) {
        const { data: page, error } = await supabase
          .from("member_profiles")
          .select("*")
          .order("created_at", { ascending: false })
          .order("id", { ascending: true })
          .range(from, from + PAGE_SIZE - 1);

        if (error) {
          return { data: [], error };
        }
        if (!page || page.length === 0) {
          break;
        }
        allProfiles.push(...page);
        if (page.length < PAGE_SIZE) {
          break;
        }
      }

      const ids = allProfiles.map((p) => p.id).filter((id): id is string => !!id);
      const universitiesByProfile = new Map<string, ProfileUniversity[]>();

      for (let i = 0; i < ids.length; i += UNIVERSITY_BATCH_SIZE) {
        const batch = ids.slice(i, i + UNIVERSITY_BATCH_SIZE);
        const { data: universities } = await supabase
          .from("member_profile_universities")
          .select("*")
          .in("profile_id", batch)
          .order("sort_order", { ascending: true });

        for (const u of universities || []) {
          if (!u.profile_id) continue;
          const list = universitiesByProfile.get(u.profile_id) || [];
          list.push(normalizeUniversity(u));
          universitiesByProfile.set(u.profile_id, list);
        }
      }

      const result = allProfiles.map((p) =>
        normalizeProfile(p, (p.id && universitiesByProfile.get(p.id)) || [])
      );

      return { data: result, error: null };
    } catch (error: any) {
      console.error("Get all profiles error:", error);
      return { data: [], error };
    }
  },

  // Counts against the base `profiles` table via a SECURITY DEFINER RPC, not
  // member_profiles: that view masks profession_group to NULL for anyone the
  // signed-in member isn't privileged to see in full, which would undercount
  // "kaç kişi aynı meslek grubundan" for a mezun_uye. The RPC only ever
  // returns counts, never another member's row, so bypassing the mask here
  // doesn't leak anything it's meant to protect.
  /**
   * Re-runs the signed-in member's own Fonzip check (/api/membership/recheck).
   * Resolves with the tier it ended on, or an error message in Turkish that
   * can be shown as is (cooldown, Fonzip not answering, missing fields).
   */
  async recheckMyMembership(): Promise<{ tier: "dernek_uyesi" | "mezun_uye" | null; error: string | null }> {
    const { data: { session } } = await supabase.auth.getSession();
    try {
      const res = await fetch("/api/membership/recheck", {
        method: "POST",
        headers: { Authorization: `Bearer ${session?.access_token || ""}` },
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) return { tier: null, error: body.error || "Üyelik kontrolü yapılamadı." };
      return { tier: body.tier ?? null, error: null };
    } catch {
      return { tier: null, error: "Üyelik kontrolü yapılamadı, bağlantınızı kontrol edip tekrar deneyin." };
    }
  },

  async getHomeStats(): Promise<{ data: HomeStats | null; error: any }> {
    const { data, error } = await supabase.rpc("get_home_stats_v2").maybeSingle();
    return { data: data as HomeStats | null, error };
  },

  async getHomeHighlights(): Promise<{ data: HomeHighlights | null; error: any }> {
    const { data, error } = await supabase.rpc("get_home_highlights").maybeSingle();
    return { data: data as HomeHighlights | null, error };
  },
};
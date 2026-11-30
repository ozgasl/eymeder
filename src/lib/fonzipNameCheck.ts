import { supabaseAdmin } from "@/integrations/supabase/admin";
import { fetchAllFonzipUsers, warmFonzipToken } from "@/lib/fonzipClient";
import { indexFonzipRows, matchProfileToFonzip } from "@/lib/fonzipProfileMatch";
import { fonzipRecordBelongsTo, matchFonzipName, type NameMatch } from "@/lib/fonzipNameMatch";

// Server-only, READ-ONLY: pairs every profile with its Fonzip record the same
// way the location sync does (membership_no first, then e-mail) and reports
// whether the names agree. Nothing is written. Its purpose is to measure, on
// the real data, how a "membership_no match must also match the name" rule
// would treat today's members before that rule is switched on.

const PROFILE_PAGE = 1000;

export class NameCheckError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

interface FonzipNameRow {
  id: number;
  membership_no?: number | string | null;
  email?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  name?: string | null;
}

async function loadFonzipRows(): Promise<{ rows: FonzipNameRow[]; fields: "first_name+last_name" | "name" }> {
  await warmFonzipToken();
  // Fonzip has refused individual values_list fields before (see memory), so
  // fall back to the combined name if first/last are rejected.
  let paged = await fetchAllFonzipUsers(["id", "membership_no", "email", "first_name", "last_name"]);
  let fields: "first_name+last_name" | "name" = "first_name+last_name";
  if (paged.status === 400 || paged.status === 403) {
    paged = await fetchAllFonzipUsers(["id", "membership_no", "email", "name"]);
    fields = "name";
  }
  if (paged.status !== 200) {
    throw new NameCheckError(`Fonzip kullanıcı listesi alınamadı (Fonzip ${paged.status || "yanıt vermedi"}).`, 502);
  }
  if (paged.truncated) {
    throw new NameCheckError("Fonzip kullanıcı listesi eksik geldi (sayfalama yarıda kesildi), tekrar deneyin.", 502);
  }
  return { rows: paged.rows as FonzipNameRow[], fields };
}

async function loadProfiles() {
  const rows: Array<{
    id: string;
    full_name: string | null;
    graduation_year: number | null;
    school_number: string | null;
    email: string | null;
    membership_tier: string | null;
  }> = [];
  for (let from = 0; ; from += PROFILE_PAGE) {
    const { data, error } = await supabaseAdmin
      .from("profiles")
      .select("id, full_name, graduation_year, school_number, email, membership_tier")
      .order("id")
      .range(from, from + PROFILE_PAGE - 1);
    if (error) throw new NameCheckError(`Profiller okunamadı: ${error.message}`, 500);
    rows.push(...((data ?? []) as typeof rows));
    if (!data || data.length < PROFILE_PAGE) break;
  }
  return rows;
}

const normEmail = (v: unknown) => (typeof v === "string" ? v.trim().toLowerCase() : "");

export interface NameCheckRow {
  profileId: string;
  ourName: string | null;
  fonzipName: string;
  membershipNo: number | string | null;
  via: "membership_no" | "email";
  result: NameMatch;
  // Same e-mail on both sides: the e-mail is verified at signup, so this
  // alone already ties the Fonzip record to this person.
  emailMatches: boolean;
  tier: string | null;
}

export interface NameCheckReport {
  fonzipUsers: number;
  fonzipNameFields: "first_name+last_name" | "name";
  profiles: number;
  paired: number;
  unpaired: number;
  // Counts per pairing route and name result.
  counts: Record<"membership_no" | "email", Record<NameMatch, number>>;
  // Members who are dernek_uyesi today through a membership_no match that
  // the membership rule (first name or e-mail must match, see
  // fonzipRecordBelongsTo) would no longer accept.
  wouldFailToday: NameCheckRow[];
  // Every pairing whose name isn't a clean match, for review.
  needsReview: NameCheckRow[];
}

export async function runNameCheck(): Promise<NameCheckReport> {
  const [{ rows: fonzipRows, fields }, profiles] = await Promise.all([loadFonzipRows(), loadProfiles()]);
  const index = indexFonzipRows(fonzipRows);

  const empty = (): Record<NameMatch, number> => ({ match: 0, partial: 0, mismatch: 0, unknown: 0 });
  const counts = { membership_no: empty(), email: empty() };
  const needsReview: NameCheckRow[] = [];
  const wouldFailToday: NameCheckRow[] = [];
  let paired = 0;

  for (const profile of profiles) {
    const m = matchProfileToFonzip(profile, index);
    if (!m) continue;
    paired++;
    const result = matchFonzipName(profile.full_name, m.row);
    counts[m.via][result]++;

    const fonzipName = [m.row.first_name, m.row.last_name].filter(Boolean).join(" ") || m.row.name || "";
    const row: NameCheckRow = {
      profileId: profile.id,
      ourName: profile.full_name,
      fonzipName,
      membershipNo: m.row.membership_no ?? null,
      via: m.via,
      result,
      emailMatches: !!normEmail(profile.email) && normEmail(profile.email) === normEmail(m.row.email),
      tier: profile.membership_tier,
    };
    if (result !== "match") needsReview.push(row);
    if (
      profile.membership_tier === "dernek_uyesi" &&
      m.via === "membership_no" &&
      !fonzipRecordBelongsTo({ fullName: profile.full_name, email: profile.email }, m.row)
    ) {
      wouldFailToday.push(row);
    }
  }

  const byName = (a: NameCheckRow, b: NameCheckRow) => (a.ourName ?? "").localeCompare(b.ourName ?? "", "tr");
  return {
    fonzipUsers: fonzipRows.length,
    fonzipNameFields: fields,
    profiles: profiles.length,
    paired,
    unpaired: profiles.length - paired,
    counts,
    wouldFailToday: wouldFailToday.sort(byName),
    needsReview: needsReview.sort(byName),
  };
}

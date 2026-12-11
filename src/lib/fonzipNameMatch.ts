import { normalizePlace } from "@/lib/placeNormalize";

// Does the name on a Fonzip record belong to the person who signed up here?
//
// A Fonzip membership_no is just graduation year + school number, both typed
// in at signup, so a guessed number can point a stranger at someone else's
// dues-paying record. Comparing names closes that, but names are messy:
// Turkish letters typed as ASCII ("Gursoy" / "Gürsoy"), middle names on one
// side only, a married surname added or swapped, the odd typo. So the rule
// is token-based and forgiving on spelling, strict on identity:
//
//   match    – a first-name token AND a surname token of the Fonzip record
//              both appear in our full name
//   partial  – only one of the two does (typically a changed surname)
//   mismatch – neither does
//   unknown  – Fonzip has no name on the record
//
// Tokens compare after Turkish-aware folding (normalizePlace), and tokens of
// 5+ letters may differ by one edit (a typo), never shorter ones: "Ali" and
// "Ela" must not match.

export type NameMatch = "match" | "partial" | "mismatch" | "unknown";

export interface FonzipName {
  first_name?: string | null;
  last_name?: string | null;
  // Some Fonzip responses only carry the combined name.
  name?: string | null;
}

export function nameTokens(input: string | null | undefined): string[] {
  return normalizePlace(input)
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2);
}

function withinOneEdit(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    if (++edits > 1) return false;
    if (a.length > b.length) i++;
    else if (b.length > a.length) j++;
    else {
      i++;
      j++;
    }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}

function tokenMatches(ours: string[], theirs: string): boolean {
  return ours.some((t) => t === theirs || (t.length >= 5 && theirs.length >= 5 && withinOneEdit(t, theirs)));
}

export function splitFonzipName(f: FonzipName): { first: string[]; last: string[] } {
  const first = nameTokens(f.first_name);
  const last = nameTokens(f.last_name);
  if (first.length || last.length) return { first, last };
  // Only the combined name: last token is the surname, the rest first names.
  const all = nameTokens(f.name);
  if (all.length < 2) return { first: all, last: [] };
  return { first: all.slice(0, -1), last: all.slice(-1) };
}

export interface NameComparison {
  result: NameMatch;
  // The Fonzip record's first name appears in ours. This is what the
  // membership rule requires: surnames change on marriage, first names don't
  // (all 5 partial matches in the 2026-11-30 report were exactly that).
  firstNameMatches: boolean;
}

const MAX_NAME_TOKENS = 5;

export function compareFonzipName(ourFullName: string | null | undefined, fonzip: FonzipName): NameComparison {
  const { first, last } = splitFonzipName(fonzip);
  if (!first.length && !last.length) return { result: "unknown", firstNameMatches: false };
  const ours = nameTokens(ourFullName);
  if (!ours.length || ours.length > MAX_NAME_TOKENS) return { result: "mismatch", firstNameMatches: false };

  // Match first-name tokens against non-surname tokens when we have both
  // given name and surname so a surname alone cannot impersonate a first name.
  const ourFirstCandidates = ours.length >= 2 ? ours.slice(0, -1) : ours;
  const firstOk = first.some((t) => tokenMatches(ourFirstCandidates, t));
  const lastOk = last.some((t) => tokenMatches(ours, t));
  const result: NameMatch = firstOk && lastOk ? "match" : firstOk || lastOk ? "partial" : "mismatch";
  return { result, firstNameMatches: firstOk };
}

export function matchFonzipName(ourFullName: string | null | undefined, fonzip: FonzipName): NameMatch {
  return compareFonzipName(ourFullName, fonzip).result;
}

const normEmail = (v: unknown) => (typeof v === "string" ? v.trim().toLowerCase() : "");

// The membership rule for a record found by membership_no (graduation year +
// school number, both typed in at signup and guessable): it counts only if
// the record's first name is in the member's name, or the record carries the
// member's own (signup-verified) e-mail.
export function fonzipRecordBelongsTo(
  member: { fullName: string | null | undefined; email: string | null | undefined },
  record: FonzipName & { email?: string | null }
): boolean {
  if (normEmail(member.email) && normEmail(member.email) === normEmail(record.email)) return true;
  return compareFonzipName(member.fullName, record).firstNameMatches;
}

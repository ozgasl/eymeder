export const KVKK_POLICY_VERSION = "2026-08-30";

export interface VerifySignupBody {
  email: string;
  code: string;
  fullName: string;
  graduationYear: number;
  schoolNumber: string;
  phone: string;
  password: string;
}

// Validated before anything else runs: a malformed field used to throw after
// the account was already created, leaving a user without profile data.
export function parseSignupBody(body: unknown): VerifySignupBody | { error: string } {
  const b = (body ?? {}) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const email = str(b.email);
  const code = str(b.code);
  const fullName = str(b.fullName);
  const schoolNumber = str(b.schoolNumber);
  const phone = str(b.phone);
  const password = typeof b.password === "string" ? b.password : "";
  const graduationYear = Number(b.graduationYear);

  if (!email || !code || !fullName || !schoolNumber || !phone || !password || !b.graduationYear) {
    return { error: "Eksik alan var." };
  }
  if (!/^\d{6}$/.test(code)) return { error: "Kod 6 haneli olmalıdır." };
  if (fullName.length > 120) return { error: "Ad soyad çok uzun." };
  const thisYear = new Date().getFullYear();
  if (!Number.isInteger(graduationYear) || graduationYear < 1940 || graduationYear > thisYear + 1) {
    return { error: "Geçersiz mezuniyet yılı." };
  }
  // Free text on purpose: members who don't remember their number write so
  // ("Hatırlamıyorum…"), and some give two phone numbers. Only bound the size.
  if (schoolNumber.length > 60) return { error: "Okul numarası çok uzun." };
  if (phone.length > 40) return { error: "Telefon numarası çok uzun." };
  if (password.length < 6 || password.length > 72) return { error: "Şifre 6-72 karakter olmalıdır." };

  return { email, code, fullName, graduationYear, schoolNumber, phone, password };
}

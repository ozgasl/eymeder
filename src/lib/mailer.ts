import nodemailer from "nodemailer";

const GMAIL_SENDER_EMAIL = "eymeder@gmail.com";
const ADMIN_NOTIFICATION_EMAIL = "info@eymeder.com";

// Without a Gmail App Password (local development) the mailers log instead of
// sending. Never in production: there the content would be an OTP code or a
// member's contact details sitting in the Vercel logs.
function isProduction(): boolean {
  return process.env.VERCEL_ENV === "production";
}

function getTransporter() {
  const appPassword = process.env.GMAIL_APP_PASSWORD;
  if (!appPassword) {
    return null;
  }
  return nodemailer.createTransport({
    service: "gmail",
    auth: {
      user: GMAIL_SENDER_EMAIL,
      pass: appPassword,
    },
  });
}

export type OtpEmailPurpose = "signup" | "password_reset";

export async function sendOtpEmail(toEmail: string, code: string, purpose: OtpEmailPurpose): Promise<void> {
  const subject = purpose === "signup"
    ? "EYMeder - Kayıt Doğrulama Kodunuz"
    : "EYMeder - Şifre Sıfırlama Kodunuz";

  const text = purpose === "signup"
    ? `EYMeder hesabınızı doğrulamak için kod: ${code}\n\nBu kod 10 dakika geçerlidir.`
    : `Şifrenizi sıfırlamak için kod: ${code}\n\nBu kod 10 dakika geçerlidir.`;

  const transporter = getTransporter();

  if (!transporter) {
    // No Gmail App Password configured yet (e.g. local development). Log
    // instead of sending so the rest of the signup/reset flow stays testable.
    if (isProduction()) throw new Error("GMAIL_APP_PASSWORD is not set");
    console.warn(`[sendOtpEmail] GMAIL_APP_PASSWORD not set - would send a ${purpose} code (dev only, code not logged)`);
    return;
  }

  await transporter.sendMail({
    from: `EYMeder <${GMAIL_SENDER_EMAIL}>`,
    to: toEmail,
    subject,
    text,
  });
}

export interface NewMemberNotificationInput {
  fullName: string;
  email: string;
  graduationYear: number;
  schoolNumber: string;
  phone: string;
}

export async function sendNewMemberNotification(input: NewMemberNotificationInput): Promise<void> {
  const transporter = getTransporter();

  const text = [
    "Uygulamaya yeni bir üye kaydoldu.",
    "",
    `Ad Soyad: ${input.fullName}`,
    `E-posta: ${input.email}`,
    `Mezuniyet Yılı: ${input.graduationYear}`,
    `Okul Numarası: ${input.schoolNumber}`,
    `Telefon: ${input.phone}`,
  ].join("\n");

  if (!transporter) {
    if (isProduction()) throw new Error("GMAIL_APP_PASSWORD is not set");
    console.warn("[sendNewMemberNotification] GMAIL_APP_PASSWORD not set - would notify admins (dev only)");
    return;
  }

  await transporter.sendMail({
    from: `EYMeder <${GMAIL_SENDER_EMAIL}>`,
    to: ADMIN_NOTIFICATION_EMAIL,
    subject: "Yeni Üye Kaydı",
    text,
  });
}

// Sent instead of a signup code when the address already has an account, so
// the signup form answers the same either way (no account enumeration) and
// the owner still learns what to do.
export async function sendAccountExistsEmail(toEmail: string): Promise<void> {
  const transporter = getTransporter();
  const text = [
    "Bu e-posta adresiyle EYMeder'de zaten bir hesabınız var.",
    "",
    "Giriş yapmak için: https://network.eymeder.com/auth/login",
    "Şifrenizi unuttuysanız: https://network.eymeder.com/auth/forgot-password",
    "",
    "Bu isteği siz yapmadıysanız bu e-postayı dikkate almayın.",
  ].join("\n");

  if (!transporter) {
    if (isProduction()) throw new Error("GMAIL_APP_PASSWORD is not set");
    console.warn("[sendAccountExistsEmail] GMAIL_APP_PASSWORD not set - would send (dev only)");
    return;
  }

  await transporter.sendMail({
    from: `EYMeder <${GMAIL_SENDER_EMAIL}>`,
    to: toEmail,
    subject: "EYMeder - Zaten bir hesabınız var",
    text,
  });
}

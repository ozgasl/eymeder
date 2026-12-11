import nodemailer from "nodemailer";

const GMAIL_SENDER_EMAIL = "eymeder@gmail.com";
const ADMIN_NOTIFICATION_EMAIL = "info@eymeder.com";

// Without a Gmail App Password (local development) the mailers log instead of
// sending. Never in production: there the content would be an OTP code or a
// member's contact details sitting in the Vercel logs.
function isProduction(): boolean {
  return process.env.VERCEL_ENV === "production" || process.env.NODE_ENV === "production";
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
  // Fonzip record under the typed year + school number whose name/e-mail
  // didn't match this person (see membershipProvider.checkMembership).
  rejectedFonzipRecord?: { membershipNo: number; fonzipName: string };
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
    ...(input.rejectedFonzipRecord
      ? [
          "",
          `DİKKAT: Fonzip'te ${input.rejectedFonzipRecord.membershipNo} numarasında "${input.rejectedFonzipRecord.fonzipName}" adına bir kayıt var,`,
          "ama ad ve e-posta bu üyeyle eşleşmediği için üyelik otomatik doğrulanmadı.",
          "Aynı kişiyse (ör. ad değişikliği) admin panelinden elle dernek üyesi yapın; değilse numara yanlış ya da tahmin edilmiş olabilir.",
        ]
      : []),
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

export interface PlainEmail {
  to: string;
  subject: string;
  text: string;
}

/**
 * Birden çok düz metin e-posta (komite bildirimleri, günlük özet). Tek
 * bağlantı havuzu; biri başarısız olursa diğerleri gönderilir. Geliştirmede
 * (App Password yoksa) yalnızca sayıyı loglar — içerik kişisel veri taşır.
 */
export async function sendPlainEmails(messages: PlainEmail[]): Promise<{ sent: number; failed: number }> {
  if (messages.length === 0) return { sent: 0, failed: 0 };
  const appPassword = process.env.GMAIL_APP_PASSWORD;
  if (!appPassword) {
    if (isProduction()) throw new Error("GMAIL_APP_PASSWORD is not set");
    console.warn(`[sendPlainEmails] GMAIL_APP_PASSWORD not set - would send ${messages.length} e-mail(s) (dev only)`);
    return { sent: 0, failed: 0 };
  }
  const transporter = nodemailer.createTransport({
    service: "gmail",
    pool: true,
    maxConnections: 3,
    auth: { user: GMAIL_SENDER_EMAIL, pass: appPassword },
  });
  try {
    const results = await Promise.allSettled(
      messages.map((m) =>
        transporter.sendMail({ from: `EYMeder <${GMAIL_SENDER_EMAIL}>`, to: m.to, subject: m.subject, text: m.text }),
      ),
    );
    const failed = results.filter((r) => r.status === "rejected");
    for (const r of failed) console.error("[sendPlainEmails] send failed:", (r as PromiseRejectedResult).reason?.message);
    return { sent: results.length - failed.length, failed: failed.length };
  } finally {
    transporter.close();
  }
}

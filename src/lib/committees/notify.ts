import { supabaseAdmin } from "@/integrations/supabase/admin";

// Komite modülünün uygulama içi bildirimleri. Sunucudan (service role) yazılır;
// bildirim gönderilemedi diye asıl işlem geri alınmaz, sadece loglanır.
export type CommitteeNotificationType = "komite_uyelik" | "komite_baskanlik";

export async function notifyCommitteeUser(params: {
  userId: string;
  type: CommitteeNotificationType;
  title: string;
  message: string;
  link: string;
}): Promise<void> {
  const { error } = await supabaseAdmin.from("notifications").insert({
    user_id: params.userId,
    type: params.type,
    title: params.title,
    message: params.message,
    link: params.link,
  });
  if (error) console.error("committee notification failed:", error.message);
}

export const committeeLink = (slug: string) => `/komiteler/${encodeURIComponent(slug)}`;

import { supabase } from "@/integrations/supabase/client";
import {
  buildObjectPath,
  describeStorageFailure,
  GALLERY_PHOTO_UPLOAD,
  validateUpload,
} from "@/lib/fileUpload";

export const newsService = {
  async uploadCoverImage(file: File): Promise<{ url: string | null; error: Error | null }> {
    const { data: user } = await supabase.auth.getUser();
    if (!user.user) return { url: null, error: new Error("Kullanıcı oturumu bulunamadı") };

    const validation = validateUpload(file, GALLERY_PHOTO_UPLOAD);
    if (!validation.ok) {
      return { url: null, error: new Error(validation.message) };
    }

    const path = buildObjectPath(user.user.id, file.type, GALLERY_PHOTO_UPLOAD);
    const { error: uploadError } = await supabase.storage
      .from(GALLERY_PHOTO_UPLOAD.bucket)
      .upload(path, file, { contentType: file.type });

    if (uploadError) {
      return { url: null, error: new Error(describeStorageFailure(GALLERY_PHOTO_UPLOAD.bucket, uploadError)) };
    }

    const { data: { publicUrl } } = supabase.storage
      .from(GALLERY_PHOTO_UPLOAD.bucket)
      .getPublicUrl(path);

    return { url: publicUrl, error: null };
  },

  async createNews(data: {
    title: string;
    content: string;
    cover_image_url?: string | null;
    published?: boolean;
  }) {
    const { data: user } = await supabase.auth.getUser();
    if (!user.user) return { data: null, error: new Error("User not found") };

    const { data: news, error } = await supabase
      .from("news")
      .insert({
        ...data,
        author_id: user.user.id,
        published: data.published ?? true,
      })
      .select()
      .single();

    return { data: news, error };
  },

  async getAllNews() {
    const { data, error } = await supabase
      .from("news")
      .select(`
        *,
        profiles:member_profiles!news_author_id_fkey(full_name, avatar_url)
      `)
      .eq("published", true)
      .order("created_at", { ascending: false });

    return { data, error };
  },

  async getNewsById(id: string, options: { incrementView?: boolean } = {}) {
    const { incrementView = true } = options;
    const { data, error } = await supabase
      .from("news")
      .select(`
        *,
        profiles:member_profiles!news_author_id_fkey(full_name, avatar_url)
      `)
      .eq("id", id)
      .single();

    if (data && incrementView) {
      await supabase
        .from("news")
        .update({ views_count: (data.views_count || 0) + 1 })
        .eq("id", id);
    }

    return { data, error };
  },

  async updateNews(id: string, updates: {
    title?: string;
    content?: string;
    cover_image_url?: string | null;
    published?: boolean;
  }) {
    const { data, error } = await supabase
      .from("news")
      .update({
        ...updates,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .select()
      .single();

    return { data, error };
  },

  async deleteNews(id: string) {
    const { error } = await supabase
      .from("news")
      .delete()
      .eq("id", id);

    return { error };
  },
};
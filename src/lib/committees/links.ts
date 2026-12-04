// Komite sayfa bağlantıları — hem istemcide hem bildirimlerde (sunucu) kullanılır.

/** Görev sayfası: açıklama, yorumlar ve ekler (Faz 5b). */
export const taskLink = (taskId: string) => `/komiteler/gorevler/${encodeURIComponent(taskId)}`;

const MAP: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeHtml = (s: string): string => s.replace(/[&<>"']/g, (c) => MAP[c]);
export const countWords = (s: string): number => s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
/** Comfortable reading time in seconds. */
export const readingTime = (s: string, wordsPerSecond = 2.6): number => Math.max(4, countWords(s) / wordsPerSecond + 1.5);

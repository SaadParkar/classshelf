const RECENT_FILES_KEY = 'classshelf_recent_viewed_files_v1';
const MAX_RECENT_FILES = 6;

export interface RecentViewedEntry {
  fileId: string;
  viewedAt: string;
}

export function recordRecentlyViewedFile(fileId: string): void {
  if (typeof window === 'undefined' || !fileId) return;
  try {
    const existing = getRecentlyViewedFiles();
    const filtered = existing.filter((entry) => entry.fileId !== fileId);
    const updated: RecentViewedEntry[] = [
      { fileId, viewedAt: new Date().toISOString() },
      ...filtered,
    ].slice(0, MAX_RECENT_FILES);
    window.localStorage.setItem(RECENT_FILES_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage quota or privacy mode errors
  }
}

export function getRecentlyViewedFiles(): RecentViewedEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENT_FILES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is RecentViewedEntry =>
        Boolean(item && typeof item.fileId === 'string' && typeof item.viewedAt === 'string')
    );
  } catch {
    return [];
  }
}

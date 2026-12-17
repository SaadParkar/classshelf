const PROGRESS_PREFIX = 'classshelf_reviewed_v1_';

export function getReviewedFileIds(userId: string): Set<string> {
  if (!userId || typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(`${PROGRESS_PREFIX}${userId}`);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((id): id is string => typeof id === 'string'));
  } catch {
    return new Set();
  }
}

export function toggleFileReviewed(userId: string, fileId: string): Set<string> {
  const next = getReviewedFileIds(userId);
  if (next.has(fileId)) {
    next.delete(fileId);
  } else {
    next.add(fileId);
  }
  if (userId && typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        `${PROGRESS_PREFIX}${userId}`,
        JSON.stringify(Array.from(next))
      );
    } catch {
      // Ignore storage quota errors safely
    }
  }
  return next;
}

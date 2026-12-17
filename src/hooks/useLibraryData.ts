import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/src/lib/supabase';
import type {
  ClassCodeRow,
  ClassRow,
  FileRow,
  MembershipRow,
  NoticeRow,
  SubjectRow,
  UnitRow,
} from '@/src/types/database';
import { useAuth } from '@/src/contexts/AuthContext';
import { toFriendlyError } from '@/src/lib/theme';

export interface LibraryDataState {
  classes: ClassRow[];
  classCodes: ClassCodeRow[];
  subjects: SubjectRow[];
  units: UnitRow[];
  files: FileRow[];
  notices: NoticeRow[];
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
}

interface CachedLibraryPayload {
  classes: ClassRow[];
  classCodes: ClassCodeRow[];
  subjects: SubjectRow[];
  units: UnitRow[];
  files: FileRow[];
  notices: NoticeRow[];
  fetchedAt: number;
}

const CACHE_TTL_MS = 60_000; // 60s fresh window; stale-while-revalidate after that
const libraryCache = new Map<string, CachedLibraryPayload>();
const inFlightRequests = new Map<string, Promise<CachedLibraryPayload>>();

// Separate lightweight cache for admin student-roster memberships
const adminMembershipsCache = new Map<
  string,
  { rows: MembershipRow[]; fetchedAt: number }
>();
const adminMembershipsInFlight = new Map<string, Promise<MembershipRow[]>>();

export function invalidateLibraryCache() {
  libraryCache.clear();
  adminMembershipsCache.clear();
}

async function fetchLibraryFromSupabase(
  cacheKey: string,
  isAdmin: boolean,
  includeHiddenAndDrafts: boolean,
  allowedClassIds: Set<string> | null
): Promise<CachedLibraryPayload> {
  const existing = inFlightRequests.get(cacheKey);
  if (existing) return existing;

  const promise = (async () => {
    if (!isAdmin && allowedClassIds && allowedClassIds.size === 0) {
      const emptyPayload: CachedLibraryPayload = {
        classes: [],
        classCodes: [],
        subjects: [],
        units: [],
        files: [],
        notices: [],
        fetchedAt: Date.now(),
      };
      libraryCache.set(cacheKey, emptyPayload);
      return emptyPayload;
    }

    const filesQuery = supabase
      .from('files')
      .select(
        'id, unit_id, title, note, path, mime_type, size_bytes, status, hidden, pinned, created_at'
      )
      .order('created_at', { ascending: false });

    if (!includeHiddenAndDrafts) {
      filesQuery.eq('status', 'published').eq('hidden', false);
    }

    const [classesRes, subjectsRes, unitsRes, filesRes, noticesRes, codesRes] =
      await Promise.all([
        supabase
          .from('classes')
          .select('id, name, position')
          .order('position', { ascending: true }),
        supabase
          .from('subjects')
          .select('id, class_id, name')
          .order('name', { ascending: true }),
        supabase
          .from('units')
          .select('id, subject_id, title, position')
          .order('position', { ascending: true }),
        filesQuery,
        supabase
          .from('notices')
          .select('id, class_id, title, body, urgent, created_at')
          .order('created_at', { ascending: false }),
        isAdmin
          ? supabase.from('class_codes').select('class_id, code, joining_enabled')
          : Promise.resolve({ data: [] as ClassCodeRow[], error: null }),
      ]);

    if (
      classesRes.error ||
      subjectsRes.error ||
      unitsRes.error ||
      filesRes.error ||
      noticesRes.error
    ) {
      throw new Error('Could not load library items right now. Please try again.');
    }

    const rawClasses = (classesRes.data as ClassRow[]) || [];
    const rawSubjects = (subjectsRes.data as SubjectRow[]) || [];
    const rawUnits = (unitsRes.data as UnitRow[]) || [];
    const rawFiles = (filesRes.data as FileRow[]) || [];
    const rawNotices = (noticesRes.data as NoticeRow[]) || [];

    // Enforce room isolation for students so unjoined classes never appear
    const scopedClasses =
      !isAdmin && allowedClassIds
        ? rawClasses.filter((c) => allowedClassIds.has(c.id))
        : rawClasses;
    const validClassIds = new Set(scopedClasses.map((c) => c.id));

    const scopedSubjects =
      !isAdmin && allowedClassIds
        ? rawSubjects.filter((s) => validClassIds.has(s.class_id))
        : rawSubjects;
    const validSubjectIds = new Set(scopedSubjects.map((s) => s.id));

    const scopedUnits =
      !isAdmin && allowedClassIds
        ? rawUnits.filter((u) => validSubjectIds.has(u.subject_id))
        : rawUnits;
    const validUnitIds = new Set(scopedUnits.map((u) => u.id));

    const scopedFiles =
      !isAdmin && allowedClassIds
        ? rawFiles.filter((f) => validUnitIds.has(f.unit_id))
        : rawFiles;

    const scopedNotices =
      !isAdmin && allowedClassIds
        ? rawNotices.filter((n) => validClassIds.has(n.class_id))
        : rawNotices;

    const payload: CachedLibraryPayload = {
      classes: scopedClasses,
      subjects: scopedSubjects,
      units: scopedUnits,
      files: scopedFiles,
      notices: scopedNotices,
      classCodes: (codesRes.data as ClassCodeRow[]) || [],
      fetchedAt: Date.now(),
    };

    libraryCache.set(cacheKey, payload);
    return payload;
  })();

  inFlightRequests.set(cacheKey, promise);
  try {
    return await promise;
  } finally {
    inFlightRequests.delete(cacheKey);
  }
}

export function useLibraryData(includeHiddenAndDrafts = false): LibraryDataState {
  const { user, isAdmin, memberships } = useAuth();
  const activeIds = memberships
    .filter((m) => !m.removed)
    .map((m) => m.class_id)
    .sort();
  const activeKey = isAdmin ? 'admin' : activeIds.join(',');
  const cacheKey = user
    ? `${user.id}:${isAdmin ? '1' : '0'}:${includeHiddenAndDrafts ? '1' : '0'}:${activeKey}`
    : '';

  const initialCached = cacheKey ? libraryCache.get(cacheKey) : undefined;

  const [data, setData] = useState<CachedLibraryPayload>(() =>
    initialCached ?? {
      classes: [],
      classCodes: [],
      subjects: [],
      units: [],
      files: [],
      notices: [],
      fetchedAt: 0,
    }
  );
  const [loading, setLoading] = useState<boolean>(() => Boolean(user) && !initialCached);
  const [error, setError] = useState<string | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const syncFromServer = useCallback(
    async (force = false) => {
      if (!user || !cacheKey) {
        if (mountedRef.current) {
          setData({
            classes: [],
            classCodes: [],
            subjects: [],
            units: [],
            files: [],
            notices: [],
            fetchedAt: 0,
          });
          setLoading(false);
          setError(null);
        }
        return;
      }

      if (force) {
        libraryCache.delete(cacheKey);
      }

      const cached = libraryCache.get(cacheKey);
      if (cached) {
        if (mountedRef.current) {
          setData(cached);
          setLoading(false);
          setError(null);
        }
        // Skip redundant network call while cache is still fresh
        if (!force && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
          return;
        }
      } else if (mountedRef.current) {
        setLoading(true);
        setError(null);
      }

      try {
        const allowedSet = isAdmin ? null : new Set(activeIds);
        const fresh = await fetchLibraryFromSupabase(
          cacheKey,
          isAdmin,
          includeHiddenAndDrafts,
          allowedSet
        );
        if (mountedRef.current) {
          setData(fresh);
          setError(null);
          setLoading(false);
        }
      } catch (err) {
        if (mountedRef.current) {
          // Only surface blocking error if we had no cached data to show
          if (!cached) {
            setError(toFriendlyError(err, 'Could not load study materials right now.'));
          }
          setLoading(false);
        }
      }
    },
    [user, cacheKey, isAdmin, includeHiddenAndDrafts, activeKey]
  );

  useEffect(() => {
    void syncFromServer(false);
  }, [syncFromServer]);

  const reload = useCallback(async () => {
    invalidateLibraryCache();
    await syncFromServer(true);
  }, [syncFromServer]);

  return {
    classes: data.classes,
    classCodes: data.classCodes,
    subjects: data.subjects,
    units: data.units,
    files: data.files,
    notices: data.notices,
    loading,
    error,
    reload,
  };
}

export function useAdminMemberships() {
  const { user, isAdmin } = useAuth();
  const cacheKey = user && isAdmin ? user.id : '';
  const cached = cacheKey ? adminMembershipsCache.get(cacheKey) : undefined;
  const [rows, setRows] = useState<MembershipRow[]>(() => cached?.rows || []);
  const [loading, setLoading] = useState<boolean>(() => Boolean(cacheKey) && !cached);

  const load = useCallback(
    async (force = false) => {
      if (!cacheKey) {
        setRows([]);
        setLoading(false);
        return;
      }
      const existing = !force ? adminMembershipsCache.get(cacheKey) : undefined;
      if (existing) {
        setRows(existing.rows);
        setLoading(false);
        if (Date.now() - existing.fetchedAt < CACHE_TTL_MS) return;
      }

      let req = adminMembershipsInFlight.get(cacheKey);
      if (!req) {
        req = (async () => {
          const { data, error } = await supabase
            .from('memberships')
            .select('class_id, user_id, email, full_name, removed, joined_at')
            .order('joined_at', { ascending: false });
          if (error) throw new Error('Could not load enrolled students right now.');
          const list = (data as MembershipRow[]) || [];
          adminMembershipsCache.set(cacheKey, { rows: list, fetchedAt: Date.now() });
          return list;
        })();
        adminMembershipsInFlight.set(cacheKey, req);
      }

      try {
        const list = await req;
        setRows(list);
      } finally {
        adminMembershipsInFlight.delete(cacheKey);
        setLoading(false);
      }
    },
    [cacheKey]
  );

  useEffect(() => {
    void load(false);
  }, [load]);

  const reload = useCallback(() => load(true), [load]);

  return { memberships: rows, loading, reload };
}

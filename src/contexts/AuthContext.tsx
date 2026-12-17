import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '@/src/lib/supabase';
import { invalidateLibraryCache } from '@/src/hooks/useLibraryData';
import { toFriendlyError } from '@/src/lib/theme';
import type { JoinClassStatus, MembershipRow } from '@/src/types/database';

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  isAdmin: boolean;
  memberships: MembershipRow[];
  loading: boolean;
  roleError: string | null;
  fullName: string;
  signIn: (email: string, password: string) => Promise<{ isAdmin: boolean }>;
  signUpStudent: (fullName: string, email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshUserState: () => Promise<void>;
  retryRoleCheck: () => Promise<void>;
  joinClass: (code: string) => Promise<JoinClassStatus>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function parseJoinClassResponse(data: unknown): JoinClassStatus {
  if (typeof data === 'string') {
    const normalized = data.trim().toLowerCase();
    if (
      normalized === 'joined' ||
      normalized === 'invalid_code' ||
      normalized === 'too_many_attempts' ||
      normalized === 'removed' ||
      normalized === 'login_required'
    ) {
      return normalized;
    }
  }
  if (data && typeof data === 'object') {
    const obj = data as Record<string, unknown>;
    const candidate = obj.status ?? obj.result ?? obj.outcome ?? obj.join_class;
    if (typeof candidate === 'string') {
      return parseJoinClassResponse(candidate);
    }
  }
  return 'error';
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [memberships, setMemberships] = useState<MembershipRow[]>([]);
  const [authBooting, setAuthBooting] = useState(true);
  const [roleLoading, setRoleLoading] = useState(true);
  const [roleError, setRoleError] = useState<string | null>(null);

  const checkSeqRef = useRef(0);
  const inFlightRef = useRef<{
    token: string;
    promise: Promise<{ isAdmin: boolean; error: string | null }>;
  } | null>(null);
  const lastVerifiedRef = useRef<{
    token: string;
    result: { isAdmin: boolean; error: string | null };
  } | null>(null);

  const verifySessionRole = useCallback(
    async (activeSession: Session | null, options?: { force?: boolean }) => {
      if (!activeSession?.user) {
        checkSeqRef.current += 1;
        inFlightRef.current = null;
        lastVerifiedRef.current = null;
        setIsAdmin(false);
        setMemberships([]);
        setRoleError(null);
        setRoleLoading(false);
        return { isAdmin: false, error: null as string | null };
      }

      const token = activeSession.access_token;

      if (!options?.force) {
        if (inFlightRef.current && inFlightRef.current.token === token) {
          return inFlightRef.current.promise;
        }
        if (lastVerifiedRef.current && lastVerifiedRef.current.token === token) {
          setIsAdmin(lastVerifiedRef.current.result.isAdmin);
          setRoleError(lastVerifiedRef.current.result.error);
          setRoleLoading(false);
          return lastVerifiedRef.current.result;
        }
      }

      const seq = ++checkSeqRef.current;
      setRoleLoading(true);
      setRoleError(null);

      const runCheck = (async (): Promise<{
        isAdmin: boolean;
        error: string | null;
      }> => {
        try {
          const { data, error } = await supabase
            .from('admins')
            .select('user_id')
            .eq('user_id', activeSession.user.id)
            .maybeSingle();

          if (seq !== checkSeqRef.current) {
            return { isAdmin: false, error: null };
          }

          if (error) {
            const message = 'Unable to verify your account right now. Please try again.';
            lastVerifiedRef.current = null;
            setIsAdmin(false);
            setMemberships([]);
            setRoleError(message);
            setRoleLoading(false);
            return { isAdmin: false, error: message };
          }

          const isTeacher = !!data;
          setIsAdmin(isTeacher);

          const { data: memberData } = await supabase
            .from('memberships')
            .select('class_id, user_id, email, full_name, removed, joined_at')
            .eq('user_id', activeSession.user.id);

          if (seq !== checkSeqRef.current) {
            return { isAdmin: isTeacher, error: null };
          }

          const result = { isAdmin: isTeacher, error: null as string | null };
          lastVerifiedRef.current = { token, result };
          setMemberships((memberData as MembershipRow[]) || []);
          setRoleError(null);
          setRoleLoading(false);
          return result;
        } catch {
          if (seq !== checkSeqRef.current) {
            return { isAdmin: false, error: null };
          }
          const message = 'Unable to verify your account right now. Please try again.';
          lastVerifiedRef.current = null;
          setIsAdmin(false);
          setRoleError(message);
          setRoleLoading(false);
          return { isAdmin: false, error: message };
        } finally {
          if (inFlightRef.current?.token === token) {
            inFlightRef.current = null;
          }
        }
      })();

      inFlightRef.current = { token, promise: runCheck };
      return runCheck;
    },
    []
  );

  // Initial session hydration on mount / page refresh
  useEffect(() => {
    let mounted = true;

    async function init() {
      try {
        const { data } = await supabase.auth.getSession();
        if (!mounted) return;
        const currentSession = data.session ?? null;
        setSession(currentSession);
        setUser(currentSession?.user ?? null);
        if (!currentSession) {
          lastVerifiedRef.current = null;
          setIsAdmin(false);
          setMemberships([]);
          setRoleError(null);
          setRoleLoading(false);
        }
      } finally {
        if (mounted) setAuthBooting(false);
      }
    }

    void init();

    // Never call Supabase directly inside onAuthStateChange — only update React state
    // so the deferred useEffect below runs the admins check after the session is ready.
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!mounted) return;
      if (event === 'TOKEN_REFRESHED' && nextSession?.user) {
        if (lastVerifiedRef.current) {
          lastVerifiedRef.current = {
            token: nextSession.access_token,
            result: lastVerifiedRef.current.result,
          };
        }
        setSession(nextSession);
        setUser(nextSession.user);
        return;
      }
      if (nextSession?.user) {
        if (event === 'USER_UPDATED') {
          lastVerifiedRef.current = null;
        }
        const alreadyVerified =
          lastVerifiedRef.current?.token === nextSession.access_token;
        if (!alreadyVerified) {
          setRoleLoading(true);
          setRoleError(null);
        }
      } else {
        lastVerifiedRef.current = null;
        inFlightRef.current = null;
        setIsAdmin(false);
        setMemberships([]);
        setRoleError(null);
        setRoleLoading(false);
      }
      setSession(nextSession ?? null);
      setUser(nextSession?.user ?? null);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  // Deferred role check triggered whenever session changes or page refreshes
  useEffect(() => {
    if (authBooting) return;

    if (!session?.user) {
      setIsAdmin(false);
      setMemberships([]);
      setRoleError(null);
      setRoleLoading(false);
      return;
    }

    const timer = window.setTimeout(() => {
      void verifySessionRole(session);
    }, 0);

    return () => {
      window.clearTimeout(timer);
    };
  }, [authBooting, session?.user?.id, session?.access_token, verifySessionRole]);

  const refreshUserState = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    const currentSession = data.session ?? null;
    setSession(currentSession);
    setUser(currentSession?.user ?? null);
    await verifySessionRole(currentSession, { force: true });
  }, [verifySessionRole]);

  const retryRoleCheck = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    const currentSession = data.session ?? null;
    setSession(currentSession);
    setUser(currentSession?.user ?? null);
    await verifySessionRole(currentSession, { force: true });
  }, [verifySessionRole]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      setRoleLoading(true);
      setRoleError(null);
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) {
        setRoleLoading(false);
        throw new Error(toFriendlyError(error, 'Could not sign in. Check your email and password.'));
      }
      setSession(data.session);
      setUser(data.user);
      const result = await verifySessionRole(data.session);
      if (result.error) {
        throw new Error(result.error);
      }
      return { isAdmin: result.isAdmin };
    },
    [verifySessionRole]
  );

  const signUpStudent = useCallback(
    async (fullName: string, email: string, password: string) => {
      const trimmedName = fullName.trim();
      const trimmedEmail = email.trim();
      setRoleLoading(true);
      setRoleError(null);

      const { data, error } = await supabase.auth.signUp({
        email: trimmedEmail,
        password,
        options: {
          data: {
            full_name: trimmedName,
          },
        },
      });
      if (error) {
        setRoleLoading(false);
        throw new Error(toFriendlyError(error, 'Could not create your account right now.'));
      }

      if (data.session && data.user) {
        setSession(data.session);
        setUser(data.user);
        await verifySessionRole(data.session);
        return;
      }

      const { data: loginData, error: loginError } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password,
      });

      if (loginError || !loginData.session || !loginData.user) {
        setRoleLoading(false);
        throw new Error('Account created! Please verify your email or try signing in.');
      }

      setSession(loginData.session);
      setUser(loginData.user);
      await verifySessionRole(loginData.session);
    },
    [verifySessionRole]
  );

  const signOut = useCallback(async () => {
    checkSeqRef.current += 1;
    inFlightRef.current = null;
    lastVerifiedRef.current = null;
    invalidateLibraryCache();
    await supabase.auth.signOut();
    setSession(null);
    setUser(null);
    setIsAdmin(false);
    setMemberships([]);
    setRoleError(null);
    setRoleLoading(false);
  }, []);

  const joinClass = useCallback(
    async (rawCode: string): Promise<JoinClassStatus> => {
      const p_code = rawCode.trim();
      if (!p_code) return 'invalid_code';

      const { data: sessionCheck } = await supabase.auth.getSession();
      if (!sessionCheck.session) {
        return 'login_required';
      }

      if (!isAdmin) {
        const { data: existingActive } = await supabase
          .from('memberships')
          .select('class_id')
          .eq('user_id', sessionCheck.session.user.id)
          .eq('removed', false)
          .limit(1);

        if (existingActive && existingActive.length > 0) {
          return 'already_enrolled';
        }
      }

      const { data, error } = await supabase.rpc('join_class', { p_code });

      if (error) {
        const msg = (error.message || '').toLowerCase();
        if (msg.includes('too_many_attempts') || msg.includes('too many')) {
          return 'too_many_attempts';
        }
        if (msg.includes('removed')) {
          return 'removed';
        }
        if (msg.includes('login_required') || msg.includes('not authenticated')) {
          return 'login_required';
        }
        if (msg.includes('invalid_code') || msg.includes('invalid')) {
          return 'invalid_code';
        }
        throw new Error('Could not join class right now. Please try again.');
      }

      const status = parseJoinClassResponse(data);
      if (status === 'joined') {
        invalidateLibraryCache();
        await verifySessionRole(sessionCheck.session);
      }
      return status;
    },
    [isAdmin, verifySessionRole]
  );

  const fullName = useMemo(
    () =>
      (user?.user_metadata?.full_name as string | undefined)?.trim() ||
      memberships.find((m) => m.full_name)?.full_name?.trim() ||
      user?.email?.split('@')[0] ||
      'Student',
    [user, memberships]
  );

  const loading = authBooting || (Boolean(user) && roleLoading);

  const contextValue = useMemo<AuthContextValue>(
    () => ({
      session,
      user,
      isAdmin,
      memberships,
      loading,
      roleError,
      fullName,
      signIn,
      signUpStudent,
      signOut,
      refreshUserState,
      retryRoleCheck,
      joinClass,
    }),
    [
      session,
      user,
      isAdmin,
      memberships,
      loading,
      roleError,
      fullName,
      signIn,
      signUpStudent,
      signOut,
      refreshUserState,
      retryRoleCheck,
      joinClass,
    ]
  );

  return <AuthContext.Provider value={contextValue}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}

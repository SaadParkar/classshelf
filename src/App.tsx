import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { AuthProvider, useAuth } from '@/src/contexts/AuthContext';
import { ToastProvider } from '@/src/components/ToastProvider';
import { StudentHeader, TeacherHeader, type AppRoute } from '@/src/components/Navbar';
import { AuthPage } from '@/src/pages/AuthPages';
import { SkeletonCards, SkeletonRow } from '@/src/components/MotionPrimitives';

// Lazy-loaded Student Pages
const StudentHomePage = React.lazy(() =>
  import('@/src/pages/StudentHomePage').then((m) => ({ default: m.StudentHomePage }))
);
const JoinClassPage = React.lazy(() =>
  import('@/src/pages/JoinClassPage').then((m) => ({ default: m.JoinClassPage }))
);
const SubjectsListPage = React.lazy(() =>
  import('@/src/pages/SubjectsPages').then((m) => ({ default: m.SubjectsListPage }))
);
const SubjectDetailPage = React.lazy(() =>
  import('@/src/pages/SubjectsPages').then((m) => ({ default: m.SubjectDetailPage }))
);
const FileViewerPage = React.lazy(() =>
  import('@/src/pages/FileViewerPage').then((m) => ({ default: m.FileViewerPage }))
);
const NoticesPage = React.lazy(() =>
  import('@/src/pages/NoticesPage').then((m) => ({ default: m.NoticesPage }))
);
const SearchPage = React.lazy(() =>
  import('@/src/pages/SearchPage').then((m) => ({ default: m.SearchPage }))
);
const ProfilePage = React.lazy(() =>
  import('@/src/pages/ProfilePage').then((m) => ({ default: m.ProfilePage }))
);

// Lazy-loaded Teacher Pages
const TeacherDashboardPage = React.lazy(() =>
  import('@/src/pages/admin/TeacherDashboardPage').then((m) => ({
    default: m.TeacherDashboardPage,
  }))
);
const UploadMaterialPage = React.lazy(() =>
  import('@/src/pages/admin/UploadMaterialPage').then((m) => ({
    default: m.UploadMaterialPage,
  }))
);
const ManageFilesPage = React.lazy(() =>
  import('@/src/pages/admin/ManageFilesPage').then((m) => ({ default: m.ManageFilesPage }))
);
const ManageNoticesPage = React.lazy(() =>
  import('@/src/pages/admin/ManageNoticesPage').then((m) => ({
    default: m.ManageNoticesPage,
  }))
);
const ManageSubjectsPage = React.lazy(() =>
  import('@/src/pages/admin/ManageSubjectsPage').then((m) => ({
    default: m.ManageSubjectsPage,
  }))
);
const ManageClassesPage = React.lazy(() =>
  import('@/src/pages/admin/ManageClassesPage').then((m) => ({
    default: m.ManageClassesPage,
  }))
);
const TeacherClassPage = React.lazy(() =>
  import('@/src/pages/admin/TeacherClassPage').then((m) => ({
    default: m.TeacherClassPage,
  }))
);

function parseHashToRoute(hash: string): AppRoute {
  const cleaned = hash.replace(/^#\/?/, '');
  const [pathPart, queryPart] = cleaned.split('?');
  const segments = pathPart.split('/').filter(Boolean);
  const params = new URLSearchParams(queryPart || '');

  if (segments.length === 0 || segments[0] === 'home') return { page: 'home' };
  if (segments[0] === 'login') return { page: 'login' };
  if (segments[0] === 'signup') return { page: 'signup' };
  if (segments[0] === 'teacher-login') return { page: 'teacher-login' };
  if (segments[0] === 'join') return { page: 'join' };
  if (segments[0] === 'subjects') {
    return { page: 'subjects', classId: params.get('class') || undefined };
  }
  if (segments[0] === 'subject' && segments[1]) {
    return { page: 'subject', subjectId: decodeURIComponent(segments[1]) };
  }
  if (segments[0] === 'file' && segments[1]) {
    return { page: 'file', fileId: decodeURIComponent(segments[1]) };
  }
  if (segments[0] === 'notices') {
    return { page: 'notices', classId: params.get('class') || undefined };
  }
  if (segments[0] === 'search') {
    return { page: 'search', query: params.get('q') || undefined };
  }
  if (segments[0] === 'profile') return { page: 'profile' };
  if (segments[0] === 'admin') {
    if (segments[1] === 'class' && segments[2]) {
      return { page: 'admin-class', classId: decodeURIComponent(segments[2]) };
    }
    if (segments[1] === 'upload') return { page: 'admin-upload' };
    if (segments[1] === 'files') return { page: 'admin-files' };
    if (segments[1] === 'notices') return { page: 'admin-notices' };
    if (segments[1] === 'subjects') return { page: 'admin-subjects' };
    if (segments[1] === 'classes') return { page: 'admin-classes' };
    return { page: 'admin' };
  }
  return { page: 'home' };
}

function routeToHash(route: AppRoute): string {
  switch (route.page) {
    case 'home':
      return '#/home';
    case 'login':
      return '#/login';
    case 'signup':
      return '#/signup';
    case 'teacher-login':
      return '#/teacher-login';
    case 'join':
      return '#/join';
    case 'subjects':
      return route.classId
        ? `#/subjects?class=${encodeURIComponent(route.classId)}`
        : '#/subjects';
    case 'subject':
      return `#/subject/${encodeURIComponent(route.subjectId)}`;
    case 'file':
      return `#/file/${encodeURIComponent(route.fileId)}`;
    case 'notices':
      return route.classId
        ? `#/notices?class=${encodeURIComponent(route.classId)}`
        : '#/notices';
    case 'search':
      return route.query ? `#/search?q=${encodeURIComponent(route.query)}` : '#/search';
    case 'profile':
      return '#/profile';
    case 'admin':
      return '#/admin';
    case 'admin-class':
      return `#/admin/class/${encodeURIComponent(route.classId)}`;
    case 'admin-upload':
      return '#/admin/upload';
    case 'admin-files':
      return '#/admin/files';
    case 'admin-notices':
      return '#/admin/notices';
    case 'admin-subjects':
      return '#/admin/subjects';
    case 'admin-classes':
      return '#/admin/classes';
  }
}

function PageFallback() {
  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <SkeletonCards count={3} />
      <SkeletonRow count={3} />
    </main>
  );
}

function AppShell() {
  const { user, isAdmin, loading, roleError, retryRoleCheck, signOut } = useAuth();
  const [route, setRoute] = useState<AppRoute>(() =>
    parseHashToRoute(typeof window !== 'undefined' ? window.location.hash : '')
  );

  const navigate = useCallback((next: AppRoute) => {
    const nextHash = routeToHash(next);
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      setRoute(parseHashToRoute(window.location.hash));
      window.scrollTo({ top: 0, behavior: 'auto' });
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Pre-warm lazy page modules shortly after boot so page-turns feel instantaneous
  useEffect(() => {
    if (!user) return;
    const timer = window.setTimeout(() => {
      if (isAdmin) {
        void import('@/src/pages/admin/TeacherClassPage');
        void import('@/src/pages/admin/UploadMaterialPage');
        void import('@/src/pages/admin/ManageFilesPage');
        void import('@/src/pages/admin/ManageNoticesPage');
        void import('@/src/pages/admin/ManageSubjectsPage');
        void import('@/src/pages/admin/ManageClassesPage');
      } else {
        void import('@/src/pages/SubjectsPages');
        void import('@/src/pages/NoticesPage');
        void import('@/src/pages/SearchPage');
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [user, isAdmin]);

  if (loading) {
    return (
      <div className="min-h-screen study-desk-bg">
        <header className="bg-[#FFFDF8] border-b border-[#DFD5C0] h-16" />
        <PageFallback />
      </div>
    );
  }

  // Unauthenticated view -> Welcome / Login / Signup / Teacher Login
  if (!user) {
    const authMode =
      route.page === 'signup' || route.page === 'teacher-login' ? route.page : 'login';
    return <AuthPage mode={authMode} navigate={navigate} />;
  }

  // If the admins role check returned an error, surface it on screen instead of treating user as student
  if (roleError) {
    return (
      <div className="min-h-screen study-desk-bg text-navy-ink flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-[#FFFDF8] border border-light-error/30 rounded-2xl p-8 space-y-4 text-center shadow-xs">
          <h1 className="font-fraunces text-2xl font-bold text-light-on-error-container">
            Could not verify account role
          </h1>
          <p className="text-sm text-light-on-error-container bg-light-error-container rounded-lg p-3">
            {roleError}
          </p>
          <div className="flex items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => void retryRoleCheck()}
              className="min-h-10 px-5 rounded-lg bg-cobalt text-white text-sm font-semibold cursor-pointer"
            >
              Retry
            </button>
            <button
              type="button"
              onClick={async () => {
                await signOut();
                navigate({ page: 'login' });
              }}
              className="min-h-10 px-5 rounded-lg border border-[#D8CEB8] bg-white text-sm font-semibold text-navy-ink cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  const hasExplicitHash =
    typeof window !== 'undefined' &&
    window.location.hash !== '' &&
    window.location.hash !== '#' &&
    window.location.hash !== '#/';

  // Authenticated user hitting auth routes (or root with no hash) -> send to dashboard or home
  const effectiveRoute: AppRoute =
    route.page === 'login' ||
    route.page === 'signup' ||
    route.page === 'teacher-login' ||
    (!hasExplicitHash && isAdmin)
      ? isAdmin
        ? { page: 'admin' }
        : { page: 'home' }
      : route;

  // Guard admin routes for non-admin students
  const isAdminRoute = effectiveRoute.page.startsWith('admin');
  const resolvedRoute: AppRoute =
    isAdminRoute && !isAdmin ? { page: 'home' } : effectiveRoute;

  const showingTeacherHeader = isAdmin && resolvedRoute.page.startsWith('admin');

  return (
    <div className="min-h-screen study-desk-bg text-navy-ink flex flex-col">
      {showingTeacherHeader ? (
        <TeacherHeader route={resolvedRoute} navigate={navigate} />
      ) : (
        <StudentHeader route={resolvedRoute} navigate={navigate} />
      )}

      <div className="flex-1">
        <Suspense fallback={<PageFallback />}>
          {resolvedRoute.page === 'home' && (
            <StudentHomePage key="home" navigate={navigate} />
          )}
          {resolvedRoute.page === 'join' && (
            <JoinClassPage key="join" navigate={navigate} />
          )}
          {resolvedRoute.page === 'subjects' && (
            <SubjectsListPage
              key={`subjects-${resolvedRoute.classId || 'all'}`}
              initialClassId={resolvedRoute.classId}
              navigate={navigate}
            />
          )}
          {resolvedRoute.page === 'subject' && (
            <SubjectDetailPage
              key={`subject-${resolvedRoute.subjectId}`}
              subjectId={resolvedRoute.subjectId}
              navigate={navigate}
            />
          )}
          {resolvedRoute.page === 'file' && (
            <FileViewerPage
              key={`file-${resolvedRoute.fileId}`}
              fileId={resolvedRoute.fileId}
              navigate={navigate}
            />
          )}
          {resolvedRoute.page === 'notices' && (
            <NoticesPage
              key={`notices-${resolvedRoute.classId || 'all'}`}
              initialClassId={resolvedRoute.classId}
            />
          )}
          {resolvedRoute.page === 'search' && (
            <SearchPage
              key={`search-${resolvedRoute.query || ''}`}
              initialQuery={resolvedRoute.query}
              navigate={navigate}
            />
          )}
          {resolvedRoute.page === 'profile' && (
            <ProfilePage key="profile" navigate={navigate} />
          )}
          {resolvedRoute.page === 'admin' && (
            <TeacherDashboardPage key="admin" navigate={navigate} />
          )}
          {resolvedRoute.page === 'admin-class' && (
            <TeacherClassPage
              key={`admin-class-${resolvedRoute.classId}`}
              classId={resolvedRoute.classId}
              navigate={navigate}
            />
          )}
          {resolvedRoute.page === 'admin-upload' && (
            <UploadMaterialPage key="admin-upload" navigate={navigate} />
          )}
          {resolvedRoute.page === 'admin-files' && (
            <ManageFilesPage key="admin-files" navigate={navigate} />
          )}
          {resolvedRoute.page === 'admin-notices' && (
            <ManageNoticesPage key="admin-notices" />
          )}
          {resolvedRoute.page === 'admin-subjects' && (
            <ManageSubjectsPage key="admin-subjects" />
          )}
          {resolvedRoute.page === 'admin-classes' && (
            <ManageClassesPage key="admin-classes" />
          )}
        </Suspense>
      </div>

      <footer className="border-t border-[#DFD5C0] bg-[#FAF6EC] mt-12 pb-20 md:pb-0">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-[#5A5243]">
          <p>ClassShelf · Department of Information Technology</p>
          <div className="flex items-center gap-6">
            {isAdmin && (
              <button
                type="button"
                onClick={() =>
                  navigate(
                    showingTeacherHeader ? { page: 'home' } : { page: 'admin' }
                  )
                }
                className="hover:text-navy-ink transition-colors cursor-pointer"
              >
                {showingTeacherHeader ? 'Student View' : 'Teacher Portal'}
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate({ page: 'notices' })}
              className="hover:text-navy-ink transition-colors cursor-pointer"
            >
              Notices
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <AppShell />
      </AuthProvider>
    </ToastProvider>
  );
}

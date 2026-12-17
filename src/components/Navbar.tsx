import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  BookMarked,
  BookOpen,
  Eye,
  FileText,
  FileUp,
  Home,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Search,
  ShieldCheck,
  User as UserIcon,
  Users,
} from 'lucide-react';
import { useAuth } from '@/src/contexts/AuthContext';
import { getInitials } from '@/src/lib/theme';

export type AppRoute =
  | { page: 'home' }
  | { page: 'join' }
  | { page: 'subjects'; classId?: string }
  | { page: 'subject'; subjectId: string }
  | { page: 'file'; fileId: string }
  | { page: 'notices'; classId?: string }
  | { page: 'search'; query?: string }
  | { page: 'profile' }
  | { page: 'login' }
  | { page: 'signup' }
  | { page: 'teacher-login' }
  | { page: 'admin' }
  | { page: 'admin-class'; classId: string }
  | { page: 'admin-upload' }
  | { page: 'admin-files' }
  | { page: 'admin-notices' }
  | { page: 'admin-subjects' }
  | { page: 'admin-classes' };

interface NavbarProps {
  route: AppRoute;
  navigate: (next: AppRoute) => void;
}

function BrandCrest() {
  return (
    <span className="w-9 h-9 rounded-xl bg-cobalt text-white flex items-center justify-center shadow-[0_3px_8px_-2px_rgba(47,91,234,0.5)] border border-[#1E44B8]/30 transition-transform duration-150 group-hover:-rotate-3 shrink-0 relative overflow-hidden">
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className="block"
      >
        <path
          d="M4 6.5C4 5.4 4.9 4.5 6 4.5H11.2C11.6 4.5 12 4.9 12 5.3V18.8C12 18.8 9.6 17.6 6 17.6C4.9 17.6 4 16.7 4 15.6V6.5Z"
          fill="#FFFDF8"
          fillOpacity="0.96"
        />
        <path
          d="M20 6.5C20 5.4 19.1 4.5 18 4.5H12.8C12.4 4.5 12 4.9 12 5.3V18.8C12 18.8 14.4 17.6 18 17.6C19.1 17.6 20 16.7 20 15.6V6.5Z"
          fill="#DCE6FC"
        />
        <path d="M14.5 4.5H17.5V11L16 9.8L14.5 11V4.5Z" fill="#F5A524" />
      </svg>
    </span>
  );
}

function BookRibbonTopStrip() {
  return (
    <div aria-hidden="true" className="relative">
      <div className="cs-spine-ribbon" />
      <div className="h-px w-full bg-[#E6DEC8]" />
    </div>
  );
}

export const StudentHeader = React.memo(function StudentHeader({ route, navigate }: NavbarProps) {
  const { fullName, isAdmin, memberships } = useAuth();
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [searchValue, setSearchValue] = useState(
    route.page === 'search' ? route.query || '' : ''
  );

  useEffect(() => {
    if (route.page === 'search') {
      setSearchValue(route.query || '');
    }
  }, [route]);

  // Press '/' anywhere outside inputs to jump straight to search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      e.preventDefault();
      if (searchInputRef.current && window.innerWidth >= 640) {
        searchInputRef.current.focus();
      } else {
        navigate({ page: 'search' });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [navigate]);

  const initials = getInitials(fullName);
  const firstName = fullName.split(/\s+/)[0] || 'Profile';
  const activeEnrollmentCount = memberships.filter((m) => !m.removed).length;
  const hasSingleClassLock = !isAdmin && activeEnrollmentCount >= 1;

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    navigate({ page: 'search', query: searchValue.trim() });
  };

  const navItems: {
    key: 'home' | 'subjects' | 'notices' | 'join';
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    active: boolean;
    target: AppRoute;
  }[] = [
    {
      key: 'home',
      label: hasSingleClassLock ? 'My Class' : 'My Classes',
      icon: BookMarked,
      active: route.page === 'home',
      target: { page: 'home' },
    },
    {
      key: 'subjects',
      label: 'Subjects',
      icon: BookOpen,
      active: route.page === 'subjects' || route.page === 'subject',
      target: { page: 'subjects' },
    },
    {
      key: 'notices',
      label: 'Notices',
      icon: Bell,
      active: route.page === 'notices',
      target: { page: 'notices' },
    },
    {
      key: 'join',
      label: hasSingleClassLock ? 'Class Pass' : 'Join Class',
      icon: KeyRound,
      active: route.page === 'join',
      target: { page: 'join' },
    },
  ];

  return (
    <>
      <header className="cs-sticky-gpu bg-[#FFFDF8] border-b border-[#D8CEB8] shadow-[0_4px_14px_-6px_rgba(45,34,16,0.10)] sticky top-0 z-30">
        <BookRibbonTopStrip />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-[68px] flex items-center justify-between gap-3 lg:gap-6">
          {/* Zone 1: Brand Crest & Wordmark */}
          <button
            type="button"
            onClick={() => navigate({ page: 'home' })}
            className="flex items-center gap-2.5 shrink-0 text-left group focus:outline-none focus-visible:ring-2 focus-visible:ring-cobalt focus-visible:ring-offset-2 focus-visible:ring-offset-[#FFFDF8] rounded-xl cursor-pointer whitespace-nowrap"
          >
            <BrandCrest />
            <div className="flex items-baseline gap-2">
              <span className="font-fraunces font-bold text-[21px] tracking-tight text-navy-ink whitespace-nowrap">
                ClassShelf
              </span>
              <span className="hidden xl:inline-block text-[11px] font-semibold tracking-wide text-[#7A6C55] border-l border-[#DFD5C0] pl-2">
                IT Study Desk
              </span>
            </div>
          </button>

          {/* Zone 2: Crafted Archival Nav Rail */}
          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-1 bg-[#F6F0E0]/80 border border-[#E2D8C1] rounded-xl p-1"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.key}
                  type="button"
                  data-active={item.active ? 'true' : 'false'}
                  onClick={() => navigate(item.target)}
                  className={`cs-nav-link relative px-3 py-2 text-[13.5px] font-semibold inline-flex items-center gap-1.5 rounded-lg transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-cobalt focus-visible:ring-offset-1 ${
                    item.active
                      ? 'bg-[#FFFDF8] text-cobalt shadow-[0_1px_2px_rgba(45,34,16,0.08)]'
                      : 'text-[#5A5243] hover:text-navy-ink hover:bg-[#FFFDF8]/70'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      item.active ? 'text-cobalt' : 'text-[#7D725D]'
                    }`}
                    aria-hidden="true"
                  />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Search & Account Controls */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0 justify-end">
            <button
              type="button"
              onClick={() => navigate({ page: 'search' })}
              aria-label="Search notes"
              className="lg:hidden h-10 w-10 rounded-xl border border-[#D8CEB8] bg-[#FAF5E7] hover:bg-[#EFE7D5] text-[#5A5243] inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              <Search className="w-4 h-4" aria-hidden="true" />
            </button>
            <form onSubmit={handleSearchSubmit} className="relative w-44 xl:w-60 hidden lg:block">
              <label htmlFor="top-search-input" className="sr-only">
                Search notes, subjects, or units
              </label>
              <Search
                className="w-4 h-4 text-[#7D725D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                id="top-search-input"
                type="search"
                value={searchValue}
                onChange={(e) => setSearchValue(e.target.value)}
                placeholder="Search notes"
                className="cs-input w-full h-10 pl-9 pr-8 rounded-xl text-sm font-medium bg-[#FAF5E7]"
              />
              <kbd
                aria-hidden="true"
                className="inline-flex items-center justify-center w-5 h-5 rounded border border-[#D8CEB8] bg-[#FFFDF8] font-mono text-[10px] font-semibold text-[#7D725D] shadow-[0_1px_0_#D8CEB8] absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none"
              >
                /
              </kbd>
            </form>

            {isAdmin && (
              <button
                type="button"
                onClick={() => navigate({ page: 'admin' })}
                className="h-10 px-3.5 rounded-xl bg-navy-ink hover:bg-[#1E293B] active:scale-[0.98] text-white text-sm font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-[background-color,transform] duration-150 cursor-pointer shadow-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-cobalt focus-visible:ring-offset-2"
              >
                <ShieldCheck className="w-4 h-4 text-[#F5A524]" aria-hidden="true" />
                <span className="hidden sm:inline">Teacher Portal</span>
                <span className="sm:hidden">Faculty</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => navigate({ page: 'profile' })}
              className={`h-10 pl-2 pr-3 rounded-xl border bg-[#FFFDF8] hover:bg-[#F5EFE0] active:scale-[0.98] text-sm font-semibold text-navy-ink inline-flex items-center gap-2 shrink-0 transition-[background-color,transform] duration-150 whitespace-nowrap cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-cobalt focus-visible:ring-offset-2 ${
                route.page === 'profile'
                  ? 'border-cobalt text-cobalt bg-[#EBF0FD]/50'
                  : 'border-[#D8CEB8]'
              }`}
            >
              <span className="w-6 h-6 rounded-lg bg-cobalt text-white font-mono text-xs font-semibold flex items-center justify-center">
                {initials}
              </span>
              <span className="hidden lg:inline max-w-[110px] truncate">{firstName}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile Navigation"
        className="cs-sticky-gpu md:hidden fixed bottom-0 inset-x-0 bg-[#FFFDF8] border-t border-[#D8CEB8] shadow-[0_-2px_10px_-4px_rgba(45,34,16,0.08)] z-40"
      >
        <div className="max-w-lg mx-auto grid grid-cols-5 h-14">
          {[
            { key: 'home', label: 'Home', icon: Home, active: route.page === 'home', target: { page: 'home' } as AppRoute },
            {
              key: 'subjects',
              label: 'Subjects',
              icon: BookOpen,
              active: route.page === 'subjects' || route.page === 'subject',
              target: { page: 'subjects' } as AppRoute,
            },
            { key: 'search', label: 'Search', icon: Search, active: route.page === 'search', target: { page: 'search' } as AppRoute },
            { key: 'notices', label: 'Notices', icon: Bell, active: route.page === 'notices', target: { page: 'notices' } as AppRoute },
            { key: 'profile', label: 'Profile', icon: UserIcon, active: route.page === 'profile', target: { page: 'profile' } as AppRoute },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => navigate(item.target)}
                className={`relative flex flex-col items-center justify-center gap-0.5 text-[11px] cursor-pointer transition-colors duration-150 ${
                  item.active
                    ? 'text-cobalt font-semibold bg-[#EBF0FD]/40'
                    : 'text-[#5A5243] hover:text-navy-ink'
                }`}
              >
                {item.active && (
                  <span
                    className="absolute top-0 inset-x-3 h-[3px] rounded-b-full bg-cobalt"
                    aria-hidden="true"
                  />
                )}
                <Icon className="w-4 h-4" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
});

export const TeacherHeader = React.memo(function TeacherHeader({ route, navigate }: NavbarProps) {
  const { signOut } = useAuth();

  const navItems: {
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    active: boolean;
    target: AppRoute;
  }[] = [
    { label: 'Dashboard', icon: LayoutDashboard, active: route.page === 'admin', target: { page: 'admin' } },
    { label: 'Upload', icon: FileUp, active: route.page === 'admin-upload', target: { page: 'admin-upload' } },
    { label: 'Files', icon: FileText, active: route.page === 'admin-files', target: { page: 'admin-files' } },
    { label: 'Notices', icon: Bell, active: route.page === 'admin-notices', target: { page: 'admin-notices' } },
    { label: 'Subjects', icon: BookOpen, active: route.page === 'admin-subjects', target: { page: 'admin-subjects' } },
    {
      label: 'Classes',
      icon: Users,
      active: route.page === 'admin-classes' || route.page === 'admin-class',
      target: { page: 'admin-classes' },
    },
  ];

  return (
    <header className="cs-sticky-gpu bg-[#FFFDF8] border-b border-[#D8CEB8] shadow-[0_4px_14px_-6px_rgba(45,34,16,0.10)] sticky top-0 z-30">
      <BookRibbonTopStrip />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-[68px] flex items-center justify-between gap-3 lg:gap-6">
        {/* Zone 1: Brand Crest */}
        <button
          type="button"
          onClick={() => navigate({ page: 'admin' })}
          className="flex items-center gap-2.5 shrink-0 group focus:outline-none focus-visible:ring-2 focus-visible:ring-cobalt focus-visible:ring-offset-2 focus-visible:ring-offset-[#FFFDF8] rounded-xl cursor-pointer whitespace-nowrap"
        >
          <BrandCrest />
          <div className="flex items-baseline gap-2">
            <span className="font-fraunces font-bold text-[20px] text-navy-ink whitespace-nowrap">
              ClassShelf
            </span>
            <span className="text-xs font-semibold text-cobalt bg-[#EBF0FD] border border-[#C8D6FA] px-2 py-0.5 rounded-md">
              Faculty
            </span>
          </div>
        </button>

        {/* Zone 2: Crafted Archival Nav Rail */}
        <nav
          aria-label="Teacher navigation"
          className="hidden lg:flex items-center gap-1 bg-[#F6F0E0]/80 border border-[#E2D8C1] rounded-xl p-1"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.label}
                type="button"
                data-active={item.active ? 'true' : 'false'}
                onClick={() => navigate(item.target)}
                className={`cs-nav-link relative px-2.5 xl:px-3 py-2 text-[13.5px] font-semibold inline-flex items-center gap-1.5 rounded-lg transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-cobalt focus-visible:ring-offset-1 ${
                  item.active
                    ? 'bg-[#FFFDF8] text-cobalt shadow-[0_1px_2px_rgba(45,34,16,0.08)]'
                    : 'text-[#5A5243] hover:text-navy-ink hover:bg-[#FFFDF8]/70'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    item.active ? 'text-cobalt' : 'text-[#7D725D]'
                  }`}
                  aria-hidden="true"
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Zone 3: View Switch & Sign Out */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => navigate({ page: 'home' })}
            className="min-h-10 px-3.5 rounded-xl border border-[#D8CEB8] bg-[#FAF5E7] hover:bg-[#EFE7D5] active:scale-[0.98] text-sm font-semibold text-navy-ink whitespace-nowrap inline-flex items-center gap-1.5 transition-[background-color,transform] duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-cobalt focus-visible:ring-offset-2"
          >
            <Eye className="w-4 h-4 text-cobalt" aria-hidden="true" />
            <span>Student View</span>
          </button>
          <button
            type="button"
            onClick={async () => {
              await signOut();
              navigate({ page: 'login' });
            }}
            className="min-h-10 px-3.5 rounded-xl border border-[#D8CEB8] bg-[#FFFDF8] hover:bg-[#FFEAE5] hover:border-[#E5A799] hover:text-[#9A2714] active:scale-[0.98] text-sm font-semibold text-[#5A5243] whitespace-nowrap inline-flex items-center gap-1.5 transition-[background-color,color,border-color,transform] duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-cobalt focus-visible:ring-offset-2"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">Sign Out</span>
          </button>
        </div>
      </div>

      {/* Responsive Teacher Sub-nav for < lg screens */}
      <div className="lg:hidden border-t border-[#E6DEC9] bg-[#F5EFE0] overflow-x-auto">
        <div className="max-w-7xl mx-auto px-4 flex items-center gap-2 py-2">
          {navItems.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => navigate(item.target)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer ${
                item.active
                  ? 'bg-cobalt text-white'
                  : 'bg-[#FFFDF8] border border-[#D8CEB8] text-navy-ink hover:bg-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>
    </header>
  );
});

import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Eye,
  EyeOff,
  GraduationCap,
  Lock,
  Mail,
  ShieldCheck,
  User,
} from 'lucide-react';
import { useAuth } from '@/src/contexts/AuthContext';
import type { AppRoute } from '@/src/components/Navbar';

interface AuthPageProps {
  mode: 'login' | 'signup' | 'teacher-login';
  navigate: (next: AppRoute) => void;
}

const SHOWCASE_VOLUMES = [
  {
    code: 'SEM 05',
    title: 'TY BSc IT · Semester 5',
    meta: 'Core Systems · Web & Security',
    bg: 'bg-cobalt',
    text: 'text-white',
    sub: 'text-white/85',
    offset: 'ml-6 mr-2 book-volume-top',
  },
  {
    code: 'SEM 06',
    title: 'TY BSc IT · Semester 6',
    meta: 'Cloud · Data & Project Notes',
    bg: 'bg-[#0B7A65]',
    text: 'text-white',
    sub: 'text-white/85',
    offset: 'ml-1 mr-7',
  },
  {
    code: 'PG 01',
    title: 'MSc IT · Advanced Track',
    meta: 'Research · Labs & Seminars',
    bg: 'bg-[#E55637]',
    text: 'text-white',
    sub: 'text-white/90',
    offset: 'ml-8 mr-0',
  },
  {
    code: 'NOTICES',
    title: 'Department Notice Board',
    meta: 'Submissions · Exam Schedules',
    bg: 'bg-[#F5A524]',
    text: 'text-navy-ink',
    sub: 'text-navy-ink/80',
    offset: 'ml-2 mr-5',
  },
];

export function AuthPage({ mode, navigate }: AuthPageProps) {
  const { signIn, signUpStudent } = useAuth();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const isTeacherPortal = mode === 'teacher-login';
  const isSignup = mode === 'signup';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);

    if (!email.trim() || !password) {
      setError('Please enter your email and password.');
      return;
    }

    if (isSignup && fullName.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setSubmitting(true);
    try {
      if (isSignup) {
        await signUpStudent(fullName, email, password);
        navigate({ page: 'join' });
      } else {
        const res = await signIn(email, password);
        if (res.isAdmin) {
          navigate({ page: 'admin' });
        } else {
          if (isTeacherPortal) {
            setInfoMessage(
              'Signed in as a student account. Redirecting to your study desk...'
            );
          }
          navigate({ page: 'home' });
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="font-inter min-h-screen study-desk-bg text-navy-ink flex flex-col justify-between">
      {/* Top Bar */}
      <header className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => navigate({ page: 'login' })}
          className="flex items-center gap-3 text-left group cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt rounded-lg"
        >
          <span className="w-9 h-9 rounded-xl bg-cobalt text-white flex items-center justify-center font-fraunces font-bold text-[18px] shadow-xs transition-transform duration-150 group-hover:-rotate-3">
            C
          </span>
          <span className="font-fraunces font-bold text-[22px] tracking-tight text-navy-ink">
            ClassShelf
          </span>
        </button>

        {isTeacherPortal ? (
          <button
            type="button"
            onClick={() => {
              setError(null);
              setInfoMessage(null);
              navigate({ page: 'login' });
            }}
            className="min-h-10 px-4 rounded-xl border border-[#D8CEB8] bg-[#FFFDF8] hover:bg-white text-sm font-semibold text-navy-ink inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-transform duration-150 active:scale-[0.98] cursor-pointer shadow-2xs"
          >
            <ArrowLeft className="w-4 h-4 text-cobalt" aria-hidden="true" />
            <span>Student Sign In</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              setError(null);
              setInfoMessage(null);
              navigate({ page: 'teacher-login' });
            }}
            className="min-h-10 px-4 rounded-xl border border-[#D8CEB8] bg-[#FFFDF8] hover:bg-white text-sm font-semibold text-cobalt inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-transform duration-150 active:scale-[0.98] cursor-pointer shadow-2xs"
          >
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            <span>Teacher Portal</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </header>

      {/* Main Split Study Desk Showcase + Manila Card Auth Form */}
      <main className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-4 sm:py-8 flex-1 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          {/* Left Study Desk Bookshelf Showcase */}
          <section className="hidden lg:flex lg:col-span-6 bg-[#FFFDF8] border border-[#D8CEB8] rounded-2xl p-8 xl:p-10 flex-col justify-between shadow-xs cs-page-turn">
            <div className="space-y-4">
              <p className="inline-flex items-center gap-2 text-xs font-semibold text-cobalt tracking-wide">
                <GraduationCap className="w-4 h-4" aria-hidden="true" />
                <span>Department of Information Technology</span>
              </p>
              <h2 className="font-fraunces text-[34px] leading-[40px] font-semibold tracking-tight text-navy-ink text-balance max-w-md">
                {isTeacherPortal
                  ? 'Manage notes, units, and notices from one calm desk.'
                  : 'Every lecture note, lab manual, and notice on one shelf.'}
              </h2>
              <p className="text-[15px] leading-relaxed text-[#5A5243] max-w-md">
                {isTeacherPortal
                  ? 'Upload PDF, DOCX, and diagram files directly to syllabus units, control class join codes, and broadcast urgent updates.'
                  : 'Create your student account in seconds, enter your class code, preview PDFs in-browser, and never miss a department notice.'}
              </p>
            </div>

            {/* Interactive Tactile Book Stack */}
            <div className="book-stack py-6 space-y-3 my-4" aria-hidden="true">
              {SHOWCASE_VOLUMES.map((vol) => (
                <div
                  key={vol.code}
                  className={`book-volume ${vol.bg} ${vol.text} ${vol.offset} px-5 py-3.5 flex items-center justify-between gap-4`}
                >
                  <div className="min-w-0">
                    <p className={`text-[11px] font-semibold ${vol.sub}`}>{vol.meta}</p>
                    <p className="font-fraunces font-semibold text-base truncate">{vol.title}</p>
                  </div>
                  <span className="font-mono text-[11px] font-semibold px-2.5 py-1 rounded bg-[#FFFDF8] text-navy-ink shrink-0 tabular-nums">
                    {vol.code}
                  </span>
                </div>
              ))}
            </div>

            <div className="pt-4 border-t border-dashed border-[#DFD5C0] flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium text-[#6B5F4B]">
              <span className="inline-flex items-center gap-1.5 text-navy-ink font-semibold">
                <BookOpen className="w-3.5 h-3.5 text-cobalt" aria-hidden="true" />
                <span>TY BSc IT Sem 5 &amp; 6</span>
              </span>
              <span aria-hidden="true">·</span>
              <span>MSc IT</span>
              <span aria-hidden="true">·</span>
              <span>In-App PDF &amp; Image Preview</span>
            </div>
          </section>

          {/* Right Form Column (Manila Index Card) */}
          <section className="lg:col-span-6 flex items-center justify-center cs-page-turn">
            <div className="w-full max-w-md lg:max-w-none relative pt-4">
              <span
                aria-hidden="true"
                className="inline-flex items-center h-6 px-4 rounded-t-lg bg-[#E5C787] border border-b-0 border-[#C9A860] text-[11px] font-semibold text-[#5C4415] ml-5"
              >
                {isTeacherPortal
                  ? 'Faculty Desk Access'
                  : isSignup
                  ? 'New Student Card'
                  : 'Student Study Pass'}
              </span>

              <div className="bg-[#FFFDF8] border border-[#D8CEB8] rounded-b-2xl rounded-tr-2xl p-6 sm:p-8 xl:p-10 space-y-6 shadow-xs">
                <div key={mode} className="space-y-2 cs-page-turn">
                  <p className="text-xs font-semibold text-cobalt tracking-wide">
                    {isTeacherPortal
                      ? 'Faculty Administration'
                      : 'TY BSc IT · Sem 5 & Sem 6 · MSc IT'}
                  </p>

                  <h1 className="font-fraunces text-[28px] leading-[34px] sm:text-[32px] sm:leading-[38px] font-semibold text-navy-ink text-balance">
                    {isTeacherPortal
                      ? "Welcome back, Ma'am"
                      : isSignup
                      ? 'Create your student shelf'
                      : 'Sign in to your desk'}
                  </h1>

                  <p className="text-[15px] leading-relaxed text-[#5A5243]">
                    {isTeacherPortal
                      ? 'Sign in with your faculty email and password to upload notes, post notices, and manage classes.'
                      : isSignup
                      ? 'Register with your name, email, and password — you can join your class right away.'
                      : 'Use your email and password to access your joined classes, unit notes, and notices.'}
                  </p>
                </div>

                {!isTeacherPortal && (
                  <div
                    className="grid grid-cols-2 gap-1 p-1 bg-[#EFE7D5] rounded-xl border border-[#D8CEB8]"
                    role="tablist"
                    aria-label="Authentication mode"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={!isSignup}
                      onClick={() => {
                        setError(null);
                        setInfoMessage(null);
                        navigate({ page: 'login' });
                      }}
                      className={`min-h-10 rounded-lg text-sm font-semibold transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                        !isSignup
                          ? 'bg-[#FFFDF8] text-navy-ink shadow-2xs border border-[#D8CEB8]'
                          : 'text-[#5A5243] hover:text-navy-ink'
                      }`}
                    >
                      Sign In
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={isSignup}
                      onClick={() => {
                        setError(null);
                        setInfoMessage(null);
                        navigate({ page: 'signup' });
                      }}
                      className={`min-h-10 rounded-lg text-sm font-semibold transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                        isSignup
                          ? 'bg-[#FFFDF8] text-navy-ink shadow-2xs border border-[#D8CEB8]'
                          : 'text-[#5A5243] hover:text-navy-ink'
                      }`}
                    >
                      Student Sign Up
                    </button>
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                  {isSignup && (
                    <div>
                      <label
                        htmlFor="auth-fullname"
                        className="block text-sm font-semibold text-navy-ink mb-1.5"
                      >
                        Full name
                      </label>
                      <div className="relative">
                        <User
                          className="w-4 h-4 text-[#7D725D] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                          aria-hidden="true"
                        />
                        <input
                          id="auth-fullname"
                          type="text"
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder="e.g. Aarav Sharma"
                          autoComplete="name"
                          required
                          className="cs-input w-full h-12 pl-10 pr-4 rounded-xl text-[15px] font-medium"
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="auth-email"
                      className="block text-sm font-semibold text-navy-ink mb-1.5"
                    >
                      Email address
                    </label>
                    <div className="relative">
                      <Mail
                        className="w-4 h-4 text-[#7D725D] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        id="auth-email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder={
                          isTeacherPortal
                            ? 'faculty@college.edu'
                            : 'student@college.edu'
                        }
                        autoComplete="email"
                        required
                        className="cs-input w-full h-12 pl-10 pr-4 rounded-xl text-[15px] font-medium"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="auth-password"
                      className="block text-sm font-semibold text-navy-ink mb-1.5"
                    >
                      Password
                    </label>
                    <div className="relative">
                      <Lock
                        className="w-4 h-4 text-[#7D725D] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        id="auth-password"
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={
                          isSignup ? 'Minimum 6 characters' : 'Enter your password'
                        }
                        autoComplete={isSignup ? 'new-password' : 'current-password'}
                        required
                        className="cs-input w-full h-12 pl-10 pr-12 rounded-xl text-[15px] font-medium"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg flex items-center justify-center text-[#6B5F4B] hover:text-navy-ink hover:bg-[#F5EFE0] transition-colors cursor-pointer"
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <Eye className="w-4 h-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>

                  {error && (
                    <div
                      role="alert"
                      className="rounded-xl bg-light-error-container border border-light-error/30 p-3.5 flex items-start gap-2.5 text-sm text-light-on-error-container"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{error}</span>
                    </div>
                  )}

                  {infoMessage && (
                    <div
                      role="status"
                      className="rounded-xl bg-light-secondary-container border border-light-secondary/30 p-3.5 flex items-start gap-2.5 text-sm text-light-on-secondary-container"
                    >
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{infoMessage}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full min-h-12 px-6 rounded-xl bg-cobalt hover:bg-light-on-primary-container disabled:opacity-60 text-white text-[15px] font-semibold inline-flex items-center justify-center gap-2 transition-transform duration-150 active:scale-[0.985] cursor-pointer shadow-xs"
                  >
                    <span>
                      {submitting
                        ? 'Please wait...'
                        : isTeacherPortal
                        ? 'Sign In to Teacher Dashboard'
                        : isSignup
                        ? 'Create Account & Enter ClassShelf'
                        : 'Sign In'}
                    </span>
                    {!submitting && <ArrowRight className="w-4 h-4" aria-hidden="true" />}
                  </button>
                </form>

                <div className="pt-4 border-t border-dashed border-[#DFD5C0] flex items-center justify-between gap-2 text-xs text-[#6B5F4B]">
                  <span>
                    {isTeacherPortal
                      ? 'Verified via faculty directory on sign in.'
                      : isSignup
                      ? 'No inbox waiting — enter your class code next.'
                      : 'View & download study materials shared by your teacher.'}
                  </span>
                </div>
              </div>
            </div>
          </section>
        </div>
      </main>

      <footer className="max-w-7xl w-full mx-auto px-6 py-5 text-center text-xs sm:text-sm text-[#5A5243]">
        ClassShelf · Department of Information Technology
      </footer>
    </div>
  );
}

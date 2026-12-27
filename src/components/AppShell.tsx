import { useState, type ReactNode } from 'react';
import {
  LayoutDashboard,
  MessageSquare,
  BookOpen,
  ClipboardCheck,
  Network,
  CalendarCheck,
  Award,
  Trophy,
  CreditCard,
  User,
  Users,
  Shield,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useRouter } from '../context/RouterContext.tsx';
import type { Lang } from '../lib/i18n.ts';

interface AppShellProps {
  title: string;
  breadcrumb?: string;
  headerAction?: ReactNode;
  children: ReactNode;
}

export function AppShell({ title, breadcrumb, headerAction, children }: AppShellProps) {
  const { profile, plan, lang, setLang, t, signOutUser } = useAuth();
  const { pathname, navigate } = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const isMiniApp = window.location.search.includes('tg=1') || pathname === '/mini-app';

  const navItems = [
    { to: '/dashboard', label: t('dashboard'), icon: LayoutDashboard },
    { to: '/tutor', label: t('navTutor'), icon: MessageSquare },
    { to: '/subjects', label: t('navSubjects'), icon: BookOpen },
    { to: '/tests', label: t('navTests'), icon: ClipboardCheck },
    { to: '/knowledge-map', label: t('knowledgeMap'), icon: Network },
    { to: '/learning-plan', label: t('learningPlan'), icon: CalendarCheck },
    { to: '/achievements', label: t('achievements'), icon: Award },
    { to: '/leaderboard', label: t('leaderboard'), icon: Trophy },
    { to: '/subscription', label: t('subscription'), icon: CreditCard },
    { to: '/parent', label: t('parentPortal'), icon: Users },
    ...(profile && (profile.role === 'admin' || profile.role === 'super_admin')
      ? [{ to: '/admin', label: t('adminPortal'), icon: Shield }]
      : []),
    { to: '/profile', label: t('profile'), icon: User },
  ];

  const isActive = (to: string) => {
    if (to === '/dashboard') return pathname === '/dashboard';
    return pathname === to || pathname.startsWith(`${to}/`);
  };

  const handleNav = (to: string) => {
    navigate(to);
    setMobileOpen(false);
  };

  const handleLogout = async () => {
    await signOutUser();
    navigate('/');
  };

  const mobileBottomItems = [
    { to: '/dashboard', label: 'Panel', icon: LayoutDashboard },
    { to: '/tutor', label: 'Ustoz', icon: MessageSquare },
    { to: '/tests', label: 'Test', icon: ClipboardCheck },
    { to: '/knowledge-map', label: 'Xarita', icon: Network },
    { to: '/profile', label: 'Profil', icon: User },
  ];

  return (
    <div className="flex min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      {/* Desktop Sidebar */}
      {!isMiniApp && (
        <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
          <div className="flex h-16 items-center justify-between border-b border-slate-200 px-6">
            <button
              type="button"
              onClick={() => handleNav('/dashboard')}
              className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
            >
              BILIM AI
            </button>
          </div>

          <nav className="flex-1 overflow-y-auto px-3 py-4">
            <ul className="space-y-0.5">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.to);
                return (
                  <li key={item.to}>
                    <button
                      type="button"
                      onClick={() => handleNav(item.to)}
                      className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? 'bg-blue-50 text-[#2563EB]'
                          : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>

          <div className="border-t border-slate-200 p-4">
            <div className="mb-3 flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              {(['uz', 'ru', 'en'] as Lang[]).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLang(code)}
                  className={`flex-1 rounded-md py-1 text-xs font-medium uppercase transition-colors cursor-pointer ${
                    lang === code ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {code}
                </button>
              ))}
            </div>
            {profile && (
              <div className="mb-3 text-xs text-slate-600">
                <div className="truncate font-semibold text-slate-900">{profile.fullName || profile.email}</div>
                <div className="mt-0.5 text-slate-500">
                  {profile.grade ? profile.grade.labelUz : '—'}
                  {' · '}
                  {plan ? plan.nameUz : 'Bepul'}
                </div>
              </div>
            )}
            <button
              type="button"
              onClick={handleLogout}
              className="flex w-full items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              {t('signOut')}
            </button>
          </div>
        </aside>
      )}

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-900/40" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 flex h-full w-72 max-w-[82vw] flex-col bg-white border-r border-slate-200">
            <div className="flex h-14 items-center justify-between border-b border-slate-200 px-5">
              <span className="font-display text-lg font-bold tracking-tight text-slate-900">BILIM AI</span>
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setMobileOpen(false)}
                className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-3">
              <ul className="space-y-0.5">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active = isActive(item.to);
                  return (
                    <li key={item.to}>
                      <button
                        type="button"
                        onClick={() => handleNav(item.to)}
                        className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${
                          active ? 'bg-blue-50 text-[#2563EB]' : 'text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span>{item.label}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </nav>
            <div className="border-t border-slate-200 p-4">
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700"
              >
                <LogOut className="h-4 w-4" />
                {t('signOut')}
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-sm md:px-8">
          <div className="flex min-w-0 items-center gap-3">
            {!isMiniApp && (
              <button
                type="button"
                aria-label="Open menu"
                onClick={() => setMobileOpen(true)}
                className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              >
                <Menu className="h-5 w-5" />
              </button>
            )}
            <div className="min-w-0">
              {breadcrumb && <div className="truncate text-xs text-slate-500">{breadcrumb}</div>}
              <h1 className="truncate font-display text-lg font-semibold text-slate-900">{title}</h1>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-3">{headerAction}</div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 pb-24 md:px-8 md:py-8 lg:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile / Telegram Mini App Bottom Nav (compact, well under 15% viewport height) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-30 flex h-14 items-center justify-around border-t border-slate-200 bg-white px-2 lg:hidden"
      >
        {mobileBottomItems.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.to);
          return (
            <button
              key={item.to}
              type="button"
              onClick={() => handleNav(item.to)}
              className={`flex flex-1 flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-medium whitespace-nowrap ${
                active ? 'text-[#2563EB]' : 'text-slate-500'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}

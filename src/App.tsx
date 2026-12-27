import { Component, type ReactNode } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { RouterProvider, useRouter } from './context/RouterContext.tsx';
import { LandingPage } from './pages/LandingPage.tsx';
import { LoginPage } from './pages/LoginPage.tsx';
import { OnboardingPage } from './pages/OnboardingPage.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { TutorPage } from './pages/TutorPage.tsx';
import { SubjectsListPage, SubjectDetailPage, LessonDetailPage } from './pages/SubjectsPage.tsx';
import { TestsOverviewPage, TakeTestPage, TestResultPage } from './pages/TestsPage.tsx';
import {
  KnowledgeMapPage,
  LearningPlanPage,
  AchievementsPage,
  LeaderboardPage,
} from './pages/AnalyticsPages.tsx';
import { SubscriptionPage, ParentPage, ProfilePage } from './pages/AccountPages.tsx';
import { AdminPage } from './pages/AdminPage.tsx';

class ErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch(error: Error) {
    console.error('UI ErrorBoundary caught:', error);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-6">
          <div className="max-w-md rounded-xl border border-slate-200 bg-white p-8 text-center">
            <h1 className="font-display text-lg font-semibold text-slate-900">Xatolik yuz berdi</h1>
            <p className="mt-2 text-sm text-slate-600">Sahifani qayta yuklab ko‘ring.</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-medium text-white cursor-pointer"
            >
              Yangilash
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC]">
        <div className="text-sm text-slate-500">Yuklanmoqda...</div>
      </div>
    );
  }
  if (!user) {
    return <LoginPage />;
  }
  return <>{children}</>;
}

function AppRoutes() {
  const { pathname, navigate } = useRouter();

  if (pathname === '/') return <LandingPage />;
  if (pathname === '/login' || pathname === '/register') return <LoginPage />;
  if (pathname === '/onboarding') return <RequireAuth><OnboardingPage /></RequireAuth>;
  if (pathname === '/dashboard' || pathname === '/mini-app') return <RequireAuth><DashboardPage /></RequireAuth>;
  if (pathname === '/tutor') return <RequireAuth><TutorPage /></RequireAuth>;
  if (pathname.startsWith('/tutor/')) {
    return <RequireAuth><TutorPage initialConversationId={pathname.split('/')[2]} /></RequireAuth>;
  }
  if (pathname === '/subjects') return <SubjectsListPage />;
  if (pathname.startsWith('/subjects/')) {
    return <RequireAuth><SubjectDetailPage subjectId={pathname.split('/')[2]} /></RequireAuth>;
  }
  if (pathname.startsWith('/lessons/')) {
    return <RequireAuth><LessonDetailPage lessonId={pathname.split('/')[2]} /></RequireAuth>;
  }
  if (pathname === '/tests') return <RequireAuth><TestsOverviewPage /></RequireAuth>;
  if (pathname.startsWith('/tests/')) {
    return <RequireAuth><TakeTestPage quizId={pathname.split('/')[2]} /></RequireAuth>;
  }
  if (pathname.startsWith('/results/')) {
    return <RequireAuth><TestResultPage attemptId={pathname.split('/')[2]} /></RequireAuth>;
  }
  if (pathname === '/knowledge-map') return <RequireAuth><KnowledgeMapPage /></RequireAuth>;
  if (pathname === '/learning-plan') return <RequireAuth><LearningPlanPage /></RequireAuth>;
  if (pathname === '/achievements') return <RequireAuth><AchievementsPage /></RequireAuth>;
  if (pathname === '/leaderboard') return <RequireAuth><LeaderboardPage /></RequireAuth>;
  if (pathname === '/subscription') return <RequireAuth><SubscriptionPage /></RequireAuth>;
  if (pathname === '/profile') return <RequireAuth><ProfilePage /></RequireAuth>;
  if (pathname === '/parent') return <RequireAuth><ParentPage /></RequireAuth>;
  if (pathname === '/admin') return <RequireAuth><AdminPage /></RequireAuth>;

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F8FAFC] p-6 text-center">
      <div className="font-mono text-4xl font-semibold text-slate-300">404</div>
      <h1 className="mt-2 font-display text-xl font-semibold text-slate-900">Sahifa topilmadi</h1>
      <button
        type="button"
        onClick={() => navigate('/')}
        className="mt-5 rounded-lg bg-[#2563EB] px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 cursor-pointer"
      >
        Bosh sahifaga qaytish
      </button>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <RouterProvider>
          <AppRoutes />
        </RouterProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}

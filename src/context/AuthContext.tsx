import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, authFetch, signInWithGoogle, logOut } from '../lib/firebase.ts';
import { TRANSLATIONS, type Lang } from '../lib/i18n.ts';

export interface UserProfile {
  id: string;
  uid: string;
  email: string;
  role: 'student' | 'parent' | 'admin' | 'super_admin';
  fullName: string;
  phone: string | null;
  gradeId: string | null;
  grade?: { id: string; number: number; labelUz: string; labelRu: string; labelEn: string } | null;
  preferredLang: Lang;
  region: string | null;
  school: string | null;
  selectedSubjectIds: string[] | null;
  dailyGoalMinutes: number;
  xp: number;
  level: number;
  streakDays: number;
  onboardingCompleted: boolean;
  avatarUrl: string | null;
}

export interface PlanInfo {
  planId: string;
  slug: string;
  nameUz: string;
  nameRu: string;
  priceUzsMonthly: number;
  aiQuotaPerDay: number;
  testQuotaPerDay: number;
  featuresJson: string[];
}

export interface QuotaUsage {
  aiUsedToday: number;
  testsUsedToday: number;
}

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  plan: PlanInfo | null;
  usage: QuotaUsage | null;
  loading: boolean;
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: (key: string) => string;
  signIn: () => Promise<void>;
  signOutUser: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  toast: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [plan, setPlan] = useState<PlanInfo | null>(null);
  const [usage, setUsage] = useState<QuotaUsage | null>(null);
  const [loading, setLoading] = useState(true);
  const [lang, setLangState] = useState<Lang>('uz');
  const [toastState, setToastState] = useState<{ msg: string; tone: 'info' | 'success' | 'error' } | null>(null);

  const toast = useCallback((msg: string, tone: 'info' | 'success' | 'error' = 'info') => {
    setToastState({ msg, tone });
    setTimeout(() => {
      setToastState((cur) => (cur?.msg === msg ? null : cur));
    }, 3600);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!auth.currentUser) {
      setProfile(null);
      setPlan(null);
      setUsage(null);
      return;
    }
    try {
      const res = await authFetch('/api/me');
      if (!res.ok) {
        throw new Error('Profile fetch failed');
      }
      const data = await res.json();
      setProfile(data.profile);
      setPlan(data.plan);
      setUsage(data.usage);
      if (data.profile?.preferredLang && ['uz', 'ru', 'en'].includes(data.profile.preferredLang)) {
        setLangState(data.profile.preferredLang as Lang);
      }
    } catch (err) {
      console.error('Failed to sync profile:', err);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setUser(fbUser);
      if (fbUser) {
        await refreshProfile();
      } else {
        setProfile(null);
        setPlan(null);
        setUsage(null);
      }
      setLoading(false);
    });
    return () => unsub();
  }, [refreshProfile]);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
  }, []);

  const t = useCallback(
    (key: string) => TRANSLATIONS[lang]?.[key] || TRANSLATIONS.uz[key] || key,
    [lang],
  );

  const signIn = useCallback(async () => {
    try {
      await signInWithGoogle();
      await refreshProfile();
    } catch (err) {
      console.error('Sign in failed:', err);
      toast(t('errorGeneric'), 'error');
      throw err;
    }
  }, [refreshProfile, toast, t]);

  const signOutUser = useCallback(async () => {
    await logOut();
    setProfile(null);
    setPlan(null);
    setUsage(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        plan,
        usage,
        loading,
        lang,
        setLang,
        t,
        signIn,
        signOutUser,
        refreshProfile,
        toast,
      }}
    >
      {children}
      {toastState && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-20 right-4 z-50 max-w-sm rounded-lg border px-4 py-3 text-sm font-medium shadow-sm md:bottom-6 ${
            toastState.tone === 'error'
              ? 'border-red-200 bg-white text-red-700'
              : toastState.tone === 'success'
                ? 'border-emerald-200 bg-white text-emerald-700'
                : 'border-slate-200 bg-white text-slate-900'
          }`}
        >
          {toastState.msg}
        </div>
      )}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

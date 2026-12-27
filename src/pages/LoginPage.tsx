import { useState, useEffect } from 'react';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useRouter } from '../context/RouterContext.tsx';

export function LoginPage() {
  const { user, profile, loading, signIn, t, lang, setLang } = useAuth();
  const { navigate } = useRouter();
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!loading && user && profile) {
      navigate(profile.onboardingCompleted ? '/dashboard' : '/onboarding', true);
    }
  }, [user, profile, loading, navigate]);

  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    setSubmitting(true);
    try {
      await signIn();
    } catch {
      setErrorMsg(t('errorGeneric'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAFC] px-6 py-8">
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          BILIM AI
        </button>
        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
          {(['uz', 'ru', 'en'] as const).map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => setLang(code)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium uppercase cursor-pointer ${
                lang === code ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
              }`}
            >
              {code}
            </button>
          ))}
        </div>
      </div>

      <div className="mx-auto my-auto w-full max-w-md rounded-xl border border-slate-200 bg-white p-8">
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
          {t('loginTitle')}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          {t('loginSubtitle')}
        </p>

        {errorMsg && (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {errorMsg}
          </div>
        )}

        <button
          type="button"
          disabled={submitting || loading}
          onClick={handleGoogleSignIn}
          className="mt-6 flex w-full items-center justify-center gap-3 rounded-lg bg-[#2563EB] px-4 py-3 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
        >
          <ShieldCheck className="h-4 w-4" />
          {submitting ? t('loading') : t('continueWithGoogle')}
        </button>

        <div className="mt-6 border-t border-slate-200 pt-5 text-xs leading-relaxed text-slate-500">
          {t('phoneOtpNote')}
        </div>
      </div>
    </div>
  );
}

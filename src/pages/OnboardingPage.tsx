import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useRouter } from '../context/RouterContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import type { Lang } from '../lib/i18n.ts';

interface CatalogItem {
  id: string;
  number?: number;
  labelUz?: string;
  labelRu?: string;
  nameUz?: string;
  nameRu?: string;
}

export function OnboardingPage() {
  const { profile, t, lang, setLang, refreshProfile, toast } = useAuth();
  const { navigate } = useRouter();
  const [grades, setGrades] = useState<CatalogItem[]>([]);
  const [subjects, setSubjects] = useState<CatalogItem[]>([]);
  const [step, setStep] = useState(1);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<'student' | 'parent'>('student');
  const [gradeId, setGradeId] = useState('');
  const [region, setRegion] = useState('');
  const [school, setSchool] = useState('');
  const [selectedSubjectIds, setSelectedSubjectIds] = useState<string[]>([]);
  const [dailyGoalMinutes, setDailyGoalMinutes] = useState(30);
  const [parentalConsent, setParentalConsent] = useState(false);
  const [privacyConsent, setPrivacyConsent] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    fetch('/api/public/catalog')
      .then((r) => r.json())
      .then((d) => {
        setGrades(d.grades || []);
        setSubjects(d.subjects || []);
        if (!gradeId && d.grades?.length) {
          const g8 = d.grades.find((g: CatalogItem) => g.number === 8) || d.grades[0];
          setGradeId(g8.id);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (profile) {
      if (profile.fullName) setFullName(profile.fullName);
      if (profile.phone) setPhone(profile.phone);
      if (profile.gradeId) setGradeId(profile.gradeId);
      if (profile.region) setRegion(profile.region);
      if (profile.school) setSchool(profile.school);
      if (profile.selectedSubjectIds?.length) setSelectedSubjectIds(profile.selectedSubjectIds);
      if (profile.role === 'parent') setRole('parent');
    }
  }, [profile]);

  const toggleSubject = (id: string) => {
    setSelectedSubjectIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleSubmit = async () => {
    setErrorMsg('');
    if (!fullName.trim()) {
      setErrorMsg('Iltimos, to‘liq ismingizni kiriting.');
      return;
    }
    if (!privacyConsent) {
      setErrorMsg('Maxfiylik siyosatini qabul qilishingiz kerak.');
      return;
    }
    if (role === 'student' && !parentalConsent) {
      setErrorMsg('Voyaga yetmagan o‘quvchilar uchun ota-ona roziligi shartini belgilang.');
      return;
    }

    setSaving(true);
    try {
      const res = await authFetch('/api/onboarding', {
        method: 'POST',
        body: JSON.stringify({
          fullName: fullName.trim(),
          phone: phone.trim() || null,
          role,
          gradeId: gradeId || null,
          preferredLang: lang,
          region: region.trim() || null,
          school: school.trim() || null,
          selectedSubjectIds,
          dailyGoalMinutes,
          parentalConsentAccepted: parentalConsent,
          privacyAccepted: privacyConsent,
        }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || t('errorGeneric'));
      }
      await refreshProfile();
      toast('Profil muvaffaqiyatli saqlandi!', 'success');
      navigate(role === 'parent' ? '/parent' : '/dashboard');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('errorGeneric'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] px-6 py-10">
      <div className="mx-auto max-w-2xl">
        <div className="mb-8 flex items-center justify-between">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900">BILIM AI</span>
          <span className="font-mono text-xs text-slate-500 tabular-nums">{step} / 3</span>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 md:p-8">
          <h1 className="font-display text-2xl font-bold text-slate-900">{t('onboardingTitle')}</h1>
          <p className="mt-1.5 text-sm text-slate-600">{t('onboardingSubtitle')}</p>

          {errorMsg && (
            <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {errorMsg}
            </div>
          )}

          {step === 1 && (
            <div className="mt-6 space-y-5">
              <div>
                <label className="mb-2 block text-xs font-medium text-slate-700">{t('language')}</label>
                <div className="grid grid-cols-3 gap-2">
                  {([
                    { code: 'uz', label: 'O‘zbekcha' },
                    { code: 'ru', label: 'Русский' },
                    { code: 'en', label: 'English' },
                  ] as Array<{ code: Lang; label: string }>).map((l) => (
                    <button
                      key={l.code}
                      type="button"
                      onClick={() => setLang(l.code)}
                      className={`rounded-lg border py-2.5 text-sm font-medium cursor-pointer ${
                        lang === l.code
                          ? 'border-[#2563EB] bg-blue-50 text-[#2563EB]'
                          : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {l.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-2 block text-xs font-medium text-slate-700">{t('role')}</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setRole('student')}
                    className={`rounded-lg border py-2.5 text-sm font-medium cursor-pointer ${
                      role === 'student'
                        ? 'border-[#2563EB] bg-blue-50 text-[#2563EB]'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {t('studentRole')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setRole('parent')}
                    className={`rounded-lg border py-2.5 text-sm font-medium cursor-pointer ${
                      role === 'parent'
                        ? 'border-[#2563EB] bg-blue-50 text-[#2563EB]'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {t('parentRole')}
                  </button>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">{t('fullName')}</label>
                  <input
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Masalan: Sardor Karimov"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">{t('phone')}</label>
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+998 90 123 45 67"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">{t('region')}</label>
                  <input
                    value={region}
                    onChange={(e) => setRegion(e.target.value)}
                    placeholder="Toshkent shahri"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">{t('school')}</label>
                  <input
                    value={school}
                    onChange={(e) => setSchool(e.target.value)}
                    placeholder="110-maktab"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="rounded-lg bg-[#2563EB] px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 cursor-pointer"
                >
                  Davom etish
                </button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="mt-6 space-y-5">
              {role === 'student' && (
                <>
                  <div>
                    <label className="mb-2 block text-xs font-medium text-slate-700">{t('grade')}</label>
                    <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
                      {grades.map((g) => (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => setGradeId(g.id)}
                          className={`rounded-lg border py-2 font-mono text-sm font-medium cursor-pointer ${
                            gradeId === g.id
                              ? 'border-[#2563EB] bg-blue-50 text-[#2563EB]'
                              : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {g.number}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="mb-2 block text-xs font-medium text-slate-700">{t('selectSubjects')}</label>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {subjects.map((s) => {
                        const selected = selectedSubjectIds.includes(s.id);
                        return (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => toggleSubject(s.id)}
                            className={`flex items-center justify-between rounded-lg border px-3 py-2 text-left text-sm cursor-pointer ${
                              selected
                                ? 'border-[#2563EB] bg-blue-50 text-[#2563EB]'
                                : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <span className="truncate">{lang === 'ru' ? s.nameRu : s.nameUz}</span>
                            {selected && <Check className="h-3.5 w-3.5 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="mb-2 block text-xs font-medium text-slate-700">
                      {t('dailyGoal')}: <span className="font-mono tabular-nums">{dailyGoalMinutes}</span>
                    </label>
                    <input
                      type="range"
                      min={10}
                      max={120}
                      step={5}
                      value={dailyGoalMinutes}
                      onChange={(e) => setDailyGoalMinutes(Number(e.target.value))}
                      className="w-full accent-[#2563EB]"
                    />
                  </div>
                </>
              )}

              {role === 'parent' && (
                <p className="text-sm text-slate-600">
                  Ota-ona sifatida kirganingizdan so‘ng farzandingiz bergan taklif kodi orqali uning o‘quv natijalari va haftalik hisobotlarini kuzatishingiz mumkin.
                </p>
              )}

              <div className="flex justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Orqaga
                </button>
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="rounded-lg bg-[#2563EB] px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 cursor-pointer"
                >
                  Davom etish
                </button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="mt-6 space-y-5">
              <label className="flex items-start gap-3 rounded-lg border border-slate-200 p-4 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={privacyConsent}
                  onChange={(e) => setPrivacyConsent(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-[#2563EB]"
                />
                <span>{t('privacyConsent')}</span>
              </label>

              {role === 'student' && (
                <label className="flex items-start gap-3 rounded-lg border border-slate-200 p-4 text-sm text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={parentalConsent}
                    onChange={(e) => setParentalConsent(e.target.checked)}
                    className="mt-1 h-4 w-4 accent-[#2563EB]"
                  />
                  <span>{t('parentConsent')}</span>
                </label>
              )}

              <div className="flex justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Orqaga
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSubmit}
                  className="rounded-lg bg-[#2563EB] px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
                >
                  {saving ? t('loading') : t('saveAndContinue')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

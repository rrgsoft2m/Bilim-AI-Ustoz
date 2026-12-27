import { useEffect, useState } from 'react';
import { ArrowRight, BookOpen, MessageSquare, ClipboardCheck, LineChart, Check } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useRouter } from '../context/RouterContext.tsx';
import { formatUzs } from '../lib/i18n.ts';

interface CatalogSubject {
  id: string;
  slug: string;
  nameUz: string;
  nameRu: string;
  descriptionUz: string;
  descriptionRu: string;
  category: string;
}

interface CatalogPlan {
  id: string;
  slug: string;
  nameUz: string;
  nameRu: string;
  priceUzsMonthly: number;
  aiQuotaPerDay: number;
  testQuotaPerDay: number;
  featuresJson: string[];
}

export function LandingPage() {
  const { user, t, lang } = useAuth();
  const { navigate } = useRouter();
  const [subjects, setSubjects] = useState<CatalogSubject[]>([]);
  const [plans, setPlans] = useState<CatalogPlan[]>([]);

  useEffect(() => {
    fetch('/api/public/catalog')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.subjects)) setSubjects(d.subjects);
        if (Array.isArray(d.plans)) setPlans(d.plans);
      })
      .catch(() => {});
  }, []);

  const primaryCta = () => navigate(user ? '/dashboard' : '/login');

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-6">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              navigate('/');
            }}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            BILIM AI
          </a>

          <nav className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex">
            <a href="#fanlar" className="transition-colors hover:text-slate-900 whitespace-nowrap shrink-0">
              {t('navSubjects')}
            </a>
            <a href="#ai-ustoz" className="transition-colors hover:text-slate-900 whitespace-nowrap shrink-0">
              {t('navTutor')}
            </a>
            <a href="#testlar" className="transition-colors hover:text-slate-900 whitespace-nowrap shrink-0">
              {t('navTests')}
            </a>
            <a href="#tariflar" className="transition-colors hover:text-slate-900 whitespace-nowrap shrink-0">
              {t('navPlans')}
            </a>
          </nav>

          <div className="flex shrink-0 items-center">
            <button
              type="button"
              onClick={primaryCta}
              className="rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {user ? t('openDashboard') : t('signIn')}
            </button>
          </div>
        </div>
      </header>

      {/* Hero Split */}
      <section className="mx-auto max-w-6xl px-6 pt-12 pb-16 md:pt-16">
        <div className="grid items-stretch gap-10 lg:grid-cols-12">
          <div className="flex flex-col justify-center lg:col-span-6">
            <p className="mb-4 text-sm font-medium text-[#2563EB]">{t('tagline')}</p>
            <h1 className="font-display text-[clamp(2.25rem,4vw,3.5rem)] font-bold leading-[1.12] tracking-tight text-slate-900">
              {t('heroTitle')}
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600">
              {t('heroSubtitle')}
            </p>
            <p className="mt-4 text-xs text-slate-500">{t('heroNote')}</p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={primaryCta}
                className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-blue-700 whitespace-nowrap cursor-pointer"
              >
                {t('getStarted')}
                <ArrowRight className="h-4 w-4" />
              </button>
              <a
                href="#ai-ustoz"
                className="text-sm font-medium text-slate-700 underline decoration-slate-300 underline-offset-4 transition-colors hover:text-slate-900 whitespace-nowrap"
              >
                {t('tryTutor')}
              </a>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative h-full min-h-[300px] overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
              <img
                src="/src/assets/images/hero_student_study_1798384468908.jpg"
                alt="O‘zbekistonlik o‘quvchilar matematika va fizika darsini o‘rganmoqda"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </div>
          </div>
        </div>

        {/* Clean 4-column summary strip directly below hero */}
        <div className="mt-12 grid grid-cols-2 gap-6 border-y border-slate-200 py-6 md:grid-cols-4">
          <div>
            <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">5–11</div>
            <div className="mt-1 text-xs text-slate-500">{t('statsGradesLabel')}</div>
          </div>
          <div>
            <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">9</div>
            <div className="mt-1 text-xs text-slate-500">{t('statsStudentsLabel')}</div>
          </div>
          <div>
            <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">7</div>
            <div className="mt-1 text-xs text-slate-500">{t('statsModesLabel')}</div>
          </div>
          <div>
            <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">3</div>
            <div className="mt-1 text-xs text-slate-500">{t('statsTiersLabel')}</div>
          </div>
        </div>
      </section>

      {/* AI Tutor Method Section */}
      <section id="ai-ustoz" className="border-t border-slate-200 bg-white py-16">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-6 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
              <img
                src="/src/assets/images/tutor_editorial_scene_1798384469415.jpg"
                alt="Matematika konspekti va o‘quv plansheti"
                referrerPolicy="no-referrer"
                className="aspect-[4/3] w-full object-cover"
              />
            </div>
          </div>
          <div className="lg:col-span-7">
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 md:text-3xl">
              01. BILIM AI Ustoz — tayyor javob emas, chuqur tushunish
            </h2>
            <p className="mt-4 text-base leading-relaxed text-slate-600">
              AI ustoz professional o‘qituvchi metodikasiga amal qiladi: avval sinfingiz va darajangizni hisobga oladi, mavzuni sodda misollar bilan tushuntiradi va oxirida tekshiruvchi savol beradi.
            </p>
            <div className="mt-8 grid gap-6 sm:grid-cols-2">
              <div>
                <MessageSquare className="h-5 w-5 text-[#2563EB]" />
                <h3 className="mt-2 font-display text-sm font-semibold text-slate-900">Bosqichma-bosqich yechim</h3>
                <p className="mt-1 text-sm text-slate-600">Formulalar aniq LaTeX ko‘rinishida chiqariladi va har bir qadam asoslanadi.</p>
              </div>
              <div>
                <LineChart className="h-5 w-5 text-[#14B8A6]" />
                <h3 className="mt-2 font-display text-sm font-semibold text-slate-900">Xatolar tahlili</h3>
                <p className="mt-1 text-sm text-slate-600">Noto‘g‘ri javob sababini aniqlaydi va zaif mavzular bo‘yicha mashq tavsiya qiladi.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Subjects & Visual Showcase */}
      <section id="fanlar" className="mx-auto max-w-6xl px-6 py-16">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 md:text-3xl">
              02. 9 ta asosiy maktab fani
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Har bir fan darslar, o‘quv maqsadlari, misollar va tekshirilgan test savollari bilan bog‘langan.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/subjects')}
            className="text-sm font-medium text-[#2563EB] hover:underline whitespace-nowrap self-start md:self-auto cursor-pointer"
          >
            Barcha fanlarni ko‘rish
          </button>
        </div>

        <div className="mt-8 grid gap-6 md:grid-cols-2">
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <img
              src="/src/assets/images/subject_stem_visual_1798384470261.jpg"
              alt="Matematika, fizika, kimyo va informatika"
              referrerPolicy="no-referrer"
              className="aspect-[16/9] w-full object-cover"
            />
            <div className="p-6">
              <div className="text-xs text-slate-500">Aniq va tabiiy fanlar</div>
              <h3 className="mt-1 font-display text-lg font-semibold text-slate-900">Matematika, Fizika, Kimyo, Biologiya, Informatika</h3>
            </div>
          </div>
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <img
              src="/src/assets/images/subject_humanities_visual_1798384470462.jpg"
              alt="Tarix, geografiya va tillar"
              referrerPolicy="no-referrer"
              className="aspect-[16/9] w-full object-cover"
            />
            <div className="p-6">
              <div className="text-xs text-slate-500">Gumanitar fanlar va tillar</div>
              <h3 className="mt-1 font-display text-lg font-semibold text-slate-900">Ona tili, Ingliz tili, Tarix, Geografiya</h3>
            </div>
          </div>
        </div>

        {subjects.length > 0 && (
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {subjects.map((sub) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => navigate(`/subjects/${sub.id}`)}
                className="flex flex-col items-start rounded-xl border border-slate-200 bg-white p-5 text-left transition-colors hover:border-slate-300 cursor-pointer"
              >
                <div className="flex w-full items-center justify-between">
                  <span className="font-display text-base font-semibold text-slate-900">
                    {lang === 'ru' ? sub.nameRu : sub.nameUz}
                  </span>
                  <BookOpen className="h-4 w-4 text-slate-400" />
                </div>
                <p className="mt-2 line-clamp-2 text-sm text-slate-600">
                  {lang === 'ru' ? sub.descriptionRu : sub.descriptionUz}
                </p>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Test Center & Knowledge Map */}
      <section id="testlar" className="border-t border-slate-200 bg-white py-16">
        <div className="mx-auto max-w-6xl px-6">
          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 md:text-3xl">
            03. Adaptiv test markazi va bilim xaritasi
          </h2>
          <div className="mt-8 grid gap-8 md:grid-cols-3">
            <div className="border-t border-slate-200 pt-5">
              <ClipboardCheck className="h-5 w-5 text-[#2563EB]" />
              <h3 className="mt-3 font-display text-base font-semibold text-slate-900">Xolis avtomatik baholash</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Testlar tasdiqlangan savol banki va o‘zgarmas javob kalitlari asosida serverda tekshiriladi.
              </p>
            </div>
            <div className="border-t border-slate-200 pt-5">
              <LineChart className="h-5 w-5 text-[#6366F1]" />
              <h3 className="mt-3 font-display text-base font-semibold text-slate-900">Shaffof o‘zlashtirish formulasi</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Bir martalik tasodifiy natija bilan barqaror bilim farqlanadi — urinishlar soni va takroriy xatolar hisobga olinadi.
              </p>
            </div>
            <div className="border-t border-slate-200 pt-5">
              <BookOpen className="h-5 w-5 text-[#14B8A6]" />
              <h3 className="mt-3 font-display text-base font-semibold text-slate-900">Ota-ona va Telegram sinxronizatsiyasi</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Ota-onalar taklif kodi orqali faqat o‘z farzandining natijalarini ko‘radi; Telegram Mini App bitta bazada ishlaydi.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Subscription Pricing */}
      <section id="tariflar" className="mx-auto max-w-6xl px-6 py-16">
        <div className="max-w-2xl">
          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 md:text-3xl">
            04. Tarif rejalari
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            Barcha limitlar serverda nazorat qilinadi. Payme va Click to‘lovlari faqat webhook tasdig‘idan so‘ng faollashadi.
          </p>
        </div>

        <div className="mt-8 grid gap-6 md:grid-cols-3">
          {(plans.length > 0
            ? plans
            : [
                {
                  id: 'free',
                  slug: 'free',
                  nameUz: 'Bepul',
                  nameRu: 'Бесплатный',
                  priceUzsMonthly: 0,
                  aiQuotaPerDay: 5,
                  testQuotaPerDay: 2,
                  featuresJson: ['Kuniga 5 ta AI ustoz savoli', 'Kuniga 2 ta test urinishi', 'Asosiy bilim xaritasi'],
                },
                {
                  id: 'pro',
                  slug: 'pro',
                  nameUz: 'Pro',
                  nameRu: 'Pro',
                  priceUzsMonthly: 29000,
                  aiQuotaPerDay: 40,
                  testQuotaPerDay: 20,
                  featuresJson: ['Kuniga 40 ta AI ustoz savoli', 'Kengaytirilgan test tahlili', 'Shaxsiy o‘quv reja'],
                },
                {
                  id: 'premium',
                  slug: 'premium',
                  nameUz: 'Premium',
                  nameRu: 'Premium',
                  priceUzsMonthly: 59000,
                  aiQuotaPerDay: 100,
                  testQuotaPerDay: 100,
                  featuresJson: ['Kuniga 100 ta AI ustoz savoli', 'Imtihonga tayyorgarlik rejimi', 'Ustuvor AI tezligi'],
                },
              ]
          ).map((plan) => (
            <div
              key={plan.id}
              className={`flex flex-col rounded-xl border bg-white p-6 ${
                plan.slug === 'pro' ? 'border-[#2563EB]' : 'border-slate-200'
              }`}
            >
              <div className="flex items-baseline justify-between">
                <h3 className="font-display text-lg font-semibold text-slate-900">
                  {lang === 'ru' ? plan.nameRu : plan.nameUz}
                </h3>
                {plan.slug === 'pro' && <span className="text-xs font-medium text-[#2563EB]">Tavsiya etiladi</span>}
              </div>
              <div className="mt-4 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {plan.priceUzsMonthly === 0 ? '0 so‘m' : `${formatUzs(plan.priceUzsMonthly)} / oy`}
              </div>
              <div className="mt-2 text-xs text-slate-500 tabular-nums">
                {plan.aiQuotaPerDay} AI / kun · {plan.testQuotaPerDay} test / kun
              </div>
              <ul className="mt-6 flex-1 space-y-2.5 text-sm text-slate-600">
                {(plan.featuresJson || []).map((f) => (
                  <li key={f} className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#14B8A6]" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={() => navigate(user ? '/subscription' : '/login')}
                className={`mt-6 w-full rounded-lg py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                  plan.slug === 'pro'
                    ? 'bg-[#2563EB] text-white hover:bg-blue-700'
                    : 'border border-slate-200 text-slate-900 hover:bg-slate-50'
                }`}
              >
                {plan.priceUzsMonthly === 0 ? t('getStarted') : 'Tanlash'}
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 bg-white py-10">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-6 text-sm text-slate-500 md:flex-row md:items-center">
          <div>
            <span className="font-display font-semibold text-slate-900">BILIM AI</span>
            {' · '}
            <span>{t('tagline')}</span>
          </div>
          <div className="flex flex-wrap gap-6">
            <a href="#fanlar" className="hover:text-slate-900">{t('navSubjects')}</a>
            <a href="#ai-ustoz" className="hover:text-slate-900">{t('navTutor')}</a>
            <a href="#tariflar" className="hover:text-slate-900">{t('navPlans')}</a>
            <button type="button" onClick={() => navigate('/login')} className="hover:text-slate-900 cursor-pointer">
              {t('signIn')}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}

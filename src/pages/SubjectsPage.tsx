import { useEffect, useState } from 'react';
import { BookOpen, ArrowRight, MessageSquare, ClipboardCheck } from 'lucide-react';
import { AppShell } from '../components/AppShell.tsx';
import { MathMarkdown } from '../components/MathMarkdown.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useRouter } from '../context/RouterContext.tsx';
import { authFetch } from '../lib/firebase.ts';

interface SubjectRow {
  id: string;
  nameUz: string;
  nameRu: string;
  descriptionUz: string;
  descriptionRu: string;
  category: string;
  topicCount: number;
}

export function SubjectsListPage() {
  const { lang, t } = useAuth();
  const { navigate } = useRouter();
  const [subjects, setSubjects] = useState<SubjectRow[]>([]);
  const [filter, setFilter] = useState<'all' | 'stem' | 'language' | 'humanities'>('all');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/subjects')
      .then((r) => r.json())
      .then((d) => setSubjects(d.subjects || []))
      .finally(() => setLoading(false));
  }, []);

  const filtered = filter === 'all' ? subjects : subjects.filter((s) => s.category === filter);

  return (
    <AppShell title={t('navSubjects')}>
      <div className="mb-6 flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1 w-fit">
        {[
          { id: 'all', label: 'Barchasi' },
          { id: 'stem', label: 'Aniq va tabiiy' },
          { id: 'language', label: 'Tillar' },
          { id: 'humanities', label: 'Gumanitar' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id as typeof filter)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
              filter === tab.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-32 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((sub) => (
            <button
              key={sub.id}
              type="button"
              onClick={() => navigate(`/subjects/${sub.id}`)}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 text-left transition-colors hover:border-slate-300 cursor-pointer"
            >
              <div>
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-base font-semibold text-slate-900">
                    {lang === 'ru' ? sub.nameRu : sub.nameUz}
                  </h2>
                  <BookOpen className="h-4 w-4 text-slate-400" />
                </div>
                <p className="mt-2 text-sm text-slate-600">
                  {lang === 'ru' ? sub.descriptionRu : sub.descriptionUz}
                </p>
              </div>
              <div className="mt-4 flex items-center justify-between text-xs text-slate-500">
                <span className="tabular-nums">{sub.topicCount} mavzu</span>
                <ArrowRight className="h-4 w-4 text-[#2563EB]" />
              </div>
            </button>
          ))}
        </div>
      )}
    </AppShell>
  );
}

export function SubjectDetailPage({ subjectId }: { subjectId: string }) {
  const { lang, t } = useAuth();
  const { navigate } = useRouter();
  const [data, setData] = useState<any>(null);
  const [gradeFilter, setGradeFilter] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const qs = gradeFilter ? `?gradeId=${gradeFilter}` : '';
    authFetch(`/api/subjects/${subjectId}${qs}`)
      .then((r) => r.json())
      .then(setData)
      .finally(() => setLoading(false));
  }, [subjectId, gradeFilter]);

  return (
    <AppShell
      title={data?.subject ? (lang === 'ru' ? data.subject.nameRu : data.subject.nameUz) : t('navSubjects')}
      breadcrumb="Fanlar"
    >
      {data?.grades && (
        <div className="mb-6 flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1 w-fit">
          <button
            type="button"
            onClick={() => setGradeFilter('')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${
              gradeFilter === '' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Barcha sinflar
          </button>
          {data.grades.map((g: any) => (
            <button
              key={g.id}
              type="button"
              onClick={() => setGradeFilter(g.id)}
              className={`rounded-md px-2.5 py-1.5 font-mono text-xs font-medium cursor-pointer ${
                gradeFilter === g.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              {g.number}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ))}
        </div>
      ) : data?.topics?.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Tanlangan sinf uchun hozircha mavzu qo‘shilmagan.
        </div>
      ) : (
        <div className="space-y-3">
          {(data?.topics || []).map((topic: any) => (
            <div
              key={topic.id}
              className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center"
            >
              <div className="min-w-0">
                <div className="text-xs text-slate-500">
                  {topic.gradeNumber}-sinf · {topic.difficulty} ·{' '}
                  <span className="font-mono tabular-nums">{topic.masteryScore}% o‘zlashtirilgan</span>
                </div>
                <h3 className="mt-1 font-display text-base font-semibold text-slate-900">
                  {lang === 'ru' ? topic.titleRu : topic.titleUz}
                </h3>
                <p className="mt-1 text-sm text-slate-600">
                  {lang === 'ru' ? topic.descriptionRu : topic.descriptionUz}
                </p>
                {!topic.isCurriculumVerified && (
                  <p className="mt-1.5 text-[11px] text-amber-700">{t('notVerifiedNote')}</p>
                )}
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                {topic.lessonId && (
                  <button
                    type="button"
                    onClick={() => navigate(`/lessons/${topic.lessonId}`)}
                    className="rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap cursor-pointer"
                  >
                    Darsni ochish
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => navigate(`/tutor?topicId=${topic.id}`)}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                >
                  AI Ustoz
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </AppShell>
  );
}

export function LessonDetailPage({ lessonId }: { lessonId: string }) {
  const { lang, t } = useAuth();
  const { navigate } = useRouter();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    authFetch(`/api/lessons/${lessonId}`)
      .then((r) => r.json())
      .then(setData)
      .finally(() => setLoading(false));
  }, [lessonId]);

  return (
    <AppShell
      title={data?.lesson ? (lang === 'ru' ? data.lesson.titleRu : data.lesson.titleUz) : 'Dars'}
      breadcrumb={data ? `${data.subject.nameUz} · ${data.grade.number}-sinf` : undefined}
    >
      {loading ? (
        <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white" />
      ) : !data?.lesson ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500">
          Dars topilmadi.
        </div>
      ) : (
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-6 md:p-8">
            <div className="mb-4 text-xs text-slate-500">
              {data.lesson.durationMinutes} daqiqa ·{' '}
              {data.topic.isCurriculumVerified ? t('verifiedNote') : t('notVerifiedNote')}
            </div>

            {data.objectives?.length > 0 && (
              <div className="mb-6 rounded-lg bg-slate-50 p-4">
                <h2 className="text-xs font-semibold text-slate-700">O‘quv maqsadlari</h2>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-600">
                  {data.objectives.map((o: any) => (
                    <li key={o.id}>{lang === 'ru' ? o.textRu : o.textUz}</li>
                  ))}
                </ul>
              </div>
            )}

            <MathMarkdown content={lang === 'ru' ? data.lesson.contentRu : data.lesson.contentUz} />

            {data.lesson.examplesJson?.length > 0 && (
              <div className="mt-8 border-t border-slate-200 pt-6">
                <h2 className="font-display text-base font-semibold text-slate-900">Misollar</h2>
                <div className="mt-3 space-y-3">
                  {data.lesson.examplesJson.map((ex: any, i: number) => (
                    <div key={i} className="rounded-lg border border-slate-200 p-4">
                      <div className="text-sm font-semibold text-slate-900">{ex.title}</div>
                      <p className="mt-1 text-sm text-slate-600">{ex.body}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {data.lesson.practiceJson?.length > 0 && (
              <div className="mt-8 border-t border-slate-200 pt-6">
                <h2 className="font-display text-base font-semibold text-slate-900">Mashq savollari</h2>
                <div className="mt-3 space-y-3">
                  {data.lesson.practiceJson.map((pr: any, i: number) => (
                    <div key={i} className="rounded-lg bg-slate-50 p-4">
                      <p className="text-sm font-medium text-slate-900">{pr.prompt}</p>
                      <p className="mt-1 text-xs text-slate-500">Yordam: {pr.hint}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-8 flex flex-wrap gap-3 border-t border-slate-200 pt-6">
              <button
                type="button"
                onClick={() => navigate(`/tutor?topicId=${data.topic.id}`)}
                className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700 cursor-pointer"
              >
                <MessageSquare className="h-4 w-4" />
                Mavzuni AI Ustozdan so‘rash
              </button>
              <button
                type="button"
                onClick={() => navigate('/tests')}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <ClipboardCheck className="h-4 w-4" />
                Test topshirish
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}

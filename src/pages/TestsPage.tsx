import { useEffect, useState } from 'react';
import { CheckCircle2, XCircle, Clock, ArrowRight } from 'lucide-react';
import { AppShell } from '../components/AppShell.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useRouter } from '../context/RouterContext.tsx';
import { authFetch } from '../lib/firebase.ts';

export function TestsOverviewPage() {
  const { lang, t, toast } = useAuth();
  const { navigate } = useRouter();
  const [overview, setOverview] = useState<any>(null);
  const [gradeId, setGradeId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [topicId, setTopicId] = useState('');
  const [questionCount, setQuestionCount] = useState(5);
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    authFetch('/api/tests/overview')
      .then((r) => r.json())
      .then((d) => {
        setOverview(d);
        if (d.grades?.length) {
          const g8 = d.grades.find((g: any) => g.number === 8) || d.grades[0];
          setGradeId(g8.id);
        }
        if (d.subjects?.length) setSubjectId(d.subjects[0].id);
      });
  }, []);

  const filteredTopics = (overview?.topics || []).filter(
    (tp: any) => tp.subjectId === subjectId && (!gradeId || tp.gradeId === gradeId),
  );

  const handleStart = async () => {
    if (!gradeId || !subjectId) return;
    setGenerating(true);
    try {
      const res = await authFetch('/api/tests/generate', {
        method: 'POST',
        body: JSON.stringify({
          gradeId,
          subjectId,
          topicId: topicId || null,
          questionCount,
          durationMinutes: Math.max(5, questionCount * 2),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t('errorGeneric'));
      navigate(`/tests/${data.quizId}`);
    } catch (e) {
      toast(e instanceof Error ? e.message : t('errorGeneric'), 'error');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <AppShell
      title={t('navTests')}
      breadcrumb={
        overview?.plan && overview?.usage
          ? `${t('testQuotaLabel')}: ${overview.usage.testsUsedToday}/${overview.plan.testQuotaPerDay}`
          : undefined
      }
    >
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
          <h2 className="font-display text-base font-semibold text-slate-900">Yangi test yaratish</h2>
          <p className="mt-1 text-xs text-slate-500">
            Savollar tasdiqlangan javob kalitlari bilan serverda aralashtiriladi va xolis baholanadi.
          </p>

          <div className="mt-5 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">{t('grade')}</label>
              <select
                value={gradeId}
                onChange={(e) => {
                  setGradeId(e.target.value);
                  setTopicId('');
                }}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                {(overview?.grades || []).map((g: any) => (
                  <option key={g.id} value={g.id}>
                    {lang === 'ru' ? g.labelRu : g.labelUz}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">Fan</label>
              <select
                value={subjectId}
                onChange={(e) => {
                  setSubjectId(e.target.value);
                  setTopicId('');
                }}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                {(overview?.subjects || []).map((s: any) => (
                  <option key={s.id} value={s.id}>
                    {lang === 'ru' ? s.nameRu : s.nameUz}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">Mavzu (ixtiyoriy)</label>
              <select
                value={topicId}
                onChange={(e) => setTopicId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="">Barcha mavzular (aralash)</option>
                {filteredTopics.map((tp: any) => (
                  <option key={tp.id} value={tp.id}>
                    {lang === 'ru' ? tp.titleRu : tp.titleUz}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                Savollar soni: <span className="font-mono tabular-nums">{questionCount}</span>
              </label>
              <div className="grid grid-cols-3 gap-2">
                {[3, 5, 10].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setQuestionCount(n)}
                    className={`rounded-lg border py-2 font-mono text-sm font-medium cursor-pointer ${
                      questionCount === n
                        ? 'border-[#2563EB] bg-blue-50 text-[#2563EB]'
                        : 'border-slate-200 text-slate-700'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              disabled={generating || !gradeId || !subjectId}
              onClick={handleStart}
              className="mt-2 w-full rounded-lg bg-[#2563EB] py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
            >
              {generating ? t('loading') : t('startTest')}
            </button>
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
          <h2 className="font-display text-base font-semibold text-slate-900">Urinishlar tarixi</h2>
          {!overview?.attempts?.length ? (
            <p className="mt-6 text-sm text-slate-500">Hali test topshirmagansiz.</p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs text-slate-500">
                  <tr>
                    <th className="py-2 pr-4 font-medium">Test</th>
                    <th className="py-2 pr-4 font-medium text-right">Natija</th>
                    <th className="py-2 pr-4 font-medium text-right">XP</th>
                    <th className="py-2 font-medium text-right">Amal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {overview.attempts.map((a: any) => (
                    <tr key={a.id} className="hover:bg-slate-50">
                      <td className="py-3 pr-4">
                        <div className="font-medium text-slate-900">{a.quizTitle}</div>
                        <div className="text-xs text-slate-500">{a.subjectNameUz}</div>
                      </td>
                      <td className="py-3 pr-4 text-right font-mono tabular-nums">
                        {a.status === 'completed' ? `${a.scorePercent}% (${a.correctCount}/${a.totalCount})` : 'Jarayonda'}
                      </td>
                      <td className="py-3 pr-4 text-right font-mono tabular-nums">+{a.xpEarned}</td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            navigate(a.status === 'completed' ? `/results/${a.id}` : `/tests/${a.quizId}`)
                          }
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
                        >
                          {a.status === 'completed' ? 'Ko‘rish' : 'Davom'}
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}

export function TakeTestPage({ quizId }: { quizId: string }) {
  const { lang, t, toast, refreshProfile } = useAuth();
  const { navigate } = useRouter();
  const [data, setData] = useState<any>(null);
  const [answers, setAnswers] = useState<Record<string, { selectedOptionIds: string[]; shortAnswer: string }>>({});
  const [elapsedSec, setElapsedSec] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    authFetch(`/api/tests/${quizId}`)
      .then((r) => r.json())
      .then(setData);
  }, [quizId]);

  useEffect(() => {
    const id = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, []);

  const toggleOption = (questionId: string, optionId: string, isMultiple: boolean) => {
    setAnswers((prev) => {
      const cur = prev[questionId] ?? { selectedOptionIds: [], shortAnswer: '' };
      if (!isMultiple) {
        return { ...prev, [questionId]: { ...cur, selectedOptionIds: [optionId] } };
      }
      const next = cur.selectedOptionIds.includes(optionId)
        ? cur.selectedOptionIds.filter((id) => id !== optionId)
        : [...cur.selectedOptionIds, optionId];
      return { ...prev, [questionId]: { ...cur, selectedOptionIds: next } };
    });
  };

  const setShort = (questionId: string, text: string) => {
    setAnswers((prev) => ({
      ...prev,
      [questionId]: { selectedOptionIds: [], shortAnswer: text },
    }));
  };

  const handleSubmit = async () => {
    if (!data?.questions) return;
    setSubmitting(true);
    try {
      const payload = {
        durationSeconds: Math.max(1, elapsedSec),
        answers: data.questions.map((q: any) => ({
          questionId: q.id,
          selectedOptionIds: answers[q.id]?.selectedOptionIds ?? [],
          shortAnswer: answers[q.id]?.shortAnswer ?? '',
        })),
      };
      const res = await authFetch(`/api/tests/${quizId}/submit`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || t('errorGeneric'));
      await refreshProfile();
      toast(`Test yakunlandi! Natija: ${result.scorePercent}% (+${result.xpEarned} XP)`, 'success');
      navigate(`/results/${result.attemptId}`);
    } catch (e) {
      toast(e instanceof Error ? e.message : t('errorGeneric'), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const mins = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
  const secs = String(elapsedSec % 60).padStart(2, '0');

  return (
    <AppShell
      title={data?.quiz?.title || 'Test'}
      headerAction={
        <div className="inline-flex items-center gap-1.5 font-mono text-sm font-medium text-slate-700 tabular-nums">
          <Clock className="h-4 w-4 text-slate-400" />
          {mins}:{secs}
        </div>
      }
    >
      {!data?.questions ? (
        <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white" />
      ) : (
        <div className="mx-auto max-w-3xl space-y-5">
          {data.questions.map((q: any, idx: number) => {
            const ans = answers[q.id] ?? { selectedOptionIds: [], shortAnswer: '' };
            const isMultiple = q.questionType === 'multiple';
            return (
              <div key={q.id} className="rounded-xl border border-slate-200 bg-white p-6">
                <div className="text-xs text-slate-500">
                  Savol <span className="font-mono tabular-nums">{idx + 1}/{data.questions.length}</span>
                  {' · '}
                  {isMultiple ? 'Bir nechta javob' : q.questionType === 'short' ? 'Qisqa javob' : 'Bitta javob'}
                </div>
                <h2 className="mt-2 font-display text-base font-semibold text-slate-900">
                  {lang === 'ru' ? q.promptRu : q.promptUz}
                </h2>

                {q.questionType === 'short' ? (
                  <input
                    value={ans.shortAnswer}
                    onChange={(e) => setShort(q.id, e.target.value)}
                    placeholder="Javobni kiriting..."
                    className="mt-4 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm focus:border-[#2563EB] focus:outline-none"
                  />
                ) : (
                  <div className="mt-4 space-y-2">
                    {q.options.map((opt: any) => {
                      const picked = ans.selectedOptionIds.includes(opt.id);
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => toggleOption(q.id, opt.id, isMultiple)}
                          className={`flex w-full items-center gap-3 rounded-lg border px-4 py-3 text-left text-sm transition-colors cursor-pointer ${
                            picked
                              ? 'border-[#2563EB] bg-blue-50 text-[#2563EB]'
                              : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <span
                            className={`h-4 w-4 shrink-0 border ${
                              isMultiple ? 'rounded' : 'rounded-full'
                            } ${picked ? 'border-[#2563EB] bg-[#2563EB]' : 'border-slate-300'}`}
                          />
                          <span>{lang === 'ru' ? opt.labelRu : opt.labelUz}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}

          <div className="flex justify-end">
            <button
              type="button"
              disabled={submitting}
              onClick={handleSubmit}
              className="rounded-lg bg-[#2563EB] px-6 py-3 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
            >
              {submitting ? t('loading') : t('submitTest')}
            </button>
          </div>
        </div>
      )}
    </AppShell>
  );
}

export function TestResultPage({ attemptId }: { attemptId: string }) {
  const { lang } = useAuth();
  const { navigate } = useRouter();
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    authFetch(`/api/results/${attemptId}`)
      .then((r) => r.json())
      .then(setData);
  }, [attemptId]);

  return (
    <AppShell title="Test natijasi" breadcrumb={data?.quiz?.title}>
      {!data?.attempt ? (
        <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white" />
      ) : (
        <div className="mx-auto max-w-3xl space-y-6">
          <div className="grid grid-cols-3 gap-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="text-xs text-slate-500">Natija</div>
              <div className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {data.attempt.scorePercent}%
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="text-xs text-slate-500">To‘g‘ri javob</div>
              <div className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {data.attempt.correctCount}/{data.attempt.totalCount}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="text-xs text-slate-500">Olingan XP</div>
              <div className="mt-1 font-mono text-2xl font-semibold text-[#14B8A6] tabular-nums">
                +{data.attempt.xpEarned}
              </div>
            </div>
          </div>

          {data.weakTopics?.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
              <div className="font-semibold">Takrorlash tavsiya etilgan mavzular:</div>
              <div className="mt-1">{data.weakTopics.join(' · ')}</div>
            </div>
          )}

          <div className="space-y-4">
            {data.detailed.map((item: any, idx: number) => (
              <div key={item.questionId} className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="text-xs text-slate-500">
                    Savol {idx + 1} · {lang === 'ru' ? item.topicTitleRu : item.topicTitleUz}
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-medium ${
                      item.isCorrect ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {item.isCorrect ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
                    {item.isCorrect ? 'To‘g‘ri' : 'Noto‘g‘ri'}
                  </span>
                </div>
                <h3 className="mt-2 font-display text-sm font-semibold text-slate-900">
                  {lang === 'ru' ? item.promptRu : item.promptUz}
                </h3>
                <p className="mt-2 rounded-lg bg-slate-50 p-3 text-xs leading-relaxed text-slate-700">
                  {lang === 'ru' ? item.explanationRu : item.explanationUz}
                </p>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => navigate('/tests')}
              className="rounded-lg bg-[#2563EB] px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 cursor-pointer"
            >
              Yangi test
            </button>
            <button
              type="button"
              onClick={() => navigate('/knowledge-map')}
              className="rounded-lg border border-slate-200 px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Bilim xaritasini ko‘rish
            </button>
          </div>
        </div>
      )}
    </AppShell>
  );
}

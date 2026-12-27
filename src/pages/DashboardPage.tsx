import { useEffect, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import { MessageSquare, ClipboardCheck, ArrowRight, CheckCircle2, Circle } from 'lucide-react';
import { AppShell } from '../components/AppShell.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useRouter } from '../context/RouterContext.tsx';
import { authFetch } from '../lib/firebase.ts';

interface DashboardData {
  profile: {
    fullName: string;
    xp: number;
    level: number;
    streakDays: number;
    dailyGoalMinutes: number;
  };
  plan: { nameUz: string; aiQuotaPerDay: number; testQuotaPerDay: number };
  usage: { aiUsedToday: number; testsUsedToday: number };
  subjects: Array<{
    subjectId: string;
    nameUz: string;
    nameRu: string;
    masteryAvg: number;
    practicedTopics: number;
  }>;
  recentAttempts: Array<{
    id: string;
    quizTitle: string;
    scorePercent: number;
    correctCount: number;
    totalCount: number;
    xpEarned: number;
    completedAt: string;
  }>;
  tasks: Array<{
    id: string;
    titleUz: string;
    titleRu: string;
    taskType: string;
    dueDate: string | null;
    isCompleted: boolean;
  }>;
  recommendedTopics: Array<{
    topicId: string;
    titleUz: string;
    titleRu: string;
    subjectNameUz: string;
    subjectNameRu: string;
    masteryScore: number;
  }>;
  achievements: Array<{ id: string; titleUz: string; titleRu: string }>;
  totalAchievements: number;
}

export function DashboardPage() {
  const { t, lang, toast } = useAuth();
  const { navigate } = useRouter();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await authFetch('/api/dashboard');
      if (!res.ok) throw new Error(t('errorGeneric'));
      setData(await res.json());
    } catch (e) {
      setError(e instanceof Error ? e.message : t('errorGeneric'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const toggleTask = async (taskId: string, current: boolean) => {
    try {
      const res = await authFetch(`/api/learning-tasks/${taskId}`, {
        method: 'PATCH',
        body: JSON.stringify({ isCompleted: !current }),
      });
      if (!res.ok) throw new Error('Update failed');
      setData((prev) =>
        prev
          ? {
              ...prev,
              tasks: prev.tasks.map((task) =>
                task.id === taskId ? { ...task, isCompleted: !current } : task,
              ),
            }
          : prev,
      );
      toast(!current ? 'Vazifa bajarildi!' : 'Vazifa qaytarildi', 'success');
    } catch {
      toast(t('errorGeneric'), 'error');
    }
  };

  return (
    <AppShell
      title={t('dashboard')}
      breadcrumb={data ? `Xush kelibsiz, ${data.profile.fullName}` : undefined}
      headerAction={
        <button
          type="button"
          onClick={() => navigate('/tutor')}
          className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 whitespace-nowrap cursor-pointer"
        >
          <MessageSquare className="h-4 w-4" />
          {t('askTutor')}
        </button>
      }
    >
      {loading && (
        <div className="grid gap-4 md:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ))}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-white p-6 text-sm text-red-700">
          {error}
          <button type="button" onClick={load} className="ml-4 font-medium underline cursor-pointer">
            Qayta urinish
          </button>
        </div>
      )}

      {data && !loading && (
        <div className="space-y-8">
          {/* 4-column KPI strip */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="text-xs text-slate-500">{t('xpLabel')} · {t('levelLabel')} {data.profile.level}</div>
              <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {data.profile.xp}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="text-xs text-slate-500">{t('streakLabel')}</div>
              <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {data.profile.streakDays} kun
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="text-xs text-slate-500">{t('aiQuotaLabel')}</div>
              <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {data.usage.aiUsedToday}/{data.plan.aiQuotaPerDay}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="text-xs text-slate-500">{t('testQuotaLabel')}</div>
              <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {data.usage.testsUsedToday}/{data.plan.testQuotaPerDay}
              </div>
            </div>
          </div>

          {/* Chart + Quick Actions */}
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-8">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Fanlar bo‘yicha o‘zlashtirish (%)
                </h2>
                <button
                  type="button"
                  onClick={() => navigate('/knowledge-map')}
                  className="text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
                >
                  {t('knowledgeMap')}
                </button>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.subjects.map((s) => ({ name: lang === 'ru' ? s.nameRu : s.nameUz, mastery: s.masteryAvg }))}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} interval={0} angle={-15} textAnchor="end" height={50} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#475569' }} />
                    <Tooltip
                      contentStyle={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '8px', fontSize: '12px' }}
                    />
                    <Bar dataKey="mastery" fill="#2563EB" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="flex flex-col gap-4 lg:col-span-4">
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <h2 className="font-display text-base font-semibold text-slate-900">{t('recommendedTopics')}</h2>
                {data.recommendedTopics.length === 0 ? (
                  <p className="mt-3 text-sm text-slate-500">{t('empty')}</p>
                ) : (
                  <ul className="mt-3 divide-y divide-slate-100">
                    {data.recommendedTopics.map((rt) => (
                      <li key={rt.topicId} className="py-2.5">
                        <button
                          type="button"
                          onClick={() => navigate(`/tutor?topicId=${rt.topicId}`)}
                          className="flex w-full items-center justify-between text-left hover:text-[#2563EB] cursor-pointer"
                        >
                          <div className="min-w-0 pr-2">
                            <div className="truncate text-sm font-medium text-slate-900">
                              {lang === 'ru' ? rt.titleRu : rt.titleUz}
                            </div>
                            <div className="text-xs text-slate-500">
                              {lang === 'ru' ? rt.subjectNameRu : rt.subjectNameUz}
                              {' · '}
                              <span className="font-mono tabular-nums">{rt.masteryScore}%</span>
                            </div>
                          </div>
                          <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-base font-semibold text-slate-900">{t('achievements')}</h2>
                  <span className="font-mono text-xs text-slate-500 tabular-nums">
                    {data.achievements.length}/{data.totalAchievements}
                  </span>
                </div>
                <p className="mt-2 text-xs text-slate-500">
                  Test topshirish va AI ustoz bilan mashq qilish orqali yangi yutuqlarni oching.
                </p>
                <button
                  type="button"
                  onClick={() => navigate('/achievements')}
                  className="mt-3 text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
                >
                  Barcha yutuqlar
                </button>
              </div>
            </div>
          </div>

          {/* Tasks + Recent test attempts */}
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-slate-900">{t('upcomingTasks')}</h2>
                <button
                  type="button"
                  onClick={() => navigate('/learning-plan')}
                  className="text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
                >
                  Barchasi
                </button>
              </div>
              {data.tasks.length === 0 ? (
                <p className="text-sm text-slate-500">
                  Hozircha vazifalar yo‘q. O‘quv reja bo‘limidan yangi vazifa qo‘shing.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {data.tasks.map((task) => (
                    <li key={task.id} className="flex items-center gap-3 py-3">
                      <button
                        type="button"
                        onClick={() => toggleTask(task.id, task.isCompleted)}
                        className="shrink-0 text-slate-400 hover:text-[#2563EB] cursor-pointer"
                        aria-label="Toggle task"
                      >
                        {task.isCompleted ? (
                          <CheckCircle2 className="h-5 w-5 text-[#14B8A6]" />
                        ) : (
                          <Circle className="h-5 w-5" />
                        )}
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className={`truncate text-sm ${task.isCompleted ? 'text-slate-400 line-through' : 'text-slate-900'}`}>
                          {lang === 'ru' ? task.titleRu : task.titleUz}
                        </div>
                        {task.dueDate && <div className="font-mono text-xs text-slate-500 tabular-nums">{task.dueDate}</div>}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-slate-900">{t('recentResults')}</h2>
                <button
                  type="button"
                  onClick={() => navigate('/tests')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
                >
                  <ClipboardCheck className="h-3.5 w-3.5" />
                  {t('startTest')}
                </button>
              </div>
              {data.recentAttempts.length === 0 ? (
                <div className="py-6 text-center">
                  <p className="text-sm text-slate-500">Hali birorta test yakunlanmagan.</p>
                  <button
                    type="button"
                    onClick={() => navigate('/tests')}
                    className="mt-3 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer"
                  >
                    Birinchi testni topshirish
                  </button>
                </div>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {data.recentAttempts.map((a) => (
                    <li key={a.id} className="py-3">
                      <button
                        type="button"
                        onClick={() => navigate(`/results/${a.id}`)}
                        className="flex w-full items-center justify-between text-left hover:text-[#2563EB] cursor-pointer"
                      >
                        <div className="min-w-0 pr-3">
                          <div className="truncate text-sm font-medium text-slate-900">{a.quizTitle}</div>
                          <div className="text-xs text-slate-500 tabular-nums">
                            {a.correctCount}/{a.totalCount} to‘g‘ri · +{a.xpEarned} XP
                          </div>
                        </div>
                        <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                          {a.scorePercent}%
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Subject Cards */}
          <div>
            <h2 className="mb-4 font-display text-base font-semibold text-slate-900">{t('navSubjects')}</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {data.subjects.map((sub) => (
                <button
                  key={sub.subjectId}
                  type="button"
                  onClick={() => navigate(`/subjects/${sub.subjectId}`)}
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-5 py-4 text-left transition-colors hover:border-slate-300 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="truncate font-display text-sm font-semibold text-slate-900">
                      {lang === 'ru' ? sub.nameRu : sub.nameUz}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
                      {sub.practicedTopics} mavzu mashq qilingan
                    </div>
                  </div>
                  <div className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                    {sub.masteryAvg}%
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}

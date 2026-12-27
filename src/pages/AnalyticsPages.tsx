import { useEffect, useState } from 'react';
import { CheckCircle2, Circle, Award, Plus } from 'lucide-react';
import { AppShell } from '../components/AppShell.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useRouter } from '../context/RouterContext.tsx';
import { authFetch } from '../lib/firebase.ts';

function levelMeta(levelKey: string, t: (k: string) => string) {
  if (levelKey === 'strong') return { label: t('masteryStrong'), color: 'text-emerald-700', bar: 'bg-emerald-500' };
  if (levelKey === 'developing') return { label: t('masteryDeveloping'), color: 'text-[#2563EB]', bar: 'bg-[#2563EB]' };
  if (levelKey === 'beginner') return { label: t('masteryBeginner'), color: 'text-amber-700', bar: 'bg-amber-500' };
  return { label: t('masteryNeedsWork'), color: 'text-slate-600', bar: 'bg-slate-300' };
}

export function KnowledgeMapPage() {
  const { lang, t } = useAuth();
  const { navigate } = useRouter();
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    authFetch('/api/knowledge-map')
      .then((r) => r.json())
      .then((d) => setItems(d.items || []))
      .finally(() => setLoading(false));
  }, []);

  return (
    <AppShell title={t('knowledgeMap')}>
      <div className="mb-6 grid gap-3 rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-600 sm:grid-cols-4">
        <div>0–39% · {t('masteryNeedsWork')}</div>
        <div>40–59% · {t('masteryBeginner')}</div>
        <div>60–79% · {t('masteryDeveloping')}</div>
        <div>80–100% · {t('masteryStrong')}</div>
      </div>

      {loading ? (
        <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white" />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => {
            const meta = levelMeta(item.levelKey, t);
            return (
              <div key={item.id} className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="text-xs text-slate-500">
                  {lang === 'ru' ? item.subjectNameRu : item.subjectNameUz} · {item.gradeNumber}-sinf
                </div>
                <h3 className="mt-1 font-display text-base font-semibold text-slate-900">
                  {lang === 'ru' ? item.titleRu : item.titleUz}
                </h3>
                <div className="mt-4 flex items-center justify-between text-xs">
                  <span className={meta.color}>{meta.label}</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">{item.masteryScore}%</span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div className={`h-full ${meta.bar}`} style={{ width: `${Math.max(2, item.masteryScore)}%` }} />
                </div>
                <div className="mt-3 text-xs text-slate-500 tabular-nums">
                  {item.attemptsCount} urinish · {item.accuracy}% aniqlik
                </div>
                <div className="mt-4 flex gap-2">
                  {item.lessonId && (
                    <button
                      type="button"
                      onClick={() => navigate(`/lessons/${item.lessonId}`)}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Dars
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => navigate(`/tutor?topicId=${item.id}`)}
                    className="rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer"
                  >
                    Mashq qilish
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </AppShell>
  );
}

export function LearningPlanPage() {
  const { lang, t, toast } = useAuth();
  const [data, setData] = useState<any>(null);
  const [newTitle, setNewTitle] = useState('');
  const [taskType, setTaskType] = useState<'lesson' | 'tutor' | 'test'>('lesson');

  const load = () => {
    authFetch('/api/learning-plan')
      .then((r) => r.json())
      .then(setData);
  };

  useEffect(() => {
    load();
  }, []);

  const addTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const res = await authFetch('/api/learning-tasks', {
      method: 'POST',
      body: JSON.stringify({ titleUz: newTitle.trim(), taskType }),
    });
    if (res.ok) {
      setNewTitle('');
      load();
      toast('Vazifa qo‘shildi', 'success');
    }
  };

  const toggle = async (id: string, isCompleted: boolean) => {
    const res = await authFetch(`/api/learning-tasks/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isCompleted: !isCompleted }),
    });
    if (res.ok) load();
  };

  return (
    <AppShell title={t('learningPlan')}>
      <div className="mx-auto max-w-3xl space-y-6">
        {data?.plan && (
          <div className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-700">
            {lang === 'ru' ? data.plan.summaryRu : data.plan.summaryUz}
          </div>
        )}

        <form onSubmit={addTask} className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-4">
          <input
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Yangi o‘quv vazifasi..."
            className="min-w-[200px] flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#2563EB] focus:outline-none"
          />
          <select
            value={taskType}
            onChange={(e) => setTaskType(e.target.value as typeof taskType)}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
          >
            <option value="lesson">Dars</option>
            <option value="tutor">AI Ustoz</option>
            <option value="test">Test</option>
          </select>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Qo‘shish
          </button>
        </form>

        <div className="rounded-xl border border-slate-200 bg-white">
          {(data?.tasks || []).length === 0 ? (
            <p className="p-6 text-sm text-slate-500">{t('empty')}</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {data.tasks.map((task: any) => (
                <li key={task.id} className="flex items-center gap-3 px-5 py-3.5">
                  <button type="button" onClick={() => toggle(task.id, task.isCompleted)} className="cursor-pointer">
                    {task.isCompleted ? (
                      <CheckCircle2 className="h-5 w-5 text-[#14B8A6]" />
                    ) : (
                      <Circle className="h-5 w-5 text-slate-300" />
                    )}
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className={`text-sm font-medium ${task.isCompleted ? 'text-slate-400 line-through' : 'text-slate-900'}`}>
                      {lang === 'ru' ? task.titleRu : task.titleUz}
                    </div>
                    <div className="text-xs text-slate-500">
                      {task.taskType} {task.dueDate ? `· ${task.dueDate}` : ''}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </AppShell>
  );
}

export function AchievementsPage() {
  const { lang, t } = useAuth();
  const [items, setItems] = useState<any[]>([]);

  useEffect(() => {
    authFetch('/api/achievements')
      .then((r) => r.json())
      .then((d) => setItems(d.achievements || []));
  }, []);

  return (
    <AppShell title={t('achievements')}>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((a) => (
          <div
            key={a.id}
            className={`rounded-xl border p-5 ${
              a.unlocked ? 'border-[#14B8A6] bg-white' : 'border-slate-200 bg-slate-50/70 opacity-80'
            }`}
          >
            <div className="flex items-center justify-between">
              <Award className={`h-5 w-5 ${a.unlocked ? 'text-[#14B8A6]' : 'text-slate-400'}`} />
              <span className="font-mono text-xs font-medium text-slate-600 tabular-nums">+{a.xpReward} XP</span>
            </div>
            <h3 className="mt-3 font-display text-base font-semibold text-slate-900">
              {lang === 'ru' ? a.titleRu : a.titleUz}
            </h3>
            <p className="mt-1 text-sm text-slate-600">
              {lang === 'ru' ? a.descriptionRu : a.descriptionUz}
            </p>
            <div className="mt-3 text-xs font-medium text-slate-500">
              {a.unlocked ? 'Ochilgan' : 'Hali yopiq'}
            </div>
          </div>
        ))}
      </div>
    </AppShell>
  );
}

export function LeaderboardPage() {
  const { t } = useAuth();
  const [rows, setRows] = useState<any[]>([]);

  useEffect(() => {
    authFetch('/api/leaderboard')
      .then((r) => r.json())
      .then((d) => setRows(d.leaderboard || []));
  }, []);

  return (
    <AppShell title={t('leaderboard')} breadcrumb="Shaxsiy ma’lumotlar yashirilgan (faqat ism va familiya bosh harfi)">
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 text-xs text-slate-500">
            <tr>
              <th className="px-5 py-3 font-medium">O‘rin</th>
              <th className="px-5 py-3 font-medium">O‘quvchi</th>
              <th className="px-5 py-3 font-medium">Sinf</th>
              <th className="px-5 py-3 font-medium text-right">Daraja</th>
              <th className="px-5 py-3 font-medium text-right">XP</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((r) => (
              <tr key={r.rank} className={r.isCurrentUser ? 'bg-blue-50/50' : ''}>
                <td className="px-5 py-3 font-mono font-semibold tabular-nums">{r.rank}</td>
                <td className="px-5 py-3 font-medium text-slate-900">
                  {r.displayName} {r.isCurrentUser ? '(Siz)' : ''}
                </td>
                <td className="px-5 py-3 text-slate-600">{r.gradeNumber}-sinf</td>
                <td className="px-5 py-3 text-right font-mono tabular-nums">{r.level}</td>
                <td className="px-5 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums">{r.xp}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={5} className="px-5 py-8 text-center text-slate-500">
                  {t('empty')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </AppShell>
  );
}

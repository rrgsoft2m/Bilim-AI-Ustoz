import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { AppShell } from '../components/AppShell.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import { formatUzs } from '../lib/i18n.ts';

export function AdminPage() {
  const { profile, t, toast } = useAuth();
  const [tab, setTab] = useState<'overview' | 'users' | 'content' | 'plans' | 'tickets' | 'audit'>('overview');
  const [overview, setOverview] = useState<any>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [plans, setPlans] = useState<any[]>([]);
  const [tickets, setTickets] = useState<any[]>([]);
  const [catalog, setCatalog] = useState<any>({ grades: [], subjects: [] });
  const [error, setError] = useState('');

  // Add Topic form
  const [topicForm, setTopicForm] = useState({
    gradeId: '',
    subjectId: '',
    titleUz: '',
    titleRu: '',
    descriptionUz: '',
    descriptionRu: '',
    contentUz: '',
    contentRu: '',
  });

  const loadAll = async () => {
    setError('');
    try {
      const [ov, us, pl, tk, cat] = await Promise.all([
        authFetch('/api/admin/overview'),
        authFetch('/api/admin/users'),
        authFetch('/api/admin/plans'),
        authFetch('/api/admin/tickets'),
        fetch('/api/public/catalog'),
      ]);
      if (ov.status === 403) {
        setError('Sizda admin panelga kirish huquqi yo‘q.');
        return;
      }
      setOverview(await ov.json());
      setUsers((await us.json()).users || []);
      setPlans((await pl.json()).plans || []);
      setTickets((await tk.json()).tickets || []);
      const c = await cat.json();
      setCatalog(c);
      if (!topicForm.gradeId && c.grades?.[0]) {
        setTopicForm((prev) => ({ ...prev, gradeId: c.grades[0].id, subjectId: c.subjects?.[0]?.id || '' }));
      }
    } catch {
      setError(t('errorGeneric'));
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const exportCsv = async () => {
    try {
      const res = await authFetch('/api/admin/export/users.csv');
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'bilim-ai-users.csv';
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      toast(t('errorGeneric'), 'error');
    }
  };

  const updatePlan = async (plan: any) => {
    const res = await authFetch(`/api/admin/plans/${plan.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        priceUzsMonthly: Number(plan.priceUzsMonthly),
        aiQuotaPerDay: Number(plan.aiQuotaPerDay),
        testQuotaPerDay: Number(plan.testQuotaPerDay),
      }),
    });
    if (res.ok) toast('Tarif yangilandi', 'success');
    else toast('Faqat Super Admin o‘zgartira oladi', 'error');
  };

  const updateRole = async (userId: string, role: string) => {
    const res = await authFetch(`/api/admin/users/${userId}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    });
    if (res.ok) {
      toast('Rol yangilandi', 'success');
      loadAll();
    } else {
      toast('Ruxsat etilmagan', 'error');
    }
  };

  const createTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/admin/topics', {
      method: 'POST',
      body: JSON.stringify(topicForm),
    });
    if (res.ok) {
      toast('Yangi tasdiqlangan mavzu qo‘shildi!', 'success');
      setTopicForm((p) => ({
        ...p,
        titleUz: '',
        titleRu: '',
        descriptionUz: '',
        descriptionRu: '',
        contentUz: '',
        contentRu: '',
      }));
      loadAll();
    } else {
      toast('Ma’lumotlarni to‘liq kiriting', 'error');
    }
  };

  const resolveTicket = async (id: string) => {
    const res = await authFetch(`/api/admin/tickets/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'resolved' }),
    });
    if (res.ok) {
      toast('So‘rov yopildi', 'success');
      loadAll();
    }
  };

  return (
    <AppShell
      title={t('adminPortal')}
      headerAction={
        !error && (
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            CSV eksport
          </button>
        )
      }
    >
      {error ? (
        <div className="rounded-xl border border-red-200 bg-white p-6 text-sm text-red-700">{error}</div>
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1 w-fit">
            {[
              { id: 'overview', label: 'Umumiy' },
              { id: 'users', label: 'Foydalanuvchilar' },
              { id: 'content', label: 'Mavzu qo‘shish' },
              { id: 'plans', label: 'Tarif limitlari' },
              { id: 'tickets', label: 'So‘rovlar' },
              { id: 'audit', label: 'Audit jurnali' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as typeof tab)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                  tab === item.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {tab === 'overview' && overview?.stats && (
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="text-xs text-slate-500">Jami foydalanuvchilar</div>
                <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">{overview.stats.totalUsers}</div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="text-xs text-slate-500">Yakunlangan testlar</div>
                <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">{overview.stats.completedTests}</div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="text-xs text-slate-500">Bugungi AI so‘rovlar</div>
                <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">{overview.stats.aiRequestsToday}</div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="text-xs text-slate-500">Taxminiy AI xarajat</div>
                <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">${overview.stats.aiEstimatedCostUsd}</div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="text-xs text-slate-500">Tasdiqlangan tushum</div>
                <div className="mt-1 font-mono text-xl font-semibold tabular-nums">{formatUzs(overview.stats.paidRevenueUzs)}</div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="text-xs text-slate-500">Pullik obunachilar</div>
                <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">{overview.stats.paidSubscribers}</div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="text-xs text-slate-500">Jami AI tokenlar</div>
                <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">{overview.stats.aiTotalTokens}</div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="text-xs text-slate-500">O‘quvchilar soni</div>
                <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">{overview.stats.totalStudents}</div>
              </div>
            </div>
          )}

          {tab === 'users' && (
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-medium">Ism</th>
                    <th className="px-4 py-3 font-medium">Email</th>
                    <th className="px-4 py-3 font-medium">Rol</th>
                    <th className="px-4 py-3 font-medium text-right">XP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td className="px-4 py-3 font-medium text-slate-900">{u.fullName || '—'}</td>
                      <td className="px-4 py-3 text-slate-600">{u.email}</td>
                      <td className="px-4 py-3">
                        {profile?.role === 'super_admin' ? (
                          <select
                            value={u.role}
                            onChange={(e) => updateRole(u.id, e.target.value)}
                            className="rounded border border-slate-200 px-2 py-1 text-xs"
                          >
                            <option value="student">student</option>
                            <option value="parent">parent</option>
                            <option value="admin">admin</option>
                            <option value="super_admin">super_admin</option>
                          </select>
                        ) : (
                          <span className="text-xs capitalize">{u.role}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">{u.xp}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'content' && (
            <form onSubmit={createTopic} className="max-w-3xl space-y-4 rounded-xl border border-slate-200 bg-white p-6">
              <h2 className="font-display text-base font-semibold text-slate-900">Tasdiqlangan mavzu va dars qo‘shish</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <select
                  value={topicForm.gradeId}
                  onChange={(e) => setTopicForm({ ...topicForm, gradeId: e.target.value })}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                >
                  {(catalog.grades || []).map((g: any) => (
                    <option key={g.id} value={g.id}>{g.labelUz}</option>
                  ))}
                </select>
                <select
                  value={topicForm.subjectId}
                  onChange={(e) => setTopicForm({ ...topicForm, subjectId: e.target.value })}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                >
                  {(catalog.subjects || []).map((s: any) => (
                    <option key={s.id} value={s.id}>{s.nameUz}</option>
                  ))}
                </select>
                <input
                  placeholder="Mavzu nomi (O‘zbekcha)"
                  value={topicForm.titleUz}
                  onChange={(e) => setTopicForm({ ...topicForm, titleUz: e.target.value })}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
                <input
                  placeholder="Название темы (Русский)"
                  value={topicForm.titleRu}
                  onChange={(e) => setTopicForm({ ...topicForm, titleRu: e.target.value })}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
                <input
                  placeholder="Qisqa tavsif (UZ)"
                  value={topicForm.descriptionUz}
                  onChange={(e) => setTopicForm({ ...topicForm, descriptionUz: e.target.value })}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
                <input
                  placeholder="Краткое описание (RU)"
                  value={topicForm.descriptionRu}
                  onChange={(e) => setTopicForm({ ...topicForm, descriptionRu: e.target.value })}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <textarea
                rows={4}
                placeholder="Dars matni Markdown / LaTeX (UZ)"
                value={topicForm.contentUz}
                onChange={(e) => setTopicForm({ ...topicForm, contentUz: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
              <textarea
                rows={4}
                placeholder="Текст урока Markdown / LaTeX (RU)"
                value={topicForm.contentRu}
                onChange={(e) => setTopicForm({ ...topicForm, contentRu: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="rounded-lg bg-[#2563EB] px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 cursor-pointer"
              >
                Saqlash va tasdiqlash
              </button>
            </form>
          )}

          {tab === 'plans' && (
            <div className="grid gap-4 md:grid-cols-3">
              {plans.map((p, idx) => (
                <div key={p.id} className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
                  <div className="font-display text-base font-semibold">{p.nameUz}</div>
                  <div>
                    <label className="text-xs text-slate-500">Narx (UZS/oy)</label>
                    <input
                      type="number"
                      value={p.priceUzsMonthly}
                      onChange={(e) => {
                        const copy = [...plans];
                        copy[idx] = { ...p, priceUzsMonthly: Number(e.target.value) };
                        setPlans(copy);
                      }}
                      className="mt-1 w-full rounded border border-slate-200 px-2.5 py-1.5 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-slate-500">Kunlik AI limiti</label>
                    <input
                      type="number"
                      value={p.aiQuotaPerDay}
                      onChange={(e) => {
                        const copy = [...plans];
                        copy[idx] = { ...p, aiQuotaPerDay: Number(e.target.value) };
                        setPlans(copy);
                      }}
                      className="mt-1 w-full rounded border border-slate-200 px-2.5 py-1.5 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-slate-500">Kunlik test limiti</label>
                    <input
                      type="number"
                      value={p.testQuotaPerDay}
                      onChange={(e) => {
                        const copy = [...plans];
                        copy[idx] = { ...p, testQuotaPerDay: Number(e.target.value) };
                        setPlans(copy);
                      }}
                      className="mt-1 w-full rounded border border-slate-200 px-2.5 py-1.5 font-mono text-sm"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => updatePlan(p)}
                    className="w-full rounded-lg bg-[#2563EB] py-2 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer"
                  >
                    {t('save')}
                  </button>
                </div>
              ))}
            </div>
          )}

          {tab === 'tickets' && (
            <div className="space-y-3">
              {tickets.length === 0 && (
                <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
                  Hozircha so‘rovlar yo‘q.
                </div>
              )}
              {tickets.map((tk) => (
                <div key={tk.id} className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5">
                  <div>
                    <div className="text-xs text-slate-500">{tk.userName} · {tk.userEmail} · {tk.status}</div>
                    <h3 className="mt-1 font-display text-sm font-semibold text-slate-900">{tk.subject}</h3>
                    <p className="mt-1 text-sm text-slate-600">{tk.message}</p>
                  </div>
                  {tk.status === 'open' && (
                    <button
                      type="button"
                      onClick={() => resolveTicket(tk.id)}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Hal qilindi
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {tab === 'audit' && (
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-medium">Amal</th>
                    <th className="px-4 py-3 font-medium">Tur</th>
                    <th className="px-4 py-3 font-medium">Vaqt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(overview?.recentAudit || []).map((a: any) => (
                    <tr key={a.id}>
                      <td className="px-4 py-2.5 font-mono text-slate-900">{a.action}</td>
                      <td className="px-4 py-2.5 text-slate-600">{a.targetType}</td>
                      <td className="px-4 py-2.5 font-mono text-slate-500 tabular-nums">
                        {new Date(a.createdAt).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </AppShell>
  );
}

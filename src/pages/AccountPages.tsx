import { useEffect, useState } from 'react';
import { Check, Copy, Send } from 'lucide-react';
import { AppShell } from '../components/AppShell.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import { formatUzs } from '../lib/i18n.ts';

export function SubscriptionPage() {
  const { lang, t, toast } = useAuth();
  const [data, setData] = useState<any>(null);
  const [busyPlan, setBusyPlan] = useState('');
  const [checkoutNotice, setCheckoutNotice] = useState('');

  const load = () => {
    authFetch('/api/subscriptions')
      .then((r) => r.json())
      .then(setData);
  };

  useEffect(() => {
    load();
  }, []);

  const createCheckout = async (planId: string, provider: 'payme' | 'click') => {
    setBusyPlan(`${planId}-${provider}`);
    setCheckoutNotice('');
    try {
      const res = await authFetch('/api/payments/checkout', {
        method: 'POST',
        body: JSON.stringify({ planId, provider }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || t('errorGeneric'));
      setCheckoutNotice(result.message);
      load();
      toast('To‘lov buyurtmasi yaratildi (pending)', 'info');
    } catch (e) {
      toast(e instanceof Error ? e.message : t('errorGeneric'), 'error');
    } finally {
      setBusyPlan('');
    }
  };

  return (
    <AppShell
      title={t('subscription')}
      breadcrumb={data?.activePlan ? `Joriy tarif: ${data.activePlan.nameUz}` : undefined}
    >
      <div className="space-y-8">
        {checkoutNotice && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            {checkoutNotice}
          </div>
        )}

        <div className="grid gap-6 md:grid-cols-3">
          {(data?.plans || []).map((plan: any) => {
            const isCurrent = data?.activePlan?.slug === plan.slug;
            return (
              <div
                key={plan.id}
                className={`flex flex-col rounded-xl border bg-white p-6 ${
                  isCurrent ? 'border-[#2563EB]' : 'border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-lg font-semibold text-slate-900">
                    {lang === 'ru' ? plan.nameRu : plan.nameUz}
                  </h2>
                  {isCurrent && <span className="text-xs font-medium text-[#2563EB]">Faol</span>}
                </div>
                <div className="mt-3 font-mono text-2xl font-semibold tabular-nums text-slate-900">
                  {plan.priceUzsMonthly === 0 ? '0 so‘m' : `${formatUzs(plan.priceUzsMonthly)} / oy`}
                </div>
                <div className="mt-1 text-xs text-slate-500 tabular-nums">
                  {plan.aiQuotaPerDay} AI / kun · {plan.testQuotaPerDay} test / kun
                </div>
                <ul className="mt-5 flex-1 space-y-2 text-sm text-slate-600">
                  {(plan.featuresJson || []).map((f: string) => (
                    <li key={f} className="flex items-start gap-2">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#14B8A6]" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>

                {plan.priceUzsMonthly > 0 && !isCurrent && (
                  <div className="mt-6 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={Boolean(busyPlan)}
                      onClick={() => createCheckout(plan.id, 'payme')}
                      className="rounded-lg bg-[#2563EB] py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
                    >
                      Payme
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(busyPlan)}
                      onClick={() => createCheckout(plan.id, 'click')}
                      className="rounded-lg border border-slate-200 py-2 text-xs font-medium text-slate-900 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                    >
                      Click
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h3 className="font-display text-base font-semibold text-slate-900">To‘lovlar tarixi</h3>
          {!data?.payments?.length ? (
            <p className="mt-3 text-sm text-slate-500">{t('empty')}</p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs text-slate-500">
                  <tr>
                    <th className="py-2 pr-4 font-medium">Tarif</th>
                    <th className="py-2 pr-4 font-medium">Usul</th>
                    <th className="py-2 pr-4 font-medium text-right">Summa</th>
                    <th className="py-2 font-medium text-right">Holat</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.payments.map((p: any) => (
                    <tr key={p.id}>
                      <td className="py-3 pr-4">{p.planNameUz}</td>
                      <td className="py-3 pr-4 uppercase text-xs">{p.provider}</td>
                      <td className="py-3 pr-4 text-right font-mono tabular-nums">{formatUzs(p.amountUzs)}</td>
                      <td className="py-3 text-right text-xs font-medium text-slate-600">{p.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}

export function ParentPage() {
  const { t, toast } = useAuth();
  const [children, setChildren] = useState<any[]>([]);
  const [inviteCode, setInviteCode] = useState('');
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    authFetch('/api/parent/children')
      .then((r) => r.json())
      .then((d) => setChildren(d.children || []))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const linkChild = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteCode.trim()) return;
    const res = await authFetch('/api/parent/link', {
      method: 'POST',
      body: JSON.stringify({ inviteCode: inviteCode.trim() }),
    });
    const d = await res.json();
    if (!res.ok) {
      toast(d.error || t('errorGeneric'), 'error');
      return;
    }
    setInviteCode('');
    toast('Farzand muvaffaqiyatli biriktirildi!', 'success');
    load();
  };

  const requestPrivacy = async (type: 'export' | 'delete', studentProfileId: string) => {
    const res = await authFetch('/api/parent/privacy-request', {
      method: 'POST',
      body: JSON.stringify({ type, studentProfileId }),
    });
    if (res.ok) {
      toast('So‘rov administratorga yuborildi.', 'success');
    }
  };

  return (
    <AppShell title={t('parentPortal')}>
      <div className="space-y-6">
        <form onSubmit={linkChild} className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-5">
          <div className="min-w-[220px] flex-1">
            <label className="mb-1 block text-xs font-medium text-slate-700">Farzand taklif kodi</label>
            <input
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value)}
              placeholder="Masalan: OTA-A1B2-C3D4"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm focus:border-[#2563EB] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="mt-4 rounded-lg bg-[#2563EB] px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 cursor-pointer"
          >
            Biriktirish
          </button>
        </form>

        {loading ? (
          <div className="h-40 animate-pulse rounded-xl border border-slate-200 bg-white" />
        ) : children.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Hali birorta farzand biriktirilmagan. O‘quvchi o‘z Profil bo‘limidan taklif kodi yaratishi mumkin.
          </div>
        ) : (
          <div className="space-y-6">
            {children.map((child) => (
              <div key={child.linkId} className="rounded-xl border border-slate-200 bg-white p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <h2 className="font-display text-lg font-semibold text-slate-900">{child.fullName}</h2>
                    <div className="mt-1 text-xs text-slate-500 tabular-nums">
                      {child.gradeNumber ?? 8}-sinf · Daraja {child.level} · {child.xp} XP · {child.streakDays} kun davomiylik
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => requestPrivacy('export', child.studentId)}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Eksport so‘rovi
                    </button>
                    <button
                      type="button"
                      onClick={() => requestPrivacy('delete', child.studentId)}
                      className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                    >
                      O‘chirish so‘rovi
                    </button>
                  </div>
                </div>

                <div className="mt-6 grid gap-6 md:grid-cols-2">
                  <div>
                    <h3 className="text-xs font-semibold text-slate-500">So‘nggi testlar</h3>
                    <ul className="mt-2 divide-y divide-slate-100 text-sm">
                      {child.recentAttempts.length === 0 && (
                        <li className="py-2 text-slate-500">Hali test topshirilmagan</li>
                      )}
                      {child.recentAttempts.map((a: any) => (
                        <li key={a.id} className="flex justify-between py-2">
                          <span className="truncate pr-2">{a.quizTitle}</span>
                          <span className="font-mono tabular-nums">{a.scorePercent}%</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h3 className="text-xs font-semibold text-slate-500">E’tibor talab qiluvchi mavzular</h3>
                    <ul className="mt-2 divide-y divide-slate-100 text-sm">
                      {child.weakTopics.length === 0 && (
                        <li className="py-2 text-slate-500">Ma’lumotlar to‘planmoqda</li>
                      )}
                      {child.weakTopics.map((wt: any, i: number) => (
                        <li key={i} className="flex justify-between py-2">
                          <span className="truncate pr-2">{wt.topicTitleUz}</span>
                          <span className="font-mono tabular-nums">{wt.masteryScore}%</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}

export function ProfilePage() {
  const { profile, t, toast } = useAuth();
  const [parentInvite, setParentInvite] = useState('');
  const [tgStatus, setTgStatus] = useState<any>(null);
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketMessage, setTicketMessage] = useState('');

  useEffect(() => {
    authFetch('/api/telegram/status')
      .then((r) => r.json())
      .then(setTgStatus);
  }, []);

  const makeParentInvite = async () => {
    const res = await authFetch('/api/parent/invite', { method: 'POST' });
    const d = await res.json();
    if (res.ok && d.link?.inviteCode) {
      setParentInvite(d.link.inviteCode);
      toast('Taklif kodi yaratildi!', 'success');
    }
  };

  const makeTelegramCode = async () => {
    const res = await authFetch('/api/telegram/link-code', { method: 'POST' });
    const d = await res.json();
    if (res.ok) {
      setTgStatus((prev: any) => ({ ...prev, account: d.account, deepLink: d.deepLink }));
      toast('Telegram ulash kodi yaratildi', 'success');
    }
  };

  const sendTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/support', {
      method: 'POST',
      body: JSON.stringify({ subject: ticketSubject, message: ticketMessage }),
    });
    if (res.ok) {
      setTicketSubject('');
      setTicketMessage('');
      toast('Yordam so‘rovingiz yuborildi.', 'success');
    } else {
      toast('Iltimos, mavzu va xabarni to‘liq kiriting.', 'error');
    }
  };

  return (
    <AppShell title={t('profile')}>
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="font-display text-base font-semibold text-slate-900">Shaxsiy ma’lumotlar</h2>
          <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-slate-500">{t('fullName')}</dt>
              <dd className="mt-0.5 font-medium text-slate-900">{profile?.fullName || '—'}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Email</dt>
              <dd className="mt-0.5 font-medium text-slate-900">{profile?.email || '—'}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">{t('grade')}</dt>
              <dd className="mt-0.5 font-medium text-slate-900">{profile?.grade?.labelUz || '—'}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Rol</dt>
              <dd className="mt-0.5 font-medium capitalize text-slate-900">{profile?.role}</dd>
            </div>
          </dl>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="font-display text-base font-semibold text-slate-900">Ota-ona hisobini ulash</h2>
          <p className="mt-1 text-xs text-slate-500">
            Bir martalik taklif kodi yarating va ota-onangizga bering. Ular faqat shu kod orqali natijalaringizni ko‘ra oladi.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={makeParentInvite}
              className="rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer"
            >
              Taklif kodi yaratish
            </button>
            {parentInvite && (
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(parentInvite);
                  toast('Nusxa olindi', 'success');
                }}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm font-semibold text-slate-900 cursor-pointer"
              >
                {parentInvite}
                <Copy className="h-3.5 w-3.5 text-slate-400" />
              </button>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="font-display text-base font-semibold text-slate-900">Telegram Bot va Mini App ulash</h2>
          <p className="mt-1 text-xs text-slate-500">
            {tgStatus?.configured
              ? 'Telegram bot ulangan. Quyidagi kodni botga /link bilan yuboring.'
              : 'Telegram bot tokeni (TELEGRAM_BOT_TOKEN) serverda hali sozlanmagan. Kod yaratib qo‘yishingiz mumkin — bot ulangach sinxronlanadi.'}
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={makeTelegramCode}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" />
              Ulash kodi olish
            </button>
            {tgStatus?.account?.linkCode && (
              <span className="font-mono text-sm font-semibold text-slate-900">{tgStatus.account.linkCode}</span>
            )}
          </div>
        </div>

        <form onSubmit={sendTicket} className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
          <h2 className="font-display text-base font-semibold text-slate-900">Yordam markazi</h2>
          <input
            value={ticketSubject}
            onChange={(e) => setTicketSubject(e.target.value)}
            placeholder="Mavzu"
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#2563EB] focus:outline-none"
          />
          <textarea
            rows={3}
            value={ticketMessage}
            onChange={(e) => setTicketMessage(e.target.value)}
            placeholder="Savolingiz yoki taklifingiz..."
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#2563EB] focus:outline-none"
          />
          <button
            type="submit"
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer"
          >
            Yuborish
          </button>
        </form>
      </div>
    </AppShell>
  );
}

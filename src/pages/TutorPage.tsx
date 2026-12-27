import { useEffect, useState, useRef } from 'react';
import { Send, Plus, ThumbsUp, ThumbsDown, Image as ImageIcon, Trash2 } from 'lucide-react';
import { AppShell } from '../components/AppShell.tsx';
import { MathMarkdown } from '../components/MathMarkdown.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useRouter } from '../context/RouterContext.tsx';
import { authFetch } from '../lib/firebase.ts';

interface ConversationSummary {
  id: string;
  title: string;
  mode: string;
  subjectNameUz: string | null;
  subjectNameRu: string | null;
  updatedAt: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  feedback?: 'up' | 'down' | null;
}

interface SubjectOpt {
  id: string;
  nameUz: string;
  nameRu: string;
}

const MODES = [
  { id: 'explain', uz: 'Tushuntirish', ru: 'Объяснить' },
  { id: 'solve', uz: 'Bosqichli yechim', ru: 'Пошагово' },
  { id: 'examples', uz: 'Misollar', ru: 'Примеры' },
  { id: 'practice', uz: 'Mashq tuzish', ru: 'Практика' },
  { id: 'mistakes', uz: 'Xatoni tahlil', ru: 'Разбор ошибки' },
  { id: 'exam', uz: 'Imtihon', ru: 'Экзамен' },
  { id: 'summary', uz: 'Konspekt', ru: 'Конспект' },
];

export function TutorPage({ initialConversationId }: { initialConversationId?: string }) {
  const { plan, usage, refreshProfile, lang, t, toast } = useAuth();
  const { navigate } = useRouter();

  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [subjects, setSubjects] = useState<SubjectOpt[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(initialConversationId ?? null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [subjectId, setSubjectId] = useState<string>('');
  const [mode, setMode] = useState<string>('explain');
  const [input, setInput] = useState('');
  const [imageData, setImageData] = useState<{ base64: string; mime: string; name: string } | null>(null);
  const [streaming, setStreaming] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const loadSidebar = async () => {
    try {
      const [convRes, subRes] = await Promise.all([
        authFetch('/api/tutor/conversations'),
        fetch('/api/subjects'),
      ]);
      if (convRes.ok) {
        const d = await convRes.json();
        setConversations(d.conversations || []);
      }
      if (subRes.ok) {
        const s = await subRes.json();
        setSubjects(s.subjects || []);
      }
    } catch {
      // Ignore silent sidebar refresh error
    }
  };

  useEffect(() => {
    loadSidebar();
  }, []);

  useEffect(() => {
    if (initialConversationId) {
      loadConversation(initialConversationId);
    }
  }, [initialConversationId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streaming]);

  const loadConversation = async (id: string) => {
    setErrorMsg('');
    try {
      const res = await authFetch(`/api/tutor/conversations/${id}`);
      if (!res.ok) throw new Error('Suhbat topilmadi.');
      const data = await res.json();
      setActiveConvId(id);
      setMode(data.conversation.mode || 'explain');
      setSubjectId(data.conversation.subjectId || '');
      setMessages(data.messages || []);
      navigate(`/tutor/${id}`, true);
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : t('errorGeneric'));
    }
  };

  const startNewChat = () => {
    setActiveConvId(null);
    setMessages([]);
    setErrorMsg('');
    navigate('/tutor', true);
  };

  const deleteConversation = async (id: string) => {
    try {
      const res = await authFetch(`/api/tutor/conversations/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Delete failed');
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (activeConvId === id) startNewChat();
    } catch {
      toast(t('errorGeneric'), 'error');
    }
  };

  const sendFeedback = async (messageId: string, feedback: 'up' | 'down') => {
    if (messageId.startsWith('temp-')) return;
    try {
      await authFetch(`/api/tutor/messages/${messageId}/feedback`, {
        method: 'POST',
        body: JSON.stringify({ feedback }),
      });
      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, feedback } : m)),
      );
      toast('Fikringiz uchun rahmat!', 'success');
    } catch {
      toast(t('errorGeneric'), 'error');
    }
  };

  const handleImagePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      toast('Faqat PNG, JPG yoki WebP rasm yuklang.', 'error');
      return;
    }
    if (file.size > 3_000_000) {
      toast('Rasm hajmi 3 MB dan oshmasligi kerak.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setImageData({ base64: String(reader.result), mime: file.type, name: file.name });
    };
    reader.readAsDataURL(file);
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const prompt = input.trim();
    if (!prompt || streaming) return;

    setErrorMsg('');
    setStreaming(true);
    setInput('');

    const tempUserId = `temp-u-${Date.now()}`;
    const tempAsstId = `temp-a-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      { id: tempUserId, role: 'user', content: prompt },
      { id: tempAsstId, role: 'assistant', content: '' },
    ]);

    try {
      const urlParams = new URLSearchParams(window.location.search);
      const topicId = urlParams.get('topicId');

      const res = await authFetch('/api/tutor/message', {
        method: 'POST',
        body: JSON.stringify({
          conversationId: activeConvId,
          subjectId: subjectId || null,
          topicId: topicId || null,
          mode,
          message: prompt,
          imageBase64: imageData?.base64 ?? null,
          imageMimeType: imageData?.mime ?? null,
        }),
      });
      setImageData(null);

      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || t('errorGeneric'));
      }

      const reader = res.body?.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let currentEvent = '';

      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';
          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (line.startsWith('event:')) {
              currentEvent = line.slice(6).trim();
            } else if (line.startsWith('data:')) {
              const payload = JSON.parse(line.slice(5).trim());
              if (currentEvent === 'meta' && payload.conversationId) {
                setActiveConvId(payload.conversationId);
              } else if (currentEvent === 'delta' && payload.text) {
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === tempAsstId ? { ...m, content: m.content + payload.text } : m,
                  ),
                );
              } else if (currentEvent === 'done') {
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === tempAsstId ? { ...m, id: payload.messageId || m.id } : m,
                  ),
                );
                if (payload.xpEarned) {
                  toast(`+${payload.xpEarned} XP`, 'success');
                }
              } else if (currentEvent === 'error') {
                throw new Error(payload.error || t('errorGeneric'));
              }
            }
          }
        }
      }

      await Promise.all([loadSidebar(), refreshProfile()]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : t('errorGeneric');
      setErrorMsg(msg);
      setMessages((prev) => prev.filter((m) => m.id !== tempAsstId || m.content.length > 0));
    } finally {
      setStreaming(false);
    }
  };

  return (
    <AppShell
      title="BILIM AI Ustoz"
      breadcrumb={
        plan && usage
          ? `${t('aiQuotaLabel')}: ${usage.aiUsedToday}/${plan.aiQuotaPerDay}`
          : undefined
      }
      headerAction={
        <button
          type="button"
          onClick={startNewChat}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          {t('newChat')}
        </button>
      }
    >
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Conversation History */}
        <aside className="hidden rounded-xl border border-slate-200 bg-white p-4 lg:col-span-3 lg:flex lg:max-h-[72vh] lg:flex-col">
          <div className="mb-3 text-xs font-semibold text-slate-500">Suhbatlar tarixi</div>
          <div className="flex-1 overflow-y-auto space-y-1">
            {conversations.length === 0 ? (
              <p className="text-xs text-slate-500">Birinchi savolingizni bering.</p>
            ) : (
              conversations.map((c) => (
                <div
                  key={c.id}
                  className={`group flex items-center justify-between rounded-lg px-2.5 py-2 text-xs ${
                    activeConvId === c.id ? 'bg-blue-50 text-[#2563EB]' : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => loadConversation(c.id)}
                    className="min-w-0 flex-1 truncate text-left font-medium cursor-pointer"
                  >
                    {c.title}
                  </button>
                  <button
                    type="button"
                    aria-label="Delete conversation"
                    onClick={() => deleteConversation(c.id)}
                    className="ml-1 hidden shrink-0 text-slate-400 hover:text-red-600 group-hover:block cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </aside>

        {/* Chat Workspace */}
        <section className="flex min-h-[68vh] flex-col rounded-xl border border-slate-200 bg-white lg:col-span-9">
          {/* Toolbar: Subject & Teaching Mode */}
          <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 px-4 py-3">
            <select
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-[#2563EB] focus:outline-none"
            >
              <option value="">Umumiy fan</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {lang === 'ru' ? s.nameRu : s.nameUz}
                </option>
              ))}
            </select>

            <div className="flex flex-wrap gap-1">
              {MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMode(m.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    mode === m.id
                      ? 'bg-[#2563EB] text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {lang === 'ru' ? m.ru : m.uz}
                </button>
              ))}
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto px-4 py-6 md:px-6 space-y-5">
            {messages.length === 0 && (
              <div className="mx-auto max-w-lg py-10 text-center">
                <h2 className="font-display text-lg font-semibold text-slate-900">
                  Salom! Men BILIM AI Ustozman.
                </h2>
                <p className="mt-2 text-sm text-slate-600">
                  Istalgan maktab mavzusi yoki masalasini yozing. Men tayyor javob berish o‘rniga bosqichma-bosqich tushuntiraman.
                </p>
                <div className="mt-6 grid gap-2 text-left sm:grid-cols-2">
                  {[
                    'Kvadrat tenglamada diskriminant formulasini tushuntiring',
                    'Ikkilik sanoq sistemasida 25 soni qanday yoziladi?',
                    'Present Perfect va Past Simple farqi nima?',
                    'Om qonuni bo‘yicha 2 ta oddiy masala bering',
                  ].map((sample) => (
                    <button
                      key={sample}
                      type="button"
                      onClick={() => setInput(sample)}
                      className="rounded-lg border border-slate-200 p-3 text-xs text-slate-700 hover:border-slate-300 hover:bg-slate-50 text-left cursor-pointer"
                    >
                      {sample}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-xl px-4 py-3 ${
                    msg.role === 'user'
                      ? 'bg-[#2563EB] text-white text-sm'
                      : 'border border-slate-200 bg-slate-50 text-slate-900'
                  }`}
                >
                  {msg.role === 'user' ? (
                    <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                  ) : msg.content ? (
                    <MathMarkdown content={msg.content} />
                  ) : (
                    <span className="text-sm text-slate-500">Javob tayyorlanmoqda...</span>
                  )}

                  {msg.role === 'assistant' && msg.content && !msg.id.startsWith('temp-') && (
                    <div className="mt-3 flex items-center gap-2 border-t border-slate-200 pt-2">
                      <button
                        type="button"
                        onClick={() => sendFeedback(msg.id, 'up')}
                        aria-label="Helpful"
                        className={`rounded p-1 hover:bg-slate-200 cursor-pointer ${
                          msg.feedback === 'up' ? 'text-emerald-600' : 'text-slate-400'
                        }`}
                      >
                        <ThumbsUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => sendFeedback(msg.id, 'down')}
                        aria-label="Needs improvement"
                        className={`rounded p-1 hover:bg-slate-200 cursor-pointer ${
                          msg.feedback === 'down' ? 'text-red-600' : 'text-slate-400'
                        }`}
                      >
                        <ThumbsDown className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
            <div ref={bottomRef} />
          </div>

          {errorMsg && (
            <div className="mx-4 mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {errorMsg}
            </div>
          )}

          {/* Composer */}
          <form onSubmit={handleSend} className="border-t border-slate-200 p-3 md:p-4">
            {imageData && (
              <div className="mb-2 flex items-center justify-between rounded-lg bg-slate-100 px-3 py-1.5 text-xs text-slate-700">
                <span className="truncate">{imageData.name}</span>
                <button type="button" onClick={() => setImageData(null)} className="text-red-600 cursor-pointer">
                  Olib tashlash
                </button>
              </div>
            )}
            <div className="flex items-end gap-2">
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={handleImagePick}
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                aria-label="Attach image"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                <ImageIcon className="h-4 w-4" />
              </button>
              <textarea
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSend(e);
                  }
                }}
                placeholder={t('typeQuestion')}
                className="max-h-32 flex-1 resize-none rounded-lg border border-slate-200 px-3 py-2.5 text-sm focus:border-[#2563EB] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!input.trim() || streaming}
                className="flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-[#2563EB] px-4 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
              >
                <Send className="h-4 w-4" />
                <span className="hidden sm:inline">{t('sendMessage')}</span>
              </button>
            </div>
          </form>
        </section>
      </div>
    </AppShell>
  );
}

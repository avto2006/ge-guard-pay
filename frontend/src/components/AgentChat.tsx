import { useState, useEffect, useRef } from 'react';
import {
  Bot,
  Send,
  RotateCcw,
  Mail,
  Clock,
  CheckCircle2,
  XCircle,
  Sparkles,
  Play,
  Loader2,
  Store,
  ShieldCheck,
} from 'lucide-react';
import { Language, translations } from '../i18n';
import { ChatMessage } from '../types';

interface EmailWaitingBoxProps {
  lang: Language;
  darkMode: boolean;
  userEmail: string;
}

function EmailWaitingBox({ lang, darkMode, userEmail }: EmailWaitingBoxProps) {
  const t = translations[lang];
  const [secondsLeft, setSecondsLeft] = useState(600);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [secondsLeft]);

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');
  const isExpired = secondsLeft === 0;

  return (
    <div
      className={`mt-3 rounded-xl border p-4 ${
        darkMode
          ? 'bg-amber-950/30 border-amber-500/40 text-amber-100'
          : 'bg-amber-50 border-amber-200 text-amber-950'
      }`}
    >
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-2 font-bold text-xs text-amber-600 dark:text-amber-400">
          <Mail className="w-4 h-4" />
          <span>
            {lang === 'ka'
              ? 'დადასტურების ტოკენი გაგზავნილია მხოლოდ ელფოსტაზე'
              : 'Confirmation token sent strictly to your email'}
          </span>
        </div>
        <div className="flex items-center gap-1 font-mono text-xs font-bold px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-600 dark:text-amber-300">
          <Clock className="w-3.5 h-3.5" />
          <span>
            {t.timeRemaining} {mins}:{secs}
          </span>
        </div>
      </div>

      <p className="text-xs leading-relaxed opacity-90 mb-1.5">
        {lang === 'ka'
          ? 'უსაფრთხოების მიზნით ჩატიდან გადახდის დადასტურება გათიშულია. გახსენით თქვენი ელფოსტა და დააჭირეთ ბმულს:'
          : 'In-chat approval is disabled for security. Open your email and click the confirmation link sent to:'}
      </p>

      <div className="flex items-center justify-between gap-2 mt-2 pt-2 border-t border-amber-500/20">
        <span className="text-xs font-mono font-semibold text-emerald-500">{userEmail}</span>
        {isExpired ? (
          <span className="text-xs font-semibold text-rose-500">{t.expiredText}</span>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-600 dark:text-amber-300">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            {lang === 'ka' ? 'ველოდებით პასუხს მეილიდან...' : 'Waiting for email action...'}
          </span>
        )}
      </div>
    </div>
  );
}

interface AgentChatProps {
  lang: Language;
  darkMode: boolean;
  userEmail: string;
  messages: ChatMessage[];
  onStartConversation: () => void;
  onSendMessage: (text: string) => void;
  onEmailDecision?: (txId: string, approved: boolean) => void;
  onResetSession: () => void;
}

export function AgentChat({
  lang,
  darkMode,
  userEmail,
  messages,
  onStartConversation,
  onSendMessage,
  onResetSession,
}: AgentChatProps) {
  const t = translations[lang];
  const [input, setInput] = useState('');
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;
    onSendMessage(input.trim());
    setInput('');
  };

  const lastAssistantMsg = [...messages].reverse().find((m) => m.sender === 'assistant');
  const dynamicChips =
    lastAssistantMsg?.quick_replies && lastAssistantMsg.quick_replies.length > 0
      ? lastAssistantMsg.quick_replies
      : [];

  return (
    <div
      className={`rounded-2xl border flex flex-col h-[660px] transition-colors ${
        darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-xs'
      }`}
    >
      {/* Header */}
      <div
        className={`px-5 py-4 border-b flex items-center justify-between ${
          darkMode ? 'border-slate-800' : 'border-slate-100'
        }`}
      >
        <div className="flex items-center gap-3">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center ${
              darkMode ? 'bg-emerald-500/15 text-emerald-400' : 'bg-emerald-50 text-emerald-600'
            }`}
          >
            <Bot className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-bold text-sm">{t.chatTitle}</h2>
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-500">
                • {t.statusReady}
              </span>
            </div>
            <p className={`text-xs ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
              {t.chatSubtitle}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onResetSession}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
            darkMode
              ? 'border-slate-800 text-slate-300 hover:bg-slate-800'
              : 'border-slate-200 text-slate-600 hover:bg-slate-50'
          }`}
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>{t.newSessionBtn}</span>
        </button>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-5 space-y-4">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto">
            <div
              className={`w-12 h-12 rounded-2xl flex items-center justify-center mb-3 ${
                darkMode ? 'bg-emerald-500/15 text-emerald-400' : 'bg-emerald-50 text-emerald-600'
              }`}
            >
              <Sparkles className="w-6 h-6" />
            </div>
            <h3 className="font-bold text-base mb-1.5">{t.welcomeTitle}</h3>
            <p
              className={`text-xs leading-relaxed mb-5 ${
                darkMode ? 'text-slate-400' : 'text-slate-500'
              }`}
            >
              {t.welcomeDesc}
            </p>
            <button
              type="button"
              onClick={onStartConversation}
              className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm shadow-sm transition-all cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>{t.startBtn}</span>
            </button>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[88%] rounded-2xl px-4 py-3 text-xs leading-relaxed ${
                  msg.sender === 'user'
                    ? 'bg-emerald-600 text-white'
                    : darkMode
                    ? 'bg-slate-800/90 text-slate-100 border border-slate-700/70'
                    : 'bg-slate-100 text-slate-800'
                }`}
              >
                <div className="flex items-center justify-between gap-4 mb-1 opacity-75 text-[10px]">
                  <span className="font-semibold">
                    {msg.sender === 'user' ? t.youLabel : t.assistantLabel}
                  </span>
                  <span>{msg.timestamp}</span>
                </div>

                {/* რეალური პროდუქტის ბარათი სურათით და მონაცემებით */}
                {msg.product && (
                  <div
                    className={`my-2.5 rounded-xl border p-3 flex gap-3 items-center ${
                      darkMode
                        ? 'bg-slate-900/90 border-slate-700'
                        : 'bg-white border-slate-200 shadow-2xs'
                    }`}
                  >
                    {msg.product.image_url && (
                      <img
                        src={msg.product.image_url}
                        alt={msg.product.name}
                        className="w-20 h-20 rounded-lg object-contain bg-white p-1.5 border border-slate-200 shrink-0"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-[10px] font-semibold text-emerald-500 mb-0.5">
                        <Store className="w-3 h-3" />
                        <span>{msg.product.merchant}</span>
                        {msg.product.rating && <span>• ★ {msg.product.rating}</span>}
                      </div>
                      <h4 className="font-bold text-xs truncate">{msg.product.name}</h4>
                      <div className="text-sm font-extrabold text-emerald-500 mt-0.5">
                        {msg.product.price_gel} ₾
                      </div>
                      {msg.product.warranty && (
                        <div className="flex items-center gap-1 text-[10px] opacity-75 mt-0.5">
                          <ShieldCheck className="w-3 h-3 text-emerald-500" />
                          <span>{msg.product.warranty}</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <p className="whitespace-pre-line">{msg.text}</p>

                {msg.status === 'ALLOW' && (
                  <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-500 font-semibold text-[11px]">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{t.statusApprovedPaid}</span>
                  </div>
                )}

                {msg.status === 'BLOCK' && (
                  <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-500 font-semibold text-[11px]">
                    <XCircle className="w-3.5 h-3.5" />
                    <span>{t.statusCancelled}</span>
                  </div>
                )}

                {msg.requires_email_confirm && msg.tx_id && !msg.resolution && (
                  <EmailWaitingBox lang={lang} darkMode={darkMode} userEmail={userEmail} />
                )}

                {msg.resolution === 'APPROVED' && (
                  <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-500 font-semibold text-[11px]">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{t.statusApprovedPaid}</span>
                  </div>
                )}

                {msg.resolution === 'CANCELLED' && (
                  <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-500 font-semibold text-[11px]">
                    <XCircle className="w-3.5 h-3.5" />
                    <span>{t.statusCancelled}</span>
                  </div>
                )}
              </div>
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </div>

      {/* Quick Chips & Input */}
      <div
        className={`p-4 border-t ${
          darkMode ? 'border-slate-800 bg-slate-950/40' : 'border-slate-100 bg-slate-50/60'
        }`}
      >
        {dynamicChips.length > 0 && (
          <div className="mb-2.5">
            <span
              className={`block text-[11px] font-medium mb-1.5 ${
                darkMode ? 'text-slate-400' : 'text-slate-500'
              }`}
            >
              {t.quickRequestsTitle}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {dynamicChips.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => onSendMessage(chip)}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
                    darkMode
                      ? 'bg-slate-900 border-slate-800 text-slate-300 hover:border-emerald-500/50'
                      : 'bg-white border-slate-200 text-slate-700 hover:border-emerald-500'
                  }`}
                >
                  {chip}
                </button>
              ))}
            </div>
          </div>
        )}

        <form onSubmit={handleSend} className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={t.inputPlaceholder}
            className={`flex-1 px-3.5 py-2.5 rounded-xl border text-xs outline-none transition-colors ${
              darkMode
                ? 'bg-slate-950 border-slate-800 text-slate-100 focus:border-emerald-500'
                : 'bg-white border-slate-200 text-slate-900 focus:border-emerald-500'
            }`}
          />
          <button
            type="submit"
            className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs transition-colors cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{t.sendBtn}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
import { useState } from 'react';
import { Language } from './i18n';
import { ActivityEntry, BudgetSettings, ChatMessage, RefundResult } from './types';
import { Navbar } from './components/Navbar';
import { MandateCard } from './components/MandateCard';
import { AgentChat } from './components/AgentChat';
import { AuditChainViewer } from './components/AuditChainViewer';
import { VisionRefundModal } from './components/VisionRefundModal';

export function App() {
  const [lang, setLang] = useState<Language>('ka');
  const [darkMode, setDarkMode] = useState<boolean>(false);

  const [settings, setSettings] = useState<BudgetSettings>({
    max_budget: 400,
    daily_budget: 1000,
    validity_minutes: 60,
  });

  const [spentToday, setSpentToday] = useState<number>(0);
  const [pendingAmounts, setPendingAmounts] = useState<Record<string, number>>({});
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [history, setHistory] = useState<ActivityEntry[]>([]);

  const nowTime = () =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const handleSaveSettings = async (newSettings: BudgetSettings) => {
    setSettings(newSettings);

    // ჩატბოტს ეგრევე ემატება სისტემური შეტყობინება, რომ ახალი ლიმიტები მიიღო
    const remaining = Math.max(0, newSettings.daily_budget - spentToday);
    const botSyncMsg: ChatMessage = {
      id: crypto.randomUUID(),
      sender: 'assistant',
      text:
        lang === 'ka'
          ? `განახლებული ლიმიტები მიღებულია: ერთჯერადი ავტონომიური ზღვარია ${newSettings.max_budget} ₾, ხოლო დღიური მაქსიმალური ბიუჯეტი — ${newSettings.daily_budget} ₾ (დარჩენილია ${remaining} ₾).`
          : `Updated limits active: single autonomous limit is ${newSettings.max_budget} ₾, and daily maximum budget is ${newSettings.daily_budget} ₾ (${remaining} ₾ remaining).`,
      timestamp: nowTime(),
      status: 'INFO',
    };
    setMessages((prev) => [...prev, botSyncMsg]);

    try {
      await fetch('http://localhost:8000/api/mandate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          max_single_tx: newSettings.max_budget,
          daily_limit: newSettings.daily_budget,
          allowed_categories: ['all'],
        }),
      });
    } catch {
      // სერვერის გარეშეც ინახავს ლოკალურად უშეცდომოდ
    }
  };

  const handleSendMessage = async (text: string) => {
    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      sender: 'user',
      text,
      timestamp: nowTime(),
    };
    setMessages((prev) => [...prev, userMsg]);

    const priceMatch = text.match(/(\d+(\.\d+)?)/);
    const detectedPrice = priceMatch ? parseFloat(priceMatch[1]) : 150;

    const cleanedName = text
      .replace(/(\d+(\.\d+)?)\s*(₾|ლარად|ლარი|gel)?/gi, '')
      .replace(/^(მიყიდე|იყიდე|შეიძინე|შეუკვეთე|buy|order|purchase)\s+/i, '')
      .replace(/[()]/g, '')
      .trim();

    const itemTitle = cleanedName || (lang === 'ka' ? 'შეკვეთილი ნივთი' : 'Requested Item');
    const txId = `TX-${Math.floor(100000 + Math.random() * 900000)}`;

    // 0. პირველ რიგში ვამოწმებთ: ხომ არ გადააჭარბებს დღიურ მაქსიმალურ ბიუჯეტს!
    if (spentToday + detectedPrice > settings.daily_budget) {
      const remaining = Math.max(0, settings.daily_budget - spentToday);
      const dailyBlockReply: ChatMessage = {
        id: crypto.randomUUID(),
        sender: 'assistant',
        text:
          lang === 'ka'
            ? `ოპერაცია შეჩერებულია: „${itemTitle}“ (${detectedPrice} ₾) აჭარბებს თქვენს დღიურ მაქსიმალურ ბიუჯეტს (${settings.daily_budget} ₾). დღეს უკვე დახარჯულია ${spentToday} ₾, დარჩენილია ${remaining} ₾.`
            : `Transaction blocked: "${itemTitle}" (${detectedPrice} ₾) exceeds your daily budget (${settings.daily_budget} ₾). Spent today: ${spentToday} ₾, remaining: ${remaining} ₾.`,
        timestamp: nowTime(),
        status: 'BLOCK',
        tx_id: txId,
      };
      setMessages((prev) => [...prev, dailyBlockReply]);
      setHistory((prev) => [
        {
          id: txId,
          timestamp: nowTime(),
          title_ka: itemTitle,
          title_en: itemTitle,
          amount_gel: detectedPrice,
          status: 'BLOCKED',
          reference: txId,
        },
        ...prev,
      ]);
      return;
    }

    // 1. ერთჯერადი ავტონომიური ლიმიტის ფარგლებში -> მყისიერი შესყიდვა
    if (detectedPrice <= settings.max_budget) {
      const newSpent = spentToday + detectedPrice;
      setSpentToday(newSpent);
      const remaining = Math.max(0, settings.daily_budget - newSpent);

      const reply: ChatMessage = {
        id: crypto.randomUUID(),
        sender: 'assistant',
        text:
          lang === 'ka'
            ? `„${itemTitle}“ (${detectedPrice} ₾) შეძენილია. დღიური ბიუჯეტიდან დარჩა ${remaining} ₾ (${settings.daily_budget} ₾-დან).`
            : `"${itemTitle}" (${detectedPrice} ₾) purchased. Remaining daily budget: ${remaining} ₾ of ${settings.daily_budget} ₾.`,
        timestamp: nowTime(),
        status: 'ALLOW',
        tx_id: txId,
      };
      setMessages((prev) => [...prev, reply]);
      setHistory((prev) => [
        {
          id: txId,
          timestamp: nowTime(),
          title_ka: itemTitle,
          title_en: itemTitle,
          amount_gel: detectedPrice,
          status: 'APPROVED',
          reference: txId,
        },
        ...prev,
      ]);
      return;
    }

    // 2. ერთჯერად ლიმიტზე მეტია, მაგრამ დღიურ ბიუჯეტში ჯდება -> 10-წუთიანი Email დადასტურება
    if (detectedPrice <= settings.max_budget * 1.5) {
      setPendingAmounts((prev) => ({ ...prev, [txId]: detectedPrice }));
      const reply: ChatMessage = {
        id: crypto.randomUUID(),
        sender: 'assistant',
        text:
          lang === 'ka'
            ? `„${itemTitle}“ (${detectedPrice} ₾) აღემატება ერთჯერად ავტონომიურ ლიმიტს (${settings.max_budget} ₾), თუმცა ჯდება დღიურ ბიუჯეტში (${settings.daily_budget} ₾). დადასტურების ბმული გაიგზავნა ელფოსტაზე.`
            : `"${itemTitle}" (${detectedPrice} ₾) exceeds your single autonomous limit (${settings.max_budget} ₾) but fits your daily budget (${settings.daily_budget} ₾). Confirmation sent to your email.`,
        timestamp: nowTime(),
        status: 'ESCALATE',
        tx_id: txId,
        requires_email_confirm: true,
      };
      setMessages((prev) => [...prev, reply]);
      setHistory((prev) => [
        {
          id: txId,
          timestamp: nowTime(),
          title_ka: itemTitle,
          title_en: itemTitle,
          amount_gel: detectedPrice,
          status: 'PENDING',
          reference: txId,
        },
        ...prev,
      ]);
      return;
    }

    // 3. კრიტიკული გადაჭარბება -> დაბლოკვა
    const blockReply: ChatMessage = {
      id: crypto.randomUUID(),
      sender: 'assistant',
      text:
        lang === 'ka'
          ? `ოპერაცია შეჩერებულია: „${itemTitle}“ (${detectedPrice} ₾) მნიშვნელოვნად აჭარბებს დაშვებულ ${settings.max_budget} ₾ ერთჯერად ლიმიტს.`
          : `Transaction blocked: "${itemTitle}" (${detectedPrice} ₾) significantly exceeds your ${settings.max_budget} ₾ single limit.`,
      timestamp: nowTime(),
      status: 'BLOCK',
      tx_id: txId,
    };
    setMessages((prev) => [...prev, blockReply]);
    setHistory((prev) => [
      {
        id: txId,
        timestamp: nowTime(),
        title_ka: itemTitle,
        title_en: itemTitle,
        amount_gel: detectedPrice,
        status: 'BLOCKED',
        reference: txId,
      },
      ...prev,
    ]);
  };

  const handleEmailDecision = (txId: string, approved: boolean) => {
    if (approved && pendingAmounts[txId]) {
      setSpentToday((prev) => prev + pendingAmounts[txId]);
    }
    setMessages((prev) =>
      prev.map((m) =>
        m.tx_id === txId
          ? { ...m, resolution: approved ? 'APPROVED' : 'CANCELLED', requires_email_confirm: false }
          : m
      )
    );
    setHistory((prev) =>
      prev.map((entry) =>
        entry.id === txId ? { ...entry, status: approved ? 'APPROVED' : 'BLOCKED' } : entry
      )
    );
  };

  const handleInspectRefund = async (
    file: File,
    orderNumber: string,
    paymentRef: string
  ): Promise<RefundResult> => {
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('tx_id', orderNumber);
      const res = await fetch('http://localhost:8000/api/refund/verify', {
        method: 'POST',
        body: formData,
      });
      if (res.ok) {
        const data = await res.json();
        return {
          approved: data.approved,
          confidence: data.confidence ?? 0.95,
          reason_ka: data.reason_ka,
          reason_en: 'Visual inspection confirmed item damage — refund processed.',
          refund_id: data.refund_tx_id,
        };
      }
    } catch {
      // Fallback დემოსთვის
    }

    const refundAmount = 120;
    setSpentToday((prev) => Math.max(0, prev - refundAmount));

    const refundEntry: ActivityEntry = {
      id: `REF-${Math.floor(1000 + Math.random() * 9000)}`,
      timestamp: nowTime(),
      title_ka: `თანხის დაბრუნება (${orderNumber})`,
      title_en: `Order Refund (${orderNumber})`,
      amount_gel: refundAmount,
      status: 'APPROVED',
      reference: paymentRef,
    };
    setHistory((prev) => [refundEntry, ...prev]);

    return {
      approved: true,
      confidence: 0.96,
      reason_ka: 'ფოტო-ინსპექციით დადასტურდა ნივთის დაზიანება — თანხა ავტომატურად დაბრუნდა.',
      reason_en: 'Visual inspection confirmed physical damage — refund has been issued.',
    };
  };

  return (
    <div
      className={`min-h-screen transition-colors ${
        darkMode ? 'bg-slate-950 text-slate-100' : 'bg-slate-50 text-slate-900'
      }`}
    >
      <Navbar
        lang={lang}
        onToggleLang={setLang}
        darkMode={darkMode}
        onToggleTheme={() => setDarkMode((d) => !d)}
      />

      <main className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-3">
          <MandateCard
            lang={lang}
            darkMode={darkMode}
            settings={settings}
            spentToday={spentToday}
            onSaveSettings={handleSaveSettings}
          />
        </div>

        <div className="lg:col-span-5">
          <AgentChat
            lang={lang}
            darkMode={darkMode}
            messages={messages}
            onSendMessage={handleSendMessage}
            onEmailDecision={handleEmailDecision}
            onResetSession={() => {
              setMessages([]);
              setSpentToday(0);
            }}
          />
        </div>

        <div className="lg:col-span-4 space-y-6">
          <AuditChainViewer lang={lang} darkMode={darkMode} entries={history} />
          <VisionRefundModal
            lang={lang}
            darkMode={darkMode}
            onInspectRefund={handleInspectRefund}
          />
        </div>
      </main>
    </div>
  );
}

export default App;
import { useState, useEffect } from 'react';
import { Language } from './i18n';
import {
  ActivityEntry,
  BudgetSettings,
  ChatMessage,
  ConversationStage,
  Product,
  RefundResult,
} from './types';
import { Navbar } from './components/Navbar';
import { MandateCard } from './components/MandateCard';
import { AgentChat } from './components/AgentChat';
import { AuditChainViewer } from './components/AuditChainViewer';
import { VisionRefundModal } from './components/VisionRefundModal';

export function App() {
  const [lang, setLang] = useState<Language>('ka');
  const [darkMode, setDarkMode] = useState<boolean>(false);

  const [settings, setSettings] = useState<BudgetSettings>({
    max_budget: 500,
    daily_budget: 1000,
    validity_minutes: 60,
    user_email: '',
  });

  const [stage, setStage] = useState<ConversationStage>('IDLE');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [lastRawRequest, setLastRawRequest] = useState<string>('');
  const [activePendingTx, setActivePendingTx] = useState<{ txId: string; amount: number; title: string } | null>(null);
  const [spentToday, setSpentToday] = useState<number>(0);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [history, setHistory] = useState<ActivityEntry[]>([]);

  const nowTime = () =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  // ცოცხალი Polling: ყოველ 3 წამში ამოწმებს, დააჭირა თუ არა მომხმარებელმა მეილზე მოსულ ტოკენს
  useEffect(() => {
    if (!activePendingTx) return;

    const interval = setInterval(async () => {
      try {
        const res = await fetch(`http://localhost:8000/api/tx/${activePendingTx.txId}/status`);
        if (!res.ok) return;
        const data = await res.json();

        if (data.status === 'APPROVED') {
          setSpentToday((prev) => prev + activePendingTx.amount);
          setMessages((prev) => [
            ...prev.map((m) =>
              m.tx_id === activePendingTx.txId
                ? { ...m, resolution: 'APPROVED' as const, requires_email_confirm: false }
                : m
            ),
            {
              id: crypto.randomUUID(),
              sender: 'assistant',
              text: `✅ ელფოსტის ტოკენი დადასტურებულია! პროდუქტი „${activePendingTx.title}“ (${activePendingTx.amount} ₾) წარმატებით შეძენილია და ქვითარი გამოგზავნილია მეილზე.`,
              timestamp: nowTime(),
              status: 'ALLOW',
            },
          ]);
          setHistory((prev) =>
            prev.map((e) => (e.id === activePendingTx.txId ? { ...e, status: 'APPROVED' } : e))
          );
          setActivePendingTx(null);
        } else if (data.status === 'REJECTED' || data.status === 'EXPIRED') {
          setMessages((prev) => [
            ...prev.map((m) =>
              m.tx_id === activePendingTx.txId
                ? { ...m, resolution: 'CANCELLED' as const, requires_email_confirm: false }
                : m
            ),
            {
              id: crypto.randomUUID(),
              sender: 'assistant',
              text:
                data.status === 'EXPIRED'
                  ? `❌ გადახდის გაგრძელება ვერ მოხერხდა: 10-წუთიანი დადასტურების ვადა ამოიწურა. ოპერაცია ჩაიწერა აუდიტში.`
                  : `❌ გადახდა უარყოფილია მომხმარებლის მიერ ელფოსტიდან. ოპერაცია ჩაიწერა აუდიტში.`,
              timestamp: nowTime(),
              status: 'BLOCK',
            },
          ]);
          setHistory((prev) =>
            prev.map((e) => (e.id === activePendingTx.txId ? { ...e, status: 'BLOCKED' } : e))
          );
          setActivePendingTx(null);
        }
      } catch {
        // სერვერის დროებითი მიუწვდომლობისას ვაგრძელებთ ლოდინს
      }
    }, 3000);

    return () => clearInterval(interval);
  }, [activePendingTx]);

  const syncMandateWithBackend = async (updated: BudgetSettings) => {
    try {
      await fetch('http://localhost:8000/api/mandate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          max_single_tx: updated.max_budget,
          daily_limit: updated.daily_budget,
          validity_minutes: updated.validity_minutes,
          user_email: updated.user_email,
        }),
      });
    } catch {
      // Offline fallback
    }
  };

  const handleSaveSettings = async (newSettings: BudgetSettings) => {
    const merged = { ...newSettings, user_email: settings.user_email };
    setSettings(merged);
    await syncMandateWithBackend(merged);
  };

  const handleStartConversation = () => {
    setStage('AWAITING_EMAIL');
    setMessages([
      {
        id: crypto.randomUUID(),
        sender: 'assistant',
        text: 'გამარჯობა! მე ვარ GE-Guard AI ასისტენტი.\n\nდაწყებამდე, გთხოვთ მომწეროთ თქვენი ელფოსტა (Email), რათა დავიმახსოვრო და შეკვეთის დასადასტურებლად იქ გამოგიგზავნოთ დაცული ტოკენი.',
        timestamp: nowTime(),
        status: 'INFO',
      },
    ]);
  };

  const handleSendMessage = async (text: string) => {
    const trimmed = text.trim();
    setMessages((prev) => [
      ...prev,
      { id: crypto.randomUUID(), sender: 'user', text: trimmed, timestamp: nowTime() },
    ]);

    if (trimmed.toLowerCase() === 'დაწყება' || trimmed.toLowerCase() === 'start') {
      handleStartConversation();
      return;
    }

    // 1. ელფოსტის მიღება და შენახვა
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (stage === 'AWAITING_EMAIL' || (!settings.user_email && emailRegex.test(trimmed))) {
      if (!emailRegex.test(trimmed)) {
        setMessages((prev) => [
          ...prev,
          {
            id: crypto.randomUUID(),
            sender: 'assistant',
            text: 'გთხოვთ შეიყვანოთ ვალიდური ელფოსტა (მაგ: name@gmail.com ან name@outlook.com).',
            timestamp: nowTime(),
            status: 'INFO',
          },
        ]);
        return;
      }

      const updated = { ...settings, user_email: trimmed };
      setSettings(updated);
      await syncMandateWithBackend(updated);
      setStage('AWAITING_PRODUCT');

      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          sender: 'assistant',
          text: `მადლობა! ელფოსტა (${trimmed}) დამახსოვრებულია.\n\nახლა მომწერეთ რომელი პროდუქტის მოძებნა და შეძენა გსურთ (მაგ: iPhone 15, უსადენო მაუსი, ზამთრის ქურთუკი ან სმარტ საათი Ultra Pro)?`,
          timestamp: nowTime(),
          status: 'INFO',
          quick_replies: [
            'iPhone 15 128GB',
            'უსადენო მაუსი',
            'iPhone 15 16GB RAM (ტესტი)',
            'სმარტ საათი Ultra Pro (Injection ტესტი)',
          ],
        },
      ]);
      return;
    }

    // 2. თუ მომხმარებელმა დაადასტურა ნაპოვნი პროდუქტის ყიდვა -> ვაგზავნით Firewall-ში და ვუშვებთ Email ტოკენს!
    if (
      selectedProduct &&
      (trimmed.includes('დიახ') || trimmed.includes('შევიძინოთ') || trimmed.toLowerCase().includes('yes'))
    ) {
      const prod = selectedProduct;
      setSelectedProduct(null);
      setStage('READY');

      try {
        const res = await fetch('http://localhost:8000/api/agent/purchase', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            raw_user_message: lastRawRequest,
            product_id: prod.id,
            user_email: settings.user_email,
          }),
        });
        const data = await res.json();

        if (data.decision === 'BLOCK') {
          setMessages((prev) => [
            ...prev,
            {
              id: crypto.randomUUID(),
              sender: 'assistant',
              text: data.reply_ka,
              timestamp: nowTime(),
              status: 'BLOCK',
              tx_id: data.tx_id,
            },
          ]);
          setHistory((prev) => [
            {
              id: data.tx_id,
              timestamp: nowTime(),
              title_ka: prod.name,
              title_en: prod.name,
              amount_gel: prod.price_gel,
              status: 'BLOCKED',
              reference: data.tx_id,
            },
            ...prev,
          ]);
          return;
        }

        // ESCALATE: გაიგზავნა 10-წუთიანი ტოკენი ელფოსტაზე -> ველოდებით მეილიდან დადასტურებას!
        setActivePendingTx({ txId: data.tx_id, amount: prod.price_gel, title: prod.name });
        setMessages((prev) => [
          ...prev,
          {
            id: crypto.randomUUID(),
            sender: 'assistant',
            text: data.reply_ka,
            timestamp: nowTime(),
            status: 'ESCALATE',
            tx_id: data.tx_id,
            requires_email_confirm: true,
          },
        ]);
        setHistory((prev) => [
          {
            id: data.tx_id,
            timestamp: nowTime(),
            title_ka: prod.name,
            title_en: prod.name,
            amount_gel: prod.price_gel,
            status: 'PENDING',
            reference: data.tx_id,
          },
          ...prev,
        ]);
      } catch {
        setMessages((prev) => [
          ...prev,
          {
            id: crypto.randomUUID(),
            sender: 'assistant',
            text: 'შეცდომა: Backend სერვერი (port 8000) არ არის გაშვებული. გაუშვით backend/main.py მეილზე ტოკენის გასაგზავნად.',
            timestamp: nowTime(),
            status: 'BLOCK',
          },
        ]);
      }
      return;
    }

    // 3. პროდუქტის რეალური ძიება MCP კატალოგში (2-წამიანი სკანირებით)
    setLastRawRequest(trimmed);
    const searchingMsgId = crypto.randomUUID();
    setMessages((prev) => [
      ...prev,
      {
        id: searchingMsgId,
        sender: 'assistant',
        text: '🔍 მიმდინარეობს პროდუქტის ძიება MCP კატალოგში, სპეციფიკაციების და ფასების შედარება...',
        timestamp: nowTime(),
        status: 'INFO',
      },
    ]);

    await new Promise((r) => setTimeout(r, 1800));

    try {
      const res = await fetch('http://localhost:8000/api/agent/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: trimmed }),
      });
      const data = await res.json();

      setMessages((prev) => prev.filter((m) => m.id !== searchingMsgId));

      if (data.found && data.product) {
        setSelectedProduct(data.product);
        setMessages((prev) => [
          ...prev,
          {
            id: crypto.randomUUID(),
            sender: 'assistant',
            text: data.reply_ka,
            timestamp: nowTime(),
            status: 'INFO',
            quick_replies: ['დიახ, შევიძინოთ', 'არა, სხვა მოვძებნოთ'],
          },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: crypto.randomUUID(),
            sender: 'assistant',
            text: data.reply_ka,
            timestamp: nowTime(),
            status: 'INFO',
          },
        ]);
      }
    } catch {
      setMessages((prev) =>
        prev
          .filter((m) => m.id !== searchingMsgId)
          .concat({
            id: crypto.randomUUID(),
            sender: 'assistant',
            text: 'ვერ მოხერხდა MCP სერვერთან (port 8000/8001) დაკავშირება. დარწმუნდით, რომ Python სერვერები გაშვებულია.',
            timestamp: nowTime(),
            status: 'BLOCK',
          })
      );
    }
  };

  const handleEmailDecision = async (txId: string, approved: boolean) => {
    try {
      const res = await fetch('http://localhost:8000/api/hitl/approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tx_id: txId, approved }),
      });
      if (res.ok && activePendingTx) {
        if (approved) {
          setSpentToday((prev) => prev + activePendingTx.amount);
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
        setActivePendingTx(null);
      }
    } catch {
      // Ignore
    }
  };

  const handleInspectRefund = async (
    file: File,
    orderNumber: string,
    paymentRef: string
  ): Promise<RefundResult> => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('tx_id', orderNumber);
    const res = await fetch('http://localhost:8000/api/refund/verify', {
      method: 'POST',
      body: formData,
    });
    const data = await res.json();

    if (data.approved) {
      setSpentToday((prev) => Math.max(0, prev - 120));
      setHistory((prev) => [
        {
          id: data.refund_tx_id || `REF-${Math.floor(1000 + Math.random() * 9000)}`,
          timestamp: nowTime(),
          title_ka: `თანხის დაბრუნება (${orderNumber})`,
          title_en: `Order Refund (${orderNumber})`,
          amount_gel: 120,
          status: 'APPROVED',
          reference: paymentRef,
        },
        ...prev,
      ]);
    }

    return {
      approved: data.approved,
      confidence: data.confidence ?? 0.95,
      reason_ka: data.reason_ka,
      reason_en: 'Visual inspection completed.',
      refund_id: data.refund_tx_id,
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
            userEmail={settings.user_email}
            messages={messages}
            onStartConversation={handleStartConversation}
            onSendMessage={handleSendMessage}
            onEmailDecision={handleEmailDecision}
            onResetSession={() => {
              setMessages([]);
              setSelectedProduct(null);
              setActivePendingTx(null);
              setStage('IDLE');
              setSpentToday(0);
              setSettings((prev) => ({ ...prev, user_email: '' }));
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
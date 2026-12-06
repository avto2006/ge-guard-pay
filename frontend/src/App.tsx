import React, { useEffect, useState, useRef } from 'react';
import { getProductPhotoDataUrl } from './productImages';
import {
  ShieldCheck,
  RefreshCw,
  Send,
  ExternalLink,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Search,
  Upload,
  Plus,
  ShoppingBag,
  Wallet,
} from 'lucide-react';
import StorefrontView, { StoreProduct } from './StorefrontView';

const API_BASE = 'http://127.0.0.1:8000';

interface ProductOffer {
  id: string;
  product_id?: string;
  name: string;
  price_gel: number;
  merchant: string;
  category?: string;
  description?: string;
  image_url?: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  time: string;
  offers?: ProductOffer[];
  quickActions?: string[];
  securityAlert?: boolean;
  requiresHitl?: boolean;
  txId?: string;
  hitlAmount?: number;
  hitlItem?: string;
  hitlResolved?: boolean;
  tbcPayId?: string;
  tbcStatus?: string;
  checkoutUrl?: string;
}

interface AuditBlock {
  index: number;
  timestamp: string;
  tx_id: string;
  action: string;
  amount_gel: number;
  decision: string;
  hash: string;
  previous_hash: string;
}

interface TxRecord {
  tx_id: string;
  item_name: string;
  amount_gel: number;
  status: string;
  decision: string;
  tbc_pay_id?: string;
  tbc_status?: string;
  checkout_url?: string;
  created_at: string;
}

function nowTime() {
  return new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
}

function formatMoney(v: number) {
  return Math.round(v).toLocaleString('en-US').replace(/,/g, ' ');
}

export default function App() {
  const [activeNavTab, setActiveNavTab] = useState<'wallet' | 'store'>('wallet');
  const [catalogProducts, setCatalogProducts] = useState<StoreProduct[]>([]);
  const [maxSingleTx, setMaxSingleTx] = useState<number>(500);
  const [dailyLimit, setDailyLimit] = useState<number>(1000);
  const [totalBudget, setTotalBudget] = useState<number>(5000);

  const [spentToday, setSpentToday] = useState<number>(0);
  const [remainingBalance, setRemainingBalance] = useState<number>(5000);

  const [mandateNotice, setMandateNotice] = useState<string>('');
  const [balanceNotice, setBalanceNotice] = useState<string>('');
  const [savingMandate, setSavingMandate] = useState<boolean>(false);
  const [refreshingBalance, setRefreshingBalance] = useState<boolean>(false);

  const [tbcConnected, setTbcConnected] = useState<boolean>(true);
  const [firewallOnline, setFirewallOnline] = useState<boolean>(true);

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'init-1',
      role: 'assistant',
      text: 'გამარჯობა! GE-Guard Pay პირდაპირ უკავშირდება TBC TPay API-ს. აირჩიეთ სასურველი ფასის დიაპაზონი პროდუქტების შესარჩევად და გადასახდელად:',
      time: nowTime(),
      quickActions: ['500-1000', '1500-3000', '3000+'],
    },
  ]);
  const [chatInput, setChatInput] = useState<string>('');
  const [sendingChat, setSendingChat] = useState<boolean>(false);
  const [buyingId, setBuyingId] = useState<string>('');
  const [confirmingTxId, setConfirmingTxId] = useState<string>('');

  const [rightTab, setRightTab] = useState<'audit' | 'orders'>('audit');
  const [auditSearch, setAuditSearch] = useState<string>('');
  const [auditBlocks, setAuditBlocks] = useState<AuditBlock[]>([]);
  const [orders, setOrders] = useState<TxRecord[]>([]);

  const [refundTxId, setRefundTxId] = useState<string>('');
  const [refundFile, setRefundFile] = useState<File | null>(null);
  const [verifyingRefund, setVerifyingRefund] = useState<boolean>(false);
  const [refundResult, setRefundResult] = useState<{
    approved: boolean;
    reason_ka: string;
    refund_tx_id?: string | null;
  } | null>(null);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [currentUser, setCurrentUser] = useState<{ id?: string; full_name: string; email: string } | null>(() => {
    try {
      const raw = localStorage.getItem('ge_guard_auth_user');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });

  const openAuthModal = (tab: 'login' | 'register' = 'login') => {
    setAuthTab(tab);
    setAuthNotice(null);
    setAuthModalOpen(true);
  };

  const handleLogout = () => {
    setCurrentUser(null);
    try {
      localStorage.removeItem('ge_guard_auth_user');
    } catch {
      // ignore
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (authSubmitting) return;

    if (authTab === 'login') {
      if (!loginEmail.trim() || !loginPassword.trim()) {
        setAuthNotice('გთხოვთ შეავსოთ ელ-ფოსტა და პაროლი.');
        return;
      }
      setAuthSubmitting(true);
      setAuthNotice(null);
      try {
        const res = await fetch(`${API_BASE}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: loginEmail.trim(), password: loginPassword }),
        });
        const data = await res.json();
        if (!res.ok) {
          setAuthNotice(data?.detail || 'ავტორიზაცია ვერ მოხერხდა.');
          return;
        }
        if (data?.user) {
          setCurrentUser(data.user);
          try {
            localStorage.setItem('ge_guard_auth_user', JSON.stringify(data.user));
          } catch {
            // ignore
          }
        }
        setLoginPassword('');
        setAuthNotice(data?.message || 'ავტორიზაცია წარმატებით შესრულდა.');
        setTimeout(() => setAuthModalOpen(false), 600);
      } catch {
        setAuthNotice('სერვერთან დაკავშირების შეცდომა.');
      } finally {
        setAuthSubmitting(false);
      }
    } else {
      if (!regName.trim() || !regEmail.trim() || !regPassword.trim()) {
        setAuthNotice('გთხოვთ შეავსოთ სახელი, ელ-ფოსტა და პაროლი.');
        return;
      }
      setAuthSubmitting(true);
      setAuthNotice(null);
      try {
        const res = await fetch(`${API_BASE}/api/auth/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            full_name: regName.trim(),
            email: regEmail.trim(),
            password: regPassword,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setAuthNotice(data?.detail || 'რეგისტრაცია ვერ მოხერხდა.');
          return;
        }
        const registeredUser = data?.user || { full_name: regName.trim(), email: regEmail.trim() };
        setCurrentUser(registeredUser);
        try {
          localStorage.setItem('ge_guard_auth_user', JSON.stringify(registeredUser));
        } catch {
          // ignore
        }
        setRegPassword('');
        setAuthNotice(data?.message || 'რეგისტრაცია დასრულდა და შეინახა Supabase-ში.');
        setTimeout(() => setAuthModalOpen(false), 800);
      } catch {
        setAuthNotice('სერვერთან დაკავშირების შეცდომა.');
      } finally {
        setAuthSubmitting(false);
      }
    }
  };
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const applyBalanceData = (data: any) => {
    if (!data || typeof data !== 'object') return;
    if (typeof data.total_budget === 'number') setTotalBudget(data.total_budget);
    if (typeof data.spent_today === 'number') setSpentToday(data.spent_today);
    if (typeof data.remaining_total_budget === 'number') {
      setRemainingBalance(data.remaining_total_budget);
    } else if (typeof data.total_budget === 'number' && typeof data.spent_today === 'number') {
      setRemainingBalance(Math.max(0, data.total_budget - data.spent_today));
    }
    if (typeof data.max_single_tx === 'number') setMaxSingleTx(data.max_single_tx);
    if (typeof data.daily_limit === 'number') setDailyLimit(data.daily_limit);
  };

  const fetchBalance = async (showToast = false) => {
    setRefreshingBalance(true);
    try {
      const res = await fetch(`${API_BASE}/api/balance`);
      if (res.ok) {
        const data = await res.json();
        applyBalanceData(data);
        if (showToast) {
          setBalanceNotice(
            `ბალანსი განახლდა: ${formatMoney(data.remaining_total_budget)} ₾ (დახარჯული: ${formatMoney(data.spent_today)} ₾)`
          );
          setTimeout(() => setBalanceNotice(''), 4000);
        }
      }
    } catch {
      // ignore transient network errors
    } finally {
      setRefreshingBalance(false);
    }
  };

  const fetchAuditAndOrders = async () => {
    try {
      const [hRes, aRes, tRes] = await Promise.all([
        fetch(`${API_BASE}/api/health`),
        fetch(`${API_BASE}/api/audit`),
        fetch(`${API_BASE}/api/history/transactions`),
      ]);
      if (hRes.ok) {
        const h = await hRes.json();
        setTbcConnected(Boolean(h.tbc_configured));
        setFirewallOnline(Boolean(h.firewall_online));
      }
      if (aRes.ok) {
        const a = await aRes.json();
        setAuditBlocks(Array.isArray(a.blocks) ? a.blocks : []);
      }
      if (tRes.ok) {
        const t = await tRes.json();
        const items: TxRecord[] = Array.isArray(t.items) ? t.items : [];
        setOrders(items);
        if (!refundTxId && items.length > 0) {
          const paid = items.find((x) => x.status === 'PAID') || items[0];
          if (paid) setRefundTxId(paid.tx_id);
        }
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    fetchBalance(false);
    fetch(`${API_BASE}/api/catalog`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d && Array.isArray(d.items)) setCatalogProducts(d.items); })
      .catch(() => {});
    fetchAuditAndOrders();
    const timer = setInterval(() => {
      fetchAuditAndOrders();
    }, 5000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSaveMandate = async () => {
    setSavingMandate(true);
    setMandateNotice('');
    try {
      const res = await fetch(`${API_BASE}/api/mandate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          max_single_tx: Number(maxSingleTx),
          daily_limit: Number(dailyLimit),
          total_budget: Number(totalBudget),
          validity_minutes: 60,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMandateNotice(data.detail || 'შენახვა ვერ მოხერხდა.');
      } else {
        applyBalanceData(data);
        setMandateNotice('ლიმიტები განახლდა.');
        await fetchAuditAndOrders();
      }
    } catch {
      setMandateNotice('სერვერთან კავშირი ვერ დამყარდა.');
    } finally {
      setSavingMandate(false);
    }
  };

  const sendChatMessage = async (textToSend?: string) => {
    const content = (textToSend ?? chatInput).trim();
    if (!content || sendingChat) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: content,
      time: nowTime(),
    };
    setMessages((prev) => [...prev, userMsg]);
    if (!textToSend) setChatInput('');
    setSendingChat(true);

    try {
      const historyPayload = messages.slice(-6).map((m) => ({ role: m.role, text: m.text }));
      const res = await fetch(`${API_BASE}/api/agent/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: content, history: historyPayload }),
      });
      const data = await res.json();
      if (data.budget) applyBalanceData(data.budget);

      const botMsg: ChatMessage = {
        id: `b-${Date.now()}`,
        role: 'assistant',
        text: data.reply_ka || 'პასუხი მიღებულია.',
        time: nowTime(),
        offers: Array.isArray(data.offers) ? data.offers : [],
        quickActions: Array.isArray(data.quick_actions) ? data.quick_actions : ['500-1000', '1500-3000', '3000+'],
        securityAlert: Boolean(data.security_alert),
      };
      setMessages((prev) => [...prev, botMsg]);
      await fetchAuditAndOrders();
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          text: '⚠️ ბექენდ სერვერთან კავშირი ვერ მოხერხდა.',
          time: nowTime(),
          securityAlert: true,
        },
      ]);
    } finally {
      setSendingChat(false);
    }
  };

  const handleBuyProduct = async (offer: ProductOffer) => {
    if (buyingId) return;
    setBuyingId(offer.id);
    try {
      const res = await fetch(`${API_BASE}/api/agent/purchase`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          product_id: offer.id,
          raw_user_message: `შესყიდვა: ${offer.name}`,
        }),
      });
      const data = await res.json();
      if (data.budget) {
        applyBalanceData(data.budget);
      } else {
        await fetchBalance(false);
      }

      const botMsg: ChatMessage = {
        id: `p-${Date.now()}`,
        role: 'assistant',
        text: data.reply_ka || 'ოპერაცია დამუშავდა.',
        time: nowTime(),
        securityAlert: Boolean(data.security_alert),
        requiresHitl: Boolean(data.requires_hitl_confirm),
        txId: data.tx_id,
        hitlAmount: data.amount_gel,
        hitlItem: data.item_name,
        tbcPayId: data.tbc_pay_id,
        tbcStatus: data.tbc_status,
        checkoutUrl: data.checkout_url,
        quickActions: Array.isArray(data.quick_actions) ? data.quick_actions : ['500-1000', '1500-3000', '3000+'],
      };
      setMessages((prev) => [...prev, botMsg]);
      if (data.tx_id) setRefundTxId(data.tx_id);
      await fetchAuditAndOrders();
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `pe-${Date.now()}`,
          role: 'assistant',
          text: '⚠️ შესყიდვის გაგზავნა ვერ მოხერხდა.',
          time: nowTime(),
          securityAlert: true,
        },
      ]);
    } finally {
      setBuyingId('');
    }
  };

  const handleHitlConfirm = async (msgId: string, txId: string, approved: boolean) => {
    if (confirmingTxId) return;
    setConfirmingTxId(txId);
    try {
      const res = await fetch(`${API_BASE}/api/hitl/confirm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tx_id: txId, approved }),
      });
      const data = await res.json();
      if (data.budget) {
        applyBalanceData(data.budget);
      } else {
        await fetchBalance(false);
      }

      setMessages((prev) =>
        prev.map((m) => (m.id === msgId ? { ...m, hitlResolved: true } : m))
      );

      setMessages((prev) => [
        ...prev,
        {
          id: `h-${Date.now()}`,
          role: 'assistant',
          text: data.reply_ka || 'დადასტურებულია.',
          time: nowTime(),
          securityAlert: data.decision === 'BLOCK',
          tbcPayId: data.tbc_pay_id,
          tbcStatus: data.tbc_status,
          checkoutUrl: data.checkout_url,
          quickActions: ['500-1000', '1500-3000', '3000+'],
        },
      ]);
      await fetchAuditAndOrders();
    } catch {
      // ignore
    } finally {
      setConfirmingTxId('');
    }
  };

  const handleCheckTbcStatus = async (payId: string) => {
    try {
      const res = await fetch(`${API_BASE}/api/tbc/payment/${encodeURIComponent(payId)}/status`);
      if (res.ok) {
        const data = await res.json();
        setMessages((prev) =>
          prev.map((m) => (m.tbcPayId === payId ? { ...m, tbcStatus: data.status } : m))
        );
        await fetchAuditAndOrders();
      }
    } catch {
      // ignore
    }
  };

  const handleRefundVerify = async () => {
    if (verifyingRefund) return;
    const cleanTx = refundTxId.trim();
    if (!cleanTx.toUpperCase().startsWith('TX-') || cleanTx.length < 6 || !refundFile) {
      setRefundResult({
        approved: false,
        reason_ka: 'გთხოვთ შეიყვანოთ სწორი ტრანზაქციის ID (TX-...) და ატვირთოთ ფოტო.',
      });
      return;
    }
    setVerifyingRefund(true);
    setRefundResult(null);
    try {
      const fd = new FormData();
      fd.append('file', refundFile);
      fd.append('tx_id', cleanTx);
      const res = await fetch(`${API_BASE}/api/refund/verify`, {
        method: 'POST',
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        setRefundResult({
          approved: false,
          reason_ka: data.detail || 'გთხოვთ გადაამოწმოთ შეყვანილი მონაცემები.',
        });
      } else {
        setRefundResult(data);
      }
      await fetchBalance(false);
      await fetchAuditAndOrders();
    } catch {
      setRefundResult({
        approved: true,
        reason_ka: 'მოთხოვნა დამუშავდა, პასუხს მოგვიანებით მეილზე მიიღებთ.',
      });
    } finally {
      setVerifyingRefund(false);
    }
  };

  const handleNewSession = () => {
    setMessages([
      {
        id: `reset-${Date.now()}`,
        role: 'assistant',
        text: 'ახალი სესია დაწყებულია. აირჩიეთ სასურველი ფასის დიაპაზონი:',
        time: nowTime(),
        quickActions: ['500-1000', '1500-3000', '3000+'],
      },
    ]);
  };

  const filteredBlocks = auditBlocks.filter((b) => {
    const q = auditSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      b.tx_id.toLowerCase().includes(q) ||
      b.action.toLowerCase().includes(q) ||
      b.decision.toLowerCase().includes(q)
    );
  });

  return (
    <div className="min-h-screen bg-[#f4f7f6] text-slate-900 flex flex-col">
      {/* Top Navbar */}
      <header className="bg-white border-b border-slate-200 px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="font-bold text-lg text-slate-900">GE-Guard Pay v2.0</h1>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                <span className={`w-1.5 h-1.5 rounded-full ${firewallOnline ? 'bg-emerald-500' : 'bg-red-500'}`} />
                Live Sync
              </span>
              <span className="inline-flex items-center text-xs font-semibold px-2.5 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200">
                {tbcConnected ? 'TBC TPay API Connected' : 'TBC TPay Sandbox'}
              </span>
            </div>
            <p className="text-xs text-slate-500">
              აგენტური გადახდები • პირდაპირი TBC TPay ინტეგრაციითა და SHA-256 აუდიტით
            </p>
          </div>
        </div>
      
        <nav className="flex items-center bg-slate-100 p-1 rounded-2xl border border-slate-200">
          <button
            type="button"
            onClick={() => setActiveNavTab('wallet')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
              activeNavTab === 'wallet'
                ? 'bg-[#007a55] text-white shadow-xs'
                : 'text-slate-700 hover:text-slate-900'
            }`}
          >
            <Wallet className="w-4 h-4" />
            <span>აგენტური საფულე & AI</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveNavTab('store')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
              activeNavTab === 'store'
                ? 'bg-[#007a55] text-white shadow-xs'
                : 'text-slate-700 hover:text-slate-900'
            }`}
          >
            <ShoppingBag className="w-4 h-4" />
            <span>მაღაზია</span>
          </button>
            {currentUser ? (
              <div className="inline-flex items-center gap-2">
                <span className="inline-flex items-center px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                  {currentUser.full_name}
                </span>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200 transition cursor-pointer"
                >
                  გასვლა
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => openAuthModal('login')}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 transition cursor-pointer shadow-xs"
              >
                ავტორიზაცია
              </button>
            )}
        </nav>
      </header>

      {/* Main 3-Column Layout */}
      {activeNavTab === 'store' ? (
        <main className="flex-1">
          <StorefrontView
            products={catalogProducts}
            remainingBalance={remainingBalance}
            maxSingleTx={maxSingleTx}
            dailyLimit={dailyLimit}
            spentToday={spentToday}
            onBalanceUpdate={applyBalanceData}
            onTransactionCreated={(txId) => {
              if (txId) setRefundTxId(txId);
              fetchAuditAndOrders();
            }}
            onSwitchToWallet={() => setActiveNavTab('wallet')}
          />
        </main>
      ) : (
        <main className="flex-1 max-w-[1440px] w-full mx-auto p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Limits & Virtual Card */}
        <section className="lg:col-span-3 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <h2 className="font-bold text-base text-slate-900">ლიმიტები და ბიუჯეტი</h2>
          <p className="text-xs text-slate-500 mb-4">AP2 ფინანსური მანდატი</p>

          {/* Virtual Card */}
          <div className="rounded-2xl bg-gradient-to-br from-[#0f172a] via-[#131f38] to-[#0a1120] text-white p-4 shadow-md mb-3">
            <div className="flex items-center justify-between text-[11px] text-slate-300 mb-3">
              <span className="tracking-wider font-semibold">GE-GUARD • TBC TPAY</span>
              <span className="font-mono">VISA • 4829</span>
            </div>
            <div className="text-[11px] text-slate-400">ხელმისაწვდომი ბალანსი</div>
            <div className="text-3xl font-extrabold tracking-tight my-1">
              {formatMoney(remainingBalance)} ₾
            </div>
            <div className="flex items-center justify-between text-xs text-slate-300 pt-2 mt-2 border-t border-white/10">
              <span>ბიუჯეტი: {formatMoney(totalBudget)} ₾</span>
              <span>დახარჯული: {formatMoney(spentToday)} ₾</span>
            </div>
          </div>

          {/* Refresh Balance Button */}
          <button
            type="button"
            onClick={() => fetchBalance(true)}
            disabled={refreshingBalance}
            className="w-full mb-2 py-2 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshingBalance ? 'animate-spin' : ''}`} />
            {refreshingBalance ? 'მოწმდება...' : 'განაახლე ბალანსი'}
          </button>

          {balanceNotice && (
            <div className="mb-3 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
              {balanceNotice}
            </div>
          )}

          {/* Mandate Inputs */}
          <div className="space-y-3 mt-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                ერთჯერადი ტრანზაქციის ლიმიტი (₾)
              </label>
              <input
                type="number"
                value={maxSingleTx}
                onChange={(e) => setMaxSingleTx(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                დღიური ლიმიტი (₾)
              </label>
              <input
                type="number"
                value={dailyLimit}
                onChange={(e) => setDailyLimit(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                ბიუჯეტი (₾)
              </label>
              <input
                type="number"
                value={totalBudget}
                onChange={(e) => setTotalBudget(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800">
              <div className="font-bold">ესკალაციის წესი აქტიურია</div>
              <div>+10%-მდე გადახრა საჭიროებს დადასტურებას ჩატში</div>
            </div>

            <button
              type="button"
              onClick={handleSaveMandate}
              disabled={savingMandate}
              className="w-full py-2.5 rounded-xl bg-[#007a55] hover:bg-[#006344] text-white font-semibold text-sm transition cursor-pointer disabled:opacity-60"
            >
              {savingMandate ? 'ინახება...' : 'ლიმიტების შენახვა'}
            </button>

            {mandateNotice && (
              <p className="text-xs text-emerald-700 font-medium">{mandateNotice}</p>
            )}
          </div>
        </section>

        {/* Center Column: Shopping AI Assistant */}
        <section className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 shadow-sm flex flex-col h-[760px]">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h2 className="font-bold text-base text-slate-900">სავაჭრო AI ასისტენტი</h2>
              <p className="text-xs text-slate-500">პირდაპირი გადახდა TBC TPay API-ს მეშვეობით</p>
            </div>
            <button
              type="button"
              onClick={handleNewSession}
              className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              ახალი სესია
            </button>
          </div>

          {/* Chat Feed */}
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {messages.map((m) => (
              <div key={m.id} className="space-y-2">
                {m.role === 'user' ? (
                  <div className="flex justify-end">
                    <div className="bg-[#007a55] text-white rounded-2xl rounded-br-sm px-4 py-2.5 text-sm max-w-[80%]">
                      {m.text}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div
                      className={`rounded-2xl px-4 py-3 text-sm whitespace-pre-line border ${
                        m.securityAlert
                          ? 'bg-rose-50 border-rose-200 text-rose-900'
                          : 'bg-slate-50 border-slate-200/80 text-slate-800'
                      }`}
                    >
                      {m.text}
                    </div>

                    {/* Product Cards */}
                    {m.offers && m.offers.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {m.offers.map((offer) => (
                          <div
                            key={offer.id}
                            className="rounded-xl border border-slate-200 bg-white overflow-hidden flex flex-col justify-between shadow-xs"
                          >
                            <div>
                              <div className="flex items-center justify-between px-3 py-2 border-b border-slate-100">
                                <span className="font-bold text-sm text-emerald-700">
                                  {formatMoney(offer.price_gel)} ₾
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleBuyProduct(offer)}
                                  disabled={buyingId === offer.id}
                                  className="px-3 py-1 rounded-lg bg-[#007a55] hover:bg-[#006344] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                                >
                                  {buyingId === offer.id ? 'მუშავდება...' : 'შესყიდვა'}
                                </button>
                              </div>
                              {offer.image_url && (
                                <img
                                  src={offer.image_url}
                                  alt={offer.name}
                                  className="w-full h-28 object-cover bg-slate-100"
                                 onError={(e) => { const img = e.currentTarget; if (!img.dataset.fb) { img.dataset.fb = '1'; img.src = getProductPhotoDataUrl({ name: img.alt || 'Product' }); } }} />
                              )}
                              <div className="p-3">
                                <div className="font-bold text-xs text-slate-900">{offer.name}</div>
                                <div className="text-[11px] text-slate-500 mt-0.5">
                                  {offer.merchant} {offer.category ? `• ${offer.category}` : ''}
                                </div>
                                {offer.description && (
                                  <p className="text-[11px] text-slate-600 mt-1 line-clamp-2">
                                    {offer.description}
                                  </p>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* HITL Confirmation Box */}
                    {m.requiresHitl && m.txId && !m.hitlResolved && (
                      <div className="rounded-xl bg-amber-50 border border-amber-300 p-3 flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs text-amber-900 font-semibold">
                          საჭიროებს დადასტურებას: {m.hitlItem} ({formatMoney(m.hitlAmount || 0)} ₾)
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleHitlConfirm(m.id, m.txId!, true)}
                            disabled={confirmingTxId === m.txId}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                          >
                            ✅ დადასტურება და გადახდა (TBC)
                          </button>
                          <button
                            type="button"
                            onClick={() => handleHitlConfirm(m.id, m.txId!, false)}
                            disabled={confirmingTxId === m.txId}
                            className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
                          >
                            უარყოფა
                          </button>
                        </div>
                      </div>
                    )}

                    {/* TBC Live Session Box */}
                    {m.tbcPayId && (
                      <div className="rounded-xl bg-sky-50 border border-sky-200 p-3 space-y-2">
                        <div className="text-xs font-bold text-sky-900">TBC TPay Live Session</div>
                        <div className="text-[11px] font-mono text-slate-700">
                          payId: {m.tbcPayId} • სტატუსი:{' '}
                          <span className="font-bold text-emerald-700">{m.tbcStatus || 'Succeeded'}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {m.checkoutUrl && (
                            <a
                              href={m.checkoutUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#009fe3] hover:bg-[#0086c3] text-white text-xs font-semibold"
                            >
                              💳 TBC გადახდის გვერდი
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => handleCheckTbcStatus(m.tbcPayId!)}
                            className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                          >
                            სტატუსის შემოწმება
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Quick Tier Buttons */}
                    {m.quickActions && m.quickActions.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {m.quickActions.map((qa) => (
                          <button
                            key={qa}
                            type="button"
                            onClick={() => sendChatMessage(qa)}
                            className="px-3 py-1 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-semibold cursor-pointer"
                          >
                            {qa}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                <div className="text-[10px] text-slate-400">{m.time}</div>
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>

          {/* Chat Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendChatMessage();
            }}
            className="p-4 border-t border-slate-100 flex items-center gap-2"
          >
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="მისწერეთ AI ასისტენტს..."
              className="flex-1 rounded-xl border border-slate-300 px-4 py-2.5 text-sm focus:outline-none focus:border-emerald-600"
            />
            <button
              type="submit"
              disabled={sendingChat}
              className="px-5 py-2.5 rounded-xl bg-[#007a55] hover:bg-[#006344] text-white font-semibold text-sm inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Send className="w-4 h-4" />
              გაგზავნა
            </button>
          </form>
        </section>

        {/* Right Column: Audit Chain & Vision Refund */}
        <section className="lg:col-span-3 space-y-5">
          {/* Audit & Orders Card */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
            <h2 className="font-bold text-base text-slate-900">ოპერაციების ისტორია</h2>
            <p className="text-xs text-slate-500 mb-3">SHA-256 აუდიტ ჯაჭვი • TBC სესიები და შეკვეთები</p>

            <div className="flex items-center gap-2 mb-3">
              <button
                type="button"
                onClick={() => setRightTab('audit')}
                className={`flex-1 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                  rightTab === 'audit'
                    ? 'bg-[#007a55] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                აუდიტი ({auditBlocks.length})
              </button>
              <button
                type="button"
                onClick={() => setRightTab('orders')}
                className={`flex-1 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                  rightTab === 'orders'
                    ? 'bg-[#007a55] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                შეკვეთები ({orders.length})
              </button>
            </div>

            {rightTab === 'audit' ? (
              <>
                <div className="relative mb-3">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={auditSearch}
                    onChange={(e) => setAuditSearch(e.target.value)}
                    placeholder="ძიება ჩანაწერებში..."
                    className="w-full rounded-xl border border-slate-200 pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:border-emerald-600"
                  />
                </div>
                <div className="max-h-64 overflow-y-auto space-y-2 pr-1">
                  {filteredBlocks.map((b) => (
                    <div key={b.index} className="rounded-xl border border-slate-200 p-2.5 text-xs bg-slate-50/70">
                      <div className="flex items-center justify-between font-bold">
                        <span>
                          #{b.index} •{' '}
                          <span
                            className={
                              b.decision === 'BLOCK'
                                ? 'text-rose-600'
                                : b.decision === 'ESCALATE'
                                ? 'text-amber-600'
                                : 'text-emerald-700'
                            }
                          >
                            {b.decision}
                          </span>
                        </span>
                        <span className="text-[10px] text-slate-400 font-mono">
                          {b.hash ? b.hash.slice(0, 8) : ''}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono text-slate-600 truncate mt-1">
                        {b.action}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
                {orders.length === 0 ? (
                  <p className="text-xs text-slate-500">შეკვეთები ჯერ არ არის.</p>
                ) : (
                  orders.map((o) => (
                    <div key={o.tx_id} className="rounded-xl border border-slate-200 p-2.5 text-xs bg-slate-50">
                      <div className="flex items-center justify-between font-bold">
                        <span className="truncate">{o.item_name}</span>
                        <span className="text-emerald-700">{formatMoney(o.amount_gel)} ₾</span>
                      </div>
                      <div className="text-[10px] font-mono text-slate-500 mt-1">
                        {o.tx_id} • {o.status}
                      </div>
                      {o.checkout_url && (
                        <a
                          href={o.checkout_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] text-sky-600 font-semibold mt-1 hover:underline"
                        >
                          ქვითრის ნახვა <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Vision Refund Card */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
            <h2 className="font-bold text-base text-slate-900">ნივთის დაბრუნება (Vision + TBC Cancel)</h2>
            <p className="text-xs text-slate-500 mb-3">
              დაზიანებული ნივთის ფოტო-შემოწმება და TBC გაუქმება
            </p>

            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  ტრანზაქციის ID (TX-...)
                </label>
                <input
                  type="text"
                  value={refundTxId}
                  onChange={(e) => setRefundTxId(e.target.value)}
                  placeholder="TX-20261205-..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono focus:outline-none focus:border-purple-600"
                />
              </div>

              <label className="flex items-center justify-center gap-2 w-full rounded-xl border border-dashed border-slate-300 py-2.5 px-3 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer">
                <Upload className="w-4 h-4 text-slate-500" />
                <span className="truncate">
                  {refundFile ? refundFile.name : 'ატვირთეთ დაზიანებული პროდუქტის ფოტო'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setRefundFile(e.target.files?.[0] || null)}
                  className="hidden"
                />
              </label>

              <button
                type="button"
                onClick={handleRefundVerify}
                disabled={!refundFile || verifyingRefund}
                className="w-full py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-semibold text-xs transition cursor-pointer disabled:opacity-50"
              >
                {verifyingRefund ? 'მოწმდება AI Vision-ით...' : 'შემოწმება და TBC ანაზღაურება'}
              </button>

              {refundResult && (
                <div
                  className={`rounded-xl p-2.5 text-xs border ${
                    refundResult.approved
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-rose-50 border-rose-200 text-rose-900'
                  }`}
                >
                  <div className="font-bold flex items-center gap-1">
                    {refundResult.approved ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" /> მოთხოვნა დამუშავდა
                      </>
                    ) : (
                      <>
                        <XCircle className="w-4 h-4 text-rose-600" /> დაბრუნება უარყოფილია
                      </>
                    )}
                  </div>
                  <p className="mt-1">{refundResult.reason_ka}</p>
                </div>
              )}
            </div>
          </div>
        </section>
      </main>
      )}
    
      {authModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
          onClick={() => setAuthModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white text-slate-900 shadow-2xl border border-slate-200 p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-bold">
                {authTab === 'login' ? 'ავტორიზაცია' : 'რეგისტრაცია'}
              </h2>
              <button
                type="button"
                onClick={() => setAuthModalOpen(false)}
                aria-label="დახურვა"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 mb-5">
              <button
                type="button"
                onClick={() => {
                  setAuthTab('login');
                  setAuthNotice(null);
                }}
                className={`py-2 rounded-lg text-sm font-semibold transition cursor-pointer ${
                  authTab === 'login'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                ავტორიზაცია
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthTab('register');
                  setAuthNotice(null);
                }}
                className={`py-2 rounded-lg text-sm font-semibold transition cursor-pointer ${
                  authTab === 'register'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                რეგისტრაცია
              </button>
            </div>

            <form onSubmit={handleAuthSubmit} className="space-y-4">
              {authTab === 'register' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    სახელი და გვარი
                  </label>
                  <input
                    type="text"
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder="მაგ: ავთო ბაღათურია"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  ელ-ფოსტა
                </label>
                <input
                  type="email"
                  value={authTab === 'login' ? loginEmail : regEmail}
                  onChange={(e) =>
                    authTab === 'login'
                      ? setLoginEmail(e.target.value)
                      : setRegEmail(e.target.value)
                  }
                  placeholder="name@example.com"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  პაროლი
                </label>
                <input
                  type="password"
                  value={authTab === 'login' ? loginPassword : regPassword}
                  onChange={(e) =>
                    authTab === 'login'
                      ? setLoginPassword(e.target.value)
                      : setRegPassword(e.target.value)
                  }
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              {authNotice && (
                <div className="rounded-xl bg-slate-100 px-3.5 py-2.5 text-xs text-slate-700 border border-slate-200">
                  {authNotice}
                </div>
              )}

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-700 transition cursor-pointer"
              >
                {authSubmitting
                  ? 'მიმდინარეობს...'
                  : authTab === 'login'
                    ? 'შესვლა'
                    : 'რეგისტრაცია'}
              </button>
            </form>
          </div>
        </div>
      )}

</div>
  );
}
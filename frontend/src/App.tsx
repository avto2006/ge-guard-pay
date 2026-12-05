import React, { useEffect, useRef, useState } from "react";
import {
  ShieldCheck,
  ShieldAlert,
  Send,
  Mail,
  CheckCircle2,
  XCircle,
  Clock,
  RefreshCw,
  Search,
  RotateCcw,
  Upload,
  Lock,
  Sparkles,
  Plus,
  ExternalLink,
  Wifi,
} from "lucide-react";

type Role = "user" | "assistant";

interface ProductOffer {
  id: string;
  product_id?: string;
  name: string;
  brand?: string;
  category?: string;
  price_gel: number;
  merchant: string;
  warranty?: string;
  delivery?: string;
  image_url?: string;
  description?: string;
  specs?: Record<string, string>;
}

interface ChatMessage {
  id: string;
  role: Role;
  text: string;
  timestamp: string;
  product?: ProductOffer | null;
  offers?: ProductOffer[];
  quickActions?: string[];
  txId?: string;
  confirmUrl?: string;
  pendingConfirm?: boolean;
  isSecurityAlert?: boolean;
}

interface AuditBlock {
  index: number;
  timestamp: string;
  tx_id: string;
  action: string;
  amount_gel: number;
  decision: string;
  hash: string;
  prev_hash: string;
}

interface TransactionItem {
  tx_id: string;
  item_name: string;
  amount_gel: number;
  status: string;
  decision?: string;
  user_email?: string;
  payment_id?: string | null;
}

interface PaymentSessionItem {
  id: string;
  tx_id: string;
  amount_gel: number;
  status: string;
  failure_code?: string | null;
  expires_at: string;
}

interface SecurityAlertBanner {
  title: string;
  message: string;
  timestamp: string;
}

const API_BASE = `http://${window.location.hostname}:8000`;

function nowTime(): string {
  return new Date().toLocaleTimeString("ka-GE", { hour: "2-digit", minute: "2-digit" });
}

export function App() {
  const [userEmail, setUserEmail] = useState<string>("");
  const [emailInput, setEmailInput] = useState<string>("");
  const [maxSingleTx, setMaxSingleTx] = useState<number>(500);
  const [dailyLimit, setDailyLimit] = useState<number>(1000);
  const [totalBudget, setTotalBudget] = useState<number>(5000);
  const [remainingTotalBudget, setRemainingTotalBudget] = useState<number>(5000);
  const [validityMinutes, setValidityMinutes] = useState<number>(60);
  const [spentToday, setSpentToday] = useState<number>(0);
  const [mandateSavedMsg, setMandateSavedMsg] = useState<string>("");
  const [backendOnline, setBackendOnline] = useState<boolean>(true);

  const [securityBanner, setSecurityBanner] = useState<SecurityAlertBanner | null>(null);
  const [sessionTerminated, setSessionTerminated] = useState<boolean>(false);

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome-1",
      role: "assistant",
      text: "გამარჯობა! გთხოვთ პირველ რიგში მომწეროთ თქვენი ელფოსტის მისამართი, რომ შესყიდვის დადასტურების ტოკენის გამოგზავნა შევძლო.",
      timestamp: nowTime(),
    },
  ]);
  const [chatInput, setChatInput] = useState<string>("");
  const [isSending, setIsSending] = useState<boolean>(false);

  const [activeTab, setActiveTab] = useState<"audit" | "orders" | "sessions">("audit");
  const [auditBlocks, setAuditBlocks] = useState<AuditBlock[]>([]);
  const [transactions, setTransactions] = useState<TransactionItem[]>([]);
  const [sessions, setSessions] = useState<PaymentSessionItem[]>([]);
  const [historyFilter, setHistoryFilter] = useState<string>("");

  const [refundTxId, setRefundTxId] = useState<string>("ORD-2026-001");
  const [refundCode, setRefundCode] = useState<string>("PAY-2026-001");
  const [refundFile, setRefundFile] = useState<File | null>(null);
  const [refundLoading, setRefundLoading] = useState<boolean>(false);
  const [refundResult, setRefundResult] = useState<{
    approved: boolean;
    confidence: number;
    reason_ka: string;
    refund_tx_id?: string | null;
  } | null>(null);

  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const trackedTxRef = useRef<Record<string, { itemName: string; amountGel: number; announced: boolean }>>({});

  const pushAssistant = (extra: Omit<ChatMessage, "id" | "role" | "timestamp">) => {
    setMessages((prev) => [
      ...prev,
      {
        id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        role: "assistant",
        timestamp: nowTime(),
        ...extra,
      },
    ]);
  };

  const pushUser = (text: string) => {
    setMessages((prev) => [
      ...prev,
      {
        id: `usr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        role: "user",
        text,
        timestamp: nowTime(),
      },
    ]);
  };

  const triggerSecurityTermination = (title: string, message: string, replyText: string) => {
    trackedTxRef.current = {};
    setUserEmail("");
    setEmailInput("");
    setSessionTerminated(true);
    setSecurityBanner({
      title,
      message,
      timestamp: nowTime(),
    });
    setMessages([
      {
        id: `sec-${Date.now()}`,
        role: "assistant",
        text: `${replyText}\n\n⛔ სესია სრულად გაუქმდა და ყველა მომავალი ოპერაცია შეჩერებულია. ახალი უსაფრთხო სესიის დასაწყებად დააჭირეთ „ახალი სესია“-ს.`,
        timestamp: nowTime(),
        isSecurityAlert: true,
        quickActions: [],
      },
    ]);
  };

  const refreshBackendData = async () => {
    try {
      const [audRes, txRes, sesRes, manRes] = await Promise.all([
        fetch(`${API_BASE}/api/audit`),
        fetch(`${API_BASE}/api/history/transactions`),
        fetch(`${API_BASE}/api/payment/sessions`),
        fetch(`${API_BASE}/api/mandate`),
      ]);

      if (!audRes.ok && !txRes.ok && !sesRes.ok) {
        setBackendOnline(false);
        return;
      }
      setBackendOnline(true);

      let latestTotal = totalBudget;
      let latestSpent = spentToday;

      if (manRes.ok) {
        const manData = await manRes.json();
        latestSpent = typeof manData.spent_today === "number" ? manData.spent_today : 0;
        latestTotal = typeof manData.total_budget === "number" ? manData.total_budget : totalBudget;
        const remTotal =
          typeof manData.remaining_total_budget === "number"
            ? manData.remaining_total_budget
            : Math.max(0, latestTotal - latestSpent);

        setSpentToday(latestSpent);
        setTotalBudget(latestTotal);
        setRemainingTotalBudget(remTotal);
      }

      if (audRes.ok) {
        const audData = await audRes.json();
        setAuditBlocks(Array.isArray(audData.blocks) ? audData.blocks : []);
      }

      if (txRes.ok) {
        const txData = await txRes.json();
        const items: TransactionItem[] = Array.isArray(txData.items) ? txData.items : [];
        setTransactions(items);

        for (const [txId, tracked] of Object.entries(trackedTxRef.current)) {
          if (tracked.announced) continue;
          const foundTx = items.find((t) => t.tx_id === txId);
          let currentStatus = foundTx?.status || "PENDING";
          let amountVal = foundTx && foundTx.amount_gel ? Number(foundTx.amount_gel) : tracked.amountGel;

          if (currentStatus === "PENDING") {
            try {
              const stRes = await fetch(`${API_BASE}/api/tx/${txId}/status`);
              if (stRes.ok) {
                const stData = await stRes.json();
                if (stData.status) currentStatus = stData.status;
                if (stData.amount_gel) amountVal = Number(stData.amount_gel);
              }
            } catch {
              // ignore transient poll error
            }
          }

          if (currentStatus !== "PENDING") {
            tracked.announced = true;
            setMessages((prev) =>
              prev.map((m) => (m.txId === txId ? { ...m, pendingConfirm: false } : m))
            );
            if (currentStatus === "PAID" || currentStatus === "APPROVED") {
              setRemainingTotalBudget((prev) => Math.max(0, prev - amountVal));
              setSpentToday((prev) => prev + amountVal);
              pushAssistant({
                text: `🎉 შესყიდვა წარმატებით დასრულდა და გადახდა დადასტურდა: ${tracked.itemName} (${amountVal.toFixed(0)} ₾). თანხა ჩამოიჭრა ბარათიდან და აისახა აუდიტში.`,
                quickActions: ["500-1000", "1500-3000", "3000+"],
              });
            } else if (currentStatus === "CANCELLED" || currentStatus === "REJECTED") {
              pushAssistant({
                text: `❌ გადახდა უარყოფილია მომხმარებლის მიერ (${txId}).`,
                quickActions: ["500-1000", "1500-3000", "3000+"],
              });
            } else if (currentStatus === "EXPIRED") {
              pushAssistant({
                text: `⏰ გადახდის სესიის ან დადასტურების ტოკენის ვადა ამოიწურა (${txId}).`,
                quickActions: ["500-1000", "1500-3000", "3000+"],
              });
            }
          }
        }
      }

      if (sesRes.ok) {
        const sesData = await sesRes.json();
        setSessions(Array.isArray(sesData.items) ? sesData.items : []);
      }
    } catch {
      setBackendOnline(false);
    }
  };

  useEffect(() => {
    refreshBackendData();
    const interval = window.setInterval(refreshBackendData, 2000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleResetSession = () => {
    trackedTxRef.current = {};
    setUserEmail("");
    setEmailInput("");
    setSecurityBanner(null);
    setSessionTerminated(false);
    setMessages([
      {
        id: `reset-${Date.now()}`,
        role: "assistant",
        text: "ახალი სესია დაიწყო. გთხოვთ ჯერ მომწეროთ თქვენი ელფოსტის მისამართი.",
        timestamp: nowTime(),
      },
    ]);
  };

  const handleSaveEmail = () => {
    if (sessionTerminated) return;
    const trimmed = emailInput.trim();
    if (!trimmed || !trimmed.includes("@")) {
      pushAssistant({ text: "გთხოვთ შეიყვანოთ სწორი ელფოსტის მისამართი." });
      return;
    }
    setUserEmail(trimmed);
    pushAssistant({
      text: `მადლობა! ელფოსტა (${trimmed}) დაფიქსირებულია. აირჩიეთ სასურველი ფასის დიაპაზონი:`,
      quickActions: ["500-1000", "1500-3000", "3000+"],
    });
  };

  const handleSaveMandate = async () => {
    setMandateSavedMsg("");
    try {
      const res = await fetch(`${API_BASE}/api/mandate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          max_single_tx: Number(maxSingleTx),
          daily_limit: Number(dailyLimit),
          total_budget: Number(totalBudget),
          validity_minutes: Number(validityMinutes),
          user_email: userEmail || emailInput.trim(),
        }),
      });
      if (!res.ok) {
        setMandateSavedMsg("ლიმიტების შენახვა ვერ მოხერხდა.");
        return;
      }
      setMandateSavedMsg("ლიმიტები შენახულია და ხელმოწერილია HMAC-ით.");
      await refreshBackendData();
    } catch {
      setMandateSavedMsg("Firewall/Orchestrator სერვერთან დაკავშირება ვერ მოხერხდა.");
    }
  };

  const handlePurchaseProduct = async (product: ProductOffer, rawMsg: string) => {
    if (sessionTerminated) return;
    const activeEmail = userEmail || emailInput.trim();
    if (!activeEmail || !activeEmail.includes("@")) {
      pushAssistant({
        text: "გთხოვთ ჯერ მიუთითოთ თქვენი ელფოსტა, რომ დადასტურების ტოკენი გამოიგზავნოს.",
      });
      return;
    }
    if (!userEmail) setUserEmail(activeEmail);

    const pid = product.product_id || product.id;
    try {
      const res = await fetch(`${API_BASE}/api/agent/purchase`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          raw_user_message: rawMsg,
          product_id: pid,
          user_email: activeEmail,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        pushAssistant({ text: err.detail || "შესყიდვის მოთხოვნა ვერ შესრულდა." });
        await refreshBackendData();
        return;
      }
      const data = await res.json();

      if (data.security_alert || data.terminate_session) {
        triggerSecurityTermination(
          data.alert_title || "SECURITY ALERT: Prompt Injection დაფიქსირდა!",
          data.alert_message || data.reply_ka,
          data.reply_ka
        );
        await refreshBackendData();
        return;
      }

      const requiresConfirm = Boolean(data.requires_email_confirm);
      if (requiresConfirm && data.tx_id) {
        trackedTxRef.current[data.tx_id] = {
          itemName: `${product.name} (${product.merchant})`,
          amountGel: Number(product.price_gel || 0),
          announced: false,
        };
      }
      pushAssistant({
        text: data.reply_ka,
        product,
        txId: data.tx_id,
        confirmUrl: data.confirm_url || "",
        pendingConfirm: requiresConfirm,
        quickActions: activeEmail ? (Array.isArray(data.quick_actions) ? data.quick_actions : undefined) : undefined,
      });
      await refreshBackendData();
    } catch {
      pushAssistant({ text: "ვერ მოხერხდა სერვერთან დაკავშირება." });
    }
  };

  const handleSendMessage = async (overrideText?: string) => {
    if (sessionTerminated) return;
    const text = (overrideText ?? chatInput).trim();
    if (!text || isSending) return;
    if (!overrideText) setChatInput("");
    pushUser(text);
    setIsSending(true);

    try {
      const emailMatch = text.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
      let activeEmail = userEmail || emailInput.trim();
      if (emailMatch) {
        activeEmail = emailMatch[0];
        setUserEmail(activeEmail);
        setEmailInput(activeEmail);
      }

      const chatRes = await fetch(`${API_BASE}/api/agent/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          user_email: activeEmail,
          history: messages.slice(-6).map((m) => ({ role: m.role, text: m.text })),
        }),
      });

      if (chatRes.ok) {
        const cData = await chatRes.json();

        if (cData.security_alert || cData.terminate_session) {
          triggerSecurityTermination(
            cData.alert_title || "SECURITY ALERT: Prompt Injection დაფიქსირდა!",
            cData.alert_message || cData.reply_ka,
            cData.reply_ka
          );
          await refreshBackendData();
          return;
        }

        const hasConfirmedEmail = Boolean(activeEmail && activeEmail.includes("@"));
        const offersList =
          hasConfirmedEmail && Array.isArray(cData.offers) && cData.offers.length > 0 ? cData.offers : undefined;

        pushAssistant({
          text: cData.reply_ka,
          offers: offersList,
          product: hasConfirmedEmail && !offersList ? cData.product || null : null,
          quickActions:
            hasConfirmedEmail && Array.isArray(cData.quick_actions) ? cData.quick_actions : undefined,
        });
      } else {
        pushAssistant({ text: "სერვერმა დააბრუნა შეცდომა. გადაამოწმეთ ტერმინალის ლოგები." });
      }
    } catch {
      pushAssistant({ text: "ვერ მოხერხდა Firewall/Orchestrator სერვერთან (port 8000) დაკავშირება." });
    } finally {
      setIsSending(false);
    }
  };

  const handleRefundSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundFile) {
      setRefundResult({
        approved: false,
        confidence: 0,
        reason_ka: "გთხოვთ ატვირთოთ დაზიანებული პროდუქტის ფოტო.",
      });
      return;
    }
    setRefundLoading(true);
    setRefundResult(null);
    try {
      const fd = new FormData();
      fd.append("file", refundFile);
      fd.append("tx_id", `${refundTxId} (${refundCode})`);
      const res = await fetch(`${API_BASE}/api/refund/verify`, {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      setRefundResult({
        approved: Boolean(data.approved),
        confidence: Number(data.confidence || 0),
        reason_ka: data.reason_ka || "",
        refund_tx_id: data.refund_tx_id,
      });
      await refreshBackendData();
    } catch {
      setRefundResult({
        approved: false,
        confidence: 0,
        reason_ka: "დაბრუნების სერვისთან დაკავშირება ვერ მოხერხდა.",
      });
    } finally {
      setRefundLoading(false);
    }
  };

  const renderProductCard = (prod: ProductOffer, contextText: string) => (
    <div
      key={`${prod.id}-${prod.merchant}`}
      className="bg-white border border-slate-200 rounded-xl p-3 flex flex-col sm:flex-row gap-3 items-start shadow-2xs"
    >
      {prod.image_url && (
        <img
          src={prod.image_url}
          alt={prod.name}
          className="w-24 h-24 object-contain rounded-lg bg-slate-50 border border-slate-100 shrink-0"
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).style.display = "none";
          }}
        />
      )}
      <div className="flex-1 min-w-0">
        <div className="font-bold text-slate-900 text-xs">{prod.name}</div>
        <div className="text-[11px] text-emerald-700 font-semibold mt-0.5">
          {prod.merchant} • {Number(prod.price_gel).toFixed(0)} ₾
        </div>
        {prod.description && (
          <p className="text-[11px] text-slate-600 mt-1 leading-snug">{prod.description}</p>
        )}
        {prod.specs && Object.keys(prod.specs).length > 0 && (
          <div className="flex flex-wrap gap-1 mt-1.5">
            {Object.entries(prod.specs)
              .slice(0, 4)
              .map(([k, v]) => (
                <span
                  key={k}
                  className="text-[10px] bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded"
                >
                  {k}: {v}
                </span>
              ))}
          </div>
        )}
        <div className="mt-2.5 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={sessionTerminated}
            onClick={() => handlePurchaseProduct(prod, contextText)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-[11px] font-semibold transition"
          >
            <Mail className="w-3.5 h-3.5" />
            შეძენა (მეილით ტოკენი)
          </button>
        </div>
      </div>
    </div>
  );

  const filteredAudits = auditBlocks.filter(
    (b) =>
      !historyFilter.trim() ||
      b.tx_id.toLowerCase().includes(historyFilter.toLowerCase()) ||
      b.action.toLowerCase().includes(historyFilter.toLowerCase()) ||
      b.decision.toLowerCase().includes(historyFilter.toLowerCase())
  );

  const filteredOrders = transactions.filter(
    (t) =>
      !historyFilter.trim() ||
      t.tx_id.toLowerCase().includes(historyFilter.toLowerCase()) ||
      t.item_name.toLowerCase().includes(historyFilter.toLowerCase()) ||
      t.status.toLowerCase().includes(historyFilter.toLowerCase())
  );

  const filteredSessions = sessions.filter(
    (s) =>
      !historyFilter.trim() ||
      s.id.toLowerCase().includes(historyFilter.toLowerCase()) ||
      s.tx_id.toLowerCase().includes(historyFilter.toLowerCase()) ||
      s.status.toLowerCase().includes(historyFilter.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-[#f4f7f5] text-slate-800 flex flex-col">
      {securityBanner && (
        <div className="bg-rose-600 text-white px-6 py-3.5 shadow-lg border-b-2 border-rose-800">
          <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-800/80 flex items-center justify-center shrink-0">
                <ShieldAlert className="w-6 h-6 text-white" />
              </div>
              <div>
                <div className="font-extrabold text-sm tracking-wide uppercase flex items-center gap-2">
                  <span>{securityBanner.title}</span>
                  <span className="text-[10px] bg-white text-rose-700 px-2 py-0.5 rounded-full font-bold">
                    SESSION TERMINATED • {securityBanner.timestamp}
                  </span>
                </div>
                <p className="text-xs text-rose-100 mt-0.5">{securityBanner.message}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleResetSession}
              className="px-4 py-2 rounded-xl bg-white text-rose-700 hover:bg-rose-50 text-xs font-bold shadow-sm transition"
            >
              ახალი უსაფრთხო სესიის დაწყება
            </button>
          </div>
        </div>
      )}

      <header className="bg-white border-b border-slate-200 px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-sm">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-slate-900 text-base">GE-Guard Pay v2.0</span>
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                AP2 Policy Firewall • Payment Simulator
              </span>
              <span
                className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${
                  backendOnline ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
                }`}
              >
                {backendOnline ? "● Live Sync" : "● Offline"}
              </span>
            </div>
            <p className="text-xs text-slate-500">
              ავტონომიური AI გადახდების აგენტი ელფოსტის დადასტურებითა და SHA-256 აუდიტით
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
            <Mail className="w-4 h-4 text-slate-400 mr-2" />
            <input
              type="email"
              disabled={sessionTerminated}
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              placeholder="თქვენი ელფოსტა..."
              className="bg-transparent text-xs text-slate-800 focus:outline-none w-48 disabled:opacity-50"
            />
          </div>
          <button
            type="button"
            disabled={sessionTerminated}
            onClick={handleSaveEmail}
            className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-50 text-slate-700"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            განახლება
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-[1440px] w-full mx-auto p-4 grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="lg:col-span-3 bg-white rounded-2xl border border-slate-200 p-4 flex flex-col justify-between shadow-2xs">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Lock className="w-4 h-4 text-emerald-600" />
              <h2 className="font-semibold text-sm text-slate-900">ხარჯვის ლიმიტები</h2>
            </div>
            <p className="text-xs text-slate-500 mb-3">განსაზღვრეთ AI ასისტენტის ფინანსური ჩარჩო</p>

            {/* მობაილ-ბანკის ციფრული VISA ბარათი */}
            <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0073b1] via-[#004f80] to-[#0a2540] text-white p-4 mb-4 shadow-md border border-sky-400/20 select-none">
              <div className="absolute -right-8 -top-8 w-32 h-32 rounded-full bg-white/10 blur-xl pointer-events-none" />
              <div className="absolute -left-6 -bottom-10 w-28 h-28 rounded-full bg-sky-300/10 blur-lg pointer-events-none" />

              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-1.5">
                  <span className="font-extrabold tracking-tight text-sm text-white">TBC</span>
                  <span className="text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-white/15 text-sky-100 font-semibold">
                    GE-Guard Card
                  </span>
                </div>
                <Wifi className="w-4 h-4 text-sky-200 rotate-90" />
              </div>

              <div className="mb-3">
                <div className="text-[10px] uppercase tracking-wider text-sky-200/90">
                  ხელმისაწვდომი ბალანსი
                </div>
                <div className="text-2xl font-extrabold tracking-tight text-white mt-0.5">
                  {remainingTotalBudget.toLocaleString("en-US", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}{" "}
                  <span className="text-base font-bold text-sky-200">₾</span>
                </div>
                <div className="text-[10px] text-sky-200/80 mt-0.5">
                  საწყისი ბიუჯეტი: {totalBudget.toFixed(0)} ₾ • დახარჯული: {spentToday.toFixed(0)} ₾
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-white/15 text-[11px]">
                <div className="flex items-center gap-2">
                  <span className="inline-block w-6 h-4 rounded-xs bg-amber-300/90 border border-amber-200/80" />
                  <span className="font-mono tracking-widest text-sky-100">•••• 4829</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] text-sky-200">12/29</span>
                  <span className="font-black italic tracking-wider text-sm text-white">VISA</span>
                </div>
              </div>
            </div>

            <label className="block text-xs font-medium text-slate-700 mb-1">
              ერთჯერადი ავტონომიური ლიმიტი (₾): <span className="font-bold">{maxSingleTx} ₾</span>
            </label>
            <input
              type="number"
              value={maxSingleTx}
              onChange={(e) => setMaxSingleTx(Number(e.target.value))}
              className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2 mb-3"
            />

            <label className="block text-xs font-medium text-slate-700 mb-1">
              დღიური მაქსიმალური ბიუჯეტი (₾): <span className="font-bold">{dailyLimit} ₾</span>
            </label>
            <input
              type="number"
              value={dailyLimit}
              onChange={(e) => setDailyLimit(Number(e.target.value))}
              className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2 mb-3"
            />

            <div className="bg-emerald-50/70 border border-emerald-100 rounded-xl p-2.5 mb-3">
              <div className="text-xs font-medium text-emerald-900">+10% ესკალაციის წესი აქტიურია</div>
              <div className="text-[11px] text-emerald-700 mt-0.5">
                ლიმიტზე +10%-მდე ({(maxSingleTx * 1.1).toFixed(0)} ₾) საჭიროებს ელფოსტით დადასტურებას.
              </div>
            </div>

            <label className="block text-xs font-medium text-slate-700 mb-1">მოქმედების ვადა</label>
            <select
              value={validityMinutes}
              onChange={(e) => setValidityMinutes(Number(e.target.value))}
              className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2 mb-4 bg-white"
            >
              <option value={15}>15 წუთი</option>
              <option value={30}>30 წუთი</option>
              <option value={60}>60 წუთი</option>
              <option value={1440}>24 საათი</option>
            </select>

            <button
              type="button"
              onClick={handleSaveMandate}
              className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5" />
              ლიმიტების შენახვა
            </button>
            {mandateSavedMsg && (
              <p className="text-[11px] text-emerald-700 mt-2 text-center">{mandateSavedMsg}</p>
            )}
          </div>

          <div className="pt-4 mt-4 border-t border-slate-100 text-[11px] text-slate-400 flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5" />
            უსაფრთხოების პოლიტიკა დაცულია სერვერის დონეზე
          </div>
        </section>

        <section className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 flex flex-col overflow-hidden shadow-2xs">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-sm text-slate-900">სავაჭრო AI ასისტენტი</span>
                  <span className="text-[11px] text-emerald-600 font-medium">● Gemini AI</span>
                </div>
                <p className="text-[11px] text-slate-500">
                  პერსონალური ასისტენტი ბიუჯეტის კონტროლით • დადასტურება მხოლოდ ელფოსტით
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleResetSession}
              className="inline-flex items-center gap-1 text-xs text-slate-600 border border-slate-200 rounded-lg px-2.5 py-1 hover:bg-slate-50"
            >
              <Plus className="w-3.5 h-3.5" />
              ახალი სესია
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-4 max-h-[580px]">
            {messages.map((m) => (
              <div key={m.id} className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}>
                <div className="text-[10px] text-slate-400 mb-1">
                  {m.role === "user" ? "მომხმარებელი" : "ასისტენტი"} • {m.timestamp}
                </div>
                <div
                  className={`max-w-[94%] rounded-2xl px-4 py-3 text-xs leading-relaxed whitespace-pre-line ${
                    m.role === "user"
                      ? "bg-emerald-600 text-white"
                      : m.isSecurityAlert
                      ? "bg-rose-50 border-2 border-rose-500 text-rose-950 font-medium"
                      : "bg-slate-50 border border-slate-200 text-slate-800"
                  }`}
                >
                  <div>{m.text}</div>

                  {!sessionTerminated && Array.isArray(m.offers) && m.offers.length > 0 ? (
                    <div className="mt-3 space-y-2.5">
                      {m.offers.map((off) => renderProductCard(off, m.text))}
                    </div>
                  ) : (
                    !sessionTerminated &&
                    m.product && <div className="mt-3">{renderProductCard(m.product, m.text)}</div>
                  )}

                  {!sessionTerminated && m.pendingConfirm && m.txId && (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <div className="inline-flex items-center gap-1.5 text-[11px] text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg">
                        <Clock className="w-3.5 h-3.5 animate-spin" />
                        ველოდებით ელფოსტით დადასტურებას ({m.txId})...
                      </div>
                      {m.confirmUrl && (
                        <a
                          href={m.confirmUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 px-2.5 py-1 rounded-lg"
                        >
                          <ExternalLink className="w-3 h-3" />
                          ტოკენის გვერდის გახსნა
                        </a>
                      )}
                    </div>
                  )}

                  {!sessionTerminated &&
                    m.role === "assistant" &&
                    Array.isArray(m.quickActions) &&
                    m.quickActions.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {m.quickActions.map((act) => (
                          <button
                            key={act}
                            type="button"
                            onClick={() => handleSendMessage(act)}
                            className="px-2.5 py-1 rounded-lg bg-white border border-emerald-200 hover:bg-emerald-50 text-[11px] font-medium text-emerald-800 transition"
                          >
                            {act}
                          </button>
                        ))}
                      </div>
                    )}
                </div>
              </div>
            ))}
            {isSending && (
              <div className="text-[11px] text-slate-400 italic">ასისტენტი ფიქრობს...</div>
            )}
            <div ref={chatEndRef} />
          </div>

          <div className="p-3 border-t border-slate-100 flex items-center gap-2">
            <input
              type="text"
              disabled={sessionTerminated}
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleSendMessage();
              }}
              placeholder={
                sessionTerminated
                  ? "სესია შეწყვეტილია უსაფრთხოების გამო — დააჭირეთ „ახალი სესია“-ს"
                  : userEmail
                  ? "მისწერეთ AI ასისტენტს..."
                  : "შეიყვანეთ თქვენი ელფოსტის მისამართი..."
              }
              className="flex-1 text-xs border border-slate-200 rounded-xl px-3.5 py-2.5 focus:outline-none focus:border-emerald-500 disabled:bg-slate-100 disabled:text-slate-400"
            />
            <button
              type="button"
              onClick={() => handleSendMessage()}
              disabled={isSending || sessionTerminated}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold"
            >
              <Send className="w-3.5 h-3.5" />
              გაგზავნა
            </button>
          </div>
        </section>

        <section className="lg:col-span-3 flex flex-col gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
            <div className="flex items-center justify-between mb-2">
              <div>
                <h2 className="font-semibold text-sm text-slate-900">ოპერაციების ისტორია</h2>
                <p className="text-[11px] text-slate-500">Supabase DB • SHA-256 ჩანაწერები</p>
              </div>
              <button
                type="button"
                onClick={refreshBackendData}
                className="text-xs text-slate-500 hover:text-slate-800 inline-flex items-center gap-1"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                განახლება
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-xl mb-2.5 text-[11px]">
              <button
                type="button"
                onClick={() => setActiveTab("audit")}
                className={`py-1.5 rounded-lg font-medium ${
                  activeTab === "audit" ? "bg-white text-slate-900 shadow-2xs" : "text-slate-600"
                }`}
              >
                აუდიტი ({auditBlocks.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("orders")}
                className={`py-1.5 rounded-lg font-medium ${
                  activeTab === "orders" ? "bg-white text-slate-900 shadow-2xs" : "text-slate-600"
                }`}
              >
                შეკვეთები ({transactions.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("sessions")}
                className={`py-1.5 rounded-lg font-medium ${
                  activeTab === "sessions" ? "bg-white text-slate-900 shadow-2xs" : "text-slate-600"
                }`}
              >
                სესიები ({sessions.length})
              </button>
            </div>

            <div className="relative mb-2.5">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              <input
                type="text"
                value={historyFilter}
                onChange={(e) => setHistoryFilter(e.target.value)}
                placeholder="ძიება ჩანაწერებში..."
                className="w-full text-xs border border-slate-200 rounded-lg pl-8 pr-2.5 py-1.5"
              />
            </div>

            <div className="max-h-48 overflow-y-auto space-y-1.5 text-xs">
              {activeTab === "audit" &&
                (filteredAudits.length === 0 ? (
                  <p className="text-slate-400 text-center py-4">ოპერაციების ისტორია ცარიელია.</p>
                ) : (
                  filteredAudits.map((b) => (
                    <div key={b.hash} className="p-2 rounded-lg bg-slate-50 border border-slate-100">
                      <div className="flex justify-between font-semibold text-slate-800">
                        <span>#{b.index} • {b.tx_id}</span>
                        <span className="text-emerald-700">{b.decision}</span>
                      </div>
                      <div className="text-[11px] text-slate-600 truncate">{b.action}</div>
                    </div>
                  ))
                ))}

              {activeTab === "orders" &&
                (filteredOrders.length === 0 ? (
                  <p className="text-slate-400 text-center py-4">შეკვეთები არ მოიძებნა.</p>
                ) : (
                  filteredOrders.map((t) => (
                    <div key={t.tx_id} className="p-2 rounded-lg bg-slate-50 border border-slate-100">
                      <div className="flex justify-between font-semibold text-slate-800">
                        <span>{t.tx_id}</span>
                        <span>{Number(t.amount_gel).toFixed(0)} ₾</span>
                      </div>
                      <div className="text-[11px] text-slate-600 truncate">{t.item_name}</div>
                      <div className="text-[10px] text-slate-500 mt-0.5">სტატუსი: {t.status}</div>
                    </div>
                  ))
                ))}

              {activeTab === "sessions" &&
                (filteredSessions.length === 0 ? (
                  <p className="text-slate-400 text-center py-4">სესიები არ მოიძებნა.</p>
                ) : (
                  filteredSessions.map((s) => (
                    <div key={s.id} className="p-2 rounded-lg bg-slate-50 border border-slate-100">
                      <div className="flex justify-between font-semibold text-slate-800">
                        <span>{s.tx_id}</span>
                        <span>{s.status}</span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {Number(s.amount_gel).toFixed(0)} ₾ {s.failure_code ? `• ${s.failure_code}` : ""}
                      </div>
                    </div>
                  ))
                ))}
            </div>
          </div>

          <form onSubmit={handleRefundSubmit} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
            <div className="flex items-center gap-2 mb-1">
              <RotateCcw className="w-4 h-4 text-purple-600" />
              <h2 className="font-semibold text-sm text-slate-900">ნივთის დაბრუნება და ანაზღაურება</h2>
            </div>
            <p className="text-[11px] text-slate-500 mb-3">
              დაზიანებული ნივთის ფოტო-შემოწმება და სიმულირებული ანაზღაურება
            </p>

            <div className="grid grid-cols-2 gap-2 mb-2.5">
              <div>
                <label className="block text-[10px] text-slate-500 mb-1">შეკვეთის ნომერი</label>
                <input
                  type="text"
                  value={refundTxId}
                  onChange={(e) => setRefundTxId(e.target.value)}
                  className="w-full text-xs border border-slate-200 rounded-lg px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-500 mb-1">გადახდის კოდი</label>
                <input
                  type="text"
                  value={refundCode}
                  onChange={(e) => setRefundCode(e.target.value)}
                  className="w-full text-xs border border-slate-200 rounded-lg px-2.5 py-1.5"
                />
              </div>
            </div>

            <label className="block border border-dashed border-slate-300 rounded-xl p-3 text-center cursor-pointer hover:bg-slate-50 mb-3">
              <Upload className="w-4 h-4 text-slate-400 mx-auto mb-1" />
              <span className="text-[11px] text-slate-600 block">
                {refundFile ? refundFile.name : "ატვირთეთ დაზიანებული პროდუქტის ფოტო"}
              </span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => setRefundFile(e.target.files?.[0] || null)}
              />
            </label>

            <button
              type="submit"
              disabled={refundLoading}
              className="w-full py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-60 text-white text-xs font-semibold"
            >
              {refundLoading ? "მოწმდება..." : "შემოწმება და თანხის დაბრუნება"}
            </button>

            {refundResult && (
              <div
                className={`mt-3 p-2.5 rounded-xl text-xs border ${
                  refundResult.approved
                    ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                    : "bg-rose-50 border-rose-200 text-rose-900"
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold">
                  {refundResult.approved ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <XCircle className="w-4 h-4 text-rose-600" />
                  )}
                  <span>{refundResult.approved ? "დაბრუნება დადასტურდა (სიმულაცია)" : "დაბრუნება უარყოფილია"}</span>
                </div>
                <p className="text-[11px] mt-1">{refundResult.reason_ka}</p>
              </div>
            )}
          </form>
        </section>
      </main>

      <footer className="bg-white border-t border-slate-200 px-6 py-2.5 text-[11px] text-slate-500 flex justify-between">
        <span>GE-Guard Pay v2.0 • ელფოსტის დადასტურება + AP2 Firewall + Payment Simulator</span>
        <span>API: {API_BASE}</span>
      </footer>
    </div>
  );
}

export default App;
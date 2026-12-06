import React, { useEffect, useMemo, useState } from 'react';
import { getProductPhotoDataUrl } from './productImages';
import {
  Search,
  SlidersHorizontal,
  Smartphone,
  Laptop,
  Headphones,
  Tv,
  LayoutGrid,
  ShieldCheck,
  ExternalLink,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  RotateCcw,
  Wallet,
  ChevronDown,
} from 'lucide-react';

export interface StoreProduct {
  id: string;
  product_id?: string;
  name: string;
  price_gel: number;
  merchant: string;
  category?: string;
  description?: string;
  image_url?: string;
}

interface StorefrontViewProps {
  products: StoreProduct[];
  remainingBalance: number;
  maxSingleTx: number;
  dailyLimit: number;
  spentToday: number;
  onBalanceUpdate: (data: any) => void;
  onTransactionCreated: (txId?: string) => void;
  onSwitchToWallet: () => void;
}

interface PurchaseFeedback {
  productName: string;
  decision: 'ALLOW' | 'ESCALATE' | 'BLOCK';
  replyKa: string;
  txId?: string;
  tbcPayId?: string;
  checkoutUrl?: string;
  requiresHitl?: boolean;
  amountGel?: number;
  hitlResolved?: boolean;
}

function formatMoney(v: number) {
  return Math.round(v).toLocaleString('en-US').replace(/,/g, ' ');
}

const PAGE_SIZE = 9;

const CATEGORY_LABELS: Record<string, { label: string; icon: React.ReactNode }> = {
  ALL: { label: 'ყველა პროდუქტი', icon: <LayoutGrid className="w-4 h-4" /> },
  Smartphones: { label: 'სმარტფონები', icon: <Smartphone className="w-4 h-4" /> },
  Computers: { label: 'ლეპტოპები & კომპიუტერები', icon: <Laptop className="w-4 h-4" /> },
  Audio: { label: 'აუდიო & ყურსასმენები', icon: <Headphones className="w-4 h-4" /> },
  Electronics: { label: 'სმარტ საათები & TV', icon: <Tv className="w-4 h-4" /> },
};

export default function StorefrontView({
  products,
  remainingBalance,
  maxSingleTx,
  dailyLimit,
  spentToday,
  onBalanceUpdate,
  onTransactionCreated,
  onSwitchToWallet,
}: StorefrontViewProps) {
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [selectedMerchant, setSelectedMerchant] = useState<string>('ALL');
  const [minPrice, setMinPrice] = useState<string>('');
  const [maxPrice, setMaxPrice] = useState<string>('');
  const [onlyWithinLimit, setOnlyWithinLimit] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<'default' | 'price_asc' | 'price_desc'>('default');
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_SIZE);

  const [buyingId, setBuyingId] = useState<string>('');
  const [confirmingTxId, setConfirmingTxId] = useState<string>('');
  const [feedback, setFeedback] = useState<PurchaseFeedback | null>(null);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [searchQuery, selectedCategory, selectedMerchant, minPrice, maxPrice, onlyWithinLimit, sortBy]);

  const merchants = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (p.merchant) set.add(p.merchant);
    });
    return Array.from(set);
  }, [products]);

  const categories = useMemo(() => {
    const set = new Set<string>(['Smartphones', 'Computers', 'Audio', 'Electronics']);
    products.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return ['ALL', ...Array.from(set)];
  }, [products]);

  const escalationCeiling = Math.round(maxSingleTx * 1.1);
  const remainingDaily = Math.max(0, dailyLimit - spentToday);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const min = minPrice !== '' ? Number(minPrice) : 0;
    const max = maxPrice !== '' ? Number(maxPrice) : Infinity;

    const list = products.filter((p) => {
      if (selectedCategory !== 'ALL' && p.category !== selectedCategory) return false;
      if (selectedMerchant !== 'ALL' && p.merchant !== selectedMerchant) return false;
      if (p.price_gel < min || p.price_gel > max) return false;
      if (onlyWithinLimit) {
        if (p.price_gel > escalationCeiling || p.price_gel > remainingDaily || p.price_gel > remainingBalance) {
          return false;
        }
      }
      if (q) {
        const hay = `${p.name} ${p.merchant} ${p.category || ''} ${p.description || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === 'price_asc') {
      return [...list].sort((a, b) => a.price_gel - b.price_gel);
    }
    if (sortBy === 'price_desc') {
      return [...list].sort((a, b) => b.price_gel - a.price_gel);
    }
    return list;
  }, [
    products,
    searchQuery,
    selectedCategory,
    selectedMerchant,
    minPrice,
    maxPrice,
    onlyWithinLimit,
    sortBy,
    escalationCeiling,
    remainingDaily,
    remainingBalance,
  ]);

  const displayedProducts = useMemo(
    () => filteredProducts.slice(0, visibleCount),
    [filteredProducts, visibleCount]
  );

  const remainingToShow = Math.max(0, filteredProducts.length - displayedProducts.length);

  const getGuardBadge = (price: number) => {
    if (price > remainingBalance || price > remainingDaily || price > escalationCeiling) {
      return {
        label: 'ლიმიტს აჭარბებს',
        cls: 'bg-rose-50 text-rose-700 border-rose-200',
      };
    }
    if (price > maxSingleTx) {
      return {
        label: '+10% დადასტურებით',
        cls: 'bg-amber-50 text-amber-800 border-amber-200',
      };
    }
    return {
      label: 'TBC მყისიერი გადახდა',
      cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    };
  };

  const handleDirectBuy = async (product: StoreProduct) => {
    if (buyingId) return;
    setBuyingId(product.id);
    try {
      const res = await fetch('http://127.0.0.1:8000/api/agent/purchase', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          product_id: product.id,
          raw_user_message: `მაღაზიიდან შესყიდვა: ${product.name}`,
        }),
      });
      const data = await res.json();
      if (data.budget) onBalanceUpdate(data.budget);
      onTransactionCreated(data.tx_id);

      setFeedback({
        productName: product.name,
        decision: (data.decision || 'BLOCK') as 'ALLOW' | 'ESCALATE' | 'BLOCK',
        replyKa: data.reply_ka || 'ოპერაცია დამუშავდა.',
        txId: data.tx_id,
        tbcPayId: data.tbc_pay_id,
        checkoutUrl: data.checkout_url,
        requiresHitl: Boolean(data.requires_hitl_confirm),
        amountGel: data.amount_gel || product.price_gel,
      });
    } catch {
      setFeedback({
        productName: product.name,
        decision: 'BLOCK',
        replyKa: '⚠️ სერვერთან კავშირი ვერ მოხერხდა.',
      });
    } finally {
      setBuyingId('');
    }
  };

  const handleHitlApprove = async (txId: string, approved: boolean) => {
    if (confirmingTxId) return;
    setConfirmingTxId(txId);
    try {
      const res = await fetch('http://127.0.0.1:8000/api/hitl/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tx_id: txId, approved }),
      });
      const data = await res.json();
      if (data.budget) onBalanceUpdate(data.budget);
      onTransactionCreated(txId);

      setFeedback((prev) =>
        prev
          ? {
              ...prev,
              decision: (data.decision || 'ALLOW') as 'ALLOW' | 'BLOCK',
              replyKa: data.reply_ka || 'დადასტურებულია.',
              tbcPayId: data.tbc_pay_id,
              checkoutUrl: data.checkout_url,
              requiresHitl: false,
              hitlResolved: true,
            }
          : null
      );
    } finally {
      setConfirmingTxId('');
    }
  };

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedCategory('ALL');
    setSelectedMerchant('ALL');
    setMinPrice('');
    setMaxPrice('');
    setOnlyWithinLimit(false);
    setSortBy('default');
    setVisibleCount(PAGE_SIZE);
  };

  return (
    <div className="max-w-[1440px] w-full mx-auto p-5 space-y-5">
      {/* Store Top Banner + Live Guard Balance Strip */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="px-3 py-1.5 rounded-xl bg-[#007a55] text-white font-extrabold text-sm tracking-wide">
            GE-GUARD • STORE
          </div>
          <div>
            <h2 className="font-bold text-base text-slate-900">
              ციფრული ტექნიკის ონლაინ მაღაზია • TBC TPay Checkout
            </h2>
            <p className="text-xs text-slate-500">
              შეარჩიეთ ტექნიკა ფილტრებით და გადაიხადეთ პირდაპირ GE-Guard AP2 საფულით
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs flex items-center gap-3">
            <Wallet className="w-4 h-4 text-emerald-400" />
            <div>
              <span className="text-slate-400">ბარათის ბალანსი: </span>
              <span className="font-bold text-sm text-emerald-400">{formatMoney(remainingBalance)} ₾</span>
            </div>
            <span className="text-slate-600">|</span>
            <div>
              <span className="text-slate-400">ერთჯერადი: </span>
              <span className="font-semibold">{formatMoney(maxSingleTx)} ₾</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onSwitchToWallet}
            className="px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            ლიმიტების შეცვლა →
          </button>
        </div>
      </div>

      {/* Purchase / Escalation / Block Live Banner */}
      {feedback && (
        <div
          className={`rounded-2xl border p-4 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4 ${
            feedback.decision === 'ALLOW'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
              : feedback.decision === 'ESCALATE'
              ? 'bg-amber-50 border-amber-300 text-amber-950'
              : 'bg-rose-50 border-rose-200 text-rose-950'
          }`}
        >
          <div className="space-y-1">
            <div className="flex items-center gap-2 font-bold text-sm">
              {feedback.decision === 'ALLOW' && <CheckCircle2 className="w-5 h-5 text-emerald-600" />}
              {feedback.decision === 'ESCALATE' && <AlertTriangle className="w-5 h-5 text-amber-600" />}
              {feedback.decision === 'BLOCK' && <XCircle className="w-5 h-5 text-rose-600" />}
              <span>{feedback.productName}</span>
            </div>
            <p className="text-xs whitespace-pre-line">{feedback.replyKa}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {feedback.requiresHitl && feedback.txId && !feedback.hitlResolved && (
              <>
                <button
                  type="button"
                  onClick={() => handleHitlApprove(feedback.txId!, true)}
                  disabled={confirmingTxId === feedback.txId}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                >
                  ✅ დადასტურება და TBC გადახდა
                </button>
                <button
                  type="button"
                  onClick={() => handleHitlApprove(feedback.txId!, false)}
                  disabled={confirmingTxId === feedback.txId}
                  className="px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
                >
                  უარყოფა
                </button>
              </>
            )}

            {feedback.checkoutUrl && (
              <a
                href={feedback.checkoutUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#009fe3] hover:bg-[#0086c3] text-white text-xs font-semibold"
              >
                💳 TBC გადახდის გვერდი
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}

            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="px-3 py-2 rounded-xl bg-white/80 border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-white cursor-pointer"
            >
              დახურვა
            </button>
          </div>
        </div>
      )}

      {/* Main Catalog Grid: Left Filters + Right Product Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Sidebar Filters */}
        <aside className="lg:col-span-3 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
              <SlidersHorizontal className="w-4 h-4 text-[#007a55]" />
              <span>ფილტრები</span>
            </div>
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-[#007a55] cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              გასუფთავება
            </button>
          </div>

          {/* Categories */}
          <div>
            <div className="text-xs font-bold text-slate-700 mb-2">კატეგორიები</div>
            <div className="space-y-1">
              {categories.map((cat) => {
                const info = CATEGORY_LABELS[cat] || { label: cat, icon: <LayoutGrid className="w-4 h-4" /> };
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                      active
                        ? 'bg-[#007a55] text-white'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {info.icon}
                    <span>{info.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Price Range */}
          <div className="pt-3 border-t border-slate-100">
            <div className="text-xs font-bold text-slate-700 mb-2">ფასი (₾)</div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                value={minPrice}
                onChange={(e) => setMinPrice(e.target.value)}
                placeholder="დან (₾)"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:outline-none focus:border-[#007a55]"
              />
              <input
                type="number"
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                placeholder="მდე (₾)"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:outline-none focus:border-[#007a55]"
              />
            </div>
            <div className="flex flex-wrap gap-1.5 mt-2">
              {[
                { label: '1000 ₾-მდე', min: '', max: '1000' },
                { label: '1000 - 3000 ₾', min: '1000', max: '3000' },
                { label: '3000 ₾ +', min: '3000', max: '' },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setMinPrice(preset.min);
                    setMaxPrice(preset.max);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-emerald-50 hover:text-[#007a55] text-[11px] font-medium text-slate-700 cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Merchants */}
          <div className="pt-3 border-t border-slate-100">
            <div className="text-xs font-bold text-slate-700 mb-2">მაღაზია / მერჩანტი</div>
            <div className="space-y-1.5">
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="radio"
                  name="merchant"
                  checked={selectedMerchant === 'ALL'}
                  onChange={() => setSelectedMerchant('ALL')}
                  className="accent-[#007a55]"
                />
                <span>ყველა მაღაზია</span>
              </label>
              {merchants.map((m) => (
                <label key={m} className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="radio"
                    name="merchant"
                    checked={selectedMerchant === m}
                    onChange={() => setSelectedMerchant(m)}
                    className="accent-[#007a55]"
                  />
                  <span>{m}</span>
                </label>
              ))}
            </div>
          </div>

          {/* GE-Guard Smart Filter */}
          <div className="pt-3 border-t border-slate-100">
            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-emerald-50/80 border border-emerald-200 cursor-pointer">
              <input
                type="checkbox"
                checked={onlyWithinLimit}
                onChange={(e) => setOnlyWithinLimit(e.target.checked)}
                className="mt-0.5 accent-[#007a55]"
              />
              <div className="text-xs">
                <div className="font-bold text-emerald-900">მხოლოდ ჩემს ლიმიტში</div>
                <div className="text-[11px] text-emerald-700">
                  აჩვენე მხოლოდ ის ნივთები, რასაც AP2 მანდატი ადასტურებს
                </div>
              </div>
            </label>
          </div>
        </aside>

        {/* Right Product Catalog Grid */}
        <section className="lg:col-span-9 space-y-4">
          {/* Search & Sort Bar */}
          <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-sm flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ძიება მაღაზიის კატალოგში (მაგ. iPhone, Samsung, MacBook, Sony)..."
                className="w-full rounded-xl border border-slate-200 pl-10 pr-4 py-2 text-xs focus:outline-none focus:border-[#007a55]"
              />
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500 whitespace-nowrap">
                ნაჩვენებია: <b>{displayedProducts.length}</b> / {filteredProducts.length}
              </span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 bg-white focus:outline-none focus:border-[#007a55]"
              >
                <option value="default">სორტირება: პოპულარული</option>
                <option value="price_asc">ფასი: ზრდადობით</option>
                <option value="price_desc">ფასი: კლებადობით</option>
              </select>
            </div>
          </div>

          {/* Product Cards Grid */}
          {filteredProducts.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
              <p className="font-bold text-sm text-slate-800">არჩეული ფილტრებით პროდუქტი ვერ მოიძებნა</p>
              <button
                type="button"
                onClick={resetFilters}
                className="px-4 py-2 rounded-xl bg-[#007a55] text-white text-xs font-semibold cursor-pointer"
              >
                ფილტრების გასუფთავება
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                {displayedProducts.map((product) => {
                  const badge = getGuardBadge(product.price_gel);
                  return (
                    <div
                      key={product.id}
                      className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs hover:shadow-md transition flex flex-col justify-between"
                    >
                      <div>
                        {/* Image + Top Badges */}
                        <div className="relative bg-slate-100 h-44 overflow-hidden">
                          {product.image_url && (
                            <img
                              src={product.image_url}
                              alt={product.name}
                              className="w-full h-full object-cover hover:scale-105 transition duration-300"
                             onError={(e) => { const img = e.currentTarget; if (!img.dataset.fb) { img.dataset.fb = '1'; img.src = getProductPhotoDataUrl({ name: img.alt || 'Product' }); } }} />
                          )}
                          <span className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-lg bg-slate-900/85 text-white text-[11px] font-semibold">
                            {product.merchant}
                          </span>
                          <span
                            className={`absolute bottom-2.5 left-2.5 px-2.5 py-0.5 rounded-full border text-[10px] font-bold ${badge.cls}`}
                          >
                            {badge.label}
                          </span>
                        </div>

                        {/* Title & Description */}
                        <div className="p-4">
                          <div className="text-[11px] font-semibold text-[#007a55] uppercase tracking-wide">
                            {product.category || 'Electronics'}
                          </div>
                          <h3 className="font-bold text-sm text-slate-900 mt-0.5 line-clamp-1">
                            {product.name}
                          </h3>
                          {product.description && (
                            <p className="text-xs text-slate-500 mt-1.5 line-clamp-2">
                              {product.description}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Price + TBC Pay Button */}
                      <div className="px-4 pb-4 pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                        <div>
                          <div className="text-[10px] text-slate-400">ფასი</div>
                          <div className="text-lg font-extrabold text-slate-900">
                            {formatMoney(product.price_gel)} ₾
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleDirectBuy(product)}
                          disabled={buyingId === product.id}
                          className="px-4 py-2.5 rounded-xl bg-[#007a55] hover:bg-[#006344] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60"
                        >
                          <ShieldCheck className="w-4 h-4" />
                          {buyingId === product.id ? 'მუშავდება...' : 'TBC ყიდვა'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* See More Button */}
              {remainingToShow > 0 && (
                <div className="pt-2 flex flex-col items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                    className="px-6 py-2.5 rounded-xl bg-white hover:bg-emerald-50 border border-slate-300 hover:border-[#007a55] text-slate-800 hover:text-[#007a55] text-xs font-bold inline-flex items-center gap-2 shadow-xs transition cursor-pointer"
                  >
                    <span>See more • მეტის ნახვა (დარჩენილია {remainingToShow})</span>
                    <ChevronDown className="w-4 h-4" />
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
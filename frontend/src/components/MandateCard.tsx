import { useState } from 'react';
import { Wallet, Lock, CheckCircle2, Globe, ShieldCheck, X, Sparkles } from 'lucide-react';
import { Language, translations } from '../i18n';
import { BudgetSettings } from '../types';

interface MandateCardProps {
  lang: Language;
  darkMode: boolean;
  settings: BudgetSettings;
  spentToday: number;
  onSaveSettings: (newSettings: BudgetSettings) => Promise<void>;
}

export function MandateCard({
  lang,
  darkMode,
  settings,
  spentToday,
  onSaveSettings,
}: MandateCardProps) {
  const t = translations[lang];
  const [maxBudget, setMaxBudget] = useState<number>(settings.max_budget);
  const [dailyBudget, setDailyBudget] = useState<number>(settings.daily_budget);
  const [validityMinutes, setValidityMinutes] = useState<number>(settings.validity_minutes);
  const [showSummaryModal, setShowSummaryModal] = useState(false);

  const remainingDaily = Math.max(0, settings.daily_budget - spentToday);
  const progressPercent = Math.min(100, (spentToday / Math.max(1, settings.daily_budget)) * 100);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const updated: BudgetSettings = {
      max_budget: maxBudget,
      daily_budget: dailyBudget,
      validity_minutes: validityMinutes,
      user_email: settings.user_email,
    };
    await onSaveSettings(updated);
    setShowSummaryModal(true);
  };

  return (
    <>
      <div
        className={`rounded-2xl border p-5 transition-colors ${
          darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-xs'
        }`}
      >
        <div className="flex items-start gap-3 mb-4">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
              darkMode ? 'bg-emerald-500/15 text-emerald-400' : 'bg-emerald-50 text-emerald-600'
            }`}
          >
            <Wallet className="w-4 h-4" />
          </div>
          <div>
            <h2 className="font-bold text-sm">{t.limitTitle}</h2>
            <p className={`text-xs mt-0.5 ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
              {t.limitSubtitle}
            </p>
          </div>
        </div>

        {/* დღიური ბიუჯეტის ცოცხალი პროგრეს-ბარი */}
        <div
          className={`p-3 rounded-xl border mb-4 ${
            darkMode ? 'bg-slate-950/70 border-slate-800' : 'bg-slate-50 border-slate-200/80'
          }`}
        >
          <div className="flex items-center justify-between text-[11px] mb-1.5">
            <span className={darkMode ? 'text-slate-400' : 'text-slate-500'}>
              {t.dailySpentLabel} <strong className="text-emerald-500">{spentToday.toFixed(0)} ₾</strong>
            </span>
            <span className={darkMode ? 'text-slate-400' : 'text-slate-500'}>
              {t.dailyRemainingLabel}{' '}
              <strong className={darkMode ? 'text-slate-200' : 'text-slate-800'}>
                {remainingDaily.toFixed(0)} ₾
              </strong>
            </span>
          </div>
          <div
            className={`w-full h-2 rounded-full overflow-hidden ${
              darkMode ? 'bg-slate-800' : 'bg-slate-200'
            }`}
          >
            <div
              className="h-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* ერთჯერადი ავტონომიური ლიმიტი */}
          <div>
            <div className="flex items-center justify-between text-xs font-medium mb-2">
              <span className={darkMode ? 'text-slate-300' : 'text-slate-600'}>
                {t.maxBudgetLabel}
              </span>
              <span className="font-bold text-emerald-500">{maxBudget} ₾</span>
            </div>
            <input
              type="range"
              min={50}
              max={2000}
              step={10}
              value={maxBudget}
              onChange={(e) => setMaxBudget(Number(e.target.value))}
              className="w-full accent-emerald-500 cursor-pointer mb-2"
            />
            <input
              type="number"
              min={10}
              max={10000}
              value={maxBudget}
              onChange={(e) => setMaxBudget(Number(e.target.value))}
              className={`w-full px-3 py-2 rounded-xl border text-sm font-medium outline-none transition-colors ${
                darkMode
                  ? 'bg-slate-950 border-slate-800 text-slate-100 focus:border-emerald-500'
                  : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-emerald-500'
              }`}
            />
          </div>

          {/* დღიური მაქსიმალური ბიუჯეტი */}
          <div>
            <div className="flex items-center justify-between text-xs font-medium mb-1.5">
              <span className={darkMode ? 'text-slate-300' : 'text-slate-600'}>
                {t.dailyBudgetLabel}
              </span>
              <span className="font-semibold text-slate-400">{dailyBudget} ₾</span>
            </div>
            <input
              type="number"
              min={50}
              max={20000}
              value={dailyBudget}
              onChange={(e) => setDailyBudget(Number(e.target.value))}
              className={`w-full px-3 py-2 rounded-xl border text-sm font-medium outline-none transition-colors ${
                darkMode
                  ? 'bg-slate-950 border-slate-800 text-slate-100 focus:border-emerald-500'
                  : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-emerald-500'
              }`}
            />
          </div>

          {/* შეუზღუდავი კატეგორიების ინფორმაცია */}
          <div
            className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border text-xs ${
              darkMode
                ? 'bg-slate-950/70 border-slate-800 text-slate-300'
                : 'bg-slate-50 border-slate-200/80 text-slate-600'
            }`}
          >
            <Globe className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>{t.allCategoriesNote}</span>
          </div>

          {/* მოქმედების ვადა */}
          <div>
            <label
              className={`block text-xs font-medium mb-1.5 ${
                darkMode ? 'text-slate-300' : 'text-slate-600'
              }`}
            >
              {t.validityLabel}
            </label>
            <select
              value={validityMinutes}
              onChange={(e) => setValidityMinutes(Number(e.target.value))}
              className={`w-full px-3 py-2 rounded-xl border text-sm outline-none cursor-pointer ${
                darkMode
                  ? 'bg-slate-950 border-slate-800 text-slate-100'
                  : 'bg-slate-50 border-slate-200 text-slate-900'
              }`}
            >
              <option value={15}>15 {t.minutesUnit}</option>
              <option value={30}>30 {t.minutesUnit}</option>
              <option value={60}>60 {t.minutesUnit}</option>
            </select>
          </div>

          <button
            type="submit"
            className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm transition-colors shadow-xs cursor-pointer"
          >
            {t.saveLimitsBtn}
          </button>

          <div
            className={`flex items-center justify-center gap-1.5 pt-1 text-[11px] ${
              darkMode ? 'text-slate-500' : 'text-slate-400'
            }`}
          >
            <Lock className="w-3 h-3 text-emerald-500" />
            <span>{t.serverPolicyNote}</span>
          </div>
        </form>
      </div>

      {/* ამომხტარი შემაჯამებელი ფანჯარა (Active Limits Passport Modal) */}
      {showSummaryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div
            className={`w-full max-w-md rounded-2xl border p-6 shadow-2xl transition-all ${
              darkMode
                ? 'bg-slate-900 border-slate-700 text-slate-100'
                : 'bg-white border-slate-200 text-slate-900'
            }`}
          >
            <div className="flex items-start justify-between gap-3 mb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base">{t.summaryModalTitle}</h3>
                  <p className={`text-xs ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                    {t.summaryModalSubtitle}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowSummaryModal(false)}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                  darkMode ? 'hover:bg-slate-800 text-slate-400' : 'hover:bg-slate-100 text-slate-500'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* ლიმიტების ბუკეტი / შემაჯამებელი ცხრილი */}
            <div
              className={`rounded-xl border divide-y mb-4 text-xs ${
                darkMode
                  ? 'bg-slate-950/80 border-slate-800 divide-slate-800'
                  : 'bg-slate-50 border-slate-200 divide-slate-200'
              }`}
            >
              <div className="flex items-center justify-between px-4 py-3">
                <span className={darkMode ? 'text-slate-400' : 'text-slate-600'}>
                  {t.summarySingleRow}
                </span>
                <span className="font-bold text-sm text-emerald-500">{maxBudget} ₾</span>
              </div>
              <div className="flex items-center justify-between px-4 py-3">
                <span className={darkMode ? 'text-slate-400' : 'text-slate-600'}>
                  {t.summaryDailyRow}
                </span>
                <span className="font-bold text-sm">{dailyBudget} ₾</span>
              </div>
              <div className="flex items-center justify-between px-4 py-3">
                <span className={darkMode ? 'text-slate-400' : 'text-slate-600'}>
                  {t.summaryRemainingRow}
                </span>
                <span className="font-bold text-sm text-indigo-400">
                  {Math.max(0, dailyBudget - spentToday)} ₾
                </span>
              </div>
              <div className="flex items-center justify-between px-4 py-3">
                <span className={darkMode ? 'text-slate-400' : 'text-slate-600'}>
                  {t.summaryValidityRow}
                </span>
                <span className="font-semibold">
                  {validityMinutes} {t.minutesUnit}
                </span>
              </div>
            </div>

            <div
              className={`flex items-start gap-2.5 p-3 rounded-xl text-xs leading-relaxed mb-5 ${
                darkMode
                  ? 'bg-emerald-950/30 border border-emerald-800/50 text-emerald-200'
                  : 'bg-emerald-50 border border-emerald-200 text-emerald-900'
              }`}
            >
              <Sparkles className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
              <span>{t.summaryAgentNote}</span>
            </div>

            <button
              type="button"
              onClick={() => setShowSummaryModal(false)}
              className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{t.summaryConfirmBtn}</span>
            </button>
          </div>
        </div>
      )}
    </>
  );
}
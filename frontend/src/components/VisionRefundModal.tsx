import { useState } from 'react';
import { Camera, Upload, CheckCircle2, XCircle } from 'lucide-react';
import { Language, translations } from '../i18n';
import { RefundResult } from '../types';

interface VisionRefundModalProps {
  lang: Language;
  darkMode: boolean;
  onInspectRefund: (file: File, orderNumber: string, paymentRef: string) => Promise<RefundResult>;
}

export function VisionRefundModal({ lang, darkMode, onInspectRefund }: VisionRefundModalProps) {
  const t = translations[lang];
  const [orderNumber, setOrderNumber] = useState('ORD-2026-001');
  const [paymentRef, setPaymentRef] = useState('PAY-2026-001');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<RefundResult | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0] || null;
    setFile(selected);
    setResult(null);
    if (selected) {
      setPreview(URL.createObjectURL(selected));
    } else {
      setPreview(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    setLoading(true);
    try {
      const res = await onInspectRefund(file, orderNumber, paymentRef);
      setResult(res);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className={`rounded-2xl border p-5 transition-colors ${
        darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-xs'
      }`}
    >
      <div className="flex items-start gap-2.5 mb-4">
        <div
          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
            darkMode ? 'bg-indigo-500/15 text-indigo-400' : 'bg-indigo-50 text-indigo-600'
          }`}
        >
          <Camera className="w-4 h-4" />
        </div>
        <div>
          <h2 className="font-bold text-sm">{t.returnTitle}</h2>
          <p className={`text-xs ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
            {t.returnSubtitle}
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label
              className={`block text-[11px] font-medium mb-1 ${
                darkMode ? 'text-slate-400' : 'text-slate-600'
              }`}
            >
              {t.orderNumberLabel}
            </label>
            <input
              type="text"
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value)}
              className={`w-full px-2.5 py-1.5 rounded-lg border text-xs outline-none ${
                darkMode
                  ? 'bg-slate-950 border-slate-800 text-slate-100'
                  : 'bg-slate-50 border-slate-200 text-slate-900'
              }`}
            />
          </div>

          <div>
            <label
              className={`block text-[11px] font-medium mb-1 ${
                darkMode ? 'text-slate-400' : 'text-slate-600'
              }`}
            >
              {t.paymentRefLabel}
            </label>
            <input
              type="text"
              value={paymentRef}
              onChange={(e) => setPaymentRef(e.target.value)}
              className={`w-full px-2.5 py-1.5 rounded-lg border text-xs outline-none ${
                darkMode
                  ? 'bg-slate-950 border-slate-800 text-slate-100'
                  : 'bg-slate-50 border-slate-200 text-slate-900'
              }`}
            />
          </div>
        </div>

        <label
          className={`flex flex-col items-center justify-center p-4 rounded-xl border border-dashed cursor-pointer transition-colors ${
            darkMode
              ? 'border-slate-700 bg-slate-950/60 hover:border-indigo-500'
              : 'border-slate-300 bg-slate-50 hover:border-indigo-500'
          }`}
        >
          {preview ? (
            <img src={preview} alt="Preview" className="h-20 object-contain rounded-lg mb-1" />
          ) : (
            <Upload className="w-5 h-5 text-slate-400 mb-1" />
          )}
          <span className="text-xs font-medium text-center">
            {file ? file.name : t.uploadPrompt}
          </span>
          <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
        </label>

        {result && (
          <div
            className={`p-3 rounded-xl border text-xs ${
              result.approved
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-500'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-500'
            }`}
          >
            <div className="flex items-center gap-1.5 font-bold mb-1">
              {result.approved ? (
                <CheckCircle2 className="w-4 h-4" />
              ) : (
                <XCircle className="w-4 h-4" />
              )}
              <span>{result.approved ? t.refundApprovedTitle : t.refundRejectedTitle}</span>
            </div>
            <p className="opacity-90">{lang === 'ka' ? result.reason_ka : result.reason_en}</p>
          </div>
        )}

        <button
          type="submit"
          disabled={!file || loading}
          className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-semibold text-xs transition-colors cursor-pointer"
        >
          {loading ? t.checkingPhoto : t.inspectRefundBtn}
        </button>
      </form>
    </div>
  );
}
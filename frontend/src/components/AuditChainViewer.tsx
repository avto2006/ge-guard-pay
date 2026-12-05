import { useState } from 'react';
import { ShieldCheck, Search, History } from 'lucide-react';
import { Language, translations } from '../i18n';
import { ActivityEntry } from '../types';

interface AuditChainViewerProps {
  lang: Language;
  darkMode: boolean;
  entries: ActivityEntry[];
}

export function AuditChainViewer({ lang, darkMode, entries }: AuditChainViewerProps) {
  const t = translations[lang];
  const [query, setQuery] = useState('');

  const filtered = entries.filter((item) => {
    const title = lang === 'ka' ? item.title_ka : item.title_en;
    return (
      title.toLowerCase().includes(query.toLowerCase()) ||
      item.reference.toLowerCase().includes(query.toLowerCase())
    );
  });

  return (
    <div
      className={`rounded-2xl border p-5 transition-colors ${
        darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-xs'
      }`}
    >
      <div className="flex items-start justify-between gap-2 mb-3">
        <div className="flex items-start gap-2.5">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
              darkMode ? 'bg-emerald-500/15 text-emerald-400' : 'bg-emerald-50 text-emerald-600'
            }`}
          >
            <History className="w-4 h-4" />
          </div>
          <div>
            <h2 className="font-bold text-sm">{t.historyTitle}</h2>
            <p className={`text-xs ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
              {t.historySubtitle}
            </p>
          </div>
        </div>

        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-500">
          <ShieldCheck className="w-3.5 h-3.5" />
          {t.verifiedBadge}
        </span>
      </div>

      {/* Search */}
      <div className="relative mb-3">
        <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t.searchPlaceholder}
          className={`w-full pl-8 pr-3 py-2 rounded-xl border text-xs outline-none ${
            darkMode
              ? 'bg-slate-950 border-slate-800 text-slate-100'
              : 'bg-slate-50 border-slate-200 text-slate-900'
          }`}
        />
      </div>

      {/* List */}
      <div className="space-y-2 max-h-56 overflow-y-auto">
        {filtered.length === 0 ? (
          <p className={`text-xs text-center py-6 ${darkMode ? 'text-slate-500' : 'text-slate-400'}`}>
            {t.emptyHistory}
          </p>
        ) : (
          filtered.map((item) => (
            <div
              key={item.id}
              className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                darkMode
                  ? 'bg-slate-950/70 border-slate-800'
                  : 'bg-slate-50 border-slate-200/80'
              }`}
            >
              <div>
                <p className="font-semibold">{lang === 'ka' ? item.title_ka : item.title_en}</p>
                <p className={`text-[11px] mt-0.5 ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                  {item.reference} • {item.timestamp}
                </p>
              </div>
              <div className="text-right">
                <p className="font-bold">{item.amount_gel.toFixed(2)} ₾</p>
                <span
                  className={`inline-block mt-0.5 text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                    item.status === 'APPROVED'
                      ? 'bg-emerald-500/15 text-emerald-500'
                      : item.status === 'PENDING'
                      ? 'bg-amber-500/15 text-amber-500'
                      : 'bg-rose-500/15 text-rose-500'
                  }`}
                >
                  {item.status === 'APPROVED'
                    ? t.badgeApproved
                    : item.status === 'PENDING'
                    ? t.badgePending
                    : t.badgeBlocked}
                </span>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
import { ShieldCheck, Sun, Moon } from 'lucide-react';
import { Language, translations } from '../i18n';

interface NavbarProps {
  lang: Language;
  onToggleLang: (lang: Language) => void;
  darkMode: boolean;
  onToggleTheme: () => void;
}

export function Navbar({ lang, onToggleLang, darkMode, onToggleTheme }: NavbarProps) {
  const t = translations[lang];

  return (
    <header
      className={`sticky top-0 z-30 border-b backdrop-blur-md transition-colors ${
        darkMode
          ? 'bg-slate-950/90 border-slate-800 text-slate-100'
          : 'bg-white/90 border-slate-200 text-slate-900'
      }`}
    >
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        {/* Brand */}
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500 flex items-center justify-center text-white shadow-sm">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-base tracking-tight">{t.appTitle}</span>
              <span
                className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                  darkMode
                    ? 'bg-emerald-500/15 text-emerald-400'
                    : 'bg-emerald-50 text-emerald-700'
                }`}
              >
                v2.0
              </span>
            </div>
            <p className={`text-xs ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
              {t.appSubtitle}
            </p>
          </div>
        </div>

        {/* Right controls: Session badge + Language + Theme */}
        <div className="flex items-center gap-3">
          <div
            className={`hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium border ${
              darkMode
                ? 'bg-emerald-950/40 border-emerald-800/60 text-emerald-400'
                : 'bg-emerald-50 border-emerald-200 text-emerald-700'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            {t.protectedSession}
          </div>

          {/* Language Switcher */}
          <div
            className={`flex items-center p-1 rounded-xl border text-xs font-semibold ${
              darkMode ? 'bg-slate-900 border-slate-800' : 'bg-slate-100 border-slate-200'
            }`}
          >
            <button
              type="button"
              onClick={() => onToggleLang('ka')}
              className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                lang === 'ka'
                  ? darkMode
                    ? 'bg-slate-800 text-white shadow-xs'
                    : 'bg-white text-slate-900 shadow-xs'
                  : darkMode
                  ? 'text-slate-400 hover:text-slate-200'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              ქარ
            </button>
            <button
              type="button"
              onClick={() => onToggleLang('en')}
              className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                lang === 'en'
                  ? darkMode
                    ? 'bg-slate-800 text-white shadow-xs'
                    : 'bg-white text-slate-900 shadow-xs'
                  : darkMode
                  ? 'text-slate-400 hover:text-slate-200'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              ENG
            </button>
          </div>

          {/* Theme Switcher */}
          <button
            type="button"
            onClick={onToggleTheme}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
              darkMode
                ? 'bg-slate-900 border-slate-800 text-slate-200 hover:bg-slate-800'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {darkMode ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-slate-600" />}
            <span>{darkMode ? t.lightMode : t.darkMode}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
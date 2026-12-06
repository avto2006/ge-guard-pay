import {
  useEffect,
  useId,
  useRef,
  useState,
  type MouseEvent,
} from "react";
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Loader2,
  Lock,
  Package,
  ShieldAlert,
  TrendingUp,
  X,
  XCircle,
} from "lucide-react";
import { DEFAULT_LANGUAGE, translations } from "../i18n";
import type { Language, Mandate, PendingApproval } from "../types";

export interface HitlModalProps {
  pending: PendingApproval | null;
  mandate?: Mandate | null;
  lang?: Language;
  loading?: boolean;
  onApprove?: (approvalId: string) => void | Promise<void>;
  onReject?: (approvalId: string) => void | Promise<void>;
  onDecision?: (approvalId: string, approved: boolean) => void | Promise<void>;
  onClose?: () => void;
}

function formatGel(amount: number): string {
  return Number.isFinite(amount) ? amount.toFixed(2) : "0.00";
}

function formatOverrunPct(overrunPct: number): string {
  if (!Number.isFinite(overrunPct)) return "+0%";
  const rounded = Number(overrunPct.toFixed(2));
  const sign = rounded >= 0 ? "+" : "";
  return `${sign}${rounded}%`;
}

function resolveMandateBudget(
  pending: PendingApproval,
  mandate?: Mandate | null,
): number | null {
  if (
    mandate &&
    Number.isFinite(mandate.max_budget_gel) &&
    mandate.max_budget_gel > 0
  ) {
    return mandate.max_budget_gel;
  }

  if (Number.isFinite(pending.overrun_pct) && pending.overrun_pct > 0) {
    const divisor = 1 + pending.overrun_pct / 100;
    if (divisor > 0) {
      return pending.total_gel / divisor;
    }
  }

  return null;
}

/**
 * Dramatic, accessible Human-in-the-Loop (HITL) approval modal triggered when
 * an agent purchase exceeds the active cryptographic mandate within escalation bounds.
 */
export function HitlModal({
  pending,
  mandate = null,
  lang = DEFAULT_LANGUAGE,
  loading = false,
  onApprove,
  onReject,
  onDecision,
  onClose,
}: HitlModalProps) {
  const [entered, setEntered] = useState(false);
  const [submittingAction, setSubmittingAction] = useState<
    "approve" | "reject" | null
  >(null);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const rejectButtonRef = useRef<HTMLButtonElement | null>(null);

  const titleId = useId();
  const subtitleId = useId();

  const t: any = (translations as any)[lang] ?? (translations as any)[DEFAULT_LANGUAGE];
  const isBusy = Boolean(loading || submittingAction !== null);
  const approvalId = pending?.approval_id ?? null;

  useEffect(() => {
    if (!approvalId) {
      setEntered(false);
      setSubmittingAction(null);
      return;
    }

    const previousFocused =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const frameId = requestAnimationFrame(() => {
      setEntered(true);
      rejectButtonRef.current?.focus();
    });

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      cancelAnimationFrame(frameId);
      document.body.style.overflow = previousOverflow;
      previousFocused?.focus();
    };
  }, [approvalId]);

  useEffect(() => {
    if (!approvalId) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (!isBusy && onClose) {
          event.preventDefault();
          onClose();
        }
        return;
      }

      if (event.key !== "Tab" || !dialogRef.current) return;

      const focusable = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      );

      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (event.shiftKey) {
        if (
          document.activeElement === first ||
          !dialogRef.current.contains(document.activeElement)
        ) {
          event.preventDefault();
          last.focus();
        }
      } else if (
        document.activeElement === last ||
        !dialogRef.current.contains(document.activeElement)
      ) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [approvalId, isBusy, onClose]);

  if (!pending) {
    return null;
  }

  const budgetGel = resolveMandateBudget(pending, mandate);
  const overrunBadgeText = formatOverrunPct(pending.overrun_pct);
  const deltaGel =
    budgetGel !== null ? Math.max(0, pending.total_gel - budgetGel) : null;

  const budgetSharePct =
    budgetGel !== null && pending.total_gel > 0
      ? Math.min(100, Math.max(0, (budgetGel / pending.total_gel) * 100))
      : 100;

  const categoryMap = t.mandate.categories as Record<string, string>;
  const localizedCategory =
    categoryMap[pending.product.category] ?? pending.product.category;

  const handleAction = async (approved: boolean) => {
    if (isBusy) return;
    setSubmittingAction(approved ? "approve" : "reject");
    try {
      if (approved && onApprove) {
        await onApprove(pending.approval_id);
      } else if (!approved && onReject) {
        await onReject(pending.approval_id);
      } else if (onDecision) {
        await onDecision(pending.approval_id, approved);
      }
    } finally {
      setSubmittingAction(null);
    }
  };

  const handleBackdropClick = (event: MouseEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget && !isBusy && onClose) {
      onClose();
    }
  };

  return (
    <div
      onClick={handleBackdropClick}
      className={`fixed inset-0 z-50 flex items-end justify-center overflow-y-auto p-3 transition-opacity duration-300 sm:items-center sm:p-6 ${
        entered ? "opacity-100" : "opacity-0"
      } bg-slate-950/80 backdrop-blur-md`}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={subtitleId}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_50%_20%,rgba(245,158,11,0.16),transparent_55%),radial-gradient(circle_at_50%_90%,rgba(16,185,129,0.12),transparent_50%)]"
      />

      <div
        ref={dialogRef}
        className={`relative w-full max-w-xl overflow-hidden rounded-3xl border border-amber-500/35 bg-white/95 text-slate-900 shadow-[0_24px_80px_-12px_rgba(0,0,0,0.65)] transition-all duration-300 ease-out dark:border-amber-400/30 dark:bg-slate-900/95 dark:text-slate-100 ${
          entered
            ? "translate-y-0 scale-100 opacity-100"
            : "translate-y-4 scale-95 opacity-0"
        }`}
      >
        <div
          aria-hidden="true"
          className="h-1.5 w-full bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500"
        />

        <div className="p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3.5">
              <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-amber-500/40 bg-amber-500/15 text-amber-600 shadow-inner dark:text-amber-300">
                <span
                  aria-hidden="true"
                  className="absolute inset-0 animate-ping rounded-2xl bg-amber-500/20"
                  style={{ animationDuration: "2.4s" }}
                />
                <ShieldAlert className="relative h-6 w-6" aria-hidden="true" />
              </div>

              <div className="min-w-0">
                <div className="mb-1.5 flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/35 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-amber-700 dark:text-amber-300">
                    <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                    <span>{t.hitl.escalationBadge}</span>
                  </span>

                  <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/40 bg-rose-500/15 px-2.5 py-0.5 font-mono text-xs font-bold text-rose-700 shadow-xs dark:text-rose-300">
                    <TrendingUp className="h-3 w-3" aria-hidden="true" />
                    <span>{overrunBadgeText}</span>
                  </span>
                </div>

                <h2
                  id={titleId}
                  className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 sm:text-xl"
                >
                  {t.hitl.modalTitle}
                </h2>
                <p
                  id={subtitleId}
                  className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300 sm:text-sm"
                >
                  {t.hitl.modalSubtitle}
                </p>
              </div>
            </div>

            {onClose && (
              <button
                type="button"
                onClick={onClose}
                disabled={isBusy}
                aria-label={t.common.close}
                className="shrink-0 rounded-xl border border-slate-200 bg-slate-100/80 p-2 text-slate-500 transition-colors hover:bg-slate-200 hover:text-slate-800 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700/80 dark:bg-slate-800/70 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="mt-5 rounded-2xl border border-slate-200/90 bg-slate-50/90 p-4 dark:border-slate-800 dark:bg-slate-950/70">
            <div className="mb-3 flex items-center justify-between gap-2 border-b border-slate-200/80 pb-2.5 dark:border-slate-800/80">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <Package className="h-3.5 w-3.5 text-cyan-500" aria-hidden="true" />
                <span>{t.hitl.productSectionTitle}</span>
              </div>
              <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-[11px] text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                {pending.approval_id}
              </span>
            </div>

            <div className="space-y-2.5 text-sm">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {t.hitl.productNameLabel}
                  </div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    {pending.product.name}
                  </div>
                  {pending.product.description && (
                    <p className="mt-0.5 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                      {pending.product.description}
                    </p>
                  )}
                </div>

                <span className="shrink-0 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 text-xs font-medium text-cyan-700 dark:text-cyan-300">
                  {localizedCategory}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1 text-xs sm:grid-cols-3">
                <div className="rounded-xl border border-slate-200/80 bg-white px-3 py-2 dark:border-slate-800/90 dark:bg-slate-900/80">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {t.hitl.unitPriceLabel}
                  </div>
                  <div className="mt-0.5 font-mono font-semibold text-slate-800 dark:text-slate-200">
                    {formatGel(pending.product.price_gel)} {t.common.currency}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200/80 bg-white px-3 py-2 dark:border-slate-800/90 dark:bg-slate-900/80">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {t.hitl.quantityLabel}
                  </div>
                  <div className="mt-0.5 font-mono font-semibold text-slate-800 dark:text-slate-200">
                    × {pending.quantity}
                  </div>
                </div>

                <div className="col-span-2 rounded-xl border border-slate-200/80 bg-white px-3 py-2 dark:border-slate-800/90 dark:bg-slate-900/80 sm:col-span-1">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {t.hitl.mandateRefLabel}
                  </div>
                  <div
                    className="mt-0.5 truncate font-mono font-medium text-slate-700 dark:text-slate-300"
                    title={pending.mandate_id}
                  >
                    {pending.mandate_id}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 dark:bg-amber-500/[0.08]">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-amber-500/30 bg-white/85 px-3.5 py-2.5 dark:bg-slate-950/70">
                <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <span>{t.hitl.totalAmountLabel}</span>
                  <span className="rounded-full bg-rose-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-rose-700 dark:text-rose-300">
                    {overrunBadgeText}
                  </span>
                </div>
                <div className="mt-1 font-mono text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                  {formatGel(pending.total_gel)} {t.common.currency}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200/90 bg-white/75 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950/50">
                <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <span>{t.mandate.badge.budgetLimitLabel}</span>
                  <Lock className="h-3 w-3 text-emerald-500" aria-hidden="true" />
                </div>
                <div className="mt-1 font-mono text-xl font-bold tracking-tight text-emerald-700 dark:text-emerald-300">
                  {budgetGel !== null
                    ? `${formatGel(budgetGel)} ${t.common.currency}`
                    : t.common.noData}
                </div>
              </div>
            </div>

            {budgetGel !== null && (
              <div className="mt-3">
                <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium text-amber-800 dark:text-amber-200">
                  <span>{t.hitl.overrunLabel}</span>
                  <span className="font-mono font-semibold">
                    {overrunBadgeText}
                    {deltaGel !== null
                      ? ` (+${formatGel(deltaGel)} ${t.common.currency})`
                      : ""}
                  </span>
                </div>
                <div
                  className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"
                  role="progressbar"
                  aria-label={t.hitl.overrunLabel}
                  aria-valuenow={Math.round(pending.overrun_pct)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div
                    className="h-full bg-emerald-500 transition-all duration-500"
                    style={{ width: `${budgetSharePct}%` }}
                  />
                  <div
                    className="h-full bg-gradient-to-r from-amber-500 to-rose-500 transition-all duration-500"
                    style={{ width: `${Math.max(0, 100 - budgetSharePct)}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          <div className="mt-4 rounded-2xl border border-slate-200/90 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-950/60">
            <h3 className="mb-2.5 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              <ShieldAlert className="h-4 w-4 text-amber-500" aria-hidden="true" />
              <span>{t.hitl.reasonsTitle}</span>
            </h3>

            {(pending.reasons ?? []).length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t.common.none}
              </p>
            ) : (
              <ul className="space-y-2">
                {(pending.reasons ?? []).map((reason: any, index: number) => (
                  <li
                    key={`${index}-${reason}`}
                    className="flex items-start gap-2.5 rounded-xl border border-amber-500/20 bg-white/80 px-3 py-2 text-xs leading-relaxed text-slate-700 dark:bg-slate-900/80 dark:text-slate-200"
                  >
                    <AlertTriangle
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500"
                      aria-hidden="true"
                    />
                    <span>{reason}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {isBusy && (
            <div
              role="status"
              aria-live="polite"
              className="mt-4 flex items-center justify-center gap-2 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-xs font-medium text-cyan-700 dark:text-cyan-300"
            >
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>{t.hitl.processingDecision}</span>
            </div>
          )}

          <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row">
            <button
              ref={rejectButtonRef}
              type="button"
              disabled={isBusy}
              onClick={() => void handleAction(false)}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm font-semibold text-rose-700 transition-all hover:bg-rose-500/20 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/60 disabled:cursor-not-allowed disabled:opacity-50 dark:text-rose-200 dark:hover:bg-rose-500/25 sm:flex-1 cursor-pointer"
            >
              {submittingAction === "reject" ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span>{t.hitl.rejectButton}</span>
            </button>

            <button
              type="button"
              disabled={isBusy}
              onClick={() => void handleAction(true)}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-emerald-600/25 transition-all hover:from-emerald-500 hover:to-teal-500 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70 disabled:cursor-not-allowed disabled:opacity-50 sm:flex-1 cursor-pointer"
            >
              {submittingAction === "approve" ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span>{t.hitl.approveButton}</span>
              <span className="inline-flex items-center gap-1 rounded-md bg-white/20 px-1.5 py-0.5 text-[11px] font-medium">
                <CreditCard className="h-3 w-3" aria-hidden="true" />
                <span>TBC TPay</span>
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default HitlModal;

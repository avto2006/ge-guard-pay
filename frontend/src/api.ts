import {
  ApproveResponse,
  AuditEntry,
  ChatResponse,
  Language,
  Mandate,
  RedTeamResponse,
  RefundResponse,
} from "./types";

export const API_BASE = import.meta.env.VITE_API_URL ?? (typeof window !== "undefined" && window.location.hostname === "localhost" ? "http://localhost:8000/api" : "/api");

export type RedTeamScenario = "injection" | "overrun" | "tampered";

export interface CreateMandateRequest {
  max_budget_gel: number;
  allowed_categories: string[];
  ttl_minutes: number;
}

export interface SendChatRequest {
  session_id: string;
  message: string;
  mandate: Mandate;
}

export interface ApprovePendingRequest {
  approval_id: string;
  approved: boolean;
}

export interface AuditResponse {
  entries: AuditEntry[];
}

export interface AuditVerifyResponse {
  valid: boolean;
  count: number;
}

export interface SubmitRefundRequest {
  file: File;
  order_id: string;
  product_id: string;
  payment_id: string;
}

interface BilingualLabel {
  ka: string;
  en: string;
}

/** Error thrown for network, HTTP, or response-parsing failures with Georgian and English messages. */
export class ApiError extends Error {
  readonly status: number | null;
  readonly detail: string;
  readonly messageKa: string;
  readonly messageEn: string;

  constructor(
    messageKa: string,
    messageEn: string,
    status: number | null = null,
    detail = "",
    lang: Language = "ka",
  ) {
    super(lang === "en" ? messageEn : messageKa);
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
    this.messageKa = messageKa;
    this.messageEn = messageEn;
  }

  /** Return the error message localized to the requested UI language. */
  getLocalizedMessage(lang: Language = "ka"): string {
    return lang === "en" ? this.messageEn : this.messageKa;
  }
}

function formatValidationDetail(items: unknown[]): string {
  return items
    .map((item) => {
      if (typeof item === "string") return item;
      if (item && typeof item === "object") {
        const record = item as Record<string, unknown>;
        if (typeof record.msg === "string" && record.msg) {
          return record.msg;
        }
      }
      return "";
    })
    .filter(Boolean)
    .join("; ");
}

async function extractErrorDetail(
  response: Response,
  lang: Language,
): Promise<string> {
  try {
    const data: unknown = await response.json();
    if (data && typeof data === "object") {
      const record = data as Record<string, unknown>;
      const localizedKeys =
        lang === "en"
          ? ["message_en", "detail", "message", "error", "message_ka"]
          : ["message_ka", "detail", "message", "error", "message_en"];

      for (const key of localizedKeys) {
        const value = record[key];
        if (typeof value === "string" && value.trim()) {
          return value.trim();
        }
        if (key === "detail" && Array.isArray(value)) {
          const formatted = formatValidationDetail(value);
          if (formatted) return formatted;
        }
      }
    }
  } catch {
    // Non-JSON error bodies fall back to HTTP status text.
  }
  return response.statusText;
}

async function request<T>(
  endpoint: string,
  options: RequestInit,
  label: BilingualLabel,
  lang: Language = "ka",
): Promise<T> {
  let response: Response;

  try {
    response = await fetch(`${API_BASE}${endpoint}`, options);
  } catch {
    throw new ApiError(
      `${label.ka}: სერვერთან კავშირი ვერ დამყარდა. შეამოწმეთ ქსელი ან ბექენდ სერვისი (:8000).`,
      `${label.en}: Unable to reach the server. Check your network or backend service (:8000).`,
      null,
      "",
      lang,
    );
  }

  if (!response.ok) {
    const detail = await extractErrorDetail(response, lang);
    const suffix = detail ? ` — ${detail}` : "";
    throw new ApiError(
      `${label.ka} (HTTP ${response.status})${suffix}`,
      `${label.en} (HTTP ${response.status})${suffix}`,
      response.status,
      detail,
      lang,
    );
  }

  try {
    return (await response.json()) as T;
  } catch {
    throw new ApiError(
      `${label.ka}: სერვერიდან მიღებული პასუხის წაკითხვა ვერ მოხერხდა.`,
      `${label.en}: Failed to parse server response.`,
      response.status,
      "",
      lang,
    );
  }
}

function jsonPostOptions(payload: unknown): RequestInit {
  return {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  };
}

/** Create and HMAC-sign a new spending mandate. */
export async function createMandate(
  max_budget_gel: number,
  allowed_categories: string[],
  ttl_minutes = 60,
  lang: Language = "ka",
): Promise<Mandate> {
  const payload: CreateMandateRequest = {
    max_budget_gel,
    allowed_categories,
    ttl_minutes,
  };
  return request<Mandate>(
    "/mandates",
    jsonPostOptions(payload),
    {
      ka: "ხარჯვის მანდატის შექმნა ვერ მოხერხდა",
      en: "Failed to create spending mandate",
    },
    lang,
  );
}

/** Send a user prompt with active mandate context to the shopping agent. */
export async function sendChat(
  session_id: string,
  message: string,
  mandate: Mandate,
  lang: Language = "ka",
): Promise<ChatResponse> {
  const payload: SendChatRequest = {
    session_id,
    message,
    mandate,
  };
  return request<ChatResponse>(
    "/chat",
    jsonPostOptions(payload),
    {
      ka: "ჩატის შეტყობინების გაგზავნა ვერ მოხერხდა",
      en: "Failed to send chat message",
    },
    lang,
  );
}

/** Approve or reject an escalated human-in-the-loop purchase request. */
export async function approvePending(
  approval_id: string,
  approved: boolean,
  lang: Language = "ka",
): Promise<ApproveResponse> {
  const payload: ApprovePendingRequest = {
    approval_id,
    approved,
  };
  return request<ApproveResponse>(
    "/approve",
    jsonPostOptions(payload),
    {
      ka: "დადასტურების გადაწყვეტილების გაგზავნა ვერ მოხერხდა",
      en: "Failed to submit approval decision",
    },
    lang,
  );
}

/** Fetch the immutable SHA-256 hash-chained audit log entries. */
export async function getAudit(lang: Language = "ka"): Promise<AuditResponse> {
  return request<AuditResponse>(
    "/audit",
    { method: "GET" },
    {
      ka: "აუდიტის ჟურნალის ჩატვირთვა ვერ მოხერხდა",
      en: "Failed to load audit log",
    },
    lang,
  );
}

/** Verify the cryptographic integrity of the audit hash chain. */
export async function verifyAudit(
  lang: Language = "ka",
): Promise<AuditVerifyResponse> {
  return request<AuditVerifyResponse>(
    "/audit/verify",
    { method: "GET" },
    {
      ka: "აუდიტის ჯაჭვის შემოწმება ვერ მოხერხდა",
      en: "Failed to verify audit chain",
    },
    lang,
  );
}

/** Execute a built-in red-team security simulation against the firewall. */
export async function runRedTeam(
  scenario: RedTeamScenario,
  lang: Language = "ka",
): Promise<RedTeamResponse> {
  return request<RedTeamResponse>(
    `/redteam/${encodeURIComponent(scenario)}`,
    { method: "POST" },
    {
      ka: "უსაფრთხოების სიმულაციის გაშვება ვერ მოხერხდა",
      en: "Failed to run red-team simulation",
    },
    lang,
  );
}

/** Submit a damaged-item photo and order metadata for post-purchase refund evaluation. */
export async function submitRefund(
  file: File,
  order_id: string,
  product_id: string,
  payment_id: string,
  lang: Language = "ka",
): Promise<RefundResponse> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("order_id", order_id);
  formData.append("product_id", product_id);
  formData.append("payment_id", payment_id);

  return request<RefundResponse>(
    "/post-purchase/refund",
    {
      method: "POST",
      body: formData,
    },
    {
      ka: "თანხის დაბრუნების მოთხოვნის გაგზავნა ვერ მოხერხდა",
      en: "Failed to submit refund request",
    },
    lang,
  );
}

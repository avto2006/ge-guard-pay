export interface Product {
  id: string;
  name: string;
  brand?: string;
  category: string;
  price_gel: number;
  rating?: number;
  merchant: string;
  warranty?: string;
  delivery?: string;
  image_url?: string;
  specs?: Record<string, string>;
  description?: string;
}

export interface BudgetSettings {
  max_budget: number;
  daily_budget: number;
  validity_minutes: number;
  user_email: string;
}

export type ConversationStage =
  | 'IDLE'
  | 'AWAITING_EMAIL'
  | 'AWAITING_PRODUCT'
  | 'AWAITING_CLARIFICATION'
  | 'READY';

export interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  timestamp: string;
  status?: 'ALLOW' | 'ESCALATE' | 'BLOCK' | 'INFO';
  product?: Product | null;
  tx_id?: string | null;
  requires_email_confirm?: boolean;
  resolution?: 'APPROVED' | 'CANCELLED' | 'EXPIRED';
  quick_replies?: string[];
}

export interface ActivityEntry {
  id: string;
  timestamp: string;
  title_ka: string;
  title_en: string;
  amount_gel: number;
  status: 'APPROVED' | 'PENDING' | 'BLOCKED';
  reference: string;
}

export interface RefundResult {
  approved: boolean;
  confidence: number;
  reason_ka: string;
  reason_en: string;
  refund_id?: string;
}
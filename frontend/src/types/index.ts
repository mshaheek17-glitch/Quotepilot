export type ShopMode = 'print' | 'kirana' | 'wholesaler';

export type LanguageCode =
  | 'English'
  | 'Hinglish'
  | 'Hindi'
  | 'Kannada'
  | 'Tamil'
  | 'Telugu';

export type EnquiryStatus =
  | 'New'
  | 'Needs details'
  | 'Awaiting approval'
  | 'Sent'
  | 'Completed'
  | 'Rejected';

export interface ChatMessage {
  id: string;
  sender: 'customer' | 'bot';
  text: string;
  translation?: string;
  timestamp: string;
  type?: 'text' | 'voice' | 'photo';
  voiceDuration?: string;
  photoLabel?: string;
  photoItems?: string[];
}

export interface QuoteLineItem {
  id: string;
  sku: string;
  name: string;
  qty: number;
  unit: string;
  rate: number;
  gstPercent: number;
  isAlternative?: boolean;
  alternativeNote?: string;
  priceDiff?: number;
  originalItem?: string;
}

export interface GuardrailCheck {
  id: string;
  label: string;
  status: 'pass' | 'warn' | 'fail';
  detail: string;
}

export interface QuoteAlternative {
  requestedSku: string;
  requestedName: string;
  sku: string;
  name: string;
  rate: number;
  unit: string;
  priceDifference: number;
  requestedStock: number;
  stockAvailable: number;
}

export interface AgentLogEntry {
  id: string;
  step: string;
  time: string;
  summary: string;
  reason: string;
}

export interface Enquiry {
  id: string;
  draftId?: string;
  customerName: string;
  customerHandle: string;
  phone: string;
  mode: ShopMode;
  language: LanguageCode;
  status: EnquiryStatus;
  receivedAt: string;
  sessionSecondsLeft: number;
  isRepeatCustomer: boolean;
  previewText: string;
  messages: ChatMessage[];
  lineItems: QuoteLineItem[];
  alternatives?: QuoteAlternative[];
  packingList?: { sku?: string; item: string; qty: string; aisle?: string; packed: boolean }[];
  guardrails: GuardrailCheck[];
  agentLogs: AgentLogEntry[];
  deliveryNote?: string;
  deadlineText?: string;
  deadlineConfirmed?: boolean;
  rejectionReason?: string;
  sentAt?: string;
}

export interface CatalogueItem {
  id: string;
  sku: string;
  name: string;
  category: string;
  unit: string;
  rate: number;
  gstPercent: number;
  stock: number;
  lowStockThreshold: number;
  mode: ShopMode;
}

export interface StandingOrder {
  id: string;
  runId?: string;
  shopkeeperName: string;
  shopName: string;
  telegramHandle: string;
  weekday: string;
  nextDispatchDate: string;
  active: boolean;
  statusThisWeek: 'Pending' | 'Accepted' | 'Skipped';
  items: {
    sku: string;
    name: string;
    qty: number;
    unit: string;
    rate: number;
  }[];
  totalAmount: number;
}

export interface ReminderTask {
  id: string;
  tab: 'customer' | 'owner';
  title: string;
  customerOrContext: string;
  dueTime: string;
  done: boolean;
  tag: 'Follow-up' | 'Verify stock' | 'Call customer' | 'Chase payment' | 'Restock';
  enquiryId?: string;
}

export interface ShopSettings {
  shopName: string;
  ownerName: string;
  mode: ShopMode;
  city: string;
  telegramHandle: string;
  telegramConnected: boolean;
  sessionLimitMinutes: number;
  dailyTokenBudget: number;
  tokensUsedToday: number;
  autoApproveRepeatUnder: number;
  alwaysAskNewCustomer: boolean;
  alwaysAskOnDiscount: boolean;
  reminderTemplateQuote: string;
  reminderTemplatePayment: string;
  enabledLanguages: Record<LanguageCode, boolean>;
}

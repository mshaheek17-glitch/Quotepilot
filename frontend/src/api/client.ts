const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000/api').replace(/\/$/, '');
const API_KEY = import.meta.env.VITE_API_KEY || 'dev-secret-change-me';

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('X-API-Key', API_KEY);
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const response = await fetch(`${API_BASE_URL}${path}`, { ...init, headers });
  if (!response.ok) {
    const detail = await response.json().catch(() => ({}));
    throw new Error(detail.detail || `API request failed (${response.status})`);
  }
  return response.json() as Promise<T>;
}

export function apiUrl(path: string): string {
  return `${API_BASE_URL}${path}`;
}

export interface ApiEnquiry {
  id: number;
  customer_id: number | null;
  status: string;
  language: string;
  deadline_text: string | null;
  deadline_confirmed: boolean;
  created_at: string;
}

export interface ApiDraft {
  id: number;
  version: number;
  lines: { sku: string; name: string; quantity: number; unit: string; rate: number }[];
  subtotal: number;
  gst: number;
  total: number;
  packing_list: string[];
  alternatives: { requested_sku: string; requested_name: string; sku: string; name: string; rate: number; unit: string; price_difference: number; requested_stock: number; stock_available: number }[];
  guardrail_report: { name: string; passed: boolean; detail: string }[];
  status: string;
}

export interface ApiEnquiryDetail {
  enquiry: ApiEnquiry;
  messages: { id: number; sender: string; type: string; content: string; translated_content?: string | null; created_at: string }[];
  current_draft: ApiDraft | null;
  agent_log: { id: number; agent: string; action: string; reasoning: string; created_at: string }[];
  customer: { id: number; telegram_id: string; name: string; language: string; trust_score: number } | null;
}

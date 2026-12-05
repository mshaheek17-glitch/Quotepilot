import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type {
  CatalogueItem,
  Enquiry,
  EnquiryStatus,
  LanguageCode,
  QuoteLineItem,
  ReminderTask,
  ShopMode,
  ShopSettings,
  StandingOrder,
} from '../types';
import { initialSettings } from '../data/mockOrdersAndTasks';
import { apiRequest, type ApiEnquiryDetail } from '../api/client';

export interface ToastItem {
  id: string;
  message: string;
  variant?: 'success' | 'info' | 'warning';
}

interface AppStateContextValue {
  enquiries: Enquiry[];
  catalogue: CatalogueItem[];
  standingOrders: StandingOrder[];
  reminders: ReminderTask[];
  settings: ShopSettings;
  toasts: ToastItem[];
  showToast: (message: string, variant?: ToastItem['variant']) => void;
  dismissToast: (id: string) => void;
  acceptEnquiry: (id: string) => void;
  deleteEnquiry: (id: string) => Promise<boolean>;
  completeOrder: (id: string) => void;
  clearEnquiryChat: (id: string) => void;
  updateEnquiryLineItems: (id: string, items: QuoteLineItem[], deadlineText?: string, deadlineConfirmed?: boolean) => void;
  rejectEnquiry: (id: string, reason: string) => void;
  togglePackingItem: (enquiryId: string, idx: number) => void;
  updateCatalogueItem: (id: string, patch: Partial<CatalogueItem>) => void;
  importCatalogueCsv: (file: File) => Promise<void>;
  updateStandingOrderStatus: (id: string, status: StandingOrder['statusThisWeek']) => void;
  toggleStandingOrderActive: (id: string) => void;
  updateStandingOrderItems: (id: string, items: StandingOrder['items']) => void;
  toggleReminder: (id: string) => void;
  addReminder: (task: Omit<ReminderTask, 'id'>) => void;
  updateSettings: (patch: Partial<ShopSettings>) => void;
}

const AppStateContext = createContext<AppStateContextValue | null>(null);

const titleStatus = (status: string): EnquiryStatus => ({
  new: 'New', needs_details: 'Needs details', awaiting_approval: 'Awaiting approval', sent: 'Sent', rejected: 'Rejected',
}[status] as EnquiryStatus) || 'New';

const displayTime = (value: string) => new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const displayDate = (value: string) => new Date(value).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const packingProgressKey = (enquiryId: string) => `quotepilot:packing-progress:${enquiryId}`;
const readPackingProgress = (enquiryId: string): Record<string, boolean> => {
  try {
    const saved = window.localStorage.getItem(packingProgressKey(enquiryId));
    const parsed: unknown = saved ? JSON.parse(saved) : {};
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, boolean> : {};
  } catch {
    return {};
  }
};
const languageCode = (value?: string): LanguageCode => {
  const supported: LanguageCode[] = ['English', 'Hinglish', 'Hindi', 'Kannada', 'Tamil', 'Telugu'];
  return supported.includes(value as LanguageCode) ? value as LanguageCode : 'English';
};

export const AppStateProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [enquiries, setEnquiries] = useState<Enquiry[]>([]);
  const [catalogue, setCatalogue] = useState<CatalogueItem[]>([]);
  const [standingOrders, setStandingOrders] = useState<StandingOrder[]>([]);
  const [reminders, setReminders] = useState<ReminderTask[]>([]);
  const [settings, setSettings] = useState<ShopSettings>(initialSettings);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [hasLoaded, setHasLoaded] = useState(false);

  const showToast = useCallback((message: string, variant: ToastItem['variant'] = 'success') => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => {
      if (prev.some((toast) => toast.message === message && toast.variant === variant)) return prev;
      return [...prev.slice(-2), { id, message, variant }];
    });
    setTimeout(() => setToasts((prev) => prev.filter((toast) => toast.id !== id)), 3800);
  }, []);
  const dismissToast = useCallback((id: string) => setToasts((prev) => prev.filter((toast) => toast.id !== id)), []);

  const refreshState = useCallback(async (notifyFailure = false) => {
    try {
      const [rawEnquiries, rawCatalogue, rawOrders, rawReminders, rawSettings, rawCustomers] = await Promise.all([
        apiRequest<Record<string, unknown>[]>('/enquiries'),
        apiRequest<Record<string, unknown>[]>('/catalogue'),
        apiRequest<Record<string, unknown>[]>('/standing-orders'),
        apiRequest<Record<string, unknown>[]>('/reminders'),
        apiRequest<Record<string, unknown>>('/settings'),
        apiRequest<Record<string, unknown>[]>('/customers'),
      ]);
      const mode = (rawSettings.mode as ShopMode) || 'kirana';
      const gstRate = Number(rawSettings.gst_rate || 0);
      const shopSettings = (rawSettings.settings || {}) as Record<string, unknown>;
      const mappedCatalogue: CatalogueItem[] = rawCatalogue.map((item) => ({
        id: String(item.id), sku: String(item.sku), name: String(item.name), category: String(item.category || 'General'),
        unit: String(item.unit || 'piece'), rate: Number(item.rate || 0), gstPercent: gstRate,
        stock: Number(item.stock || 0), lowStockThreshold: Number(item.low_stock_threshold || 0),
        mode: item.category === 'printing' ? 'print' : mode,
      }));
      setCatalogue(mappedCatalogue);
      const customerById = new Map(rawCustomers.map((customer) => [Number(customer.id), customer]));
      const details = await Promise.all(rawEnquiries.map((item) => apiRequest<ApiEnquiryDetail>(`/enquiries/${item.id}`)));
      const mappedEnquiries: Enquiry[] = details.map((detail) => {
        const raw = detail.enquiry;
        const draft = detail.current_draft;
        const customer = detail.customer || customerById.get(Number(raw.customer_id)) || {};
        const lines = draft?.lines || [];
        const checkNames: Record<string, string> = {
          totals: 'Arithmetic check', catalogue: 'Catalogue match', rate_card: 'Rate card match', stock: 'Stock availability',
          deadline: 'Deadline check', prompt_injection: 'Safety & policy', scope_safety: 'Quote scope', tenant_privacy: 'Customer privacy',
        };
        const guardrails = (draft?.guardrail_report || []).map((check, index) => ({
          id: `g${index + 1}`, label: checkNames[check.name] || check.name,
          status: check.passed ? 'pass' as const : 'fail' as const,
          detail: check.detail,
        }));
        const messages = detail.messages.map((message) => ({
          id: String(message.id), sender: message.sender === 'customer' ? 'customer' as const : 'bot' as const,
          text: message.content, translation: message.translated_content || undefined,
          timestamp: displayTime(message.created_at), type: message.type as 'text' | 'voice' | 'photo',
        }));
        const customerId = Number(raw.customer_id || 0);
        const savedPackingProgress = readPackingProgress(String(raw.id));
        const created = new Date(raw.created_at);
        const elapsed = Math.max(0, Math.floor((Date.now() - created.getTime()) / 1000));
        return {
          id: String(raw.id), draftId: draft ? String(draft.id) : undefined,
          customerName: String(customer.name || `Customer ${customerId}`),
          customerHandle: `@${String(customer.telegram_id || customerId)}`,
          phone: `Telegram ID ${String(customer.telegram_id || customerId)}`,
          mode, language: languageCode(raw.language || String(customer.language || 'English')),
          status: raw.completed ? 'Completed' : titleStatus(String(raw.status)), receivedAt: `${Math.floor(elapsed / 60)}m ago`,
          sessionSecondsLeft: Math.max(0, 600 - elapsed), isRepeatCustomer: Number(customer.trust_score || 0) > 0,
          previewText: messages.find((message) => message.sender === 'customer')?.text || 'New customer enquiry',
          messages,
          lineItems: lines.map((line, index) => ({
            id: `li-${index + 1}`, sku: line.sku, name: line.name, qty: line.quantity, unit: line.unit,
            rate: line.rate, gstPercent: gstRate,
          })),
          alternatives: (draft?.alternatives || []).map((alt) => ({
            requestedSku: String(alt.requested_sku), requestedName: String(alt.requested_name),
            sku: String(alt.sku), name: String(alt.name), rate: Number(alt.rate), unit: String(alt.unit),
            priceDifference: Number(alt.price_difference), requestedStock: Number(alt.requested_stock || 0),
            stockAvailable: Number(alt.stock_available || 0),
          })),
          packingList: lines.map((line, index) => ({
            sku: line.sku, item: line.name, qty: `${line.quantity} ${line.unit}`,
            packed: Boolean(savedPackingProgress[`${line.sku}:${index}`]),
          })),
          guardrails,
          agentLogs: detail.agent_log.map((log) => ({
            id: String(log.id), step: log.agent, time: displayTime(log.created_at), summary: log.action, reason: log.reasoning,
          })),
          deliveryNote: raw.deadline_text ? `Requested deadline: ${raw.deadline_text}` : undefined,
          deadlineText: raw.deadline_text ? String(raw.deadline_text) : '',
          deadlineConfirmed: Boolean(raw.deadline_confirmed),
        };
      });
      setEnquiries(mappedEnquiries);
      setStandingOrders(rawOrders.map((order) => {
        const customer = customerById.get(Number(order.customer_id)) || {};
        const items = (order.items as { sku: string; quantity?: number; qty?: number }[] || []).map((line) => {
          const item = mappedCatalogue.find((candidate) => candidate.sku === line.sku);
          return { sku: line.sku, name: item?.name || line.sku, qty: Number(line.quantity ?? line.qty ?? 1), unit: item?.unit || 'piece', rate: item?.rate || 0 };
        });
        const weekday = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][Number(order.weekday)] || 'Monday';
        return {
          id: String(order.id), shopkeeperName: String(customer.name || 'Customer'), shopName: String(rawSettings.name || 'Shop'),
          telegramHandle: `@${String(customer.telegram_id || order.customer_id)}`, weekday,
          nextDispatchDate: String(order.next_run), runId: order.current_run_date ? String(order.current_run_date) : undefined, active: Boolean(order.active),
          statusThisWeek: ({ accepted: 'Accepted', skipped: 'Skipped', pending: 'Pending' }[String(order.status_this_week || 'pending')] || 'Pending') as StandingOrder['statusThisWeek'],
          items, totalAmount: items.reduce((total, line) => total + line.qty * line.rate, 0),
        };
      }));
      setReminders(rawReminders.map((reminder) => ({
        id: String(reminder.id), tab: reminder.target as 'customer' | 'owner', title: String(reminder.kind).replaceAll('_', ' '),
        customerOrContext: String(reminder.note || 'QuotePilot reminder'), dueTime: displayDate(String(reminder.due_at)),
        done: Boolean(reminder.done), tag: String(reminder.kind).includes('stock') ? 'Restock' : 'Follow-up',
        enquiryId: reminder.enquiry_id ? String(reminder.enquiry_id) : undefined,
      })));
      setSettings((previous) => {
        const next: ShopSettings = {
        ...previous, shopName: String(rawSettings.name || previous.shopName), mode,
        sessionLimitMinutes: Number(rawSettings.session_minutes || previous.sessionLimitMinutes),
        ownerName: String(shopSettings.owner_name || previous.ownerName),
        city: String(shopSettings.city || previous.city),
        telegramHandle: String(shopSettings.telegram_handle || previous.telegramHandle),
        telegramConnected: Boolean(shopSettings.telegram_connected ?? previous.telegramConnected),
        dailyTokenBudget: Number(shopSettings.daily_token_budget || shopSettings.token_limit || previous.dailyTokenBudget),
        autoApproveRepeatUnder: Number(shopSettings.auto_approve_amount ?? previous.autoApproveRepeatUnder),
        alwaysAskNewCustomer: Boolean(shopSettings.always_ask_new_customer ?? previous.alwaysAskNewCustomer),
        alwaysAskOnDiscount: Boolean(shopSettings.always_ask_on_discount ?? previous.alwaysAskOnDiscount),
        reminderTemplateQuote: String(shopSettings.reminder_template_quote || previous.reminderTemplateQuote),
        reminderTemplatePayment: String(shopSettings.reminder_template_payment || previous.reminderTemplatePayment),
        enabledLanguages: (shopSettings.enabled_languages as ShopSettings['enabledLanguages']) || previous.enabledLanguages,
        };
        return JSON.stringify(next) === JSON.stringify(previous) ? previous : next;
      });
      setHasLoaded(true);
    } catch (error) {
      if (notifyFailure && !hasLoaded) showToast(error instanceof Error ? error.message : 'Could not connect to QuotePilot API', 'warning');
    }
  }, [hasLoaded, showToast]);

  useEffect(() => {
    void refreshState(true);
    const timer = setInterval(() => void refreshState(false), 15000);
    return () => clearInterval(timer);
  }, [refreshState]);

  const refreshAfter = async (successMessage?: string) => {
    await refreshState(false);
    if (successMessage) showToast(successMessage);
  };

  const acceptEnquiry = async (id: string) => {
    const enquiry = enquiries.find((item) => item.id === id);
    if (!enquiry?.draftId) return showToast('This enquiry has no draft to accept yet.', 'warning');
    try {
      await apiRequest(`/drafts/${enquiry.draftId}/accept`, { method: 'POST' });
      await refreshAfter('Quote accepted and follow-up reminder created');
    } catch (error) { showToast(error instanceof Error ? error.message : 'Could not accept quote', 'warning'); }
  };

  const clearEnquiryChat = async (id: string) => {
    try {
      await apiRequest(`/enquiries/${id}/messages`, { method: 'DELETE' });
      await refreshAfter('Chat messages permanently deleted');
    } catch (error) { showToast(error instanceof Error ? error.message : 'Could not clear chat', 'warning'); }
  };

  const deleteEnquiry = async (id: string) => {
    try {
      await apiRequest(`/enquiries/${id}`, { method: 'DELETE' });
      await refreshAfter('Enquiry, draft, and transcript permanently deleted');
      return true;
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not delete enquiry', 'warning');
      return false;
    }
  };

  const completeOrder = async (id: string) => {
    const enquiry = enquiries.find((item) => item.id === id);
    const packingList = enquiry?.packingList || [];
    if (!enquiry || !packingList.length || packingList.some((item) => !item.packed)) {
      return showToast('Check off every packing-list item before completing the order.', 'warning');
    }
    try {
      await apiRequest(`/enquiries/${id}/complete`, {
        method: 'POST',
        body: JSON.stringify({ packed_items: packingList.map((item, index) => `${item.sku || item.item}:${index}`) }),
      });
      await refreshAfter('Order completed and removed from the active inbox');
    } catch (error) { showToast(error instanceof Error ? error.message : 'Could not complete order', 'warning'); }
  };

  const updateEnquiryLineItems = async (id: string, items: QuoteLineItem[], deadlineText?: string, deadlineConfirmed?: boolean) => {
    const enquiry = enquiries.find((item) => item.id === id);
    if (!enquiry?.draftId) return showToast('This enquiry has no draft to edit yet.', 'warning');
    try {
      await apiRequest(`/drafts/${enquiry.draftId}/edit`, {
        method: 'POST', body: JSON.stringify({ lines: items.map((item) => ({ sku: item.sku, quantity: item.qty })),
          ...(deadlineText !== undefined ? { deadline_text: deadlineText, deadline_confirmed: deadlineConfirmed } : {}) }),
      });
      await refreshAfter('Quote updated and guardrails rerun');
    } catch (error) { showToast(error instanceof Error ? error.message : 'Could not update quote', 'warning'); }
  };

  const rejectEnquiry = async (id: string, reason: string) => {
    const enquiry = enquiries.find((item) => item.id === id);
    if (!enquiry?.draftId) return showToast('This enquiry has no draft to reject.', 'warning');
    try {
      await apiRequest(`/drafts/${enquiry.draftId}/reject`, { method: 'POST', body: JSON.stringify({ reason }) });
      await refreshAfter('Draft rejected');
    } catch (error) { showToast(error instanceof Error ? error.message : 'Could not reject draft', 'warning'); }
  };

  const togglePackingItem = (enquiryId: string, idx: number) => {
    const enquiry = enquiries.find((item) => item.id === enquiryId);
    if (!enquiry?.packingList?.[idx]) return;
    const packingList = enquiry.packingList.map((item, index) => index === idx ? { ...item, packed: !item.packed } : item);
    const progress = Object.fromEntries(packingList.map((item, index) => [`${item.sku || item.item}:${index}`, item.packed]));
    try {
      window.localStorage.setItem(packingProgressKey(enquiryId), JSON.stringify(progress));
    } catch {
      // Keep checklist interaction available for this page even if browser storage is unavailable.
    }
    setEnquiries((current) => current.map((item) => item.id === enquiryId ? { ...item, packingList } : item));
  };

  const updateCatalogueItem = async (id: string, patch: Partial<CatalogueItem>) => {
    const body: Record<string, unknown> = {};
    if (patch.name !== undefined) body.name = patch.name;
    if (patch.sku !== undefined) body.sku = patch.sku;
    if (patch.category !== undefined) body.category = patch.category;
    if (patch.unit !== undefined) body.unit = patch.unit;
    if (patch.rate !== undefined) body.rate = patch.rate;
    if (patch.stock !== undefined) body.stock = patch.stock;
    if (patch.lowStockThreshold !== undefined) body.low_stock_threshold = patch.lowStockThreshold;
    try {
      await apiRequest(`/catalogue/${id}`, { method: 'PATCH', body: JSON.stringify(body) });
      await refreshAfter('Catalogue item updated');
    } catch (error) { showToast(error instanceof Error ? error.message : 'Could not update catalogue', 'warning'); }
  };

  const importCatalogueCsv = async (file: File) => {
    if (!file.name.toLowerCase().endsWith('.csv')) {
      showToast('Choose a .csv file to import.', 'warning');
      return;
    }
    const data = new FormData();
    data.append('file', file);
    try {
      const result = await apiRequest<{ imported: number }>('/catalogue/import', { method: 'POST', body: data });
      await refreshAfter(`Imported ${result.imported} catalogue items`);
    } catch (error) { showToast(error instanceof Error ? error.message : 'Could not import catalogue', 'warning'); }
  };

  const updateStandingOrderStatus = async (id: string, status: StandingOrder['statusThisWeek']) => {
    const order = standingOrders.find((item) => item.id === id);
    if (!order?.runId) return showToast('The scheduler has not prepared this week’s run yet.', 'warning');
    const action = status === 'Accepted' ? 'accept' : status === 'Skipped' ? 'skip' : 'edit';
    try {
      await apiRequest(`/standing-orders/${id}/runs/${order.runId}/${action}`, { method: 'POST' });
      await refreshAfter(status === 'Accepted' ? 'Weekly dispatch accepted' : 'Standing order updated');
    } catch (error) { showToast(error instanceof Error ? error.message : 'Could not update standing order', 'warning'); }
  };

  const toggleStandingOrderActive = async (id: string) => {
    const order = standingOrders.find((item) => item.id === id);
    if (!order) return;
    try {
      await apiRequest(`/standing-orders/${id}`, { method: 'PATCH', body: JSON.stringify({ active: !order.active }) });
      await refreshAfter('Standing order updated');
    } catch (error) { showToast(error instanceof Error ? error.message : 'Could not update standing order', 'warning'); }
  };

  const updateStandingOrderItems = async (id: string, items: StandingOrder['items']) => {
    try {
      await apiRequest(`/standing-orders/${id}`, { method: 'PATCH', body: JSON.stringify({ items: items.map((item) => ({ sku: item.sku, quantity: item.qty })) }) });
      await refreshAfter('Standing order quantities updated');
    } catch (error) { showToast(error instanceof Error ? error.message : 'Could not update standing order', 'warning'); }
  };

  const toggleReminder = async (id: string) => {
    const reminder = reminders.find((item) => item.id === id);
    if (!reminder) return;
    try {
      await apiRequest(`/reminders/${id}`, { method: 'PATCH', body: JSON.stringify({ done: !reminder.done }) });
      await refreshState(false);
    } catch (error) { showToast(error instanceof Error ? error.message : 'Could not update reminder', 'warning'); }
  };

  const addReminder = async (task: Omit<ReminderTask, 'id'>) => {
    try {
      await apiRequest('/reminders', { method: 'POST', body: JSON.stringify({
        target: task.tab, kind: task.tag.toLowerCase().replaceAll(' ', '_'), due_at: new Date(Date.now() + 86400000).toISOString(),
        enquiry_id: task.enquiryId ? Number(task.enquiryId) : null, note: `${task.title} — ${task.customerOrContext}`,
      }) });
      await refreshAfter('Task added');
    } catch (error) { showToast(error instanceof Error ? error.message : 'Could not add reminder', 'warning'); }
  };

  const updateSettings = async (patch: Partial<ShopSettings>) => {
    const body = {
      ...(patch.shopName !== undefined ? { name: patch.shopName } : {}),
      ...(patch.mode !== undefined ? { mode: patch.mode } : {}),
      ...(patch.sessionLimitMinutes !== undefined ? { session_minutes: patch.sessionLimitMinutes } : {}),
      ...(patch.dailyTokenBudget !== undefined ? { token_limit: patch.dailyTokenBudget } : {}),
      ...(patch.autoApproveRepeatUnder !== undefined ? { auto_approve_amount: patch.autoApproveRepeatUnder } : {}),
      ...(patch.ownerName !== undefined ? { owner_name: patch.ownerName } : {}),
      ...(patch.city !== undefined ? { city: patch.city } : {}),
      ...(patch.telegramHandle !== undefined ? { telegram_handle: patch.telegramHandle } : {}),
      ...(patch.telegramConnected !== undefined ? { telegram_connected: patch.telegramConnected } : {}),
      ...(patch.dailyTokenBudget !== undefined ? { daily_token_budget: patch.dailyTokenBudget } : {}),
      ...(patch.alwaysAskNewCustomer !== undefined ? { always_ask_new_customer: patch.alwaysAskNewCustomer } : {}),
      ...(patch.alwaysAskOnDiscount !== undefined ? { always_ask_on_discount: patch.alwaysAskOnDiscount } : {}),
      ...(patch.reminderTemplateQuote !== undefined ? { reminder_template_quote: patch.reminderTemplateQuote } : {}),
      ...(patch.reminderTemplatePayment !== undefined ? { reminder_template_payment: patch.reminderTemplatePayment } : {}),
      ...(patch.enabledLanguages !== undefined ? { enabled_languages: patch.enabledLanguages } : {}),
    };
    try {
      await apiRequest('/settings', { method: 'PATCH', body: JSON.stringify(body) });
      await refreshAfter('Settings saved');
    } catch (error) { showToast(error instanceof Error ? error.message : 'Could not save settings', 'warning'); }
  };

  return (
    <AppStateContext.Provider value={{
      enquiries, catalogue, standingOrders, reminders, settings, toasts, showToast, dismissToast,
      acceptEnquiry, deleteEnquiry, completeOrder, clearEnquiryChat, updateEnquiryLineItems, rejectEnquiry, togglePackingItem, updateCatalogueItem,
      importCatalogueCsv, updateStandingOrderStatus, toggleStandingOrderActive, updateStandingOrderItems,
      toggleReminder, addReminder, updateSettings,
    }}>
      {children}
    </AppStateContext.Provider>
  );
};

export function useAppState(): AppStateContextValue {
  const context = useContext(AppStateContext);
  if (!context) throw new Error('useAppState must be used within AppStateProvider');
  return context;
}

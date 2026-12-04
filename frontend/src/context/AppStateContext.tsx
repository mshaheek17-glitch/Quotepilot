import React, { createContext, useContext, useEffect, useState } from 'react';
import type {
  CatalogueItem,
  Enquiry,
  QuoteLineItem,
  ReminderTask,
  ShopSettings,
  StandingOrder,
} from '../types';
import { initialCatalogue } from '../data/mockCatalogue';
import { initialEnquiries } from '../data/mockEnquiries';
import {
  initialReminders,
  initialSettings,
  initialStandingOrders,
} from '../data/mockOrdersAndTasks';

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
  updateEnquiryLineItems: (id: string, items: QuoteLineItem[]) => void;
  rejectEnquiry: (id: string, reason: string) => void;
  togglePackingItem: (enquiryId: string, idx: number) => void;
  updateCatalogueItem: (id: string, patch: Partial<CatalogueItem>) => void;
  importMockCsv: () => void;
  updateStandingOrderStatus: (id: string, status: StandingOrder['statusThisWeek']) => void;
  toggleStandingOrderActive: (id: string) => void;
  updateStandingOrderItems: (id: string, items: StandingOrder['items']) => void;
  toggleReminder: (id: string) => void;
  addReminder: (task: Omit<ReminderTask, 'id'>) => void;
  updateSettings: (patch: Partial<ShopSettings>) => void;
}

const AppStateContext = createContext<AppStateContextValue | null>(null);

export const AppStateProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [enquiries, setEnquiries] = useState<Enquiry[]>(initialEnquiries);
  const [catalogue, setCatalogue] = useState<CatalogueItem[]>(initialCatalogue);
  const [standingOrders, setStandingOrders] = useState<StandingOrder[]>(initialStandingOrders);
  const [reminders, setReminders] = useState<ReminderTask[]>(initialReminders);
  const [settings, setSettings] = useState<ShopSettings>(initialSettings);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  // Live session countdown ticker (decrements active sessions by 1s)
  useEffect(() => {
    const timer = setInterval(() => {
      setEnquiries((prev) =>
        prev.map((enq) =>
          enq.status !== 'Sent' && enq.status !== 'Rejected' && enq.sessionSecondsLeft > 0
            ? { ...enq, sessionSecondsLeft: enq.sessionSecondsLeft - 1 }
            : enq
        )
      );
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const showToast = (message: string, variant: ToastItem['variant'] = 'success') => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, message, variant }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  };

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const acceptEnquiry = (id: string) => {
    const target = enquiries.find((e) => e.id === id);
    if (!target) return;

    const now = new Date();
    const timeStr = now.toTimeString().slice(0, 5);

    setEnquiries((prev) =>
      prev.map((e) =>
        e.id === id
          ? {
              ...e,
              status: 'Sent',
              sentAt: timeStr,
              sessionSecondsLeft: 0,
              agentLogs: [
                ...e.agentLogs,
                {
                  id: `al-${Date.now()}`,
                  step: 'Owner Approval',
                  time: `${timeStr}:00`,
                  summary: 'Accepted & sent via Telegram; follow-up reminder saved',
                  reason: 'Owner approved draft; Telegram bot dispatched itemized quote.',
                },
              ],
            }
          : e
      )
    );

    // Auto-create follow-up reminder
    setReminders((prev) => [
      {
        id: `rem-${Date.now()}`,
        tab: 'customer',
        title: `Follow up on sent quote (${target.lineItems.length} item${target.lineItems.length > 1 ? 's' : ''})`,
        customerOrContext: `${target.customerName} (${target.customerHandle})`,
        dueTime: 'Tomorrow · 10:30 AM',
        done: false,
        tag: 'Follow-up',
        enquiryId: target.id,
      },
      ...prev,
    ]);

    showToast('Sent via Telegram, follow-up reminder saved', 'success');
  };

  const updateEnquiryLineItems = (id: string, items: QuoteLineItem[]) => {
    const subtotal = items.reduce((sum, i) => sum + i.qty * i.rate, 0);
    const gstTotal = items.reduce((sum, i) => sum + (i.qty * i.rate * i.gstPercent) / 100, 0);
    const grandTotal = subtotal + gstTotal;
    const now = new Date().toTimeString().slice(0, 8);

    setEnquiries((prev) =>
      prev.map((e) => {
        if (e.id !== id) return e;
        const updatedGuardrails = e.guardrails.map((g) =>
          g.id === 'g1'
            ? {
                ...g,
                status: 'pass' as const,
                detail: `Recalculated: ₹${subtotal.toFixed(2)} + ₹${gstTotal.toFixed(2)} GST = ₹${grandTotal.toFixed(2)}`,
              }
            : g
        );
        return {
          ...e,
          lineItems: items,
          guardrails: updatedGuardrails,
          agentLogs: [
            ...e.agentLogs,
            {
              id: `al-${Date.now()}`,
              step: 'Guardrail Re-check',
              time: now,
              summary: `Re-verified edited quote (₹${grandTotal.toFixed(2)})`,
              reason: 'Owner modified quantities/rates; arithmetic and GST totals re-validated.',
            },
          ],
        };
      })
    );
    showToast('Quote updated & guardrail checks re-verified', 'info');
  };

  const rejectEnquiry = (id: string, reason: string) => {
    const now = new Date().toTimeString().slice(0, 8);
    setEnquiries((prev) =>
      prev.map((e) =>
        e.id === id
          ? {
              ...e,
              status: 'Rejected',
              rejectionReason: reason,
              agentLogs: [
                ...e.agentLogs,
                {
                  id: `al-${Date.now()}`,
                  step: 'Draft Rejected',
                  time: now,
                  summary: 'Replacement draft requested by owner',
                  reason: reason || 'Owner requested a revised draft.',
                },
              ],
            }
          : e
      )
    );
    showToast('Replacement draft requested', 'warning');
  };

  const togglePackingItem = (enquiryId: string, idx: number) => {
    setEnquiries((prev) =>
      prev.map((e) => {
        if (e.id !== enquiryId || !e.packingList) return e;
        const nextList = e.packingList.map((p, i) => (i === idx ? { ...p, packed: !p.packed } : p));
        return { ...e, packingList: nextList };
      })
    );
  };

  const updateCatalogueItem = (id: string, patch: Partial<CatalogueItem>) => {
    setCatalogue((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
    showToast('Catalogue item updated', 'success');
  };

  const importMockCsv = () => {
    const newItems: CatalogueItem[] = [
      {
        id: `csv-${Date.now()}-1`,
        sku: 'KIR-OIL-GN',
        name: 'Gold Winner Groundnut Oil 1L',
        category: 'Oils',
        unit: 'pouch',
        rate: 178,
        gstPercent: 5,
        stock: 28,
        lowStockThreshold: 8,
        mode: 'kirana',
      },
      {
        id: `csv-${Date.now()}-2`,
        sku: 'PRT-BRCH-A4',
        name: 'A4 Tri-Fold Brochure (170gsm Gloss)',
        category: 'Flyers',
        unit: 'piece',
        rate: 12,
        gstPercent: 18,
        stock: 1500,
        lowStockThreshold: 200,
        mode: 'print',
      },
    ];
    setCatalogue((prev) => [...newItems, ...prev]);
    showToast('Imported 2 items from catalogue_export.csv', 'success');
  };

  const updateStandingOrderStatus = (id: string, status: StandingOrder['statusThisWeek']) => {
    setStandingOrders((prev) =>
      prev.map((o) => (o.id === id ? { ...o, statusThisWeek: status } : o))
    );
    showToast(
      status === 'Accepted'
        ? 'Weekly dispatch accepted & packing alert queued'
        : 'Standing order skipped for this week',
      status === 'Accepted' ? 'success' : 'info'
    );
  };

  const toggleStandingOrderActive = (id: string) => {
    setStandingOrders((prev) =>
      prev.map((o) => (o.id === id ? { ...o, active: !o.active } : o))
    );
  };

  const updateStandingOrderItems = (id: string, items: StandingOrder['items']) => {
    const totalAmount = items.reduce((s, it) => s + it.qty * it.rate, 0);
    setStandingOrders((prev) =>
      prev.map((o) => (o.id === id ? { ...o, items, totalAmount } : o))
    );
    showToast('Standing order quantities updated', 'success');
  };

  const toggleReminder = (id: string) => {
    setReminders((prev) => prev.map((r) => (r.id === id ? { ...r, done: !r.done } : r)));
  };

  const addReminder = (task: Omit<ReminderTask, 'id'>) => {
    setReminders((prev) => [{ ...task, id: `rem-${Date.now()}` }, ...prev]);
    showToast('Task added', 'success');
  };

  const updateSettings = (patch: Partial<ShopSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
    showToast('Settings saved', 'success');
  };

  return (
    <AppStateContext.Provider
      value={{
        enquiries,
        catalogue,
        standingOrders,
        reminders,
        settings,
        toasts,
        showToast,
        dismissToast,
        acceptEnquiry,
        updateEnquiryLineItems,
        rejectEnquiry,
        togglePackingItem,
        updateCatalogueItem,
        importMockCsv,
        updateStandingOrderStatus,
        toggleStandingOrderActive,
        updateStandingOrderItems,
        toggleReminder,
        addReminder,
        updateSettings,
      }}
    >
      {children}
    </AppStateContext.Provider>
  );
};

export function useAppState(): AppStateContextValue {
  const ctx = useContext(AppStateContext);
  if (!ctx) throw new Error('useAppState must be used within AppStateProvider');
  return ctx;
}

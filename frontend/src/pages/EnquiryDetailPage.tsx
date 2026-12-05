import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Loader2,
  Pencil,
  Send,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import {
  LanguageBadge,
  ModeBadge,
  SessionCountdownChip,
  StatusBadge,
} from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { ChatBubble } from '../components/ui/ChatBubble';
import { GuardrailRow } from '../components/ui/GuardrailRow';
import { Tabs } from '../components/ui/Tabs';
import { Modal } from '../components/ui/Modal';
import { EmptyState } from '../components/ui/EmptyState';
import type { QuoteLineItem } from '../types';

export const EnquiryDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const {
    enquiries,
    catalogue,
    acceptEnquiry,
    deleteEnquiry,
    completeOrder,
    clearEnquiryChat,
    updateEnquiryLineItems,
    rejectEnquiry,
    togglePackingItem,
  } = useAppState();

  const enquiry = enquiries.find((e) => e.id === id);

  const [centerTab, setCenterTab] = useState<'quote' | 'packing'>('quote');
  const [isEditing, setIsEditing] = useState(false);
  const [draftItems, setDraftItems] = useState<QuoteLineItem[]>([]);
  const [rechecking, setRechecking] = useState(false);
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [expandedLogs, setExpandedLogs] = useState<Record<string, boolean>>({});
  const [deadlineText, setDeadlineText] = useState('');
  const [deadlineConfirmed, setDeadlineConfirmed] = useState(false);

  useEffect(() => {
    if (enquiry) {
      setDraftItems(enquiry.lineItems.map((item) => ({ ...item })));
      setDeadlineText(enquiry.deadlineText || '');
      setDeadlineConfirmed(Boolean(enquiry.deadlineConfirmed));
      setIsEditing(false);
      setCenterTab('quote');
    }
  }, [enquiry?.id]);

  if (!enquiry) {
    return (
      <EmptyState
        icon={<XCircle className="h-5 w-5" />}
        title="Enquiry not found"
        description="This Telegram enquiry may have been archived or removed."
        action={
          <Link to="/app/inbox">
            <Button variant="primary" size="sm">
              Back to inbox
            </Button>
          </Link>
        }
      />
    );
  }

  const activeItems = isEditing ? draftItems : enquiry.lineItems;
  const subtotal = activeItems.reduce((sum, i) => sum + i.qty * i.rate, 0);
  const gstTotal = activeItems.reduce(
    (sum, i) => sum + (i.qty * i.rate * i.gstPercent) / 100,
    0
  );
  const grandTotal = subtotal + gstTotal;

  const handleSaveEdit = () => {
    setRechecking(true);
    setTimeout(() => {
      updateEnquiryLineItems(enquiry.id, draftItems, deadlineText, deadlineConfirmed);
      setRechecking(false);
      setIsEditing(false);
    }, 650);
  };

  const handleRejectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    rejectEnquiry(enquiry.id, rejectReason.trim() || 'Pricing or spec needs adjustment');
    setRejectReason('');
    setRejectModalOpen(false);
  };

  const toggleLog = (logId: string) => {
    setExpandedLogs((prev) => ({ ...prev, [logId]: !prev[logId] }));
  };

  const clearChat = () => {
    if (window.confirm('Permanently delete the saved transcript for this enquiry? The quote and audit records will remain.')) {
      void clearEnquiryChat(enquiry.id);
    }
  };

  const removeEnquiry = async () => {
    const confirmed = window.confirm(
      'Permanently delete this enquiry, all its drafts, transcript messages, reminders, and audit logs? This cannot be undone.'
    );
    if (!confirmed) return;
    if (await deleteEnquiry(enquiry.id)) {
      try {
        window.localStorage.removeItem(`quotepilot:packing-progress:${enquiry.id}`);
      } catch {
        // The enquiry has already been deleted from the API.
      }
      navigate('/app/inbox');
    }
  };

  const isFinalized = enquiry.status === 'Sent' || enquiry.status === 'Completed' || enquiry.status === 'Rejected';

  return (
    <div className="space-y-6 pb-28">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-[#151e32] pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            to="/app/inbox"
            className="inline-flex items-center gap-1.5 text-[13px] text-[#abaebb] hover:text-white transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to inbox
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-[28px] leading-[1.2] tracking-[-0.02em] text-white">
              {enquiry.customerName}
            </h1>
            <LanguageBadge language={enquiry.language} />
            <ModeBadge mode={enquiry.mode} />
            <StatusBadge status={enquiry.status} />
          </div>
          <p className="mt-1 font-mono-code text-[12px] text-[#abaebb]">
            {enquiry.customerHandle} · {enquiry.phone} · {enquiry.id.toUpperCase()}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <SessionCountdownChip secondsLeft={enquiry.sessionSecondsLeft} />
        </div>
      </div>

      {/* Status Banners */}
      {enquiry.status === 'Sent' && (
        <div className="flex items-center gap-3 rounded-[12px] border border-[#194735] bg-[#0d241b] p-4 text-[14px] text-[#6ce0a8]">
          <CheckCircle2 className="h-5 w-5 shrink-0" />
          <div>
            <span className="font-medium text-white">
              Sent via Telegram, follow-up reminder saved
            </span>
            {enquiry.sentAt && (
              <span className="ml-2 text-[12px] text-[#abaebb]">at {enquiry.sentAt}</span>
            )}
          </div>
        </div>
      )}

      {enquiry.status === 'Rejected' && (
        <div className="flex items-center gap-3 rounded-[12px] border border-[#542235] bg-[#2a121b] p-4 text-[14px] text-[#ff8aa8]">
          <XCircle className="h-5 w-5 shrink-0" />
          <div>
            <span className="font-medium text-white">Replacement draft requested</span>
            {enquiry.rejectionReason && (
              <p className="mt-0.5 text-[13px] text-[#c7c9d1]">
                Reason: {enquiry.rejectionReason}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Three-Column Core Workspace */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Telegram Chat Transcript */}
        <section className="lg:col-span-4 flex flex-col rounded-[12px] border border-[#172540] bg-[#0e111b] p-5">
          <div className="mb-4 flex items-center justify-between border-b border-[#24375a] pb-3">
            <div>
              <h2 className="text-[15px] font-medium text-white">Telegram transcript</h2>
              <p className="text-[12px] text-[#abaebb]">
                Detected: {enquiry.language}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-mono-code text-[11px] text-[#8798c1]">
                {enquiry.messages.length} msgs
              </span>
              {enquiry.messages.length > 0 && (
                <button
                  type="button"
                  onClick={clearChat}
                  title="Permanently delete saved transcript messages for this enquiry"
                  className="inline-flex items-center gap-1 rounded-[6px] border border-[#6b2b39] px-2 py-1 text-[11px] text-[#ff9aaa] hover:border-[#a64255] hover:bg-[#2a121b]"
                >
                  <Trash2 className="h-3 w-3" />
                  Clear chat
                </button>
              )}
            </div>
          </div>

          <div className="flex-1 space-y-3">
            {enquiry.messages.map((msg) => (
              <ChatBubble key={msg.id} message={msg} />
            ))}
            {enquiry.messages.length === 0 && (
              <p className="rounded-[8px] border border-dashed border-[#24375a] p-4 text-center text-[12px] text-[#abaebb]">
                Chat history has been cleared for this enquiry.
              </p>
            )}
          </div>

          {enquiry.deliveryNote && (
            <div className="mt-4 rounded-[8px] border border-[#151e32] bg-[#0b0c0e] p-3 text-[12px] text-[#abaebb]">
              <span className="font-medium text-[#85a6e9]">Delivery / Pickup: </span>
              {enquiry.deliveryNote}
            </div>
          )}
        </section>

        {/* Center: AI Draft Quote / Bill + Packing List */}
        <section className="lg:col-span-4 flex flex-col rounded-[12px] border border-[#172540] bg-[#0e111b] p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#24375a] pb-3">
            <h2 className="text-[15px] font-medium text-white">AI draft quote</h2>
            {enquiry.packingList && (
              <Tabs
                tabs={[
                  { id: 'quote', label: 'Quote / Bill' },
                  { id: 'packing', label: 'Packing list', count: enquiry.packingList.length },
                ]}
                activeTab={centerTab}
                onChange={(t) => setCenterTab(t as 'quote' | 'packing')}
              />
            )}
          </div>

          {centerTab === 'quote' ? (
            <div className="flex flex-1 flex-col justify-between space-y-4">
              <div className="space-y-2.5">
                {activeItems.map((item, idx) => (
                  <div
                    key={item.id}
                    className={`rounded-[8px] border p-3 ${
                      item.isAlternative
                        ? 'border-[#523b18] bg-[#2a1f0d]/40'
                        : 'border-[#151e32] bg-[#0d172b]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[13px] font-medium text-white">{item.name}</p>
                        <p className="font-mono-code text-[11px] text-[#abaebb]">
                          {item.sku} · GST {item.gstPercent}%
                        </p>
                      </div>
                      <span className="font-mono-code text-[13px] font-medium text-white tabular-nums">
                        ₹{(item.qty * item.rate).toFixed(2)}
                      </span>
                    </div>

                    {item.isAlternative && (
                      <div className="mt-2 rounded-[6px] border border-[#523b18] bg-[#0b0c0e] px-2.5 py-1.5 text-[12px] text-[#f5b963]">
                        Alternative suggested, price difference +₹{item.priceDiff} (replaces{' '}
                        {item.originalItem})
                      </div>
                    )}

                    {isEditing ? (
                      <div className="mt-2.5 grid grid-cols-2 gap-2">
                        <label className="text-[11px] text-[#abaebb]">
                          Qty ({item.unit})
                          <input
                            type="number"
                            min={0.01}
                            step="any"
                            value={item.qty}
                            onChange={(e) => {
                              const val = Math.max(0.01, Number(e.target.value) || 0.01);
                              setDraftItems((prev) =>
                                prev.map((it, i) => (i === idx ? { ...it, qty: val } : it))
                              );
                            }}
                            className="mt-1 w-full rounded-[6px] border border-[#24375a] bg-[#0b0c0e] px-2.5 py-1.5 font-mono-code text-[13px] text-white"
                          />
                        </label>
                        <label className="text-[11px] text-[#abaebb]">
                          Catalogue item (price read from rate card)
                          <select
                            value={item.sku}
                            onChange={(e) => {
                              const selected = catalogue.find((entry) => entry.sku === e.target.value);
                              if (!selected) return;
                              setDraftItems((prev) => prev.map((it, i) => i === idx ? {
                                ...it, sku: selected.sku, name: selected.name, unit: selected.unit, rate: selected.rate,
                              } : it));
                            }}
                            className="mt-1 w-full rounded-[6px] border border-[#24375a] bg-[#0b0c0e] px-2.5 py-1.5 text-[13px] text-white"
                          >
                            {catalogue.map((entry) => <option key={entry.sku} value={entry.sku}>{entry.name} · ₹{entry.rate.toFixed(2)} · stock {entry.stock}</option>)}
                          </select>
                        </label>
                      </div>
                    ) : (
                      <p className="mt-1.5 font-mono-code text-[12px] text-[#abaebb]">
                        {item.qty} {item.unit} × ₹{item.rate.toFixed(2)}
                      </p>
                    )}
                  </div>
                ))}
              </div>

              {(enquiry.alternatives?.length || 0) > 0 && (
                <div className="rounded-[8px] border border-[#523b18] bg-[#2a1f0d]/40 p-3">
                  <p className="text-[12px] font-medium text-[#f5b963]">Owner review: in-stock alternatives</p>
                  {enquiry.alternatives?.map((alternative) => (
                    <p key={alternative.sku} className="mt-1 text-[12px] text-white">
                      {alternative.requestedName} (stock {alternative.requestedStock}) → {alternative.name} at ₹{alternative.rate.toFixed(2)}/{alternative.unit}
                      {' '}({alternative.priceDifference >= 0 ? '+' : ''}₹{alternative.priceDifference.toFixed(2)} per {alternative.unit}; stock {alternative.stockAvailable}).
                      {' '}Use Edit to swap it; the customer is not changed until the owner offers it and the customer agrees.
                    </p>
                  ))}
                </div>
              )}

              {isEditing && (
                <div className="space-y-3">
                  <label className="block text-[11px] text-[#abaebb]">
                    Confirm or change deadline
                    <input value={deadlineText} onChange={(e) => { setDeadlineText(e.target.value); setDeadlineConfirmed(false); }}
                      placeholder="e.g. tomorrow evening" className="mt-1 w-full rounded-[6px] border border-[#24375a] bg-[#0b0c0e] px-2.5 py-2 text-[13px] text-white" />
                  </label>
                  <label className="flex items-center gap-2 text-[12px] text-[#abaebb]">
                    <input type="checkbox" checked={deadlineConfirmed} onChange={(e) => setDeadlineConfirmed(e.target.checked)} disabled={!deadlineText.trim()} />
                    I confirm this requested deadline with the customer
                  </label>
                  <div className="flex items-center justify-end gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setDraftItems(enquiry.lineItems.map((i) => ({ ...i })));
                      setDeadlineText(enquiry.deadlineText || '');
                      setDeadlineConfirmed(Boolean(enquiry.deadlineConfirmed));
                      setIsEditing(false);
                    }}
                  >
                    Cancel
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={handleSaveEdit}
                    disabled={rechecking}
                  >
                    {rechecking ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Re-running guardrails...
                      </>
                    ) : (
                      'Save & re-run guardrail'
                    )}
                  </Button>
                  </div>
                </div>
              )}

              {/* Totals Summary */}
              <div className="space-y-1.5 border-t border-[#24375a] pt-3 text-[13px]">
                <div className="flex justify-between text-[#abaebb]">
                  <span>Subtotal</span>
                  <span className="font-mono-code tabular-nums">₹{subtotal.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-[#abaebb]">
                  <span>GST</span>
                  <span className="font-mono-code tabular-nums">₹{gstTotal.toFixed(2)}</span>
                </div>
                <div className="flex justify-between border-t border-[#151e32] pt-2 text-[15px] font-medium text-white">
                  <span>Grand total</span>
                  <span className="font-mono-code tabular-nums">₹{grandTotal.toFixed(2)}</span>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              {enquiry.status === 'Sent' && enquiry.packingList && enquiry.packingList.length > 0 && (
                <div className="mb-3 rounded-[8px] border border-[#24375a] bg-[#0b1220] p-3">
                  <p className="mb-3 text-[12px] text-[#abaebb]">
                    {enquiry.packingList.filter((item) => item.packed).length} of {enquiry.packingList.length} items packed
                  </p>
                  {enquiry.packingList.every((item) => item.packed) && (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => completeOrder(enquiry.id)}
                    >
                      Complete order &amp; remove from Inbox
                    </Button>
                  )}
                </div>
              )}
              {enquiry.packingList?.map((p, idx) => (
                <label
                  key={idx}
                  className="flex items-start gap-3 rounded-[8px] border border-[#151e32] bg-[#0d172b] p-3 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={p.packed}
                    onChange={() => togglePackingItem(enquiry.id, idx)}
                    className="mt-0.5 h-4 w-4 accent-[#2862d7] cursor-pointer"
                  />
                  <div className="flex-1">
                    <p
                      className={`text-[13px] font-medium ${
                        p.packed ? 'line-through text-[#abaebb]' : 'text-white'
                      }`}
                    >
                      {p.item}
                    </p>
                    <p className="font-mono-code text-[11px] text-[#85a6e9]">
                      Qty: {p.qty} {p.aisle ? `· ${p.aisle}` : ''}
                    </p>
                  </div>
                </label>
              ))}
              {enquiry.status === 'Completed' && (
                <p className="mt-4 rounded-[8px] border border-[#194735] bg-[#0d241b] p-3 text-[12px] text-[#6ce0a8]">
                  Order completed. It is no longer in the active inbox.
                </p>
              )}
            </div>
          )}
        </section>

        {/* Right: Guardrail Agent & Activity Log */}
        <section className="lg:col-span-4 flex flex-col rounded-[12px] border border-[#172540] bg-[#0e111b] p-5 space-y-5">
          <div>
            <div className="mb-3 flex items-center justify-between border-b border-[#24375a] pb-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#85a6e9]" />
                <h2 className="text-[15px] font-medium text-white">Guardrail agent</h2>
              </div>
              {rechecking && (
                <span className="inline-flex items-center gap-1.5 text-[12px] text-[#85a6e9]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Checking...
                </span>
              )}
            </div>

            <div className="space-y-2">
              {enquiry.guardrails.map((check) => (
                <GuardrailRow key={check.id} check={check} />
              ))}
            </div>
          </div>

          <div className="border-t border-[#24375a] pt-4">
            <h3 className="mb-2.5 text-[13px] font-medium uppercase tracking-[0.02em] text-[#abaebb]">
              Agent activity log
            </h3>
            <div className="space-y-2">
              {enquiry.agentLogs.map((log) => {
                const open = !!expandedLogs[log.id];
                return (
                  <div
                    key={log.id}
                    className="rounded-[8px] border border-[#151e32] bg-[#0b0c0e] p-3"
                  >
                    <div className="flex items-center justify-between text-[11px] text-[#8798c1]">
                      <span className="font-medium">{log.step}</span>
                      <span className="font-mono-code">{log.time}</span>
                    </div>
                    <p className="mt-1 text-[13px] text-white">{log.summary}</p>
                    <button
                      type="button"
                      onClick={() => toggleLog(log.id)}
                      className="mt-1.5 inline-flex items-center gap-1 text-[12px] text-[#2862d7] hover:underline cursor-pointer"
                    >
                      {open ? (
                        <ChevronDown className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5" />
                      )}
                      Why did the agent do this?
                    </button>
                    {open && (
                      <p className="mt-1.5 border-t border-[#151e32] pt-1.5 text-[12px] text-[#abaebb]">
                        {log.reason}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </div>

      {/* Sticky Bottom Action Bar */}
      <div className="fixed bottom-0 left-0 right-0 z-30 border-t border-[#172540] bg-[#0b0c0e]/95 px-4 py-3 backdrop-blur-md lg:left-60">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-3">
          <div className="text-[13px] text-[#abaebb]">
            Total:{' '}
            <span className="font-mono-code text-[15px] font-medium text-white">
              ₹{grandTotal.toFixed(2)}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="ghost"
              size="sm"
              onClick={removeEnquiry}
              className="border-[#6b2b39] text-[#ff9aaa] hover:border-[#a64255] hover:bg-[#2a121b]"
            >
              <Trash2 className="h-4 w-4" />
              Delete enquiry &amp; draft
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={isFinalized}
              onClick={() => setRejectModalOpen(true)}
            >
              <XCircle className="h-4 w-4" />
              Reject
            </Button>

            <Button
              variant="ghost"
              size="sm"
              disabled={isFinalized}
              onClick={() => {
                setCenterTab('quote');
                setIsEditing((v) => !v);
              }}
            >
              <Pencil className="h-4 w-4" />
              {isEditing ? 'Editing...' : 'Edit'}
            </Button>

            <Button
              variant="primary"
              size="sm"
                disabled={isFinalized || isEditing || enquiry.guardrails.some((check) => check.status === 'fail')}
              onClick={() => acceptEnquiry(enquiry.id)}
            >
              <Send className="h-4 w-4" />
              Accept &amp; send
            </Button>
          </div>
        </div>
      </div>

      {/* Reject Reason Modal */}
      <Modal
        open={rejectModalOpen}
        onClose={() => setRejectModalOpen(false)}
        title="Reject draft & request replacement"
        description="Tell the agent what to fix so it can prepare a new draft."
      >
        <form onSubmit={handleRejectSubmit} className="space-y-4">
          <textarea
            rows={3}
            required
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="e.g., Offer 170gsm matte instead of 130gsm, or move deadline to Saturday."
            className="w-full rounded-[8px] border border-[#172540] bg-[#0b0c0e] p-3 text-[14px] text-white placeholder:text-[#abaebb]"
          />
          <div className="flex justify-end gap-2.5">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setRejectModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm">
              Request replacement draft
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

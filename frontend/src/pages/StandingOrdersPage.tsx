import React, { useState } from 'react';
import { Calendar, Check, PackageCheck, Pencil, SkipForward, Truck } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { FeatureCard, HighlightedCard } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Toggle } from '../components/ui/Toggle';
import { Modal } from '../components/ui/Modal';
import type { StandingOrder } from '../types';

export const StandingOrdersPage: React.FC = () => {
  const {
    standingOrders,
    updateStandingOrderStatus,
    toggleStandingOrderActive,
    updateStandingOrderItems,
  } = useAppState();

  const [editingOrder, setEditingOrder] = useState<StandingOrder | null>(null);
  const [editItems, setEditItems] = useState<StandingOrder['items']>([]);

  const nextDispatchOrder =
    standingOrders.find((o) => o.active && o.statusThisWeek === 'Pending') ||
    standingOrders[0];

  const openEditModal = (order: StandingOrder) => {
    setEditingOrder(order);
    setEditItems(order.items.map((i) => ({ ...i })));
  };

  const handleSaveItems = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOrder) return;
    updateStandingOrderItems(editingOrder.id, editItems);
    setEditingOrder(null);
  };

  return (
    <div className="space-y-8 pb-8">
      <div>
        <p className="section-label">Recurring wholesale runs</p>
        <h1 className="font-display mt-1 text-[32px] leading-[1.13] tracking-[-0.02em] text-white">
          Standing orders
        </h1>
      </div>

      {/* Wholesaler Dispatch Alert Preview */}
      {nextDispatchOrder && (
        <HighlightedCard>
          <div className="flex flex-col justify-between gap-6 lg:flex-row">
            <div className="space-y-2 max-w-xl">
              <div className="flex items-center gap-2">
                <Truck className="h-4 w-4 text-[#85a6e9]" />
                <span className="text-[12px] font-medium uppercase tracking-[0.02em] text-[#85a6e9]">
                  Wholesaler dispatch alert preview
                </span>
              </div>
              <h2 className="text-[22px] font-medium text-white">
                {nextDispatchOrder.shopName} · {nextDispatchOrder.nextDispatchDate}
              </h2>
              <p className="text-[14px] text-[#c7c9d1]">
                Auto-prepared weekly packing list for {nextDispatchOrder.shopkeeperName} (
                {nextDispatchOrder.telegramHandle}). Confirm before morning tempo loading.
              </p>
            </div>

            <div className="min-w-[260px] rounded-[12px] border border-[#24375a] bg-[#0d172b] p-4">
              <div className="mb-2 flex items-center justify-between text-[12px] text-[#abaebb]">
                <span className="inline-flex items-center gap-1.5 font-medium text-white">
                  <PackageCheck className="h-3.5 w-3.5 text-[#85a6e9]" />
                  Packing list
                </span>
                <span className="font-mono-code text-white">
                  ₹{nextDispatchOrder.totalAmount.toLocaleString('en-IN')}
                </span>
              </div>
              <ul className="space-y-1.5 text-[13px] text-[#c7c9d1]">
                {nextDispatchOrder.items.map((item) => (
                  <li key={item.sku} className="flex justify-between gap-3">
                    <span className="truncate">{item.name}</span>
                    <span className="font-mono-code shrink-0 text-[#85a6e9]">
                      {item.qty} {item.unit}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </HighlightedCard>
      )}

      {/* Weekly Recurring Orders List */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {standingOrders.map((order) => (
          <FeatureCard key={order.id} elevated>
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#24375a] pb-4">
              <div>
                <div className="flex items-center gap-2.5">
                  <h3 className="text-[17px] font-medium text-white">{order.shopName}</h3>
                  <Badge
                    variant={
                      order.statusThisWeek === 'Accepted'
                        ? 'success'
                        : order.statusThisWeek === 'Skipped'
                        ? 'default'
                        : 'warning'
                    }
                  >
                    {order.statusThisWeek}
                  </Badge>
                </div>
                <p className="mt-0.5 text-[13px] text-[#abaebb]">
                  {order.shopkeeperName} ·{' '}
                  <span className="font-mono-code text-[#85a6e9]">{order.telegramHandle}</span>
                </p>
              </div>

              <Toggle
                checked={order.active}
                onChange={() => toggleStandingOrderActive(order.id)}
              />
            </div>

            <div className="mt-4 flex items-center gap-2 text-[12px] text-[#abaebb]">
              <Calendar className="h-3.5 w-3.5 text-[#8798c1]" />
              <span>Every {order.weekday}</span>
              <span>·</span>
              <span className="text-white">Next: {order.nextDispatchDate}</span>
            </div>

            <div className="mt-4 space-y-2 rounded-[8px] border border-[#151e32] bg-[#0b0c0e] p-3">
              {order.items.map((it) => (
                <div
                  key={it.sku}
                  className="flex items-center justify-between text-[13px] text-[#c7c9d1]"
                >
                  <span className="truncate">{it.name}</span>
                  <span className="font-mono-code shrink-0 text-white">
                    {it.qty} {it.unit} · ₹{(it.qty * it.rate).toLocaleString('en-IN')}
                  </span>
                </div>
              ))}
              <div className="flex justify-between border-t border-[#151e32] pt-2 text-[13px] font-medium text-white">
                <span>Weekly total</span>
                <span className="font-mono-code">
                  ₹{order.totalAmount.toLocaleString('en-IN')}
                </span>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => updateStandingOrderStatus(order.id, 'Skipped')}
              >
                <SkipForward className="h-3.5 w-3.5" />
                Skip this week
              </Button>
              <Button variant="ghost" size="sm" onClick={() => openEditModal(order)}>
                <Pencil className="h-3.5 w-3.5" />
                Edit
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => updateStandingOrderStatus(order.id, 'Accepted')}
              >
                <Check className="h-3.5 w-3.5" />
                Accept
              </Button>
            </div>
          </FeatureCard>
        ))}
      </div>

      {/* Edit Quantities Modal */}
      <Modal
        open={!!editingOrder}
        onClose={() => setEditingOrder(null)}
        title={`Edit quantities — ${editingOrder?.shopName}`}
        description="Adjust this week's recurring dispatch quantities."
      >
        <form onSubmit={handleSaveItems} className="space-y-3">
          {editItems.map((it, idx) => (
            <div
              key={it.sku}
              className="flex items-center justify-between gap-3 rounded-[8px] border border-[#151e32] bg-[#0b0c0e] p-3"
            >
              <span className="text-[13px] text-white">{it.name}</span>
              <input
                type="number"
                min={1}
                value={it.qty}
                onChange={(e) => {
                  const val = Math.max(1, Number(e.target.value) || 1);
                  setEditItems((prev) =>
                    prev.map((row, i) => (i === idx ? { ...row, qty: val } : row))
                  );
                }}
                className="w-20 rounded-[6px] border border-[#24375a] bg-[#0e111b] px-2.5 py-1 text-right font-mono-code text-[13px] text-white"
              />
            </div>
          ))}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => setEditingOrder(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm">
              Save quantities
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

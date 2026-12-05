import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Inbox as InboxIcon, Search } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { Tabs } from '../components/ui/Tabs';
import {
  LanguageBadge,
  ModeBadge,
  SessionCountdownChip,
  StatusBadge,
} from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import type { EnquiryStatus, ShopMode } from '../types';

export const InboxPage: React.FC = () => {
  const { enquiries } = useAppState();
  const navigate = useNavigate();

  const [statusFilter, setStatusFilter] = useState<'all' | EnquiryStatus>('all');
  const [modeFilter, setModeFilter] = useState<'all' | ShopMode>('all');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    return enquiries.filter((e) => {
      if (statusFilter === 'all' && e.status === 'Completed') return false;
      if (statusFilter !== 'all' && e.status !== statusFilter) return false;
      if (modeFilter !== 'all' && e.mode !== modeFilter) return false;
      if (query.trim()) {
        const q = query.toLowerCase();
        return (
          e.customerName.toLowerCase().includes(q) ||
          e.previewText.toLowerCase().includes(q) ||
          e.language.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [enquiries, statusFilter, modeFilter, query]);

  const tabOptions = [
    { id: 'all', label: 'Active', count: enquiries.filter((e) => e.status !== 'Completed').length },
    {
      id: 'Awaiting approval',
      label: 'Awaiting approval',
      count: enquiries.filter((e) => e.status === 'Awaiting approval').length,
    },
    {
      id: 'Needs details',
      label: 'Needs details',
      count: enquiries.filter((e) => e.status === 'Needs details').length,
    },
    {
      id: 'New',
      label: 'New',
      count: enquiries.filter((e) => e.status === 'New').length,
    },
    {
      id: 'Sent',
      label: 'Sent',
      count: enquiries.filter((e) => e.status === 'Sent').length,
    },
    {
      id: 'Completed',
      label: 'Completed',
      count: enquiries.filter((e) => e.status === 'Completed').length,
    },
  ];

  return (
    <div className="space-y-6 pb-8">
      <div>
        <p className="section-label">Telegram queue</p>
        <h1 className="font-display mt-1 text-[32px] leading-[1.13] tracking-[-0.02em] text-white">
          Enquiry inbox
        </h1>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Tabs
          tabs={tabOptions}
          activeTab={statusFilter}
          onChange={(id) => setStatusFilter(id as 'all' | EnquiryStatus)}
        />

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 sm:w-64 sm:flex-none">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#abaebb]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search customer or language..."
              className="w-full rounded-[8px] border border-[#172540] bg-[#0e111b] py-2 pl-9 pr-3 text-[13px] text-white placeholder:text-[#abaebb]"
            />
          </div>

          <select
            aria-label="Filter by shop mode"
            value={modeFilter}
            onChange={(e) => setModeFilter(e.target.value as 'all' | ShopMode)}
            className="rounded-[8px] border border-[#172540] bg-[#0e111b] px-3 py-2 text-[13px] text-white"
          >
            <option value="all">All modes</option>
            <option value="print">Print shop</option>
            <option value="kirana">Kirana</option>
            <option value="wholesaler">Wholesaler</option>
          </select>
        </div>
      </div>

      {/* Enquiry List */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={<InboxIcon className="h-5 w-5" />}
          title="No matching enquiries"
          description="Try clearing your search or switching the status filter."
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((enq) => {
            const total = enq.lineItems.reduce(
              (sum, i) => sum + i.qty * i.rate * (1 + i.gstPercent / 100),
              0
            );
            return (
              <button
                key={enq.id}
                type="button"
                onClick={() => navigate(`/app/enquiry/${enq.id}`)}
                className="w-full text-left rounded-[12px] border border-[#172540] bg-[#0e111b] p-4 transition-colors duration-150 hover:border-[#24375a] hover:bg-[#0d172b] cursor-pointer"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[15px] font-medium text-white">
                      {enq.customerName}
                    </span>
                    <span className="font-mono-code text-[12px] text-[#abaebb]">
                      {enq.customerHandle}
                    </span>
                    <LanguageBadge language={enq.language} />
                    <ModeBadge mode={enq.mode} />
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <SessionCountdownChip secondsLeft={enq.sessionSecondsLeft} />
                    <StatusBadge status={enq.status} />
                  </div>
                </div>

                <p className="mt-2 text-[14px] text-[#c7c9d1]">{enq.previewText}</p>

                {enq.lineItems.length > 0 && (
                  <div aria-label="Detected quote items" className="mt-3 flex flex-wrap gap-2">
                    {enq.lineItems.map((item) => (
                      <span
                        key={item.id}
                        className="rounded-[7px] border border-[#24375a] bg-[#0b1220] px-2.5 py-1.5 text-[12px] text-[#c7c9d1]"
                      >
                        {item.qty} {item.unit} {item.name}
                        <span className="ml-1.5 text-[#85a6e9]">₹{item.rate.toFixed(2)}</span>
                      </span>
                    ))}
                  </div>
                )}

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#abaebb]">
                  <span>Received {enq.receivedAt}</span>
                  <span className="font-mono-code">
                    Draft: <span className="text-white">₹{total.toFixed(2)}</span> ·{' '}
                    {enq.lineItems.length} item{enq.lineItems.length > 1 ? 's' : ''}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

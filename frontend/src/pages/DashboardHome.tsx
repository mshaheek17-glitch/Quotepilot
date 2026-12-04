import React from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  BellRing,
  CheckCircle2,
  Clock,
  Inbox,
  PackageMinus,
  Sparkles,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { FeatureCard, HighlightedCard, StatHighlightRow } from '../components/ui/Card';
import {
  LanguageBadge,
  ModeBadge,
  SessionCountdownChip,
  StatusBadge,
} from '../components/ui/Badge';
import { Button } from '../components/ui/Button';

export const DashboardHome: React.FC = () => {
  const { enquiries, catalogue, reminders, toggleReminder, standingOrders, settings } =
    useAppState();

  const pendingApprovals = enquiries.filter(
    (e) => e.status === 'Awaiting approval' || e.status === 'New' || e.status === 'Needs details'
  );
  const sentToday = enquiries.filter((e) => e.status === 'Sent').length;
  const followUpsDue = reminders.filter((r) => !r.done).length;
  const lowStockItems = catalogue.filter((c) => c.stock <= c.lowStockThreshold);

  const calcTotal = (items: typeof enquiries[number]['lineItems']) =>
    items.reduce((sum, i) => sum + i.qty * i.rate * (1 + i.gstPercent / 100), 0);

  return (
    <div className="space-y-8 pb-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="section-label">Operations overview</p>
          <h1 className="font-display mt-1 text-[32px] leading-[1.13] tracking-[-0.02em] text-white sm:text-[36px]">
            Good afternoon, {settings.ownerName.split(' ')[0]}
          </h1>
        </div>
        <Link to="/app/inbox">
          <Button variant="primary" size="sm">
            Review inbox ({pendingApprovals.length})
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </Link>
      </div>

      {/* Stat Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <FeatureCard elevated>
          <div className="flex items-center justify-between text-[#abaebb]">
            <span className="text-[13px]">Pending approvals</span>
            <Inbox className="h-4 w-4 text-[#85a6e9]" />
          </div>
          <p className="font-display mt-3 text-[36px] leading-none text-white tabular-nums">
            {pendingApprovals.length}
          </p>
          <p className="mt-2 text-[12px] text-[#abaebb]">Awaiting owner sign-off</p>
        </FeatureCard>

        <FeatureCard elevated>
          <div className="flex items-center justify-between text-[#abaebb]">
            <span className="text-[13px]">Quotes sent today</span>
            <CheckCircle2 className="h-4 w-4 text-[#6ce0a8]" />
          </div>
          <p className="font-display mt-3 text-[36px] leading-none text-white tabular-nums">
            {sentToday + 11}
          </p>
          <p className="mt-2 text-[12px] text-[#abaebb]">Via Telegram bot</p>
        </FeatureCard>

        <FeatureCard elevated>
          <div className="flex items-center justify-between text-[#abaebb]">
            <span className="text-[13px]">Follow-ups due</span>
            <BellRing className="h-4 w-4 text-[#f5b963]" />
          </div>
          <p className="font-display mt-3 text-[36px] leading-none text-white tabular-nums">
            {followUpsDue}
          </p>
          <p className="mt-2 text-[12px] text-[#abaebb]">Customer & owner tasks</p>
        </FeatureCard>

        <FeatureCard elevated>
          <div className="flex items-center justify-between text-[#abaebb]">
            <span className="text-[13px]">Low-stock items</span>
            <PackageMinus className="h-4 w-4 text-[#ff8aa8]" />
          </div>
          <p className="font-display mt-3 text-[36px] leading-none text-white tabular-nums">
            {lowStockItems.length}
          </p>
          <p className="mt-2 text-[12px] text-[#abaebb]">At or below threshold</p>
        </FeatureCard>
      </div>

      {/* Main Grid: Needs Approval + Reminders & Digest */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Needs your approval */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[18px] font-medium text-white">Needs your approval</h2>
            <Link
              to="/app/inbox"
              className="text-[13px] font-medium text-[#2862d7] hover:underline"
            >
              View all
            </Link>
          </div>

          <div className="space-y-3">
            {pendingApprovals.slice(0, 5).map((enq) => {
              const hasWarning = enq.guardrails.some(
                (g) => g.status === 'warn' || g.status === 'fail'
              );
              const total = calcTotal(enq.lineItems);

              return (
                <Link
                  key={enq.id}
                  to={`/app/enquiry/${enq.id}`}
                  className="block rounded-[12px] border border-[#172540] bg-[#0e111b] p-4 transition-colors duration-150 hover:border-[#24375a] hover:bg-[#0d172b]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="text-[15px] font-medium text-white">
                        {enq.customerName}
                      </span>
                      <LanguageBadge language={enq.language} />
                      <ModeBadge mode={enq.mode} />
                    </div>
                    <div className="flex items-center gap-2">
                      <SessionCountdownChip secondsLeft={enq.sessionSecondsLeft} />
                      <StatusBadge status={enq.status} />
                    </div>
                  </div>

                  <p className="mt-2 text-[14px] text-[#c7c9d1] truncate">{enq.previewText}</p>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[12px]">
                    <span className="font-mono-code text-[#abaebb]">
                      Draft total: <strong className="text-white">₹{total.toFixed(2)}</strong>
                    </span>
                    {hasWarning ? (
                      <span className="inline-flex items-center gap-1 text-[#f5b963]">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Guardrail flag — review needed
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[#6ce0a8]">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        All guardrails passed
                      </span>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        </div>

        {/* Right Column: Daily Digest + Today's Reminders */}
        <div className="lg:col-span-5 space-y-6">
          <HighlightedCard>
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-[12px] font-medium uppercase tracking-[0.02em] text-[#85a6e9]">
                <Sparkles className="h-3.5 w-3.5" />
                Daily digest
              </span>
              <span className="font-mono-code text-[12px] text-[#abaebb]">Today</span>
            </div>
            <h2 className="mt-2 text-[20px] font-medium text-white">
              Agent copilot summary
            </h2>
            <p className="mt-1.5 text-[14px] text-[#c7c9d1]">
              QuotePilot handled 14 Telegram enquiries today, clarified 4 missing specs, and
              caught 1 out-of-stock milk substitution before billing.
            </p>
            <div className="mt-5 space-y-2.5 border-t border-[#24375a] pt-4">
              <StatHighlightRow
                icon={<Clock className="h-4 w-4" />}
                label="Avg. draft turnaround"
                value="18 sec"
              />
              <StatHighlightRow
                icon={<CheckCircle2 className="h-4 w-4" />}
                label="Standing orders due"
                value={`${standingOrders.filter((o) => o.statusThisWeek === 'Pending').length} pending`}
              />
              <StatHighlightRow
                icon={<Inbox className="h-4 w-4" />}
                label="Token budget used"
                value={`${Math.round((settings.tokensUsedToday / settings.dailyTokenBudget) * 100)}%`}
              />
            </div>
          </HighlightedCard>

          <FeatureCard>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-[16px] font-medium text-white">Today&apos;s reminders</h2>
              <Link
                to="/app/reminders"
                className="text-[13px] font-medium text-[#2862d7] hover:underline"
              >
                All tasks
              </Link>
            </div>
            <div className="space-y-2.5">
              {reminders.slice(0, 4).map((rem) => (
                <label
                  key={rem.id}
                  className="flex items-start gap-3 rounded-[8px] border border-[#151e32] bg-[#0b0c0e] p-3 cursor-pointer hover:border-[#172540] transition-colors"
                >
                  <input
                    type="checkbox"
                    checked={rem.done}
                    onChange={() => toggleReminder(rem.id)}
                    className="mt-0.5 h-4 w-4 rounded-[2px] border-[#3c3f44] bg-[#0e111b] accent-[#2862d7] cursor-pointer"
                  />
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-[13px] font-medium ${
                        rem.done ? 'line-through text-[#abaebb]' : 'text-white'
                      }`}
                    >
                      {rem.title}
                    </p>
                    <p className="mt-0.5 text-[12px] text-[#abaebb]">
                      {rem.customerOrContext} · <span className="text-[#8798c1]">{rem.dueTime}</span>
                    </p>
                  </div>
                </label>
              ))}
            </div>
          </FeatureCard>
        </div>
      </div>
    </div>
  );
};

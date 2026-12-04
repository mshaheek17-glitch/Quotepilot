import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BellRing,
  CheckCircle2,
  Clock,
  Languages,
  Package,
  Printer,
  Repeat,
  ShieldCheck,
  Store,
  Terminal,
  Warehouse,
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { FeatureCard, HighlightedCard } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { CodeBlock } from '../components/ui/CodeBlock';

export const LandingPage: React.FC = () => {
  const workflowSteps = [
    'Telegram message',
    'Intake',
    'Clarification',
    'Pricing & Stock',
    'Guardrail',
    'Owner approval',
    'Send + follow-up',
  ];

  const features = [
    {
      icon: <Languages className="h-5 w-5 text-[#2862d7]" />,
      title: 'Multilingual intake',
      desc: 'Understands Hindi, Kannada, Tamil, Telugu, English, and Hinglish — including voice notes and handwritten list photos.',
    },
    {
      icon: <ShieldCheck className="h-5 w-5 text-[#2862d7]" />,
      title: 'Guardrail agent',
      desc: 'Verifies arithmetic, rate-card match, stock availability, and deadline feasibility before you ever see the draft.',
    },
    {
      icon: <CheckCircle2 className="h-5 w-5 text-[#2862d7]" />,
      title: 'Accept, edit, or reject',
      desc: 'One tap to send via Telegram, inline edit quantities and rates, or reject with a reason to regenerate.',
    },
    {
      icon: <Clock className="h-5 w-5 text-[#2862d7]" />,
      title: 'Token sessions',
      desc: '10-minute bounded customer sessions keep conversations focused and prevent runaway AI token spend.',
    },
    {
      icon: <BellRing className="h-5 w-5 text-[#2862d7]" />,
      title: 'Follow-up reminders',
      desc: 'Every accepted quote auto-schedules a customer follow-up and creates owner stock or payment tasks.',
    },
    {
      icon: <Repeat className="h-5 w-5 text-[#2862d7]" />,
      title: 'Standing orders',
      desc: 'Weekly recurring orders from kirana shopkeepers turn into one-click dispatch alerts and packing lists.',
    },
  ];

  return (
    <div className="min-h-screen bg-[#0b0c0e] text-white">
      {/* Sticky Transparent Top Nav */}
      <header className="sticky top-0 z-40 h-16 bg-[#0b0c0e]/85 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-[1200px] items-center justify-between px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5 text-white">
            <span className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-[#172540] bg-[#0d172b]">
              <Terminal className="h-4 w-4 text-[#85a6e9]" />
            </span>
            <span className="font-display text-[20px] font-medium tracking-[-0.02em]">
              QuotePilot
            </span>
          </Link>

          <nav className="hidden items-center gap-7 text-[14px] text-[#abaebb] md:flex">
            <a href="#modes" className="hover:text-white transition-colors">
              Shop modes
            </a>
            <a href="#how-it-works" className="hover:text-white transition-colors">
              How it works
            </a>
            <a href="#features" className="hover:text-white transition-colors">
              Capabilities
            </a>
            <Link to="/app/demo" className="hover:text-white transition-colors">
              Demo timer
            </Link>
          </nav>

          <div className="flex items-center gap-3">
            <Link to="/app">
              <Button variant="primary" size="sm">
                Open dashboard
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Split Layout with Aurora Glows */}
      <section className="aurora-hero-bg relative overflow-hidden pt-12 pb-20 sm:pt-20 sm:pb-24">
        <div
          aria-hidden="true"
          className="aurora-purple-glow pointer-events-none absolute inset-0"
        />
        <div
          aria-hidden="true"
          className="aurora-pink-glow pointer-events-none absolute inset-0"
        />

        <div className="relative mx-auto grid max-w-[1200px] grid-cols-1 items-center gap-12 px-4 sm:px-6 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <Badge variant="cobalt" className="mb-5">
              Telegram-first copilot for Indian shops
            </Badge>
            <h1 className="font-display text-[40px] leading-[1.04] tracking-[-0.02em] text-white sm:text-[52px] lg:text-[64px] lg:leading-[1.0]">
              Reply faster. Quote right. Never forget a follow-up.
            </h1>
            <p className="mt-5 max-w-[520px] text-[16px] font-light leading-[1.6] text-[#c7c9d1] sm:text-[18px]">
              Customers message your Telegram bot in Hindi, Kannada, Tamil, Telugu, or Hinglish.
              QuotePilot clarifies missing specs, checks your rate card and stock, and waits for
              your one-tap approval.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <Link to="/app">
                <Button variant="primary">
                  Open dashboard
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link to="/app/demo">
                <Button variant="ghost">See the demo</Button>
              </Link>
            </div>
          </div>

          {/* Layered Floating Code-Editor Panels */}
          <div className="relative lg:col-span-6">
            <div className="relative mx-auto max-w-[540px] space-y-4 lg:py-4">
              <div className="lg:-rotate-2 lg:translate-x-2 transition-transform duration-300">
                <CodeBlock
                  filename="telegram_intake.log"
                  lines={[
                    {
                      tokens: [
                        { text: '// Customer @rohan_events (English)', type: 'comment' },
                      ],
                    },
                    {
                      tokens: [
                        { text: 'IN  ', type: 'keyword' },
                        { text: '"Need 200 colour flyers by Friday. How much?"', type: 'string' },
                      ],
                    },
                    {
                      tokens: [
                        { text: 'ASK ', type: 'keyword' },
                        { text: '"A5 or A4? Single or both sides? Artwork ready?"', type: 'string' },
                      ],
                    },
                    {
                      tokens: [
                        { text: 'IN  ', type: 'keyword' },
                        { text: '"A5 single side, 130gsm gloss. PDF ready."', type: 'string' },
                      ],
                    },
                  ]}
                />
              </div>

              <div className="lg:rotate-1 lg:-translate-x-3 lg:-mt-4 transition-transform duration-300">
                <CodeBlock
                  filename="quote_draft_enq101.json"
                  lines={[
                    { tokens: [{ text: '{', type: 'plain' }] },
                    {
                      tokens: [
                        { text: '  "sku"', type: 'keyword' },
                        { text: ': ', type: 'plain' },
                        { text: '"PRT-FLY-A5"', type: 'string' },
                        { text: ',', type: 'plain' },
                      ],
                    },
                    {
                      tokens: [
                        { text: '  "qty"', type: 'keyword' },
                        { text: ': ', type: 'plain' },
                        { text: '200', type: 'number' },
                        { text: ', ', type: 'plain' },
                        { text: '"rate"', type: 'keyword' },
                        { text: ': ', type: 'plain' },
                        { text: '4.5', type: 'number' },
                        { text: ', ', type: 'plain' },
                        { text: '"gst"', type: 'keyword' },
                        { text: ': ', type: 'plain' },
                        { text: '"18%"', type: 'string' },
                        { text: ',', type: 'plain' },
                      ],
                    },
                    {
                      tokens: [
                        { text: '  "total_inr"', type: 'keyword' },
                        { text: ': ', type: 'plain' },
                        { text: '1062.00', type: 'number' },
                        { text: ',', type: 'plain' },
                      ],
                    },
                    {
                      tokens: [
                        { text: '  "guardrail"', type: 'keyword' },
                        { text: ': ', type: 'plain' },
                        { text: '"WARN: Friday deadline unconfirmed"', type: 'string' },
                      ],
                    },
                    { tokens: [{ text: '}', type: 'plain' }] },
                  ]}
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Three Shop Modes */}
      <section id="modes" className="mx-auto max-w-[1200px] px-4 py-20 sm:px-6">
        <div className="mb-10 max-w-xl">
          <p className="section-label">Built for local commerce</p>
          <h2 className="font-display mt-2 text-[32px] leading-[1.13] tracking-[-0.02em] text-white sm:text-[44px]">
            Three shop modes, one approval inbox.
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <FeatureCard elevated>
            <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-[8px] border border-[#172540] bg-[#0e111b]">
              <Printer className="h-5 w-5 text-[#2862d7]" />
            </div>
            <h3 className="text-[20px] font-medium text-white">Print shop</h3>
            <p className="mt-2 text-[14px] leading-relaxed text-[#c7c9d1]">
              Clarifies paper size, GSM, single/double side, and artwork readiness before quoting
              from your rate card with 18% GST.
            </p>
          </FeatureCard>

          <HighlightedCard>
            <div className="mb-4 flex items-center justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-[8px] border border-[#24375a] bg-[#0d172b]">
                <Store className="h-5 w-5 text-[#85a6e9]" />
              </div>
              <Badge variant="cobalt">Most active</Badge>
            </div>
            <h3 className="text-[20px] font-medium text-white">Kirana store</h3>
            <p className="mt-2 text-[14px] leading-relaxed text-[#c7c9d1]">
              Reads voice notes and handwritten slips, suggests in-stock brand alternatives with
              exact price differences, and builds a packing list.
            </p>
          </HighlightedCard>

          <FeatureCard elevated>
            <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-[8px] border border-[#172540] bg-[#0e111b]">
              <Warehouse className="h-5 w-5 text-[#2862d7]" />
            </div>
            <h3 className="text-[20px] font-medium text-white">Wholesaler</h3>
            <p className="mt-2 text-[14px] leading-relaxed text-[#c7c9d1]">
              Handles bulk sack/tin orders, enforces Tier-B rates, manages weekly standing orders,
              and tracks credit follow-ups.
            </p>
          </FeatureCard>
        </div>
      </section>

      {/* How It Works Flow */}
      <section id="how-it-works" className="mx-auto max-w-[1200px] px-4 py-20 sm:px-6">
        <div className="mb-10 text-center">
          <p className="section-label">Agentic pipeline</p>
          <h2 className="font-display mt-2 text-[32px] leading-[1.13] tracking-[-0.02em] text-white sm:text-[44px]">
            How QuotePilot works
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-[15px] text-[#abaebb]">
            Every customer message passes through seven deterministic checkpoints before leaving
            your shop.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-7">
          {workflowSteps.map((step, index) => (
            <div
              key={step}
              className="flex flex-col justify-between rounded-[12px] border border-[#172540] bg-[#0e111b] p-4"
            >
              <span className="font-mono-code text-[12px] text-[#8798c1]">
                0{index + 1}
              </span>
              <p className="mt-3 text-[14px] font-medium text-white">{step}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Feature Grid */}
      <section id="features" className="mx-auto max-w-[1200px] px-4 py-20 sm:px-6">
        <div className="mb-10 flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
          <div>
            <p className="section-label">Capabilities</p>
            <h2 className="font-display mt-2 text-[32px] leading-[1.13] tracking-[-0.02em] text-white sm:text-[44px]">
              Built for busy shop counters.
            </h2>
          </div>
          <Link to="/app/demo">
            <Button variant="gradient">Try the live timer demo</Button>
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((f) => (
            <FeatureCard key={f.title}>
              <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-[8px] border border-[#172540] bg-[#0d172b]">
                {f.icon}
              </div>
              <h3 className="text-[18px] font-medium text-white">{f.title}</h3>
              <p className="mt-2 text-[14px] leading-relaxed text-[#c7c9d1]">{f.desc}</p>
            </FeatureCard>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[#151e32] bg-[#0b0c0e] py-10">
        <div className="mx-auto flex max-w-[1200px] flex-col items-start justify-between gap-4 px-4 sm:flex-row sm:items-center sm:px-6">
          <div className="flex items-center gap-2.5 text-[#abaebb]">
            <Package className="h-4 w-4 text-[#85a6e9]" />
            <span className="text-[14px]">
              QuotePilot · Built by <span className="text-white">[Team Name Placeholder]</span>
            </span>
          </div>
          <div className="flex items-center gap-6 text-[13px] text-[#abaebb]">
            <Link to="/app" className="hover:text-white transition-colors">
              Dashboard
            </Link>
            <Link to="/app/inbox" className="hover:text-white transition-colors">
              Inbox
            </Link>
            <Link to="/app/demo" className="hover:text-white transition-colors">
              Manual vs QuotePilot
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
};

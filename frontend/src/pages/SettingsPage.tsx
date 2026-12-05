import React, { useEffect, useState } from 'react';
import { Bot, CheckCircle2, Save } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { FeatureCard, HighlightedCard } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Toggle } from '../components/ui/Toggle';
import type { LanguageCode, ShopMode } from '../types';

export const SettingsPage: React.FC = () => {
  const { settings, updateSettings } = useAppState();
  const [form, setForm] = useState(settings);

  useEffect(() => setForm(settings), [settings]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings(form);
  };

  const languages: LanguageCode[] = [
    'English',
    'Hinglish',
    'Hindi',
    'Kannada',
    'Tamil',
    'Telugu',
  ];

  return (
    <form onSubmit={handleSave} className="space-y-6 pb-10">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="section-label">Shop configuration</p>
          <h1 className="font-display mt-1 text-[32px] leading-[1.13] tracking-[-0.02em] text-white">
            Settings
          </h1>
        </div>
        <Button type="submit" variant="primary" size="sm">
          <Save className="h-4 w-4" />
          Save settings
        </Button>
      </div>

      {/* Telegram Bot Connection Status Card */}
      <HighlightedCard>
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] border border-[#24375a] bg-[#0d172b]">
              <Bot className="h-5 w-5 text-[#85a6e9]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-[17px] font-medium text-white">
                  Connected as {form.telegramHandle}
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full border border-[#194735] bg-[#0d241b] px-2.5 py-0.5 text-[11px] font-medium text-[#6ce0a8]">
                  <CheckCircle2 className="h-3 w-3" />
                  Webhook active
                </span>
              </div>
              <p className="mt-1 text-[13px] text-[#c7c9d1]">
                Customer Telegram messages, voice notes, and handwritten photos route directly
                into your QuotePilot inbox.
              </p>
            </div>
          </div>
        </div>
      </HighlightedCard>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Shop Profile */}
        <FeatureCard className="space-y-4">
          <h2 className="text-[17px] font-medium text-white">Shop profile</h2>

          <label className="block text-[13px] text-[#abaebb]">
            Shop name
            <input
              type="text"
              value={form.shopName}
              onChange={(e) => setForm({ ...form, shopName: e.target.value })}
              className="mt-1.5 w-full rounded-[8px] border border-[#172540] bg-[#0b0c0e] px-3 py-2 text-[14px] text-white"
            />
          </label>

          <label className="block text-[13px] text-[#abaebb]">
            Owner name
            <input
              type="text"
              value={form.ownerName}
              onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
              className="mt-1.5 w-full rounded-[8px] border border-[#172540] bg-[#0b0c0e] px-3 py-2 text-[14px] text-white"
            />
          </label>

          <label className="block text-[13px] text-[#abaebb]">
            Primary shop mode
            <select
              value={form.mode}
              onChange={(e) => setForm({ ...form, mode: e.target.value as ShopMode })}
              className="mt-1.5 w-full rounded-[8px] border border-[#172540] bg-[#0b0c0e] px-3 py-2 text-[14px] text-white"
            >
              <option value="print">Print shop</option>
              <option value="kirana">Kirana store</option>
              <option value="wholesaler">Wholesaler</option>
            </select>
          </label>
        </FeatureCard>

        {/* Session & Token Wallet */}
        <FeatureCard className="space-y-4">
          <h2 className="text-[17px] font-medium text-white">
            Session limit &amp; token wallet
          </h2>

          <label className="block text-[13px] text-[#abaebb]">
            Customer session limit (minutes)
            <input
              type="number"
              min={3}
              max={30}
              value={form.sessionLimitMinutes}
              onChange={(e) =>
                setForm({ ...form, sessionLimitMinutes: Number(e.target.value) || 10 })
              }
              className="mt-1.5 w-full rounded-[8px] border border-[#172540] bg-[#0b0c0e] px-3 py-2 font-mono-code text-[14px] text-white"
            />
          </label>

          <label className="block text-[13px] text-[#abaebb]">
            Daily token wallet cap
            <input
              type="number"
              step={10000}
              value={form.dailyTokenBudget}
              onChange={(e) =>
                setForm({ ...form, dailyTokenBudget: Number(e.target.value) || 150000 })
              }
              className="mt-1.5 w-full rounded-[8px] border border-[#172540] bg-[#0b0c0e] px-3 py-2 font-mono-code text-[14px] text-white"
            />
          </label>

          <div className="rounded-[8px] border border-[#151e32] bg-[#0b0c0e] p-3">
            <div className="flex justify-between text-[12px] text-[#abaebb]">
              <span>Tokens used today</span>
              <span className="font-mono-code text-white">
                {form.tokensUsedToday.toLocaleString()} / {form.dailyTokenBudget.toLocaleString()}
              </span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#151e32]">
              <div
                className="h-full rounded-full bg-[#2862d7]"
                style={{
                  width: `${Math.min(
                    100,
                    Math.round((form.tokensUsedToday / form.dailyTokenBudget) * 100)
                  )}%`,
                }}
              />
            </div>
          </div>
        </FeatureCard>

        {/* Autonomy Rules */}
        <FeatureCard className="space-y-4">
          <h2 className="text-[17px] font-medium text-white">Autonomy rules</h2>

          <label className="block text-[13px] text-[#abaebb]">
            Auto-approve repeat customers under (₹)
            <input
              type="number"
              min={0}
              step={50}
              value={form.autoApproveRepeatUnder}
              onChange={(e) =>
                setForm({ ...form, autoApproveRepeatUnder: Number(e.target.value) || 0 })
              }
              className="mt-1.5 w-full rounded-[8px] border border-[#172540] bg-[#0b0c0e] px-3 py-2 font-mono-code text-[14px] text-white"
            />
          </label>

          <Toggle
            id="ask-new"
            label="Always ask owner for new customers"
            description="Require manual approval on first-time Telegram handles"
            checked={form.alwaysAskNewCustomer}
            onChange={(val) => setForm({ ...form, alwaysAskNewCustomer: val })}
          />

          <Toggle
            id="ask-discount"
            label="Always ask on any discount or substitution"
            description="Hold quotes whenever an out-of-stock alternative or discount is applied"
            checked={form.alwaysAskOnDiscount}
            onChange={(val) => setForm({ ...form, alwaysAskOnDiscount: val })}
          />
        </FeatureCard>

        {/* Languages */}
        <FeatureCard className="space-y-4">
          <h2 className="text-[17px] font-medium text-white">Enabled languages</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {languages.map((lang) => (
              <div
                key={lang}
                className="rounded-[8px] border border-[#151e32] bg-[#0b0c0e] p-3"
              >
                <Toggle
                  id={`lang-${lang}`}
                  label={lang}
                  checked={form.enabledLanguages[lang]}
                  onChange={(val) =>
                    setForm({
                      ...form,
                      enabledLanguages: { ...form.enabledLanguages, [lang]: val },
                    })
                  }
                />
              </div>
            ))}
          </div>
        </FeatureCard>
      </div>

      {/* Reminder Templates */}
      <FeatureCard className="space-y-4">
        <h2 className="text-[17px] font-medium text-white">Reminder templates</h2>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <label className="block text-[13px] text-[#abaebb]">
            Quote follow-up message
            <textarea
              rows={3}
              value={form.reminderTemplateQuote}
              onChange={(e) => setForm({ ...form, reminderTemplateQuote: e.target.value })}
              className="mt-1.5 w-full rounded-[8px] border border-[#172540] bg-[#0b0c0e] p-3 text-[13px] text-white"
            />
          </label>
          <label className="block text-[13px] text-[#abaebb]">
            Payment chase message
            <textarea
              rows={3}
              value={form.reminderTemplatePayment}
              onChange={(e) => setForm({ ...form, reminderTemplatePayment: e.target.value })}
              className="mt-1.5 w-full rounded-[8px] border border-[#172540] bg-[#0b0c0e] p-3 text-[13px] text-white"
            />
          </label>
        </div>
      </FeatureCard>
    </form>
  );
};

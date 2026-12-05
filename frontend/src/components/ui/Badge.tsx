import React from 'react';
import { Clock } from 'lucide-react';
import type { EnquiryStatus, LanguageCode, ShopMode } from '../../types';

interface BadgeProps {
  children: React.ReactNode;
  variant?: 'default' | 'cobalt' | 'warning' | 'success' | 'danger';
  className?: string;
}

export const Badge: React.FC<BadgeProps> = ({
  children,
  variant = 'default',
  className = '',
}) => {
  const styles: Record<NonNullable<BadgeProps['variant']>, string> = {
    default: 'bg-[#0d172b] border-[#172540] text-[#c7c9d1]',
    cobalt: 'bg-[#12244f] border-[#1e2b48] text-[#85a6e9]',
    warning: 'bg-[#2a1f0d] border-[#523b18] text-[#f5b963]',
    success: 'bg-[#0d241b] border-[#194735] text-[#6ce0a8]',
    danger: 'bg-[#2a121b] border-[#542235] text-[#ff8aa8]',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12px] font-medium leading-none ${styles[variant]} ${className}`}
    >
      {children}
    </span>
  );
};

export const LanguageBadge: React.FC<{ language: LanguageCode }> = ({ language }) => (
  <Badge variant="cobalt">{language}</Badge>
);

export const ModeBadge: React.FC<{ mode: ShopMode }> = ({ mode }) => {
  const labels: Record<ShopMode, string> = {
    print: 'Print shop',
    kirana: 'Kirana',
    wholesaler: 'Wholesaler',
  };
  return <Badge variant="default">{labels[mode]}</Badge>;
};

export const StatusBadge: React.FC<{ status: EnquiryStatus }> = ({ status }) => {
  const map: Record<EnquiryStatus, BadgeProps['variant']> = {
    New: 'cobalt',
    'Needs details': 'warning',
    'Awaiting approval': 'warning',
    Sent: 'success',
    Completed: 'success',
    Rejected: 'danger',
  };
  return <Badge variant={map[status]}>{status}</Badge>;
};

export const SessionCountdownChip: React.FC<{ secondsLeft: number }> = ({ secondsLeft }) => {
  if (secondsLeft <= 0) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[#172540] bg-[#0e111b] px-2.5 py-1 text-[11px] font-mono-code text-[#abaebb]">
        <Clock className="h-3 w-3" />
        Closed
      </span>
    );
  }
  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;
  const formatted = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  const urgent = secondsLeft < 120;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-mono-code tabular-nums ${
        urgent
          ? 'border-[#523b18] bg-[#2a1f0d] text-[#f5b963]'
          : 'border-[#172540] bg-[#0d172b] text-[#85a6e9]'
      }`}
    >
      <Clock className="h-3 w-3" />
      {formatted}
    </span>
  );
};

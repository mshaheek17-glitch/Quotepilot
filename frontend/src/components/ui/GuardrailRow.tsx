import React from 'react';
import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';
import type { GuardrailCheck } from '../../types';

export const GuardrailRow: React.FC<{ check: GuardrailCheck }> = ({ check }) => {
  const icons = {
    pass: <CheckCircle2 className="h-4 w-4 text-[#6ce0a8] shrink-0" />,
    warn: <AlertTriangle className="h-4 w-4 text-[#f5b963] shrink-0" />,
    fail: <XCircle className="h-4 w-4 text-[#ff8aa8] shrink-0" />,
  };

  return (
    <div
      className={`rounded-[8px] border p-3 transition-colors duration-200 ${
        check.status === 'warn'
          ? 'bg-[#2a1f0d]/50 border-[#523b18]'
          : check.status === 'fail'
          ? 'bg-[#2a121b]/50 border-[#542235]'
          : 'bg-[#0e111b] border-[#151e32]'
      }`}
    >
      <div className="flex items-start gap-2.5">
        <div className="mt-0.5">{icons[check.status]}</div>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-medium text-white">{check.label}</p>
          <p className="mt-0.5 text-[12px] text-[#abaebb] leading-snug">{check.detail}</p>
        </div>
      </div>
    </div>
  );
};

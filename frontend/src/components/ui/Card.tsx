import React from 'react';

interface CardProps {
  children: React.ReactNode;
  className?: string;
  elevated?: boolean;
}

export const FeatureCard: React.FC<CardProps> = ({
  children,
  className = '',
  elevated = false,
}) => {
  return (
    <div
      className={`rounded-[12px] border p-6 transition-colors duration-200 ${
        elevated
          ? 'bg-[#0d172b] border-[#172540] shadow-[0_4px_30px_0_rgba(0,0,0,0.5)]'
          : 'bg-[#0e111b] border-[#151e32]'
      } ${className}`}
    >
      {children}
    </div>
  );
};

export const HighlightedCard: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className = '' }) => {
  return (
    <div
      className={`rounded-[12px] bg-[#12244f] border border-[#1e2b48] p-6 sm:p-8 ${className}`}
    >
      {children}
    </div>
  );
};

export const StatHighlightRow: React.FC<{
  icon: React.ReactNode;
  label: string;
  value?: string | number;
  className?: string;
}> = ({ icon, label, value, className = '' }) => {
  return (
    <div className={`flex items-center gap-2.5 text-[14px] text-[#c7c9d1] ${className}`}>
      <span className="text-[#8798c1] shrink-0">{icon}</span>
      <span className="truncate">{label}</span>
      {value !== undefined && (
        <span className="ml-auto font-medium text-white tabular-nums">{value}</span>
      )}
    </div>
  );
};

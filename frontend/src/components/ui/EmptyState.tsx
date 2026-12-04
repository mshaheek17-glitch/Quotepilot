import React from 'react';

interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  action,
}) => {
  return (
    <div className="flex flex-col items-center justify-center rounded-[12px] border border-[#151e32] bg-[#0e111b] px-6 py-12 text-center">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full border border-[#172540] bg-[#0d172b] text-[#85a6e9]">
        {icon}
      </div>
      <h3 className="text-[16px] font-medium text-white">{title}</h3>
      <p className="mt-1 max-w-sm text-[14px] text-[#abaebb]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
};

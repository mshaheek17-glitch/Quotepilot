import React from 'react';

export const Skeleton: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div className={`animate-pulse rounded-[8px] bg-[#151e32] ${className}`} />
);

export const CardSkeleton: React.FC = () => (
  <div className="rounded-[12px] border border-[#151e32] bg-[#0e111b] p-6 space-y-3">
    <Skeleton className="h-4 w-28" />
    <Skeleton className="h-6 w-3/4" />
    <Skeleton className="h-4 w-1/2" />
  </div>
);

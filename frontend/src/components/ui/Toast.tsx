import React from 'react';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { useAppState } from '../../context/AppStateContext';

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useAppState();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-20 right-4 z-50 flex flex-col gap-2 sm:bottom-6 sm:right-6"
    >
      {toasts.map((toast) => {
        const icon =
          toast.variant === 'warning' ? (
            <AlertTriangle className="h-4 w-4 text-[#f5b963]" />
          ) : toast.variant === 'info' ? (
            <Info className="h-4 w-4 text-[#85a6e9]" />
          ) : (
            <CheckCircle2 className="h-4 w-4 text-[#6ce0a8]" />
          );

        return (
          <div
            key={toast.id}
            className="flex items-center gap-3 rounded-[12px] border border-[#172540] bg-[#0d172b] px-4 py-3 text-[14px] text-white shadow-[0_4px_30px_0_rgba(0,0,0,0.5)] transition-all duration-200"
          >
            {icon}
            <span>{toast.message}</span>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="ml-2 text-[#abaebb] hover:text-white cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};

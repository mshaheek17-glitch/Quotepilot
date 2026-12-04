import React from 'react';

type ButtonVariant = 'primary' | 'ghost' | 'gradient';
type ButtonSize = 'sm' | 'md';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  children: React.ReactNode;
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  className = '',
  children,
  ...props
}) => {
  const base =
    'inline-flex items-center justify-center gap-2 rounded-full font-medium transition-all duration-200 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap';

  const sizes: Record<ButtonSize, string> = {
    sm: 'px-3.5 py-1.5 text-[13px]',
    md: 'px-5 py-2.5 text-[15px]',
  };

  const variants: Record<ButtonVariant, string> = {
    primary: 'bg-[#ffffff] text-[#050606] hover:bg-[#e8eaee] active:scale-[0.98]',
    ghost:
      'bg-transparent border border-[#777a88] text-[#ffffff] hover:border-[#abaebb] hover:bg-white/[0.04]',
    gradient:
      'bg-[linear-gradient(90deg,#305fbd,#625fff)] text-[#ffffff] hover:opacity-95 active:scale-[0.98]',
  };

  return (
    <button className={`${base} ${sizes[size]} ${variants[variant]} ${className}`} {...props}>
      {children}
    </button>
  );
};

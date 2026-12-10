import React from 'react';
import { AccentPalette, ACCENT_THEMES } from '../../utils/formatters';
import { AccentTheme } from '../../types/bookstore';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  accentTheme?: AccentTheme;
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'secondary',
  size = 'md',
  accentTheme = 'forest',
  className = '',
  children,
  type = 'button',
  ...props
}) => {
  const palette: AccentPalette = ACCENT_THEMES[accentTheme];

  const base =
    'inline-flex items-center justify-center gap-2 font-medium rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer';

  const sizes: Record<'sm' | 'md' | 'lg', string> = {
    sm: 'h-9 px-3 text-xs',
    md: 'h-10 px-4 text-sm',
    lg: 'h-11 px-5 text-sm',
  };

  const variants: Record<'primary' | 'secondary' | 'ghost' | 'danger', string> = {
    primary: `${palette.primaryBg} ${palette.primaryHover} text-white ${palette.ring}`,
    secondary:
      'bg-white text-zinc-800 border border-zinc-300 hover:bg-zinc-50 hover:border-zinc-400 focus-visible:ring-zinc-500',
    ghost:
      'bg-transparent text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900 focus-visible:ring-zinc-500',
    danger:
      'bg-red-700 text-white hover:bg-red-800 focus-visible:ring-red-600',
  };

  return (
    <button
      type={type}
      className={`${base} ${sizes[size]} ${variants[variant]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
};

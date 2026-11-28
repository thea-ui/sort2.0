import React from 'react';
import type { LucideIcon } from 'lucide-react';

export const widgetSurface =
  'rounded-2xl border border-[var(--primary)]/10 bg-white shadow-[0_12px_32px_-24px_rgba(15,23,42,0.45)]';

interface WidgetShellProps {
  children: React.ReactNode;
  className?: string;
  ariaLabel?: string;
}

export const WidgetShell: React.FC<WidgetShellProps> = ({
  children,
  className = '',
  ariaLabel,
}) => (
  <section aria-label={ariaLabel} className={`${widgetSurface} ${className}`}>
    {children}
  </section>
);

interface WidgetHeaderProps {
  title: string;
  icon?: LucideIcon;
  action?: React.ReactNode;
  className?: string;
}

export const WidgetHeader: React.FC<WidgetHeaderProps> = ({
  title,
  icon: Icon,
  action,
  className = '',
}) => (
  <div
    className={`flex items-center justify-between gap-3 px-4 pb-3 pt-4 ${className}`}
  >
    <div className="flex min-w-0 items-center gap-2">
      {Icon && <Icon size={15} className="shrink-0 text-[var(--accent-darker)]" />}
      <h3 className="truncate text-[12.5px] font-heading font-extrabold tracking-tight text-[var(--text-strong)]">
        {title}
      </h3>
    </div>
    {action}
  </div>
);

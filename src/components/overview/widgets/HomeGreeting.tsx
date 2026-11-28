import React from 'react';

interface HomeGreetingProps {
  greeting: string;
  firstName: string;
  subtitle: string;
  todayLabel: string;
  className?: string;
}

export const HomeGreeting: React.FC<HomeGreetingProps> = ({
  greeting,
  firstName,
  subtitle,
  todayLabel,
  className = '',
}) => (
  <header className={`px-1 ${className}`}>
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="truncate text-[19px] font-heading font-extrabold leading-tight tracking-tight text-[var(--text-strong)] sm:text-[21px]">
          {greeting}, <span className="text-[var(--accent-darker)]">{firstName}</span>
        </h2>
        <p className="mt-1 truncate text-[11.5px] font-semibold text-[var(--text-strong)]/60">
          {subtitle}
        </p>
      </div>
      <span className="hidden shrink-0 items-center rounded-full border border-[var(--primary)]/10 bg-white/70 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--text-strong)]/55 min-[360px]:inline-flex">
        {todayLabel}
      </span>
    </div>
  </header>
);

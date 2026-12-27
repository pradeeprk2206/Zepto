import React from 'react';
import { ArrowDownRight, ArrowUpRight, Minus, AlertCircle, Sparkles, HelpCircle } from 'lucide-react';

export function KpiCard({
  title,
  value,
  subtitle,
  change,
  changeLabel,
  icon: Icon,
  accent = 'purple',
  positiveIsGood = true,
  hint,
}) {
  const numChange = change === null || change === undefined ? null : Number(change);
  const isUp = numChange > 0;
  const isDown = numChange < 0;
  const isGood = positiveIsGood ? isUp : isDown;

  const badgeClass =
    numChange === null || numChange === 0
      ? 'bg-[#F3EFFA] text-[#5B4D70] border border-[#E5DDF2]'
      : isGood
      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
      : 'bg-rose-50 text-[#E11D48] border border-rose-200';

  const iconBg =
    {
      indigo: 'bg-[#F2E9FF] text-[#5B0099]',
      purple: 'bg-[#F2E9FF] text-[#5B0099]',
      pink: 'bg-[#FFE8EE] text-[#FF3269]',
      cyan: 'bg-sky-50 text-sky-600',
      emerald: 'bg-emerald-50 text-emerald-600',
      rose: 'bg-rose-50 text-[#FF3269]',
      amber: 'bg-amber-50 text-amber-600',
    }[accent] || 'bg-[#F2E9FF] text-[#5B0099]';

  return (
    <div className="bg-white border border-[#EAE3F5] hover:border-[#C7B3E8] rounded-2xl p-4 shadow-sm hover:shadow-md transition-all">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className="text-xs font-semibold text-[#5E5273]">{title}</span>
          {hint && (
            <span title={hint} className="text-[#9E8FB5] hover:text-[#5B0099] cursor-help">
              <HelpCircle className="w-3.5 h-3.5" />
            </span>
          )}
        </div>
        {Icon && (
          <div className={`p-2 rounded-xl ${iconBg}`}>
            <Icon className="w-4 h-4" />
          </div>
        )}
      </div>
      <div className="mt-2.5 text-2xl font-extrabold tracking-tight text-[#1A0B2E] tabular-nums">{value}</div>
      <div className="mt-2.5 flex items-center justify-between gap-2 flex-wrap">
        {numChange !== null ? (
          <span className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[11px] font-semibold ${badgeClass}`}>
            {isUp ? <ArrowUpRight className="w-3 h-3" /> : isDown ? <ArrowDownRight className="w-3 h-3" /> : <Minus className="w-3 h-3" />}
            {isUp ? '+' : ''}{numChange}%
          </span>
        ) : (
          <span className="text-[11px] font-medium text-[#7B6E91] bg-[#F7F4FC] px-2 py-0.5 rounded-full">Verified</span>
        )}
        <span className="text-[11px] text-[#7B6E91] truncate">{changeLabel || subtitle}</span>
      </div>
    </div>
  );
}

export function SectionCard({ title, subtitle, action, children, className = '' }) {
  return (
    <div className={`bg-white border border-[#EAE3F5] rounded-2xl p-5 shadow-sm print-card ${className}`}>
      {(title || action) && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            {title && <h3 className="text-[15px] font-bold text-[#1A0B2E]">{title}</h3>}
            {subtitle && <p className="text-xs text-[#6B5E80] mt-0.5">{subtitle}</p>}
          </div>
          {action && <div className="flex items-center gap-2">{action}</div>}
        </div>
      )}
      {children}
    </div>
  );
}

export function PageIntro({ title, description, badge }) {
  return (
    <div className="bg-gradient-to-r from-[#3B006A] via-[#51008F] to-[#6B00B8] rounded-2xl p-5 text-white shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div>
        {badge && (
          <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#FF3269] text-[10px] font-bold uppercase tracking-wider mb-1.5">
            {badge}
          </span>
        )}
        <h2 className="text-lg font-extrabold tracking-tight">{title}</h2>
        <p className="text-xs text-purple-100/90 mt-0.5 max-w-3xl leading-relaxed">{description}</p>
      </div>
    </div>
  );
}

export function LoadingGrid({ rows = 2 }) {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-28 bg-white border border-[#EAE3F5] rounded-2xl" />
        ))}
      </div>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-72 bg-white border border-[#EAE3F5] rounded-2xl" />
      ))}
    </div>
  );
}

export function ErrorBanner({ message, onRetry }) {
  return (
    <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3">
        <AlertCircle className="w-5 h-5 text-[#FF3269] shrink-0" />
        <div>
          <div className="text-sm font-bold text-[#1A0B2E]">Unable to load this section</div>
          <div className="text-xs text-rose-700 mt-0.5">{message}</div>
        </div>
      </div>
      {onRetry && (
        <button
          onClick={onRetry}
          className="px-4 py-1.5 rounded-xl bg-[#FF3269] hover:bg-[#E02358] text-xs font-bold text-white transition"
        >
          Try Again
        </button>
      )}
    </div>
  );
}

export function StatusBadge({ status }) {
  const s = String(status || '').toLowerCase();
  const cls =
    s.includes('positive') || s.includes('resolved') || s.includes('passed') || s.includes('completed') || s.includes('verified') || s.includes('selected') || s.includes('significant')
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : s.includes('negative') || s.includes('critical') || s.includes('fail')
      ? 'bg-rose-50 text-[#E11D48] border-rose-200'
      : s.includes('warn') || s.includes('classified') || s.includes('break') || s.includes('not significant')
      ? 'bg-amber-50 text-amber-700 border-amber-200'
      : 'bg-[#F2E9FF] text-[#5B0099] border-[#DEC9FA]';
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${cls}`}>
      {status}
    </span>
  );
}

export function InsightPill({ text }) {
  return (
    <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[#FAF7FF] border border-[#E5D8FA]">
      <Sparkles className="w-4 h-4 text-[#FF3269] shrink-0 mt-0.5" />
      <p className="text-xs leading-relaxed text-[#2D1A47] font-medium">{text}</p>
    </div>
  );
}

export const CHART_TOOLTIP_STYLE = {
  backgroundColor: '#FFFFFF',
  border: '1px solid #DFD4F2',
  borderRadius: '12px',
  color: '#1A0B2E',
  fontSize: '12px',
  boxShadow: '0 10px 25px -5px rgba(59, 0, 106, 0.12)',
};

import React, { useEffect, useState } from 'react';
import { FileText, Download, Printer, Save, AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react';
import api from '../services/api';
import { SectionCard, PageIntro, LoadingGrid, ErrorBanner, StatusBadge } from '../components/common/CommonUI';
import { formatTimestamp } from '../utils/formatters';

export default function Reports() {
  const [memo, setMemo] = useState(null);
  const [savedReports, setSavedReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [mRes, rRes] = await Promise.all([api.get('/reports/cfo-memo'), api.get('/reports')]);
      setMemo(mRes.data);
      setSavedReports(rRes.data.reports || []);
    } catch (err) {
      setError(err.response?.data?.error || err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleSaveSnapshot = async () => {
    setSaving(true);
    try {
      const res = await api.post('/reports/generate', { title: `CFO Memo — ${memo.version_id}` });
      setSavedReports((prev) => [res.data, ...prev]);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingGrid rows={2} />;
  if (error) return <ErrorBanner message={error} onRetry={load} />;

  return (
    <div className="space-y-6">
      <div className="no-print">
        <PageIntro
          badge="M6 Executive Deliverable"
          title="One-Page CFO Decision Memo & Export Center"
          description="Ready-to-share executive decision memo backed 100% by verified numbers, plus one-click PDF printing and CSV/JSON exports."
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FF3269] hover:bg-[#E02358] text-xs font-bold text-white shadow-sm"
          >
            <Printer className="w-3.5 h-3.5" /> Print / Save as PDF
          </button>
          <button
            onClick={handleSaveSnapshot}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#490082] hover:bg-[#34005E] text-xs font-bold text-white shadow-sm"
          >
            <Save className="w-3.5 h-3.5" /> {saving ? 'Saving...' : 'Save Snapshot'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a href="/api/reports/export/full-report-pdf" className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#490082] hover:bg-[#34005E] text-xs font-bold text-white shadow-sm">
            <Download className="w-3.5 h-3.5" /> Complete Report PDF
          </a>
          <a href="/api/reports/export/experiment-csv" className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#DFD4F2] hover:border-[#5B0099] text-xs font-semibold text-[#1A0B2E]">
            <Download className="w-3.5 h-3.5 text-[#FF3269]" /> Experiment CSV
          </a>
          <a href="/api/reports/export/data-quality-json" className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#DFD4F2] hover:border-[#5B0099] text-xs font-semibold text-[#1A0B2E]">
            <Download className="w-3.5 h-3.5 text-amber-600" /> Data Quality JSON
          </a>
          <a href="/api/reports/export/questions-csv" className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#DFD4F2] hover:border-[#5B0099] text-xs font-semibold text-[#1A0B2E]">
            <Download className="w-3.5 h-3.5 text-[#5B0099]" /> 12 SQL Answers CSV
          </a>
        </div>
      </div>

      {/* One-Page CFO Decision Memo */}
      <SectionCard className="border-[#DFD4F2]">
        <div className="border-b border-[#EAE3F5] pb-4 mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-extrabold uppercase tracking-widest text-[#FF3269]">
              ZEPTO NIGHT OWL · EXECUTIVE DECISION MEMORANDUM
            </div>
            <h2 className="text-xl font-extrabold text-[#1A0B2E] mt-1">
              Midnight Delivery (12 AM – 4 AM IST) Profitability & Experiment Recommendation
            </h2>
            <p className="text-xs text-[#6B5E80] mt-1">
              To: Chief Financial Officer & Leadership · Dataset Version: <span className="font-mono font-bold text-[#5B0099]">{memo.version_id}</span>
            </p>
          </div>
          <div className="px-4 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-extrabold tracking-wide">
            DECISION: {memo.headline_decision}
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[#FAF7FF] border border-[#E5DDF2] mb-6">
          <div className="text-xs font-extrabold uppercase tracking-wider text-[#5B0099] mb-1.5">Executive Recommendation</div>
          <p className="text-sm leading-relaxed text-[#1A0B2E] font-medium">{memo.decision_summary}</p>
        </div>

        <div className="mb-6">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#6B5E80] mb-3">
            Three Verified Evidence Points
          </h3>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {memo.evidence_points.map((ev) => (
              <div key={ev.title} className="bg-[#FAF7FF] border border-[#E5DDF2] rounded-2xl p-4 space-y-2">
                <div className="text-xs font-bold text-[#1A0B2E]">{ev.title}</div>
                <div className="text-sm font-extrabold text-[#FF3269] font-mono">{ev.metric}</div>
                <p className="text-xs text-[#4B3D63] leading-relaxed">{ev.detail}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <div className="xl:col-span-5 bg-rose-50/70 border border-rose-200 rounded-2xl p-4">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#E11D48] flex items-center gap-1.5 mb-3">
              <ShieldAlert className="w-4 h-4" /> Key Business Risks
            </h3>
            <ul className="space-y-2.5 text-xs text-[#1A0B2E]">
              {memo.risks.map((r, i) => (
                <li key={i} className="flex items-start gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                  <span>{r}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="xl:col-span-7 bg-emerald-50/60 border border-emerald-200 rounded-2xl p-4">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 flex items-center gap-1.5 mb-3">
              <CheckCircle2 className="w-4 h-4" /> Recommended 30-Day Action Plan
            </h3>
            <div className="space-y-3">
              {memo.recommended_actions.map((act, i) => (
                <div key={i} className="p-3 rounded-xl bg-white border border-emerald-200 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#5B0099]">{act.owner}</span>
                    <span className="text-[11px] font-bold text-emerald-700">{act.expected_impact}</span>
                  </div>
                  <p className="text-[#1A0B2E] mt-1">{act.action}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </SectionCard>

      {savedReports.length > 0 && (
        <SectionCard title="Saved Report Snapshots" subtitle="Archived CFO memos with version tracking" className="no-print">
          <div className="space-y-2">
            {savedReports.map((r) => (
              <div key={r.id} className="flex items-center justify-between p-3 rounded-xl bg-[#FAF7FF] border border-[#E5DDF2] text-xs">
                <div>
                  <div className="font-bold text-[#1A0B2E] flex items-center gap-2">
                    <FileText className="w-4 h-4 text-[#5B0099]" />
                    {r.title}
                  </div>
                  <div className="text-[11px] text-[#6B5E80] mt-0.5">
                    Generated by {r.created_by} · {formatTimestamp(r.created_at)}
                  </div>
                </div>
                <StatusBadge status={r.version_id} />
              </div>
            ))}
          </div>
        </SectionCard>
      )}

      {/* Walkthrough Defense Summary */}
      <SectionCard
        title="Walkthrough Readiness: 3 Core Methodological Questions"
        subtitle="Clear audit answers for cleaning, unit economics, and experiment validity"
        className="no-print"
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="p-4 rounded-2xl bg-[#FAF7FF] border border-[#E5DDF2] space-y-1.5">
            <div className="font-extrabold text-[#5B0099]">1. Key Cleaning Decision</div>
            <p className="text-[#4B3D63] leading-relaxed">
              Normalized all 102,224 <code className="font-mono">legacy_pos</code> UTC timestamps to IST BEFORE deduplicating and before classifying 00:00–04:00 IST night orders—catching cross-system duplicates that differed only in timezone and city spelling.
            </p>
          </div>
          <div className="p-4 rounded-2xl bg-[#FAF7FF] border border-[#E5DDF2] space-y-1.5">
            <div className="font-extrabold text-[#5B0099]">2. Margin Calculation</div>
            <p className="text-[#4B3D63] leading-relaxed">
              Computed order-level <code className="font-mono">NR = 22% × (GMV - discount) + delivery_fee</code>, subtracted hourly rider cost (₹58 at night) & packaging (₹7), and allocated all 896 post-launch store-nights (₹2,300/store/night, including 0-order nights).
            </p>
          </div>
          <div className="p-4 rounded-2xl bg-[#FAF7FF] border border-[#E5DDF2] space-y-1.5">
            <div className="font-extrabold text-[#5B0099]">3. Could the Experiment Be Wrong?</div>
            <p className="text-[#4B3D63] leading-relaxed">
              Yes—Treatment & Control share riders/dark stores (SUTVA rider crowding can depress Control slightly), and order-level AOV is selection-biased because free delivery brings smaller marginal orders. That's why we evaluate User-level ITT across all 42,000 users.
            </p>
          </div>
        </div>
      </SectionCard>
    </div>
  );
}

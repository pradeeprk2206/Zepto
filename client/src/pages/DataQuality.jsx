import React, { useEffect, useState } from 'react';
import { ShieldCheck, FileCheck2, AlertTriangle, Eye, X, CheckCircle2 } from 'lucide-react';
import api from '../services/api';
import {
  KpiCard,
  SectionCard,
  PageIntro,
  LoadingGrid,
  ErrorBanner,
  StatusBadge,
} from '../components/common/CommonUI';
import { formatNumber } from '../utils/formatters';

export default function DataQuality() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [showAuditModal, setShowAuditModal] = useState(false);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/data-quality');
      setData(res.data);
      if (res.data?.audit_log?.length) {
        const firstWithSamples = res.data.audit_log.find((a) => a.samples && a.samples.length > 0);
        if (firstWithSamples) setSelectedCategory(firstWithSamples.category);
      }
    } catch (err) {
      setError(err.response?.data?.error || err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading) return <LoadingGrid rows={2} />;
  if (error) return <ErrorBanner message={error} onRetry={load} />;

  const { summary, quality_score, issues_table, audit_log, source_files } = data;
  const activeAuditItem = audit_log.find((a) => a.category === selectedCategory);

  return (
    <div className="space-y-6">
      <PageIntro
        badge="M1 Data Cleaning Engine"
        title="Data Health Check & Automated Cleaning Audit"
        description="Real-world data is messy: duplicate orders, city spelling typos, mixed UTC/IST clocks, and test orders. Here is exactly how Zepto Night Owl automatically detected and fixed every issue before calculating profits."
      />

      {/* Dataset Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <KpiCard title="Source Files" value={summary.total_source_files} change={null} subtitle="CSV + JSON files" icon={FileCheck2} accent="cyan" />
        <KpiCard title="Raw Order Rows" value={formatNumber(summary.raw_rows)} change={null} subtitle="Before cleaning" icon={AlertTriangle} accent="amber" />
        <KpiCard title="Clean Delivered Orders" value={formatNumber(summary.cleaned_delivered_rows)} change={null} subtitle="Verified orders" icon={CheckCircle2} accent="emerald" />
        <KpiCard title="Issues Fixed" value={formatNumber(summary.total_issues_detected)} change={null} subtitle="UTC, city, dups, test" icon={ShieldCheck} accent="purple" />
        <KpiCard
          title="Post-Clean Score"
          value={`${quality_score.post_clean_score_pct}%`}
          change={null}
          subtitle={`Raw score was ${quality_score.raw_score_pct}%`}
          icon={ShieldCheck}
          accent="emerald"
        />
      </div>

      {/* Explicit Before vs After Row Reconciliation Table (M1) */}
      <SectionCard
        title="Row-Count Reconciliation: Before vs After Cleaning"
        subtitle="Exact step-by-step row accounting from raw CSV ingestion to verified delivered orders"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#EAE3F5] text-[#6B5E80]">
                <th className="py-2 px-3">Pipeline Stage</th>
                <th className="py-2 px-3 text-right">Rows Before</th>
                <th className="py-2 px-3 text-right">Change / Fixed</th>
                <th className="py-2 px-3 text-right">Rows After</th>
                <th className="py-2 px-3">Fix Applied</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EBF8]">
              <tr className="hover:bg-[#FAF7FF]">
                <td className="py-2.5 px-3 font-bold text-[#1A0B2E]">1. UTC → IST Timestamp Conversion</td>
                <td className="py-2.5 px-3 text-right font-mono">{formatNumber(summary.raw_rows)}</td>
                <td className="py-2.5 px-3 text-right font-mono font-bold text-amber-600">{formatNumber(summary.timestamp_utc_converted)} normalized</td>
                <td className="py-2.5 px-3 text-right font-mono">{formatNumber(summary.raw_rows)}</td>
                <td className="py-2.5 px-3 text-[#4B3D63]">Converted <code className="font-mono">legacy_pos</code> UTC ('Z') timestamps +05:30 to IST</td>
              </tr>
              <tr className="hover:bg-[#FAF7FF]">
                <td className="py-2.5 px-3 font-bold text-[#1A0B2E]">2. City Name Canonicalization</td>
                <td className="py-2.5 px-3 text-right font-mono">{formatNumber(summary.raw_rows)}</td>
                <td className="py-2.5 px-3 text-right font-mono font-bold text-amber-600">{formatNumber(summary.city_variations_fixed)} standardized</td>
                <td className="py-2.5 px-3 text-right font-mono">{formatNumber(summary.raw_rows)}</td>
                <td className="py-2.5 px-3 text-[#4B3D63]">Mapped Bombay, BLR, Bangalore, Gurgaon, Hyd, and trailing spaces</td>
              </tr>
              <tr className="hover:bg-[#FAF7FF]">
                <td className="py-2.5 px-3 font-bold text-[#1A0B2E]">3. Duplicate Order Removal</td>
                <td className="py-2.5 px-3 text-right font-mono">{formatNumber(summary.raw_rows)}</td>
                <td className="py-2.5 px-3 text-right font-mono font-bold text-[#E11D48]">-{formatNumber(summary.duplicate_records_removed)}</td>
                <td className="py-2.5 px-3 text-right font-mono font-bold">{formatNumber(summary.unique_dedup_rows)}</td>
                <td className="py-2.5 px-3 text-[#4B3D63]">Deduplicated on canonical <code className="font-mono">order_id</code> across app & legacy_pos</td>
              </tr>
              <tr className="hover:bg-[#FAF7FF]">
                <td className="py-2.5 px-3 font-bold text-[#1A0B2E]">4. QA / Test Order Exclusion</td>
                <td className="py-2.5 px-3 text-right font-mono">{formatNumber(summary.unique_dedup_rows)}</td>
                <td className="py-2.5 px-3 text-right font-mono font-bold text-[#E11D48]">-{formatNumber(summary.test_orders_excluded)}</td>
                <td className="py-2.5 px-3 text-right font-mono font-bold">{formatNumber(summary.unique_dedup_rows - summary.test_orders_excluded)}</td>
                <td className="py-2.5 px-3 text-[#4B3D63]">Removed synthetic <code className="font-mono">is_test=True</code> / <code className="font-mono">C_TEST_QA</code> orders</td>
              </tr>
              <tr className="hover:bg-[#FAF7FF]">
                <td className="py-2.5 px-3 font-bold text-[#1A0B2E]">5. Refund Linkage & Status Filter</td>
                <td className="py-2.5 px-3 text-right font-mono">{formatNumber(summary.unique_dedup_rows - summary.test_orders_excluded)}</td>
                <td className="py-2.5 px-3 text-right font-mono font-bold text-[#5B0099]">
                  -{formatNumber(summary.cancelled_orders_excluded)} cancelled · {formatNumber(summary.refund_records_linked)} refunds linked
                </td>
                <td className="py-2.5 px-3 text-right font-mono font-extrabold text-emerald-700">{formatNumber(summary.cleaned_delivered_rows)}</td>
                <td className="py-2.5 px-3 text-[#4B3D63]">Linked <code className="font-mono">-R</code> refund rows to parent orders; retained DELIVERED rows</td>
              </tr>
            </tbody>
          </table>
        </div>
      </SectionCard>

      {/* Quality Score Methodology + Audit Button */}
      <SectionCard
        title="How We Verify Data Quality"
        subtitle="Both raw pre-clean and post-clean integrity scores are displayed so hidden issues like UTC timestamps are never masked"
        action={
          <button
            onClick={() => setShowAuditModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#FF3269] hover:bg-[#E02358] text-xs font-bold text-white shadow-sm transition"
          >
            <Eye className="w-4 h-4" /> View Cleaning Audit
          </button>
        }
      >
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="bg-[#FAF7FF] border border-[#E5DDF2] rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#5E5273]">Raw Pre-Clean Score</span>
              <span className="text-lg font-extrabold text-amber-600">{quality_score.raw_score_pct}%</span>
            </div>
            <div className="w-full h-2.5 bg-[#E9E2F5] rounded-full overflow-hidden">
              <div className="h-full bg-amber-500 rounded-full" style={{ width: `${quality_score.raw_score_pct}%` }} />
            </div>
            <div className="flex items-center justify-between pt-2">
              <span className="text-xs font-semibold text-[#5E5273]">Post-Clean Integrity</span>
              <span className="text-lg font-extrabold text-emerald-600">{quality_score.post_clean_score_pct}%</span>
            </div>
            <div className="w-full h-2.5 bg-[#E9E2F5] rounded-full overflow-hidden">
              <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${quality_score.post_clean_score_pct}%` }} />
            </div>
            <p className="text-[11px] text-[#6B5E80] leading-relaxed pt-1">{quality_score.methodology}</p>
          </div>

          <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
            {quality_score.checks.map((chk, idx) => (
              <div
                key={idx}
                className="bg-[#FAF7FF] border border-[#E5DDF2] rounded-2xl p-3.5 flex items-start justify-between gap-3"
              >
                <div>
                  <div className="text-xs font-bold text-[#1A0B2E]">{chk.check}</div>
                  <div className="text-[11px] text-[#6B5E80] mt-1">Validation Weight: {chk.weight}%</div>
                </div>
                <StatusBadge status={chk.passed ? 'Passed' : 'Failed'} />
              </div>
            ))}
          </div>
        </div>
      </SectionCard>

      {/* Issue Table + Before vs After Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <SectionCard
          title="Issues Found & Fixed (Click any row to compare Before vs After)"
          subtitle="All 5 mandatory data quality checks"
          className="xl:col-span-6"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#EAE3F5] text-[#6B5E80]">
                  <th className="py-2.5 px-3">Issue</th>
                  <th className="py-2.5 px-3 text-right">Rows Affected</th>
                  <th className="py-2.5 px-3">Severity</th>
                  <th className="py-2.5 px-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EBF8]">
                {issues_table.map((row) => (
                  <tr
                    key={row.id}
                    onClick={() => setSelectedCategory(row.id)}
                    className={`cursor-pointer transition ${
                      selectedCategory === row.id ? 'bg-[#FFF0F4]' : 'hover:bg-[#FAF7FF]'
                    }`}
                  >
                    <td className="py-3 px-3">
                      <div className="font-bold text-[#1A0B2E]">{row.issue}</div>
                      <div className="text-[11px] text-[#6B5E80] mt-0.5">{row.description}</div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-bold text-[#5B0099]">
                      {formatNumber(row.affected_rows)}
                    </td>
                    <td className="py-3 px-3"><StatusBadge status={row.severity} /></td>
                    <td className="py-3 px-3"><StatusBadge status={row.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>

        <SectionCard
          title={activeAuditItem ? `Before vs After: ${activeAuditItem.operation}` : 'Before vs After Comparison'}
          subtitle={activeAuditItem?.rule || 'Select an issue on the left to see real sample records'}
          className="xl:col-span-6"
        >
          {activeAuditItem?.samples?.length ? (
            <div className="space-y-3">
              {activeAuditItem.samples.map((s, idx) => (
                <div key={idx} className="bg-[#FAF7FF] border border-[#E5DDF2] rounded-2xl p-3.5 text-xs space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-[#5B0099]">{s.order_id}</span>
                    <span className="text-[11px] font-semibold text-amber-700">{s.issue}</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200">
                      <div className="text-[10px] uppercase text-[#E11D48] font-bold">Original Raw Record</div>
                      <div className="font-mono text-[11px] text-[#1A0B2E] mt-1 break-all">{s.raw_value}</div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
                      <div className="text-[10px] uppercase text-emerald-700 font-bold">Cleaned Output</div>
                      <div className="font-mono text-[11px] text-[#1A0B2E] mt-1 break-all">{s.cleaned_value}</div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-xs text-[#6B5E80] py-8 text-center">Click an issue row to inspect sample records.</div>
          )}
        </SectionCard>
      </div>

      {/* Cleaning Audit Modal */}
      {showAuditModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-[#DFD4F2] rounded-3xl max-w-4xl w-full max-h-[85vh] flex flex-col shadow-2xl">
            <div className="p-5 border-b border-[#EAE3F5] flex items-center justify-between">
              <div>
                <h2 className="text-base font-extrabold text-[#1A0B2E]">Complete M1 Data Cleaning Audit Log</h2>
                <p className="text-xs text-[#6B5E80] mt-0.5">
                  Version {data.version_id} · {source_files.length} source files · {formatNumber(summary.raw_rows)} raw → {formatNumber(summary.cleaned_delivered_rows)} delivered rows
                </p>
              </div>
              <button
                onClick={() => setShowAuditModal(false)}
                className="p-2 rounded-xl text-[#6B5E80] hover:text-[#1A0B2E] hover:bg-[#F3EFFA]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-3">
              {audit_log.map((step) => (
                <div key={step.step} className="bg-[#FAF7FF] border border-[#E5DDF2] rounded-2xl p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-sm font-bold text-[#1A0B2E]">
                      Step {step.step}: {step.operation}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#5B0099]">{formatNumber(step.affected_rows)} rows</span>
                      <StatusBadge status={step.status} />
                    </div>
                  </div>
                  <p className="text-xs text-[#4B3D63] mt-2">{step.rule}</p>
                  {step.breakdown && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {Object.entries(step.breakdown).map(([k, v]) => (
                        <span key={k} className="px-2 py-0.5 rounded-lg bg-white border border-[#E5DDF2] text-[11px] font-mono text-[#1A0B2E]">
                          "{k}": {formatNumber(v)}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import React, { useEffect, useState } from 'react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';
import { Users, UserPlus, Repeat, ShoppingCart, AlertCircle } from 'lucide-react';
import api from '../services/api';
import { KpiCard, SectionCard, PageIntro, LoadingGrid, ErrorBanner, CHART_TOOLTIP_STYLE } from '../components/common/CommonUI';
import { formatNumber, formatPct, formatExactINR } from '../utils/formatters';

export default function CustomerIntelligence({ filters }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/customers/insights', { params: { city: filters.city } });
      setData(res.data);
    } catch (err) {
      setError(err.response?.data?.error || err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [filters.city]);

  if (loading) return <LoadingGrid rows={3} />;
  if (error) return <ErrorBanner message={error} onRetry={load} />;

  const { kpis, frequency_distribution, night_vs_day_comparison, observational_caveat, cohort_matrix } = data;

  return (
    <div className="space-y-6">
      <PageIntro
        badge="Customer Loyalty & Retention"
        title="Customer Habits: Do Night Shoppers Keep Coming Back?"
        description="Measures repeat shopping rates, daytime ordering behavior of night users, and week-by-week customer retention cohorts."
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <KpiCard title="Active Customers" value={formatNumber(kpis.unique_customers)} change={null} subtitle="16-week total" icon={Users} accent="purple" />
        <KpiCard title="New Since Night Launch" value={formatNumber(kpis.new_customers_since_launch)} change={null} subtitle="First order W9+" icon={UserPlus} accent="cyan" />
        <KpiCard title="Returning Shoppers" value={formatNumber(kpis.returning_customers)} change={null} subtitle="2+ delivered orders" icon={Repeat} accent="emerald" />
        <KpiCard title="Repeat Customer Rate" value={formatPct(kpis.repeat_rate_pct)} change={null} subtitle="All delivered orders" icon={Repeat} accent="emerald" />
        <KpiCard title="Avg Orders / Customer" value={kpis.avg_orders_per_customer} change={null} subtitle="16-week average" icon={ShoppingCart} accent="amber" />
      </div>

      <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-start gap-3">
        <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
        <div className="text-xs text-amber-900 leading-relaxed font-medium">{observational_caveat}</div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <SectionCard title="Night Users vs Day-Only Users (W9–16)" subtitle="Comparing daytime frequency and repeat rates">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#EAE3F5] text-[#6B5E80]">
                  <th className="py-2.5 px-2">Customer Group</th>
                  <th className="py-2.5 px-2 text-right">Users</th>
                  <th className="py-2.5 px-2 text-right">Day Orders/User</th>
                  <th className="py-2.5 px-2 text-right">Total Orders/User</th>
                  <th className="py-2.5 px-2 text-right">Repeat %</th>
                  <th className="py-2.5 px-2 text-right">Avg Spend</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EBF8]">
                {night_vs_day_comparison.map((row) => (
                  <tr key={row.segment} className="hover:bg-[#FAF7FF]">
                    <td className="py-3 px-2 font-bold text-[#1A0B2E]">{row.segment}</td>
                    <td className="py-3 px-2 text-right font-mono">{formatNumber(row.customers)}</td>
                    <td className="py-3 px-2 text-right font-mono font-bold text-[#5B0099]">{row.avg_daytime_orders}</td>
                    <td className="py-3 px-2 text-right font-mono font-bold text-[#FF3269]">{row.avg_total_orders}</td>
                    <td className="py-3 px-2 text-right font-mono font-bold text-emerald-600">{row.repeat_rate_pct}%</td>
                    <td className="py-3 px-2 text-right font-mono">{formatExactINR(row.avg_gmv_per_customer, 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>

        <SectionCard title="How Many Orders Does Each Customer Place?" subtitle="Customer distribution by order frequency">
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={frequency_distribution}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EEE8F7" />
                <XAxis dataKey="bucket" stroke="#6B5E80" fontSize={11} />
                <YAxis stroke="#6B5E80" fontSize={11} />
                <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                <Bar dataKey="customers" name="Customers" fill="#5B0099" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>
      </div>

      {/* Cohort Retention Matrix */}
      <SectionCard
        title="Weekly Customer Retention Matrix (Post-Launch W9–W16)"
        subtitle="Shows % of each week's shoppers who returned to order again in later weeks"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-center text-xs">
            <thead>
              <tr className="border-b border-[#EAE3F5] text-[#6B5E80]">
                <th className="py-2 px-3 text-left">Cohort</th>
                <th className="py-2 px-3 text-right">Shoppers</th>
                {Array.from({ length: 8 }).map((_, i) => (
                  <th key={i} className="py-2 px-2 font-mono">W+{i}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EBF8]">
              {cohort_matrix.map((c) => (
                <tr key={c.cohort}>
                  <td className="py-2 px-3 text-left font-bold text-[#1A0B2E]">{c.cohort}</td>
                  <td className="py-2 px-3 text-right font-mono text-[#5E5273]">{formatNumber(c.cohort_size)}</td>
                  {Array.from({ length: 8 }).map((_, idx) => {
                    const cell = c.retention[idx];
                    if (!cell) return <td key={idx} className="py-2 px-2 text-[#D5CAE8]">—</td>;
                    const alpha = Math.max(0.15, cell.retention_pct / 100);
                    return (
                      <td key={idx} className="p-1">
                        <div
                          className="py-1.5 rounded-lg font-mono text-[11px] font-bold"
                          style={{
                            backgroundColor: `rgba(91, 0, 153, ${alpha})`,
                            color: alpha > 0.45 ? '#FFFFFF' : '#1A0B2E',
                          }}
                          title={`${formatNumber(cell.active_users)} active shoppers`}
                        >
                          {cell.retention_pct}%
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
}

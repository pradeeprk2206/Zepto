import React, { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { Info } from 'lucide-react';
import api from '../services/api';
import { SectionCard, PageIntro, LoadingGrid, ErrorBanner, StatusBadge, CHART_TOOLTIP_STYLE } from '../components/common/CommonUI';
import { formatNumber } from '../utils/formatters';

export default function ExperimentLab({ filters }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/experiments/readout', { params: { city: filters.city } });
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

  const { groups, randomization_balance, comparisons, weekly_trend, novelty_analysis, methodology } = data;

  return (
    <div className="space-y-6">
      <PageIntro
        badge="M4 A/B Experiment Lab"
        title="Did Free Delivery Make Night Owl Better or Worse?"
        description="Compares 21,098 customers given Free Delivery vs 20,902 Control customers who paid normal delivery fees. Evaluated strictly at the user level (Intention-to-Treat) across all 8 launch weeks."
      />

      <div className="bg-white border border-[#DFD4F2] rounded-2xl p-4 flex items-start gap-3 shadow-sm">
        <Info className="w-5 h-5 text-[#5B0099] shrink-0 mt-0.5" />
        <div className="text-xs text-[#4B3D63] space-y-1">
          <div className="font-bold text-[#1A0B2E]">
            Fair Comparison Guarantee: {methodology.unit_of_analysis} · {methodology.observation_window}
          </div>
          <p>{methodology.zero_order_handling}</p>
        </div>
      </div>

      {/* Group Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <SectionCard title="Treatment: Free Delivery" subtitle={`Intended split: ${groups.treatment.target_share_pct}%`}>
          <div className="flex items-end justify-between">
            <div>
              <div className="text-3xl font-extrabold text-[#FF3269]">{groups.treatment.observed_share_pct}%</div>
              <div className="text-xs text-[#6B5E80] mt-1">
                {formatNumber(groups.treatment.observed_users)} customers · {formatNumber(groups.treatment.night_orders)} night orders
              </div>
            </div>
            <div className="text-right text-xs">
              <div className="text-[#6B5E80]">Ordered at Night</div>
              <div className="font-mono font-bold text-[#1A0B2E]">{formatNumber(groups.treatment.converting_users)}</div>
            </div>
          </div>
        </SectionCard>

        <SectionCard title="Control: Normal Delivery Fee" subtitle={`Intended split: ${groups.control.target_share_pct}%`}>
          <div className="flex items-end justify-between">
            <div>
              <div className="text-3xl font-extrabold text-[#5B0099]">{groups.control.observed_share_pct}%</div>
              <div className="text-xs text-[#6B5E80] mt-1">
                {formatNumber(groups.control.observed_users)} customers · {formatNumber(groups.control.night_orders)} night orders
              </div>
            </div>
            <div className="text-right text-xs">
              <div className="text-[#6B5E80]">Ordered at Night</div>
              <div className="font-mono font-bold text-[#1A0B2E]">{formatNumber(groups.control.converting_users)}</div>
            </div>
          </div>
        </SectionCard>

        <SectionCard title="Randomization Fairness Check" subtitle="Verifies both groups were balanced before launch">
          <div className="space-y-2 text-xs">
            <div className="flex justify-between items-center">
              <span className="text-[#6B5E80]">Group Split Check</span>
              <StatusBadge status={randomization_balance.split_balanced ? 'Passed' : 'Warning'} />
            </div>
            <div className="flex justify-between">
              <span className="text-[#6B5E80]">Split Ratio p-value</span>
              <span className="font-mono font-bold text-[#1A0B2E]">{randomization_balance.split_ratio_p_value}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6B5E80]">Pre-Launch Orders p-value</span>
              <span className="font-mono font-bold text-[#1A0B2E]">{randomization_balance.pre_launch_orders_p_value}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6B5E80]">City Balance p-value</span>
              <span className="font-mono font-bold text-[#1A0B2E]">{randomization_balance.city_distribution_p_value}</span>
            </div>
          </div>
        </SectionCard>
      </div>

      {/* Statistical Comparison Table */}
      <SectionCard
        title="Experiment Scorecard (95% Confidence Intervals)"
        subtitle="Compares Conversion, Frequency, Basket Size (AOV), and Profit/User"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#EAE3F5] text-[#6B5E80]">
                <th className="py-2.5 px-3">Metric</th>
                <th className="py-2.5 px-3">Scope</th>
                <th className="py-2.5 px-3 text-right">Free Delivery</th>
                <th className="py-2.5 px-3 text-right">Control</th>
                <th className="py-2.5 px-3 text-right">Difference</th>
                <th className="py-2.5 px-3 text-right">% Lift</th>
                <th className="py-2.5 px-3 text-right">95% CI</th>
                <th className="py-2.5 px-3 text-right">P-value</th>
                <th className="py-2.5 px-3">Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EBF8]">
              {comparisons.map((c) => (
                <tr key={c.metric} className="hover:bg-[#FAF7FF]">
                  <td className="py-3 px-3 font-bold text-[#1A0B2E]">{c.metric}</td>
                  <td className="py-3 px-3 text-[#6B5E80]">{c.scope}</td>
                  <td className="py-3 px-3 text-right font-mono font-bold text-[#FF3269]">{c.treatment_value}</td>
                  <td className="py-3 px-3 text-right font-mono font-bold text-[#5B0099]">{c.control_value}</td>
                  <td className={`py-3 px-3 text-right font-mono font-semibold ${c.absolute_effect >= 0 ? 'text-emerald-600' : 'text-[#E11D48]'}`}>
                    {c.absolute_effect >= 0 ? '+' : ''}{c.absolute_effect}
                  </td>
                  <td className={`py-3 px-3 text-right font-mono font-bold ${c.relative_lift_pct >= 0 ? 'text-emerald-600' : 'text-[#E11D48]'}`}>
                    {c.relative_lift_pct >= 0 ? '+' : ''}{c.relative_lift_pct}%
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-[#4B3D63]">[{c.ci_95[0]}, {c.ci_95[1]}]</td>
                  <td className="py-3 px-3 text-right font-mono text-[#1A0B2E]">
                    {c.p_value < 0.0001 ? c.p_value.toExponential(2) : c.p_value.toFixed(4)}
                  </td>
                  <td className="py-3 px-3">
                    <StatusBadge status={c.significant ? 'Significant (p<0.05)' : 'Not Significant'} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      {/* Weekly Novelty Trend */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <SectionCard title="Weekly Night Orders / Customer (W9–W16)" subtitle={novelty_analysis.interpretation}>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={weekly_trend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EEE8F7" />
                <XAxis dataKey="week" stroke="#6B5E80" fontSize={11} />
                <YAxis stroke="#6B5E80" fontSize={11} />
                <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Line type="monotone" dataKey="treatment_orders_per_user" name="Free Delivery" stroke="#FF3269" strokeWidth={2.5} />
                <Line type="monotone" dataKey="control_orders_per_user" name="Control" stroke="#5B0099" strokeWidth={2.5} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard
          title="Weekly Order Lift (%) — Does the Effect Fade?"
          subtitle={`Early W9–10 avg lift: +${novelty_analysis.early_weeks_avg_lift_pct}% vs Late W15–16 avg lift: +${novelty_analysis.late_weeks_avg_lift_pct}%`}
        >
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weekly_trend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EEE8F7" />
                <XAxis dataKey="week" stroke="#6B5E80" fontSize={11} />
                <YAxis stroke="#6B5E80" fontSize={11} tickFormatter={(v) => `${v}%`} />
                <Tooltip contentStyle={CHART_TOOLTIP_STYLE} formatter={(v) => `${v}%`} />
                <Bar dataKey="lift_pct" name="Order Lift (%)" fill="#00B259" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>
      </div>

      {/* Threats to Validity / Honest Uncertainty */}
      {data.threats_to_validity && (
        <SectionCard
          title="Could This Experiment Result Be Wrong? (Validity & Uncertainty Audit)"
          subtitle="Honest methodological risks every decision-maker should weigh before scaling"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {data.threats_to_validity.map((item) => (
              <div key={item.title} className="p-4 rounded-2xl bg-[#FAF7FF] border border-[#E5DDF2] space-y-1.5">
                <div className="text-xs font-extrabold text-[#5B0099]">{item.title}</div>
                <p className="text-xs text-[#4B3D63] leading-relaxed">{item.detail}</p>
              </div>
            ))}
          </div>
        </SectionCard>
      )}
    </div>
  );
}

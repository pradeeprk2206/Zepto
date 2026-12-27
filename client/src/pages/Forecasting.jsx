import React, { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Area,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { TrendingUp, Users, Truck, Package } from 'lucide-react';
import api from '../services/api';
import {
  KpiCard,
  SectionCard,
  PageIntro,
  LoadingGrid,
  ErrorBanner,
  StatusBadge,
  CHART_TOOLTIP_STYLE,
} from '../components/common/CommonUI';
import IndiaCityMap from '../components/charts/IndiaCityMap';
import { formatNumber, formatINR } from '../utils/formatters';

export default function Forecasting({ filters }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/forecast', { params: { city: filters.city } });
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

  const { selected_model, holdout_window, model_comparison, timeline, city_forecasts, operations_plan } = data;

  return (
    <div className="space-y-6">
      <PageIntro
        badge="Demand & Staffing Forecast"
        title="4-Week Night Demand Prediction (Weeks 17–20)"
        description="Predicts future midnight order demand using statistical time-series models tested on historical holdout weeks, and translates volume into exact rider staffing & packaging budgets."
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard title="Predicted 4W Night Orders" value={formatNumber(operations_plan.predicted_4w_orders)} change={null} subtitle={`${operations_plan.avg_orders_per_night} orders / night`} icon={TrendingUp} accent="purple" />
        <KpiCard title="Riders Needed / Night" value={operations_plan.recommended_riders_per_night} change={null} subtitle="At 8 orders / rider shift" icon={Truck} accent="pink" />
        <KpiCard title="Projected Rider Cost (4W)" value={formatINR(operations_plan.estimated_rider_budget_inr)} change={null} subtitle="₹58 / night order" icon={Users} accent="amber" />
        <KpiCard title="Projected Packaging (4W)" value={formatINR(operations_plan.estimated_packaging_budget_inr)} change={null} subtitle={`${operations_plan.recommended_night_stores} active night stores`} icon={Package} accent="emerald" />
      </div>

      <SectionCard
        title="Historical vs Predicted Night Orders (W9–W20)"
        subtitle={`Winning Model: ${selected_model} · Backtested on ${holdout_window} · Shaded 95% confidence range`}
      >
        <div className="h-80">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={timeline}>
              <CartesianGrid strokeDasharray="3 3" stroke="#EEE8F7" />
              <XAxis dataKey="week" stroke="#6B5E80" fontSize={11} />
              <YAxis stroke="#6B5E80" fontSize={11} />
              <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
              <Legend wrapperStyle={{ fontSize: '11px' }} />
              <Area type="monotone" dataKey="ci_high" name="95% Upper Bound" stroke="none" fill="#FF3269" fillOpacity={0.14} />
              <Area type="monotone" dataKey="ci_low" name="95% Lower Bound" stroke="none" fill="#FFFFFF" fillOpacity={1} />
              <Line type="monotone" dataKey="actual_orders" name="Actual Orders" stroke="#5B0099" strokeWidth={3} dot={{ r: 4 }} />
              <Line type="monotone" dataKey="forecast_orders" name="Forecasted Orders" stroke="#FF3269" strokeWidth={3} strokeDasharray="6 4" dot={{ r: 4 }} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <p className="text-[11px] text-[#6B5E80] mt-3">{operations_plan.note}</p>
      </SectionCard>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <SectionCard title="Model Accuracy Comparison" subtitle={`Holdout accuracy on ${holdout_window}`} className="xl:col-span-5">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#EAE3F5] text-[#6B5E80]">
                  <th className="py-2 px-2">Model</th>
                  <th className="py-2 px-2 text-right">MAE</th>
                  <th className="py-2 px-2 text-right">RMSE</th>
                  <th className="py-2 px-2 text-right">MAPE</th>
                  <th className="py-2 px-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EBF8]">
                {model_comparison.map((m) => (
                  <tr key={m.key} className="hover:bg-[#FAF7FF]">
                    <td className="py-2.5 px-2 font-bold text-[#1A0B2E]">{m.model}</td>
                    <td className="py-2.5 px-2 text-right font-mono">{m.mae}</td>
                    <td className="py-2.5 px-2 text-right font-mono font-bold text-[#5B0099]">{m.rmse}</td>
                    <td className="py-2.5 px-2 text-right font-mono">{m.mape_pct !== null ? `${m.mape_pct}%` : 'N/A'}</td>
                    <td className="py-2.5 px-2"><StatusBadge status={m.model === selected_model ? 'Selected' : 'Tested'} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>

        <SectionCard title="City-Wise 4-Week Order Forecast" subtitle="Predicted weekly night orders by city" className="xl:col-span-7">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#EAE3F5] text-[#6B5E80]">
                  <th className="py-2 px-2">City</th>
                  <th className="py-2 px-2 text-right">W16 Actual</th>
                  <th className="py-2 px-2 text-right">W17</th>
                  <th className="py-2 px-2 text-right">W18</th>
                  <th className="py-2 px-2 text-right">W19</th>
                  <th className="py-2 px-2 text-right">W20</th>
                  <th className="py-2 px-2 text-right">4W Total</th>
                  <th className="py-2 px-2 text-right">Avg/Night</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EBF8]">
                {city_forecasts.map((c) => (
                  <tr key={c.city} className="hover:bg-[#FAF7FF]">
                    <td className="py-2.5 px-2 font-bold text-[#1A0B2E]">{c.city}</td>
                    <td className="py-2.5 px-2 text-right font-mono text-[#6B5E80]">{formatNumber(c.last_week_actual)}</td>
                    <td className="py-2.5 px-2 text-right font-mono">{formatNumber(c.w17)}</td>
                    <td className="py-2.5 px-2 text-right font-mono">{formatNumber(c.w18)}</td>
                    <td className="py-2.5 px-2 text-right font-mono">{formatNumber(c.w19)}</td>
                    <td className="py-2.5 px-2 text-right font-mono">{formatNumber(c.w20)}</td>
                    <td className="py-2.5 px-2 text-right font-mono font-bold text-[#FF3269]">{formatNumber(c.four_week_total)}</td>
                    <td className="py-2.5 px-2 text-right font-mono font-bold text-[#5B0099]">{c.avg_nightly_orders}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      </div>

      {/* Regional Demand Forecast Map */}
      <IndiaCityMap
        cities={city_forecasts}
        selectedCity={filters.city}
        mode="forecast"
        title="Regional 4-Week Demand & Fleet Allocation Map"
        subtitle="Hover any city hub to see predicted W17–W20 orders and average nightly fleet demand"
      />
    </div>
  );
}

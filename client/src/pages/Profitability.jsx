import React, { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
  ReferenceLine,
  PieChart,
  Pie,
} from 'recharts';
import { IndianRupee, TrendingDown, Truck, Store, Package, Sliders } from 'lucide-react';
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
import { formatINR, formatExactINR, formatNumber } from '../utils/formatters';

const COST_COLORS = ['#FF3269', '#F59E0B', '#5B0099'];

export default function Profitability({ filters }) {
  const [data, setData] = useState(null);
  const [drillCity, setDrillCity] = useState(null);
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Interactive CFO What-If Simulator State
  const [simExtraFee, setSimExtraFee] = useState(0); // Rs added per night order
  const [simAovLift, setSimAovLift] = useState(0); // Rs basket increase via MOV
  const [simStoreSavingsPct, setSimStoreSavingsPct] = useState(0); // % night store cost reduced (e.g. Hyd/Gur consolidation)

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = {
        city: drillCity || filters.city,
        week: filters.week,
        experimentGroup: filters.experimentGroup || 'all',
        limit: 40,
      };
      if (statusFilter !== 'all') params.status = statusFilter;
      const res = await api.get('/analytics/profitability', { params });
      setData(res.data);
    } catch (err) {
      setError(err.response?.data?.error || err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [filters.city, filters.week, filters.experimentGroup, drillCity, statusFilter]);

  if (loading) return <LoadingGrid rows={3} />;
  if (error) return <ErrorBanner message={error} onRetry={load} />;

  const { summary, day_benchmark, by_hour, by_city, by_store, cost_breakdown, order_drilldown } = data;

  const nOrders = Math.max(summary.night_orders, 1);
  const avgNr = summary.night_net_revenue / nOrders;
  const avgRider = summary.total_rider_cost / nOrders;
  const avgPack = summary.total_packaging_cost / nOrders;
  const avgStore = summary.total_store_cost / nOrders;

  // Waterfall / Profit Bridge data
  const waterfallData = [
    { step: 'Net Revenue', value: Number(avgNr.toFixed(2)), fill: '#00B259' },
    { step: 'Rider Cost', value: Number((-avgRider).toFixed(2)), fill: '#F59E0B' },
    { step: 'Packaging', value: Number((-avgPack).toFixed(2)), fill: '#F59E0B' },
    { step: 'Store Fixed', value: Number((-avgStore).toFixed(2)), fill: '#FF3269' },
    { step: 'Net Profit/Order', value: Number(summary.cm_per_order.toFixed(2)), fill: summary.cm_per_order >= 0 ? '#00B259' : '#E11D48' },
  ];

  // Simulator calculation (all numbers grounded in actual baseline)
  const simIncrementalMarginPerOrder = 0.22 * simAovLift + simExtraFee;
  const simStoreSavedTotal = summary.total_store_cost * (simStoreSavingsPct / 100);
  const simTotalCm = summary.total_contribution_margin + simIncrementalMarginPerOrder * nOrders + simStoreSavedTotal;
  const simCmPerOrder = simTotalCm / nOrders;

  return (
    <div className="space-y-6">
      <PageIntro
        badge="M2 Unit Economics & Map"
        title="Night Profit & Loss Explorer (12 AM – 4 AM)"
        description="Explore city-level profitability on the India hub map, trace how each rupee of order revenue turns into cost, and simulate pricing or store consolidation decisions live."
      />

      {/* Formula Strip */}
      <div className="bg-white border border-[#EAE3F5] rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-sm">
        <div>
          <div className="text-[11px] font-bold text-[#5B0099] uppercase tracking-wider">How We Calculate Profit Per Order</div>
          <div className="font-mono text-xs sm:text-sm text-[#1A0B2E] mt-1 font-semibold">
            Profit = [22% × (GMV − Discount) + Delivery Fee] − Rider − Packaging − Night Store Overhead
          </div>
        </div>
        <div className="flex items-center gap-3 text-xs shrink-0">
          <div className="px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200">
            Daytime Avg: <span className="font-extrabold text-emerald-700">+{formatExactINR(day_benchmark.day_cm_per_order)}/order</span>
          </div>
          <div className="px-3 py-1.5 rounded-xl bg-rose-50 border border-rose-200">
            Night Owl Avg: <span className="font-extrabold text-[#E11D48]">{formatExactINR(summary.cm_per_order)}/order</span>
          </div>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <KpiCard title="Night Sales (GMV)" value={formatINR(summary.night_gmv)} change={null} subtitle={`${formatNumber(summary.night_orders)} orders`} icon={IndianRupee} accent="purple" />
        <KpiCard title="Night Net Revenue" value={formatINR(summary.night_net_revenue)} change={null} subtitle="22% GM + Del Fee" icon={IndianRupee} accent="cyan" />
        <KpiCard title="Total Rider Payout" value={formatINR(summary.total_rider_cost)} change={null} subtitle="₹58 / night order" icon={Truck} accent="amber" />
        <KpiCard title="Packaging Cost" value={formatINR(summary.total_packaging_cost)} change={null} subtitle="₹7 / order" icon={Package} accent="amber" />
        <KpiCard title="Night Store Fixed Cost" value={formatINR(summary.total_store_cost)} change={null} subtitle="₹2,300 / store-night" icon={Store} accent="pink" />
        <KpiCard
          title="Net Night Profit / Loss"
          value={formatINR(summary.total_contribution_margin)}
          change={null}
          subtitle={`${formatExactINR(summary.cm_per_order)} / order`}
          icon={TrendingDown}
          accent={summary.total_contribution_margin >= 0 ? 'emerald' : 'pink'}
        />
      </div>

      {/* Interactive India Profitability Map + Unit Economics Bridge */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7">
          <IndiaCityMap
            cities={by_city}
            selectedCity={drillCity || filters.city}
            onSelectCity={(c) => setDrillCity(c === 'all' ? null : c)}
            mode="profitability"
            title="India Night Profitability Hub Map"
            subtitle="Click any city hub to filter Dark Stores & Order Drill-Down below"
          />
        </div>

        <SectionCard
          title="Per-Order Profit Bridge (Where Each Rupee Goes)"
          subtitle={`Average night order breakdown (${drillCity || filters.city})`}
          className="xl:col-span-5"
        >
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={waterfallData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EEE8F7" />
                <XAxis dataKey="step" stroke="#6B5E80" fontSize={10} />
                <YAxis stroke="#6B5E80" fontSize={11} tickFormatter={(v) => `₹${v}`} />
                <Tooltip contentStyle={CHART_TOOLTIP_STYLE} formatter={(v) => formatExactINR(v)} />
                <ReferenceLine y={0} stroke="#9486AD" />
                <Bar dataKey="value" name="₹ / Order" radius={[6, 6, 0, 0]}>
                  {waterfallData.map((entry, idx) => (
                    <Cell key={idx} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>
      </div>

      {/* Interactive CFO What-If Break-Even Simulator */}
      <SectionCard
        title="Interactive CFO 'What-If' Break-Even Simulator"
        subtitle="Adjust pricing, basket threshold, or store consolidation levers to test how to make Night Owl profitable"
        action={
          <button
            onClick={() => {
              setSimExtraFee(0);
              setSimAovLift(0);
              setSimStoreSavingsPct(0);
            }}
            className="px-3 py-1 rounded-xl bg-[#F3EFFA] text-xs font-bold text-[#5B0099] hover:bg-[#E7DDF8]"
          >
            Reset Levers
          </button>
        }
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 space-y-4">
            <div>
              <div className="flex justify-between text-xs font-semibold mb-1">
                <span className="text-[#1A0B2E] flex items-center gap-1.5">
                  <Sliders className="w-3.5 h-3.5 text-[#5B0099]" /> Night Convenience / Delivery Fee Increase
                </span>
                <span className="font-mono font-bold text-[#5B0099]">+₹{simExtraFee} / order</span>
              </div>
              <input
                type="range"
                min="0"
                max="35"
                step="5"
                value={simExtraFee}
                onChange={(e) => setSimExtraFee(Number(e.target.value))}
                className="w-full accent-[#FF3269]"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs font-semibold mb-1">
                <span className="text-[#1A0B2E]">Target Basket Size Lift (via ₹599 Min Order for Free Delivery)</span>
                <span className="font-mono font-bold text-[#5B0099]">+₹{simAovLift} AOV (+₹{(0.22 * simAovLift).toFixed(1)} margin)</span>
              </div>
              <input
                type="range"
                min="0"
                max="150"
                step="10"
                value={simAovLift}
                onChange={(e) => setSimAovLift(Number(e.target.value))}
                className="w-full accent-[#5B0099]"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs font-semibold mb-1">
                <span className="text-[#1A0B2E]">Night Store Consolidation (Reduce fixed store-nights in low-density hubs)</span>
                <span className="font-mono font-bold text-[#5B0099]">-{simStoreSavingsPct}% store cost</span>
              </div>
              <input
                type="range"
                min="0"
                max="50"
                step="5"
                value={simStoreSavingsPct}
                onChange={(e) => setSimStoreSavingsPct(Number(e.target.value))}
                className="w-full accent-[#00B259]"
              />
            </div>
          </div>

          <div className="lg:col-span-5 grid grid-cols-2 gap-3">
            <div className="p-4 rounded-2xl bg-[#FAF7FF] border border-[#E5DDF2]">
              <div className="text-[11px] font-semibold text-[#6B5E80]">Current Actual CM/Order</div>
              <div className={`text-xl font-extrabold font-mono mt-1 ${summary.cm_per_order >= 0 ? 'text-emerald-600' : 'text-[#E11D48]'}`}>
                {formatExactINR(summary.cm_per_order)}
              </div>
              <div className="text-[11px] text-[#6B5E80] mt-1">Total: {formatINR(summary.total_contribution_margin)}</div>
            </div>

            <div className={`p-4 rounded-2xl border ${simCmPerOrder >= 0 ? 'bg-emerald-50 border-emerald-200' : 'bg-rose-50 border-rose-200'}`}>
              <div className="text-[11px] font-semibold text-[#1A0B2E]">Simulated CM/Order</div>
              <div className={`text-xl font-extrabold font-mono mt-1 ${simCmPerOrder >= 0 ? 'text-emerald-700' : 'text-[#E11D48]'}`}>
                {formatExactINR(simCmPerOrder)}
              </div>
              <div className="text-[11px] font-semibold text-[#4B3D63] mt-1">Total: {formatINR(simTotalCm)}</div>
            </div>
          </div>
        </div>
      </SectionCard>

      {/* Hour & City Table */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <SectionCard title="Profit / Loss by Night Hour" subtitle="Average margin per order from 12 AM to 4 AM IST">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={by_hour}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EEE8F7" />
                <XAxis dataKey="label" stroke="#6B5E80" fontSize={11} />
                <YAxis stroke="#6B5E80" fontSize={11} tickFormatter={(v) => `₹${v}`} />
                <Tooltip contentStyle={CHART_TOOLTIP_STYLE} formatter={(v) => formatExactINR(v)} />
                <ReferenceLine y={0} stroke="#9486AD" />
                <Bar dataKey="cm_per_order" name="Margin / Order (₹)" radius={[8, 8, 0, 0]}>
                  {by_hour.map((h, i) => (
                    <Cell key={i} fill={h.cm_per_order >= 0 ? '#00B259' : '#FF3269'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard title="City-Wise Night Profit & Loss (Click a city to drill down)" subtitle="Includes all 4 night-enabled dark stores per city">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#EAE3F5] text-[#6B5E80]">
                  <th className="py-2 px-2">City</th>
                  <th className="py-2 px-2 text-right">Night Orders</th>
                  <th className="py-2 px-2 text-right">Net Rev</th>
                  <th className="py-2 px-2 text-right">Total P&L</th>
                  <th className="py-2 px-2 text-right">Per Order</th>
                  <th className="py-2 px-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EBF8]">
                {by_city.map((c) => (
                  <tr
                    key={c.city}
                    onClick={() => setDrillCity(drillCity === c.city ? null : c.city)}
                    className={`cursor-pointer transition ${
                      (drillCity || filters.city) === c.city ? 'bg-[#FFF0F4]' : 'hover:bg-[#FAF7FF]'
                    }`}
                  >
                    <td className="py-2.5 px-2 font-bold text-[#1A0B2E]">{c.city}</td>
                    <td className="py-2.5 px-2 text-right font-mono">{formatNumber(c.orders)}</td>
                    <td className="py-2.5 px-2 text-right font-mono">{formatINR(c.net_revenue)}</td>
                    <td className={`py-2.5 px-2 text-right font-mono font-bold ${c.total_cm >= 0 ? 'text-emerald-600' : 'text-[#E11D48]'}`}>
                      {formatINR(c.total_cm)}
                    </td>
                    <td className={`py-2.5 px-2 text-right font-mono font-bold ${c.cm_per_order >= 0 ? 'text-emerald-600' : 'text-[#E11D48]'}`}>
                      {formatExactINR(c.cm_per_order)}
                    </td>
                    <td className="py-2.5 px-2"><StatusBadge status={c.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      </div>

      {/* Cost Breakdown & Store Table */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <SectionCard title="Where Does Night Operating Money Go?" subtitle="Share of operating costs" className="xl:col-span-5">
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={cost_breakdown} dataKey="amount" nameKey="component" cx="50%" cy="50%" innerRadius={48} outerRadius={80} paddingAngle={3}>
                  {cost_breakdown.map((_, i) => (
                    <Cell key={i} fill={COST_COLORS[i % COST_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={CHART_TOOLTIP_STYLE} formatter={(v) => formatINR(v)} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="space-y-2 mt-2">
            {cost_breakdown.map((cb, idx) => (
              <div key={cb.component} className="flex items-center justify-between text-xs p-2.5 rounded-xl bg-[#FAF7FF] border border-[#E5DDF2]">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: COST_COLORS[idx % COST_COLORS.length] }} />
                  <span className="font-semibold text-[#1A0B2E]">{cb.component}</span>
                </div>
                <div className="font-mono font-bold text-[#5B0099]">
                  {formatINR(cb.amount)} ({cb.share_pct}%)
                </div>
              </div>
            ))}
          </div>
        </SectionCard>

        <SectionCard title={`Dark Store Performance (${drillCity || filters.city})`} subtitle="Individual night-enabled stores ranked by margin/order" className="xl:col-span-7">
          <div className="overflow-x-auto max-h-80">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-white">
                <tr className="border-b border-[#EAE3F5] text-[#6B5E80]">
                  <th className="py-2 px-2">Store</th>
                  <th className="py-2 px-2">City</th>
                  <th className="py-2 px-2 text-right">Orders</th>
                  <th className="py-2 px-2 text-right">Net Rev</th>
                  <th className="py-2 px-2 text-right">Total Cost</th>
                  <th className="py-2 px-2 text-right">Margin / Order</th>
                  <th className="py-2 px-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EBF8]">
                {by_store.map((s) => (
                  <tr key={s.store_id} className="hover:bg-[#FAF7FF]">
                    <td className="py-2 px-2 font-mono font-bold text-[#5B0099]">{s.store_id}</td>
                    <td className="py-2 px-2 text-[#1A0B2E]">{s.city}</td>
                    <td className="py-2 px-2 text-right font-mono">{formatNumber(s.orders)}</td>
                    <td className="py-2 px-2 text-right font-mono">{formatINR(s.net_revenue)}</td>
                    <td className="py-2 px-2 text-right font-mono">{formatINR(s.total_cost)}</td>
                    <td className={`py-2 px-2 text-right font-mono font-bold ${s.cm_per_order >= 0 ? 'text-emerald-600' : 'text-[#E11D48]'}`}>
                      {formatExactINR(s.cm_per_order)}
                    </td>
                    <td className="py-2 px-2"><StatusBadge status={s.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      </div>

      {/* Order-Level Drilldown */}
      <SectionCard
        title={`Order-Level Financial Drill-Down (${drillCity || filters.city})`}
        subtitle="Inspect exact revenue, costs, and profit/loss on individual midnight orders"
        action={
          <div className="flex items-center gap-2">
            {drillCity && (
              <button
                onClick={() => setDrillCity(null)}
                className="px-3 py-1.5 rounded-xl bg-[#F2E9FF] text-xs font-bold text-[#5B0099]"
              >
                Show All Cities ({drillCity})
              </button>
            )}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-1.5 rounded-xl bg-white border border-[#DFD4F2] text-xs font-semibold text-[#1A0B2E]"
            >
              <option value="all">Biggest Losses First</option>
              <option value="negative">Loss-Making Orders Only</option>
              <option value="positive">Profitable Orders Only</option>
            </select>
          </div>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#EAE3F5] text-[#6B5E80]">
                <th className="py-2 px-2">Order ID</th>
                <th className="py-2 px-2">City / Store</th>
                <th className="py-2 px-2">Order Time (IST)</th>
                <th className="py-2 px-2 text-right">Basket (GMV)</th>
                <th className="py-2 px-2 text-right">Net Rev</th>
                <th className="py-2 px-2 text-right">Total Cost (R+P+S)</th>
                <th className="py-2 px-2 text-right">Profit / Loss</th>
                <th className="py-2 px-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EBF8]">
              {order_drilldown.map((o) => (
                <tr key={o.order_id} className="hover:bg-[#FAF7FF]">
                  <td className="py-2 px-2 font-mono font-bold text-[#5B0099]">{o.order_id}</td>
                  <td className="py-2 px-2 text-[#1A0B2E]">
                    {o.city} · <span className="font-mono text-[#6B5E80]">{o.store_id}</span>
                  </td>
                  <td className="py-2 px-2 font-mono text-[#6B5E80]">{o.created_at_ist}</td>
                  <td className="py-2 px-2 text-right font-mono">{formatExactINR(o.gmv)}</td>
                  <td className="py-2 px-2 text-right font-mono text-[#5B0099]">{formatExactINR(o.net_revenue)}</td>
                  <td className="py-2 px-2 text-right font-mono text-[#4B3D63]">
                    {formatExactINR(o.total_cost)}
                    <span className="text-[10px] text-[#8A7CA3] block">
                      ({o.rider_cost}+{o.packaging_cost}+{o.night_store_cost.toFixed(1)})
                    </span>
                  </td>
                  <td className={`py-2 px-2 text-right font-mono font-extrabold ${o.contribution_margin >= 0 ? 'text-emerald-600' : 'text-[#E11D48]'}`}>
                    {formatExactINR(o.contribution_margin)}
                  </td>
                  <td className="py-2 px-2"><StatusBadge status={o.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
}

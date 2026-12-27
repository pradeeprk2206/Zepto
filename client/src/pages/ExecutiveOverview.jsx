import React, { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  BarChart,
  Bar,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  Cell,
  ReferenceLine,
} from 'recharts';
import {
  ShoppingBag,
  IndianRupee,
  TrendingUp,
  PackageCheck,
  Repeat,
  Percent,
  ArrowRight,
  Database,
  Moon,
  FlaskConical,
  Bot,
  FileText,
  ShieldCheck,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import api from '../services/api';
import {
  KpiCard,
  SectionCard,
  LoadingGrid,
  ErrorBanner,
  InsightPill,
  CHART_TOOLTIP_STYLE,
} from '../components/common/CommonUI';
import IndiaCityMap from '../components/charts/IndiaCityMap';
import { formatINR, formatExactINR, formatNumber, formatPct } from '../utils/formatters';

const QUICK_TILES = [
  { to: '/profitability', title: 'Night Profit & Loss', desc: 'See why Hyderabad & Gurugram lose money', icon: IndianRupee, color: 'bg-[#FFE8EE] text-[#FF3269]' },
  { to: '/experiment', title: 'Free Delivery Test', desc: '+14.85% more orders, check if profitable', icon: FlaskConical, color: 'bg-[#F2E9FF] text-[#5B0099]' },
  { to: '/ai-assistant', title: 'Ask Zippto AI', desc: 'Type any question in plain English', icon: Bot, color: 'bg-sky-50 text-sky-600' },
  { to: '/reports', title: 'CFO Decision Memo', desc: '1-page summary & exportable PDF', icon: FileText, color: 'bg-emerald-50 text-emerald-600' },
  { to: '/data-quality', title: 'Data Health Check', desc: 'How 340K raw rows were cleaned', icon: ShieldCheck, color: 'bg-amber-50 text-amber-600' },
];

export default function ExecutiveOverview({ filters, setFilters, onMeta }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/analytics/overview', { params: filters });
      setData(res.data);
      if (onMeta) onMeta({ lastRefresh: res.data.last_refresh, versionId: res.data.version_id });
    } catch (err) {
      setError(err.response?.data?.error || err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [filters.city, filters.hourBand, filters.week, filters.experimentGroup]);

  if (loading) return <LoadingGrid rows={3} />;
  if (error) {
    return (
      <div className="space-y-4">
        <ErrorBanner message={error} onRetry={load} />
        <SectionCard title="Upload Your Dataset to Get Started">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 py-4">
            <div className="flex items-center gap-3">
              <Database className="w-8 h-8 text-[#5B0099]" />
              <div>
                <div className="text-sm font-bold text-[#1A0B2E]">No analytical dataset loaded yet</div>
                <p className="text-xs text-[#6B5E80]">Upload the Zippto ZIP file to unlock live metrics and reports.</p>
              </div>
            </div>
            <Link to="/data-management" className="px-4 py-2 rounded-xl bg-[#FF3269] hover:bg-[#E02358] text-xs font-bold text-white">
              Upload Dataset
            </Link>
          </div>
        </SectionCard>
      </div>
    );
  }

  const { kpis, charts, executive_insights, night_orders_total, on_time_pct } = data;

  return (
    <div className="space-y-6">
      {/* Zepto-Style Night Owl Hero Banner */}
      <div className="bg-gradient-to-r from-[#34005E] via-[#4D008A] to-[#6B00B8] rounded-3xl p-6 text-white shadow-lg flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-[11px] font-bold tracking-wide">
            <Moon className="w-3.5 h-3.5 text-[#FF3269]" /> NIGHT OWL EXECUTIVE SUMMARY · 12 AM – 4 AM IST
          </div>
          <h2 className="text-2xl font-extrabold tracking-tight">
            Is Midnight Delivery Making Money or Burning Cash?
          </h2>
          <p className="text-xs text-purple-100/90 leading-relaxed">
            Across <strong>{formatNumber(night_orders_total)}</strong> post-launch night orders, riders deliver{' '}
            <strong>{on_time_pct}%</strong> overall on-time — yet midnight store fixed costs & lower basket sizes create losses in Hyderabad & Gurugram while Bengaluru & Mumbai are near break-even.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <Link
            to="/profitability"
            className="px-4 py-2.5 rounded-xl bg-[#FF3269] hover:bg-[#E02358] text-xs font-bold text-white shadow-md transition inline-flex items-center gap-1.5"
          >
            Inspect City Losses <ArrowRight className="w-3.5 h-3.5" />
          </Link>
          <Link
            to="/reports"
            className="px-4 py-2.5 rounded-xl bg-white text-[#3B006A] hover:bg-purple-50 text-xs font-bold shadow-md transition"
          >
            Read CFO Memo
          </Link>
        </div>
      </div>

      {/* Zepto-Style Quick Category Shortcuts */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {QUICK_TILES.map((t) => {
          const Icon = t.icon;
          return (
            <Link
              key={t.to}
              to={t.to}
              className="bg-white border border-[#EAE3F5] hover:border-[#FF3269] rounded-2xl p-3.5 shadow-sm hover:shadow-md transition-all group"
            >
              <div className={`w-9 h-9 rounded-xl ${t.color} flex items-center justify-center mb-2.5 group-hover:scale-105 transition-transform`}>
                <Icon className="w-4 h-4" />
              </div>
              <div className="text-xs font-bold text-[#1A0B2E]">{t.title}</div>
              <div className="text-[11px] text-[#6B5E80] mt-0.5 leading-snug">{t.desc}</div>
            </Link>
          );
        })}
      </div>

      {/* 7 Executive KPI Cards (All M5 metrics + Net Revenue) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3.5">
        <KpiCard
          title="Delivered Orders"
          hint="Verified delivered orders after removing duplicates and test orders"
          value={formatNumber(kpis.total_orders.value)}
          change={kpis.total_orders.change_pct}
          changeLabel="W9–16 vs W1–8"
          icon={ShoppingBag}
          accent="purple"
        />
        <KpiCard
          title="Total Sales (GMV)"
          hint="Total gross value of delivered baskets"
          value={formatINR(kpis.total_gmv.value)}
          change={kpis.total_gmv.change_pct}
          changeLabel="W9–16 vs W1–8"
          icon={TrendingUp}
          accent="cyan"
        />
        <KpiCard
          title="Net Revenue"
          hint="22% margin on goods after discount + delivery fee"
          value={formatINR(kpis.net_revenue.value)}
          change={kpis.net_revenue.change_pct}
          changeLabel="22% Margin + Fee"
          icon={IndianRupee}
          accent="emerald"
        />
        <KpiCard
          title="Avg Basket (AOV)"
          hint="Average order value per delivery"
          value={formatExactINR(kpis.aov.value)}
          change={kpis.aov.change_pct}
          changeLabel="W9–16 vs W1–8"
          icon={PackageCheck}
          accent="amber"
        />
        <KpiCard
          title="Margin / Order"
          hint="Contribution Margin after rider, packaging & night store costs"
          value={formatExactINR(kpis.contribution_margin_per_order.value)}
          change={kpis.contribution_margin_per_order.change_pct}
          changeLabel="Post vs Pre-launch"
          icon={Percent}
          accent={kpis.contribution_margin_per_order.value >= 0 ? 'emerald' : 'pink'}
          positiveIsGood={true}
        />
        <KpiCard
          title="Repeat Rate"
          hint="Customers who ordered 2 or more times"
          value={formatPct(kpis.repeat_customer_rate.value)}
          change={kpis.repeat_customer_rate.change_pct}
          changeLabel="pp change W9–16"
          icon={Repeat}
          accent="purple"
        />
        <KpiCard
          title="On-Time SLA %"
          hint="Orders delivered within promised_minutes"
          value={formatPct(on_time_pct)}
          change={null}
          subtitle="Night: 80.31% vs Day: 66.58%"
          icon={PackageCheck}
          accent="emerald"
        />
      </div>

      {/* Plain-English Key Takeaways */}
      <SectionCard
        title="Key Takeaways at a Glance"
        subtitle="Automatically generated from your validated analytical data"
      >
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          {executive_insights.map((ins, i) => (
            <InsightPill key={i} text={ins} />
          ))}
        </div>
      </SectionCard>

      {/* Row 1 Charts */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <SectionCard
          title="Orders Over 16 Weeks (Day vs Night Owl)"
          subtitle="Night Owl launched in Week 9 (28 Sep 2026)"
        >
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={charts.weekly_trend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EEE8F7" />
                <XAxis dataKey="week" stroke="#6B5E80" fontSize={11} />
                <YAxis stroke="#6B5E80" fontSize={11} />
                <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <ReferenceLine x="W9" stroke="#FF3269" strokeDasharray="4 4" label={{ value: 'Night Launch', fill: '#FF3269', fontSize: 10 }} />
                <Bar dataKey="day_orders" name="Daytime Orders" stackId="a" fill="#C9B8E8" />
                <Bar dataKey="night_orders" name="Night Owl Orders" stackId="a" fill="#5B0099" radius={[4, 4, 0, 0]} />
                <Line type="monotone" dataKey="total_orders" name="Total Orders" stroke="#FF3269" strokeWidth={2.5} dot={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard title="Total Sales (GMV) vs Net Revenue" subtitle="Weekly rupee revenue trend across all 16 weeks">
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={charts.weekly_trend}>
                <defs>
                  <linearGradient id="gmvGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#5B0099" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#5B0099" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#00B259" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#00B259" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#EEE8F7" />
                <XAxis dataKey="week" stroke="#6B5E80" fontSize={11} />
                <YAxis stroke="#6B5E80" fontSize={11} tickFormatter={(v) => `₹${(v / 1e5).toFixed(0)}L`} />
                <Tooltip contentStyle={CHART_TOOLTIP_STYLE} formatter={(v) => formatINR(v)} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Area type="monotone" dataKey="gmv" name="Gross Sales (GMV)" stroke="#5B0099" fill="url(#gmvGrad)" strokeWidth={2.5} />
                <Area type="monotone" dataKey="net_revenue" name="Net Revenue" stroke="#00B259" fill="url(#revGrad)" strokeWidth={2.5} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>
      </div>

      {/* Row 2 Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <SectionCard title="When Do Customers Order? (By Hour)" subtitle="Pink bars show the 12 AM – 4 AM Night Owl window">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.hourly_distribution}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EEE8F7" />
                <XAxis dataKey="label" stroke="#6B5E80" fontSize={10} interval={2} />
                <YAxis stroke="#6B5E80" fontSize={11} />
                <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                <Bar dataKey="orders" name="Orders" radius={[4, 4, 0, 0]}>
                  {charts.hourly_distribution.map((entry, idx) => (
                    <Cell key={idx} fill={entry.is_night ? '#FF3269' : '#7C3AED'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard title="Night Profit / Loss by City" subtitle="Profit or loss per night order (₹)">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.city_margin} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#EEE8F7" />
                <XAxis type="number" stroke="#6B5E80" fontSize={11} tickFormatter={(v) => `₹${v}`} />
                <YAxis type="category" dataKey="city" stroke="#1A0B2E" fontSize={11} width={85} />
                <Tooltip contentStyle={CHART_TOOLTIP_STYLE} formatter={(v) => `₹${v}`} />
                <ReferenceLine x={0} stroke="#9486AD" />
                <Bar dataKey="night_cm_per_order" name="Night Margin/Order (₹)" radius={[0, 6, 6, 0]}>
                  {charts.city_margin.map((c, idx) => (
                    <Cell key={idx} fill={c.night_cm_per_order >= 0 ? '#00B259' : '#FF3269'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard
          title="Free Delivery vs Normal Delivery"
          subtitle="Average night orders placed per customer"
          action={
            <Link to="/experiment" className="text-xs font-bold text-[#FF3269] hover:underline">
              See Full Test →
            </Link>
          }
        >
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.experiment_overview}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EEE8F7" />
                <XAxis dataKey="group" stroke="#6B5E80" fontSize={11} />
                <YAxis stroke="#6B5E80" fontSize={11} />
                <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                <Bar dataKey="orders_per_user" name="Night Orders / Customer" radius={[8, 8, 0, 0]}>
                  {charts.experiment_overview.map((e, idx) => (
                    <Cell key={idx} fill={e.group === 'free_delivery' ? '#FF3269' : '#5B0099'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>
      </div>

      {/* Geographic Footprint Map */}
      <IndiaCityMap
        cities={charts.city_margin}
        selectedCity={filters.city}
        onSelectCity={(c) => setFilters && setFilters({ ...filters, city: c })}
        mode="profitability"
        title="Zepto Night Owl India Footprint"
        subtitle="Click any city pin to filter the dashboard · Colors reflect night profit/loss per order"
      />
    </div>
  );
}

import React, { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from 'recharts';
import api from '../services/api';
import { SectionCard, PageIntro, LoadingGrid, ErrorBanner, CHART_TOOLTIP_STYLE } from '../components/common/CommonUI';
import { formatINR, formatExactINR, formatNumber } from '../utils/formatters';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const HOURS = Array.from({ length: 24 }, (_, i) => i);

export default function OrderAnalytics({ filters, setFilters }) {
  const [data, setData] = useState(null);
  const [selectedHour, setSelectedHour] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = { ...filters };
      if (selectedHour !== null) params.hour = selectedHour;
      const res = await api.get('/analytics/orders', { params });
      setData(res.data);
    } catch (err) {
      setError(err.response?.data?.error || err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [filters.city, filters.hourBand, filters.week, filters.experimentGroup, selectedHour]);

  if (loading) return <LoadingGrid rows={3} />;
  if (error) return <ErrorBanner message={error} onRetry={load} />;

  const heatLookup = {};
  let maxHeat = 1;
  for (const h of data.heatmap) {
    heatLookup[`${h.day_num}-${h.hour}`] = h.orders;
    if (h.orders > maxHeat) maxHeat = h.orders;
  }

  return (
    <div className="space-y-6">
      <PageIntro
        badge="Order & Demand Explorer"
        title="Orders, Basket Size & Peak Hour Heatmap"
        description="Click any city bar, hour bar, or heatmap square below to interactively filter the rest of the page and discover when and where customers shop most."
      />

      {(filters.city !== 'all' || selectedHour !== null) && (
        <div className="flex items-center justify-between bg-[#FFF0F4] border border-[#FFC7D6] rounded-2xl px-4 py-2.5 text-xs">
          <span className="text-[#1A0B2E]">
            Cross-Filter Active: City = <strong>{filters.city}</strong> · Hour ={' '}
            <strong>{selectedHour !== null ? `${String(selectedHour).padStart(2, '0')}:00` : 'All'}</strong>
          </span>
          <button
            onClick={() => {
              setSelectedHour(null);
              setFilters({ ...filters, city: 'all' });
            }}
            className="text-[#FF3269] font-bold hover:underline"
          >
            Clear Cross-Filter
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <SectionCard title="Weekly Orders Trend (W1–W16)" subtitle="Total delivered orders per week">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.by_week}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EEE8F7" />
                <XAxis dataKey="week" stroke="#6B5E80" fontSize={11} />
                <YAxis stroke="#6B5E80" fontSize={11} />
                <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                <Line type="monotone" dataKey="orders" name="Orders" stroke="#5B0099" strokeWidth={3} dot={{ r: 3.5, fill: '#FF3269' }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard title="Total Sales (GMV) by City" subtitle="Click any city bar to filter all charts">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.by_city}
                onClick={(state) => {
                  if (state?.activeLabel) {
                    setFilters({ ...filters, city: filters.city === state.activeLabel ? 'all' : state.activeLabel });
                  }
                }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#EEE8F7" />
                <XAxis dataKey="city" stroke="#6B5E80" fontSize={11} />
                <YAxis stroke="#6B5E80" fontSize={11} tickFormatter={(v) => `₹${(v / 1e6).toFixed(0)}M`} />
                <Tooltip contentStyle={CHART_TOOLTIP_STYLE} formatter={(v, name) => (name === 'GMV' ? formatINR(v) : formatNumber(v))} />
                <Bar dataKey="gmv" name="GMV" fill="#5B0099" radius={[8, 8, 0, 0]} className="cursor-pointer" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <SectionCard
          title="Orders by Hour of Day (IST)"
          subtitle="Click any hour bar to focus on that hour"
          className="xl:col-span-2"
        >
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.by_hour}
                onClick={(state) => {
                  if (state?.activePayload?.[0]?.payload) {
                    const hr = state.activePayload[0].payload.hour;
                    setSelectedHour(selectedHour === hr ? null : hr);
                  }
                }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#EEE8F7" />
                <XAxis dataKey="label" stroke="#6B5E80" fontSize={10} interval={1} />
                <YAxis stroke="#6B5E80" fontSize={11} />
                <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                <Bar dataKey="orders" name="Orders" radius={[4, 4, 0, 0]} className="cursor-pointer">
                  {data.by_hour.map((h, i) => (
                    <Cell
                      key={i}
                      fill={selectedHour === h.hour ? '#F59E0B' : h.is_night ? '#FF3269' : '#7C3AED'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard title="Promo Codes & Order Status" subtitle="How shoppers used SAVE15 & NIGHT15">
          <div className="space-y-4">
            <div className="space-y-2">
              {data.promo_breakdown.map((p) => (
                <div key={p.promo_code} className="flex items-center justify-between p-2.5 rounded-xl bg-[#FAF7FF] border border-[#E5DDF2] text-xs">
                  <div>
                    <div className="font-bold text-[#1A0B2E]">{p.promo_code}</div>
                    <div className="text-[11px] text-[#6B5E80]">Avg discount: {formatExactINR(p.avg_discount)}</div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono font-bold text-[#5B0099]">{formatNumber(p.orders)}</div>
                    <div className="text-[11px] text-[#6B5E80]">{formatINR(p.gmv)}</div>
                  </div>
                </div>
              ))}
            </div>
            <div className="pt-2 border-t border-[#EAE3F5] space-y-1.5">
              <div className="text-[11px] font-bold uppercase text-[#6B5E80]">Order Status Breakdown</div>
              {data.status_distribution.map((s) => (
                <div key={s.status} className="flex justify-between text-xs">
                  <span className="text-[#4B3D63]">{s.status}</span>
                  <span className="font-mono font-bold text-[#1A0B2E]">{formatNumber(s.count)}</span>
                </div>
              ))}
            </div>
          </div>
        </SectionCard>
      </div>

      {/* Heatmap */}
      <SectionCard
        title="Peak Demand Heatmap (Day of Week × Hour IST)"
        subtitle="Night Owl hours (00–03) shown in Zepto Pink; daytime hours in Zepto Purple"
      >
        <div className="overflow-x-auto">
          <div className="min-w-[780px]">
            <div className="grid grid-cols-[56px_repeat(24,1fr)] gap-1 text-[10px] text-[#6B5E80] mb-1.5">
              <div />
              {HOURS.map((h) => (
                <div key={h} className={`text-center font-mono ${h < 4 ? 'text-[#FF3269] font-extrabold' : ''}`}>
                  {String(h).padStart(2, '0')}
                </div>
              ))}
            </div>
            <div className="space-y-1">
              {DAYS.map((day, dIdx) => (
                <div key={day} className="grid grid-cols-[56px_repeat(24,1fr)] gap-1 items-center">
                  <div className="text-xs font-bold text-[#1A0B2E]">{day}</div>
                  {HOURS.map((h) => {
                    const val = heatLookup[`${dIdx}-${h}`] || 0;
                    const intensity = Math.max(0.1, val / maxHeat);
                    return (
                      <div
                        key={h}
                        title={`${day} ${String(h).padStart(2, '0')}:00 IST — ${formatNumber(val)} orders`}
                        onClick={() => setSelectedHour(selectedHour === h ? null : h)}
                        className="h-7 rounded-md cursor-pointer transition-transform hover:scale-110"
                        style={{
                          backgroundColor:
                            h < 4
                              ? `rgba(255, 50, 105, ${Math.min(1, intensity * 1.45)})`
                              : `rgba(91, 0, 153, ${intensity})`,
                        }}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      </SectionCard>
    </div>
  );
}

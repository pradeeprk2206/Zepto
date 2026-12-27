import React, { useState } from 'react';
import { MapPin, Info } from 'lucide-react';
import { formatINR, formatExactINR, formatNumber } from '../../utils/formatters';

// Equirectangular projection aligned to India bounding box
const project = (lon, lat) => {
  const x = ((lon - 67.5) / 30.5) * 400 + 10;
  const y = ((37.5 - lat) / 31.0) * 440 + 10;
  return [Number(x.toFixed(1)), Number(y.toFixed(1))];
};

// Real geographic outline of India (lon, lat) projected into the exact same space as city pins
const INDIA_BOUNDARY_COORDS = [
  [74.5, 37.0], [76.2, 36.8], [77.8, 35.6], [79.5, 34.4], [78.9, 32.8],
  [79.1, 31.2], [81.0, 30.2], [80.2, 28.9], [81.5, 28.0], [83.5, 27.5],
  [85.8, 26.8], [88.1, 26.7], [88.2, 27.9], [88.9, 27.2], [89.8, 26.8],
  [91.6, 26.9], [92.8, 27.6], [94.8, 28.8], [96.5, 29.2], [97.4, 28.1],
  [96.2, 27.0], [95.2, 25.8], [94.5, 24.5], [93.4, 23.0], [92.8, 22.0],
  [92.3, 23.7], [91.3, 23.9], [91.8, 25.1], [90.0, 25.2], [89.8, 26.1],
  [88.6, 25.2], [88.9, 22.0], [87.5, 21.5], [86.8, 20.6], [85.6, 19.8],
  [84.4, 18.8], [83.3, 17.7], [82.2, 16.6], [80.8, 15.8], [80.1, 14.2],
  [80.3, 13.0], [79.8, 11.4], [79.9, 10.2], [78.9, 9.2], [78.1, 8.7],
  [77.55, 8.08], // Kanyakumari
  [76.8, 8.7], [76.2, 9.9], [75.4, 11.8], [74.8, 13.0], [74.1, 14.8],
  [73.7, 15.6], [73.3, 17.0], [72.85, 19.0], [72.7, 20.4], [72.6, 21.6],
  [71.6, 20.8], [70.2, 21.0], [69.0, 22.3], [69.8, 22.9], [68.5, 23.6],
  [69.5, 24.3], [71.1, 24.6], [70.6, 25.8], [69.8, 26.8], [70.8, 27.9],
  [72.6, 28.9], [73.8, 30.2], [74.6, 31.3], [75.2, 32.3], [74.1, 33.2],
  [73.8, 34.4], [74.3, 35.8],
];

const INDIA_PATH =
  'M ' +
  INDIA_BOUNDARY_COORDS.map(([lon, lat]) => project(lon, lat).join(',')).join(' L ') +
  ' Z';

const CITY_COORDS = {
  Gurugram: { lon: 77.03, lat: 28.46, labelOffset: [14, -6], region: 'NCR North Hub' },
  Mumbai: { lon: 72.88, lat: 19.08, labelOffset: [-62, -6], region: 'West Hub' },
  Hyderabad: { lon: 78.49, lat: 17.39, labelOffset: [14, -4], region: 'Deccan Hub' },
  Bengaluru: { lon: 77.59, lat: 12.97, labelOffset: [14, 4], region: 'South Hub' },
};

export default function IndiaCityMap({
  cities = [],
  selectedCity = 'all',
  onSelectCity,
  mode = 'profitability', // 'profitability' | 'orders' | 'forecast'
  title = 'India Night Owl Hub Map',
  subtitle = 'Click any city hub to filter analytics · City-level centroids (no street GPS in CSV)',
}) {
  const [hovered, setHovered] = useState(null);

  const cityMap = {};
  for (const c of cities) {
    cityMap[c.city] = c;
  }

  const maxOrders = Math.max(
    1,
    ...cities.map((c) => Number(c.night_orders || c.orders || c.four_week_total || 1))
  );

  const activeInfo = hovered ? cityMap[hovered] : selectedCity !== 'all' ? cityMap[selectedCity] : null;
  const activeName = hovered || (selectedCity !== 'all' ? selectedCity : null);

  return (
    <div className="bg-white border border-[#EAE3F5] rounded-2xl p-5 shadow-sm flex flex-col">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
        <div>
          <h3 className="text-[15px] font-bold text-[#1A0B2E] flex items-center gap-1.5">
            <MapPin className="w-4 h-4 text-[#FF3269]" />
            {title}
          </h3>
          <p className="text-xs text-[#6B5E80] mt-0.5">{subtitle}</p>
        </div>
        {selectedCity !== 'all' && onSelectCity && (
          <button
            onClick={() => onSelectCity('all')}
            className="px-3 py-1 rounded-lg bg-[#FFF0F4] text-[#FF3269] text-xs font-bold hover:bg-[#FFE0E9]"
          >
            Reset ({selectedCity})
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center flex-1">
        <div className="md:col-span-7 relative bg-gradient-to-b from-[#FAF7FF] to-[#F3ECFC] border border-[#E6DCF5] rounded-2xl p-2 flex items-center justify-center">
          <svg viewBox="0 0 420 460" className="w-full max-h-[340px] select-none">
            {/* Subtle coordinate grid */}
            {[90, 180, 270, 360].map((y) => (
              <line key={`h-${y}`} x1="15" y1={y} x2="405" y2={y} stroke="#E4DAF3" strokeDasharray="3 4" strokeWidth="0.8" />
            ))}
            {[100, 200, 300].map((x) => (
              <line key={`v-${x}`} x1={x} y1="15" x2={x} y2="445" stroke="#E4DAF3" strokeDasharray="3 4" strokeWidth="0.8" />
            ))}

            {/* India Geo Outline */}
            <path
              d={INDIA_PATH}
              fill="#FFFFFF"
              stroke="#B49AD8"
              strokeWidth="2"
              strokeLinejoin="round"
            />

            {/* Network connector lines between Zepto hubs */}
            {(() => {
              const g = project(CITY_COORDS.Gurugram.lon, CITY_COORDS.Gurugram.lat);
              const m = project(CITY_COORDS.Mumbai.lon, CITY_COORDS.Mumbai.lat);
              const h = project(CITY_COORDS.Hyderabad.lon, CITY_COORDS.Hyderabad.lat);
              const b = project(CITY_COORDS.Bengaluru.lon, CITY_COORDS.Bengaluru.lat);
              return (
                <g stroke="#DFD1F4" strokeWidth="1.2" strokeDasharray="4 4">
                  <line x1={g[0]} y1={g[1]} x2={m[0]} y2={m[1]} />
                  <line x1={g[0]} y1={g[1]} x2={h[0]} y2={h[1]} />
                  <line x1={m[0]} y1={m[1]} x2={h[0]} y2={h[1]} />
                  <line x1={h[0]} y1={h[1]} x2={b[0]} y2={b[1]} />
                  <line x1={m[0]} y1={m[1]} x2={b[0]} y2={b[1]} />
                </g>
              );
            })()}

            {/* City Pins */}
            {Object.entries(CITY_COORDS).map(([cityName, geo]) => {
              const [cx, cy] = project(geo.lon, geo.lat);
              const row = cityMap[cityName] || {};
              const ordersVal = Number(row.night_orders ?? row.orders ?? row.four_week_total ?? 0);
              const marginVal = Number(row.night_cm_per_order ?? row.cm_per_order ?? 0);

              let fill = '#5B0099';
              if (mode === 'profitability') {
                fill = marginVal >= 0 ? '#00B259' : marginVal > -15 ? '#F59E0B' : '#FF3269';
              } else if (mode === 'forecast') {
                fill = '#5B0099';
              }

              const radius = 8 + (ordersVal / maxOrders) * 9;
              const isSelected = selectedCity === cityName;
              const isHover = hovered === cityName;

              return (
                <g
                  key={cityName}
                  transform={`translate(${cx}, ${cy})`}
                  className="cursor-pointer"
                  onMouseEnter={() => setHovered(cityName)}
                  onMouseLeave={() => setHovered(null)}
                  onClick={() => onSelectCity && onSelectCity(isSelected ? 'all' : cityName)}
                >
                  {/* Pulse ring for selected or severe loss */}
                  {(isSelected || (mode === 'profitability' && marginVal <= -15)) && (
                    <circle r={radius + 6} fill={fill} opacity="0.22" className="animate-ping" />
                  )}
                  <circle
                    r={radius}
                    fill={fill}
                    fillOpacity="0.9"
                    stroke={isSelected || isHover ? '#1A0B2E' : '#FFFFFF'}
                    strokeWidth={isSelected || isHover ? 2.5 : 2}
                  />
                  <circle r="3" fill="#FFFFFF" />

                  <g transform={`translate(${geo.labelOffset[0]}, ${geo.labelOffset[1]})`}>
                    <rect
                      x="-4"
                      y="-11"
                      width={cityName.length * 6.6 + 10}
                      height="18"
                      rx="6"
                      fill={isSelected ? '#34005E' : '#FFFFFF'}
                      stroke="#DFD4F2"
                      strokeWidth="1"
                    />
                    <text
                      x="1"
                      y="1"
                      fontSize="10"
                      fontWeight="700"
                      fill={isSelected ? '#FFFFFF' : '#1A0B2E'}
                    >
                      {cityName}
                    </text>
                  </g>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Right Side Details Panel */}
        <div className="md:col-span-5 space-y-3">
          {activeInfo ? (
            <div className="p-4 rounded-2xl bg-[#FAF7FF] border border-[#DFD4F2] space-y-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-extrabold text-[#1A0B2E]">{activeName}</div>
                  <div className="text-[11px] text-[#6B5E80]">{CITY_COORDS[activeName]?.region} · 4 Night Dark Stores</div>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-[#34005E] text-white text-[10px] font-bold">
                  {hovered ? 'Hovered' : 'Selected'}
                </span>
              </div>

              {mode === 'forecast' ? (
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="p-2.5 rounded-xl bg-white border border-[#EAE3F5]">
                    <div className="text-[10px] text-[#6B5E80]">4W Predicted Orders</div>
                    <div className="font-mono font-extrabold text-[#5B0099] text-sm mt-0.5">
                      {formatNumber(activeInfo.four_week_total)}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white border border-[#EAE3F5]">
                    <div className="text-[10px] text-[#6B5E80]">Avg / Night</div>
                    <div className="font-mono font-extrabold text-[#FF3269] text-sm mt-0.5">
                      {activeInfo.avg_nightly_orders}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="p-2.5 rounded-xl bg-white border border-[#EAE3F5]">
                    <div className="text-[10px] text-[#6B5E80]">Night Orders</div>
                    <div className="font-mono font-extrabold text-[#1A0B2E] text-sm mt-0.5">
                      {formatNumber(activeInfo.night_orders ?? activeInfo.orders)}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white border border-[#EAE3F5]">
                    <div className="text-[10px] text-[#6B5E80]">Night Margin / Order</div>
                    <div
                      className={`font-mono font-extrabold text-sm mt-0.5 ${
                        (activeInfo.night_cm_per_order ?? activeInfo.cm_per_order ?? 0) >= 0
                          ? 'text-emerald-600'
                          : 'text-[#E11D48]'
                      }`}
                    >
                      {formatExactINR(activeInfo.night_cm_per_order ?? activeInfo.cm_per_order)}
                    </div>
                  </div>
                  {activeInfo.total_cm !== undefined && (
                    <div className="p-2.5 rounded-xl bg-white border border-[#EAE3F5] col-span-2 flex justify-between items-center">
                      <span className="text-[10px] text-[#6B5E80]">8-Week Total Night P&L</span>
                      <span className={`font-mono font-extrabold text-xs ${activeInfo.total_cm >= 0 ? 'text-emerald-600' : 'text-[#E11D48]'}`}>
                        {formatINR(activeInfo.total_cm)}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="p-4 rounded-2xl bg-[#FAF7FF] border border-[#DFD4F2] text-xs text-[#5E5273] space-y-2">
              <div className="font-bold text-[#1A0B2E] flex items-center gap-1.5">
                <Info className="w-4 h-4 text-[#5B0099]" /> Hover or Click Any City Hub
              </div>
              <p className="leading-relaxed">
                Each marker represents one of Zepto's 4 Night Owl city hubs (sized by night volume). Click a city to drill down into its dark stores and orders.
              </p>
            </div>
          )}

          {/* Legend */}
          <div className="p-3 rounded-2xl bg-[#FAF7FF] border border-[#EAE3F5] space-y-1.5 text-[11px]">
            <div className="font-bold text-[#1A0B2E]">Map Legend</div>
            {mode === 'profitability' ? (
              <div className="flex flex-wrap gap-3 text-[#4B3D63]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#FF3269]" /> Heavy Loss (&lt;-₹15)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#F59E0B]" /> Near Break-Even
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#00B259]" /> Profitable
                </span>
              </div>
            ) : (
              <div className="text-[#4B3D63]">Bubble radius scales with predicted 4-week night demand.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

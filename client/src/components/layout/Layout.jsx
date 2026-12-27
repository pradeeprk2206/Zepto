import React, { useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  ShieldCheck,
  ShoppingBag,
  IndianRupee,
  FlaskConical,
  Users,
  TrendingUp,
  Bot,
  HelpCircle,
  FileText,
  Database,
  Menu,
  X,
  Search,
  Bell,
  MapPin,
  Clock,
  ChevronLeft,
  ChevronRight,
  LogOut,
  Zap,
  Moon,
  Sun,
} from 'lucide-react';
import { formatTimestamp } from '../../utils/formatters';

const NAV_GROUPS = [
  {
    label: 'BUSINESS HEALTH',
    items: [
      { to: '/', label: 'Home Overview', icon: LayoutDashboard },
      { to: '/profitability', label: 'Night Profit & Loss', icon: IndianRupee },
      { to: '/orders', label: 'Orders & Demand', icon: ShoppingBag },
      { to: '/experiment', label: 'Free Delivery Test', icon: FlaskConical },
      { to: '/customers', label: 'Customer Habits', icon: Users },
    ],
  },
  {
    label: 'AI & REPORTS',
    items: [
      { to: '/ai-assistant', label: 'Ask Zippto AI', icon: Bot },
      { to: '/forecast', label: '4-Week Forecast', icon: TrendingUp },
      { to: '/questions', label: '12 Business Answers', icon: HelpCircle },
      { to: '/reports', label: 'CFO Memo & PDF', icon: FileText },
      { to: '/data-quality', label: 'Data Health Check', icon: ShieldCheck },
      { to: '/data-management', label: 'Upload Dataset', icon: Database },
    ],
  },
];

const CITIES = [
  { value: 'all', label: 'All Cities' },
  { value: 'Bengaluru', label: 'Bengaluru' },
  { value: 'Mumbai', label: 'Mumbai' },
  { value: 'Gurugram', label: 'Gurugram' },
  { value: 'Hyderabad', label: 'Hyderabad' },
];

const BANDS = [
  { value: 'all', label: 'All Hours', icon: Clock },
  { value: 'night', label: 'Night Owl (12–4 AM)', icon: Moon },
  { value: 'day', label: 'Daytime (4 AM–12 AM)', icon: Sun },
];

export default function Layout({
  children,
  filters,
  setFilters,
  lastRefresh,
  versionId,
  user,
  onOpenLogin,
  onLogout,
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [showNotif, setShowNotif] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const handleGlobalSearch = (e) => {
    e.preventDefault();
    if (!searchTerm.trim()) return;
    navigate(`/ai-assistant?q=${encodeURIComponent(searchTerm.trim())}`);
    setSearchTerm('');
  };

  return (
    <div className="min-h-screen bg-[#F6F4FA] text-[#1A0B2E] flex flex-col">
      {/* Authentic Real Zepto Purple Top Header */}
      <header className="sticky top-0 z-40 bg-gradient-to-r from-[#34005E] via-[#490082] to-[#5E00A6] text-white shadow-lg no-print">
        <div className="max-w-[1680px] mx-auto px-4 lg:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div
              onClick={() => navigate('/')}
              className="flex items-center gap-2.5 cursor-pointer shrink-0"
            >
              <span className="text-2xl font-extrabold tracking-tighter text-white lowercase leading-none">
                zepto
              </span>
              <span className="px-2 py-0.5 rounded-full bg-[#FF3269] text-[10px] font-extrabold uppercase tracking-wider text-white shadow-sm flex items-center gap-1">
                <Zap className="w-3 h-3 fill-white" /> Night Owl
              </span>
            </div>

            <div className="hidden md:flex items-center gap-2 pl-4 ml-2 border-l border-white/15">
              <MapPin className="w-4 h-4 text-[#FF3269] shrink-0" />
              <div className="leading-tight">
                <div className="text-[11px] font-bold text-white flex items-center gap-1">
                  Live Analytics · <span className="text-emerald-300">10-Min SLA Ready</span>
                </div>
                <div className="text-[10px] text-purple-200/80">
                  {filters.city === 'all' ? 'Bengaluru, Mumbai, Gurugram & Hyderabad' : `Focused on ${filters.city}`}
                </div>
              </div>
            </div>
          </div>

          <form onSubmit={handleGlobalSearch} className="hidden md:flex flex-1 max-w-md mx-2 relative">
            <Search className="w-4 h-4 text-[#6B5E80] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder='Search or ask AI: "Which city loses the most at night?"'
              className="w-full pl-10 pr-20 py-2 rounded-xl bg-white text-xs font-medium text-[#1A0B2E] placeholder-[#8A7CA3] shadow-sm focus:outline-none focus:ring-2 focus:ring-[#FF3269]"
            />
            <button
              type="submit"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 px-2.5 py-1 rounded-lg bg-[#FF3269] hover:bg-[#E02358] text-[10px] font-bold text-white transition"
            >
              Ask AI
            </button>
          </form>

          <div className="flex items-center gap-2.5">
            <div className="hidden xl:flex flex-col text-right text-[10px] text-purple-200/80 mr-1">
              <span>Refreshed {formatTimestamp(lastRefresh)}</span>
              <span className="font-mono text-emerald-300">Dataset {versionId || 'v-1.1'}</span>
            </div>

            <div className="relative">
              <button
                onClick={() => setShowNotif(!showNotif)}
                className="relative p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition"
                title="Quick Business Alerts"
              >
                <Bell className="w-4 h-4" />
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#FF3269] ring-2 ring-[#490082]" />
              </button>
              {showNotif && (
                <div className="absolute right-0 mt-2 w-80 bg-white border border-[#DFD4F2] rounded-2xl shadow-2xl p-4 z-50 space-y-2.5 text-[#1A0B2E]">
                  <div className="text-xs font-bold flex justify-between items-center">
                    <span>Business Alerts</span>
                    <button onClick={() => setShowNotif(false)} className="text-[#7B6E91] hover:text-[#1A0B2E]">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900">
                    <strong>Loss Alert:</strong> Hyderabad (-₹52.14/order) and Gurugram (-₹50.65/order) drive 84% of midnight cash burn.
                  </div>
                  <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                    <strong>Data Ready:</strong> All 316,981 delivered orders cleaned (UTC timestamps fixed & duplicates removed).
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={onOpenLogin}
                className="flex items-center gap-2 pl-2 pr-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 transition"
              >
                <div className="w-7 h-7 rounded-full bg-[#FF3269] text-white text-xs font-bold flex items-center justify-center">
                  {user?.avatar || 'AK'}
                </div>
                <div className="hidden sm:block text-left leading-tight">
                  <div className="text-xs font-bold text-white">{user?.name || 'Arvind Krishnan'}</div>
                  <div className="text-[10px] text-purple-200">{user?.role || 'CFO'}</div>
                </div>
              </button>
              {onLogout && localStorage.getItem('zippto_token') && (
                <button
                  onClick={onLogout}
                  title="Sign out"
                  className="p-2 rounded-xl bg-white/10 hover:bg-[#FF3269] text-white transition"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main Body */}
      <div className="flex-1 flex max-w-[1680px] w-full mx-auto">
        {mobileOpen && (
          <div
            className="fixed inset-0 bg-black/40 z-40 lg:hidden"
            onClick={() => setMobileOpen(false)}
          />
        )}

        <aside
          className={`fixed lg:sticky top-16 left-0 z-50 lg:z-20 h-[calc(100vh-4rem)] bg-white border-r border-[#EAE3F5] flex flex-col transition-all duration-200 no-print ${
            collapsed ? 'w-[74px]' : 'w-[244px]'
          } ${mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
        >
          <div className="px-3 pt-3 pb-1 flex items-center justify-between">
            {!collapsed && (
              <span className="text-[10px] font-bold uppercase tracking-widest text-[#8A7CA3] px-2">
                Navigation
              </span>
            )}
            <button
              onClick={() => setCollapsed(!collapsed)}
              className="hidden lg:flex p-1.5 rounded-lg text-[#7B6E91] hover:text-[#3B006A] hover:bg-[#F3EFFA] ml-auto"
              title={collapsed ? 'Expand menu' : 'Collapse menu'}
            >
              {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            </button>
            <button
              onClick={() => setMobileOpen(false)}
              className="lg:hidden p-1.5 rounded-lg text-[#7B6E91]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <nav className="flex-1 overflow-y-auto px-3 py-2 space-y-5">
            {NAV_GROUPS.map((group) => (
              <div key={group.label}>
                {!collapsed && (
                  <div className="px-2.5 mb-1.5 text-[10px] font-extrabold tracking-widest text-[#9486AD] uppercase">
                    {group.label}
                  </div>
                )}
                <div className="space-y-1">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        onClick={() => setMobileOpen(false)}
                        title={collapsed ? item.label : undefined}
                        className={({ isActive }) =>
                          `flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                            isActive
                              ? 'bg-[#FFF0F4] text-[#FF3269] border border-[#FFC7D6] shadow-sm'
                              : 'text-[#4B3D63] hover:text-[#3B006A] hover:bg-[#F5F0FC] border border-transparent'
                          }`
                        }
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        {!collapsed && <span className="truncate">{item.label}</span>}
                      </NavLink>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>

          {!collapsed && (
            <div className="m-3 p-3 rounded-2xl bg-gradient-to-br from-[#3B006A] to-[#5E00A6] text-white text-xs space-y-1.5">
              <div className="font-bold flex items-center gap-1.5">
                <Bot className="w-4 h-4 text-[#FF3269]" /> Need quick answers?
              </div>
              <p className="text-[11px] text-purple-100/85 leading-snug">
                Ask any business question in plain English and get verified SQL answers.
              </p>
              <button
                onClick={() => navigate('/ai-assistant')}
                className="w-full mt-1 py-1.5 rounded-lg bg-[#FF3269] hover:bg-[#E02358] text-[11px] font-bold text-white transition"
              >
                Open Zippto AI
              </button>
            </div>
          )}
        </aside>

        <div className="flex-1 flex flex-col min-w-0">
          {/* Zepto-style Interactive Pill Filter Bar */}
          <div className="bg-white/80 backdrop-blur-sm border-b border-[#EAE3F5] px-4 lg:px-6 py-3 flex flex-wrap items-center justify-between gap-3 no-print">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 bg-[#F3EFFA] p-1 rounded-xl">
                {CITIES.map((c) => (
                  <button
                    key={c.value}
                    onClick={() => setFilters({ ...filters, city: c.value })}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                      filters.city === c.value
                        ? 'bg-[#490082] text-white shadow-sm'
                        : 'text-[#5B4D70] hover:text-[#1A0B2E]'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 bg-[#F3EFFA] p-1 rounded-xl">
                {BANDS.map((b) => {
                  const BIcon = b.icon;
                  return (
                    <button
                      key={b.value}
                      onClick={() => setFilters({ ...filters, hourBand: b.value })}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition inline-flex items-center gap-1.5 ${
                        filters.hourBand === b.value
                          ? 'bg-[#FF3269] text-white shadow-sm'
                          : 'text-[#5B4D70] hover:text-[#1A0B2E]'
                      }`}
                    >
                      <BIcon className="w-3.5 h-3.5" />
                      {b.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={filters.experimentGroup || 'all'}
                onChange={(e) => setFilters({ ...filters, experimentGroup: e.target.value })}
                className="px-3 py-1.5 rounded-xl bg-white border border-[#DFD4F2] text-xs font-semibold text-[#1A0B2E] focus:outline-none focus:border-[#5B0099]"
              >
                <option value="all">All Experiment Groups</option>
                <option value="free_delivery">Free Delivery (Treatment)</option>
                <option value="control">Normal Delivery (Control)</option>
              </select>
              <select
                value={filters.week}
                onChange={(e) => setFilters({ ...filters, week: e.target.value })}
                className="px-3 py-1.5 rounded-xl bg-white border border-[#DFD4F2] text-xs font-semibold text-[#1A0B2E] focus:outline-none focus:border-[#5B0099]"
              >
                <option value="all">All 16 Weeks (Aug–Nov)</option>
                {Array.from({ length: 16 }).map((_, idx) => (
                  <option key={idx + 1} value={String(idx + 1)}>
                    Week {idx + 1} {idx + 1 >= 9 ? '· Night Active' : '· Pre-Launch'}
                  </option>
                ))}
              </select>
              {(filters.city !== 'all' ||
                filters.hourBand !== 'all' ||
                filters.week !== 'all' ||
                (filters.experimentGroup && filters.experimentGroup !== 'all')) && (
                <button
                  onClick={() =>
                    setFilters({ city: 'all', hourBand: 'all', week: 'all', experimentGroup: 'all' })
                  }
                  className="px-3 py-1.5 rounded-xl bg-[#FFF0F4] text-[#FF3269] text-xs font-bold hover:bg-[#FFE0E9] transition"
                >
                  Reset
                </button>
              )}
            </div>
          </div>

          <main className="flex-1 p-4 lg:p-6 space-y-6">{children}</main>
        </div>
      </div>
    </div>
  );
}

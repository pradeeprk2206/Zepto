import React, { useState } from 'react';
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { X, Lock } from 'lucide-react';
import Layout from './components/layout/Layout';
import ExecutiveOverview from './pages/ExecutiveOverview';
import DataQuality from './pages/DataQuality';
import OrderAnalytics from './pages/OrderAnalytics';
import Profitability from './pages/Profitability';
import ExperimentLab from './pages/ExperimentLab';
import CustomerIntelligence from './pages/CustomerIntelligence';
import Forecasting from './pages/Forecasting';
import AIDataAssistant from './pages/AIDataAssistant';
import BusinessQuestions from './pages/BusinessQuestions';
import Reports from './pages/Reports';
import DataManagement from './pages/DataManagement';
import api from './services/api';

function AnimatedRoutes({ filters, setFilters, onMeta }) {
  const location = useLocation();
  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={location.pathname}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -6 }}
        transition={{ duration: 0.16 }}
      >
        <Routes location={location}>
          <Route path="/" element={<ExecutiveOverview filters={filters} setFilters={setFilters} onMeta={onMeta} />} />
          <Route path="/data-quality" element={<DataQuality />} />
          <Route path="/orders" element={<OrderAnalytics filters={filters} setFilters={setFilters} />} />
          <Route path="/profitability" element={<Profitability filters={filters} />} />
          <Route path="/experiment" element={<ExperimentLab filters={filters} />} />
          <Route path="/customers" element={<CustomerIntelligence filters={filters} />} />
          <Route path="/forecast" element={<Forecasting filters={filters} />} />
          <Route path="/ai-assistant" element={<AIDataAssistant />} />
          <Route path="/questions" element={<BusinessQuestions />} />
          <Route path="/reports" element={<Reports />} />
          <Route path="/data-management" element={<DataManagement onRefreshMeta={onMeta} />} />
        </Routes>
      </motion.div>
    </AnimatePresence>
  );
}

export default function App() {
  const [filters, setFilters] = useState({
    city: 'all',
    hourBand: 'all',
    week: 'all',
    experimentGroup: 'all',
  });
  const [meta, setMeta] = useState({ lastRefresh: null, versionId: 'v-1.1' });
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('zippto_user')) || {
        name: 'Arvind Krishnan',
        email: 'cfo@zippto.in',
        role: 'CFO',
        avatar: 'AK',
      };
    } catch {
      return { name: 'Arvind Krishnan', email: 'cfo@zippto.in', role: 'CFO', avatar: 'AK' };
    }
  });
  const [showLogin, setShowLogin] = useState(false);
  const [email, setEmail] = useState('cfo@zippto.in');
  const [password, setPassword] = useState('zippto2026');
  const [authError, setAuthError] = useState(null);

  const handleLogin = async (e) => {
    e.preventDefault();
    setAuthError(null);
    try {
      const res = await api.post('/auth/login', { email, password });
      localStorage.setItem('zippto_token', res.data.token);
      localStorage.setItem('zippto_user', JSON.stringify(res.data.user));
      setUser(res.data.user);
      setShowLogin(false);
    } catch (err) {
      setAuthError(err.response?.data?.error || 'Login failed');
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('zippto_token');
    localStorage.removeItem('zippto_user');
    setUser({ name: 'Arvind Krishnan', email: 'cfo@zippto.in', role: 'CFO', avatar: 'AK' });
  };

  return (
    <BrowserRouter>
      <Layout
        filters={filters}
        setFilters={setFilters}
        lastRefresh={meta.lastRefresh}
        versionId={meta.versionId}
        user={user}
        onOpenLogin={() => setShowLogin(true)}
        onLogout={handleLogout}
      >
        <AnimatedRoutes filters={filters} setFilters={setFilters} onMeta={setMeta} />
      </Layout>

      {showLogin && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-[#DFD4F2] rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl text-[#1A0B2E]">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold">
                <Lock className="w-4 h-4 text-[#5B0099]" /> Switch Executive Role
              </div>
              <button onClick={() => setShowLogin(false)} className="text-[#7B6E91] hover:text-[#1A0B2E]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-[11px] text-[#5E5273] bg-[#F7F4FC] border border-[#E5DDF2] rounded-xl p-3 space-y-1">
              <div>Demo accounts (password: <span className="font-mono font-bold text-[#FF3269]">zippto2026</span>):</div>
              <div className="font-mono">cfo@zippto.in · growth@zippto.in · ops@zippto.in</div>
            </div>
            <form onSubmit={handleLogin} className="space-y-3">
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8FD] border border-[#DFD4F2] text-xs text-[#1A0B2E] focus:outline-none focus:border-[#5B0099]"
                placeholder="Email"
              />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8FD] border border-[#DFD4F2] text-xs text-[#1A0B2E] focus:outline-none focus:border-[#5B0099]"
                placeholder="Password"
              />
              {authError && <div className="text-xs font-semibold text-[#E11D48]">{authError}</div>}
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-[#FF3269] hover:bg-[#E02358] text-xs font-bold text-white shadow-sm transition"
              >
                Sign In
              </button>
            </form>
          </div>
        </div>
      )}
    </BrowserRouter>
  );
}

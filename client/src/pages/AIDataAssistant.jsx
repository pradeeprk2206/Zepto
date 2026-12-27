import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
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
} from 'recharts';
import { Bot, Send, Code2, Play, ShieldCheck, Sparkles } from 'lucide-react';
import api from '../services/api';
import { SectionCard, PageIntro, CHART_TOOLTIP_STYLE } from '../components/common/CommonUI';

const SUGGESTED_PROMPTS = [
  'Which city has the lowest night contribution margin?',
  'Compare night vs day on-time rate, AOV, and refund rate',
  'Show free delivery vs control experiment results',
  'Which dark stores are losing the most money at night?',
  'Show hourly contribution margin for night hours',
  'How many duplicate and UTC rows were cleaned?',
];

export default function AIDataAssistant() {
  const [searchParams] = useSearchParams();
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [sqlSandbox, setSqlSandbox] = useState(
    'SELECT city, COUNT(*) AS night_orders, ROUND(AVG(contribution_margin), 2) AS cm_per_order\nFROM orders_clean\nWHERE since_launch = 1 AND is_night = 1\nGROUP BY city\nORDER BY cm_per_order ASC'
  );
  const [sandboxResult, setSandboxResult] = useState(null);
  const [sandboxError, setSandboxError] = useState(null);
  const [activeTab, setActiveTab] = useState('chat');

  useEffect(() => {
    api
      .get('/ai/history')
      .then((res) => {
        if (res.data?.history?.length) {
          setMessages([...res.data.history].reverse());
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const q = searchParams.get('q');
    if (q) askQuestion(q);
  }, [searchParams]);

  const askQuestion = async (text) => {
    const prompt = (text ?? question).trim();
    if (!prompt || loading) return;
    setQuestion('');
    setLoading(true);
    try {
      const res = await api.post('/ai/ask', { question: prompt });
      setMessages((prev) => [...prev, res.data]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          question: prompt,
          answer: `Error querying analytical engine: ${err.response?.data?.error || err.message}`,
          rows: [],
          columns: [],
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const runSandboxSql = async () => {
    setSandboxError(null);
    try {
      const res = await api.post('/sql/query', { sql: sqlSandbox });
      setSandboxResult(res.data);
    } catch (err) {
      setSandboxError(err.response?.data?.error || err.message);
      setSandboxResult(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageIntro
        badge="Gen AI Data Assistant"
        title="Ask Zippto AI Anything in Plain English"
        description="Every question is translated into a validated read-only SQL query and executed directly against the verified database — zero guessed or hallucinated numbers."
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveTab('chat')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition ${
              activeTab === 'chat'
                ? 'bg-[#490082] text-white shadow-sm'
                : 'bg-white border border-[#DFD4F2] text-[#4B3D63] hover:text-[#1A0B2E]'
            }`}
          >
            <Bot className="w-3.5 h-3.5 inline mr-1.5" /> Ask in Plain English
          </button>
          <button
            onClick={() => setActiveTab('sql')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition ${
              activeTab === 'sql'
                ? 'bg-[#490082] text-white shadow-sm'
                : 'bg-white border border-[#DFD4F2] text-[#4B3D63] hover:text-[#1A0B2E]'
            }`}
          >
            <Code2 className="w-3.5 h-3.5 inline mr-1.5" /> Read-Only SQL Explorer
          </button>
        </div>
        <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl">
          <ShieldCheck className="w-4 h-4" />
          Read-Only SQL Guardrail Active · 100% Data-Backed
        </div>
      </div>

      {activeTab === 'chat' ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <SectionCard title="Try One of These Questions" subtitle="Click any prompt to run immediately" className="xl:col-span-4 h-fit">
            <div className="space-y-2">
              {SUGGESTED_PROMPTS.map((p) => (
                <button
                  key={p}
                  onClick={() => askQuestion(p)}
                  className="w-full text-left p-3 rounded-xl bg-[#FAF7FF] hover:bg-[#FFF0F4] border border-[#E5DDF2] hover:border-[#FF3269] text-xs font-semibold text-[#1A0B2E] transition flex items-start gap-2"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#FF3269] shrink-0 mt-0.5" />
                  <span>{p}</span>
                </button>
              ))}
            </div>
          </SectionCard>

          <SectionCard
            title="Zippto AI Analyst Chat"
            subtitle="Question → Validated SQL → Live Execution → Plain-English Answer + Chart"
            className="xl:col-span-8 flex flex-col"
          >
            <div className="space-y-5 max-h-[560px] overflow-y-auto pr-1 mb-4">
              {messages.length === 0 && (
                <div className="py-12 text-center text-xs text-[#6B5E80]">
                  Pick a suggested question on the left or type your own below!
                </div>
              )}

              {messages.map((m) => (
                <div key={m.id} className="space-y-3 border-b border-[#EAE3F5] pb-5">
                  <div className="flex justify-end">
                    <div className="bg-[#490082] text-white rounded-2xl rounded-tr-sm px-4 py-2.5 text-xs font-medium max-w-xl shadow-sm">
                      {m.question}
                    </div>
                  </div>
                  <div className="bg-[#FAF7FF] border border-[#E5DDF2] rounded-2xl p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-[#5B0099] flex items-center gap-1.5">
                        <Bot className="w-3.5 h-3.5 text-[#FF3269]" /> Zippto AI Analyst
                      </span>
                      <span className="text-[10px] font-mono text-[#6B5E80]">{m.row_count ?? 0} rows</span>
                    </div>
                    <p className="text-xs leading-relaxed text-[#1A0B2E] font-medium">{m.answer}</p>

                    {m.sql && (
                      <details className="bg-white border border-[#DFD4F2] rounded-xl p-2.5">
                        <summary className="text-[11px] font-mono font-bold text-[#5B0099] cursor-pointer">
                          View Executed SQL Query
                        </summary>
                        <pre className="mt-2 text-[11px] font-mono text-[#1A0B2E] overflow-x-auto whitespace-pre-wrap">
                          {m.sql}
                        </pre>
                      </details>
                    )}

                    {m.chart && m.rows?.length > 0 && (
                      <div className="h-52 pt-2">
                        <ResponsiveContainer width="100%" height="100%">
                          {m.chart.type === 'line' ? (
                            <LineChart data={m.rows}>
                              <CartesianGrid strokeDasharray="3 3" stroke="#EEE8F7" />
                              <XAxis dataKey={m.chart.xKey} stroke="#6B5E80" fontSize={10} />
                              <YAxis stroke="#6B5E80" fontSize={10} />
                              <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                              <Line type="monotone" dataKey={m.chart.yKey} stroke="#FF3269" strokeWidth={2.5} />
                            </LineChart>
                          ) : (
                            <BarChart data={m.rows}>
                              <CartesianGrid strokeDasharray="3 3" stroke="#EEE8F7" />
                              <XAxis dataKey={m.chart.xKey} stroke="#6B5E80" fontSize={10} />
                              <YAxis stroke="#6B5E80" fontSize={10} />
                              <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                              <Bar dataKey={m.chart.yKey} fill="#5B0099" radius={[6, 6, 0, 0]} />
                            </BarChart>
                          )}
                        </ResponsiveContainer>
                      </div>
                    )}

                    {m.rows?.length > 0 && (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-[11px]">
                          <thead>
                            <tr className="border-b border-[#EAE3F5] text-[#6B5E80]">
                              {m.columns.map((c) => (
                                <th key={c} className="py-1.5 px-2 font-mono">{c}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#F0EBF8]">
                            {m.rows.slice(0, 10).map((r, idx) => (
                              <tr key={idx}>
                                {m.columns.map((c) => (
                                  <td key={c} className="py-1.5 px-2 font-mono text-[#1A0B2E]">{String(r[c] ?? '—')}</td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                askQuestion();
              }}
              className="flex gap-2 pt-2 border-t border-[#EAE3F5]"
            >
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Type your question (e.g. Why is Hyderabad losing money at night?)..."
                className="flex-1 px-4 py-2.5 rounded-xl bg-[#FAF8FD] border border-[#DFD4F2] text-xs text-[#1A0B2E] placeholder-[#8A7CA3] focus:outline-none focus:border-[#5B0099]"
              />
              <button
                type="submit"
                disabled={loading}
                className="px-5 py-2.5 rounded-xl bg-[#FF3269] hover:bg-[#E02358] disabled:opacity-50 text-xs font-bold text-white flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" /> {loading ? 'Analyzing...' : 'Ask'}
              </button>
            </form>
          </SectionCard>
        </div>
      ) : (
        <SectionCard
          title="Read-Only Analytical SQL Explorer"
          subtitle="Run custom SELECT queries directly against orders_clean, store_nights, experiment_assignment, and customers"
          action={
            <button
              onClick={runSandboxSql}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-xs font-bold text-white flex items-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5" /> Run SQL
            </button>
          }
        >
          <textarea
            rows={5}
            value={sqlSandbox}
            onChange={(e) => setSqlSandbox(e.target.value)}
            className="w-full p-3.5 rounded-xl bg-[#FAF7FF] border border-[#DFD4F2] font-mono text-xs text-[#1A0B2E] focus:outline-none focus:border-[#5B0099]"
          />
          {sandboxError && (
            <div className="mt-3 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-[#E11D48]">
              Blocked: {sandboxError}
            </div>
          )}
          {sandboxResult && (
            <div className="mt-4 overflow-x-auto">
              <div className="text-[11px] font-semibold text-[#6B5E80] mb-2">Returned {sandboxResult.row_count} rows</div>
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#EAE3F5] text-[#6B5E80]">
                    {sandboxResult.columns.map((c) => (
                      <th key={c} className="py-2 px-2 font-mono">{c}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0EBF8]">
                  {sandboxResult.rows.map((r, i) => (
                    <tr key={i} className="hover:bg-[#FAF7FF]">
                      {sandboxResult.columns.map((c) => (
                        <td key={c} className="py-2 px-2 font-mono text-[#1A0B2E]">{String(r[c] ?? '—')}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>
      )}

      {/* M7: AI Judgment Section */}
      <SectionCard
        title="M7: AI Judgment — Where AI Helped, How We Checked It & Where AI Was Wrong"
        subtitle="Transparent engineering audit of AI usage inside Zippto Night Owl"
      >
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
          <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-2">
            <div className="font-extrabold text-emerald-800">1. Where AI Helped</div>
            <p className="text-[#1A0B2E] leading-relaxed">
              Accelerated exploratory SQL drafting for the 12 business questions, powered natural-language-to-SQL routing in this assistant, and helped structure the React/FastAPI analytics architecture and CFO memo narrative from verified metrics.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-[#FAF7FF] border border-[#DFD4F2] space-y-2">
            <div className="font-extrabold text-[#5B0099]">2. How We Verified Every AI Output</div>
            <p className="text-[#1A0B2E] leading-relaxed">
              Zero AI-invented numbers are allowed. Every query runs through a strict read-only <code className="font-mono">SELECT</code> validator against <code className="font-mono">zippto_analytics.db</code>, shows its exact SQL in the UI, and is cross-checked by automated assertions comparing SQL totals with independent Pandas/SciPy calculations (<code className="font-mono">316,981</code> delivered orders, <code className="font-mono">-₹21.52</code> night CM, <code className="font-mono">+14.85%</code> lift).
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-rose-50/80 border border-rose-200 space-y-2">
            <div className="font-extrabold text-[#E11D48]">3. One Place AI Was Wrong (Caught & Fixed)</div>
            <p className="text-[#1A0B2E] leading-relaxed">
              A naive AI-generated SQL query grouped <code className="font-mono">status = 'REFUNDED'</code> rows by their own <code className="font-mono">created_at</code> hour to compute Night vs Day refund rates. Inspection proved every refund row is stamped <strong>exactly +6.0 hours after</strong> its parent order — misclassifying <strong>2,946</strong> daytime refunds into midnight and <strong>1,357</strong> night refunds into daytime. We fixed this by stripping <code className="font-mono">-R</code> and joining refunds to their parent order's hour.
            </p>
          </div>
        </div>
      </SectionCard>
    </div>
  );
}

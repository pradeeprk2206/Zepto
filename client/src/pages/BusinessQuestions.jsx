import React, { useEffect, useState } from 'react';
import { Code2, CheckCircle2, ChevronDown, ChevronUp, Download } from 'lucide-react';
import api from '../services/api';
import { SectionCard, PageIntro, LoadingGrid, ErrorBanner, StatusBadge } from '../components/common/CommonUI';

export default function BusinessQuestions() {
  const [questions, setQuestions] = useState([]);
  const [openSql, setOpenSql] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/questions');
      setQuestions(res.data.questions || []);
    } catch (err) {
      setError(err.response?.data?.error || err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading) return <LoadingGrid rows={3} />;
  if (error) return <ErrorBanner message={error} onRetry={load} />;

  return (
    <div className="space-y-6">
      <PageIntro
        badge="M3 Challenge Deliverables"
        title="All 12 Business Questions — Live SQL & Verified Answers"
        description="Every question below runs a real SQL query against the cleaned database and shows the exact table output, SQL code, and plain-English business meaning."
      />

      <div className="flex justify-end">
        <a
          href="/api/reports/export/questions-csv"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FF3269] hover:bg-[#E02358] text-xs font-bold text-white shadow-sm"
        >
          <Download className="w-3.5 h-3.5" /> Download All 12 Answers (CSV)
        </a>
      </div>

      <div className="grid grid-cols-1 gap-5">
        {questions.map((q) => {
          const isSqlOpen = !!openSql[q.id];
          return (
            <SectionCard
              key={q.id}
              title={`Q${String(q.id).padStart(2, '0')}. ${q.title}`}
              subtitle={q.explanation}
              action={
                <div className="flex items-center gap-2">
                  <StatusBadge status={q.category} />
                  <button
                    onClick={() => setOpenSql({ ...openSql, [q.id]: !isSqlOpen })}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#F2E9FF] hover:bg-[#E5D4FC] text-xs font-bold text-[#5B0099]"
                  >
                    <Code2 className="w-3.5 h-3.5" />
                    {isSqlOpen ? 'Hide SQL' : 'View SQL'}
                    {isSqlOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>
                </div>
              }
            >
              {isSqlOpen && (
                <pre className="mb-4 p-3.5 rounded-2xl bg-[#FAF7FF] border border-[#DFD4F2] font-mono text-[11px] text-[#3B006A] overflow-x-auto">
                  {q.sql}
                </pre>
              )}

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#EAE3F5] text-[#6B5E80]">
                      {q.columns.map((col) => (
                        <th key={col} className="py-2 px-3 font-mono">{col}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0EBF8]">
                    {q.rows.map((row, idx) => (
                      <tr key={idx} className="hover:bg-[#FAF7FF]">
                        {q.columns.map((col) => (
                          <td key={col} className="py-2.5 px-3 font-mono font-bold text-[#1A0B2E]">
                            {typeof row[col] === 'number' ? row[col].toLocaleString('en-IN') : String(row[col] ?? '—')}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="mt-3 p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 flex items-start gap-2 text-xs text-[#1A0B2E]">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  <strong className="text-emerald-800">What This Means:</strong> {q.implication}
                </span>
              </div>
            </SectionCard>
          );
        })}
      </div>
    </div>
  );
}

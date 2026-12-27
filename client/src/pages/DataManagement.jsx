import React, { useEffect, useState } from 'react';
import { Upload, RefreshCw, Database, CheckCircle2, Clock } from 'lucide-react';
import api from '../services/api';
import { SectionCard, PageIntro, LoadingGrid, ErrorBanner, StatusBadge } from '../components/common/CommonUI';
import { formatNumber, formatTimestamp } from '../utils/formatters';

export default function DataManagement({ onRefreshMeta }) {
  const [datasets, setDatasets] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [activeAudit, setActiveAudit] = useState(null);
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/datasets');
      setDatasets(res.data.datasets || []);
      setJobs(res.data.jobs || []);
      setActiveAudit(res.data.activeAudit || null);
      if (res.data.activeAudit && onRefreshMeta) {
        onRefreshMeta({
          lastRefresh: res.data.activeAudit.processed_at,
          versionId: res.data.activeAudit.version_id,
        });
      }
    } catch (err) {
      setError(err.response?.data?.error || err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleUploadAndProcess = async (e) => {
    e.preventDefault();
    if (!file) return;
    setBusy(true);
    setMessage(null);
    try {
      const form = new FormData();
      form.append('dataset', file);
      const up = await api.post('/datasets/upload', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const dsId = up.data.dataset.id;
      setMessage('ZIP uploaded! Running Python cleaning & indexing...');
      await api.post(`/datasets/${dsId}/process`);
      setMessage('Dataset cleaned, validated, and activated across all 11 pages.');
      setFile(null);
      await load();
    } catch (err) {
      setMessage(`Error: ${err.response?.data?.error || err.message}`);
    } finally {
      setBusy(false);
    }
  };

  const handleReprocess = async (dsId) => {
    setBusy(true);
    setMessage('Re-running cleaning pipeline and regenerating analytical tables...');
    try {
      await api.post(`/datasets/${dsId}/process`);
      setMessage('Dataset reprocessed successfully.');
      await load();
    } catch (err) {
      setMessage(`Error: ${err.response?.data?.error || err.message}`);
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <LoadingGrid rows={2} />;
  if (error) return <ErrorBanner message={error} onRetry={load} />;

  return (
    <div className="space-y-6">
      <PageIntro
        badge="Dataset Management"
        title="Upload, Reprocess & Track Dataset Versions"
        description="Upload a new Zippto ZIP dataset anytime, inspect detected source files, re-run the M1 cleaning pipeline, and verify which dataset version produced your published reports."
      />

      <SectionCard
        title="Upload New Dataset ZIP"
        subtitle="Automatically extracts CSV/JSON files, cleans anomalies, and updates all dashboards"
      >
        <form onSubmit={handleUploadAndProcess} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <input
            type="file"
            accept=".zip"
            onChange={(e) => setFile(e.target.files?.[0] || null)}
            className="flex-1 text-xs text-[#4B3D63] file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-[#F2E9FF] file:text-[#5B0099] hover:file:bg-[#E5D4FC] bg-[#FAF7FF] border border-[#DFD4F2] rounded-xl p-1.5"
          />
          <button
            type="submit"
            disabled={!file || busy}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#FF3269] hover:bg-[#E02358] disabled:opacity-50 text-xs font-bold text-white shadow-sm"
          >
            <Upload className="w-4 h-4" /> {busy ? 'Processing...' : 'Upload & Process ZIP'}
          </button>
        </form>
        {message && (
          <div className="mt-3 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{message}</span>
          </div>
        )}
      </SectionCard>

      {activeAudit && (
        <SectionCard title="Active Dataset Details" subtitle="Currently powering all charts, SQL queries, and CFO memos">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <div className="p-3.5 rounded-2xl bg-[#FAF7FF] border border-[#E5DDF2]">
              <div className="text-[#6B5E80]">Active Version</div>
              <div className="font-mono font-extrabold text-[#5B0099] text-sm mt-1">{activeAudit.version_id}</div>
            </div>
            <div className="p-3.5 rounded-2xl bg-[#FAF7FF] border border-[#E5DDF2]">
              <div className="text-[#6B5E80]">Date Range (IST)</div>
              <div className="font-mono font-bold text-[#1A0B2E] text-sm mt-1">
                {activeAudit.date_range?.min_date_ist} → {activeAudit.date_range?.max_date_ist}
              </div>
            </div>
            <div className="p-3.5 rounded-2xl bg-[#FAF7FF] border border-[#E5DDF2]">
              <div className="text-[#6B5E80]">Raw → Clean Delivered</div>
              <div className="font-mono font-bold text-emerald-600 text-sm mt-1">
                {formatNumber(activeAudit.summary.raw_rows)} → {formatNumber(activeAudit.summary.cleaned_delivered_rows)}
              </div>
            </div>
            <div className="p-3.5 rounded-2xl bg-[#FAF7FF] border border-[#E5DDF2]">
              <div className="text-[#6B5E80]">Last Processed</div>
              <div className="font-semibold text-[#1A0B2E] text-sm mt-1">{formatTimestamp(activeAudit.processed_at)}</div>
            </div>
          </div>

          <div className="mt-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#6B5E80] mb-2">
              Detected Source Files ({activeAudit.source_files?.length || 0})
            </div>
            <div className="flex flex-wrap gap-2">
              {(activeAudit.source_files || []).map((f) => (
                <span key={f.filename} className="px-2.5 py-1 rounded-xl bg-[#FAF7FF] border border-[#E5DDF2] text-xs font-mono text-[#1A0B2E]">
                  {f.filename} ({(f.size_bytes / 1024).toFixed(1)} KB)
                </span>
              ))}
            </div>
          </div>
        </SectionCard>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <SectionCard title="Dataset Versions" subtitle="Upload history and manual reprocess">
          <div className="space-y-2.5">
            {datasets.map((ds) => (
              <div key={ds.id} className="p-3.5 rounded-2xl bg-[#FAF7FF] border border-[#E5DDF2] flex items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-bold text-[#1A0B2E] flex items-center gap-2">
                    <Database className="w-4 h-4 text-[#5B0099]" />
                    {ds.name}
                    <span className="font-mono text-[11px] font-bold text-[#FF3269]">{ds.version_id}</span>
                  </div>
                  <div className="text-[11px] text-[#6B5E80] mt-1">
                    Uploaded by {ds.uploaded_by} · {formatTimestamp(ds.uploaded_at)}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={ds.status} />
                  <button
                    onClick={() => handleReprocess(ds.id)}
                    disabled={busy}
                    className="p-2 rounded-xl bg-white border border-[#DFD4F2] hover:border-[#5B0099] text-[#5B0099]"
                    title="Reprocess dataset"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </SectionCard>

        <SectionCard title="Processing History" subtitle="Audit trail of pipeline runs">
          <div className="space-y-2.5">
            {jobs.map((j) => (
              <div key={j.id} className="p-3.5 rounded-2xl bg-[#FAF7FF] border border-[#E5DDF2] text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-[#5B0099]">{j.id} ({j.version_id})</span>
                  <StatusBadge status={j.status} />
                </div>
                {j.message && <p className="text-[#1A0B2E]">{j.message}</p>}
                <div className="text-[11px] text-[#6B5E80] flex items-center gap-1">
                  <Clock className="w-3 h-3" /> {formatTimestamp(j.completed_at || j.started_at)}
                </div>
              </div>
            ))}
          </div>
        </SectionCard>
      </div>
    </div>
  );
}

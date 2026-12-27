const express = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const bcrypt = require('bcryptjs');

const analytics = require('../services/analyticsClient');
const { getCollection, insertItem, updateItem, isMongoConnected } = require('../config/store');
const { signToken, optionalAuth } = require('../middleware/auth');

const router = express.Router();

const UPLOAD_DIR = path.join(__dirname, '..', 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => cb(null, `${Date.now()}-${file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_')}`),
});
const upload = multer({ storage, limits: { fileSize: 200 * 1024 * 1024 } });

// Health
router.get('/health', async (_req, res) => {
  let py = { status: 'unreachable' };
  try {
    const r = await analytics.get('/health', { timeout: 3000 });
    py = r.data;
  } catch (e) {
    py = { status: 'error', message: e.message };
  }
  res.json({
    server: 'ok',
    mongo: isMongoConnected() ? 'mongodb' : 'local_json_store',
    analytics_engine: py,
  });
});

// Auth
router.post('/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const users = await getCollection('users');
    const user = users.find((u) => u.email.toLowerCase() === String(email || '').toLowerCase());
    if (!user || !bcrypt.compareSync(String(password || ''), user.passwordHash)) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    const token = signToken(user);
    res.json({
      token,
      user: { id: user.id, name: user.name, email: user.email, role: user.role, avatar: user.avatar },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/auth/me', optionalAuth, (req, res) => {
  res.json({ user: req.user });
});

// Datasets & Processing
router.get('/datasets', optionalAuth, async (_req, res) => {
  try {
    const datasets = await getCollection('datasets');
    const jobs = await getCollection('processingJobs');
    let activeAudit = null;
    try {
      const r = await analytics.get('/data-quality');
      activeAudit = r.data;
    } catch (_e) {}
    res.json({ datasets, jobs, activeAudit });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/datasets/upload', optionalAuth, upload.single('dataset'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Please attach a ZIP dataset file.' });
    const id = `ds-${Date.now()}`;
    const version_id = `v-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${String(Date.now()).slice(-4)}`;
    const ds = {
      id,
      version_id,
      name: req.file.originalname,
      file_path: req.file.path,
      size_bytes: req.file.size,
      uploaded_by: req.user.name,
      uploaded_at: new Date().toISOString(),
      status: 'uploaded',
    };
    await insertItem('datasets', ds);
    res.json({ dataset: ds });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/datasets/:id/process', optionalAuth, async (req, res) => {
  try {
    const datasets = await getCollection('datasets');
    const ds = datasets.find((d) => d.id === req.params.id);
    if (!ds) return res.status(404).json({ error: 'Dataset not found' });

    const jobId = `job-${Date.now()}`;
    const startedAt = new Date().toISOString();
    await insertItem('processingJobs', {
      id: jobId,
      dataset_id: ds.id,
      version_id: ds.version_id,
      status: 'processing',
      started_at: startedAt,
    });
    await updateItem('datasets', 'id', ds.id, { status: 'processing' });

    const payload = {
      zip_path: ds.file_path || null,
      version_id: ds.version_id,
      dataset_name: ds.name,
    };
    const r = await analytics.post('/process', payload);
    const audit = r.data;

    await updateItem('datasets', 'id', ds.id, {
      status: 'processed',
      raw_rows: audit.summary.raw_rows,
      cleaned_rows: audit.summary.cleaned_delivered_rows,
      files_count: audit.summary.total_source_files,
      processed_at: audit.processed_at,
    });
    await updateItem('processingJobs', 'id', jobId, {
      status: 'completed',
      completed_at: new Date().toISOString(),
      message: `Cleaned ${audit.summary.cleaned_delivered_rows.toLocaleString()} delivered rows from ${audit.summary.raw_rows.toLocaleString()} raw rows.`,
    });

    res.json({ job_id: jobId, audit });
  } catch (err) {
    res.status(500).json({ error: err.response?.data?.detail || err.message });
  }
});

// Proxy analytical routes to Python FastAPI
router.get('/data-quality', async (_req, res) => {
  try {
    const r = await analytics.get('/data-quality');
    res.json(r.data);
  } catch (err) {
    res.status(err.response?.status || 500).json({ error: err.response?.data?.detail || err.message });
  }
});

router.get('/analytics/overview', async (req, res) => {
  try {
    const r = await analytics.get('/analytics/overview', { params: req.query });
    res.json(r.data);
  } catch (err) {
    res.status(err.response?.status || 500).json({ error: err.response?.data?.detail || err.message });
  }
});

router.get('/analytics/orders', async (req, res) => {
  try {
    const r = await analytics.get('/analytics/orders', { params: req.query });
    res.json(r.data);
  } catch (err) {
    res.status(err.response?.status || 500).json({ error: err.response?.data?.detail || err.message });
  }
});

router.get('/analytics/profitability', async (req, res) => {
  try {
    const r = await analytics.get('/analytics/profitability', { params: req.query });
    res.json(r.data);
  } catch (err) {
    res.status(err.response?.status || 500).json({ error: err.response?.data?.detail || err.message });
  }
});

router.get('/experiments/readout', async (req, res) => {
  try {
    const r = await analytics.get('/experiments/readout', { params: req.query });
    res.json(r.data);
  } catch (err) {
    res.status(err.response?.status || 500).json({ error: err.response?.data?.detail || err.message });
  }
});

router.get('/customers/insights', async (req, res) => {
  try {
    const r = await analytics.get('/customers/insights', { params: req.query });
    res.json(r.data);
  } catch (err) {
    res.status(err.response?.status || 500).json({ error: err.response?.data?.detail || err.message });
  }
});

router.get('/forecast', async (req, res) => {
  try {
    const r = await analytics.get('/forecast', { params: req.query });
    res.json(r.data);
  } catch (err) {
    res.status(err.response?.status || 500).json({ error: err.response?.data?.detail || err.message });
  }
});

router.get('/questions', async (_req, res) => {
  try {
    const r = await analytics.get('/questions');
    res.json(r.data);
  } catch (err) {
    res.status(err.response?.status || 500).json({ error: err.response?.data?.detail || err.message });
  }
});

// AI & Read-only SQL
router.post('/ai/ask', optionalAuth, async (req, res) => {
  try {
    const { question } = req.body;
    if (!question || !String(question).trim()) {
      return res.status(400).json({ error: 'Question is required' });
    }
    const r = await analytics.post('/ai/ask', { question });
    const entry = {
      id: `msg-${Date.now()}`,
      user: req.user.name,
      role: req.user.role,
      created_at: new Date().toISOString(),
      ...r.data,
    };
    await insertItem('conversations', entry);
    res.json(entry);
  } catch (err) {
    res.status(err.response?.status || 500).json({ error: err.response?.data?.detail || err.message });
  }
});

router.get('/ai/history', async (_req, res) => {
  try {
    const history = await getCollection('conversations');
    res.json({ history: history.slice(0, 30) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/sql/query', async (req, res) => {
  try {
    const r = await analytics.post('/sql/query', { sql: req.body.sql });
    res.json(r.data);
  } catch (err) {
    res.status(err.response?.status || 400).json({ error: err.response?.data?.detail || err.message });
  }
});

// Reports & CFO Memo
router.get('/reports/cfo-memo', async (_req, res) => {
  try {
    const r = await analytics.get('/reports/cfo-memo');
    res.json(r.data);
  } catch (err) {
    res.status(err.response?.status || 500).json({ error: err.response?.data?.detail || err.message });
  }
});

router.get('/reports', async (_req, res) => {
  try {
    const reports = await getCollection('reports');
    res.json({ reports });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/reports/generate', optionalAuth, async (req, res) => {
  try {
    const memo = (await analytics.get('/reports/cfo-memo')).data;
    const saved = {
      id: `rep-${Date.now()}`,
      title: req.body.title || `CFO Executive Memo (${memo.version_id})`,
      created_by: req.user.name,
      created_at: new Date().toISOString(),
      version_id: memo.version_id,
      headline_decision: memo.headline_decision,
      memo,
    };
    await insertItem('reports', saved);
    res.json(saved);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/reports/export/:type', async (req, res) => {
  try {
    const kind = req.params.type;
    if (kind === 'experiment-csv') {
      const data = (await analytics.get('/experiments/readout')).data;
      const lines = ['Metric,Scope,Treatment,Control,AbsoluteEffect,RelativeLiftPct,PValue,CI95Low,CI95High,Significant'];
      for (const c of data.comparisons) {
        lines.push(
          `"${c.metric}","${c.scope}",${c.treatment_value},${c.control_value},${c.absolute_effect},${c.relative_lift_pct},${c.p_value},${c.ci_95[0]},${c.ci_95[1]},${c.significant}`
        );
      }
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="zippto_experiment_results.csv"');
      return res.send(lines.join('\n'));
    }
    if (kind === 'questions-csv') {
      const data = (await analytics.get('/questions')).data;
      const lines = ['QuestionID,Category,Title,AnswerJSON,Implication'];
      for (const q of data.questions) {
        const ans = JSON.stringify(q.rows).replace(/"/g, '""');
        const imp = String(q.implication).replace(/"/g, '""');
        lines.push(`${q.id},"${q.category}","${q.title.replace(/"/g, '""')}","${ans}","${imp}"`);
      }
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="zippto_12_business_questions.csv"');
      return res.send(lines.join('\n'));
    }
    if (kind === 'data-quality-json') {
      const data = (await analytics.get('/data-quality')).data;
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Content-Disposition', 'attachment; filename="zippto_data_quality_audit.json"');
      return res.send(JSON.stringify(data, null, 2));
    }
    if (kind === 'full-report-pdf') {
      const pdfPath = path.join(__dirname, '..', '..', 'reports', 'Zippto_Night_Owl_Report.pdf');
      if (!fs.existsSync(pdfPath)) {
        return res.status(404).json({ error: 'PDF report not generated yet' });
      }
      return res.download(pdfPath, 'Zippto_Night_Owl_Report.pdf');
    }
    res.status(400).json({ error: 'Unknown export type' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;

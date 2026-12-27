const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const DATA_DIR = path.join(__dirname, '..', 'data');
const STORE_PATH = path.join(__dirname, 'data', 'app_store.json');

let useMongo = false;

const defaultSeed = () => {
  const passwordHash = bcrypt.hashSync('zippto2026', 10);
  return {
    users: [
      {
        id: 'u-cfo',
        name: 'Arvind Krishnan',
        email: 'cfo@zippto.in',
        role: 'CFO',
        passwordHash,
        avatar: 'AK',
      },
      {
        id: 'u-growth',
        name: 'Meera Nair',
        email: 'growth@zippto.in',
        role: 'Growth Manager',
        passwordHash,
        avatar: 'MN',
      },
      {
        id: 'u-ops',
        name: 'Rohan Deshmukh',
        email: 'ops@zippto.in',
        role: 'Operations Manager',
        passwordHash,
        avatar: 'RD',
      },
    ],
    datasets: [
      {
        id: 'ds-v11',
        version_id: 'v-1.1-baseline',
        name: 'zippto_night_owl_v1.1.zip',
        source: 'Pre-loaded Challenge Dataset (data/raw)',
        uploaded_by: 'Arvind Krishnan',
        uploaded_at: new Date().toISOString(),
        status: 'processed',
        raw_rows: 340249,
        cleaned_rows: 316981,
        files_count: 9,
      },
    ],
    processingJobs: [
      {
        id: 'job-init-1',
        dataset_id: 'ds-v11',
        version_id: 'v-1.1-baseline',
        status: 'completed',
        started_at: new Date().toISOString(),
        completed_at: new Date().toISOString(),
        message: 'Initial baseline dataset cleaned and indexed into analytical DB.',
      },
    ],
    conversations: [],
    reports: [],
    settings: {
      defaultCity: 'all',
      defaultHourBand: 'all',
      defaultWeek: 'all',
    },
  };
};

// Mongoose schemas when MONGODB_URI is configured
const userSchema = new mongoose.Schema({
  id: String,
  name: String,
  email: { type: String, unique: true },
  role: String,
  passwordHash: String,
  avatar: String,
});
const datasetSchema = new mongoose.Schema({}, { strict: false });
const jobSchema = new mongoose.Schema({}, { strict: false });
const convSchema = new mongoose.Schema({}, { strict: false });
const reportSchema = new mongoose.Schema({}, { strict: false });

const Models = {};

function ensureLocalStore() {
  fs.mkdirSync(path.dirname(STORE_PATH), { recursive: true });
  if (!fs.existsSync(STORE_PATH)) {
    fs.writeFileSync(STORE_PATH, JSON.stringify(defaultSeed(), null, 2), 'utf-8');
  }
}

function readLocalStore() {
  ensureLocalStore();
  return JSON.parse(fs.readFileSync(STORE_PATH, 'utf-8'));
}

function writeLocalStore(data) {
  ensureLocalStore();
  fs.writeFileSync(STORE_PATH, JSON.stringify(data, null, 2), 'utf-8');
}

async function initStore() {
  const uri = process.env.MONGODB_URI;
  if (uri) {
    try {
      await mongoose.connect(uri, { serverSelectionTimeoutMS: 3000 });
      Models.User = mongoose.models.User || mongoose.model('User', userSchema);
      Models.Dataset = mongoose.models.Dataset || mongoose.model('Dataset', datasetSchema);
      Models.Job = mongoose.models.Job || mongoose.model('ProcessingJob', jobSchema);
      Models.Conversation = mongoose.models.Conversation || mongoose.model('Conversation', convSchema);
      Models.Report = mongoose.models.Report || mongoose.model('Report', reportSchema);
      const count = await Models.User.countDocuments();
      if (count === 0) {
        const seed = defaultSeed();
        await Models.User.insertMany(seed.users);
        await Models.Dataset.insertMany(seed.datasets);
        await Models.Job.insertMany(seed.processingJobs);
      }
      useMongo = true;
      console.log('[Store] Connected to MongoDB');
      return;
    } catch (err) {
      console.warn('[Store] MongoDB unavailable, using local JSON store:', err.message);
    }
  }
  ensureLocalStore();
  console.log('[Store] Using local persisted JSON store (server/data/app_store.json)');
}

async function getCollection(name) {
  if (useMongo) {
    const map = {
      users: Models.User,
      datasets: Models.Dataset,
      processingJobs: Models.Job,
      conversations: Models.Conversation,
      reports: Models.Report,
    };
    return await map[name].find({}).lean();
  }
  return readLocalStore()[name] || [];
}

async function insertItem(name, item) {
  if (useMongo) {
    const map = {
      users: Models.User,
      datasets: Models.Dataset,
      processingJobs: Models.Job,
      conversations: Models.Conversation,
      reports: Models.Report,
    };
    await map[name].create(item);
    return item;
  }
  const store = readLocalStore();
  store[name] = store[name] || [];
  store[name].unshift(item);
  writeLocalStore(store);
  return item;
}

async function updateItem(name, idField, idVal, patch) {
  if (useMongo) {
    const map = {
      datasets: Models.Dataset,
      processingJobs: Models.Job,
    };
    await map[name].updateOne({ [idField]: idVal }, { $set: patch });
    return;
  }
  const store = readLocalStore();
  store[name] = (store[name] || []).map((row) =>
    row[idField] === idVal ? { ...row, ...patch } : row
  );
  writeLocalStore(store);
}

module.exports = {
  initStore,
  getCollection,
  insertItem,
  updateItem,
  isMongoConnected: () => useMongo,
  DATA_DIR,
};

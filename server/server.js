require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { initStore } = require('./config/store');
const apiRoutes = require('./routes/api');

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json({ limit: '10mb' }));

app.use('/api', apiRoutes);

app.use((err, _req, res, _next) => {
  console.error('[Server Error]', err);
  res.status(500).json({ error: err.message || 'Internal Server Error' });
});

initStore().then(() => {
  app.listen(PORT, () => {
    console.log(`[Zippto Server] Listening on http://localhost:${PORT}`);
  });
});

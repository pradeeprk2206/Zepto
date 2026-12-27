const axios = require('axios');

const ANALYTICS_URL = process.env.ANALYTICS_URL || 'http://127.0.0.1:8000';

const client = axios.create({
  baseURL: ANALYTICS_URL,
  timeout: 120000,
});

module.exports = client;

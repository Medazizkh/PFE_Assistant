import axios from 'axios';

const client = axios.create({
  baseURL: '/api',
  timeout: 130000,
});

export default client;

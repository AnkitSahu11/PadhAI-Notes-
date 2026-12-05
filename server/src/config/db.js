import dns from 'node:dns';
import mongoose from 'mongoose';
import { env } from './env.js';

function ensurePublicDnsForSrv() {
  if (!env.MONGODB_URI.startsWith('mongodb+srv://')) return;
  const servers = dns.getServers();
  const onlyLoopback =
    servers.length === 0 ||
    servers.every((addr) => addr === '127.0.0.1' || addr === '::1');

  if (onlyLoopback) {
    dns.setServers(['8.8.8.8', '1.1.1.1']);
  }
}

export async function connectDatabase() {
  ensurePublicDnsForSrv();
  mongoose.set('strictQuery', true);
  await mongoose.connect(env.MONGODB_URI);
  return mongoose.connection;
}

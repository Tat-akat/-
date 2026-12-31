#!/usr/bin/env node
// 春运购票省钱工具 —— 本地服务：静态页面 + 数据源代理（12306 火车 / 同程机票 / 汽车票多平台）
// 用法：node server.js   （可用 PORT / HOST 环境变量改端口与监听地址）
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchTrains } from './src/trains.js';
import { fetchFlights } from './src/flights.js';
import { fetchBus, listBusSources } from './src/bus.js';
import { loadStations, searchStations } from './src/stations.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, 'public');
const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || '127.0.0.1';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

async function handleApi(res, url) {
  const q = url.searchParams;
  const p = url.pathname;
  if (p === '/api/health') return sendJson(res, 200, { ok: true, time: new Date().toISOString() });
  if (p === '/api/stations') {
    const st = await loadStations(false);
    return sendJson(res, 200, {
      total: Object.keys(st.byName).length,
      fetchedAt: st.fetchedAt,
      items: searchStations(st, q.get('q') || '', Number(q.get('limit') || 20))
    });
  }
  if (p === '/api/trains') {
    return sendJson(res, 200, await fetchTrains({ from: q.get('from'), to: q.get('to'), date: q.get('date'), expand: q.get('expand') === '1' }));
  }
  if (p === '/api/flights') {
    return sendJson(res, 200, await fetchFlights({ from: q.get('from'), to: q.get('to'), date: q.get('date') }));
  }
  if (p === '/api/bus') {
    return sendJson(res, 200, await fetchBus({ from: q.get('from'), to: q.get('to'), date: q.get('date') }));
  }
  if (p === '/api/bus-sources') return sendJson(res, 200, { sources: listBusSources() });
  return sendJson(res, 404, { error: '未知接口：' + p });
}

function serveStatic(res, url) {
  let rel = decodeURIComponent(url.pathname);
  if (rel === '/') rel = '/index.html';
  const file = path.join(PUBLIC, path.normalize(rel).replace(/^[/\\]+/, ''));
  if (!file.startsWith(PUBLIC)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('forbidden');
  }
  fs.readFile(file, (err, buf) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('not found');
    }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-cache'
    });
    res.end(buf);
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://' + (req.headers.host || 'localhost'));
    if (req.method === 'OPTIONS') {
      res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET,OPTIONS' });
      return res.end();
    }
    if (url.pathname.startsWith('/api/')) return await handleApi(res, url);
    return serveStatic(res, url);
  } catch (e) {
    return sendJson(res, 400, { error: e.message });
  }
});

server.listen(PORT, HOST, () => {
  // 先打印纯 ASCII 的地址，避免中文控制台代码页把关键信息显示成乱码
  console.log('Server: http://' + HOST + ':' + PORT + '/');
  console.log('春运购票省钱工具 已启动。接口：/api/trains  /api/flights  /api/bus  /api/bus-sources  /api/stations  /api/health');
});

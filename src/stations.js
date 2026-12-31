// 12306 站名表：站名 <-> 电报码 <-> 城市，带本地缓存（7 天）
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const STATION_URL = 'https://kyfw.12306.cn/otn/resources/js/framework/station_name.js';
const CACHE_DIR = path.join(os.tmpdir(), 'chunyun-ticket-saver');
const CACHE_FILE = path.join(CACHE_DIR, 'stations.json');
const TTL_MS = 7 * 24 * 3600 * 1000;

let memory = null;

export async function loadStations(force) {
  if (memory && !force) return memory;
  if (!force && fs.existsSync(CACHE_FILE)) {
    try {
      const st = fs.statSync(CACHE_FILE);
      if (Date.now() - st.mtimeMs < TTL_MS) {
        memory = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'));
        return memory;
      }
    } catch (e) { /* 缓存损坏则重取 */ }
  }
  const res = await fetch(STATION_URL, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(25000) });
  const text = await res.text();
  const q1 = text.indexOf("'"), q2 = text.lastIndexOf("'");
  if (q1 < 0 || q2 <= q1) throw new Error('站名表解析失败');
  const byName = {}, byCode = {}, stationsByCity = {};
  for (const entry of text.slice(q1 + 1, q2).split('@')) {
    if (!entry) continue;
    const f = entry.split('|');
    if (f.length < 8) continue;
    const name = f[1], code = f[2], city = f[7] || f[6] || name;
    if (!name || !code) continue;
    byName[name] = code;
    byCode[code] = { name, city };
    if (!stationsByCity[city]) stationsByCity[city] = [];
    stationsByCity[city].push(name);
  }
  memory = { byName, byCode, stationsByCity, fetchedAt: new Date().toISOString() };
  try {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
    fs.writeFileSync(CACHE_FILE, JSON.stringify(memory), 'utf8');
  } catch (e) { /* 缓存写失败不影响使用 */ }
  return memory;
}

// 站名 -> [电报码]；城市名 -> 该城市全部站（expand=true 时逐站查）
export function resolveTargets(arg, st, expand) {
  const key = String(arg || '').trim();
  const isStation = !!st.byName[key];
  const cityList = st.stationsByCity[key];
  if (!isStation && !(cityList && cityList.length)) {
    const near = Object.keys(st.byName).filter((n) => n.includes(key) || key.includes(n)).slice(0, 10);
    throw new Error('无法解析 "' + key + '"。相近站名：' + (near.join('、') || '无'));
  }
  if (isStation && !(expand && cityList)) return { codes: [st.byName[key]], label: key };
  return { codes: cityList.map((n) => st.byName[n]).filter(Boolean), label: key + '(逐站)' };
}

export function searchStations(st, q, limit) {
  const key = String(q || '').trim();
  const out = [];
  const push = (name) => {
    if (out.length >= (limit || 20)) return;
    const code = st.byName[name];
    if (code) out.push({ name, code, city: st.byCode[code].city });
  };
  if (!key) {
    Object.keys(st.byName).slice(0, limit || 20).forEach(push);
    return out;
  }
  Object.keys(st.byName).filter((n) => n.includes(key)).forEach(push);
  Object.keys(st.stationsByCity).filter((c) => c.includes(key)).forEach((c) => {
    (st.stationsByCity[c] || []).forEach(push);
  });
  return out;
}

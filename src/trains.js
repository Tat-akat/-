// 12306 公开余票接口 -> 归一化 leg（字段见 README 的 leg 说明）
import { loadStations, resolveTargets } from './stations.js';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const INIT_URL = 'https://kyfw.12306.cn/otn/leftTicket/init?linktypeid=dc';
const QUERY_URL = 'https://kyfw.12306.cn/otn/leftTicket/query';

const SEAT = {
  '1': ['硬座', 'hardSeat'],
  '2': ['软座', 'softSeat'],
  '3': ['硬卧', 'hardSleeper'],
  '4': ['软卧', 'softSleeper'],
  '6': ['高级软卧', 'highSoftSleeper'],
  '9': ['商务座', 'business'],
  'M': ['一等座', 'firstClass'],
  'O': ['二等座', 'secondClass'],
  'P': ['特等座', 'premiumClass'],
  'W': ['无座', 'standing'],
  'D': ['优选一等座', 'preferredFirst'],
  'F': ['动卧', 'dynamicSleeper'],
  'J': ['高级动卧', 'dynamicSleeper'],
  'I': ['一等卧', 'dynamicSleeper'],
  'A': ['其他席别', 'other']
};
const BERTH = { '1': '下', '2': '中', '3': '上' };
const SLEEPER_KINDS = ['hardSleeper', 'softSleeper', 'highSoftSleeper', 'dynamicSleeper'];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pad2 = (n) => String(n).padStart(2, '0');
export function isoLocal(d) {
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + 'T' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
}
function parseDuration(s) {
  const p = String(s || '0:00').split(':');
  return (parseInt(p[0], 10) || 0) * 60 + (parseInt(p[1], 10) || 0);
}

// 车程落在 23:00-06:00 窗口内的分钟数。i 从 -1 起算，覆盖"前一日 23:00 到当日 06:00"。
export function overnightMinutes(depMs, arrMs) {
  let total = 0;
  const d = new Date(depMs);
  const y = d.getFullYear(), mo = d.getMonth(), da = d.getDate();
  for (let i = -1; i < 12; i++) {
    const wStart = new Date(y, mo, da + i, 23, 0, 0, 0).getTime();
    const wEnd = new Date(y, mo, da + i + 1, 6, 0, 0, 0).getTime();
    const s = Math.max(depMs, wStart);
    const e = Math.min(arrMs, wEnd);
    if (e > s) total += (e - s) / 60000;
    if (wStart > arrMs) break;
  }
  return Math.round(total);
}

let session = null;
async function getSession() {
  if (session && Date.now() - session.at < 10 * 60 * 1000) return session;
  const res = await fetch(INIT_URL, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(25000) });
  const raw = res.headers.getSetCookie ? res.headers.getSetCookie() : [res.headers.get('set-cookie')].filter(Boolean);
  const cookie = raw.map((c) => c.split(';')[0]).filter(Boolean).join('; ');
  if (!cookie) throw new Error('未取得 12306 会话 Cookie');
  session = { cookie, at: Date.now() };
  return session;
}

async function queryTrains(date, fromCode, toCode) {
  const url = QUERY_URL + '?leftTicketDTO.train_date=' + date + '&leftTicketDTO.from_station=' + fromCode +
    '&leftTicketDTO.to_station=' + toCode + '&purpose_codes=ADULT';
  let lastErr = null;
  for (let attempt = 1; attempt <= 5; attempt++) {
    try {
      const sess = await getSession();
      const res = await fetch(url, {
        headers: {
          'User-Agent': UA,
          Cookie: sess.cookie,
          Referer: INIT_URL,
          'X-Requested-With': 'XMLHttpRequest',
          Accept: 'application/json, text/javascript, */*; q=0.01'
        },
        signal: AbortSignal.timeout(20000)
      });
      const text = await res.text();
      const i = text.indexOf('{');
      if (i < 0) throw new Error('非 JSON 响应：' + text.slice(0, 60).replace(/\s+/g, ' '));
      const j = JSON.parse(text.slice(i));
      if (j.status === false) throw new Error('12306 返回错误：' + (j.errorMsg || j.message || 'unknown'));
      const data = j.data || {};
      const rows = Array.isArray(data) ? data : (data.result || []);
      const map = (data && data.map) || j.map || {};
      return { rows, map };
    } catch (e) {
      lastErr = e;
      session = null;
      await sleep(700 * attempt);
    }
  }
  throw lastErr;
}

// yp_info：每 10 字符 = 席别码(1) + 票价(0.1 元, 5 位) + 余票(4 位)
// f[53]：每 7 字符 = 席别码(1) + 铺位码(1=下 2=中 3=上) + 票价(0.1 元, 5 位)
// 同一席别码第二次出现是"无座"等重复项，票价与原席别相同，不参与最低价计算，忽略。
function parseSeats(yp, f53) {
  const seats = new Map();
  for (let i = 0; i + 10 <= yp.length; i += 10) {
    const seg = yp.slice(i, i + 10);
    const code = seg[0];
    if (seats.has(code)) continue;
    const price = parseInt(seg.slice(1, 6), 10) / 10;
    const leftRaw = seg.slice(6, 10);
    const left = /^\d{4}$/.test(leftRaw) ? parseInt(leftRaw, 10) : null;
    seats.set(code, { price, left });
  }
  const berths = new Map();
  for (let i = 0; i + 7 <= f53.length; i += 7) {
    const seg = f53.slice(i, i + 7);
    berths.set(seg[0] + seg[1], parseInt(seg.slice(2, 7), 10) / 10);
  }
  return { seats, berths };
}

function buildClasses(seats, berths) {
  const classes = [];
  for (const [code, info] of seats.entries()) {
    const meta = SEAT[code] || ['席别' + code, 'other'];
    const [name, kind] = meta;
    const bookable = info.left === null ? true : info.left > 0;
    if (SLEEPER_KINDS.includes(kind)) {
      const list = ['3', '2', '1'].filter((b) => berths.has(code + b)).map((b) => ({ berth: BERTH[b], price: berths.get(code + b) }));
      if (list.length) {
        for (const bp of list) {
          classes.push({ name: name + bp.berth, kind, berth: bp.berth, price: bp.price, left: info.left, bookable });
        }
        continue;
      }
    }
    classes.push({ name, kind, price: info.price, left: info.left, bookable });
  }
  return classes;
}

function parseRow(row, dateStr, map, st) {
  const f = row.split('|');
  const code = f[3];
  const fromCode = f[6], toCode = f[7];
  const nameOf = (tc) => (map && map[tc]) || (st.byCode[tc] && st.byCode[tc].name) || tc;
  const cityOf = (tc) => (st.byCode[tc] && st.byCode[tc].city) || null;
  const from = nameOf(fromCode), to = nameOf(toCode);
  const dep = new Date(dateStr + 'T' + f[8] + ':00');
  const durationMin = parseDuration(f[10]);
  const arr = new Date(dep.getTime() + durationMin * 60000);
  const { seats, berths } = parseSeats(f[39] || '', f[53] || '');
  const classes = buildClasses(seats, berths);
  const notes = [];
  if (!classes.length) notes.push('无可售席别');
  if (!seats.has('1')) notes.push('无硬座票价，硬卧学生价无法计算');
  return {
    mode: 'train',
    source: '12306',
    code,
    from,
    fromCity: cityOf(fromCode) || from,
    to,
    toCity: cityOf(toCode) || to,
    dep: isoLocal(dep),
    arr: isoLocal(arr),
    durationMin,
    overnightMin: overnightMinutes(dep.getTime(), arr.getTime()),
    hardSeatFull: seats.has('1') ? seats.get('1').price : null,
    classes,
    notes
  };
}

export async function fetchTrains(opts) {
  const { from, to, date, expand } = opts;
  if (!from || !to || !date) throw new Error('缺少 from / to / date');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date))) throw new Error('date 需为 YYYY-MM-DD');
  const st = await loadStations(false);
  const fromT = resolveTargets(from, st, !!expand);
  const toT = resolveTargets(to, st, !!expand);
  const legs = [], warnings = [];
  for (const fc of fromT.codes) {
    for (const tc of toT.codes) {
      if (fc === tc) continue;
      try {
        const { rows, map } = await queryTrains(date, fc, tc);
        for (const r of rows) legs.push(parseRow(r, date, map, st));
      } catch (e) {
        warnings.push(fc + '->' + tc + '：' + e.message);
      }
    }
  }
  const seen = new Set();
  const uniq = legs.filter((l) => {
    const k = l.code + '|' + l.from + '|' + l.to + '|' + l.dep;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  uniq.sort((a, b) => a.dep.localeCompare(b.dep));
  return {
    meta: { source: '12306', queriedAt: new Date().toISOString(), date, from: fromT.label, to: toT.label, warnings },
    legs: uniq
  };
}

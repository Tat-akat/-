// 汽车票适配器共用：请求、里程解析、leg 构造
// 时间工具复用 trains.js 已导出的实现，避免重复一份。
import { overnightMinutes, isoLocal } from '../trains.js';

export const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
export const AVG_SPEED_KMH = 55;

export async function request(url, init) {
  const opts = Object.assign({ signal: AbortSignal.timeout(30000) }, init || {});
  opts.headers = Object.assign({ 'User-Agent': UA, Accept: 'application/json, text/plain, */*' }, (init && init.headers) || {});
  const res = await fetch(url, opts);
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return res;
}

export function parseKm(text) {
  const m = /(\d+(?:\.\d+)?)\s*(?:公里|km|KM)/.exec(String(text || ''));
  return m ? Number(m[1]) : 0;
}

export function estimateMinutes(km) {
  return km > 0 ? Math.max(30, Math.round(km / AVG_SPEED_KMH * 60)) : 0;
}

// o: { id, name, from, to, fromStation, toStation, dep, durationMin, estimated, price, fee, left, bookable, seat, extraNotes }
export function makeBusLeg(o) {
  const dep = o.dep instanceof Date ? o.dep : new Date(o.dep);
  if (isNaN(dep.getTime())) return null;
  const price = Number(o.price);
  if (!isFinite(price) || price <= 0) return null;
  const durationMin = o.durationMin > 0 ? Math.round(o.durationMin) : 0;
  const arr = new Date(dep.getTime() + durationMin * 60000);
  const left = (o.left === null || o.left === undefined || o.left === '') ? null : Number(o.left);
  const notes = ['票价为平台展示价，汽车票没有学生票'];
  if (o.fee) notes.push('另加平台服务费 ' + o.fee + ' 元（已计入合计）');
  if (durationMin === 0) notes.push('接口未提供到达时间：换乘可行性与过夜判定未校验');
  else if (o.estimated) notes.push('到达时间按里程估算（约 ' + AVG_SPEED_KMH + ' km/h），实际以站方为准');
  (o.extraNotes || []).forEach((n) => { notes.push(n); });
  return {
    mode: 'bus',
    source: o.id,
    code: (o.fromStation || o.name || '汽车') + ' ' + isoLocal(dep).slice(11),
    from: o.fromStation || o.from,
    fromCity: o.from,
    to: o.toStation || o.to,
    toCity: o.to,
    dep: isoLocal(dep),
    arr: isoLocal(arr),
    durationMin,
    overnightMin: durationMin > 0 ? overnightMinutes(dep.getTime(), arr.getTime()) : 0,
    arrivalUnknown: durationMin === 0,
    hardSeatFull: null,
    fees: o.fee ? Number(o.fee) : null,
    classes: [{
      name: o.seat || '普通座',
      kind: 'other',
      price,
      left,
      bookable: o.bookable === false ? false : (left === null ? true : left > 0)
    }],
    notes
  };
}

export function needOpts(opts) {
  const from = String(opts.from || '').trim();
  const to = String(opts.to || '').trim();
  const date = String(opts.date || '').trim();
  if (!from || !to || !date) throw new Error('缺少 from / to / date');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('date 需为 YYYY-MM-DD');
  return { from, to, date };
}

export function sortLegs(legs) {
  legs.sort((a, b) => a.dep.localeCompare(b.dep));
  return legs;
}

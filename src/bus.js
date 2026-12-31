// 汽车票：按登记表逐个来源尝试，汇总 leg 并报告每个来源的状态
import { BUS_SOURCES } from './bus-sources.js';

export function listBusSources() {
  return BUS_SOURCES.map((s) => ({
    id: s.id,
    name: s.name,
    type: s.type,
    region: s.region || '',
    site: s.site,
    status: s.status,
    adapter: !!s.fetch,
    note: s.note || ''
  }));
}

export async function fetchBus(opts) {
  const { from, to, date } = opts;
  if (!from || !to || !date) throw new Error('缺少 from / to / date');
  const legs = [], sources = [];
  for (const src of BUS_SOURCES) {
    if (!src.fetch) {
      sources.push({ id: src.id, name: src.name, status: src.status, count: 0, note: src.note || '' });
      continue;
    }
    const t0 = Date.now();
    try {
      const out = await src.fetch({ from, to, date });
      const arr = Array.isArray(out) ? out : (out && out.legs) || [];
      for (const l of arr) {
        l.source = l.source || src.id;
        legs.push(l);
      }
      sources.push({ id: src.id, name: src.name, status: 'ok', count: arr.length, ms: Date.now() - t0, note: (out && out.note) || '' });
    } catch (e) {
      sources.push({ id: src.id, name: src.name, status: 'error', count: 0, error: e.message });
    }
  }
  const warnings = sources.filter((s) => s.status !== 'ok').map((s) => s.name + '：' + (s.error || s.status));
  return { meta: { source: 'bus', queriedAt: new Date().toISOString(), date, from, to, warnings }, legs, sources };
}

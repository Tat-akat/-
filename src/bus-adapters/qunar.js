// 去哪儿汽车票：POST /api/search/s2s.json，表单字段 from / to / format=json / date=YYYYMMDD。
// 返回 dataInfo（对象，键为班次标识），值里含 dt（发车时间）、from / to（车站）、prices.pr（全价）、
// servicePrice（服务费）、tickets（余票，含义不明）。接口不返回到达时间与里程。
import { request, makeBusLeg, needOpts, sortLegs } from './common.js';

const URL = 'https://bus.qunar.com/api/search/s2s.json';

export function makeQunarAdapter(src) {
  return async function fetchQunar(opts) {
    const { from, to, date } = needOpts(opts);
    const form = 'from=' + encodeURIComponent(from) + '&to=' + encodeURIComponent(to) +
      '&format=json&date=' + encodeURIComponent(date.replace(/-/g, ''));
    const res = await request(URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Origin: 'https://bus.qunar.com',
        Referer: 'https://bus.qunar.com/route/list.html'
      },
      body: form
    });
    const j = await res.json();
    if (j && j.error) return { legs: [], note: '接口返回：' + j.error };
    const info = (j && j.dataInfo) || {};
    const items = Object.keys(info).map((k) => info[k]);
    const legs = [];
    for (const s of items) {
      const hm = String(s.dt || '').slice(0, 5);
      if (!/^\d{2}:\d{2}$/.test(hm)) continue;
      const price = s.prices && s.prices.pr != null ? s.prices.pr : null;
      const tickets = Number(s.tickets);
      const leg = makeBusLeg({
        id: src.id, name: src.name, from, to,
        fromStation: s.from, toStation: s.to,
        dep: date + 'T' + hm + ':00',
        durationMin: Number(s.dur) > 0 ? Number(s.dur) : 0,
        price, fee: s.servicePrice,
        left: tickets > 0 ? tickets : null,
        extraNotes: tickets === 0 ? ['余票字段为 0，含义不明，按余票未知处理'] : []
      });
      if (leg) legs.push(leg);
    }
    return { legs: sortLegs(legs), note: items.length ? '' : '接口返回无班次' };
  };
}

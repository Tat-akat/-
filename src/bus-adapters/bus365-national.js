// 出行365 / 中国公路客票网（bus365 全国站）：三段式
//   1) GET {base}/departure0?word=<出发城市>            -> [{ id, findname, netname, netaddress, departtype }]
//   2) GET {base}/schedule/reachstations/0?word=<到达城市>&cityid=&netname=&netaddress=&departtype=
//                                                        -> { data: [{ cityid, cityname, destinationtype }] }
//   3) GET {base}/schedulequery0?departid=&departname=&destination=&departdate=&netname=&netaddress=
//          &departtype=&destinationid=&destinationtype=&showType=2
//                                                        -> { schedules: [{ busshortname, departtime, fullprice,
//                                                            discountprice, residualnumber, endstationname, rundistance, runtime }] }
import { request, estimateMinutes, makeBusLeg, needOpts, sortLegs } from './common.js';

export function makeBus365NationalAdapter(src) {
  return async function fetchBus365National(opts) {
    const { from, to, date } = needOpts(opts);
    const base = src.base.replace(/\/+$/, '');
    const r1 = await request(base + '/departure0?word=' + encodeURIComponent(from));
    let cities = [];
    try { cities = JSON.parse(await r1.text()); } catch (e) { throw new Error('出发城市解析失败'); }
    if (!Array.isArray(cities) || !cities.length) throw new Error('未找到出发城市：' + from);
    const city = cities[0];
    const r2 = await request(base + '/schedule/reachstations/0?word=' + encodeURIComponent(to) +
      '&cityid=' + encodeURIComponent(city.id) + '&netname=' + encodeURIComponent(city.netname || '') +
      '&netaddress=' + encodeURIComponent(city.netaddress || '') + '&departtype=' + encodeURIComponent(city.departtype || 1));
    let reach = null;
    try {
      const j2 = JSON.parse(await r2.text());
      const arr = j2.data || j2;
      reach = Array.isArray(arr) ? arr[0] : null;
    } catch (e) { throw new Error('到达城市解析失败'); }
    if (!reach) throw new Error('未找到到达城市：' + to);
    const url = base + '/schedulequery0?departid=' + encodeURIComponent(city.id) +
      '&departname=' + encodeURIComponent(city.findname || from) +
      '&destination=' + encodeURIComponent(reach.cityname || reach.name || to) +
      '&departdate=' + encodeURIComponent(date) +
      '&netname=' + encodeURIComponent(city.netname || '') +
      '&netaddress=' + encodeURIComponent(city.netaddress || '') +
      '&departtype=' + encodeURIComponent(city.departtype || 1) +
      '&destinationid=' + encodeURIComponent(reach.cityid || reach.citycode || '') +
      '&destinationtype=' + encodeURIComponent(reach.destinationtype || 1) + '&showType=2';
    const r3 = await request(url, { headers: { 'X-Requested-With': 'XMLHttpRequest', Referer: base + '/schedulequery' } });
    const text = await r3.text();
    let j3 = null;
    try { j3 = JSON.parse(text); } catch (e) { throw new Error('班次接口返回非 JSON（可能是结果页 HTML），该来源暂不可用'); }
    const schedules = j3.schedules || (j3.data && j3.data.schedules) || [];
    const legs = [];
    for (const s of schedules) {
      const depHM = String(s.departtime || s.starttime || '').slice(0, 5);
      if (!/^\d{2}:\d{2}$/.test(depHM)) continue;
      const km = Number(s.rundistance) || 0;
      const runtime = Number(s.runtime) || 0;
      const leg = makeBusLeg({
        id: src.id, name: src.name, from, to,
        fromStation: s.busshortname, toStation: s.endstationname || s.stationname,
        dep: date + 'T' + depHM + ':00',
        durationMin: runtime > 0 ? runtime : estimateMinutes(km),
        estimated: runtime <= 0 && km > 0,
        price: s.discountprice != null ? s.discountprice : s.fullprice,
        left: s.residualnumber,
        bookable: s.iscansell === 0 ? false : undefined,
        seat: s.seattype
      });
      if (leg) legs.push(leg);
    }
    return { legs: sortLegs(legs), note: schedules.length ? '' : '接口正常但该日期无班次' };
  };
}

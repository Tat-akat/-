// bus365 白标模板适配器：广西 / 山西 / 内蒙古 / 青海 / 吉林 / 新疆 等省级道路客运联网售票平台共用。
//
// 两段式：
//   1) GET {base}/schedule/departcities/0?word=<出发城市>   -> [{ id, netname, netaddress, findname }]
//   2) GET {base}/schedule/searchscheduler/0?departcityid=&departcityname=&reachstationname=
//          &departdate=YYYY-MM-DD&netname=&netaddress=&callback=jsonpCallback
//      -> jsonpCallback({"status":200,"data":{"schedules":[{ busshortname, departtime, fullprice,
//          discountprice, residualnumber, stationname, endstationname, seattype, rundistance, runtime, iscansell }]}})
import { request, estimateMinutes, makeBusLeg, needOpts, sortLegs } from './common.js';

function parseJsonp(text) {
  const m = /^[^(]*\(([\s\S]*)\)\s*;?\s*$/.exec(String(text).trim());
  if (!m) throw new Error('JSONP 解析失败');
  return JSON.parse(m[1]);
}

export function makeBus365Adapter(src) {
  return async function fetchBus365(opts) {
    const { from, to, date } = needOpts(opts);
    const base = src.base.replace(/\/+$/, '');
    const r1 = await request(base + '/schedule/departcities/0?word=' + encodeURIComponent(from));
    let cities = [];
    try { cities = JSON.parse(await r1.text()); } catch (e) { throw new Error('城市列表解析失败'); }
    if (!Array.isArray(cities) || !cities.length) throw new Error('未找到出发城市：' + from);
    const city = cities[0];
    const url = base + '/schedule/searchscheduler/0?departcityid=' + encodeURIComponent(city.id) +
      '&departcityname=' + encodeURIComponent(from) +
      '&reachstationname=' + encodeURIComponent(to) +
      '&departdate=' + encodeURIComponent(date) +
      '&netname=' + encodeURIComponent(city.netname || '') +
      '&netaddress=' + encodeURIComponent(city.netaddress || '') +
      '&callback=jsonpCallback';
    const j = parseJsonp(await (await request(url)).text());
    if (Number(j.status) !== 200) throw new Error('接口返回 status=' + j.status + (j.message ? '（' + j.message + '）' : ''));
    const schedules = (j.data && j.data.schedules) || [];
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

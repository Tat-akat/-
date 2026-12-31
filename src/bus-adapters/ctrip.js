// 携程汽车票：POST busListV2，一次请求按城市中文名查询，不需要城市 ID。
// 返回 data.bus.data.busList[]，字段含 ticketUnitSalePrice / serviceFee / leftNumber / fromTime /
// fromStation / toStation / costTime（里程，如"约198公里"）。接口不返回到达时间。
import { request, parseKm, estimateMinutes, makeBusLeg, needOpts, sortLegs } from './common.js';

const URL = 'https://m.ctrip.com/restapi/soa2/13906/json/busListV2';

export function makeCtripAdapter(src) {
  return async function fetchCtrip(opts) {
    const { from, to, date } = needOpts(opts);
    const body = {
      fromCity: from, fromCityId: '', toCity: to, toCityId: '', fromStation: '', toStation: '', fromDate: date,
      utmSource: 'pc-bus-nfes', spreadIndex: -1, lineCount: 0,
      timePeriods: ['00:00-06:00', '06:00-12:00', '12:00-18:00', '18:00-24:00'],
      filterTimeList: [], filterFromStationList: [], filterToStationList: [], isLoading: false,
      filterDate: date, filterInfo: from + '-' + to, sortByFromTime: 0, sortByPrice: 2,
      head: { cid: '', ctok: '', cver: '1.0', lang: '01', sid: '8888', syscode: '09', auth: null, extension: [] }
    };
    const res = await request(URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://bus.ctrip.com', Referer: 'https://bus.ctrip.com/' },
      body: JSON.stringify(body)
    });
    const j = await res.json();
    const list = (j && j.data && j.data.bus && j.data.bus.data && j.data.bus.data.busList) || [];
    const legs = [];
    for (const s of list) {
      const hm = String(s.fromTime || '').slice(0, 5);
      if (!/^\d{2}:\d{2}$/.test(hm)) continue;
      const km = parseKm(s.costTime);
      const leg = makeBusLeg({
        id: src.id, name: src.name, from, to,
        fromStation: s.fromStation || s.startStation, toStation: s.toStation || s.endStation,
        dep: date + 'T' + hm + ':00',
        durationMin: estimateMinutes(km), estimated: km > 0,
        price: s.ticketUnitSalePrice, fee: s.serviceFee,
        left: s.leftNumber, bookable: s.isBookable !== false,
        extraNotes: s.overNight ? ['平台标注为跨夜班次'] : []
      });
      if (leg) legs.push(leg);
    }
    return { legs: sortLegs(legs), note: list.length ? '' : '接口返回无班次' };
  };
}

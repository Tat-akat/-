// 巴士管家（车巴达）：POST /cbdbus/request/Schedule/Schedules，JSON 体 departure / destination / departureDate。
// 返回 response.body.scheduleList[]，字段含 coachNo / dptStation / arrStation / dptDateTime / ticketPrice /
// ticketFee / ticketLeft / canBooking / runTime / distance。runTime 与 distance 常为空，此时到达时间未知。
import { request, estimateMinutes, makeBusLeg, needOpts, sortLegs } from './common.js';

const URL = 'https://m.chebada.com/cbdbus/request/Schedule/Schedules';

export function makeChebadaAdapter(src) {
  return async function fetchChebada(opts) {
    const { from, to, date } = needOpts(opts);
    const res = await request(URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://m.chebada.com', Referer: 'https://m.chebada.com/cbdbus' },
      body: JSON.stringify({ departure: from, destination: to, departureDate: date, departureStation: '', arrivalStation: '' })
    });
    const j = await res.json();
    const body = (j && j.response && j.response.body) || {};
    const list = body.scheduleList || [];
    const legs = [];
    for (const s of list) {
      const dep = String(s.dptDateTime || (s.dptDate + ' ' + s.dptTime) || '').replace(' ', 'T').slice(0, 16);
      const runtime = Number(s.runTime) || 0;
      const km = Number(s.distance) || 0;
      const leg = makeBusLeg({
        id: src.id, name: src.name, from, to,
        fromStation: s.dptStation, toStation: s.arrStation,
        dep: dep + ':00',
        durationMin: runtime > 0 ? runtime : estimateMinutes(km),
        estimated: runtime <= 0 && km > 0,
        price: s.ticketPrice, fee: s.ticketFee,
        left: s.ticketLeft,
        bookable: String(s.canBooking) === '0' ? false : undefined,
        extraNotes: s.coachNo ? ['班次号 ' + s.coachNo] : []
      });
      if (leg) legs.push(leg);
    }
    return { legs: sortLegs(legs), note: list.length ? '' : '接口返回无班次' };
  };
}

// 同程旅行机票 SSR 页面 -> 归一化 leg
// 限制：只含按起飞时间排序的首屏航班（约 10 条），无余票与舱位，标价通常不含燃油附加费与机场建设费。
import vm from 'node:vm';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const PAGE = 'https://www.ly.com/flights/itinerary/oneway/';

const CITY_CODES = {
  '北京': 'BJS', '上海': 'SHA', '广州': 'CAN', '深圳': 'SZX', '成都': 'CTU', '杭州': 'HGH', '西安': 'XIY',
  '重庆': 'CKG', '昆明': 'KMG', '武汉': 'WUH', '南京': 'NKG', '厦门': 'XMN', '长沙': 'CSX', '青岛': 'TAO',
  '天津': 'TSN', '郑州': 'CGO', '沈阳': 'SHE', '哈尔滨': 'HRB', '乌鲁木齐': 'URC', '三亚': 'SYX', '海口': 'HAK',
  '福州': 'FOC', '济南': 'TNA', '合肥': 'HFE', '贵阳': 'KWE', '南宁': 'NNG', '太原': 'TYN', '石家庄': 'SJW',
  '兰州': 'LHW', '银川': 'INC', '西宁': 'XNN', '呼和浩特': 'HET', '拉萨': 'LXA', '南昌': 'KHN', '长春': 'CGQ',
  '大连': 'DLC', '宁波': 'NGB', '无锡': 'WUX', '珠海': 'ZUH', '揭阳': 'SWA', '汕头': 'SWA', '梅州': 'MXZ',
  '桂林': 'KWL', '丽江': 'LJG', '西双版纳': 'JHG', '温州': 'WNZ', '泉州': 'JJN', '烟台': 'YNT', '威海': 'WEH',
  '洛阳': 'LYA', '宜昌': 'YIH', '襄阳': 'XFN', '北海': 'BHY', '湛江': 'ZHA', '徐州': 'XUZ', '常州': 'CZX',
  '南通': 'NTG', '扬州': 'YTY', '义乌': 'YIW', '黄山': 'TXN', '张家界': 'DYG', '九寨沟': 'JZH', '敦煌': 'DNH'
};
const CODE_TO_CITY = {};
for (const [k, v] of Object.entries(CITY_CODES)) if (!CODE_TO_CITY[v]) CODE_TO_CITY[v] = k;

const pad2 = (n) => String(n).padStart(2, '0');
function isoLocal(d) {
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + 'T' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
}
function parseDateTime(s) { return new Date(String(s).replace(' ', 'T') + ':00'); }
function overnightMinutes(depMs, arrMs) {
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

export function resolveCityCode(v) {
  const s = String(v || '').trim();
  return CITY_CODES[s] ? CITY_CODES[s] : s.toUpperCase();
}

export async function fetchFlights(opts) {
  const { from, to, date } = opts;
  if (!from || !to || !date) throw new Error('缺少 from / to / date');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date))) throw new Error('date 需为 YYYY-MM-DD');
  const fromCode = resolveCityCode(from), toCode = resolveCityCode(to);
  const url = PAGE + fromCode + '-' + toCode + '?date=' + date;
  const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'text/html,*/*' }, signal: AbortSignal.timeout(25000) });
  const html = await res.text();
  const start = html.indexOf('__NUXT__=');
  const end = start >= 0 ? html.indexOf('</script>', start) : -1;
  if (start < 0 || end < 0) throw new Error('页面未包含 __NUXT__ 载荷（可能被风控或改版）');
  const expr = html.slice(start + '__NUXT__='.length, end).trim().replace(/;$/, '');
  // 载荷是同程自己生成的纯数据 IIFE；放进无全局的 vm 沙箱并限时执行，避免执行到宿主 API
  const nuxt = vm.runInNewContext('var __NUXT__ = ' + expr + '; __NUXT__', {}, { timeout: 8000 });
  const book = (nuxt && nuxt.state && nuxt.state.book1) || {};
  const list = book.flightLists || [];
  const warnings = [];
  if (!list.length) warnings.push('SSR 未返回航班，可能该日期无航班或页面改版');
  warnings.push('SSR 仅含首屏航班（按起飞时间），最低价可能不在其中；余票与舱位未知');
  const legs = list.map((f) => {
    const dep = parseDateTime(f.flyOffTime);
    const arr = parseDateTime(f.arrivalTime);
    const durationMin = Math.max(0, Math.round((arr.getTime() - dep.getTime()) / 60000));
    const price = Number(f.flightPrice != null ? f.flightPrice : f.lcp);
    const notes = ['票价通常不含燃油附加费与机场建设费', '余票/舱位未知'];
    if (f.stopNum > 0) notes.push('经停 ' + f.stopNum + ' 次');
    return {
      mode: 'flight',
      source: 'ly-ssr',
      code: f.flightNo,
      airline: f.airCompanyName,
      from: f.originAirportShortName || f.oapname,
      fromCity: CODE_TO_CITY[f.departureCityCode] || f.departureCityCode,
      to: f.arriveAirportShortName || f.aapname,
      toCity: CODE_TO_CITY[f.arrivalCityCode] || f.arrivalCityCode,
      dep: isoLocal(dep),
      arr: isoLocal(arr),
      durationMin,
      overnightMin: overnightMinutes(dep.getTime(), arr.getTime()),
      hardSeatFull: null,
      fees: null,
      classes: [{ name: '经济舱', kind: 'economy', price, left: null, bookable: true }],
      notes
    };
  }).filter((l) => Number.isFinite(l.classes[0].price) && l.classes[0].price > 0);
  legs.sort((a, b) => a.dep.localeCompare(b.dep));
  return { meta: { source: 'ly-ssr(同程)', queriedAt: new Date().toISOString(), date, from: fromCode, to: toCode, url, warnings }, legs };
}

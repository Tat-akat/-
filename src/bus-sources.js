// 汽车票数据源登记表。
// status: verified(已接通) / known(接口已验证但未接入) / unverified(未验证) / blocked(风控或登录墙) / unreachable(本机不可达或站点失效)
// 有 fetch 字段表示已实现适配器；没有则只登记，页面上给出可点击的入口，由用户自己核对班次与票价。
// 调研与验证记录见 docs/bus-sources.md。
import { makeBus365Adapter } from './bus-adapters/bus365.js';
import { makeCtripAdapter } from './bus-adapters/ctrip.js';
import { makeQunarAdapter } from './bus-adapters/qunar.js';
import { makeChebadaAdapter } from './bus-adapters/chebada.js';
import { makeBus365NationalAdapter } from './bus-adapters/bus365-national.js';

function withAdapter(list, make) {
  for (const s of list) s.fetch = make(s);
  return list;
}

// 全国性聚合平台（有适配器）
const NATIONAL_ADAPTED = withAdapter([
  { id: 'ctrip-bus', name: '携程汽车票', type: 'national', region: '全国', site: 'https://bus.ctrip.com/', status: 'verified', note: 'POST busListV2；实测 成都→宜宾 25 条，含票价/服务费/余票/里程' },
  { id: 'qunar-bus', name: '去哪儿汽车票', type: 'national', region: '全国', site: 'https://bus.qunar.com/', status: 'verified', note: 'POST s2s.json；实测 成都→宜宾 25 条，含全价与服务费，无到达时间' },
  { id: 'chebada', name: '巴士管家（车巴达）', type: 'national', region: '全国', site: 'https://www.chebada.com/', status: 'verified', note: 'POST Schedules；实测 上海→杭州 8 条，含票价与余票，常无到达时间' }
], makeCtripAdapter);
withAdapter([NATIONAL_ADAPTED[0]], makeCtripAdapter);
withAdapter([NATIONAL_ADAPTED[1]], makeQunarAdapter);
withAdapter([NATIONAL_ADAPTED[2]], makeChebadaAdapter);

// bus365 白标模板（JSONP）：6 个省级平台共用一套适配器
const BUS365 = withAdapter([
  { id: 'gx-piaotong', name: '广西道路客运联网售票', type: 'provincial', region: '广西', base: 'https://www.gxpiaotong.com', site: 'https://www.gxpiaotong.com/', status: 'verified', note: 'bus365 白标 JSONP；实测 南宁→柳州 09:40 票价 90 余票 47' },
  { id: 'sx-lwsp', name: '山西省道路客运联网售票', type: 'provincial', region: '山西', base: 'https://www.sxlwsp.com', site: 'https://www.sxlwsp.com/', status: 'verified', note: 'bus365 白标 JSONP；实测 太原→大同 14:05 票价 78 余票 30' },
  { id: 'nm-bus365', name: '内蒙古道路客运联网售票', type: 'provincial', region: '内蒙古', base: 'http://nm.bus365.com', site: 'http://nm.bus365.com/', status: 'verified', note: 'bus365 白标 JSONP；接口正常，实测当日空班次' },
  { id: 'qh-bus365', name: '青海省道路客运联网售票', type: 'provincial', region: '青海', base: 'https://qh.bus365.com', site: 'https://qh.bus365.com/', status: 'verified', note: 'bus365 白标 JSONP；接口正常，实测当日空班次' },
  { id: 'jl-glkpw', name: '吉林省公路客票网', type: 'provincial', region: '吉林', base: 'http://www.jlsglkpw.com', site: 'http://www.jlsglkpw.com/', status: 'verified', note: 'bus365 白标 JSONP；接口正常，实测当日空班次' },
  { id: 'xj-glkpw', name: '新疆道路客运联网售票', type: 'provincial', region: '新疆', base: 'https://xjglkpw.xjdlys.cn', site: 'https://xjglkpw.xjdlys.cn/', status: 'verified', note: 'bus365 白标 JSONP；接口正常，实测当日空班次' }
], makeBus365Adapter);

// 出行365 / 中国公路客票网全国站
const BUS365_NATIONAL = withAdapter([
  { id: 'bus365', name: '出行365（中国公路客票网）', type: 'national', region: '全国', base: 'https://www.bus365.com', site: 'https://www.bus365.com/', status: 'verified', note: '三段式：departure0 → reachstations → schedulequery0' }
], makeBus365NationalAdapter);

// 接口已验证但尚未实现适配器
const KNOWN = [
  { id: 'ly-bus', name: '同程汽车票', type: 'national', region: '全国', site: 'https://m.ly.com/bus/', status: 'known', note: '移动端 BFF 两步可用（城市 ID + book1/search），PC 端 429；适配器待实现' },
  { id: 'tz12306', name: '团子出行（倍施特）', type: 'national', region: '四川/全国', site: 'https://www.tz12306.com/', status: 'known', note: 'GET searchTicketAjax.html 可用（成都→宜宾 5 条）；适配器待实现' }
];

// 全国性平台（未接通）
const NATIONAL_OTHER = [
  { id: 'chuxing365', name: '出行365（chuxing365 域）', type: 'national', region: '全国', site: 'https://www.chuxing365.com/', status: 'unverified', note: '与 bus365 同站；本工具走 bus365 全国站适配器' },
  { id: '12306-bus', name: '12306 汽车票', type: 'national', region: '全国', site: 'https://kyfw.12306.cn/otn/bus/init', status: 'blocked', note: '302 跳登录页，无公开接口' },
  { id: 'fliggy-bus', name: '飞猪汽车票', type: 'national', region: '全国', site: 'https://bus.fliggy.com/', status: 'blocked', note: '仅 App/支付宝，无公开 Web 查询' },
  { id: 'meituan-bus', name: '美团 / 大众点评汽车票', type: 'national', region: '全国', site: 'https://www.dianping.com/', status: 'blocked', note: '风控校验，仅 App' },
  { id: 'amap-bus', name: '高德 / 百度地图汽车票', type: 'national', region: '全国', site: 'https://www.amap.com/', status: 'unverified', note: '仅 App 内入口' },
  { id: '1bus', name: '壹行天下（中交信）', type: 'national', region: '全国', site: 'http://www.1bus.net/', status: 'unreachable', note: 'DNS 无法解析' },
  { id: 'changtu', name: '畅途网', type: 'national', region: '全国', site: 'http://www.changtu.com/', status: 'unreachable', note: '域名出售停放页，业务已下线' },
  { id: '12308', name: '客运帮（12308）', type: 'national', region: '全国', site: 'http://www.12308.com/', status: 'unreachable', note: 'DNS 无法解析，已下线' },
  { id: 'bashiguanjia', name: '巴士管家（bashiguanjia 域）', type: 'national', region: '全国', site: 'https://www.bashiguanjia.com/', status: 'unreachable', note: '本机连接失败；请改用 chebada 域' },
  { id: 'tuniu-bus', name: '途牛汽车票', type: 'national', region: '全国', site: 'https://www.tuniu.com/bus/', status: 'unreachable', note: '202 空标题页，疑似下线' },
  { id: 'lvmama-bus', name: '驴妈妈汽车票', type: 'national', region: '全国', site: 'https://www.lvmama.com/bus/', status: 'unreachable', note: 'DNS 失败' }
];

// 省级 / 地市 / 客运站（未接通，登记入口供手动核对）
const REGIONAL = [
  { id: 'sc-qckypw', name: '四川汽车客运票务网', region: '四川', site: 'https://www.scqckypw.com/', status: 'unverified', note: 'GET /query/searchTicket.html 返回 HTML 表格，实测 dataList 恒为空' },
  { id: 'gz-sqcp', name: '贵州汽车票务网', region: '贵州', site: 'https://www.gzsqcp.com/', status: 'unverified', note: '同四川模板；实测无班次行' },
  { id: 'xz-qckyp', name: '西藏汽车票务网', region: '西藏', site: 'https://www.xzqckyp.com/', status: 'unverified', note: '同四川模板；实测无班次行' },
  { id: 'gd-gdnyt', name: '广东联网售票', region: '广东', site: 'http://gdweb.gdnyt.com/', status: 'blocked', note: '查询页可开；带参数请求返回 HTTP 550（风控）' },
  { id: 'zj-bababus', name: '巴巴快巴（浙江）', region: '浙江', site: 'https://www.bababus.com/', status: 'unverified', note: '列表 AJAX 返回空白，疑似需会话或验证码' },
  { id: 'sd-ecx', name: '山东 e 出行', region: '山东', site: 'https://www.sdecx.com/', status: 'unverified', note: '搜索嵌在 xintuyun iframe 里，接口未还原' },
  { id: 'ln-jt306', name: '辽宁省汽车客运网上售票', region: '辽宁', site: 'http://www.jt306.cn/', status: 'unverified', note: '同 xintuyun 模板，接口未还原' },
  { id: 'fj-dlkysp', name: '福建省道路客运网上售票', region: '福建', site: 'http://www.fjdlkysp.cn/', status: 'unverified', note: '查询由 JS 提交，接口未还原' },
  { id: 'henan-yuzhouxing', name: '豫州行（河南）', region: '河南', site: 'https://www.hn96606.com/', status: 'unverified', note: '页面由 JS 渲染，接口未还原' },
  { id: 'hb-glchx', name: '湖北省道路客运联网中心', region: '湖北', site: 'http://www.glchx.com/', status: 'unverified', note: 'http 仅返回 24 字节 JSON；https 跳到团子出行' },
  { id: 'cq-96096kp', name: '愉客行（重庆）', region: '重庆', site: 'https://96096kp.com/', status: 'unverified', note: '前端 JS 渲染，接口未还原' },
  { id: 'yn-7ccx', name: '云南省道路客运公众出行服务', region: '云南', site: 'https://www.7ccx.cn/', status: 'unverified', note: 'Vue SPA 壳，接口未还原' },
  { id: 'sn-xaglkp', name: '西安公路客运网上订票', region: '陕西', site: 'http://www.xaglkp.com/', status: 'unverified', note: '前端壳，接口未还原' },
  { id: 'sh-kyzz', name: '上海长途汽车客运总站', region: '上海', site: 'https://www.kyzz.com.cn/', status: 'unverified', note: '纯前端壳，接口未还原' },
  { id: 'js-chebada', name: '江苏客运（巴士管家 web）', region: '江苏', site: 'https://jsjt.chebada.com/', status: 'unverified', note: 'require.js 前端壳，接口未还原' },
  { id: 'hn-0898hq', name: '海汽行（海南）', region: '海南', site: 'https://www.0898hq.com/', status: 'unverified', note: '购票已迁到微信小程序，网页无独立接口' },
  { id: 'bj-e2go', name: '北京省际客运信息网', region: '北京', site: 'http://www.e2go.com.cn/', status: 'unreachable', note: '连接失败，域名已不可用' },
  { id: 'tj-1bus', name: '全国道路客运联网售票服务网', region: '天津', site: 'https://www.1bus.net/', status: 'unreachable', note: 'DNS 无法解析；天津实际走公众号/出行365' },
  { id: 'hb-qc96505', name: '河北省汽车站联网售票网', region: '河北', site: 'http://www.qc96505.com/', status: 'unreachable', note: '返回 nginx 默认页，站点已空' },
  { id: 'ah-ahlwsp', name: '安徽省联网售票中心', region: '安徽', site: 'http://www.ahlwsp.com/', status: 'unreachable', note: '响应体为空，https 超时' },
  { id: 'jx-jxlwsp', name: '赣优行（江西）', region: '江西', site: 'http://www.jxlwsp.com/', status: 'unreachable', note: 'DNS 无法解析，仅剩 App/公众号' },
  { id: 'hun-bus98', name: '湖南汽车票务网', region: '湖南', site: 'http://www.bus98.com/', status: 'unreachable', note: 'DNS 无法解析' },
  { id: 'hlj-bus365', name: '黑龙江公路客票网', region: '黑龙江', site: 'http://hlj.bus365.com/', status: 'unreachable', note: 'DNS 无法解析' },
  { id: 'gs-12328', name: '甘肃公众道路客运联网售票', region: '甘肃', site: 'http://www.gs12328.com/', status: 'unreachable', note: '请求超时' },
  { id: 'nx-bus365', name: '宁夏（bus365 分站）', region: '宁夏', site: 'http://nx.bus365.com/', status: 'unreachable', note: 'DNS 无法解析' }
];
for (const s of REGIONAL) s.type = 'provincial';

export const BUS_SOURCES = [].concat(NATIONAL_ADAPTED, BUS365, BUS365_NATIONAL, KNOWN, NATIONAL_OTHER, REGIONAL);

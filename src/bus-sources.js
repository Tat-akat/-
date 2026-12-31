// 汽车票数据源登记表。
// status: verified(已接通) / unverified(未验证) / blocked(风控或登录墙) / unreachable(本机不可达)
// 有 fetch 字段表示已实现适配器；没有则只登记，页面上给出可手动打开的入口。
// 调研与验证记录见 docs/bus-sources.md。
export const BUS_SOURCES = [
  { id: 'chuxing365', name: '出行365', type: 'national', region: '全国', site: 'https://www.chuxing365.com/', status: 'unverified', note: '道路客运联网售票官方平台；首页可达，搜索接口未定位' },
  { id: 'ctrip-bus', name: '携程汽车票', type: 'national', region: '全国', site: 'https://m.ctrip.com/webapp/bus/', status: 'blocked', note: '直接抓取被风控拦截（HTTP 432）' },
  { id: 'qunar-bus', name: '去哪儿汽车票', type: 'national', region: '全国', site: 'https://bus.qunar.com/', status: 'unverified', note: '接口返回 SPA 壳，未定位到 JSON 接口' },
  { id: 'ly-bus', name: '同程汽车票', type: 'national', region: '全国', site: 'https://m.ly.com/bus/', status: 'unverified', note: 'SPA，接口需从 JS 包逆向' },
  { id: '12306-bus', name: '12306 汽车票', type: 'national', region: '全国', site: 'https://kyfw.12306.cn/otn/bus/init', status: 'unverified', note: '页面无可用 API' },
  { id: 'bashiguanjia', name: '巴士管家', type: 'national', region: '全国', site: 'https://www.bashiguanjia.com/', status: 'unreachable', note: '本机 DNS/连接失败' },
  { id: 'changtu', name: '畅途网', type: 'national', region: '全国', site: 'https://www.changtu.com/', status: 'unreachable', note: '本机连接失败' }
];

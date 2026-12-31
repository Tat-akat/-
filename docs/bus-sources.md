# 汽车票数据源调研与验证记录

调研时间：2026-12-31。方法：对每个平台用桌面 UA 直接请求（必要时带 Origin / Referer / X-Requested-With），记录 HTTP 状态码、返回是否为 JSON、是否包含票价与班次字段；能从页面或 JS 包还原接口的都实测一次。没验证的写「未验证」，验证失败的写清失败方式。全程不登录、不使用任何账号或 Cookie。

## 一、总览

登记来源 **48 个**，其中 **10 个已接通适配器**、2 个接口已验证但未接入、17 个未验证、4 个风控或仅 App、15 个不可达或已下线。

| 状态 | 数量 | 说明 |
|---|---:|---|
| verified | 10 | 已实现适配器，`/api/bus` 会自动抓取 |
| known | 2 | 接口已实测可用，适配器待实现（同程、团子出行） |
| unverified | 17 | 查询页可开或站点可达，接口未还原 |
| blocked | 4 | 风控、登录墙或仅 App |
| unreachable | 15 | DNS 失败、连接超时或业务已下线 |

## 二、已接通的适配器（10 个）

| 来源 | 类型 | 接口 | 实测（2026-12-31） |
|---|---|---|---|
| 携程汽车票 | 全国聚合 | `POST m.ctrip.com/restapi/soa2/13906/json/busListV2` | 成都→宜宾 25 条；票价 100、服务费 6、余票 6、里程「约198公里」 |
| 去哪儿汽车票 | 全国聚合 | `POST bus.qunar.com/api/search/s2s.json`（表单，日期 YYYYMMDD） | 成都→宜宾 25 条；全价 100、服务费 6；无到达时间与里程 |
| 巴士管家（车巴达） | 全国聚合 | `POST m.chebada.com/cbdbus/request/Schedule/Schedules` | 上海→杭州 8 条（票价 80、余票 18）；成都→宜宾返回「查询不到车次」 |
| 出行365（中国公路客票网） | 全国联网 | 三段式：`/departure0` → `/schedule/reachstations/0` → `/schedulequery0` | 成都→宜宾 3 条 |
| 广西道路客运联网售票 | 省级 | bus365 白标 JSONP | 南宁→柳州 09:40，票价 90，余票 47 |
| 山西省道路客运联网售票 | 省级 | bus365 白标 JSONP | 太原→大同 14:05，票价 78，余票 30 |
| 内蒙古 / 青海 / 吉林 / 新疆 | 省级 | bus365 白标 JSONP | 接口正常（status 200），实测当日返回空班次 |

### 接口模板

**bus365 白标（JSONP）**——6 个省级平台共用：

    GET {base}/schedule/departcities/0?word=<出发城市>
      -> [{ id, netname, netaddress, findname }]
    GET {base}/schedule/searchscheduler/0?departcityid=&departcityname=&reachstationname=
        &departdate=YYYY-MM-DD&netname=&netaddress=&callback=jsonpCallback
      -> jsonpCallback({"status":200,"data":{"schedules":[{ busshortname, departtime, fullprice,
         discountprice, residualnumber, endstationname, seattype, rundistance, runtime, iscansell }]}})

**携程**——一次请求按城市中文名查询，不需要城市 ID：

    POST https://m.ctrip.com/restapi/soa2/13906/json/busListV2
    Content-Type: application/json   Origin: https://bus.ctrip.com
    { fromCity, toCity, fromDate, ... , head: { cid:"", ctok:"", cver:"1.0", lang:"01", sid:"8888", syscode:"09", auth:null, extension:[] } }
    -> data.bus.data.busList[]：ticketUnitSalePrice / serviceFee / leftNumber / fromTime / fromStation / toStation / costTime（里程）

**去哪儿**——表单 POST，日期格式 YYYYMMDD：

    POST https://bus.qunar.com/api/search/s2s.json
    from=成都&to=宜宾&format=json&date=20270110
    -> dataInfo（对象，值为班次）：dt / from / to / prices.pr / servicePrice / tickets / dur

**巴士管家**——JSON 体：

    POST https://m.chebada.com/cbdbus/request/Schedule/Schedules
    { departure, destination, departureDate, departureStation:"", arrivalStation:"" }
    -> response.body.scheduleList[]：coachNo / dptStation / arrStation / dptDateTime / ticketPrice / ticketFee / ticketLeft / canBooking

**出行365 全国站**——三段式（第三步要带 `X-Requested-With: XMLHttpRequest`，否则返回结果页 HTML）：

    GET {base}/departure0?word=<出发城市>                       -> [{ id, findname, netname, netaddress, departtype }]
    GET {base}/schedule/reachstations/0?word=<到达城市>&cityid=&netname=&netaddress=&departtype=
                                                              -> { data: [{ cityid, cityname, destinationtype }] }
    GET {base}/schedulequery0?departid=&departname=&destination=&departdate=&netname=&netaddress=
        &departtype=&destinationid=&destinationtype=&showType=2  -> { schedules: [...] }

## 三、接口已验证但未接入（2 个）

| 来源 | 接口 | 实测 | 备注 |
|---|---|---|---|
| 同程汽车票 | `POST m.ly.com/busresapi/departure/getDepByIdOrName?plateId=5`（城市名→ID）+ `POST m.ly.com/busbff/book1/search?plateId=5` | 成都→宜宾 30 条；成都→梅州返回 `LY0521010002 缓存无结果` | 仅移动端可用，PC 端同接口 429；「缓存无结果」不能等同于无班次 |
| 团子出行（倍施特） | `GET tz12306.com/ticket/searchTicketAjax.html?startNo=&startName=&startType=1&targetNo=&targetName=&targetType=1&drvTime=` | 成都→宜宾 5 条（fullPrice 60.00）；成都→梅州空列表 | targetNo 传行政区划码更可靠 |

## 四、未接通的来源（36 个）

全国性：出行365 的 chuxing365 域（与 bus365 同站）、12306 汽车票（302 跳登录页）、飞猪（仅 App/支付宝）、美团与大众点评（风控，仅 App）、高德与百度地图（仅 App）、壹行天下（DNS 失败）、畅途网（域名出售页，已下线）、客运帮 12308（DNS 失败）、巴士管家 bashiguanjia 域（本机连接失败）、途牛（202 空页，疑似下线）、驴妈妈（DNS 失败）。

省级 / 地市 / 客运站：

| 地区 | 平台 | 状态 | 说明 |
|---|---|---|---|
| 四川 / 贵州 / 西藏 | 汽车票务网（同模板） | 未验证 | `GET /query/searchTicket.html` 返回 HTML 表格，但实测 `dataList` 恒为空 |
| 广东 | 广东联网售票 | 风控 | 查询页可开，带参数请求返回 HTTP 550 |
| 浙江 | 巴巴快巴 | 未验证 | 列表 AJAX 返回空白，疑似需会话或验证码 |
| 山东 / 辽宁 | 山东 e 出行 / 辽宁客运 | 未验证 | 搜索嵌在 xintuyun iframe，接口未还原 |
| 福建 / 河南 / 重庆 / 云南 / 陕西 / 上海 / 江苏 / 海南 | 各省或站方平台 | 未验证 | JS 渲染或前端壳，接口未还原；海南购票已迁到微信小程序 |
| 湖北 | 联网中心 / 团子出行 | 未验证 | http 仅返回 24 字节 JSON，https 跳团子出行 |
| 北京 / 天津 / 河北 / 安徽 / 江西 / 湖南 / 黑龙江 / 甘肃 / 宁夏 | 各省平台 | 不可达 | DNS 失败、超时或站点已空 |

香港、澳门、台湾不在大陆道路客运联网售票体系内，未找到入口。

## 五、已知限制

- **到达时间普遍缺失**：只有携程（里程）与 bus365 系（里程）能估算到达时间；去哪儿与巴士管家没有里程，leg 标记 `arrivalUnknown`，组合里会打「到达时间未知」，换乘可行性不做保证。
- **估算口径**：按里程估算时统一用 55 km/h，并在 leg 的 notes 里写明。
- **服务费**：携程与去哪儿的服务费计入 `fees`，会加进合计。
- **余票**：去哪儿 `tickets` 字段为 0 时含义不明，按「余票未知」处理，不当作售罄。
- **平台价差异**：同一班次在不同平台的价格与服务费可能不同（实测同一班 08:00 茶店子→宜宾观音 两家都是 100 + 6）。
- **稳定性**：这些接口都是平台内部接口，参数或风控随时可能变；`src/bus-sources.js` 里每个来源都有 status 与 note，接口失效时会在页面上显示为「出错」并给出原因。

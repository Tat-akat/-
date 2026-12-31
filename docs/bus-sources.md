# 汽车票数据源调研与验证记录

调研时间：2026-12-31。方法：对每个平台用浏览器 UA 直接请求（必要时带 Referer / X-Requested-With），记录 HTTP 状态码、返回是否为 JSON、是否包含票价或班次字段。没验证的写「未验证」，验证失败的写清失败方式。

## 全国性平台

| 平台 | 入口 | 实测结果 | 结论 |
|---|---|---|---|
| 出行365 | https://www.chuxing365.com/ | 首页 200（约 79 KB），搜索/列表 URL 未定位；`/schedule/<hash>` 是线路 SEO 页 | 未验证 |
| 携程汽车票 | https://m.ctrip.com/webapp/bus/ | H5 页面 200 但为 SPA 壳；直接抓取搜索页返回 HTTP 432（whaleguard 风控）；SOA2 接口 403 | 风控，需浏览器 |
| 去哪儿汽车票 | https://bus.qunar.com/ | 首页 200；`/touch/api/domestic/*` 返回 SPA 壳而非 JSON | 未定位接口 |
| 同程汽车票 | https://m.ly.com/bus/ | SPA 壳（1.4 KB）；接口需从 JS 包逆向 | 未验证 |
| 12306 汽车票 | https://kyfw.12306.cn/otn/bus/init | 返回 12306 通用页，无汽车票 API；常见接口路径均返回 HTML | 不可用 |
| 巴士管家 | https://www.bashiguanjia.com/ | 本机 DNS/连接失败 | 本机不可达 |
| 畅途网 | https://www.changtu.com/ | 本机连接失败 | 本机不可达 |

## 结论

- 目前**没有**可以稳定程序化访问的汽车票公开接口：主流平台要么是 SPA（接口要从 JS 包逆向且随时可能变），要么有风控，要么只有 App/小程序。
- 因此本工具对汽车票采取"登记表 + 逐个尝试 + 手动兜底"：`src/bus-sources.js` 登记来源与状态，`src/bus.js` 对有适配器的来源自动抓取，其余来源在页面"汽车票来源状态"里给出可点击的入口，由用户自己核对班次与票价。
- 手工录入的班次可以按 `README.md` 的 leg 字段写成 JSON 拖进页面，参与最低价组合计算。

## leg 字段（手写汽车票时用）

```json
{
  "mode": "bus", "source": "manual",
  "from": "梅州西", "fromCity": "梅州", "to": "蕉岭车站", "toCity": "蕉岭",
  "dep": "2027-01-07T11:00", "arr": "2027-01-07T12:00",
  "durationMin": 60, "overnightMin": 0, "hardSeatFull": null, "fees": null,
  "classes": [{ "name": "大巴", "kind": "other", "price": 25, "left": null, "bookable": true }],
  "notes": ["2026-12-31 查自出行365 页面"]
}
```

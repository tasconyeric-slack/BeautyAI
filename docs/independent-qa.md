# 独立验收记录 · 2026-12-29

对象为从 a071d56 开出的冲刺分支、本机 Next 生产构建、Chrome。以下为修复前的独立发现。测试拦截网络事件，只接受模拟响应，未发送人脸或使用生产账单。

## 发布判断

**初验暂缓生产合并。** P0 未发现可复现的新缺陷。P1 一项，当前标签页自拍缓存需要随报告删除或提前清除。必须复测，另需核对线上存储和部署版本。公开示例可供预览评审。

### P1 · 服务器已删除，当前标签页仍保留照片缓存

1. 在本机浏览器新上下文注入 `sessionStorage.setItem("ap_local_photo:ap_000000000001","synthetic-marker")`。这是无害标记，模拟上传后的本地值。
2. 在测试中拦截 API，返回 410 和 `{"error":{"code":"deleted","detail":"deleted","deleted_at":"2026-12-29T00:00:00Z"}}`。打开本机 `/p/ap_000000000001/report`。
3. Chrome 实际日志为「你的照片与报告已删除」且同键仍是 `synthetic-marker`。这只证明当前标签页的存储残留，不说明服务器物理删除失败。

初验代码中，`web/components/upload/start-flow.tsx` 写入照片，`web/components/reveal/reveal.tsx` 读取。检查 `web/lib/state/passport-store.tsx` 的主动删除、轮询和刷新，均需覆盖。建议在无需展示时清除本报告的缓存，避免清空其他报告；回归应断言目标键为 null 且无关键不变。

## 浏览器与产品

- 375、390、430、768、1440 像素宽，逐项请求首页、示例、测评入口、关于、案例页及旧示例实验室入口，五档均返回 200，页面级横向溢出为 0。示例内未发现失效的本页锚点。旧地址有单独入口，公开体验取 `/report/sample#studio`。
- 375 像素实测披布画布摘要从 `7ac744f1` 变成 `792b6bd1`，圆框、长方框、猫眼框分别为 `561526c1`、`3ee85a08`、`e8e811fa`。证明画布变化，不能证明试戴精度。两组预生成发型前后图均解码成功，宽 1088 像素。
- 初次脚本五档均在点击最后一个发型选项时超时。复核 `web/components/report-slice/hair-section.tsx`，突破款明确显示「已排除 · 需要烫发，与你的条件不符」，禁用符合约束。改点启用的省心款，375 与 1440 实读剪贴板均为 190 字符，捕获 `hair_option_change → stylist_copy → next_need`，未请求生成接口。
- 测评页初始勾选和文件输入计数均为 0，勾选并确认后进入照片步骤。生产上传与删除的独立来源见[生产核查](production-audit.md)，本组未重复提交。可跑 `cd web && node e2e/sprint.mjs`，默认目标为本机 3102，需预装 Playwright Chromium 或设置 CHANNEL=chrome。

## 证据边界与余项

- AI 评测核对 [逐次 QC](../eval/reports/attempts.json) 分组为通过 26、警告 4、拒绝 6。与 README 和案例页一致。两张合成正脸，常规扰动可比 24/26，亮度增加 15% 的两张都被拒绝。无法证明真人稳定、建议更优或评分准确。复跑研究评分依赖另行授权的权重。
- 面试官可顺序阅读案例页、查看同一份静态报告、体验绘制与复制。完整模型耗时、真实生图和商业转化仍无验证。首次 API 免费结果的单次计时不能代表付费报告。
- P2 运营限制。检查 `web/lib/funnel.ts`、`src/aesthetic_passport/api/funnel.py` 与 `scripts/funnel.py`，前端拦截会话为 test，使用受限字段。接口入库、跨重启留存无法通过拦截证明。生产投放前按[验证方案](user-validation.md)验证内部会话落盘。统计仅为会话共现，价格兴趣不算交易。
- P3 建议后续用真实移动设备补测系统相册与剪贴板权限。当前为桌面 Chrome 模拟视口，无真实终端兼容性结论。

本轮独立检查仅新增本记录。修复归集成负责人，实际发布须以修复后的回归和人工审查为准。

## P1 源码复核与浏览器回归入口

集成修复已复核。新照片通过 `web/lib/state/local-photo.ts` 在内存一次性交接，未接收的值在 60 秒后清空，主动删除、刷新和轮询识别已删除时按键清除旧缓存。以下脚本在 web 目录执行，使用本机 3102 新构建，API 全部拦截，模拟已删除状态。浏览器回归以实际运行日志为准。

```js
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
(async () => {
  const b = await chromium.launch({channel: "chrome"});
  try {
    const p = await b.newPage();
    await p.route("**/api/**", r => r.fulfill({
      status: 410, headers: {"Access-Control-Allow-Origin": "*"},
      json: {error: {code: "deleted", detail: "deleted", deleted_at: "2026-12-29T00:00:00Z"}}
    }));
    await p.addInitScript(() => {
      sessionStorage.setItem("ap_local_photo:ap_000000000001", "synthetic-marker");
      sessionStorage.setItem("ap_local_photo:other", "other");
    });
    await p.goto("http://127.0.0.1:3102/p/ap_000000000001/report", {waitUntil:"domcontentloaded"});
    await p.getByText("你的照片与报告已删除", {exact:true}).waitFor({timeout:12000});
    const values = await p.evaluate(() => ["ap_000000000001","other"].map(k=>sessionStorage.getItem("ap_local_photo:"+k)));
    assert.deepEqual(values, [null, "other"]);
    console.log("PASS simulated 410", values);
  } finally { await b.close(); }
})();
```

## 集成负责人复测
重建 Next 生产包后在本机 Chrome 执行上方脚本，实际输出为 `PASS simulated 410 [ null, 'other' ]`。目标缓存移除，无关键保留。上传、揭晓和状态管理 5 个文件共 20 个测试通过，含内存交接、过期和清除。此 P1 在候选版关闭。仍需按生产核验手册完成存储与人工发布审查。

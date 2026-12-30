# 真实用户验证与事件口径

**状态**　工程已在本地用测试事件验证。真实访客、转化、付费意愿、存储持久性均为 NOT MEASURED。先上线 API，再上线客户端。若旧 API 接收新版事件，部分同名事件可能只写入旧表，不能据此补算历史数据。

## 路径与隔离

沿用 `POST /api/events` 与业务 SQLite。原 `events` 里的来源不完整，部分客户端操作和服务端事件重复，且缺少可贯通的匿名会话。新版写入同库新增的 `funnel_events`，分析仅处理 `s1`。旧订单、旧档案和旧表不回填。回滚前端及后端即可停止新版采集，保留新增表。仅持有服务端数据文件访问权限的操作者可在可信环境导出，不能把 SQLite 文件、个人报告、明细或带身份的链接发到公开仓库。没有新增 HTTP 查询接口。

- 浏览器标签页首次接触时写入随机会话号，使用 sessionStorage。关闭标签、阻止存储、另开窗口或复制标签可能造成重计或漏记。服务端只保存会话号摘要，不关联护照。事件只允许枚举值，不发送报告、原图、测量、原始查询串、自由文本、路径或护照 ID。通用 HTTP 基础设施可能另有访问日志。
- `utm_source` 接受 xhs、wechat、portfolio、github，无来源记 direct，其余记 other。兼容有限的旧 ref。只接收 `utm_campaign=note1` 至 `note5`、`exp=A` 或 `B`，缺失记 none。A、B 对应投放素材，页面不做随机分流。
- 线上主站使用 production，公开样例使用 sample，内部验收首次打开时加 `?traffic=internal`，自动测试加 `?traffic=test`。非生产域名默认 test，内部和测试标志在示例页面也优先保留。fixture 构建不发事件。客户端标签能被伪造，不可作为审计、账单或防作弊依据。禁止将四组数据直接相加当作用户数。
- 服务器以 UTC 写入接收时间、事件名称和状态。主键按版本、分组、会话摘要、名称及枚举明细去重，保留首次写入。不同错误仅记 reject、request、qc 或 analysis。匿名事件与照片的保留机制不同，当前无事件自动过期任务。投放前需确认运营留存上限及实际落盘情况，避免在临时磁盘上得出转化结论。
- 每次更新后先用内部标签验证。若 API 不可用、CORS 不通、页面过快关闭或浏览器阻止请求，事件会漏报，产品继续运行。服务端完成但用户未等到结果属于客户端未观测，不能当模型失败。

```sh
# 例示 UTC 连续七天。按实际投放日期和服务端卷位置调整。
python scripts/funnel.py --db runs/app.db --start 2027-01-01 --end 2027-01-08 --segment internal
python scripts/funnel.py --db runs/app.db --start 2027-01-01 --end 2027-01-08 --segment production
python scripts/funnel.py --db runs/app.db --start 2027-01-01 --end 2027-01-08 --segment sample
python -m pytest -q tests/test_funnel.py
```

## 指标字典

所有比率都以指定 UTC 日期左闭右开窗口内、同一分组的唯一会话为单位。分子为分母集合中也出现目标事件的会话。无分母时返回 null。输出总计和来源 × 素材 × 主张切片。此为窗口共现漏斗，不验证事件顺序或单次任务归属，不能直接推断因果。

| 指标 | 目标事件 | 分母或计数方式 |
| --- | --- | --- |
| 来源访问 | landing_view | 首次来源下的落地页会话 |
| 测评开始 | assessment_start | landing_view |
| 主动同意 | consent_complete | assessment_start |
| 上传完成 | upload_success | assessment_start，创建接口成功返回 |
| 正脸质检通过 | qc_pass | qc_pass 与 qc_fail 并集，重拍成功仍算通过，网络失败单列 |
| 免费报告生成成功（客户端观察） | analysis_success | analysis_start，创建任务到观察到 free_ready |
| 报告查看 | report_view | analysis_success |
| 分数区域可见 | score_view | report_view |
| 建议区域可见 | recommendation_view | full_report_view |
| 理发话术复制成功 | stylist_copy | full_report_view，剪贴板成功后记录 |
| 实验室交互 | studio_use | full_report_view，实际操作工具 |
| PDF 导出 | report_export | full_report_view，客户端触发下载成功，不保证保存到磁盘 |
| 下一步需求分布 | next_need | 每个会话首个选项计数，除以作答会话数得到占比 |
| 独立试发型价格兴趣 | price_interest | price_view，只有免费报告上的调研模块进入视口才计曝光 |

示例组以 sample_report_view 为阅读、复制、实验室和导出的共同分母。另计 hair_option_change、drape_use、upload_fail、analysis_fail。进入视口不代表读懂，拿到报告和看到报告在当前流程通常很接近。¥139 完整护照与单独试发型用途不同，调研开关 `NEXT_PUBLIC_PRICE_SURVEY=1` 仅在构建时显式开启，默认关闭。¥9.9 是假设，按钮不收款、不留资、不触发生成。价格点击不能推算付费转化。

## 七天小样本计划（尚未执行）

1. 第一天验证内部会话、样例隔离、删除与落盘。预先写下假设，A 的评分内容可能提升开始率，B 的行动内容可能提升建议复制及实验室使用。以每个渠道的原始分子和分母为主要证据。
2. 第二天发布前审核两条素材，分别讲「同一张脸为什么因构图不同而分数变化」及「怎样把造型建议变成理发师能执行的三句话」。示例链接分别用 `/?utm_source=xhs&utm_campaign=note1&exp=A`、`/?utm_source=xhs&utm_campaign=note2&exp=B`。由负责人授权后再发布。
3. 第三天用第二组题材交叉时段，A 讲五官比例与样本排名边界（note3），B 展示同一合成肖像冷暖、深浅披布（note4）。不使用用户照片或制造容貌焦虑。
4. 第四天按渠道核对曝光、测评开始、质检失败、可见报告、建议复制和实际工具使用。样例与真实测评分开报告。若两组资料同时变更，记录混杂因素。
5. 第五天定向邀请自愿参与者访谈，独立征得同意。询问最近一次造型决策、此前怎么做、看到分数后做了什么、哪条建议会照做、哪里不可信、是否愿意拿给理发师、上次实际付费的替代品。请受访者现场找出一条能直接使用的建议，记录阻塞点。不索取面部照片。
6. 第六天仅在样本和运营条件允许时另行开启价格模块，按启用日期独立报告。观察点击及用户对包含内容的理解，不与开启前直接对比。
7. 第七天冻结口径，导出聚合，检查剔除首发日后结论是否反转。若质检损失集中先修上传；若评分带来开始、建议促进带走，保留双入口；若某一需求反复被选择且访谈有近期真实决策，再试人工服务原型。只有点击、没有行为或样本过少时记 INSUFFICIENT SAMPLE，继续冻结。未验证复购前不推出订阅。

# 生产核验与回滚手册

2026-12-29 UTC，冲刺前 main a071d56。仅使用 [D 决策记录](DECISIONS.md) 批准的合成人物 person-001 正脸。没有发送用户照片、购买服务或调用付费分析与生图。所有时长为客户端计时，包含网络。单样本不可外推成功率、容量、P95。

## 证据矩阵

| 环节 | 实测与判断 | 边界 |
| --- | --- | --- |
| 前端 | VERIFIED，Vercel production READY a071d56。Chrome 打开 /、/report/sample、/start、/about、/p/ap_sample_0001/studio 均为 200。首页请求指向 aesthetic-passport-api.onrender.com | 示例来自仓库快照。旧 Studio 地址出现锁定，显示 ¥39，与后端 ¥139 不符。200 不表示功能可用。 |
| 后端 | VERIFIED，Render 域名响应头 x-render-origin-server 为 uvicorn，/api/health 返回 production、demo=false、invite_required=false。生产来源 CORS 匹配 https://beautytest.byliyz.com | Render MCP 需要重新登录。后台部署 SHA、套餐、环境变量、日志、磁盘挂载、重启持久性和内存峰值 BLOCKED。 |
| QC | VERIFIED，qc_mode=real。POST /api/qc 返回 200、mode=real、status=ok | 照片适合此链路，不能推出 CV 准确率。 |
| 免费测评 | VERIFIED，独立 API 测试以 consent=true、ref=test 提交一份 P001，返回 free_ready，参考分可用、有参考排名、6 项指标，passport=null | 符合 api/settings.py 的 free_cv_only=True 和 jobs.py 的 CV 分支。没有全量模型调用日志。生产浏览器交互和 API 直测应分开报告。 |
| 删除 | VERIFIED，该测试 ID 的 DELETE 返回 200，随后 GET 报告和 front.jpg 都为 410 | 未访问底层磁盘、备份和用户记录。不能证明物理擦除或生产 TTL 任务已执行。 |
| 完整分析与预览 | 健康检查声明 analysis_provider=deepseek、image_edit_provider=qwen。仓库 config/models.yaml 分别配置 deepseek-flash、qwen-image-3.0-pro | 实际模型版本、可调用性、成功成本、Token、身份保真 NOT MEASURED。解锁后 jobs.py 跳过 quick，单独触发的图像编辑另计。 |
| 支付 | payment_provider=unavailable，price_cny=139 | 没有交易验证。invite_required 是上传门槛，无法证明解锁码可用。 |

## 重跑

在仓库根目录使用已装 pipeline 依赖的 Python。默认仅健康检查，附加 --qc 只向固定生产 QC 接口提交通过 SHA-256 校验的单张合成 JPEG。非零退出时检查输出的 HTTP 状态、CORS 或错误类别。探针不会创建档案、埋点或调用生成模型。

```sh
python scripts/smoke_production.py
python scripts/smoke_production.py --qc
python -m pytest -q tests/test_api.py
cd web && npx vitest run lib/api-reliability.test.ts components/upload/start-flow.test.tsx components/passport/shell-states.test.tsx
```

| UTC 与工具 | 首次 health | 再次 health | 合成图 QC |
| --- | ---: | ---: | ---: |
| 20:01 起，独立 curl 进程 | 17.849 s | 1.158 s | 10.836 s |
| 22:33 起，smoke_production.py 复用 HTTP 客户端 | 25.268 s | 0.309 s | 9.303 s |

首次请求明显较慢，连接复用、网络和实例唤醒都有可能贡献差异。冷启动归因 NOT AVAILABLE。独立的免费报告测试从发起 POST 开始计时，2.292 s 收到 202，轮询依次在 3.795 s、5.293 s、6.792 s 观察到 qc、anchors、color，13.132 s 首次读到 free_ready。轮询间隔含 1 秒等待，时间点不等于各阶段耗时。

## 稳定性、存储与本轮修复

- 历史 [PR 49](https://github.com/tasconyeric-slack/BeautyAI/pull/49) 记录当时 512 MiB 实例 OOM 及临时盘报告丢失。现有 main 已有单 worker、进程级 CV 缓存与锁、预览并发 1、启动时恢复中断预览、保留浏览器已有报告的 404 提示。恢复依赖 SQLite 仍存在。多请求解码与分析可重叠，15 MB 文件上限不能约束解码后内存。没有压测或强制重启。
- Dockerfile 默认 RUNS_DIR=/data/runs。app.db 保存任务，media 保存媒体。render.yaml 的磁盘声明仅为部署意图。默认 24 小时后媒体拒读，启动和每小时清扫。未保存报告默认 7 天，已保存报告不套用此期限。删除保留墓碑。支付及保留参数须在实际实例核实。没有已验证的 Altare 资源、条款或迁移授权，维持现状。
- 发现并本地复现 P0。首张正常、第二张损坏或超限时，旧创建接口写入首图后返回 422 或 413，未建任务导致清扫无法关联。补图也会混入先前失败的文件。本轮先逐张校验并仅暂存缩小后的 JPEG 字节，创建任务后才落盘。补图重新核验有效期，避免覆盖正在处理的批次。磁盘写入失败清理本批文件。3 个回归用例修前全部失败，修后 tests/test_api.py 共 38 通过。未扫描或清理生产历史孤立文件，需管理员在确认保留范围后单独核查。
- 浏览器 HTTP 客户端原先没有截止时间且错误 HTML 可能被当作成功。现在单请求含响应体限时 90 秒，屏蔽 5xx 诊断，不重放提交。轮询仍可再次查询，超时不能代表任务已取消。上述前端三套定向测试共 16 通过。
- NEXT_PUBLIC_USE_FIXTURE=1 或示例 ID 走本地 fixture。ANALYSIS_PROVIDER、IMAGE_EDIT_PROVIDER、PAYMENT_PROVIDER 的 fake 及 QC_MODE=stub 属于模拟路径。生产用 health 检查加实际业务请求交叉核实，禁止把 demo=false 当作第三方推理成功。

## 发布与回滚

1. Preview 核实示例、授权开关与错误态。预览域名若未加入 WEB_ORIGINS，仅静态体验可验收。保持现有域名、套餐与密钥。生产构建确认 NEXT_PUBLIC_API_BASE 指向已核实服务且 fixture 关闭。
2. 本次涉及照片处理，走 manual-review。生产后端发布前由管理员核实运行 SHA、持久盘、现有数据可恢复性与实例内存，记录上一个成功部署 ID。无法确认持久化时停止重启与后端部署。不要直接套用 Blueprint。
3. 后端先兼容旧客户端，再切前端。运行上述探针并验证同意、免费报告、删除。关注 5xx、OOM、重复重启、报告丢失和事件写入异常。
4. 若失败，停止推广，先将 Vercel 回切前一已验证部署。后端仅在确认数据安全和数据库向后兼容后回切记录的成功版本。保留磁盘与数据库，不覆盖已有新数据。重跑探针和免费流程。若旧版本含已知隐私缺陷，暂停受影响的上传并优先前滚修复。没有实际执行生产回滚。

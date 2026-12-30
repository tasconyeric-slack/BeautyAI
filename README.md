# BeautyAI · 形象护照

准备换发型的人常常说得出想要的感觉，却说不清怎么剪。BeautyAI 从一张正脸出发，给出可讨论的造型方案、可比较的效果和能带到理发店的话术。

[在线体验](https://beautytest.byliyz.com/) · [完整示例](https://beautytest.byliyz.com/report/sample) · [照片处理说明](https://beautytest.byliyz.com/about) · [产品研究源码](web/app/case-study/page.tsx)

**三分钟体验本分支**　打开 `/case-study`，进入 `/report/sample`，切换发型并复制话术，再到 `/report/sample#studio` 比较冷暖配色和镜框。无需上传或付费。示例使用授权合成人物的固定报告，发型图已预生成，披布与镜框在浏览器绘制。新入口随本分支发布，生产核查基线为 [a071d56](https://github.com/tasconyeric-slack/BeautyAI/commit/a071d567d73b9fe7ddb937686804310299596ff1)。

| 首页 | 完整示例 | 形象实验室 |
| --- | --- | --- |
| ![首页](docs/screenshots/sprint/home.png) | ![示例报告](docs/screenshots/sprint/sample.png) | ![形象实验室](docs/screenshots/sprint/studio.png) |

## 哪些能力已经验证

- **生产免费链路** · 单张授权合成照片经 API 上传，13.132 秒首次轮询到评分、参考排名和六项指标。删除后报告及正脸接口均返回 410。单次观测包含网络和轮询等待。[核查与回滚](docs/production-audit.md)
- **本地评测** · 两张合成正脸，36 次输入，含原图重跑、八类常规扰动和极端条件。26 次通过、4 次警告、6 次拒绝。每张原图重复三次，研究版 Ridge 显示分不变。每边裁掉 12% 后最大变化 **0.4/10**。亮度提高 15% 时两张均被拒绝。保留失败样本，不把拒绝算作稳定。[结果与逐次记录](eval/README.md)
- **尚无结论** · 真人跨照片复测、生成建议相对通用模型的优势、线上完整报告成本与耗时、用户增长和付费转化均未测得。本轮没有购买服务或调用付费模型。

## 如何分工

```mermaid
flowchart TD
    A["同意处理后上传正脸"] --> B{"照片质检"}
    B -->|未通过| X["指出原因并引导重拍"]
    B -->|通过| C["MediaPipe · 关键点、比例、颜色取样"]
    C --> D["免费结果 · 测量与获准显示的参考分和排名"]
    D -->|完成解锁后重新测量| E["视觉模型 · 观察与候选建议"]
    E --> F{"JSON Schema 与输出契约"}
    F -->|首次失败可修复一次| E
    F -->|仍失败| Y["明确报错"]
    F -->|通过| G["规则 · 偏好约束与排序"]
    H["用户反馈"] --> G
    G --> I["报告 · 行动建议与剪发话术"]
    I --> J["本地试色、镜框叠加"]
    I --> K["按需图像编辑与质量检查"]
```

- [免费测评](src/aesthetic_passport/api/jobs.py) 使用 `cv_only`，不依赖生成模型。几何协调度与冻结的 17 特征 Ridge 估分独立。后者默认关闭，部署需匹配的模型及授权。参考排名限特定照片样本，尾部有模型估计，不能推广至全人群。[评分说明](docs/ridge-percentile-diagnostics.md)
- [完整管线](src/aesthetic_passport/pipeline.py) 让模型只写 `analysis`。规则层生成 `derived`，可依据反馈重排。解锁任务跳过快速初见。[配置](config/models.yaml) 指定 DeepSeek `deepseek-flash` 进行视觉分析、Qwen `qwen-image-3.0-pro` 编辑图像。线上健康检查声明了供应商，实际模型版本与本轮调用能力未验证。
- 评分能否吸引访问、建议是否被带走，需分开观察。先比较评分与造型两种获客内容，记录复制、试色与后续需求，暂缓衣橱和通用对话。价格兴趣调研默认关闭，不会下单。[事件口径与七天方案](docs/user-validation.md)

## 本地运行

以下命令使用 Bash。前端使用 Node 22，后端建议 Python 3.13。仅体验前端可直接在仓库根目录运行以下命令，访问 [本地产品研究](http://localhost:3000/case-study)。

```bash
cd web
npm ci
NEXT_PUBLIC_USE_FIXTURE=1 npm run dev
```

此模式下个人测评也使用模拟结果。需要真实本地 CV 时，在仓库根目录打开新终端。Linux 需 `libegl1`、`libgles2`。安装与模型下载需要网络。

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -e ".[pipeline,api,dev]"
make models
python -m eval.cv_benchmark --mode all --seed 42 --resume
python -m pytest tests eval -q
python -m ruff check src tests scripts eval
(cd web && npm run typecheck && npm test && npm run build)
```

默认评测不含 Ridge 权重，无需付费密钥。研究权限、版本、跨照片导入见 [Eval 指南](eval/README.md)。[三组对照与人工盲评](eval/COMPARISON.md) 需另行获取外发许可和调用预算。

若要联调 API，请先停止前端模拟服务。在已激活的 Python 环境运行以下命令，另开终端从仓库根目录运行 `cd web && npm run dev`，勿启用前端 fixture。此配置保留真实 CV，生成与支付均为模拟。

```bash
ANALYSIS_PROVIDER=fake IMAGE_EDIT_PROVIDER=fake PAYMENT_PROVIDER=fake QC_MODE=real \
  python -m uvicorn --factory aesthetic_passport.api.app:create_app --host 127.0.0.1 --port 8000
```

## 部署与隐私

前端为 Vercel 的 `web/` 项目，`NEXT_PUBLIC_API_BASE` 指向 Render 上的 FastAPI。后端使用 Docker、SQLite 和本地媒体目录。生产关闭模拟模式，核查 `WEB_ORIGINS`、存储持久性和回滚版本。蓝图不证明磁盘已经挂载。上传媒体默认保留 24 小时，未保存报告默认 7 天。请勿提交个人照片、报告、模型权重、数据库或密钥。

[生产手册](docs/production-audit.md) · [决策记录](docs/DECISIONS.md) · [数据契约](docs/SCHEMA.md) · [第三方许可](THIRD_PARTY.md) · [早期产品规格](docs/v2/) · [历史 README](https://github.com/tasconyeric-slack/BeautyAI/blob/a071d567d73b9fe7ddb937686804310299596ff1/README.md)

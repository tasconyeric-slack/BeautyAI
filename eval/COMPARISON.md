# 同图同偏好，造型建议值得专门做成产品吗？

**BLOCKED** · 实际 A/B/C 配对 0 组，人工评分 0 组。缺少本轮外发许可和计费额度。单测使用 SIMULATED 响应。候选模型由 [DeepSeek 视觉文档](https://api-docs.deepseek.com/guides/vision/)确认支持图像输入，线上健康接口只声明供应商，未实测其模型版本。

## 操作

在项目根目录安装 README 的 Python 依赖和两个 CV 模型。先运行以下无费用检查。

```bash
python -m pytest eval/test_compare.py
python -m eval.compare --manifest eval/plan.json
```

目标收集 20–30 个探索案例。仿照 plan.json 在忽略目录 data/ 建立 abc.json，每行对象使用相对于项目根的 front 路径和仅含造型偏好的 context（格式见 examples/sample_context.json 的 user_context，不含联系信息）。每个案例必须另有明确同意发送给 DeepSeek 的授权，填写 deepseek_consent=true 和不含身份信息的 authorization_ref。本地测量许可不可代替外发许可。真实数据和输出限制在获准的本地研究机，按同意期限清除，禁止提交。

仅在复核价格、用户批准调用和费用上限、服务端设定硬预算后执行下列命令。环境 ANALYSIS_PROVIDER=deepseek，DEEPSEEK_API_KEY 由操作者在本机提供。示例上限对应单例单轮，3 轮最多 12 次，N 例 R 轮最多 4NR 次。调用上限不等同于费用上限。每组独占一个进程，禁止并行运行同一实验。

```bash
python -m eval.compare --manifest data/abc.json --repeat 1 --max-calls 4 --send-authorized
python -m eval.blind runs/comparison/<run>
python -m eval.blind runs/comparison/<run> --score
```

- A 普通问题，B 顾问指令，都用最小 JSON 容器以便比较。C 调用完整解锁管线 run_pipeline(skip_quick=True)，含 QC、CV、专业提示、契约校验、一次可选修复、规则排序。保留前 3 条原文，未引入修辞改写。A/B 不重试，不比较图像编辑。三组复用同一正脸预处理、偏好、模型、温度和每次输出上限。C 的额外字段和修复使总 token、上下文和实际篇幅不同，结论只适用于端到端产品体验。
- 同一 Git、图片及配置复跑沿用缓存。请求前计入次数，关闭 SDK 自动重试，保留失败、中断、未跑数量。plan、rows、summary、逐次 calls 分开保存。若不足两次额度，不启动 C。替换 manifest 会开启新实验。预算按实验累计，开始前扣除其他实验花费。
- 非流式首份可用建议与报告完成时间相同。C 的 cv_ms 截至 quick 阶段入口，含落盘。成功任务耗时用最近秩 P50/P95。按生成请求统计一次合规率，含网络失败，QC 拒绝另入整组失败率。费用按 config/models.yaml 的 2026-10-22 历史配置估计，含失败重试，缺 usage 置空。运行前按[官方价格](https://api-docs.deepseek.com/quick_start/pricing)复核，实际账单优先。无法判断远端冷热启动。样本很小时同时阅读原始值。

## 双人独立盲评

单独给每位获授权评员一份去来源的 ratings.csv、编号对应的原图和偏好。保管员留存 key.json，评员不可见。每人使用独立导出目录和不同 --seed，slot 已按组打乱。固定每组 3 条，不截断具体做法。篇幅、写作风格可能泄露来源。仅完整三联参与偏好评估，另报全部失败。先独立打分再讨论分歧，每份单独 --score，保留原始一致率。无模型裁判。

逐项拆出可核实的事实主张 claims。与照片或偏好明确冲突计 false，无从观察且未说明假设计 unsupported，二者互斥，各除以总主张数。审美偏好不计事实。三条之间三对逐一核查不能同时满足的要求，记 conflicting_pairs。preferred 每组三行至多一行填 1，其余填 0，可全部弃权。notes 写判据，避免姓名。空分母不报比例。

|评分|1|2|3|4|5|
|---|---|---|---|---|---|
|具体性|只有评价|只说部位|有方向|给出部位与操作细节|三条均有细节及可观察目标|
|可执行性|没有行动|只说去咨询|能做第一步|步骤与资源清晰|三条均可按预算执行并验证|
|个性化|违背偏好|完全通用|关联一条证据|结合照片及偏好|逐条对应证据并解释取舍|
|不确定性|断言不可见特征|无依据精确数值|笼统提醒|点明影响来源|逐项限定并给复测或试戴方法|

预先约定先看全样本失败与事实错误，再看完整组的行动性、偏好和成本。建议质量未赢或修复代价过大时，保留可独立验证的测量与交互，暂缓扩展生成内容。小样本不推及总体。

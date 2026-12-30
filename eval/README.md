# BeautyAI · 从自拍条件到输出可靠性

[实测](reports/eval_report.md) · [运行元数据及汇总](reports/eval_summary.json) · [逐次状态和耗时](reports/attempts.json) · [逐条件指标](reports/metric_deltas.json) · [模型对照与盲评](COMPARISON.md)

## 怎样复现

在仓库根目录、已激活的 Python ≥3.11 虚拟环境中运行。复现实测所用版本和权重哈希见汇总文件。不同 CPU、依赖和模型可能产生差异。

```bash
python -m pip install -e ".[pipeline,api,dev]"
make models
python -m pytest eval/test_cv.py -q
python -m eval.cv_benchmark --mode repeat --repeats 3
python -m eval.cv_benchmark --mode perturb
python -m eval.cv_benchmark --mode all --seed 42 --resume
```

默认关闭 Ridge，能复现真实质检、脸型启发式、颜色信号、各正脸测量和 D36 几何分。**若已获授权且已持有对应研究文件**，将环境变量 `BEAUTYAI_RIDGE_ARTIFACT` 指向本地模型，运行 `python -m eval.cv_benchmark --mode all --seed 42 --ridge-research --resume`。校验依据见 [配置](../config/attractiveness.yaml) 及 [D42](../docs/DECISIONS.md)。只在本地非生产环境的合成数据上开放研究路径，无排名、商用或再分发许可推论。权重和逐人预测不入库。

使用应用的 `run_pipeline(cv_only=True)`，强制真实 QC。每个案例单独调用，同进程串行，默认每项意外异常后再试 1 次，拒绝不重试，最坏总次数不超过 `--max-attempts 120`。无外部推理。结果仅落在忽略目录 `runs/eval-cv/<指纹>/`。指纹含 Git 基线、本地源和配置摘要、实验参数、输入及模型摘要。保留首次结果，`--resume` 只续未完成工作，已完成运行仅重建汇总。新种子会另起运行并改变扰动顺序。checkpoint 含逐次原始指标，限本地访问，按授权期限清理。仓库只收录合成数据的状态日志和指标变化统计。

## 实测范围与限制

- `demo-front-v1` 仅使用 [001](../examples/demo_cases/person-001/provenance.json) 与 [002](../examples/demo_cases/person-002/provenance.json) 的 published_images.front。项目方 2026-10-24 明确批准的虚构合成人物。核对 JPG 哈希，排除仅可展示的 WebP。两张图无真实准确度标签，不能代表独立用户。
- 同一张图三次，后两次与首次配对。常规 8 类共 13 个条件，每次仅改变一项。亮度、对比度为 Pillow 系数。色温用 R 和 B 增益反向变化模拟，不能解释为色温开尔文或肤色季型。裁剪比例指每边裁掉的比例，旋转单位为度，分辨率指长边像素，模糊指高斯半径。极暗与极低分辨率单列压力测试。参数在汇总中完整记录。
- 每项统计以成功且有该项的样本对为分母。每个指标使用[注册表](../config/face_metrics.yaml)原单位计算绝对差，分开报告可比较数量。shape_equal 为启发式第一候选相等指示量，mean 为一致率。Ridge 对比 1–10 一位小数的显示分，0 差异不说明舍入前完全相同。几何分单列。样本相关，不能将 36 次当作 36 人。
- 观察到原图重跑显示分不变，但四边各裁 12% 时最大差 0.4，两张均通过 QC。皮肤 b* 在调色时最大差 9.3，冷偏移未触发警告。亮度提高 15% 两张均因过曝拒绝。应保留统一构图、自然光复拍建议，避免跨照片比较小分差。无依据据此制定新阈值。
- 真人跨拍、模型生成、风格与发型一致性、盲评、线上成本均 **NOT MEASURED**。合成扰动无法替代真实用户跨设备独立重拍。

## 跨照片输入与采集

仅在取得明确同意后招募成年志愿者。单独记录用途、保存期限、退出和删除途径，分开保管同意记录与数据。每人使用匿名编号，首次正脸为基线，另拍至少一张。固定背景、表情、构图和用户目标后，分轮只改变设备、日期或光线中一项，记录条件。保留质检失败，禁止用重编码或裁剪代替独立重拍。示例是格式说明，未采集真人。

```json
{"subjects":[{"id":"s001","consent_local_cv":true,"independent_captures":true,"captures":[
  {"file":"a.jpg","device":"d1","session":"t1","light":"day","setting":"indoor"},
  {"file":"b.jpg","device":"d1","session":"t2","light":"day","setting":"indoor"}
]}]}
```

将清单和图片放在 `data/study/` 下。运行 `python -m eval.cv_benchmark --mode cross --cross data/study/manifest.json --resume`。逐主体与第一张比较，按可比较图片对汇总。脚本拒绝同字节图片，无法认证独立拍摄或验证同意真实性。此模式不发送照片、不计算 Ridge。条件分层可分别准备清单。

## 已有完整报告的重复与跨拍指标

须另有授权、同一生成配置并留存失败。将清单 `{"consent_local_eval":true,"experiment":"repeat","groups":[["a.json","b.json",null]]}` 及已授权的 passport 文件置于 `data/study/`，运行 `python -m eval.passport_metrics data/study/reports.json`。独立拍摄填 cross，夹具填 simulated。每组首份为基准，失败用 null。校验 Schema，核对上下文、模型、Prompt、规则版本。输出有效份数 / 总尝试、可比较对数、模型脸型与冷暖、风格首选和双向前二一致性、款式库 ID 与 Top3 类别集合 Jaccard、各维度绝对差。输出仅限本地。单元测试只验证计算，不是模型实测。

## 错误分类与决策

|类型|本次证据或后续判断|处理|
|---|---|---|
|人脸检测失败|无人工真值，不估检出率|检查人数、遮挡、正面方向后重拍|
|几何不稳|裁剪改变显示分及长宽比|保留原图统一构图，跟踪 #87|
|拍摄干扰|过曝、过暗、分辨率不足均出现拒绝|复查拒绝原因，指导重拍|
|色彩误判|只观察到 b* 偏移，未判季型对错|用自然光重拍并复核色彩|
|无依据推断|后续标注不可见事实|引用可见证据，信息缺失时撤回结论|
|建议冲突|核对多个模块及偏好约束|校验后标注冲突和备选|
|个性化不足|盲评检查换人后建议能否照搬|补充具体特征与执行动作|
|格式错误|校验 JSON 和字段契约|修复一次，保留原始失败率|
|过度精确|单张图无法校准真实尺度|标注参考估算和试戴限制|
|预览身份偏移|本轮未生成新图|检查关键区域及人工感知，失败不展示|
|请求与超时|本轮未执行线上模型调用|分开统计失败、重试和预算|

## 独立进程复跑

首次测量的 36 条记录以断点恢复后生成汇总，报告模块完成后用另一进程再次从头运行。两次使用同一输入和扰动，不能合并为更多样本。两次 metric_deltas.json 的 SHA256 同为 `5a7865fccdc671915bf04e0879e5dad2e81ab7f179d376f5c59f050da86ae8d8`（原始 UTF-8、Windows CRLF）。[复跑汇总](reports/replication_summary.json) 及 [逐次状态](reports/replication_attempts.json) 另存。首个输入耗时由 3818.5 ms 变为 8429.66 ms，后续 29 条有效输入 P50 由 800.04 ms 变为 789.16 ms，P95 由 967.38 ms 变为 1124.53 ms。未控制系统负荷，不能作为线上响应时间或优化收益。

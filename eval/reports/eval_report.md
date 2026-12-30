# CV 实测 · 本地研究

授权合成正脸 JPEG，非真人复拍。
共 2 个主体，36 次输入，QC 记录 {'ok': 26, 'reject': 6, 'warn': 4}。无模型生成、线上耗时或准确率结论。重复使用相同原图，比较均以该主体首次输入为基线。

|条件|可比较 Ridge 对数 / 计划|显示分最大绝对差|脸长宽比最大绝对差|皮肤 b* 最大绝对差|脸型首选一致率|
|---|---|---|---|---|---|
|blur_1.5|2 / 2|0.1|0.0077|0.3|1|
|brightness_0.8|2 / 2|0.1|0.0051|3.1|1|
|brightness_1.15|0 / 2|—|—|—|—|
|contrast_0.85|2 / 2|0.0|0.0034|3.0|1|
|contrast_1.15|2 / 2|0.0|0.007|3.1|1|
|crop_0.05|2 / 2|0.1|0.0088|0.0|1|
|crop_0.12|2 / 2|0.4|0.023|0.1|1|
|jpeg_55|2 / 2|0.1|0.0031|0.1|1|
|perturb|24 / 26|0.4|0.023|9.3|1|
|repeat|4 / 4|0.0|0.0|0.0|1|
|resolution_640|2 / 2|0.0|0.0045|0.3|1|
|rotation_-4|2 / 2|0.1|0.0053|0.1|1|
|rotation_4|2 / 2|0.1|0.0078|0.1|1|
|stress|0 / 4|—|—|—|—|
|stress_dark_0.2|0 / 2|—|—|—|—|
|stress_resolution_144|0 / 2|—|—|—|—|
|tint_-0.08|2 / 2|0.1|0.007|9.3|1|
|tint_0.08|2 / 2|0.1|0.0081|9.3|1|

空值表示不可比较。QC 拒绝、异常或缺失不按零变化处理。仅描述这些样本，不能推出人群稳定性。

## QC 与异常记录

- person-001 · stress_dark 0.2 · reject · underexposed, beauty_filter_suspect
- person-001 · stress_resolution 144 · reject · blurry
- person-001 · tint 0.08 · warn · overexposed
- person-001 · contrast 1.15 · warn · overexposed
- person-001 · brightness 1.15 · reject · overexposed
- person-002 · blur 1.5 · warn · blurry
- person-002 · tint 0.08 · warn · overexposed
- person-002 · stress_dark 0.2 · reject · underexposed, beauty_filter_suspect
- person-002 · brightness 1.15 · reject · overexposed
- person-002 · stress_resolution 144 · reject · blurry

## 运行耗时

仅计 run_pipeline(cv_only=True)，含本地文件读写、质检、几何、颜色和组装。首个输入含首次加载，后续为同进程，仅计产生测量的输入。按升序取第 ceil(p × n) 个值，小样本尾部不代表服务水平。
- first_in_process · n=1 · P50 3818.5 ms · P95 3818.5 ms
- subsequent · n=29 · P50 800.04 ms · P95 967.38 ms

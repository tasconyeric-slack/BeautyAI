import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import sample from "@/public/demo/generated/p001/manifest.json";
import s from "@/components/profile/information.module.css";

export const metadata = {
  title: "产品研究",
  description: "从一张自拍到一段剪发话术，了解形象护照如何分配视觉测量、模型推断与造型建议，以及拍摄条件如何改变结果。",
};

const pipeline = [
  ["照片质检", "同意后检查人数、姿态、曝光与清晰度。未通过时先引导重拍。"],
  ["免费测量", "MediaPipe 定位关键点，计算比例、取样颜色。获准的 Ridge 模型单独估分。"],
  ["解锁后分析", "视觉模型结合照片、测量和偏好生成候选建议。格式或引用有误时最多修复一次。"],
  ["规则与交付", "检查约束、排序并组装报告。试色在浏览器完成，生成发型图是独立请求。"],
];

const observations = [
  ["同图重跑", "每张跑 3 次，与首轮比较的 4 对显示分差均为 0。"],
  ["裁掉四边", "每边裁 12% 后，十分制显示分最大变化 0.4，面长宽比最大变化 0.023。"],
  ["偏移色温", "红蓝通道反向调整 8%，皮肤取样的黄蓝轴 b* 最大变化 9.3。无法据此判断季型对错。"],
  ["提高亮度", "亮度提高 15% 后，两张都因过曝被拒绝。拒绝样本保留在分母中，分差留空。"],
];

function Chapter({ number, title, children }: { number: string; title: string; children: ReactNode }) {
  return <section className="grid gap-5 border-b border-rule py-8 md:grid-cols-[2fr_3fr] md:gap-12 md:py-12">
    <h2 className="font-serif text-2xl leading-relaxed">
      <span className="mb-2 block font-mono text-xs tracking-widest text-accent">{number}</span>{title}
    </h2>
    <div className="space-y-4 text-[15px] leading-[1.95] text-ink-soft">{children}</div>
  </section>;
}

export default function CaseStudy() {
  const hair = sample.previews[0];
  return <article className={s.page}>
    <header className={`${s.header} grid items-center gap-8 lg:grid-cols-[1.15fr_1fr] lg:gap-14`}>
      <div>
        <span className="font-mono text-xs tracking-[.16em] text-accent">01 / BEAUTYAI · 产品研究</span>
        <h1>一张自拍，能帮你<br />说清想剪的发型吗？</h1>
        <p className="mt-5 max-w-lg text-[16px] leading-8 text-ink-soft">“显得更精神”很难直接告诉理发师。形象护照把这个愿望拆成分线、发尾、长度和每天愿意花的打理时间。先在同一张脸上比较，再带走一段剪发话术。</p>
        <nav aria-label="产品体验" className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
          <Link className="rounded-full bg-accent px-5 py-3 text-[var(--ap-on-primary)]" href="/report/sample">看完整示例</Link>
          <Link className="py-3 underline underline-offset-4" href="/start">开始测评</Link>
          <a className="py-3 underline underline-offset-4" href="https://github.com/tasconyeric-slack/BeautyAI">GitHub ↗</a>
        </nav>
      </div>
      <figure>
        <div className="grid grid-cols-2 gap-1 overflow-hidden rounded-lg">
          <Image src={hair.before.url} width={1088} height={1456} unoptimized alt="合成示例人物原始中分直发" />
          <Image src={hair.after.url} width={1088} height={1456} unoptimized alt={hair.title} />
        </div>
        <figcaption className="mt-3 text-xs leading-6 text-muted">AI 合成人物 · 左为原图，右为预先生成的{hair.title}。<Link className="inline-block text-accent underline underline-offset-4" href="/report/sample#studio">切换方案 ↗</Link></figcaption>
      </figure>
    </header>

    <Chapter number="02" title="为什么保留评分，却先讲改变？">
      <p>评分可能吸引第一次点击。这仍是获客假设。分数只反映模型对照片的判断，排名的参照是特定照片样本，无法推及所有人。</p>
      <p>对准备剪发、换眼镜的人，更重要的是下一步做什么。报告先讲值得尝试的改变，再让读者按需展开细节。<Link className="text-accent underline underline-offset-4" href="/report/sample#current-hair-choice">看看怎么对理发师说</Link></p>
    </Chapter>

    <Chapter number="03" title="照片能量到什么，模型能建议什么？">
      <ol className="border-l border-rule pl-6">
        {pipeline.map(([label, detail]) => <li key={label} className="relative pb-4 last:pb-0">
          <span aria-hidden className="absolute top-3 -left-[29px] size-[9px] rounded-full bg-accent" />
          <b className="font-medium text-ink">{label}</b><p>{detail}</p>
        </li>)}
      </ol>
      <p>规则可以拦住与“不染发”冲突的提议，无法保证你喜欢这个发型。形象实验室让用户自己对比，镜框叠加只能看轮廓，选购前仍需试戴。</p>
    </Chapter>

    <Chapter number="04" title="同一张脸，换个裁剪会怎样？">
      <p>本地用两张授权合成正脸测试冻结的 Ridge 研究模型。36 次输入含 6 次原图、26 次常规扰动、4 次极端条件。质检通过 26 次，警告 4 次，拒绝 6 次。</p>
      <dl className="divide-y divide-rule border-y border-rule">
        {observations.map(([label, detail]) => <div key={label} className="grid grid-cols-[4.2em_1fr] gap-4 py-3">
          <dt className="font-medium text-accent">{label}</dt><dd>{detail}</dd>
        </div>)}
      </dl>
      <p>常规扰动有 24 对可比较。结果支持提醒用户保持构图、尽量在自然光下复拍。样本不足以设定新阈值，也无法证明真人跨照片稳定。</p>
      <p>直接问通用模型会不会一样好？计划把普通提问、专业提示和完整流程的前三条建议打乱，盲评依据、个性化和可执行性。尚无真实对照结果。</p>
    </Chapter>

    <Chapter number="05" title="先拿到测量，再决定要不要生成">
      <p>线上 API 用一张合成正脸实测，从提交到首次轮询读到免费结果用时 13.132 秒，包含网络和等待。返回评分、参考排名和六项指标。删除后报告与原图均返回 410。</p>
      <p>完整报告和生图另行触发。服务声明使用 DeepSeek 和 Qwen，本轮未实测生成耗时、成功率或费用。单份成本要计入失败和修复消耗，再除以成功份数。</p>
    </Chapter>

    <Chapter number="06" title="一次造型决策，值得付费吗？">
      <p>先用不同来源标记比较“看评分”和“找造型”两种内容带来的测评开始率，再跟踪谁查看建议、复制话术或使用披布。公开示例与真实测评分开统计。</p>
      <p>剪发是低频决策，单次试戴比订阅更值得先验证。要结合价格兴趣和事后访谈，确认用户是否真的带着建议去剪发。尚无付费转化证据。</p>
    </Chapter>

    <Chapter number="07" title="什么时候值得再加功能？">
      <p>如果大家只看分数就离开，先核对建议入口和可信度。若访谈反复出现“两款都能剪，怎么选”，再验证方案比较。胶囊衣橱和通用对话需要持续录入与维护，现阶段缺乏需求证据。</p>
      <p className="text-sm text-muted">核查依据 · 仓库中的 eval/reports/eval_report.md 与 docs/production-audit.md。复跑同一组输入不增加独立样本数。</p>
    </Chapter>
  </article>;
}

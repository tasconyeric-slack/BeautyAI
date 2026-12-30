"use client";

import { useState } from "react";
import { DrapeStage } from "@/components/color/drape-stage";
import { toChips } from "@/components/color/helpers";
import { useDrape } from "@/components/color/use-drape";
import { CompareView, HoldButton, useHold } from "@/components/ds";
import { useStudioCanvas } from "@/components/studio/use-studio-canvas";
import { colorGroups } from "@/lib/adapters";
import type { DemoCase } from "@/lib/fixtures/demo_cases";
import { DEFAULT_EYEWEAR, FRAME_SHAPES } from "@/lib/tint/eyewear";
import manifest from "@/public/demo/generated/p001/manifest.json";

const option = "inline-flex items-center justify-center gap-2 rounded-full border border-rule px-4 min-h-11 text-sm aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:text-white";
const tools = ["数字披布", "发型对比", "镜框试戴"] as const;

// The approved photos in this manifest are bound only to the published P001 sample.
export function SampleStudio({ demo }: { demo: DemoCase }) {
  const [tool, setTool] = useState<typeof tools[number]>("数字披布");
  if (demo.key !== "p001") return null;
  return <section id="studio" aria-labelledby="studio-title" className="no-print mx-auto max-w-5xl scroll-mt-16 border-t border-rule px-5 py-8 md:py-14">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <h2 id="studio-title" className="font-serif text-2xl md:text-3xl">形象实验室</h2>
      <a href="#current-hair-choice" className="text-sm underline underline-offset-4">查看剪发话术 ↗</a>
    </div>
    <p className="mt-2 text-sm text-muted">同一位 AI 合成人物 · 无需上传，切换时不调用模型。</p>
    <div className="my-5 flex flex-wrap gap-2">
      {tools.map(t => <button key={t} type="button" className={option} onClick={() => setTool(t)} aria-pressed={t === tool}>{t}</button>)}
    </div>
    <div className="grid items-center gap-5 md:grid-cols-[1.4fr_1fr] md:gap-12">
      {tool === "数字披布" ? <Drapes demo={demo} /> : tool === "发型对比" ? <Hair /> : <Frames demo={demo} />}
    </div>
  </section>;
}

function Drapes({ demo }: { demo: DemoCase }) {
  const drape = useDrape();
  const [choice, setChoice] = useState(0);
  const [favor, neutral, caution] = colorGroups(demo.passport).map(g => toChips(g.colors, g.key));
  const pairs = [
    { label: "冷暖对比", chips: [favor[3], caution[2]], note: "比较柔雾玫瑰和灰紫。观察哪一侧更衬唇色，也留意明度和饱和度的影响。" },
    { label: "深浅对比", chips: [neutral[0], neutral[2]], note: "比较燕麦白和炭灰。深色会加强轮廓感，浅色更柔和，你偏好哪种？" },
    { label: "通勤配色", chips: [favor[0], favor[6]], note: "交换燕麦与藏青的上下装位置，先看哪种颜色更适合靠近脸部。" },
  ];
  const current = pairs[choice];
  return <>
    <DrapeStage {...drape} shown={current.chips} />
    <div>
      <div className="flex flex-wrap gap-2">{pairs.map((pair, i) =>
        <button type="button" key={pair.label} className={option} data-sample-drape={i} aria-pressed={choice === i} onClick={() => setChoice(i)}>
          <span className="flex">{pair.chips.map(chip => <span aria-hidden key={chip.hex} className="size-4 rounded-full border border-black/10" style={{ background: chip.hex }} />)}</span>{pair.label}
        </button>)}</div>
      <p aria-live="polite" className="mt-4">{current.note}</p>
      <p className="mt-3 text-sm text-muted">从示例报告取色，在浏览器内叠加近脸色块。光线和屏幕会影响观感。</p>
    </div>
  </>;
}

function Hair() {
  const [choice, setChoice] = useState(0);
  const [error, setError] = useState(false);
  const preview = manifest.previews[choice];
  return <>
    <div className="mx-auto w-full max-w-[310px]" onErrorCapture={() => setError(true)}>
      {error ? <p role="status">示例图片加载失败，请切换方案或刷新重试。</p> :
        <CompareView key={choice} label={preview.title} beforeSrc={preview.before.url} afterSrc={preview.after.url} aiLabel="AI 预生成示例" />}
    </div>
    <div>
      <div className="flex flex-wrap gap-2">{manifest.previews.map((p, i) =>
        <button type="button" key={p.target} data-sample-hair={p.target} className={option} aria-pressed={choice === i} onClick={() => { setChoice(i); setError(false); }}>{p.title}</button>)}</div>
      <p aria-live="polite" className="mt-4">{choice === 0 ? "观察侧分和发尾内扣对脸部轮廓的影响。" : "这张示例的发尾略低于齐颌目标，剪发前请与发型师确认长度。"}</p>
      <p className="mt-3 text-sm text-muted">两款均为历史生成图，用于比较方向。具体长度和打理方式请参考报告里的剪发话术。</p>
    </div>
  </>;
}

function Frames({ demo }: { demo: DemoCase }) {
  const [shape, setShape] = useState(DEFAULT_EYEWEAR.shape);
  const hold = useHold();
  const { canvas, status, eyewearReason } = useStudioCanvas({
    id: demo.id, front: demo.photos.front, geometry: demo.geometry, expired: false, fixture: true,
    hair: null, hex: null, strength: 0, holding: hold.holding,
    layers: { drape: null, blush: null, lip: null, eyewear: { ...DEFAULT_EYEWEAR, shape } },
  });
  return <>
    <div className="mx-auto flex w-full max-w-[310px] flex-col items-center gap-3">
      <canvas ref={canvas} className="aspect-[68/91] w-full rounded-xl" aria-label="示例人物镜框叠加效果" />
      <HoldButton holding={hold.holding} props={hold.props} disabled={status !== "ready"} />
    </div>
    <div>
      <div className="flex flex-wrap gap-2">{FRAME_SHAPES.map(f =>
        <button type="button" key={f.id} className={option} aria-pressed={shape === f.id} onClick={() => setShape(f.id)}>{f.name}</button>)}</div>
      <p className="mt-4" role="status">{status === "loading" ? "准备示例中…" : eyewearReason ? "暂时无法显示镜框，请刷新重试。" : "比较镜框上沿和眉形的关系，再看框角如何改变面部线条。"}</p>
      <p className="mt-3 text-sm text-muted">浏览器根据示例照片的眼部位置叠加镜框。尺寸、鼻托与佩戴舒适度请以实际试戴为准。</p>
    </div>
  </>;
}

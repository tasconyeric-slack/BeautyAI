"use client";

import * as React from "react";
import { funnel, type FunnelEvent } from "@/lib/funnel";

const choices = [
  ["hair", "选发型"], ["glasses", "挑眼镜"], ["clothes", "搭衣服"], ["preview", "看效果图"],
  ["compare", "对比改变前后"], ["features", "了解评分与面部特点"], ["none", "暂时不需要"],
] as const;

export function ReportPulse({ mode }: { mode: "sample" | "free" | "full" }) {
  const [need, setNeed] = React.useState("");
  const [interested, setInterested] = React.useState(false);
  const price = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    void funnel(mode === "sample" ? "sample_report_view" : "report_view");
    if (mode === "full") void funnel("full_report_view");
    const click = (e: MouseEvent) => {
      if (!(e.target instanceof Element) || !e.target.closest("#studio button")) return;
      void funnel("studio_use");
      if (e.target.closest("[data-sample-drape]")) void funnel("drape_use");
      if (e.target.closest('[data-sample-hair][aria-pressed="false"]')) void funnel("hair_option_change");
    };
    if (mode === "sample") document.addEventListener("click", click, true);
    const observers: IntersectionObserver[] = [];
    function watch(node: Element | null, event: FunnelEvent) {
      if (!node || typeof IntersectionObserver === "undefined") return;
      const observer = new IntersectionObserver(entries => {
        if (!entries.some(entry => entry.isIntersecting)) return;
        void funnel(event);
        observer.disconnect();
      });
      observers.push(observer);
      observer.observe(node);
    }
    watch(document.querySelector('[data-testid="free-score"],[data-testid="learned-score"]'), "score_view");
    watch(document.querySelector('[data-testid="report-improvements"]'), "recommendation_view");
    watch(price.current, "price_view");
    return () => {
      document.removeEventListener("click", click, true);
      observers.forEach(o => o.disconnect());
    };
  }, [mode]);

  return <aside className="no-print mx-auto my-8 max-w-3xl border-t border-rule px-5 py-7 text-sm">
    <h2 className="font-serif text-xl">下一步，你最想做什么？</h2>
    <p className="my-2 text-xs text-muted">可跳过 · 仅用于了解需求</p>
    {need ? <p role="status">谢谢你的反馈。你选择了「{need}」。</p> :
      <div className="flex flex-wrap gap-2">{choices.map(([key, label]) =>
        <button key={key} type="button" className="min-h-11 rounded-full border border-rule px-4 hover:bg-paper-sunk"
          onClick={() => { setNeed(label); void funnel("next_need", key); }}>{label}</button>)}</div>}
    {process.env.NEXT_PUBLIC_PRICE_SURVEY === "1" && mode === "free" &&
      <div ref={price} className="mt-6 rounded-xl bg-paper-sunk p-4">
        <h3>单独试发型 · 需求调研</h3>
        <p className="my-2">设想以 ¥9.9 单独生成三款发型效果图。此方案尚未开放，点击不收费，不会下单或生成图片。</p>
        <button type="button" className="min-h-11 underline" disabled={interested}
          onClick={() => { setInterested(true); void funnel("price_view"); void funnel("price_interest"); }}>
          {interested ? "谢谢你的反馈" : "我有兴趣"}
        </button>
      </div>}
  </aside>;
}

"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Check, Pause, Play, Bookmark, RotateCcw } from "lucide-react";
import { Hero } from "@/components/home/hero";
import { camera, focusBox, type Chapter, type HeroView, type HomeChoice } from "@/components/home/model";
import { MetricLines } from "@/components/home/overlay";
import { useSize } from "@/components/home/use-size";
import { HoldButton, useHold } from "@/components/ds/HoldButton";
import { SampleReport } from "@/components/report/sample-report";
import { demoCaseByKey } from "@/lib/fixtures/demo_cases";
import { learnedScore } from "@/lib/adapters";
import { PredictedScoreHero } from "@/components/profile/score-hero";
import heroStyles from "@/components/home/home.module.css";
import s from "./design-motion.module.css";

type View = "home" | "report" | "studio";
const route = (view: View) => `/dev/design-motion${view === "home" ? "" : `?view=${view}`}`;
const image = (key: string) => `/demo/generated/p001/${key === "orig" ? "safe-before" : `${key}-after`}.jpg`;
const titles = ["先看轮廓", "再看重心", "找到配色"];
const subscribe = (change: () => void) => {
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", change);
  return () => mq.removeEventListener("change", change);
};

/** Shared art direction across the continuous home, the existing R2 report and a Studio interaction study. */
export function DesignMotion({ hero, readings, choices = [], view, production = false, uploadHref = "/start", headline, subtitle }: { hero: HeroView; readings: Chapter[]; choices?: HomeChoice[]; view: View; production?: boolean; uploadHref?: string; headline?: string; subtitle?: string }) {
  const pageRoute = (target: View) => production ? target === "report" ? "/report/sample" : target === "studio" ? "/report/sample#studio" : "/" : route(target);
  const root = useRef<HTMLDivElement>(null);
  const reduced = useSyncExternalStore(subscribe, () => window.matchMedia("(prefers-reduced-motion: reduce)").matches, () => true);
  const [autoplay, setAutoplay] = useState(true);
  const auto = autoplay && !reduced;
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const observer = new IntersectionObserver(entries => entries.forEach(entry => {
      if (entry.isIntersecting) { entry.target.setAttribute("data-motion-seen", "true"); observer.unobserve(entry.target); }
    }), { threshold: 0.08 });
    el.querySelectorAll("[data-reveal], [data-chapter]").forEach(item => observer.observe(item));
    el.dataset.motionReady = "true";
    const sync = () => { el.dataset.hidden = String(document.hidden); };
    const heroSection = el.querySelector('[aria-labelledby="home-title"]');
    const heroObserver = new IntersectionObserver(([entry]) => { el.dataset.heroVisible = String(entry.isIntersecting); }, { threshold: 0.08 });
    if (heroSection) heroObserver.observe(heroSection);
    sync(); document.addEventListener("visibilitychange", sync);
    return () => { observer.disconnect(); heroObserver.disconnect(); document.removeEventListener("visibilitychange", sync); };
  }, [view]);
  return <div ref={root} className={`${s.root} ${heroStyles.root}`} data-design-motion data-auto={auto} data-view={view}>
    <style>{`body:has([data-design-motion])>header,body:has([data-design-motion])>footer{display:none}`}</style>
    {view === "home" && <Hero v={hero} uploadHref={uploadHref} headline={headline} subtitle={subtitle} />}
    <div className={s.content}>
    <header className={s.nav}>
      <Link href={pageRoute("home")} className={s.wordmark}>BeautyAI <span>形象护照</span></Link>
      <nav aria-label="体验页面">
        {([ ["home", "首页"], ["report", "示例报告"], ["studio", "形象实验室"] ] as const).map(([key, label]) =>
          <Link key={key} href={pageRoute(key)} aria-current={view === key ? "page" : undefined}>{label}</Link>)}
      </nav>
      <Link href={uploadHref} className={s.navCta}>免费测评 <ArrowUpRight size={14} /></Link>
    </header>
    <div>
      {view === "home" ? <>
        <ReadingStory hero={hero} readings={readings} reportHref={pageRoute("report")} />
        {choices.length > 0 && <section className={s.choicesSection} aria-label="个性化建议示例">
          <div className={s.editorialHead} data-reveal><p className={s.eyebrow}>FIND WHAT WORKS FOR YOU</p><h2>不是套用流行公式，<br /><em>而是找到适合你的答案。</em></h2><p>一个发型、一副眼镜、一种颜色，都可能改变整体印象。<br />BeautyAI 从你的面部特征出发，帮你找到更适合的造型方向，让每一次改变都有理由。</p></div>
          <p className={s.exampleLabel}>同一位面部测量示例的个性化建议 · AI 合成肖像，真实流程分析</p>
          <div className={s.choiceCards}>{choices.map(ch => <article key={ch.id} data-reveal>
            <p className={s.eyebrow}>{ch.categoryZh} / 推荐改变</p><h3>{ch.action}</h3>
            <dl><div><dt>为什么适合</dt><dd>{ch.why}</dd></div><div><dt>怎么做</dt><dd>{ch.howTo[0]}</dd></div></dl>
          </article>)}</div>
          <p className={s.choiceFoot}>看见特点 · 理解原因 · 找到改变</p>
        </section>}
        <section className={s.takeaway}>
          <div data-reveal><p className={s.eyebrow}>YOUR PERSONAL BEAUTY REPORT</p><h2>一份报告，<br /><em>找到属于你的变美方向。</em></h2><p>不再为「我适合什么」反复纠结。<br />从颜值评分、面部分析到发型、眉形、妆容和配色建议，把分散的想法整理成一份清晰、具体的个人形象报告。</p><Link href={pageRoute("report")} className={s.button}>查看完整示例报告 <ArrowUpRight size={17} /></Link></div>
          <PublishedReportPreview />
          <div className={s.planLine} data-reveal>{[["01", "了解自己的优势", "发现你的面部特征与个人辨识度。"], ["02", "找到更适合的风格", "了解哪些发型、配色和造型更能突出你的特点。"], ["03", "知道下一步怎么做", "从最值得尝试的改变开始，逐步建立自己的形象风格。"]].map(([n, title, detail]) => <div key={n}><span>{n}</span><h3>{title}</h3><p>{detail}</p></div>)}</div>
        </section>
        <section className={s.closing} data-reveal><p className={s.eyebrow}>YOUR BEAUTY, YOUR WAY.</p><h2>更好的形象，<br /><em>从更了解自己开始。</em></h2><p>发现你的优势，找到适合你的改变。</p><Link href={uploadHref} className={s.button}>开始我的形象分析 <ArrowUpRight size={18} /></Link></section>
      </> : view === "report" ? <div className={s.reportPage}><div className={s.pageHeading}><p className={s.eyebrow}>YOUR AESTHETIC PASSPORT</p><p>同一套视觉语言，从发现到理解。</p></div><SampleReport variant="p002" /></div>
        : <section className={s.studioPage}><div className={s.pageHeading}><p className={s.eyebrow}>Look Studio</p><h1>试一种可能，<em>找到自己的选择。</em></h1><p>发型与配色在同一处比较；保存你想继续尝试的方向。</p></div><Studio auto={auto} /></section>}
    </div>
    <footer className={s.footer}><Link href={pageRoute("home")} className={s.wordmark}>BeautyAI <span>形象护照</span></Link><p>看见自己的美，找到适合自己的风格。</p><div><Link href="/about">照片与隐私</Link><Link href="/about">关于 BeautyAI</Link></div></footer>
    <aside className={s.reviewBar} aria-label="动态播放设置"><span>{production ? "浏览节奏" : "R3.1 / 体验稿"}</span><button type="button" onClick={() => setAutoplay(v => !v)} aria-pressed={auto}>{auto ? <Pause size={13} /> : <Play size={13} />}{reduced ? "已跟随减少动态设置" : auto ? "暂停动态" : "播放动态"}</button></aside>
    </div>
  </div>;
}

function PublishedReportPreview() {
  const sample = demoCaseByKey("p001");
  if (!sample) return null;
  const score = learnedScore(sample.passport);
  return <section className={s.reportPreview} aria-label="完整报告示例" data-reveal>
    <div className={s.previewIdentity}><img src={sample.photos.front} alt="公开完整报告的示例肖像" width={160} height={200} loading="lazy" /><div><p className={s.eyebrow}>公开报告示例</p><p>AI 合成示例 · 独立于上方测量肖像</p></div></div>
    {score && <PredictedScoreHero view={score} />}
    <div className={s.previewStrengths}><h3>你的优势是什么</h3><ul>{sample.passport.analysis.works.slice(0, 2).map(w => <li key={w.text}>{w.text}</li>)}</ul></div>
  </section>;
}

function ReadingStory({ hero, readings, reportHref }: { hero: HeroView; readings: Chapter[]; reportHref: string }) {
  const story = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  useEffect(() => {
    const el = story.current;
    if (!el) return;
    const steps = Array.from(el.querySelectorAll<HTMLElement>("[data-reading-step]"));
    let frame = 0;
    const update = () => {
      frame = 0;
      const pinnedBottom = el.querySelector<HTMLElement>(`.${s.pinnedPortrait}`)?.getBoundingClientRect().bottom ?? 0;
      const line = innerWidth < 768 ? Math.min(innerHeight * 0.85, pinnedBottom + (innerHeight - pinnedBottom) * 0.45) : innerHeight * 0.56;
      let next = 0;
      steps.forEach((step, i) => { if (step.getBoundingClientRect().top < line) next = i; });
      setActive(next);
      const r = el.getBoundingClientRect();
      el.style.setProperty("--reading-progress", String(Math.max(0, Math.min(1, (innerHeight * 0.3 - r.top) / Math.max(1, r.height - innerHeight * 0.6)))));
    };
    const queue = () => { if (!frame) frame = requestAnimationFrame(update); };
    update(); addEventListener("scroll", queue, { passive: true }); addEventListener("resize", queue);
    return () => { cancelAnimationFrame(frame); removeEventListener("scroll", queue); removeEventListener("resize", queue); };
  }, []);
  return <section className={s.readingSection} id="reading">
    <div className={s.editorialHead} data-reveal><p className={s.eyebrow}>DISCOVER YOUR BEAUTY</p><h2>比一个分数更重要的，<br /><em>是了解分数背后的自己。</em></h2><p>你的五官有什么特点？面部比例是否协调？哪些特征构成了你的辨识度？<br />用更细致的分析，发现过去没有注意到的自己。</p></div>
    <p className={s.exampleLabel}>面部测量示例 · AI 合成肖像，真实流程测量</p>
    <div className={s.readingStory} ref={story}>
      <div className={s.pinnedPortrait}><MeasuredPortrait hero={hero} chapter={readings[active]} /><div className={s.readingProgress}><span style={{ transform: `scaleX(${(active + 1) / readings.length})` }} /></div><p className={s.photoFoot}><span>面部轮廓 · 五官比例</span><span>{String(active + 1).padStart(2, "0")} — {String(readings.length).padStart(2, "0")}</span></p></div>
      <div className={s.readingSteps}>{readings.map((ch, i) => <article key={ch.metricId} data-reading-step data-active={active === i}>
        <p className={s.eyebrow}>{String(i + 1).padStart(2, "0")} / {titles[i]}</p><h3>{ch.title}</h3><p className={s.readingValue}><span>{ch.metricName}</span><b>{ch.value}</b></p><p>{ch.seen}</p><div className={s.interpretation}><span>对风格的启发</span><p>{ch.means}</p></div>
        {ch.swatches && <div className={s.swatches}>{ch.swatches.map(color => <span key={color.name}><i style={{ background: color.hex }} />{color.name}</span>)}</div>}
      </article>)}</div>
    </div><Link href={reportHref} className={s.textLink}>探索完整分析报告 <ArrowUpRight size={17} /></Link>
  </section>;
}

function MeasuredPortrait({ hero, chapter }: { hero: HeroView; chapter: Chapter }) {
  const [ref, box] = useSize<HTMLDivElement>();
  const aspect = box.w && box.h ? box.w / box.h : 0.85;
  const cam = box.w ? camera(focusBox(chapter.overlay, aspect, 0.18), box.w, box.h, hero.plate.width, hero.plate.height, 1.38) : { tx: 0, ty: 0, s: 0.3 };
  return <div className={s.measuredPortrait} ref={ref}>
    <div className={s.camera} style={{ width: hero.plate.width, height: hero.plate.height, transform: `translate(${cam.tx}px,${cam.ty}px) scale(${cam.s})` }}>
      <img src={hero.plate.src} width={hero.plate.width} height={hero.plate.height} alt="面部解读，照片随阅读聚焦" loading="lazy" />
      <svg viewBox={`0 0 ${hero.plate.width} ${hero.plate.height}`} aria-hidden><MetricLines key={chapter.metricId} ov={chapter.overlay} unit={cam.s} /></svg>
    </div>
    <span className={s.metricTag} key={chapter.metricId}>{chapter.metricName}<b>{chapter.value}</b></span><span className={s.photoKicker}>面部特征分析</span>
  </div>;
}

function useVisible<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!ref.current) return;
    let inView = false;
    const sync = () => setVisible(inView && !document.hidden);
    const observer = new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; sync(); }, { threshold: 0.35 });
    observer.observe(ref.current);
    document.addEventListener("visibilitychange", sync);
    return () => { observer.disconnect(); document.removeEventListener("visibilitychange", sync); };
  }, []);
  return [ref, visible] as const;
}

/** A short visible-only sequence introduces the working controls, then leaves the choice to the visitor. */
function Studio({ auto, compact = false, production = false, uploadHref = "/start" }: { auto: boolean; compact?: boolean; production?: boolean; uploadHref?: string }) {
  const [ref, visible] = useVisible<HTMLDivElement>();
  const [hair, setHair] = useState("orig");
  const [tab, setTab] = useState("hair");
  const [scene, setScene] = useState(0);
  const [touched, setTouched] = useState(false);
  const [saved, setSaved] = useState(false);
  const [color, setColor] = useState(0);
  const hold = useHold();
  useEffect(() => {
    if (!auto || !visible || touched || scene >= 2) return;
    const timer = setTimeout(() => { setScene(v => v + 1); setHair("safe"); }, 3300);
    return () => clearTimeout(timer);
  }, [auto, visible, touched, scene]);
  const choose = (key: string) => { setTouched(true); setHair(key); setSaved(false); };
  const compare = scene === 2 && !touched;
  const hairName = hair === "safe" ? "偏分内扣中长发" : hair === "easy" ? "齐颌直发低维护" : "保留原有发型";
  const colors = [ ["米白", "#e8e2d7"], ["玫瑰", "#b97a78"], ["深青蓝", "#2f4858"] ];
  return <div className={s.studio} ref={ref} data-compact={compact} onPointerDown={() => setTouched(true)} onFocusCapture={() => setTouched(true)}>
    <div className={s.studioCanvas} style={{ "--palette-color": colors[color][1] } as CSSProperties}>
      <div className={s.studioMat} />
      <div className={s.studioPhoto} data-compare={compare}>
        <img src={image("orig")} alt="造型对比原图" width={1088} height={1456} loading="lazy" />
        <img src={image(hair)} alt={hair === "orig" ? "造型原图" : `${hairName}效果`} width={1088} height={1456} loading="lazy" style={{ opacity: hold.holding ? 0 : 1 }} />
        <span className={s.studioPhotoLabel}>{hold.holding || hair === "orig" ? "现在" : "尝试之后"}</span>
        {compare && <span className={s.studioCompareLine} aria-hidden />}
      </div>
      <div className={s.studioCanvasTop}><span>发型 · 配色</span><span>无眼镜</span></div>
      <div className={s.studioCanvasBottom}><span>{compare ? "左侧原图 / 右侧发型探索" : "同一张照片，探索不同方向"}</span><HoldButton holding={hold.holding} props={hold.props} disabled={hair === "orig"} /></div>
    </div>
    <div className={s.studioPanel}>
      <p className={s.eyebrow}>YOUR STYLE, YOUR CHOICE.</p><h3>留住自己，<br /><em>试一点不同。</em></h3>
      <div className={s.studioTabs} role="tablist" aria-label="造型选项">{[["hair", "发型"], ["color", "配色"], ["optional", "按需选镜"]].map(([key, label]) => <button key={key} type="button" role="tab" id={`${compact ? "mini" : "full"}-${key}`} aria-controls={`${compact ? "mini" : "full"}-panel`} aria-selected={tab === key} onClick={() => { setTab(key); setTouched(true); }}>{label}</button>)}</div>
      <div className={s.studioOptions} role="tabpanel" id={`${compact ? "mini" : "full"}-panel`} aria-labelledby={`${compact ? "mini" : "full"}-${tab}`}>
        {tab === "hair" ? <><p className={s.optionIntro}>选择一个方向，照片会在原位切换。</p>{[["orig", "现在", "保留原有发型"], ["safe", "稳妥", "偏分内扣中长发"], ["easy", "省心", "齐颌直发低维护"]].map(([key, label, name]) => <button type="button" key={key} className={s.hairOption} aria-pressed={hair === key} onClick={() => choose(key)}><span>{label}</span><b>{name}</b><i>{hair === key && <Check size={13} />}</i></button>)}<p className={s.optionDescription}>{hair === "orig" ? "保持原有发型也可以。先看看其他方向，再决定是否改变。" : hair === "safe" ? "用偏分和发尾的弧线调整轮廓。先试着看一看，再和发型师讨论。" : "自然短直发方向；此图长度略低于齐颌目标。把日常打理的习惯，也放进选择里。"}</p></>
          : tab === "color" ? <div className={s.colorStudy}><p>把颜色放在照片旁边，观察不同的搭配氛围。</p><div>{colors.map(([name, hex], i) => <button key={name} type="button" aria-pressed={color === i} onClick={() => { setColor(i); setSaved(false); }}><i style={{ background: hex }} />{name}</button>)}</div><p className={s.optionDescription}>此处演示近脸配色的版式与切换；照片保留原色。</p></div>
          : <div className={s.optionalGlasses}><span>可选探索</span><h4>平时戴眼镜，<br />再来选适合的镜框。</h4><p>人物默认不添加眼镜。选镜作为独立选项继续细化，先把关注点留给自己的轮廓与风格。</p></div>}
      </div>
      <div className={s.studioSave}><span>{saved ? "已保存到本次演示" : hairName}</span>{production ? <Link href={uploadHref} className={s.button}>用自己的照片试试 <ArrowUpRight size={16} /></Link> : <button type="button" className={s.button} onClick={() => setSaved(true)}>{saved ? <Check size={16} /> : <Bookmark size={16} />}{saved ? "已保存这个方向" : "保存这个方向"}</button>}{saved && <p role="status" className={s.savedNote}>已保留「{hairName}」。<button type="button" onClick={() => { setSaved(false); setHair("orig"); }}>再试一个方向 <RotateCcw size={12} /></button></p>}</div>
      <div className={s.studioSteps} aria-label="探索过程">{["选择", "比较", "保存"].map((label, i) => <span key={label} data-active={(saved ? 2 : compare || hold.holding ? 1 : 0) === i}><i>0{i + 1}</i>{label}</span>)}</div>
      <p className={s.demoNote}>{production ? "找到喜欢的方向，用自己的照片继续探索。" : "交互演示 · 使用已有示例图，保存仅在本页生效"}</p>
    </div>
    {compact && <div className={s.studioMobileSummary}><span>{scene === 0 ? "01 / 选择一个方向" : scene === 1 ? "02 / 看看发型变化" : "03 / 比较，再决定"}</span><p>{scene === 0 ? "保持现在，也是一种选择。" : scene === 1 ? "偏分内扣中长发" : "同一张照片，看见不同的可能。"}</p></div>}
  </div>;
}

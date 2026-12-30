/** Run on a build with fixture off. Never transmit analytics or submit an upload. */
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";

const base = process.env.BASE ?? "http://127.0.0.1:3102";
const shots = process.env.SHOTS;
if (shots) await mkdir(shots, { recursive: true });
const browser = await chromium.launch({ channel: process.env.CHANNEL || undefined });
try {
  for (const width of [375,390,430,768,1440]) {
    const page = await browser.newPage({ viewport: { width, height: width >= 768 ? 900 : 844 },
      reducedMotion: "reduce", permissions: ["clipboard-read","clipboard-write"] });
    page.setDefaultTimeout(12000);
    const errors = [], events = [];
    page.on("pageerror", e => errors.push(e.name));
    await page.route("**/api/**", route => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      if (path === "/api/events") {
        if (request.method() === "POST") events.push(request.postDataJSON().name);
        return route.fulfill({ json: { ok: true }, headers: { "Access-Control-Allow-Origin": "*" } });
      }
      if (path === "/api/health") return route.abort();
      errors.push(path);
      return route.abort();
    });
    async function visit(path) {
      const res = await page.goto(base + path, { waitUntil:"domcontentloaded", timeout:60000 });
      assert.equal(res.status(),200,path);
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(400);
      assert.ok(await page.locator("body").innerText().then(t=>t.length>60),path);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1), width+path);
      assert.ok(!(await page.title()).includes("形象护照 · 形象护照"));
    }
    async function shot(name) {
      if (!shots || ![390,1440].includes(width)) return;
      await page.screenshot({path:shots+"/"+name+(width===390?"-390":"")+".png"});
    }
    await visit("/?traffic=test");
    await page.locator('a[href="/report/sample"]').first().waitFor({state:"attached"});
    await shot("home");
    await visit("/report/sample");
    await shot("sample");
    await page.locator('a[href="#studio"]').first().click();
    const studio = page.locator("#studio");
    const canvas = studio.locator("canvas");
    const pixels = () => canvas.first().evaluate(c => c.toDataURL());
    await canvas.nth(1).waitFor();
    await studio.evaluate(e=>e.scrollIntoView({block:"center"}));
    await shot("studio");
    const baseline = await pixels();
    await studio.locator("[data-sample-drape]").nth(1).click();
    await page.waitForTimeout(250);
    assert.ok(await pixels() !== baseline,"drape did not change");
    await studio.getByText("发型对比",{exact:true}).click();
    await studio.locator("[data-sample-hair]").nth(1).click();
    await page.waitForFunction(()=>[...document.querySelectorAll("#studio img")].filter(i=>i.naturalWidth>0).length>=2);
    await studio.getByText("镜框试戴",{exact:true}).click();
    await page.waitForFunction(()=>document.querySelector("#studio canvas")?.width>300);
    await page.waitForTimeout(350);
    const original = await pixels();
    const frames = studio.locator("button[aria-pressed=false]").filter({hasText:/长方框|猫眼框/});
    await frames.first().click();
    await page.waitForTimeout(300);
    assert.ok(await pixels() !== original,"glasses did not change");
    await studio.locator('a[href="#current-hair-choice"]').click();
    const hair = page.locator("#current-hair-choice");
    await hair.getByRole("radio").nth(1).click();
    await hair.getByRole("button",{name:/复制/}).first().click();
    await page.waitForFunction(async()=> (await navigator.clipboard.readText()).length>10);
    await page.getByRole("button",{name:"选发型",exact:true}).click();
    await page.getByText(/谢谢你的反馈。你选择了/).waitFor();
    await visit("/about");
    await page.locator('a[href="/case-study"]').click();
    await page.waitForURL("**/case-study");
    await page.goBack();
    await page.waitForURL("**/about");
    assert.equal(new URL(page.url()).pathname,"/about");
    await visit("/case-study");
    await shot("case-study");
    await visit("/start");
    const checks = page.locator('input[type=checkbox]');
    assert.equal(await checks.count(),2);
    assert.equal(await page.locator("input:checked,input[type=file]").count(),0);
    await checks.first().check();
    assert.equal(await page.locator("input[type=file]").count(),0);
    await checks.last().check();
    await page.locator('section[aria-labelledby=consent-title] button').last().click();
    await page.locator("#photo-title").waitFor();
    assert.deepEqual(errors,[]);
    for (const name of ["sample_report_view","studio_use","drape_use","hair_option_change","stylist_copy","next_need","consent_complete"])
      assert.ok(events.includes(name),name+" missing "+events.join(","));
    console.log(width,"PASS",events.join(","));
    await page.close();
  }
} finally { await browser.close(); }

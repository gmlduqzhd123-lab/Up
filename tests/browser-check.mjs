import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const playwright = process.env.PLAYWRIGHT_MODULE && pathToFileURL(resolve(process.env.PLAYWRIGHT_MODULE)).href;
const { chromium } = await import(playwright || "playwright-core");
const url = new URL(process.env.TEST_URL ?? "http://127.0.0.1:4173/");
if (!url.pathname.endsWith("/")) url.pathname += "/";
const screenshots = process.env.SCREENSHOT_DIR;
const axePath = process.env.AXE_MODULE;
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, headless: true });
const phone = { viewport:{width:390,height:844}, deviceScaleFactor:2, isMobile:true, hasTouch:true };

async function pageIs(page, name) {
  await page.getByRole("heading", { level:1, name }).waitFor();
  const dimensions = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  assert.ok(dimensions[0] <= dimensions[1] + 1, `${page.url()} overflows ${dimensions}`);
}

async function choose(locator, touch) {
  await locator[touch ? "tap" : "click"]();
}

async function screenshot(page, name) {
  if (!screenshots) return;
  await mkdir(screenshots, { recursive: true });
  await page.screenshot({ path: resolve(screenshots, `${name}.png`), fullPage: true, animations: "disabled" });
}

async function checkAxe(page, audited) {
  if (!axePath) return;
  await page.addScriptTag({ path: resolve(axePath) });
  const violations = await page.evaluate(async () => {
    const results = await window.axe.run(document, { runOnly: { type:"tag", values:["wcag2a","wcag2aa","wcag21aa","wcag22aa"] } });
    return results.violations.map(issue => ({ id:issue.id, targets:issue.nodes.map(node => node.target) }));
  });
  assert.deepEqual(violations, [], `accessibility check ${audited}`);
}

async function checkProfile(label, options, touch) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  const errors = [];
  const remoteRequests = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", entry => { if (entry.type() === "error") errors.push(entry.text()); });
  page.on("request", request => {
    if (new URL(request.url()).origin !== url.origin) remoteRequests.push(request.url());
  });
  try {
    await page.goto(url.href);
    await pageIs(page, /처음부터 차근차근/);
    await page.locator(".hero img").evaluate(image => image.decode());
    await screenshot(page, `${label}-home`);
    await checkAxe(page, `${label} home`);
    await choose(page.getByRole("link", { name:"승진 과정 보기" }), touch);
    await pageIs(page, "교사에서 교감까지");
    assert.equal(await page.locator(".timeline-step").count(), 4);
    await page.getByRole("heading", { name:"승진후보자명부 등재" }).waitFor();
    await choose(page.getByRole("button", { name:"즐겨찾기 추가" }), touch);
    await page.getByRole("button", { name:"즐겨찾기 제거" }).waitFor();

    await choose(page.getByRole("link", { name:"자료 검색", exact:true }), touch);
    await pageIs(page, "자료 검색");
    await page.getByRole("searchbox").fill("근평");
    await choose(page.getByRole("button", { name:"검색", exact:true }), touch);
    await page.getByRole("link", { name:"근무성적평정", exact:true }).waitFor();
    await page.getByLabel("자료 유형").selectOption("term");
    await page.getByRole("link", { name:"근무성적평정", exact:true }).waitFor();
    assert.match(page.url(), /type=term/);
    await choose(page.getByRole("link", { name:"근무성적평정", exact:true }), touch);
    await pageIs(page, "근무성적평정");

    await choose(page.getByRole("navigation", { name:"주 메뉴" }).getByRole("link", { name:"지역 기준" }), touch);
    await pageIs(page, "내 지역 기준");
    assert.equal(await page.locator(".region-card").count(), 17);
    await page.getByLabel("권역", { exact:true }).selectOption("jeonnam");
    await page.getByLabel("조회 기준일", { exact:true }).fill("2027-02-28");
    await choose(page.getByRole("button", { name:"이 기준 보기" }), touch);
    await pageIs(page, "전남 지역 기준");
    assert.equal(await page.locator("#rule-jne-research-125 .rule-value").textContent(), "합산 상한 1.25점");
    await choose(page.getByRole("link", { name:"2027. 3. 1.", exact:true }), touch);
    await page.locator("#rule-jne-research-100").waitFor();
    assert.equal(await page.locator("#rule-jne-research-100 .rule-value").textContent(), "합산 상한 1.0점");
    assert.equal(await page.locator("#rule-jne-head-day .status").textContent(), "원문 확인 필요");
    assert.match(await page.getByRole("link", {name:/공식 원문 열기 · 2027 전남/}).getAttribute("href"), /jge\.go\.kr/);
    await screenshot(page, `${label}-region`);
    await checkAxe(page, `${label} regions`);
    await page.reload();
    await page.locator("#rule-jne-research-100").waitFor();
    assert.equal(await page.getByLabel("조회 기준일", { exact:true }).inputValue(), "2027-03-01");
    await page.getByLabel("권역", { exact:true }).selectOption("gwangju");
    await choose(page.getByRole("button", { name:"이 기준 보기" }), touch);
    await pageIs(page, "광주 지역 기준");
    await page.locator("#rule-gj-appoint-27").waitFor();
    assert.match(await page.getByRole("link", {name:/공식 원문 열기 · 2027 광주/}).getAttribute("href"), /cleaninsa\.gen\.go\.kr/);

    await choose(page.getByRole("navigation", { name:"주 메뉴" }).getByRole("link", { name:"점수 체험" }), touch);
    await pageIs(page, "점수 구조 체험");
    assert.equal(await page.locator("#weighted-score").textContent(), "98.010");
    assert.equal(await page.locator("#example-total").textContent(), "198.010");
    await choose(page.getByRole("checkbox", {name:/4번째 최근 학년도/}), touch);
    assert.match(await page.locator("#practice-output").textContent(), /2개를 선택/);
    await choose(page.getByRole("checkbox", {name:/2번째 최근 학년도/}), touch);
    assert.equal(await page.locator("#weighted-score").textContent(), "97.020");
    await choose(page.getByRole("button", {name:"예제 초기화"}), touch);
    assert.equal(await page.locator("#weighted-score").textContent(), "98.010");
    await screenshot(page, `${label}-practice`);
    await choose(page.getByRole("link", {name:"교장 승진",exact:true}), touch);
    await page.getByRole("heading", {name:"교장 기본점 185점"}).waitFor();
    assert.equal(await page.locator("#example-total").textContent(), "182.350");

    await choose(page.getByRole("navigation", { name:"주 메뉴" }).getByRole("link", { name:"내 학습" }), touch);
    await pageIs(page, "내 학습");
    await page.getByRole("link", { name:"교사에서 교감까지", exact:true }).waitFor();
    const checklist = page.getByRole("checkbox", { name:"내 지역의 공식 인사자료를 찾았어요." });
    await choose(checklist, touch);
    assert.equal(await page.locator("#learning-count").textContent(), "1 / 5");
    await page.reload();
    await pageIs(page, "내 학습");
    assert.ok(await checklist.isChecked());
    await page.getByRole("link", { name:"교사에서 교감까지", exact:true }).waitFor();
    page.once("dialog", dialog => dialog.accept());
    await choose(page.getByRole("button", { name:"학습 상태 초기화" }), touch);
    assert.equal(await page.locator("#learning-count").textContent(), "0 / 5");
    assert.equal(await checklist.isChecked(), false);

    await page.goto(new URL("#/search?q=%EC%9D%BC%EC%B9%98%ED%95%98%EC%A7%80%EC%95%8A%EB%8A%94%EA%B2%80%EC%83%89%EC%96%B4", url).href);
    await page.getByRole("heading", { name:"일치하는 자료를 찾지 못했습니다." }).waitFor();
    assert.deepEqual(errors, []);
    assert.deepEqual(remoteRequests, []);
    console.log(`${label} PASS · 길잡이, 검색·용어, 17권역, 기준일, 체험, 학습 저장, 직접 링크${axePath ? ", 접근성 자동 점검" : ""}`);
  } finally {
    await context.close();
  }
}

async function extraChecks() {
  for (const width of [320, 768, 1024]) {
    const page = await browser.newPage({viewport:{width,height:900},hasTouch:width < 800,isMobile:width < 800});
    for (const [path, title] of [
      ["", /처음부터 차근차근/], ["#/guide", "교사에서 교감까지"], ["#/regions/jeonnam?asOf=2027-03-01", "전남 지역 기준"],
      ["#/practice", "점수 구조 체험"], ["#/learning", "내 학습"],
    ]) {
      await page.goto(new URL(path, url).href);
      await pageIs(page, title);
    }
    await page.close();
  }

  const keyboardPage = await browser.newPage({viewport:{width:1440,height:900}});
  await keyboardPage.goto(url.href);
  await pageIs(keyboardPage, /처음부터 차근차근/);
  await keyboardPage.keyboard.press("Tab");
  assert.equal(await keyboardPage.locator(":focus").textContent(), "본문으로 건너뛰기");
  await keyboardPage.keyboard.press("Enter");
  assert.equal(await keyboardPage.locator(":focus").getAttribute("id"), "main-content");
  await keyboardPage.keyboard.press("Tab");
  assert.equal(await keyboardPage.locator(":focus").textContent(), "승진 과정 보기");
  await keyboardPage.keyboard.press("Enter");
  await pageIs(keyboardPage, "교사에서 교감까지");
  assert.equal(await keyboardPage.locator(":focus").textContent(), "교사에서 교감까지");
  await keyboardPage.close();

  const failedData = await browser.newPage();
  const failurePattern = "**/data/regions.json";
  await failedData.route(failurePattern, route => route.fulfill({status:503, body:"fixture"}));
  await failedData.goto(url.href);
  await pageIs(failedData, "자료를 불러오지 못했습니다");
  await failedData.unroute(failurePattern);
  await failedData.getByRole("button", { name:"다시 불러오기" }).click();
  await pageIs(failedData, /처음부터 차근차근/);
  await failedData.close();

  const limitedStorage = await browser.newPage();
  await limitedStorage.addInitScript(() => {
    Object.defineProperty(window, "localStorage", { get() { throw new DOMException("Test fixture", "SecurityError"); } });
  });
  await limitedStorage.goto(new URL("#/learning", url).href);
  await pageIs(limitedStorage, "내 학습");
  await limitedStorage.locator("#storage-feedback").waitFor();
  await limitedStorage.getByRole("checkbox").first().check();
  assert.equal(await limitedStorage.locator("#learning-count").textContent(), "1 / 5");
  await limitedStorage.getByRole("link", { name:"자료 검색", exact:true }).click();
  await pageIs(limitedStorage, "자료 검색");
  await limitedStorage.close();
  console.log("추가 PASS · 320/768/1024px, 키보드, 데이터 로딩 실패 복구, 저장 차단");
}

try {
  await checkProfile("pc-1440", { viewport:{width:1440,height:980} }, false);
  await checkProfile("mobile-390", phone, true);
  await extraChecks();
} finally {
  await browser.close();
}

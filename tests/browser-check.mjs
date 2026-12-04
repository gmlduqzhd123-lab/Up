import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { todayInKorea } from "../docs/assets/model.mjs";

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

async function inFirstScreen(locator) {
  const box = await locator.evaluate(element => {
    const { top, bottom } = element.getBoundingClientRect();
    return { top, bottom, viewport:window.innerHeight, label:element.textContent.trim() };
  });
  assert.ok(box.top >= 0 && box.bottom <= box.viewport, JSON.stringify(box));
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
    for (const name of ["교감·교장 준비", "내 교육청 기준", "장학사·장학관 전직"]) {
      await inFirstScreen(page.getByRole("link", { name, exact:true }));
    }
    const homeLink = page.getByRole("link", { name:"초등승진 대백과 홈" });
    for (const [name, id] of [["전남", "jeonnam"], ["광주", "gwangju"]]) {
      await choose(page.getByRole("link", { name:`${name} 2027학년도 기준`, exact:true }), touch);
      await pageIs(page, `${name} 지역 기준`);
      assert.equal(new URL(page.url()).hash, `#/regions/${id}?asOf=2027-03-01`);
      await choose(homeLink, touch);
      await pageIs(page, /처음부터 차근차근/);
    }
    await choose(page.getByRole("link", { name:"교감·교장 준비" }), touch);
    await pageIs(page, "교사에서 교감까지");
    assert.equal(await page.locator(".timeline-step").count(), 4);
    await page.getByRole("heading", { name:"승진후보자명부 등재" }).waitFor();
    assert.equal(await page.getByRole("button", { name:/즐겨찾기/ }).count(), 0);

    await choose(page.getByRole("link", { name:"통합검색", exact:true }), touch);
    await pageIs(page, "통합검색");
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
    const regionOverview = page.getByRole("region", { name:"적용 기준일과 공식 원문" });
    assert.equal(await regionOverview.locator("time").getAttribute("datetime"), "2027-03-01");
    if (todayInKorea() < "2027-03-01") {
      await regionOverview.getByText(/^현재 시행 \d+건$/).waitFor();
      await regionOverview.getByText("시행 예정 3건").waitFor();
    }
    const officialSummary = regionOverview.locator("summary");
    await inFirstScreen(officialSummary);
    await choose(officialSummary, touch);
    const jeonnamSource = regionOverview.getByRole("link", {name:/2027 전남 .*공식 원문 열기/});
    assert.match(await jeonnamSource.getAttribute("href"), /jge\.go\.kr/);
    await inFirstScreen(jeonnamSource);
    await screenshot(page, `${label}-region`);
    await checkAxe(page, `${label} regions`);
    await page.reload();
    await page.locator("#rule-jne-research-100").waitFor();
    assert.equal(await page.getByLabel("조회 기준일", { exact:true }).inputValue(), "2027-03-01");
    await page.getByLabel("권역", { exact:true }).selectOption("gwangju");
    await choose(page.getByRole("button", { name:"이 기준 보기" }), touch);
    await pageIs(page, "광주 지역 기준");
    await page.locator("#rule-gj-appoint-27").waitFor();
    await inFirstScreen(officialSummary);
    await choose(officialSummary, touch);
    const gwangjuSource = regionOverview.getByRole("link", {name:/2027 광주 .*공식 원문 열기/});
    assert.match(await gwangjuSource.getAttribute("href"), /cleaninsa\.gen\.go\.kr/);
    await inFirstScreen(gwangjuSource);

    await choose(page.getByRole("navigation", { name:"주 메뉴" }).getByRole("link", { name:"점수 체험" }), touch);
    await pageIs(page, "점수 구조 체험");
    assert.equal(await page.locator("#weighted-score").textContent(), "98.010");
    assert.equal(await page.locator("#example-total").textContent(), "198.010");
    const selection = page.locator("#practice-selection");
    await selection.getByText("선택 3/3", { exact:true }).waitFor();
    await selection.getByText("198.010점", { exact:true }).waitFor();
    await choose(page.getByRole("checkbox", {name:/2번째 최근 학년도/}), touch);
    await selection.getByText("선택 4/3", { exact:true }).waitFor();
    await selection.getByText("선택을 1개 해제하면 계산됩니다.").waitFor();
    await choose(page.getByRole("checkbox", {name:/2번째 최근 학년도/}), touch);
    await choose(page.getByRole("checkbox", {name:/4번째 최근 학년도/}), touch);
    assert.match(await page.locator("#practice-output").textContent(), /2개를 선택/);
    await selection.getByText("선택 2/3", { exact:true }).waitFor();
    await selection.getByText("1개 더 고르면 계산됩니다.").waitFor();
    await inFirstScreen(selection);
    await choose(page.getByRole("checkbox", {name:/2번째 최근 학년도/}), touch);
    assert.equal(await page.locator("#weighted-score").textContent(), "97.020");
    await selection.getByText("197.020점", { exact:true }).waitFor();
    await choose(page.getByRole("button", {name:"예제 초기화"}), touch);
    assert.equal(await page.locator("#weighted-score").textContent(), "98.010");
    await screenshot(page, `${label}-practice`);
    await choose(page.getByRole("link", {name:"교장 승진",exact:true}), touch);
    await page.getByRole("heading", {name:"교장 기본점 185점"}).waitFor();
    assert.equal(await page.locator("#example-total").textContent(), "182.350");

    assert.deepEqual(remoteRequests, []);
    const menu = page.getByRole("navigation", { name:"주 메뉴" });
    assert.equal(await menu.getByRole("link", { name:"내 학습" }).count(), 0);
    const professionalTab = menu.getByRole("link", {name:"교육전문직",exact:true});
    await choose(professionalTab, touch);
    await pageIs(page, "장학사·장학관 전직 길잡이");
    assert.equal(await professionalTab.getAttribute("aria-current"), "page");
    await inFirstScreen(page.getByRole("link", {name:"법정 자격 확인",exact:true}));
    await inFirstScreen(page.getByRole("link", {name:"지역별 전형 찾기",exact:true}));
    await choose(page.getByRole("link", {name:"법정 자격 확인",exact:true}), touch);
    await pageIs(page, "장학사·장학관 법정 자격");
    const qualifications = page.getByRole("heading", {name:"장학관·교육연구관 자격",exact:true}).locator("..");
    assert.equal(await qualifications.locator(".reference-row").count(), 6);
    assert.match(await qualifications.textContent(), /박사학위/);
    await choose(page.getByRole("link", {name:"지역별 자료",exact:true}), touch);
    await pageIs(page, "교육전문직 지역별 선발 자료");
    const professionalRegions = page.getByRole("navigation", {name:"교육전문직 권역 선택"});
    assert.equal(await professionalRegions.getByRole("link").count(), 17);
    await choose(professionalRegions.getByRole("link", {name:/^전남/}), touch);
    await page.getByRole("heading", {name:"전남 교육전문직 선발 자료",exact:true}).waitFor();
    assert.match(await page.getByRole("link", {name:/공식 자료 열기 · 2026 전남 유·초등 교육전문직원/}).getAttribute("href"), /nttSn=5177501/);
    await page.reload();
    await page.getByRole("heading", {name:"전남 교육전문직 선발 자료",exact:true}).waitFor();
    await screenshot(page, `${label}-professional`);
    await checkAxe(page, `${label} professional`);

    const videoTab = menu.getByRole("link", { name:"참조영상" });
    await choose(videoTab, touch);
    await pageIs(page, "참조영상");
    await page.getByRole("heading", { name:"영상 목록" }).waitFor();
    assert.equal(await videoTab.getAttribute("aria-current"), "page");
    const count = page.locator("#video-count");
    const cards = page.locator(".video-card");
    const upperPager = page.getByRole("navigation", { name:"영상 목록 상단 페이지 이동" });
    const lowerPager = page.getByRole("navigation", { name:"영상 목록 하단 페이지 이동" });
    const nextAtTop = upperPager.getByRole("link", { name:"다음 페이지" });
    assert.equal(await count.textContent(), "100개");
    assert.equal(await cards.count(), 12);
    await inFirstScreen(nextAtTop);
    const first = cards.first().getByRole("button", {name:/재생$/});
    const firstId = await first.getAttribute("data-play-video");
    assert.match(firstId, /^[\w-]{11}$/);
    await screenshot(page, `${label}-videos`);
    await checkAxe(page, `${label} videos`);
    const videoDialog = page.getByRole("dialog");
    const inlinePlayer = page.locator("#video-player iframe");
    const previewOrigin = "https://www.youtube-nocookie.com";
    await page.route(`${previewOrigin}/embed/**`, route => route.fulfill({
      status: 200,
      contentType: "text/html",
      body: '<html lang="ko"><title>재생 테스트 대역</title></html>',
    }));
    const catalogUrl = page.url();
    assert.equal(await inlinePlayer.count(), 0);
    const frameRequest = page.waitForRequest(request => request.url().startsWith(`${previewOrigin}/embed/${firstId}?`));
    await choose(first, touch);
    const iframeRequest = await frameRequest;
    await videoDialog.waitFor();
    const playerUrl = new URL(await inlinePlayer.getAttribute("src"));
    assert.equal(playerUrl.origin, previewOrigin);
    assert.equal(playerUrl.pathname, `/embed/${firstId}`);
    assert.equal(playerUrl.searchParams.get("autoplay"), "1");
    assert.equal(playerUrl.searchParams.get("playsinline"), "1");
    assert.match(await inlinePlayer.getAttribute("allow"), /autoplay/);
    assert.match(await inlinePlayer.getAttribute("title"), /YouTube 플레이어/);
    assert.equal(new URL(await iframeRequest.headerValue("referer")).origin, url.origin);
    const bounds = await inlinePlayer.boundingBox();
    assert.ok(bounds.width >= 200 && bounds.height >= 200);
    assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= options.viewport.width + 1);
    assert.equal(page.url(), catalogUrl);
    assert.equal(context.pages().length, 1);
    if (touch) await choose(videoDialog.getByRole("button", {name:"닫기",exact:true}), true);
    else await page.keyboard.press("Escape");
    await inlinePlayer.waitFor({state:"detached"});
    assert.ok(await first.evaluate(button => document.activeElement === button));
    assert.equal(page.url(), catalogUrl);
    await choose(nextAtTop, touch);
    await upperPager.getByText("2 / 9쪽", { exact:true }).waitFor();
    assert.equal(await page.locator(":focus").getAttribute("id"), "video-results-title");
    assert.notEqual(await first.getAttribute("data-play-video"), firstId);
    if (!touch) {
      await choose(upperPager.getByRole("link", { name:"이전 페이지" }), touch);
      const visited = new Set();
      for (let pageNumber = 1; pageNumber <= 9; pageNumber++) {
        await upperPager.getByText(`${pageNumber} / 9쪽`, { exact:true }).waitFor();
        const ids = await cards.getByRole("button", {name:/재생$/}).evaluateAll(buttons => buttons.map(button => button.dataset.playVideo));
        assert.equal(ids.length, pageNumber === 9 ? 4 : 12);
        for (const id of ids) {
          assert.match(id, /^[\w-]{11}$/);
          assert.ok(!visited.has(id), id);
          visited.add(id);
        }
        if (pageNumber < 9) {
          await choose(nextAtTop, touch);
        }
      }
      assert.equal(visited.size, 100);
    }
    await page.getByRole("searchbox", { name:"영상 검색" }).fill("승진");
    await page.getByLabel("영상 주제").selectOption("promotion");
    await upperPager.getByText("1 / 3쪽", { exact:true }).waitFor();
    const filteredUrl = page.url();
    const nextAtBottom = lowerPager.getByRole("link", { name:"다음 페이지" });
    await nextAtBottom.evaluate(link => link.scrollIntoView({block:"center"}));
    const savedCard = await cards.evaluateAll(rows => {
      const row = rows.find(item => {
        const {top, bottom} = item.getBoundingClientRect();
        return bottom > 0 && top < window.innerHeight;
      });
      return { id:row.querySelector("[data-play-video]").dataset.playVideo, y:row.getBoundingClientRect().top, scroll:window.scrollY };
    });
    assert.ok(savedCard.scroll > 0);
    await choose(nextAtBottom, touch);
    await upperPager.getByText("2 / 3쪽", { exact:true }).waitFor();
    assert.equal(new URLSearchParams(new URL(page.url()).hash.split("?")[1]).get("q"), "승진");
    await page.goBack();
    await page.waitForURL(filteredUrl);
    await upperPager.getByText("1 / 3쪽", { exact:true }).waitFor();
    await page.waitForFunction(({id, y}) => {
      const saved = document.querySelector(`[data-play-video="${id}"]`);
      return saved && document.activeElement === saved && Math.abs(saved.closest(".video-card").getBoundingClientRect().top - y) <= 2;
    }, savedCard);
    assert.equal(await page.getByRole("searchbox", { name:"영상 검색" }).inputValue(), "승진");
    assert.equal(await page.getByLabel("영상 주제").inputValue(), "promotion");
    await page.getByRole("searchbox", { name:"영상 검색" }).fill("");
    await page.getByLabel("영상 주제").selectOption("research");
    await page.locator('.video-card[data-topic="research"]').first().waitFor();
    assert.ok((await cards.evaluateAll(rows => rows.map(row => row.dataset.topic))).every(topic => topic === "research"));
    assert.ok(await cards.count() > 0);
    await page.getByRole("searchbox", { name:"영상 검색" }).fill("교육자료전");
    await choose(page.getByRole("button", { name:"검색", exact:true }), touch);
    await page.waitForURL(current => new URLSearchParams(current.hash.split("?")[1]).get("q") === "교육자료전");
    await page.locator(".video-card").first().filter({hasText:"교육자료전"}).waitFor();
    assert.ok((await cards.allTextContents()).every(value => value.includes("교육자료전")));
    await page.reload();
    await page.getByRole("heading", { name:"영상 목록" }).waitFor();
    assert.ok(await cards.count() > 0);
    assert.equal(await page.getByRole("searchbox", { name:"영상 검색" }).inputValue(), "교육자료전");
    assert.equal(await page.getByLabel("영상 주제").inputValue(), "research");
    await page.getByRole("searchbox", { name:"영상 검색" }).fill("일치하지않는영상단어");
    await choose(page.getByRole("button", { name:"검색", exact:true }), touch);
    await page.getByText("조건에 맞는 영상이 없습니다.").waitFor();
    assert.equal(await count.textContent(), "0개");
    await choose(page.getByRole("link", { name:"모든 영상 보기" }), touch);
    await page.getByText("100개", { exact:true }).waitFor();
    assert.equal(await count.textContent(), "100개");

    await choose(page.getByRole("link", { name:"통합검색", exact:true }), touch);
    await pageIs(page, "통합검색");
    await choose(page.getByRole("link", { name:"교감 자격연수", exact:true }), touch);
    const resultTypes = page.getByRole("navigation", { name:"검색 결과 유형" });
    const documentTab = resultTypes.locator("#search-documents-view");
    const searchVideoTab = resultTypes.getByRole("link", { name:"영상 13", exact:true });
    await resultTypes.getByRole("link", { name:"자료 5", exact:true }).waitFor();
    await searchVideoTab.waitFor();
    assert.equal(await page.locator(".result-item").count(), 5);
    await page.getByLabel("자료 유형").selectOption("term");
    await page.waitForURL(current => new URLSearchParams(current.hash.split("?")[1]).get("type") === "term");
    const termCount = await documentTab.textContent();
    assert.notEqual(termCount, "자료 5");
    await choose(searchVideoTab, touch);
    await page.getByRole("heading", { name:"영상 검색 결과" }).waitFor();
    assert.equal(await searchVideoTab.getAttribute("aria-current"), "page");
    assert.equal(await page.getByRole("searchbox").inputValue(), "교감 자격연수");
    assert.equal(await documentTab.textContent(), termCount);
    assert.equal(await cards.count(), 12);
    await checkAxe(page, `${label} combined video results`);
    await choose(nextAtTop, touch);
    await upperPager.getByText("2 / 2쪽", { exact:true }).waitFor();
    assert.equal(await cards.count(), 1);
    const combinedVideo = page.url();
    await choose(first, touch);
    await inlinePlayer.waitFor();
    assert.equal(new URL(await inlinePlayer.getAttribute("src")).origin, previewOrigin);
    assert.equal(page.url(), combinedVideo);
    assert.equal(context.pages().length, 1);
    await choose(videoDialog.getByRole("button", {name:"닫기",exact:true}), touch);
    await choose(documentTab, touch);
    await page.getByRole("heading", { name:"자료 검색 결과" }).waitFor();
    assert.equal(await page.getByRole("searchbox").inputValue(), "교감 자격연수");
    assert.equal(await page.getByLabel("자료 유형").inputValue(), "term");
    await choose(page.getByRole("link", { name:"통합검색", exact:true }), touch);
    await choose(page.getByRole("link", { name:"장학사", exact:true }), touch);
    await page.locator(".result-item").first().waitFor();
    assert.deepEqual((await page.locator(".result-item > a").allTextContents()).slice(0, 2), [
      "장학사·교육연구사 선발 과정", "장학사·장학관 법정 자격",
    ]);

    await page.goto(new URL("#/search?q=%EC%9D%BC%EC%B9%98%ED%95%98%EC%A7%80%EC%95%8A%EB%8A%94%EA%B2%80%EC%83%89%EC%96%B4", url).href);
    await page.getByRole("heading", { name:"일치하는 자료를 찾지 못했습니다." }).waitFor();
    assert.deepEqual(errors, []);
    assert.ok(remoteRequests.every(request => ["i.ytimg.com", "www.youtube-nocookie.com"].includes(new URL(request).hostname)));
    console.log(`${label} PASS · 첫 화면 주요 링크, 지역 원문, 선택 피드백, 통합검색, 필터·영상 위치 복원, 내장 플레이어 동작(대역)${axePath ? ", 접근성 자동 점검" : ""}`);
  } finally {
    await context.close();
  }
}

async function extraChecks() {
  for (const width of [320, 768, 1024]) {
    const page = await browser.newPage({viewport:{width,height:900},hasTouch:width < 800,isMobile:width < 800});
    for (const [path, title] of [
      ["", /처음부터 차근차근/], ["#/guide", "교사에서 교감까지"], ["#/regions/jeonnam?asOf=2027-03-01", "전남 지역 기준"],
      ["#/practice", "점수 구조 체험"], ["#/professional", "장학사·장학관 전직 길잡이"], ["#/videos", "참조영상"],
      ["#/search?q=교감+자격연수&view=videos", "통합검색"],
    ]) {
      await page.goto(new URL(path, url).href);
      await pageIs(page, title);
    }
    await page.locator(".video-card").first().waitFor();
    await pageIs(page, "통합검색");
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
  assert.equal(await keyboardPage.locator(":focus").textContent(), "교감·교장 준비");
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

  const videosFailure = await browser.newPage();
  await videosFailure.addInitScript(() => {
    Object.defineProperty(window, "localStorage", { get() { window.legacyStorageAccessed = true; throw new Error("Unexpected learning storage"); } });
  });
  const videoPattern = "**/data/videos.json";
  await videosFailure.route(videoPattern, route => route.fulfill({status:503, body:"fixture"}));
  await videosFailure.goto(new URL("#/learning", url).href);
  await pageIs(videosFailure, "참조영상");
  assert.equal(new URL(videosFailure.url()).hash, "#/videos");
  await videosFailure.getByText("영상 목록을 불러오지 못했습니다.").waitFor();
  await videosFailure.getByRole("link", { name:"통합검색", exact:true }).click();
  await pageIs(videosFailure, "통합검색");
  await videosFailure.getByRole("link", { name:"교감 자격연수", exact:true }).click();
  await videosFailure.locator(".result-item").first().waitFor();
  assert.equal(await videosFailure.locator(".result-item").count(), 5);
  await videosFailure.getByRole("link", { name:"영상 확인 불가", exact:true }).click();
  await videosFailure.getByText("영상 목록을 불러오지 못했습니다.").waitFor();
  await videosFailure.unroute(videoPattern);
  await videosFailure.getByRole("button", { name:"영상 목록 다시 불러오기" }).click();
  await videosFailure.getByRole("link", { name:"영상 13", exact:true }).waitFor();
  await videosFailure.getByRole("link", { name:"참조영상", exact:true }).click();
  await videosFailure.getByRole("heading", { name:"영상 목록" }).waitFor();
  assert.equal(await videosFailure.locator("#video-count").textContent(), "100개");
  assert.ok(await videosFailure.evaluate(() => !window.legacyStorageAccessed));
  await videosFailure.close();
  console.log("추가 PASS · 320/768/1024px, 키보드, 목록 오류 복구, 이전 링크 이동과 학습 저장 미사용");
}

try {
  await checkProfile("pc-1440", { viewport:{width:1440,height:980} }, false);
  await checkProfile("mobile-390", phone, true);
  await extraChecks();
} finally {
  await browser.close();
}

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
const homeHeading = "초등교사 승진과 교육전문직 전직";
const fullVideoCount = 200;
const fullVideoPages = Math.ceil(fullVideoCount / 12);
const iframeApi = "https://www.youtube.com/iframe_api";
const embedPattern = "https://www.youtube-nocookie.com/embed/**";
const playerFixture = `
  window.YT = { Player: class {
    constructor(frame, {events}) {
      if (window.playerFixtureWaiting !== true) queueMicrotask(() => events.onReady());
    }
    destroy() {}
  } };
  window.onYouTubeIframeAPIReady();
`;

async function pageIs(page, name) {
  await page.getByRole("heading", { level:1, name }).waitFor();
  const dimensions = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  assert.ok(dimensions[0] <= dimensions[1] + 1, `${page.url()} overflows ${dimensions}`);
}

async function choose(locator, touch) {
  await locator[touch ? "tap" : "click"]();
}

async function chooseHeader(page, name, touch) {
  const toggle = page.locator(".menu-toggle");
  if (await toggle.isVisible() && await toggle.getAttribute("aria-expanded") !== "true") await choose(toggle, touch);
  await choose(page.locator(".site-links").getByRole("link", { name, exact:true }), touch);
}

async function inFirstScreen(locator) {
  const box = await locator.evaluate(element => {
    const { top, bottom } = element.getBoundingClientRect();
    return { top, bottom, viewport:window.innerHeight, label:element.textContent.trim() };
  });
  assert.ok(box.top >= 0 && box.bottom <= box.viewport, JSON.stringify(box));
}

async function checkHeader(page) {
  const hits = await page.locator(".brand:visible, .menu-toggle:visible, .primary-nav a:visible, .header-tools > a:visible, .header-utilities > summary:visible").evaluateAll(controls => controls.map(control => {
    const box = control.getBoundingClientRect();
    const center = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
    return {
      label:control.textContent.trim(),
      fits:box.left >= 0 && box.right <= document.documentElement.clientWidth && box.height >= 44,
      clickable:control.contains(center),
      overlaps:controls.some(other => {
        if (other === control) return false;
        const adjacent = other.getBoundingClientRect();
        return Math.min(box.right, adjacent.right) - Math.max(box.left, adjacent.left) > 1 &&
          Math.min(box.bottom, adjacent.bottom) - Math.max(box.top, adjacent.top) > 1;
      }),
    };
  }));
  assert.ok(hits.every(hit => hit.fits && hit.clickable && !hit.overlaps), JSON.stringify(hits));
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
  const context = await browser.newContext({ ...options, serviceWorkers:"block" });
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
    await pageIs(page, homeHeading);
    const font = await page.locator(".hero h1").evaluate(async element => {
      const faces = await document.fonts.load('740 32px "Pretendard Variable"', element.textContent);
      return { family:getComputedStyle(element).fontFamily, loaded:faces.length > 0 && faces.every(face => face.status === "loaded") };
    });
    assert.match(font.family, /Pretendard Variable/);
    assert.ok(font.loaded);
    await inFirstScreen(page.getByRole("searchbox", { name:"자료·학교·영상 검색" }));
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
      await pageIs(page, homeHeading);
    }
    await choose(page.getByRole("link",{name:"전남·광주 기준 비교",exact:true}),touch);
    await pageIs(page, "2027학년도 전남·광주 승진·전보 비교");
    await checkAxe(page, `${label} personnel comparison`);
    await choose(homeLink,touch);
    await pageIs(page, homeHeading);
    await choose(page.getByRole("link", { name:"교감·교장 준비" }), touch);
    await pageIs(page, "교사에서 교감까지");
    assert.equal(await page.locator(".timeline-step").count(), 4);
    await page.getByRole("heading", { name:"승진후보자명부 등재" }).waitFor();
    assert.equal(await page.getByRole("button", { name:/즐겨찾기/ }).count(), 0);

    await checkAxe(page, `${label} guide`);
    await choose(homeLink, touch);
    await pageIs(page, homeHeading);
    await page.getByRole("searchbox").fill("근평");
    await choose(page.getByRole("button", { name:"검색", exact:true }), touch);
    await pageIs(page, "통합검색");
    await page.getByRole("link", { name:"근무성적평정", exact:true }).waitFor();
    await page.getByLabel("자료 유형").selectOption("term");
    await page.getByRole("link", { name:"근무성적평정", exact:true }).waitFor();
    assert.match(page.url(), /type=term/);
    await choose(page.getByRole("link", { name:"근무성적평정", exact:true }), touch);
    await pageIs(page, "근무성적평정");

    await chooseHeader(page, "지역 기준", touch);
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
    await page.locator("#rule-jne-first-appointment-27").getByText("최초 임용일부터 8년",{exact:true}).waitFor();
    await page.locator("#rule-jne-regional-appointment-exception-27").getByText("모성보호·육아 등 해당 사유",{exact:true}).waitFor();
    assert.equal(await page.locator("#rule-jne-head-day .status").textContent(), "원문 확인 필요");
    const regionOverview = page.getByRole("region", { name:"조회 기준일과 공식 원문" });
    assert.equal(await regionOverview.locator(".region-query-date time").getAttribute("datetime"), "2027-03-01");
    assert.equal(await regionOverview.locator(".region-status-date time").getAttribute("datetime"), todayInKorea());
    const comparisons = page.getByRole("region", { name:"변경 전·후 비교" });
    const firstComparison = comparisons.locator("details").first();
    assert.ok(await firstComparison.evaluate(details => details.open));
    const researchTopic = firstComparison.locator(".change-topic").filter({has:page.getByRole("heading", {name:"연구학교 근무 가산점",exact:true})});
    assert.equal(await researchTopic.count(), 1);
    assert.match(await researchTopic.locator(".change-side").first().textContent(), /합산 상한 1\.25점/);
    assert.match(await researchTopic.locator(".change-side").last().textContent(), /합산 상한 1\.0점/);
    const cells = await researchTopic.locator(".change-side").all();
    const [beforeBox, afterBox] = await Promise.all(cells.map(cell => cell.boundingBox()));
    assert.ok(touch ? beforeBox.y < afterBox.y : Math.abs(beforeBox.y - afterBox.y) < 2);
    assert.equal(await comparisons.locator("details").count(), 2);
    if (todayInKorea() < "2027-03-01") {
      await regionOverview.getByText(/^현재 시행 \d+건$/).waitFor();
      await regionOverview.getByText("시행 예정 5건").waitFor();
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
    assert.equal(await comparisons.locator("details").count(), 1);
    const endedTopic = firstComparison.locator(".change-topic").filter({has:page.getByRole("heading", {name:"2026 광주 초등 인사실무",exact:true})});
    const addedTopic = firstComparison.locator(".change-topic").filter({has:page.getByRole("heading", {name:"본인 명부 순위 확인",exact:true})});
    assert.match(await endedTopic.textContent(), /적용이 종료된 항목/);
    assert.match(await addedTopic.textContent(), /새 판본에 수록된 항목/);
    await inFirstScreen(officialSummary);
    await choose(officialSummary, touch);
    const gwangjuSource = regionOverview.getByRole("link", {name:/2027 광주 초등 교육공무원 인사관리기준.*공식 원문 열기/});
    const gwangjuUrl = new URL(await gwangjuSource.getAttribute("href"));
    assert.equal(gwangjuUrl.hostname,"cleaninsa.jge.go.kr");
    assert.equal(gwangjuUrl.searchParams.get("number"),"6137");
    await inFirstScreen(gwangjuSource);
    await choose(comparisons.getByRole("link", {name:"2027. 2. 28.",exact:true}), touch);
    await page.locator("#rule-gj-guide-26").waitFor();
    assert.equal(await page.locator("#rule-gj-appoint-27").count(), 0);
    await page.getByLabel("권역", {exact:true}).selectOption("seoul");
    assert.equal(await page.getByLabel("조회 기준일", {exact:true}).isVisible(), false);
    await choose(page.getByRole("button", {name:"이 기준 보기"}), touch);
    await pageIs(page, "서울 지역 기준");
    assert.equal(new URL(page.url()).hash, "#/regions/seoul");
    await page.getByRole("region", {name:"교육청 공식 자료"}).getByRole("link", {name:/^2027 서울/}).waitFor();
    await page.goto(new URL("#/regions/seoul?asOf=2025-03-01", url).href);
    assert.equal(await page.locator("#as-of").isVisible(), false);

    await chooseHeader(page, "점수 체험", touch);
    await pageIs(page, "점수 구조 체험");
    assert.equal(await page.locator("#weighted-score").textContent(), "98.010");
    assert.equal(await page.locator("#example-total").textContent(), "198.010");
    const selection = page.locator("#practice-selection");
    const weights = page.locator(".check-weight:visible");
    assert.deepEqual(await weights.allTextContents(), ["34%", "33%", "33%"]);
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
    assert.equal(await weights.count(), 0);
    await inFirstScreen(selection);
    await choose(page.getByRole("checkbox", {name:/2번째 최근 학년도/}), touch);
    assert.equal(await page.locator("#weighted-score").textContent(), "97.020");
    await selection.getByText("197.020점", { exact:true }).waitFor();
    assert.equal(await page.locator('[data-practice-weight="1"]').innerText(), "33%");
    await choose(page.getByRole("button", {name:"예제 초기화"}), touch);
    assert.equal(await page.locator("#weighted-score").textContent(), "98.010");
    await screenshot(page, `${label}-practice`);
    await checkAxe(page, `${label} practice`);
    await choose(page.getByRole("link", {name:"교장 승진",exact:true}), touch);
    await choose(page.locator(".practice-overview summary").filter({hasText:"교장 기본점 185점"}), touch);
    await page.locator(".score-overview").waitFor();
    assert.equal(await page.locator("#example-total").textContent(), "182.350");
    assert.deepEqual(await weights.allTextContents(), ["34%", "33%", "33%"]);

    assert.deepEqual(remoteRequests, []);
    assert.equal(await page.locator(".primary-nav").getByText("내 학습", {exact:true}).count(), 0);
    const professionalTab = page.locator('.primary-nav [data-nav="professional"]');
    await chooseHeader(page, "교육전문직", touch);
    await pageIs(page, "장학사·장학관 전직 길잡이");
    assert.equal(await professionalTab.getAttribute("aria-current"), "page");
    await inFirstScreen(page.getByRole("link", {name:"법정 자격 확인",exact:true}));
    await inFirstScreen(page.getByRole("link", {name:"지역별 전형 찾기",exact:true}));
    await choose(page.getByRole("link", {name:"법정 자격 확인",exact:true}), touch);
    await pageIs(page, "장학사·장학관 법정 자격");
    const qualifications = page.getByRole("heading", {name:"장학관·교육연구관 자격",exact:true}).locator("..");
    assert.equal(await qualifications.locator(".reference-row").count(), 6);
    assert.match(await qualifications.textContent(), /박사학위/);
    await qualifications.getByRole("heading", {name:"공식 근거"}).waitFor();
    if (touch) {
      const stacked = await qualifications.locator(".reference-row").first().evaluate(row =>
        row.querySelector("dd").getBoundingClientRect().top >= row.querySelector("dt").getBoundingClientRect().bottom);
      assert.ok(stacked);
    }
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

    await checkTransfer(page, touch, label);

    const videoTab = page.locator('.primary-nav [data-nav="videos"]');
    await chooseHeader(page, "참조영상", touch);
    await pageIs(page, "참조영상");
    await page.getByRole("heading", { name:"영상 목록" }).waitFor();
    assert.equal(await videoTab.getAttribute("aria-current"), "page");
    const count = page.locator("#video-count");
    const cards = page.locator(".video-card");
    const upperPager = page.getByRole("navigation", { name:"영상 목록 상단 페이지 이동" });
    const lowerPager = page.getByRole("navigation", { name:"영상 목록 하단 페이지 이동" });
    const nextAtTop = upperPager.getByRole("link", { name:"다음 페이지" });
    assert.equal(await count.textContent(), `${fullVideoCount}개`);
    assert.equal(await cards.count(), 12);
    if (touch) {
      const listBounds = await page.locator(".video-grid").boundingBox();
      assert.ok(listBounds.height <= options.viewport.height * 1.8, "Mobile list should fit within two viewport heights");
      const thumb = await cards.first().locator(".video-preview").boundingBox();
      assert.ok(thumb.width <= 120 && thumb.height <= 70);
    }
    await inFirstScreen(nextAtTop);
    const first = cards.first().getByRole("button", {name:/재생$/});
    const firstId = await first.getAttribute("data-play-video");
    assert.match(firstId, /^[\w-]{11}$/);
    await screenshot(page, `${label}-videos`);
    await checkAxe(page, `${label} videos`);
    const videoDialog = page.getByRole("dialog");
    const inlinePlayer = page.locator("#video-player iframe");
    const previewOrigin = "https://www.youtube-nocookie.com";
    await page.route(iframeApi, route => route.fulfill({contentType:"text/javascript", body:playerFixture}));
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
    assert.equal(playerUrl.searchParams.get("enablejsapi"), "1");
    assert.equal(playerUrl.searchParams.get("origin"), url.origin);
    assert.match(await inlinePlayer.getAttribute("allow"), /autoplay/);
    assert.match(await inlinePlayer.getAttribute("title"), /YouTube 플레이어/);
    assert.equal(new URL(await iframeRequest.headerValue("referer")).origin, url.origin);
    const bounds = await inlinePlayer.boundingBox();
    assert.ok(bounds.width >= 200 && bounds.height >= 200);
    assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= options.viewport.width + 1);
    assert.equal(page.url(), catalogUrl);
    assert.equal(context.pages().length, 1);
    await page.goBack();
    await inlinePlayer.waitFor({state:"detached"});
    assert.equal(page.url(), catalogUrl);
    assert.ok(await first.evaluate(button => document.activeElement === button));
    await page.goForward();
    await inlinePlayer.waitFor();
    if (touch) await choose(videoDialog.getByRole("button", {name:"닫기",exact:true}), true);
    else await page.keyboard.press("Escape");
    await inlinePlayer.waitFor({state:"detached"});
    assert.ok(await first.evaluate(button => document.activeElement === button));
    assert.equal(page.url(), catalogUrl);
    await choose(nextAtTop, touch);
    await upperPager.getByText(`2 / ${fullVideoPages}쪽`, { exact:true }).waitFor();
    assert.equal(await page.locator(":focus").getAttribute("id"), "video-results-title");
    assert.notEqual(await first.getAttribute("data-play-video"), firstId);
    if (!touch) {
      await choose(upperPager.getByRole("link", { name:"이전 페이지" }), touch);
      const visited = new Set();
      for (let pageNumber = 1; pageNumber <= fullVideoPages; pageNumber++) {
        await upperPager.getByText(`${pageNumber} / ${fullVideoPages}쪽`, { exact:true }).waitFor();
        const ids = await cards.getByRole("button", {name:/재생$/}).evaluateAll(buttons => buttons.map(button => button.dataset.playVideo));
        assert.equal(ids.length, Math.min(12, fullVideoCount - (pageNumber - 1) * 12));
        for (const id of ids) {
          assert.match(id, /^[\w-]{11}$/);
          assert.ok(!visited.has(id), id);
          visited.add(id);
        }
        if (pageNumber < fullVideoPages) {
          await choose(nextAtTop, touch);
        }
      }
      assert.equal(visited.size, fullVideoCount);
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
    await page.getByText(`${fullVideoCount}개`, { exact:true }).waitFor();
    assert.equal(await count.textContent(), `${fullVideoCount}개`);

    await chooseHeader(page, "통합검색", touch);
    await pageIs(page, "통합검색");
    await choose(page.getByRole("link", { name:"교감 자격연수", exact:true }), touch);
    const resultTypes = page.getByRole("navigation", { name:"검색 결과 유형" });
    const documentTab = resultTypes.locator("#search-documents-view");
    const qualificationDocuments = resultTypes.getByRole("link", { name:"자료 6", exact:true });
    const searchVideoTab = resultTypes.getByRole("link", { name:"영상 13", exact:true });
    await qualificationDocuments.waitFor();
    await searchVideoTab.waitFor();
    assert.equal(await page.locator(".result-item").count(), 6);
    await page.locator(".result-item").getByRole("link",{name:"2027학년도 광주 유·초등 승진·전보 기준",exact:true}).waitFor();
    await page.getByLabel("자료 유형").selectOption("term");
    await page.waitForURL(current => new URLSearchParams(current.hash.split("?")[1]).get("type") === "term");
    const termCount = await documentTab.textContent();
    assert.notEqual(termCount, "자료 6");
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
    await page.goBack();
    await inlinePlayer.waitFor({state:"detached"});
    assert.equal(page.url(), combinedVideo);
    assert.ok(await first.evaluate(button => document.activeElement === button));
    assert.equal(await page.getByRole("searchbox").inputValue(), "교감 자격연수");
    await upperPager.getByText("2 / 2쪽", { exact:true }).waitFor();
    await choose(documentTab, touch);
    await page.getByRole("heading", { name:"자료 검색 결과" }).waitFor();
    assert.equal(await page.getByRole("searchbox").inputValue(), "교감 자격연수");
    assert.equal(await page.getByLabel("자료 유형").inputValue(), "term");
    await chooseHeader(page, "통합검색", touch);
    await choose(page.getByRole("link", { name:"장학사", exact:true }), touch);
    await page.locator(".result-item").first().waitFor();
    assert.deepEqual((await page.locator(".result-item > a").allTextContents()).slice(0, 2), [
      "장학사·교육연구사 선발 과정", "장학사·장학관 법정 자격",
    ]);
    const laterDocument = page.locator(".result-item > a").nth(10);
    await laterDocument.evaluate(link => link.scrollIntoView({block:"center"}));
    const priorOffset = (await laterDocument.locator("..").boundingBox()).y;
    const searchUrl = page.url();
    await choose(laterDocument, touch);
    await page.waitForURL(current => current.hash.startsWith("#/professional/"));
    await page.goBack();
    await page.waitForURL(searchUrl);
    await laterDocument.waitFor();
    assert.ok(await laterDocument.evaluate(link => document.activeElement === link));
    assert.ok(Math.abs((await laterDocument.locator("..").boundingBox()).y - priorOffset) <= 2);

    await page.getByRole("searchbox").fill("교감 되려면");
    await choose(page.getByRole("button", {name:"검색",exact:true}), touch);
    await page.getByRole("link", {name:"교사에서 교감까지",exact:true}).waitFor();
    assert.equal(await page.locator(".result-item > a").first().innerText(), "교사에서 교감까지");
    await page.getByRole("searchbox").fill("교감자격연수");
    await choose(page.getByRole("button", {name:"검색",exact:true}), touch);
    await qualificationDocuments.waitFor();
    await searchVideoTab.waitFor();
    await page.getByLabel("자료 유형").selectOption("rule");
    await page.getByRole("heading", {name:"일치하는 자료를 찾지 못했습니다."}).waitFor();
    await choose(page.getByRole("link", {name:"자료 필터 초기화"}), touch);
    await qualificationDocuments.waitFor();
    assert.equal(await page.getByRole("searchbox").inputValue(), "교감자격연수");

    await page.goto(new URL("#/search?q=%EC%9D%BC%EC%B9%98%ED%95%98%EC%A7%80%EC%95%8A%EB%8A%94%EA%B2%80%EC%83%89%EC%96%B4", url).href);
    await page.getByRole("heading", { name:"일치하는 자료를 찾지 못했습니다." }).waitFor();
    await choose(page.getByRole("navigation", {name:"추천 검색어"}).getByRole("link", {name:"교감 자격연수",exact:true}), touch);
    await qualificationDocuments.waitFor();
    await page.getByRole("searchbox").fill("전남 연구학교 몇 점");
    await choose(page.getByRole("button", {name:"검색",exact:true}), touch);
    await choose(page.getByRole("link", {name:"‘전남 연구학교’로 검색",exact:true}), touch);
    const rules = page.locator(".result-item").filter({has:page.getByRole("link", {name:"전남 연구학교 근무 가산점",exact:true})});
    await rules.first().waitFor();
    assert.equal(await rules.count(), 2);
    const currentStates = await rules.locator(".result-title .status").allTextContents();
    assert.ok(currentStates.includes(todayInKorea() < "2027-03-01" ? "시행 예정" : "종전 기준"));
    await choose(rules.filter({hasText:"1.0점"}).getByRole("link"), touch);
    const selectedRule = page.locator("[data-selected-rule]");
    await selectedRule.waitFor();
    assert.match(await selectedRule.locator(".rule-context").textContent(), /전남.*조회 기준일/);
    assert.equal(await selectedRule.locator(".rule-context time").getAttribute("datetime"), todayInKorea() < "2027-03-01" ? "2027-03-01" : todayInKorea());
    assert.equal(await page.locator(":focus").getAttribute("id"), "rule-jne-research-100");
    assert.deepEqual(errors, []);
    assert.ok(remoteRequests.every(request => request === iframeApi || ["i.ytimg.com", "www.youtube-nocookie.com"].includes(new URL(request).hostname)));
    console.log(`${label} PASS · 통합검색·변경 비교·점수 체험·교육전문직·인사이동·학교 검색·전보 계산기·출처·영상 뒤로가기(대역)${axePath ? " 및 접근성 자동 점검" : ""}`);
  } finally {
    await context.close();
  }
}

async function checkTransfer(page, touch, label) {
  await chooseHeader(page, "교원 인사이동", touch);
  await pageIs(page, "교원 인사이동");
  const tabs = page.getByRole("navigation", {name:"교원 인사이동 자료 유형"});
  await page.getByLabel("기준 학년도").selectOption("jne-2027");
  await page.getByLabel("시·군", {exact:true}).selectOption("여수");
  await choose(page.getByRole("button", {name:"월배점 보기"}), touch);
  const rates = page.getByRole("region", {name:"여수 인사 급지 월배점"});
  await rates.waitFor();
  assert.equal(await rates.locator(".transfer-rate-card").count(), 2);
  assert.match(await rates.locator(".transfer-rate-card").first().getByRole("heading").innerText(), /여수 동/);
  assert.match(await rates.locator(".transfer-rate-card").last().getByRole("heading").innerText(), /여수 읍·면/);
  assert.match(await rates.locator(".transfer-rate-card").first().textContent(), /0\.35점/);
  assert.match(await rates.locator(".transfer-rate-card").last().textContent(), /3\.0점/);
  await choose(rates.locator("summary"), touch);
  await rates.getByText("시·군 15년 · 구역 15년 · 권역 무한").waitFor();
  await screenshot(page, `${label}-transfer-grades`);
  await checkAxe(page, `${label} transfer grades`);
  await choose(rates.getByRole("link", {name:"이 학년도 학교 급지 검색"}), touch);
  const search = page.getByRole("searchbox", {name:"학교명 또는 시·군"});
  await search.fill("여수한려초등학교");
  await page.getByLabel("자료 판본").selectOption("");
  const searchForm = page.getByRole("form", {name:"학교별 인사 급지와 지정 이력 검색"});
  await choose(searchForm.getByRole("button", {name:"학교 검색"}), touch);
  const schools = page.locator(".school-record");
  await schools.first().getByRole("heading", {name:"여수한려",exact:true}).waitFor();
  assert.equal(await schools.count(), 1);
  const scopes = schools.locator(".school-scope");
  assert.equal(await scopes.count(), 3);
  assert.match(await scopes.first().textContent(), /여수 관내 · 2027학년도.*관내 나c급지.*0\.10점/s);
  const grade2027 = scopes.filter({hasText:"전남 시·군 · 2027학년도"});
  const grade2026 = scopes.filter({hasText:"전남 시·군 · 2026학년도"});
  assert.match(await grade2027.textContent(), /b급지/);
  assert.match(await grade2026.textContent(), /b급지/);
  assert.match(await grade2027.locator("a").getAttribute("href"), /#page=4$/);
  await page.reload();
  await schools.first().waitFor();
  assert.equal(await search.inputValue(), "여수한려초등학교");
  await screenshot(page, `${label}-transfer-schools`);
  await checkAxe(page, `${label} school search`);
  await choose(schools.first().getByRole("link", {name:"이 학교 전보 점수 계산"}), touch);
  await page.getByRole("heading", {name:"여수 관내 전보 점수 계산기"}).waitFor();
  assert.equal(await page.getByLabel("근무 학교", {exact:true}).inputValue(), "여수한려");
  await page.goBack();
  await schools.first().waitFor();
  await choose(schools.first().getByRole("link", {name:"관내 전보 기준 보기"}), touch);
  await page.getByRole("heading", {name:"2027학년도 여수 관내 전보"}).waitFor();
  const roles = page.getByRole("navigation", {name:"직종별 관내 전보 기준"});
  const rateRow = page.locator(".local-rate-table tr").filter({has:page.getByRole("rowheader",{name:"나c",exact:true})});
  await rateRow.getByRole("cell", {name:"0.10점",exact:true}).waitFor();
  await choose(roles.getByRole("link", {name:"보건",exact:true}), touch);
  await rateRow.getByRole("cell", {name:"0.12점",exact:true}).waitFor();
  await choose(roles.getByRole("link", {name:"전문상담·사서",exact:true}), touch);
  await rateRow.getByRole("cell", {name:"0.08점",exact:true}).waitFor();
  assert.equal(await page.getByRole("columnheader", {name:"동일 급지",exact:true}).count(), 0);
  await page.reload();
  await rateRow.getByRole("cell", {name:"0.08점",exact:true}).waitFor();
  await screenshot(page, `${label}-yeosu-rules`);
  await checkAxe(page, `${label} Yeosu local transfers`);

  await choose(tabs.getByRole("link", {name:"학교 검색"}), touch);
  await search.fill("시전초등학교");
  await page.getByLabel("자료 판본").selectOption("jne-school-2027");
  await choose(searchForm.getByRole("button", {name:"학교 검색"}), touch);
  await schools.getByRole("heading", {name:"시전",exact:true}).waitFor();
  await choose(schools.locator("summary").filter({hasText:"2027학년도 급지 변동"}), touch);
  await schools.getByText("a급지 → b급지", {exact:true}).waitFor();
  assert.match(await schools.getByRole("link", {name:/변동 일람 PDF/}).getAttribute("href"), /#page=5$/);
  await search.fill("홍농유치원");
  await choose(searchForm.getByRole("button", {name:"학교 검색"}), touch);
  await schools.getByRole("heading", {name:"홍농유치원",exact:true}).waitFor();
  assert.match(await schools.textContent(), /a급지/);
  await choose(tabs.getByRole("link", {name:"농어촌 점수"}), touch);
  await page.getByRole("cell", {name:"0.0114점",exact:true}).waitFor();
  await page.getByText("2028. 2. 29. 평정까지").waitFor();
  await choose(page.getByRole("link", {name:"전남 농어촌 지정 이력 검색"}), touch);
  await search.fill("경호초");
  await choose(searchForm.getByRole("button", {name:"학교 검색"}), touch);
  const history = schools.filter({has:page.getByRole("heading", {name:"경호초",exact:true})});
  await history.waitFor();
  await choose(history.locator("summary"), touch);
  await history.getByText("최초 지정", {exact:false}).waitFor();
  await choose(tabs.getByRole("link", {name:"도서·벽지"}), touch);
  await page.getByRole("cell", {name:"0.167",exact:true}).waitFor();
  await checkAxe(page, `${label} island rates`);
  await choose(page.getByRole("link", {name:"학교·기관 등급 검색"}), touch);
  await page.getByRole("status").filter({hasText:"558건"}).waitFor();
  await choose(page.getByRole("navigation", {name:"학교 검색 결과 페이지"}).getByRole("link", {name:"다음",exact:true}), touch);
  await page.getByText("2 / 38 페이지").waitFor();
  await search.fill("가거도초");
  await choose(searchForm.getByRole("button", {name:"학교 검색"}), touch);
  const island = schools.filter({has:page.getByRole("heading", {name:"가거도초등학교",exact:true})});
  await island.waitFor();
  assert.match(await island.textContent(), /신안군.*도서 · 가지역/s);
  await choose(tabs.getByRole("link", {name:"전보·교류"}), touch);
  await page.getByRole("heading", {name:"종전 전남·광주 관할구역 간 교류·교환"}).waitFor();
  assert.match(await page.getByRole("link", {name:/교류·교환 계획 및 서식/}).getAttribute("href"), /nttSn=5193156/);
  await choose(tabs.getByRole("link", {name:"여수 전보 계산기"}), touch);
  await checkTransferCalculator(page, touch, label);
  await page.goto(new URL("#/search?q=" + encodeURIComponent("여수한려초"), url).href);
  const searchModes = page.getByRole("navigation", {name:"검색 결과 유형"});
  await searchModes.getByRole("link", {name:"학교 1",exact:true}).waitFor();
  const integrated = page.locator("#search-school-results");
  await integrated.getByRole("heading", {name:"여수한려",exact:true}).waitFor();
  assert.equal(await integrated.locator(".school-scope").count(), 3);
  await choose(searchModes.getByRole("link", {name:"학교 1",exact:true}),touch);
  await integrated.getByRole("link", {name:"학년도·지역 필터로 검색"}).waitFor();
  await checkAxe(page, `${label} integrated school search`);
  await choose(integrated.getByRole("link", {name:"학년도·지역 필터로 검색"}),touch);
  await search.waitFor();
  assert.equal(await search.inputValue(),"여수한려초");
  await choose(page.getByRole("link", {name:"출처 및 적용 기준"}), touch);
  await page.getByRole("heading", {name:"공통 법령·훈령",exact:true}).waitFor();
  assert.ok(await page.locator(".source-list-row").count() >= 73);
  const kinds = page.getByRole("navigation", {name:"출처 종류"});
  await choose(kinds.getByRole("link", {name:"교원 인사이동"}), touch);
  await kinds.locator('[aria-current="page"]').filter({hasText:"교원 인사이동"}).waitFor();
  await page.getByRole("heading", {level:2,name:"교원 인사이동",exact:true}).waitFor();
  assert.equal(await page.getByRole("heading", {name:"교육청 승진 기준",exact:true}).count(), 0);
  await page.getByRole("heading", {name:"2027학년도 여수교육지원청 교육공무원 인사관리기준",exact:true}).waitFor();
  await screenshot(page, `${label}-sources`);
  await checkAxe(page, `${label} grouped sources`);
}

async function checkTransferCalculator(page, touch, label) {
  const form = page.getByRole("form", {name:"여수 관내 전보 점수 입력"});
  const job = form.getByLabel("직종", {exact:true});
  const school = form.getByLabel("근무 학교", {exact:true});
  const years = form.getByLabel("년", {exact:true});
  const days = form.getByLabel("남은 일", {exact:true});
  const filter = form.getByRole("searchbox", {name:"학교명 검색"});
  const submit = form.getByRole("button", {name:"전보 점수 계산",exact:true});
  const grade = page.locator("[data-calculator-grade]");
  const score = page.locator("[data-calculator-score]");
  const output = page.locator("[data-calculator-output]");
  const previous = form.getByRole("checkbox", {name:"급지 개정 전후에 모두 근무했어요"});
  await school.waitFor();
  assert.equal(await school.inputValue(), "");
  await filter.fill("없는학교");
  await form.getByText("일치하는 학교가 없습니다.", {exact:true}).waitFor();
  await filter.fill("한려");
  assert.equal(await school.locator("option").count(),2);
  await school.selectOption("여수한려");
  await choose(submit, touch);
  assert.equal(await years.evaluate(input => input.validity.customError), true);
  await years.fill("2");
  await choose(submit, touch);
  await score.waitFor();
  await filter.fill("");
  await choose(submit,touch);
  assert.equal(await grade.textContent(), "적용 나c급지");
  assert.equal(await score.textContent(), "11.4점");
  assert.equal(await page.locator("[data-calculator-career]").textContent(), "9점");
  assert.equal(await page.locator("[data-calculator-regional]").textContent(), "2.4점");
  assert.equal(await page.locator(":focus").getAttribute("id"), "transfer-calculator-result-title");
  await choose(page.locator("summary").filter({hasText:"계산 근거 조항과 쪽수"}), touch);
  await output.getByText(/제10조 <표 1> · PDF 9쪽/).waitFor();
  await output.getByText(/제11조 제2항.*PDF 12쪽/).waitFor();
  await output.getByText(/제13조 <표 2> · PDF 13쪽/).waitFor();
  await output.getByText(/제12조 제1항 · PDF 12쪽/).waitFor();
  await output.getByText("정기전보 기본 요건").waitFor();
  await screenshot(page, `${label}-yeosu-calculator`);
  await checkAxe(page, `${label} Yeosu calculator result`);

  await job.selectOption("health");
  assert.equal(await school.inputValue(), "여수한려");
  assert.equal(await score.count(), 0);
  await days.fill("15");
  await choose(submit, touch);
  assert.equal(await score.textContent(), "12.375점");
  await page.getByText(/25개월 인정.*15일 1개월 환산/).waitFor();
  await choose(page.getByRole("link",{name:"관내 전보 기준 보기",exact:true}),touch);
  await page.getByRole("heading",{name:"2027학년도 여수 관내 전보"}).waitFor();
  await page.goBack();
  await score.waitFor();
  assert.equal(await job.inputValue(),"health");
  assert.equal(await school.inputValue(),"여수한려");
  assert.equal(await days.inputValue(),"15");
  assert.equal(await score.textContent(),"12.375점");

  await job.selectOption("counsel");
  await days.fill("");
  await choose(previous, touch);
  await choose(submit, touch);
  assert.equal(await grade.textContent(), "적용 가b급지");
  assert.equal(await score.textContent(), "12.36점");
  await page.getByText(/개정 전 가b급지 12.36점 · 개정 후 나c급지 10.92점/).waitFor();
  await choose(page.locator("summary").filter({hasText:"계산 근거 조항과 쪽수"}), touch);
  await output.getByText(/제10조 제2항 · PDF 11쪽/).waitFor();
  await school.selectOption("거문");
  assert.equal(await previous.isVisible(), false);
  await years.fill("3");
  await choose(submit, touch);
  assert.equal(await score.textContent(), "25.2점");
  await page.getByText(/36개월 인정 · 24개월 상한 적용/).waitFor();

  await job.selectOption("elementary");
  await school.selectOption("여수한려");
  await choose(form.getByText("날짜로 계산", {exact:true}),touch);
  await form.getByLabel("근무 시작일").fill("2026-03-14");
  await form.getByLabel("평정 기준일").fill("2027-02-28");
  await choose(submit,touch);
  assert.equal(await score.textContent(),"5.7점");
  await page.getByText(/11개월 15일 → 12개월 인정/).waitFor();
  await output.getByText(/입력 기간 기준 365일 미만/).waitFor();
  await choose(form.getByRole("button",{name:"제외 기간 추가"}),touch);
  await form.getByLabel("제외 시작일").fill("2026-09-01");
  await form.getByLabel("제외 마지막 날").fill("2026-09-30");
  await choose(form.locator("summary").filter({hasText:"확인한 가산점 입력"}),touch);
  await form.getByLabel("가산점 합계 (점)").fill("0.2");
  await choose(submit,touch);
  assert.equal(await score.textContent(),"5.425점");
  assert.equal(await page.locator("[data-calculator-bonus-score]").textContent(),"+ 0.2점");
  await output.getByText(/제외 30일 · 인정 322일/).waitFor();
  await screenshot(page,`${label}-yeosu-dates`);
  await checkAxe(page,`${label} Yeosu dates and bonus`);
  await pageIs(page, "교원 인사이동");
}

async function extraChecks() {
  for (const width of [320, 360, 768, 1024]) {
    const page = await browser.newPage({viewport:{width,height:width === 320 ? 667 : 900},hasTouch:width < 800,isMobile:width < 700,serviceWorkers:"block"});
    for (const [path, title] of [
      ["", homeHeading], ["#/guide", "교사에서 교감까지"], ["#/regions/jeonnam?asOf=2027-03-01", "전남 지역 기준"],
      ["#/practice", "점수 구조 체험"], ["#/professional", "장학사·장학관 전직 길잡이"], ["#/videos", "참조영상"],
      ["#/search?q=교감+자격연수&view=videos", "통합검색"],
      ["#/transfers", "교원 인사이동"], ["#/transfers/islands", "교원 인사이동"],
      ["#/transfers/moves?local=yeosu-2027", "교원 인사이동"],
      ["#/transfers/calculator", "교원 인사이동"],
      [`#/transfers/schools?q=${encodeURIComponent("여수한려초")}`, "교원 인사이동"],
    ]) {
      await page.goto(new URL(path, url).href);
      if (path === "#/videos" || path.includes("view=videos")) await page.locator(".video-card").first().waitFor();
      await pageIs(page, title);
      if (!path) {
        await checkHeader(page);
        if (width <= 360) {
          const toggle = page.getByRole("button", {name:"메뉴",exact:true});
          const links = page.locator("#site-links");
          assert.equal(await links.isVisible(), false);
          await choose(toggle, true);
          assert.equal(await toggle.getAttribute("aria-expanded"), "true");
          await checkHeader(page);
          if (width === 360) {
            await page.keyboard.press("Escape");
            assert.ok(await toggle.evaluate(el => el.getAttribute("aria-expanded") === "false" && document.activeElement === el));
            await page.keyboard.press("Enter");
            const search = page.locator("#search-query");
            for (let index = 0; index < 10 && !(await search.evaluate(el => el === document.activeElement)); index++) {
              await page.keyboard.press("Tab");
            }
            assert.ok(await search.evaluate(el => el === document.activeElement));
            assert.equal(await links.isVisible(), false);
            assert.ok(await search.evaluate(el => {
              const rect = el.getBoundingClientRect();
              return document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2) === el;
            }));
            continue;
          }
          const tools = page.locator(".header-utilities");
          const summary = tools.locator("summary");
          await choose(summary, true);
          await choose(tools.getByRole("button", {name:"QR 코드로 접속"}), true);
          const qr = page.getByRole("dialog", {name:/카메라로 찍어서 들어와요/});
          await qr.waitFor();
          await qr.getByRole("img", {name:/주소 QR 코드/}).evaluate(image => image.decode());
          await choose(qr.getByRole("button", {name:"닫기",exact:true}), true);
          await choose(tools.getByRole("button", {name:"앱 설치",exact:true}), true);
          const install = page.getByRole("dialog", {name:/앱으로 설치하기/});
          await install.waitFor();
          await page.keyboard.press("Escape");
          await install.waitFor({state:"detached"});
          await page.keyboard.press("Escape");
          assert.ok(await summary.evaluate(el => !el.parentElement.open && document.activeElement === el));
          await page.keyboard.press("Escape");
          assert.ok(await toggle.evaluate(el => el.getAttribute("aria-expanded") === "false" && document.activeElement === el));
          await chooseHeader(page, "승진 길잡이", true);
          await pageIs(page, "교사에서 교감까지");
          assert.equal(await links.isVisible(), false);
        }
      }
      if (width === 320 && path === "#/practice") await inFirstScreen(page.locator(".check-row").first());
    }
    await page.locator(".school-record").first().waitFor();
    await pageIs(page, "교원 인사이동");
    await page.close();
  }

  const keyboardPage = await browser.newPage({viewport:{width:1440,height:900}});
  await keyboardPage.goto(url.href);
  await pageIs(keyboardPage, homeHeading);
  await keyboardPage.keyboard.press("Tab");
  assert.equal(await keyboardPage.locator(":focus").textContent(), "본문으로 건너뛰기");
  await keyboardPage.keyboard.press("Enter");
  assert.equal(await keyboardPage.locator(":focus").getAttribute("id"), "main-content");
  await keyboardPage.keyboard.press("Tab");
  assert.equal(await keyboardPage.locator(":focus").getAttribute("id"), "search-query");
  await keyboardPage.keyboard.type("근평");
  await keyboardPage.keyboard.press("Enter");
  await pageIs(keyboardPage, "통합검색");
  assert.equal(await keyboardPage.locator(":focus").textContent(), "통합검색");
  await keyboardPage.close();

  const failedData = await browser.newPage({serviceWorkers:"block"});
  const failurePattern = "**/data/regions.json";
  await failedData.route(failurePattern, route => route.fulfill({status:503, body:"fixture"}));
  await failedData.goto(url.href);
  await pageIs(failedData, "자료를 불러오지 못했습니다");
  await failedData.unroute(failurePattern);
  await failedData.getByRole("button", { name:"다시 불러오기" }).click();
  await pageIs(failedData, homeHeading);
  await failedData.close();

  const videosFailure = await browser.newPage({serviceWorkers:"block"});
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
  assert.equal(await videosFailure.locator(".result-item").count(), 6);
  await videosFailure.getByRole("link", { name:"영상 확인 불가", exact:true }).click();
  await videosFailure.getByText("영상 목록을 불러오지 못했습니다.").waitFor();
  await videosFailure.unroute(videoPattern);
  await videosFailure.getByRole("button", { name:"영상 목록 다시 불러오기" }).click();
  await videosFailure.getByRole("link", { name:"영상 13", exact:true }).waitFor();
  await videosFailure.getByRole("link", { name:"참조영상", exact:true }).click();
  await videosFailure.getByRole("heading", { name:"영상 목록" }).waitFor();
  assert.equal(await videosFailure.locator("#video-count").textContent(), `${fullVideoCount}개`);
  assert.ok(await videosFailure.evaluate(() => !window.legacyStorageAccessed));
  await videosFailure.close();

  const schoolFailure = await browser.newPage({ serviceWorkers:"block" });
  await schoolFailure.route("**/data/transfer-schools.json", route => route.fulfill({status:503, body:"fixture"}));
  await schoolFailure.goto(new URL("#/transfers/schools", url).href);
  await schoolFailure.getByRole("heading", {name:"학교별 자료를 불러오지 못했습니다"}).waitFor();
  await schoolFailure.unroute("**/data/transfer-schools.json");
  await schoolFailure.getByRole("button", {name:"다시 불러오기"}).click();
  await schoolFailure.getByRole("heading", {name:"학교별 조회 결과"}).waitFor();
  await schoolFailure.close();

  const playbackFailure = await browser.newPage({ ...phone, serviceWorkers:"block" });
  await playbackFailure.addInitScript(() => { window.playerFixtureWaiting = true; });
  await playbackFailure.route(iframeApi, route => route.fulfill({contentType:"text/javascript", body:playerFixture}));
  let blockEmbed = true;
  await playbackFailure.route(embedPattern, route => blockEmbed
    ? route.abort("failed")
    : route.fulfill({contentType:"text/html", body:'<html lang="ko"><title>재시도 대역</title></html>'}));
  await playbackFailure.goto(new URL("#/videos", url).href);
  const firstVideo = playbackFailure.locator(".video-card [data-play-video]").first();
  const failure = playbackFailure.waitForEvent("requestfailed", {predicate:req => req.url().includes("youtube-nocookie.com/embed/")});
  await choose(firstVideo, true);
  await failure;
  const player = playbackFailure.getByRole("dialog");
  await player.getByText("영상이 표시되지 않으면 다시 불러오세요.").waitFor({timeout:12_000});
  blockEmbed = false;
  await playbackFailure.evaluate(() => { window.playerFixtureWaiting = false; });
  const success = playbackFailure.waitForResponse(response => response.status() === 200 && response.url().includes("youtube-nocookie.com/embed/"));
  await choose(player.getByRole("button", {name:"영상 다시 불러오기",exact:true}), true);
  await success;
  await playbackFailure.waitForFunction(() => document.getElementById("video-player-status").textContent === "");
  await choose(player.getByRole("button", {name:"닫기",exact:true}), true);
  await player.waitFor({state:"hidden"});
  assert.equal(playbackFailure.context().pages().length, 1);
  assert.ok(await firstVideo.evaluate(button => document.activeElement === button));
  await playbackFailure.close();
  console.log("추가 PASS · 320/360/768/1024px 메뉴 배치 및 설치·QR, 키보드, 목록·영상 오류 복구(대역), 이전 링크 이동");
}

try {
  await checkProfile("pc-1440", { viewport:{width:1440,height:980} }, false);
  await checkProfile("mobile-390", phone, true);
  await extraChecks();
} finally {
  await browser.close();
}

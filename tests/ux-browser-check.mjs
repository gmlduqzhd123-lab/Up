import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const playwright = process.env.PLAYWRIGHT_MODULE && pathToFileURL(resolve(process.env.PLAYWRIGHT_MODULE)).href;
const {chromium} = await import(playwright || "playwright-core");
const base = new URL(process.env.TEST_URL ?? "http://127.0.0.1:4173/");
const directory = process.env.SCREENSHOT_DIR;
if (directory) await mkdir(directory,{recursive:true});
const browser = await chromium.launch({executablePath:process.env.CHROME_PATH || undefined,headless:true});

function pageURL(hash) {
  return new URL(hash,base).href;
}

async function capture(page, name) {
  if (!directory) return;
  await page.evaluate(async()=>{await document.fonts.ready});
  await page.screenshot({path:resolve(directory,name+".png"),animations:"disabled"});
}

async function review(name, viewport, touch) {
  const context = await browser.newContext({viewport,isMobile:touch,hasTouch:touch,locale:"ko-KR",
    permissions:["clipboard-read","clipboard-write"],serviceWorkers:"block"});
  const page = await context.newPage();
  const open = hash => page.goto(pageURL(hash),{waitUntil:"domcontentloaded"});
  const activate = locator => touch ? locator.tap() : locator.click();
  const errors = [];
  page.on("pageerror",error=>errors.push(error.message));
  try {
    await open("");
    const quick = page.getByRole("navigation",{name:"학교 급지와 전보 점수 바로가기"});
    await quick.getByRole("link",{name:"학교 급지 찾기",exact:true}).waitFor();
    for (const [label, hash] of [["학교 급지 찾기","#/transfers/schools"],["여수 전보 점수 계산","#/transfers/calculator"]]) {
      const entry = quick.getByRole("link",{name:label,exact:true});
      assert.equal(await entry.getAttribute("href"),hash);
      const rect = await entry.boundingBox();
      assert.ok(rect.y + rect.height <= viewport.height);
    }
    await capture(page,name+"-home-quick");

    const compare = page.getByRole("link",{name:"전남·광주 기준 비교",exact:true});
    const compareBox = await compare.boundingBox();
    assert.ok(compareBox.y + compareBox.height <= viewport.height);
    await activate(compare);
    await page.getByRole("heading",{name:"2027학년도 전남·광주 승진·전보 비교",exact:true}).waitFor();
    const promotions = page.getByRole("table",{name:"승진 가산점",exact:true});
    const transfer = page.getByRole("table",{name:"전보 점수·근무연한",exact:true});
    const schoolComparison = page.getByRole("table",{name:"학교 급지·인사구역",exact:true});
    for (const table of [promotions,transfer,schoolComparison]) {
      assert.deepEqual(await table.getByRole("columnheader").allTextContents(),["항목","전남","광주"]);
      const left = await table.getByRole("columnheader",{name:"전남",exact:true}).boundingBox();
      const right = await table.getByRole("columnheader",{name:"광주",exact:true}).boundingBox();
      assert.ok(left.x < right.x && Math.abs(left.y - right.y) < 1 && right.x + right.width <= viewport.width);
    }
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= document.documentElement.clientWidth));
    const research = promotions.getByRole("row",{name:/연구학교 근무/});
    assert.match(await research.getByRole("cell").nth(0).textContent(),/0\.0144점[\s\S]*3월 1일[\s\S]*1\.25점/);
    assert.match(await research.getByRole("cell").nth(1).textContent(),/0\.012점[\s\S]*1\.0점/);
    await capture(page,name+"-personnel-comparison");

    const topics = page.getByRole("navigation",{name:"비교표 바로가기"});
    await activate(topics.getByRole("link",{name:"전보 점수·근무연한",exact:true}));
    await page.waitForFunction(()=>document.activeElement.id === "comparison-transfer-title");
    await page.reload();
    await page.waitForFunction(()=>document.activeElement.id === "comparison-transfer-title");
    assert.equal(await topics.getByRole("link",{name:"전보 점수·근무연한",exact:true}).getAttribute("aria-current"),"location");
    const score = transfer.getByRole("row",{name:/기본 전보 점수/});
    assert.match(await score.getByRole("cell").nth(0).textContent(),/최대 8년/);
    assert.match(await score.getByRole("cell").nth(1).textContent(),/월 1\.0점 · 최대 48점/);
    assert.match(await transfer.getByRole("row",{name:/^근무연한/}).getByRole("cell").nth(1).textContent(),/만료는 4년/);
    await activate(page.getByText("전보 점수·근무연한 공식 근거",{exact:true}));
    assert.match(await page.getByRole("link",{name:/전남 제34조 근속상한연한/}).getAttribute("href"),/#page=20$/);
    await capture(page,name+"-personnel-transfer-comparison");

    await activate(topics.getByRole("link",{name:"학교 급지·인사구역",exact:true}));
    await page.waitForFunction(()=>document.activeElement.id === "comparison-schools-title");
    await activate(schoolComparison.getByRole("link",{name:"여수한려초 급지 보기",exact:true}));
    const jeonnamExample = page.locator(".school-record").filter({has:page.getByRole("heading",{name:"여수한려",exact:true})});
    await jeonnamExample.getByText("b급지",{exact:true}).waitFor();
    const returnToComparison = page.getByRole("navigation",{name:"지역별 전보 학교 자료"}).getByRole("link",{name:"전남·광주 기준 비교",exact:true});
    await activate(returnToComparison);
    await schoolComparison.waitFor();
    await activate(schoolComparison.getByRole("link",{name:"광주동초 인사구역 보기",exact:true}));
    const gwangjuExample = page.locator(".school-record").filter({has:page.getByRole("heading",{name:"광주동초등학교",exact:true})});
    await gwangjuExample.getByText("동-5",{exact:true}).waitFor();
    await page.goBack();
    await schoolComparison.getByRole("link",{name:"광주동초 인사구역 보기",exact:true}).waitFor();

    await activate(page.getByRole("link",{name:"전남 급지 변동표",exact:true}));
    const changeTable = page.getByRole("table",{name:"전남 학교 급지 변동표",exact:true});
    await changeTable.waitFor();
    await page.getByRole("status").filter({hasText:/^33건$/}).waitFor();
    const changes = page.getByRole("form",{name:"학교 급지 변동 검색"});
    const changeYear = changes.getByLabel("변동 시행 학년도");
    const changeSearch = changes.getByRole("button",{name:"변동 검색",exact:true});
    await changeYear.selectOption("2027");
    await activate(changeSearch);
    await page.getByRole("status").filter({hasText:/^17건$/}).waitFor();
    const sijeonChange = changeTable.getByRole("row").filter({hasText:"시전초등학교"});
    await sijeonChange.getByText("a → b",{exact:true}).waitFor();
    await activate(sijeonChange.getByRole("link",{name:"시전초등학교",exact:true}));
    const sijeonSchool = page.locator(".school-record").filter({has:page.getByRole("heading",{name:"시전",exact:true})});
    await sijeonSchool.getByText("b급지",{exact:true}).waitFor();
    await page.goBack();
    await page.getByRole("status").filter({hasText:/^17건$/}).waitFor();
    await changeYear.selectOption("2026");
    await activate(changeSearch);
    await page.getByRole("status").filter({hasText:/^16건$/}).waitFor();
    await changes.getByRole("searchbox").fill("토지초 연곡분교");
    await activate(changeSearch);
    const closedSchool = changeTable.getByRole("row").filter({hasText:"토지초등학교연곡분교장"});
    await closedSchool.getByText("폐교",{exact:true}).waitFor();
    assert.equal(await closedSchool.getByRole("link").count(),0);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= document.documentElement.clientWidth));
    await capture(page,name+"-school-change-archive");

    const documentTab = page.getByRole("navigation",{name:"교원 인사이동 자료 유형"}).getByRole("link",{name:"작성·서식",exact:true});
    await activate(documentTab);
    const filing = page.getByRole("region",{name:"전남 인사시스템에서 내신서 작성"});
    await filing.waitFor();
    await filing.getByText(/최대 96개월/).waitFor();
    assert.equal(await filing.locator(".timeline-step").count(),3);
    assert.equal(await filing.getByRole("link",{name:/교육청 설명 영상/}).getAttribute("href"),"https://youtu.be/Tf33i4nbG-8");
    await activate(filing.getByText("내신서에 첨부할 증빙 확인",{exact:true}));
    await filing.getByRole("row").filter({hasText:"초·중통합운영학교 겸임수업"}).getByText(/원본대조필/).waitFor();
    const yeosuForms = page.getByRole("region",{name:"여수 관내 전보 서식 1~5"});
    assert.equal(await yeosuForms.getByRole("rowheader").count(),5);
    await activate(yeosuForms.getByRole("link",{name:"여수시 근속기간 계산",exact:true}));
    const tenure = page.getByRole("form",{name:"여수시 근속기간 입력"});
    await tenure.waitFor();
    await activate(tenure.getByText("서식 5에 입력할 근속 구간 확인",{exact:true}));
    await tenure.getByText(/법정도서 2년, 벽지 3년, 교육장 지정학교 4년/).waitFor();
    await tenure.getByText(/2027년 2월 28일까지 근무/).waitFor();
    await tenure.getByLabel("근무 시작일",{exact:true}).nth(0).fill("2026-03-01");
    await tenure.getByLabel("근무 종료일",{exact:true}).nth(0).fill("2026-03-17");
    await activate(tenure.getByRole("button",{name:"근무기간 추가",exact:true}));
    await tenure.getByLabel("근무 시작일",{exact:true}).nth(1).fill("2026-04-01");
    await tenure.getByLabel("근무 종료일",{exact:true}).nth(1).fill("2026-04-13");
    const tenureCalculate = tenure.getByRole("button",{name:"근속기간 계산",exact:true});
    await activate(tenureCalculate);
    await page.getByText("0년 1개월 0일",{exact:true}).waitFor();
    await page.getByText(/구간별 합계 0개월 \+ 30일/).waitFor();
    const startBox = await tenure.getByLabel("근무 시작일",{exact:true}).first().boundingBox();
    const endBox = await tenure.getByLabel("근무 종료일",{exact:true}).first().boundingBox();
    assert.ok(startBox.x + startBox.width <= endBox.x || startBox.y + startBox.height <= endBox.y);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= document.documentElement.clientWidth));
    await capture(page,name+"-yeosu-tenure");
    await tenure.getByLabel("근무 시작일",{exact:true}).nth(1).fill("2026-03-17");
    await activate(tenureCalculate);
    await tenure.getByRole("alert").getByText(/근무기간이 겹칩니다/).waitFor();
    assert.equal(await page.locator(":focus").getAttribute("id"),"tenure-from-2");
    await activate(page.getByRole("button",{name:"이 페이지 링크 복사",exact:true}));
    await page.getByText("이 페이지 링크를 복사했습니다.",{exact:true}).waitFor();
    const tenureLink = await page.evaluate(()=>navigator.clipboard.readText());
    assert.match(tenureLink,/[?&]view=tenure/);
    assert.doesNotMatch(tenureLink,/2026-03-17/);

    await open("#/professional/supervisor");
    const tenureGuide = page.locator(".information-card").filter({
      has:page.getByRole("heading",{name:"전남권 교육전문직 임기와 본청 장학사 전형",exact:true}),
    });
    await tenureGuide.getByText(/현임 기관 4년/).waitFor();
    assert.match(await tenureGuide.getByRole("link",{name:/2027 전남 유·초등 교육전문직원 임용/}).getAttribute("href"),/#page=18$/);

    await open("");
    await activate(page.getByRole("link",{name:"전남 2027학년도 기준",exact:true}));
    await page.getByLabel("조회 기준일",{exact:true}).waitFor();
    await activate(page.getByRole("link",{name:"2027학년도 전남 유·초등 승진·전보 기준 보기",exact:true}));
    await page.getByRole("heading",{name:"2027학년도 전남 유·초등 승진·전보 기준",exact:true}).waitFor();
    const promotion = page.getByRole("link",{name:/2027 전남 유·초등 승진임용과 임지 배치/});
    assert.match(await promotion.getAttribute("href"),/#page=10$/);
    await page.getByText(/2026년 3월 31일자 명부에 등재된 사람입니다/).waitFor();
    const forms = page.getByRole("link",{name:/2027년 3월 1일자 전남 유·초등 인사자료 작성 안내 및 서식/}).first();
    assert.equal(new URL(await forms.getAttribute("href")).searchParams.get("nttSn"),"5200903");
    await capture(page,name+"-jeonnam-2027-guide");
    await activate(page.getByRole("link",{name:"2027 전남 시·군 월배점",exact:true}));
    assert.equal(await page.getByLabel("기준 학년도",{exact:true}).inputValue(),"jne-2027");
    await page.goBack();
    await activate(page.getByRole("link",{name:"2027 전남 학교별 급지 찾기",exact:true}));
    const officialSchoolList = page.getByRole("link",{name:/학교급지표 교육청 게시글/});
    assert.equal(new URL(await officialSchoolList.getAttribute("href")).searchParams.get("nttSn"),"5202438");
    await page.getByRole("status").filter({hasText:"481건"}).waitFor();

    await open("");
    await activate(page.getByRole("link",{name:"광주 2027학년도 기준",exact:true}));
    await page.locator("#rule-gj-kindergarten-appoint-27").waitFor();
    await activate(page.getByRole("link",{name:"2027학년도 광주 유·초등 승진·전보 기준 보기",exact:true}));
    await page.getByRole("heading",{name:"2027학년도 광주 유·초등 승진·전보 기준",exact:true}).waitFor();
    for (const [label,number] of [["초등 교장·교감 승진임용","6137"],["유치원 원장·원감 승진임용","6147"]]) {
      const card = page.locator(".information-card").filter({has:page.getByRole("heading",{name:label,exact:true})});
      const official = card.getByRole("link",{name:/인사관리기준/});
      assert.equal(new URL(await official.getAttribute("href")).searchParams.get("number"),number);
    }
    await capture(page,name+"-gwangju-2027-guide");
    await activate(page.getByRole("link",{name:"광주 전보 기준과 서식",exact:true}));
    await page.getByRole("heading",{name:"광주 초등 정기전보와 학교군",exact:true}).waitFor();
    await page.getByRole("heading",{name:"광주 유치원 정기전보와 유치원군",exact:true}).waitFor();
    assert.equal(await page.getByRole("heading",{name:"전남 정기 전보와 점수",exact:true}).count(),0);
    const areaSwitcher = page.getByRole("navigation",{name:"교원 인사이동 관할"});
    await activate(areaSwitcher.getByRole("link",{name:"전남 기준",exact:true}));
    await page.getByRole("heading",{name:"전남 정기 전보와 점수",exact:true}).waitFor();
    const principalOrder = page.locator("#transfer-jeonnam-principal-transfer-order");
    await principalOrder.getByText(/관내 희망자, 관외 현임교 만료자/).waitFor();
    assert.match(await principalOrder.getByRole("link",{name:/교장·원장 명부 작성/}).getAttribute("href"),/#page=14$/);
    await page.locator("#transfer-jeonnam-career-transfer-bonuses").getByText(/2028년 3월 1일부터 삭제/).waitFor();
    await page.locator("#transfer-jeonnam-transfer-exceptions").getByText(/제40조 제1항 제3호 나목은 2027년 3월 1일부터 삭제/).waitFor();
    assert.equal(await page.getByRole("heading",{name:"광주 초등 정기전보와 학교군",exact:true}).count(),0);
    await activate(areaSwitcher.getByRole("link",{name:"광주 기준",exact:true}));
    const transferMenu = page.getByRole("navigation",{name:"교원 인사이동 자료 유형"});
    await activate(transferMenu.getByRole("link",{name:"농어촌 점수",exact:true}));
    await page.getByRole("heading",{name:"광주 농촌지역학교 근무 경력",exact:true}).waitFor();
    assert.match(await page.getByRole("link",{name:/광주 초등 농촌지역학교/}).getAttribute("href"),/#page=94$/);

    await open("#/guide/gwangju-personnel-2027");
    await activate(page.getByRole("link",{name:"광주 초등 학교군 검색",exact:true}));
    await page.getByRole("status").filter({hasText:"157건"}).waitFor();
    const gwangjuForm = page.getByRole("form",{name:"학교별 인사 급지와 지정 이력 검색"});
    const gwangjuQuery = gwangjuForm.getByRole("searchbox");
    const gwangjuSubmit = gwangjuForm.getByRole("button",{name:"학교 검색",exact:true});
    assert.equal(await gwangjuForm.getByLabel("자료 판본").inputValue(),"gj-elementary-2027");
    assert.equal(await gwangjuForm.getByLabel("시·도").inputValue(),"광주");
    await gwangjuQuery.fill("효광초");
    await activate(gwangjuSubmit);
    const elementary = page.locator(".school-record").filter({has:page.getByRole("heading",{name:"효광초등학교",exact:true})});
    await elementary.getByText("서-2",{exact:true}).waitFor();
    await elementary.getByText("휴교",{exact:true}).waitFor();
    assert.match(await elementary.getByRole("link",{name:/원문 PDF 5쪽/}).getAttribute("href"),/#page=5$/);
    await capture(page,name+"-gwangju-elementary-zone");

    await open("#/guide/gwangju-personnel-2027");
    await activate(page.getByRole("link",{name:"광주 유치원군 검색",exact:true}));
    await page.getByRole("status").filter({hasText:"139건"}).waitFor();
    const gyNotice = page.getByRole("link",{name:/인사구역 일람표 교육청 게시글/});
    assert.equal(new URL(await gyNotice.getAttribute("href")).searchParams.get("acode"),"24892");
    await gwangjuQuery.fill("서-2");
    await activate(gwangjuSubmit);
    await page.getByRole("status").filter({hasText:"23건"}).waitFor();
    await gwangjuQuery.fill("화개");
    await activate(gwangjuSubmit);
    const kindergarten = page.locator(".school-record").filter({has:page.getByRole("heading",{name:"화개초등학교병설유치원",exact:true})});
    await kindergarten.getByText("서-2",{exact:true}).waitFor();
    await kindergarten.getByText("휴원",{exact:true}).waitFor();
    await kindergarten.getByText(/9월 1일자 재개원 예정/).waitFor();
    await capture(page,name+"-gwangju-kindergarten-zone");
    const schoolAreas = page.getByRole("navigation",{name:"지역별 전보 학교 자료"});
    await activate(schoolAreas.getByRole("link",{name:"전남 인사 급지",exact:true}));
    await schoolAreas.locator('a[aria-current="page"]').filter({hasText:"전남 인사 급지"}).waitFor();
    assert.equal(await gwangjuForm.getByLabel("시·도").inputValue(),"전남");
    assert.equal(await gwangjuForm.getByLabel("자료 판본").inputValue(),"kind:grade");
    assert.equal(await kindergarten.count(),0);

    await open("#/regions/jeonnam?asOf=2027-03-01");
    await page.getByLabel("조회 기준일",{exact:true}).waitFor();
    const toggle=page.getByRole("button",{name:"메뉴",exact:true});
    if (await toggle.isVisible()) await activate(toggle);
    await activate(page.getByRole("navigation",{name:"주 메뉴"}).getByRole("link",{name:"교원 인사이동",exact:true}));
    const year = page.getByLabel("기준 학년도",{exact:true});
    await year.waitFor();
    assert.equal(await year.inputValue(),"jne-2027");
    await page.getByLabel("시·군",{exact:true}).selectOption("여수");
    await activate(page.getByRole("button",{name:"월배점 보기",exact:true}));
    await page.getByRole("heading",{name:"여수 인사 급지 월배점",exact:true}).waitFor();
    await activate(page.getByRole("navigation",{name:"교원 인사이동 자료 유형"}).getByRole("link",{name:"학교 검색",exact:true}));
    const material = page.getByLabel("자료 판본",{exact:true});
    await material.waitFor();
    assert.equal(await material.inputValue(),"jne-school-2027");
    assert.equal(await page.getByLabel("시·도",{exact:true}).inputValue(),"전남");
    await page.getByText(/조회 조건.*전남.*여수.*2027학년도/).waitFor();
    await page.getByRole("link",{name:"시·군 조건 지우기"}).waitFor();
    assert.match(page.url(),/district=/);
    await activate(page.getByRole("button",{name:"이 페이지 링크 복사",exact:true}));
    await page.getByText("이 페이지 링크를 복사했습니다.",{exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),page.url());

    await open("#/search?q="+encodeURIComponent("경호초")+"&view=schools");
    const combined = page.locator(".school-record").filter({has:page.getByRole("heading",{name:"경호초등학교",exact:true})});
    await combined.waitFor();
    assert.equal(await combined.locator(".school-scope").count(),5);
    await page.getByRole("heading",{name:"경호초소경분교장",exact:true}).waitFor();
    await combined.getByText(/원문 확인/).first().waitFor();
    await activate(page.getByRole("button",{name:"이 페이지 링크 복사",exact:true}));
    await page.getByText("이 페이지 링크를 복사했습니다.",{exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),page.url());
    await capture(page,name+"-schools-grouped");

    await page.getByRole("searchbox").fill("여수한려초 몇 급지?");
    await activate(page.getByRole("button",{name:"검색",exact:true}));
    await page.getByRole("heading",{name:"여수한려",exact:true}).waitFor();
    await page.getByText("학교명 ‘여수한려초’ 기준으로 검색했습니다.",{exact:true}).waitFor();
    await page.getByRole("searchbox").fill("교감 자격연수");
    await activate(page.getByRole("button",{name:"검색",exact:true}));
    const other = page.getByRole("link",{name:"자료 6건 보기",exact:true});
    await other.waitFor();
    await page.getByRole("link",{name:"영상 13건 보기",exact:true}).waitFor();
    await activate(other);
    await page.getByRole("heading",{name:"자료 검색 결과",exact:true}).waitFor();
    await open("#/transfers/schools?q="+encodeURIComponent("서울"));
    await page.getByRole("link",{name:"서울 교육청 자료 보기",exact:true}).waitFor();
    await page.getByText(/수록 범위 · 학교 인사급지 전남 유·초등/).waitFor();
    assert.equal(await page.getByLabel("시·도",{exact:true}).locator('option[value="서울"]').count(),1);

    await open("#/transfers/schools?q="+encodeURIComponent("여수한려초교"));
    const schoolForm = page.getByRole("form",{name:"학교별 인사 급지와 지정 이력 검색"});
    const schoolQuery = schoolForm.getByRole("searchbox");
    const schoolSubmit = schoolForm.getByRole("button",{name:"학교 검색",exact:true});
    const province = schoolForm.getByLabel("시·도",{exact:true});
    await page.getByRole("heading",{name:"여수한려",exact:true}).waitFor();
    await page.getByText("검색어 여수한려초교",{exact:true}).waitFor();
    await activate(page.getByRole("button",{name:"조건 수정",exact:true}));
    assert.equal(await page.locator(":focus").getAttribute("id"),"transfer-school-query");
    const queryBox = await schoolQuery.boundingBox();
    assert.ok(queryBox.y >= 0 && queryBox.y + queryBox.height <= viewport.height);
    await schoolQuery.fill("여수한례초");
    await activate(schoolSubmit);
    await activate(page.getByRole("link",{name:"여수한려초로 다시 검색",exact:true}));
    await page.getByRole("heading",{name:"여수한려",exact:true}).waitFor();
    assert.equal(await schoolQuery.inputValue(),"여수한려초");
    await material.selectOption("jne-school-2027");
    await province.selectOption("서울");
    const conflict = schoolForm.getByText("선택한 판본에는 서울 자료가 없습니다. 판본이나 시·도를 바꿔 주세요.",{exact:true});
    await conflict.waitFor();
    assert.equal(await schoolSubmit.isDisabled(),true);
    await conflict.scrollIntoViewIfNeeded();
    await capture(page,name+"-school-filter-conflict");
    await activate(schoolForm.getByRole("button",{name:"판본만 해제",exact:true}));
    assert.equal(await material.inputValue(),"");
    assert.equal(await province.inputValue(),"서울");
    assert.equal(await schoolQuery.inputValue(),"여수한려초");
    assert.equal(await schoolSubmit.isEnabled(),true);
    await material.selectOption("jne-school-2027");
    await activate(schoolForm.getByRole("button",{name:"서울에서 조회 가능한 자료 보기",exact:true}));
    await page.getByRole("link",{name:"서울 교육청 자료 보기",exact:true}).waitFor();
    assert.equal(await material.inputValue(),"");
    assert.equal(await province.inputValue(),"서울");
    await open("#/transfers/schools?set=jne-school-2027&province="+encodeURIComponent("서울"));
    await conflict.waitFor();
    await page.getByText("자료 판본과 시·도 조건을 수정하면 검색할 수 있습니다.",{exact:true}).waitFor();

    await open("#/transfers/schools?q="+encodeURIComponent("경호초")+"&asOf=2027-04-01");
    const school = page.locator(".school-record").filter({has:page.getByRole("heading",{name:"경호초등학교",exact:true})});
    await school.getByRole("heading",{name:"교육지원청 관내 전보",exact:true}).waitFor();
    await school.getByRole("heading",{name:"도서·벽지·접적 법정 지정",exact:true}).waitFor();
    await school.getByRole("heading",{name:"농어촌·균형발전 지정 이력",exact:true}).waitFor();
    const editions = school.locator(".school-purpose").filter({has:page.getByRole("heading",{name:"시·군 인사 급지",exact:true})});
    await editions.getByText("전남 시·군 · 2027학년도",{exact:true}).waitFor();
    const olderEdition = editions.getByText("전남 시·군 · 2026학년도",{exact:true});
    assert.equal(await olderEdition.isVisible(),false);
    const disclosure = editions.getByText("이전 판본 보기 (1개)",{exact:true});
    await activate(disclosure);
    await olderEdition.waitFor();
    await capture(page,name+"-school-editions");
    await activate(disclosure);
    assert.equal(await olderEdition.isVisible(),false);

    await open("#/search?q="+encodeURIComponent("여수한례초")+"&view=schools");
    await activate(page.getByRole("link",{name:"여수한려초로 다시 검색",exact:true}));
    await page.getByRole("heading",{name:"여수한려",exact:true}).waitFor();
    await activate(page.getByRole("button",{name:"조건 수정",exact:true}));
    assert.equal(await page.locator(":focus").getAttribute("id"),"search-query");

    await open("#/transfers/moves?local=yeosu-2027");
    await activate(page.getByText("전보 용어 바로 보기",{exact:true}));
    await page.getByText("내신",{exact:true}).waitFor();
    await page.getByText("만료자",{exact:true}).waitFor();
    await page.getByText("과원교사",{exact:true}).waitFor();
    await open("#/transfers/calculator?local=yeosu-2027&job=elementary&school="+encodeURIComponent("여수한려"));
    const form = page.getByRole("form",{name:"여수 관내 전보 점수 입력"});
    await form.getByLabel("근무 학교",{exact:true}).waitFor();
    await activate(form.getByText("날짜로 계산",{exact:true}));
    const start=form.getByLabel("근무 시작일",{exact:true});
    const end=form.getByLabel("평정 기준일",{exact:true});
    await start.fill("2027-03-01");
    await end.fill("2027-02-28");
    const calculate=form.getByRole("button",{name:"전보 점수 계산",exact:true});
    await activate(calculate);
    await page.getByText("평정 기준일은 근무 시작일과 같거나 이후여야 합니다.",{exact:true}).waitFor();
    assert.equal(await end.getAttribute("aria-invalid"),"true");
    assert.equal(await page.locator(":focus").getAttribute("id"),"transfer-end-date");
    await capture(page,name+"-date-inline-error");

    await start.fill("2026-03-01");
    assert.equal(await end.getAttribute("aria-invalid"),null);
    for (const [i,from,to] of [[0,"2026-09-01","2026-09-30"],[1,"2026-09-15","2026-10-01"]]) {
      await activate(form.getByRole("button",{name:"제외 기간 추가",exact:true}));
      await form.getByLabel("제외 시작일",{exact:true}).nth(i).fill(from);
      await form.getByLabel("제외 마지막 날",{exact:true}).nth(i).fill(to);
    }
    await activate(calculate);
    const output=page.locator("[data-calculator-output]");
    const total=output.locator("[data-calculator-score]");
    await total.waitFor();
    assert.equal(await total.textContent(),"5.225점");
    const eligibility=output.locator(".transfer-eligibility");
    await eligibility.getByText(/입력 기간 기준 365일 미만/).waitFor();
    if (touch) {
      for (const item of [total,eligibility]) {
        const box = await item.boundingBox();
        assert.ok(box.y >= 0 && box.y + box.height <= viewport.height,JSON.stringify(box));
      }
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),viewport.width);
    }
    await capture(page,name+"-result-summary");
    await activate(output.getByText("인정·제외 기간 계산 내역",{exact:true}));
    await output.getByText("겹치는 날짜를 한 번만 뺀 기간",{exact:true}).waitFor();
    await output.getByText(/2026\. 9\. 1\.\s*~\s*2026\. 10\. 1\. · 31일/).waitFor();
    await output.getByText(/제외 31일 · 인정 334일/).waitFor();

    if (!touch) {
      await page.evaluate(()=>{window.print=()=>{document.body.dataset.printInvoked="true"}});
      await activate(page.getByRole("button",{name:"계산 요약 인쇄·PDF",exact:true}));
      assert.equal(await page.locator("body").getAttribute("data-print-invoked"),"true");
      await page.emulateMedia({media:"print"});
      assert.equal(await form.isVisible(),false);
      assert.equal(await page.getByRole("navigation",{name:"주 메뉴"}).isVisible(),false);
      const sheet = page.getByRole("heading",{name:"여수 관내 전보 점수 계산 요약",exact:true});
      await sheet.waitFor();
      const pdf=await page.pdf({preferCSSPageSize:true,printBackground:true,...(directory?{path:resolve(directory,"여수-전보-계산-요약.pdf")}:{})});
      assert.equal([...pdf.toString("latin1").matchAll(/\/Type\s*\/Page\b/g)].length,1);
      await page.emulateMedia({media:"screen"});
    }
    await activate(page.getByRole("button",{name:"이 페이지 링크 복사",exact:true}));
    await page.getByText("이 페이지 링크를 복사했습니다.",{exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),pageURL("#/transfers/calculator?local=yeosu-2027"));

    await page.reload();
    await form.getByText("이 탭에서 작성하던 입력을 불러왔습니다.",{exact:true}).waitFor();
    assert.equal(await start.inputValue(),"2026-03-01");
    assert.equal(await end.inputValue(),"2027-02-28");
    assert.deepEqual(await form.getByLabel("제외 시작일",{exact:true}).evaluateAll(fields=>fields.map(field=>field.value)),
      ["2026-09-01","2026-09-15"]);
    assert.equal(await total.textContent(),"5.225점");
    await capture(page,name+"-calculator-restored");
    const freshTab = await context.newPage();
    try {
      await freshTab.goto(page.url());
      const freshForm = freshTab.getByRole("form",{name:"여수 관내 전보 점수 입력"});
      await freshForm.waitFor();
      assert.equal(await freshForm.getByLabel("근무 시작일",{exact:true}).inputValue(),"");
      assert.equal(await freshTab.locator("[data-calculator-score]").count(),0);
    } finally {
      await freshTab.close();
    }
    await activate(form.getByRole("button",{name:"입력 초기화",exact:true}));
    assert.equal(await page.locator(":focus").getAttribute("id"),"transfer-calculator-job");
    assert.equal(await form.getByLabel("근무 학교",{exact:true}).inputValue(),"여수한려");
    await page.reload();
    await form.waitFor();
    assert.equal(await start.inputValue(),"");
    assert.equal(await form.getByLabel("제외 시작일",{exact:true}).count(),0);
    assert.equal(await total.count(),0);

    await open("#/professional");
    await activate(page.getByRole("link",{name:"전직 영상 보기",exact:true}));
    const collections = page.getByRole("navigation",{name:"영상 분야"});
    const professionalVideos = collections.getByRole("link",{name:"교육전문직 전직 100",exact:true});
    await professionalVideos.waitFor();
    assert.equal(await professionalVideos.getAttribute("aria-current"),"page");
    assert.equal(await page.locator("#video-count").textContent(),"100개");
    await page.getByRole("navigation",{name:"영상 목록 상단 페이지 이동"}).getByText("1 / 9쪽",{exact:true}).waitFor();
    const videoTopic = page.getByLabel("영상 주제",{exact:true});
    assert.equal(await videoTopic.locator('option[value="records"]').count(),0);
    await videoTopic.selectOption("pro-supervisor");
    await page.getByRole("link",{name:"장학관·교육연구관 전직 기준",exact:true}).waitFor();
    await videoTopic.selectOption("pro-officer");
    await page.locator('.video-card[data-topic="pro-officer"]').first().waitFor();
    const videoQuery = page.getByRole("searchbox",{name:"영상 검색",exact:true});
    await videoQuery.fill("방과후학교");
    await activate(page.getByRole("form",{name:"참조영상 검색"}).getByRole("button",{name:"검색",exact:true}));
    const ministryVideo = page.locator('[data-play-video="EwVFLog1HEE"]');
    await ministryVideo.waitFor();
    await page.reload();
    await ministryVideo.waitFor();
    assert.equal(await videoTopic.inputValue(),"pro-officer");
    assert.equal(await videoQuery.inputValue(),"방과후학교");
    assert.equal(await professionalVideos.getAttribute("aria-current"),"page");
    await activate(collections.getByRole("link",{name:"교원 승진 100",exact:true}));
    await collections.locator('#video-collection-promotion[aria-current="page"]').waitFor();
    assert.equal(await videoQuery.inputValue(),"방과후학교");
    assert.equal(await videoTopic.locator('option[value="pro-officer"]').count(),0);
    await page.goBack();
    await ministryVideo.waitFor();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1));
    await capture(page,name+"-professional-video-filter");

    if (touch) {
      await open("#/videos");
      const reveal = page.getByRole("button",{name:"제목 펼치기",exact:true}).first();
      await reveal.waitFor();
      const titleId=await reveal.getAttribute("aria-controls");
      const title=page.locator(`[id="${titleId}"]`);
      const card=title.locator("xpath=ancestor::li[contains(@class,'video-card')]");
      assert.ok(await title.evaluate(node=>node.scrollHeight>node.clientHeight));
      await activate(reveal);
      const collapse=card.getByRole("button",{name:"제목 접기",exact:true});
      assert.equal(await collapse.getAttribute("aria-expanded"),"true");
      assert.ok(await title.evaluate(node=>node.scrollHeight<=node.clientHeight+1));
      assert.equal(await page.locator("#video-player").evaluate(dialog=>dialog.open),false);
      await capture(page,name+"-video-title-open");
      await activate(collapse);
      assert.equal(await card.getByRole("button",{name:"제목 펼치기",exact:true}).getAttribute("aria-expanded"),"false");
    }

    assert.deepEqual(errors,[]);
    console.log(`${name} PASS · 교육전문직 영상 분류, 급지 변동표, 내신서 작성과 여수 서식 5, 기존 비교·학교 검색·전보 계산${touch ? ", 모바일 제목 펼치기" : ", A4 한 쪽 인쇄"}`);
  } finally {
    await context.close();
  }
}

async function reviewOffline() {
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  try {
    const page=await context.newPage();
    await page.goto(pageURL("#/transfers/schools?q="+encodeURIComponent("여수한려초")));
    await page.getByRole("heading",{name:"여수한려",exact:true}).waitFor();
    const offline=page.locator("#offline-status");
    assert.equal(await offline.isVisible(),false);
    await page.waitForFunction(()=>navigator.serviceWorker.controller);
    await context.setOffline(true);
    await page.reload();
    await page.getByRole("heading",{name:"여수한려",exact:true}).waitFor();
    await offline.getByText(/오프라인 · 저장된 자료/).waitFor();
    await page.locator(".school-record-reference").getByText(/원문 확인/).first().waitFor();
    await capture(page,"mobile-offline");
    await page.goto(pageURL("#/regions/compare?topic=transfer"));
    await page.getByRole("table",{name:"전보 점수·근무연한",exact:true}).waitFor();
    await page.goto(pageURL("#/transfers/forms"));
    await page.getByRole("heading",{name:"여수 관내 전보 서식 1~5",exact:true}).waitFor();
    await context.setOffline(false);
    await offline.waitFor({state:"hidden"});
    console.log("오프라인 PASS · 첫 방문 뒤 캐시로 학교와 전남·광주 비교표 조회");
  } finally {
    await context.close();
  }
}

try {
  await review("pc",{width:1440,height:900},false);
  await review("mobile",{width:360,height:800},true);
  await reviewOffline();
} finally {
  await browser.close();
}

import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { appliesOn, dayBefore, isDate, makeSearchIndex, parseRoute, practiceModes, practiceResult, search, todayInKorea, videoCollections, videoFilter, videoResults, videoTopics } from "../docs/assets/model.mjs";

const documents = await Promise.all(["sources", "guides", "regions", "rules", "professional", "videos"].map(async name =>
  JSON.parse(await readFile(new URL(`../docs/data/${name}.json`, import.meta.url), "utf8")),
));
const catalog = Object.assign({}, ...documents);
const allSources = [...catalog.sources, ...catalog.professionalSources];
const sourceIds = new Set(allSources.map(source => source.id));

test("공식 자료, 길잡이, 권역과 규정의 참조가 연결된다", () => {
  assert.equal(catalog.regions.length, 17);
  assert.deepEqual(catalog.regions.filter(region => region.coverage === "detailed").map(region => region.id).sort(), ["gwangju", "jeonnam"]);
  for (const rows of [allSources, catalog.guides, catalog.glossary, catalog.regions, catalog.rules, catalog.professionalGuides, catalog.professionalRegions]) {
    assert.equal(new Set(rows.map(row => row.id)).size, rows.length);
  }
  for (const source of allSources) {
    assert.equal(new URL(source.url).protocol, "https:");
    assert.ok(source.title && source.agency && source.locator);
    assert.ok(isDate(source.reviewedOn));
    if (source.publishedOn) assert.ok(isDate(source.publishedOn));
  }
  for (const row of [...catalog.regions, ...catalog.guides.flatMap(guide => guide.blocks), ...catalog.glossary, ...catalog.rules,
    ...catalog.professionalRegions, ...catalog.professionalGuides.flatMap(guide => guide.blocks)]) {
    const ids = row.sourceIds ?? row.sources;
    assert.ok(ids.length > 0);
    for (const id of ids) assert.ok(sourceIds.has(id), id);
  }
  for (const term of catalog.glossary) assert.ok(catalog.guides.some(guide => guide.id === term.guideId));
  for (const rule of catalog.rules) {
    assert.ok(catalog.regions.some(region => region.id === rule.region && region.coverage === "detailed"));
    assert.ok(isDate(rule.from), rule.id);
    assert.ok(["임용일","평정 기준일","실적 취득일"].includes(rule.basis), rule.id);
    assert.ok(["verified","verify"].includes(rule.status), rule.id);
    if (rule.until) assert.ok(isDate(rule.until) && rule.from < rule.until, rule.id);
  }
  for (const [index, rule] of catalog.rules.entries()) {
    for (const other of catalog.rules.slice(index + 1).filter(row => row.key === rule.key && row.region === rule.region)) {
      assert.ok((rule.until && rule.until <= other.from) || (other.until && other.until <= rule.from), [rule.id, other.id].join(" / "));
    }
  }
});

test("교육전문직 자료가 17개 권역과 공식 출처에 연결되고 검색에서 열린다", () => {
  assert.ok(isDate(catalog.professionalReviewedOn));
  assert.equal(catalog.professionalGuides.length, 7);
  assert.deepEqual(catalog.professionalRegions.map(entry => entry.id).sort(), catalog.regions.map(entry => entry.id).sort());
  assert.ok(catalog.professionalRegions.every(entry => ["notice","criteria","result","directory"].includes(entry.status)));
  const index = makeSearchIndex(catalog, catalog.professionalReviewedOn);
  assert.equal(search(index, "광주 장학사", "professional")[0].href, "#/professional/regions?region=gwangju");
  assert.ok(search(index, "장학관 자격", "professional").some(item => item.href === "#/professional/qualifications"));
  const jeonnam = catalog.professionalRegions.find(item=>item.id === "jeonnam");
  const source = allSources.find(item=>item.id === "jne-2027-professional");
  assert.ok(jeonnam.sourceIds.includes(source.id));
  assert.equal(new URL(source.url).hash,"#page=18");
  for (const [guideId, text] of [["supervisor","현임 기관 4년"],["return","정년 1년 전"]]) {
    const guide = catalog.professionalGuides.find(item=>item.id === guideId);
    assert.ok(guide.blocks.some(block=>block.sources.includes(source.id) && JSON.stringify(block).includes(text)));
  }
});

test("2027년 전남 인사 길잡이와 공고, 시행일 및 서식을 연결한다", () => {
  const region = catalog.regions.find(item=>item.id === "jeonnam");
  const guide = catalog.guides.find(item=>item.id === region.guideId);
  const index = makeSearchIndex(catalog,"2026-12-05");
  assert.equal(search(index,"2027 전남 승진 전보 기준","guide")[0].href,"#/guide/jeonnam-personnel-2027");
  const gradeLink = guide.links.find(link=>link.href.startsWith("#/transfers/schools"));
  const gradeRoute = parseRoute(gradeLink.href);
  assert.deepEqual(gradeRoute.segments,["transfers","schools"]);
  assert.equal(gradeRoute.params.get("set"),"jne-school-2027");
  assert.equal(gradeRoute.params.get("province"),"전남");
  assert.equal(gradeRoute.params.get("asOf"),"2027-03-01");
  const scope = catalog.rules.find(rule=>rule.id === "jne-first-appointment-27");
  assert.equal(appliesOn(scope,"2027-02-28"),false);
  assert.equal(appliesOn(scope,"2027-03-01"),true);
  const article = allSources.find(item=>item.id === "jne-2027-art7");
  assert.equal(new URL(article.url).hash,"#page=10");
  const forms = allSources.find(item=>item.id === "jne-2027-forms");
  assert.equal(new URL(forms.url).searchParams.get("nttSn"),"5200903");
});

test("2027년 광주 유·초등 길잡이와 학교군 공고가 전남 기준과 별도로 열린다", () => {
  const region = catalog.regions.find(item=>item.id === "gwangju");
  const guide = catalog.guides.find(item=>item.id === region.guideId);
  const index = makeSearchIndex(catalog,"2026-12-05");
  assert.equal(search(index,"2027 광주 승진 전보 기준","guide")[0].href,"#/guide/gwangju-personnel-2027");
  const schoolRoutes = guide.links.map(link=>parseRoute(link.href)).filter(({segments})=>segments[1] === "schools");
  assert.deepEqual(schoolRoutes.map(({params})=>[params.get("set"),params.get("province")]),
    [["gj-elementary-2027","광주"],["gj-kindergarten-2027","광주"]]);
  const rule = catalog.rules.find(item=>item.id === "gj-kindergarten-appoint-27");
  assert.equal(appliesOn(rule,"2027-02-28"),false);
  assert.equal(appliesOn(rule,"2027-03-01"),true);
  assert.equal(new URL(allSources.find(item=>item.id === rule.sources[0]).url).searchParams.get("number"),"6147");
});

test("전남·광주 비교표는 지역 기준 검색 결과에서 바로 열린다", () => {
  const index = makeSearchIndex(catalog,"2026-12-05");
  for (const query of ["전남 광주 비교","전남 광주 전보 점수 비교","전남 광주 학교 급지 인사구역 비교"]) {
    assert.equal(search(index,query,"region")[0]?.href,"#/regions/compare");
  }
});

test("전남 연구학교와 농어촌 상한의 판본 경계가 정확하다", () => {
  const amount = (key, date) => catalog.rules.find(rule => rule.region === "jeonnam" && rule.key === key && appliesOn(rule,date))?.amount;
  assert.equal(amount("research-cap","2027-02-28"), "합산 상한 1.25점");
  assert.equal(amount("research-cap","2027-03-01"), "합산 상한 1.0점");
  assert.equal(amount("rural-cap","2028-02-29"), "합산 상한 1.0점");
  assert.equal(amount("rural-cap","2028-03-01"), "합산 상한 1.5점");
  assert.equal(catalog.rules.find(rule => rule.id === "jne-head-day").status, "verify");
});

test("윤일과 한국 날짜가 기기 시간대와 무관하게 맞는다", () => {
  assert.ok(isDate("2028-02-29"));
  assert.equal(isDate("2027-02-29"), false);
  assert.equal(dayBefore("2028-03-01"), "2028-02-29");
  assert.equal(todayInKorea(new Date("2027-02-28T14:59:59Z")), "2027-02-28");
  assert.equal(todayInKorea(new Date("2027-02-28T15:00:00Z")), "2027-03-01");
});

test("가상 평정에서 선택 학년도를 정렬하고 기본점에 합산한다", () => {
  for (const config of Object.values(practiceModes)) {
    assert.equal(config.fixed.reduce((total, [, points]) => total + points, 100), config.maximum);
  }
  const vice = practiceResult("vice", [3, 0, 2]);
  assert.deepEqual(vice.rows.map(row => row.index), [0, 2, 3]);
  assert.equal(vice.weighted.toFixed(3), "98.010");
  assert.equal(vice.subtotal.toFixed(3), "198.010");
  const principal = practiceResult("principal", [0, 1, 2]);
  assert.equal(principal.subtotal.toFixed(3), "182.350");
  assert.equal(practiceResult("vice", [0, 2]), null);
  assert.equal(practiceResult("vice", [0, 0, 2]), null);
  assert.equal(practiceResult("principal", [0, 1, 3]), null);
});

test("약칭, 띄어쓰기, 권역 필터와 판본 링크를 검색한다", () => {
  const index = makeSearchIndex(catalog, "2026-12-04");
  assert.equal(search(index, "근평")[0].title, "근무성적평정");
  assert.equal(search(index, "부장교사")[0].title, "보직교사");
  assert.ok(search(index, "교감자격연수").some(item => item.title === "교감 자격연수"));
  assert.deepEqual(search(index, "교감자격연수"), search(index, "교감 자격연수"));
  assert.equal(search(index, "교감 되려면")[0].href, "#/guide/start");
  assert.equal(search(index, "장학사가 되려면")[0].href, "#/professional/application");
  assert.ok(search(index, "학폭 가산점").some(item => item.title === "공통가산점"));
  assert.equal(search(index, "광주", "region")[0].href, "#/regions/gwangju");
  const change = search(index, "전남 연구학교", "rule").find(item => item.href.includes("jne-research-100"));
  assert.equal(parseRoute(change.href).params.get("asOf"), "2027-03-01");
  assert.deepEqual(search(index, "일치하지않는단어"), []);
});

test("참조영상은 분야별 100개씩 중복 없이 연결되고 검색과 페이지 이동이 맞는다", () => {
  assert.equal(catalog.videos.length, 200);
  assert.equal(new Set(catalog.videos.map(video => video.id)).size, catalog.videos.length);
  assert.ok(isDate(catalog.checkedOn));
  for (const video of catalog.videos) {
    assert.match(video.id, /^[A-Za-z0-9_-]{11}$/);
    assert.ok(video.title && video.channel && video.context, video.id);
    assert.match(video.duration, /^\d{1,2}:\d{2}(:\d{2})?$/);
    if (video.publishedOn) assert.ok(isDate(video.publishedOn), video.id);
    assert.ok(Object.hasOwn(videoTopics, video.topic), video.id);
  }
  for (const topic of Object.keys(videoTopics)) {
    assert.ok(videoResults(catalog.videos, "", topic, 1).count > 0, topic);
  }
  assert.equal(videoResults(catalog.videos, "", "", 1).items.length, 12);
  const last = videoResults(catalog.videos, "", "", 1000);
  assert.equal(last.page, 17);
  assert.deepEqual(last.items, catalog.videos.slice(192));
  for (const [collection,{topics}] of Object.entries(videoCollections)) {
    const result = videoResults(catalog.videos, "", "", 1, collection);
    assert.equal(result.count, 100);
    assert.equal(result.pages, 9);
    assert.ok(result.items.every(video => Object.hasOwn(topics,video.topic)));
  }
  assert.deepEqual(videoFilter("professional", "leadership"), {collection:"professional",topic:""});
  assert.deepEqual(videoFilter("__proto__", "pro-officer"), {collection:"",topic:"pro-officer"});
  const supervisor = videoResults(catalog.videos,"장학관","pro-supervisor",1,"professional");
  assert.ok(supervisor.count > 0);
  assert.ok(supervisor.items.every(video=>video.topic === "pro-supervisor"));
  assert.ok(videoResults(catalog.videos, "교감 자격연수", "leadership", 1).count > 0);
  assert.deepEqual(videoResults(catalog.videos, "교감자격연수", "", 1), videoResults(catalog.videos, "교감 자격연수", "", 1));
  assert.deepEqual(videoResults(catalog.videos, "교감 되려면", "", 1), videoResults(catalog.videos, "교감 승진", "", 1));
  assert.equal(videoResults(catalog.videos, "일치하지않는검색어", "", 1).count, 0);
});

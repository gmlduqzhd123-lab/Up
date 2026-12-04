import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { appliesOn, dayBefore, isDate, makeSearchIndex, parseLearning, parseRoute, practiceModes, practiceResult, search, todayInKorea } from "../docs/assets/model.mjs";

const documents = await Promise.all(["sources", "guides", "regions", "rules"].map(async name =>
  JSON.parse(await readFile(new URL(`../docs/data/${name}.json`, import.meta.url), "utf8")),
));
const catalog = Object.assign({}, ...documents);
const sourceIds = new Set(catalog.sources.map(source => source.id));

test("공식 자료, 길잡이, 권역과 규정의 참조가 연결된다", () => {
  assert.equal(catalog.regions.length, 17);
  assert.deepEqual(catalog.regions.filter(region => region.coverage === "detailed").map(region => region.id).sort(), ["gwangju", "jeonnam"]);
  for (const rows of [catalog.sources, catalog.guides, catalog.glossary, catalog.regions, catalog.rules, catalog.checklist]) {
    assert.equal(new Set(rows.map(row => row.id)).size, rows.length);
  }
  for (const source of catalog.sources) {
    assert.equal(new URL(source.url).protocol, "https:");
    assert.ok(source.title && source.agency && source.locator);
    assert.ok(isDate(source.reviewedOn));
    if (source.publishedOn) assert.ok(isDate(source.publishedOn));
  }
  for (const row of [...catalog.regions, ...catalog.guides.flatMap(guide => guide.blocks), ...catalog.glossary, ...catalog.rules]) {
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
  assert.ok(search(index, "학폭 가산점").some(item => item.title === "공통가산점"));
  assert.equal(search(index, "광주", "region")[0].href, "#/regions/gwangju");
  const change = search(index, "전남 연구학교", "rule").find(item => item.href.includes("jne-research-100"));
  assert.equal(parseRoute(change.href).params.get("asOf"), "2027-03-01");
  assert.deepEqual(search(index, "일치하지않는단어"), []);
});

test("학습 데이터에서 사라진 항목과 중복 값은 복원하지 않는다", () => {
  const state = parseLearning(
    '{"checked":["stages","stages","old"],"bookmarks":["guide/start","unknown"]}',
    new Set(["stages"]), new Set(["guide/start"]),
  );
  assert.deepEqual(state, { checked:["stages"], bookmarks:["guide/start"] });
});

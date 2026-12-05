import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { isDate, ruleState, shorterQuestion } from "../docs/assets/model.mjs";
import { gradeLabels, gradeSelection, schoolResults, transferKinds, transferTabs } from "../docs/assets/transfer-model.mjs";

const data = name => JSON.parse(readFileSync(new URL(`../docs/data/${name}.json`, import.meta.url), "utf-8"));
const transfers = data("transfers");
const archive = data("transfer-schools");

test("교원 인사이동 자료의 판본·원문·검색 경로를 연결한다", () => {
  assert.equal(transfers.schemaVersion, 1);
  assert.equal(archive.schemaVersion, 1);
  const allSources = [...data("sources").sources, ...transfers.sources];
  const sources = new Map(allSources.map(source => [source.id, source]));
  assert.equal(sources.size, allSources.length);
  const sets = new Map(archive.sets.map(set => [set.id, set]));
  assert.equal(sets.size, archive.sets.length);
  const regions = new Set(data("regions").regions.map(region => region.id));

  for (const entry of transfers.sources) {
    if (entry.supplied) {
      assert.ok(entry.noticeNo && entry.locator, entry.id);
    } else {
      assert.equal(new URL(entry.url).protocol, "https:");
    }
    assert.ok(isDate(entry.reviewedOn));
    if (entry.publishedOn) assert.ok(isDate(entry.publishedOn));
  }
  for (const set of sets.values()) {
    assert.ok(Object.hasOwn(transferKinds, set.kind), set.id);
    assert.ok(sources.has(set.sourceId), set.id);
    if (set.from) assert.ok(isDate(set.from), set.id);
    if (set.until) assert.ok(isDate(set.until) && set.from < set.until, set.id);
    assert.ok(set.records.length > 0, set.id);
    const keys = new Set();
    for (const record of set.records) {
      assert.ok(record.name && record.province && record.district, set.id);
      assert.ok(Number.isInteger(record.page) && record.page > 0, record.name);
      const key = JSON.stringify([record.district, record.name, record.place, record.grade, record.designation, record.page]);
      assert.ok(!keys.has(key), `${set.id} ${record.name}`);
      keys.add(key);
      if (set.kind === "grade") assert.ok(Object.hasOwn(gradeLabels, record.grade), record.name);
      if (set.kind === "islands") assert.match(record.grade, /^[가나다라]$/u, record.name);
      if (record.gradeHistory) {
        assert.ok(record.gradeHistory.page > record.page, record.name);
        if (record.gradeHistory.before) assert.notEqual(record.gradeHistory.before, record.grade, record.name);
      }
    }
  }
  const editionIds = new Set();
  for (const edition of transfers.gradeEditions) {
    assert.ok(!editionIds.has(edition.id), edition.id);
    editionIds.add(edition.id);
    assert.ok(regions.has(edition.region));
    assert.ok(isDate(edition.from) && (!edition.until || isDate(edition.until) && edition.from < edition.until));
    const set = sets.get(edition.schoolSet);
    assert.equal(set?.kind, "grade");
    assert.equal(set.year, edition.year);
    for (const row of edition.rows) {
      for (const {grade, points, share} of row.rates) {
        assert.ok(Object.hasOwn(gradeLabels, grade), grade);
        assert.match(points, /^\d+(?:\.\d+)?$/u);
        if (share !== undefined) assert.ok(Number.isInteger(share) && share > 0 && share <= 100);
      }
    }
  }
  assert.equal(sets.get(transfers.islands.nationalSet)?.kind, "islands");
  assert.equal(sets.get(transfers.islands.nationalSet)?.sourceId, transfers.islands.nationalSource);
  const references = [
    ...transfers.gradeEditions.flatMap(item => [item.reference, item.limitReference]),
    ...transfers.briefs.flatMap(item => item.references),
    ...transfers.rural.references,
    ...transfers.islands.references,
  ];
  for (const {sourceId, page} of references) {
    assert.ok(sources.has(sourceId), sourceId);
    if (page !== undefined) assert.ok(Number.isInteger(page) && page > 0, sourceId);
  }
  for (const item of transfers.searchEntries) {
    assert.ok(!item.path || Object.hasOwn(transferTabs, item.path));
  }
});

test("전남 현행·예정 급지표와 원문 표의 목포 개정값을 구분한다", () => {
  const params = new URLSearchParams({district:"목포"});
  const before = gradeSelection(transfers.gradeEditions, params, "2027-02-28").edition;
  const after = gradeSelection(transfers.gradeEditions, params, "2027-03-01").edition;
  const mokpo = edition => edition.rows.find(row => row.districts.includes("목포"));
  assert.equal(before.year, 2026);
  assert.equal(after.year, 2027);
  assert.equal(mokpo(before).rates.find(rate => rate.grade === "a").share, 30);
  assert.equal(mokpo(after).rates.find(rate => rate.grade === "a").share, 20);
  assert.equal(ruleState(after, "2027-02-28"), "future");
  assert.equal(ruleState(before, "2027-03-01"), "past");
});

test("학교 검색은 정식 명칭·연도·자료 종류와 전국 법령 원문의 행을 구분한다", () => {
  const both = schoolResults(archive, new URLSearchParams({q:"여수한려초등학교"}));
  assert.deepEqual(both.items.map(({set,record}) => [set.year, record.grade, record.page]), [[2027,"b",4],[2026,"b",4]]);
  const island = schoolResults(archive, new URLSearchParams({kind:"islands", q:"돌산초등학교두라분교장", province:"전남"}));
  assert.equal(island.items[0]?.record.grade, "나");
  assert.equal(island.items[0]?.record.page, 1);
  const rural = schoolResults(archive, new URLSearchParams({kind:"rural", q:"여수 경호초"}));
  assert.ok(rural.items.some(({record}) => record.name === "경호초" && record.grade === "1"));
  const nationalRows = archive.sets.find(set => set.id === "kr-islands-2026").records;
  assert.deepEqual(Object.fromEntries(Object.entries(Object.groupBy(nationalRows, row => row.designation))
    .map(([key, rows]) => [key, rows.length])), {도서:97, 벽지:359, 접적:102});
});

test("제공 HWPX로 확인한 2027 전남 학교 급지와 변동 이력이 원문 페이지에 연결된다", () => {
  const { records } = archive.sets.find(set => set.id === "jne-school-2027");
  assert.equal(records.length, 481);
  assert.equal(new Set(records.map(item => item.district)).size, 22);
  const find = (district, name) => records.find(record => record.name === name && record.district === district);
  assert.deepEqual([find("영광","홍농유치원"), find("장성","사창유치원")].map(record => [record.grade,record.page]), [["a",36],["b",38]]);
  assert.equal(records.filter(record => record.gradeHistory).length, 17);
  assert.deepEqual(find("여수","시전").gradeHistory, {before:"a",page:5});
  assert.deepEqual(find("장성","장성가온").gradeHistory, {page:39});
});

test("여수 관내 전보에 직종별 지역점과 병합된 근속상한을 적용하고 전남 급지와 함께 검색한다", () => {
  const rule = transfers.localRules.find(item => item.id === "yeosu-2027");
  const expectedCodes = ["가a","가b","나a","나b","나c","다a","다b","라","마","바","사"];
  assert.equal(rule.from, "2027-03-01");
  assert.equal(ruleState(rule, "2027-02-28"), "future");
  assert.equal(ruleState(rule, "2027-03-01"), "current");
  for (const profile of rule.profiles) {
    const table = rule.schoolTables[profile.schoolTable];
    assert.deepEqual(table.rows.map(row => row.code), expectedCodes);
    assert.equal(table.rows.reduce((sum, row) => sum + row.sameSpan, 0), table.rows.length);
    assert.deepEqual(Object.keys(rule.rates[profile.rates]), expectedCodes);
  }
  assert.equal(rule.schoolTables.elementary.rows[0].sameSpan, 2);
  assert.equal(rule.schoolTables.elementary.rows[2].sameLimit, null);
  assert.equal(rule.rates["health-nutrition"]["나c"], "0.12");
  assert.equal(rule.rates["counsel-library"]["나c"], "0.08");
  const result = schoolResults(archive, new URLSearchParams({q:"여수한려초등학교"}), transfers.localRules);
  assert.deepEqual(result.items.map(({set,record}) => [set.id,record.grade,record.page]),
    [["yeosu-2027","나c",9],["jne-school-2027","b",4],["jne-school-2026","b",4]]);
  assert.equal(result.items[0].record.points, "0.10");
  const local = params => schoolResults(archive, new URLSearchParams({set:"yeosu-2027", ...params}), transfers.localRules);
  assert.equal(local({}).count, 58);
  assert.equal(local({q:"송현유치원"}).items[0]?.record.qualifier, "유치원");
  assert.equal(local({q:"돌산초등학교월호분교장"}).items[0]?.record.status, "폐교 이력");
  assert.equal(local({q:"율촌초등학교상봉분교장"}).items[0]?.record.status, "휴교 이력");
});

test("질문형 검색은 지역·연도·숫자 조건을 보존하면서 끝의 질문 표현만 줄인다", () => {
  assert.equal(shorterQuestion("전남 연구학교 몇 점?"), "전남 연구학교");
  assert.equal(shorterQuestion("전남 2027 농어촌 4급지 몇 점"), "전남 2027 농어촌 4급지");
  assert.equal(shorterQuestion("전남 농어촌 1.5점"), "");
  assert.equal(shorterQuestion("몇 점?"), "");
});

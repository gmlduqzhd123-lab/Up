import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { isDate, parseRoute, ruleState, shorterQuestion } from "../docs/assets/model.mjs";
import {
  calculateTransferPeriod, calculateTransferScore, calculateYeosuTenure, gradeLabels, gradeSelection, schoolResults,
  transferCalculatorSchools, transferKinds, transferTabs,
} from "../docs/assets/transfer-model.mjs";
import { compareTransferData } from "../scripts/preview-transfer-changes.mjs";
import { transferContext } from "../docs/assets/transfer-ui.mjs";
import { matchingSchoolChanges } from "../docs/assets/transfer-documents.mjs";
import { searchAlternatives } from "../docs/assets/views.mjs";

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
      assert.ok(entry.title && entry.locator, entry.id);
    } else {
      assert.equal(new URL(entry.url).protocol, "https:");
    }
    assert.ok(isDate(entry.reviewedOn));
    if (entry.publishedOn) assert.ok(isDate(entry.publishedOn));
  }
  for (const set of sets.values()) {
    assert.ok(Object.hasOwn(transferKinds, set.kind), set.id);
    assert.ok(sources.has(set.sourceId), set.id);
    if (set.noticeSourceId) assert.ok(sources.has(set.noticeSourceId), set.id);
    if (set.from) assert.ok(isDate(set.from), set.id);
    if (set.until) assert.ok(isDate(set.until) && set.from < set.until, set.id);
    assert.ok(set.records.length > 0, set.id);
    const keys = new Set();
    for (const record of set.records) {
      assert.ok(record.name && record.province && record.district, set.id);
      if (set.kind !== "zone" || record.page !== undefined) assert.ok(Number.isInteger(record.page) && record.page > 0, record.name);
      const key = JSON.stringify([record.district, record.name, record.place, record.grade, record.group, record.designation, record.page]);
      assert.ok(!keys.has(key), `${set.id} ${record.name}`);
      keys.add(key);
      if (set.kind === "grade") assert.ok(Object.hasOwn(gradeLabels, record.grade), record.name);
      if (set.kind === "zone") {
        assert.equal(record.province, "광주");
        assert.match(record.group, record.district === "동부" ? /^동-[1-5]$/u : /^서-[1-6]$/u, record.name);
        assert.equal(record.grade, undefined, record.name);
      }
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
  for (const item of transfers.briefs) assert.ok(regions.has(item.region), item.id);
});

test("광주 11개 인사구역의 학교군·유치원군과 전남 인사 급지를 구분해 검색한다", () => {
  const elementary = archive.sets.find(set => set.id === "gj-elementary-2027");
  const kindergarten = archive.sets.find(set => set.id === "gj-kindergarten-2027");
  assert.equal(elementary.records.length, 157);
  assert.equal(elementary.records.filter(record => record.designation === "특수학교").length, 4);
  assert.equal(elementary.records.filter(record => record.status === "휴교").length, 2);
  assert.equal(kindergarten.records.length, 139);
  assert.equal(kindergarten.records.filter(record => record.status === "폐원").length, 5);
  assert.equal(kindergarten.records.filter(record => record.status === "휴원").length, 18);
  for (const set of [elementary, kindergarten]) {
    assert.equal(new Set(set.records.map(record => record.group)).size, 11);
    assert.equal(set.from, "2027-03-01");
  }
  const find = params => schoolResults(archive, new URLSearchParams(params));
  const west = find({q:"서-2",kind:"zone",province:"광주"});
  assert.equal(west.count, 51);
  assert.ok(west.items.every(({record}) => record.group === "서-2"));
  const elementaryMatch = find({q:"효광초",set:elementary.id,province:"광주"}).items[0]?.record;
  assert.deepEqual([elementaryMatch?.group, elementaryMatch?.status, elementaryMatch?.page], ["서-2","휴교",5]);
  const kindergartenMatch = find({q:"화개",set:kindergarten.id,province:"광주"}).items[0]?.record;
  assert.deepEqual([kindergartenMatch?.group, kindergartenMatch?.status, kindergartenMatch?.page], ["서-2","휴원",undefined]);
  assert.match(kindergartenMatch.note, /9월 1일자 재개원/u);
  assert.equal(find({q:"충효분교",kind:"zone"}).items.find(({set}) => set === elementary)?.record.group, "동-5");
  assert.equal(find({kind:"grade",province:"전남",set:"jne-school-2027"}).count, 481);
  assert.equal(find({kind:"zone",province:"전남"}).conflict, true);
});

test("첨부 학교 급지 변동표는 시행일별 등재와 폐교를 원래 학교 판본과 일치시킨다", () => {
  const changes = transfers.schoolChanges;
  const roster = archive.sets.find(set=>set.id === changes.rosterSet);
  assert.deepEqual(["2026","2027"].map(year=>matchingSchoolChanges(changes,"",year).length),[16,17]);
  assert.equal(roster.records.length,481);
  for (const change of changes.records) {
    assert.ok(isDate(change.from),change.name);
    const current = roster.records.find(record=>record.name === change.schoolQuery && record.district === change.district);
    if (change.type === "close") {
      assert.equal(change.schoolQuery,undefined);
      assert.equal(change.grade,undefined);
      continue;
    }
    assert.equal(current?.grade,change.grade,change.name);
    assert.equal(current?.page,change.rosterPage,change.name);
    if (change.from === "2027-03-01") assert.equal(current?.gradeHistory?.before,change.before,change.name);
  }
  const [closed] = matchingSchoolChanges(changes,"토지초 연곡분교","2026");
  assert.equal(closed?.type,"close");
  assert.equal(matchingSchoolChanges(changes,"토지초 연곡분교","2027").length,0);
});

test("여수시 서식 5는 학교별 포함 기간을 합산하고 30일마다 1개월로 환산한다", () => {
  const calculate = (from,to) => calculateYeosuTenure([{from,to}]);
  const units = ({years,months,days}) => [years,months,days];
  assert.deepEqual(units(calculate("2028-02-01","2028-02-29")),[0,1,0]);
  assert.deepEqual(units(calculate("2027-01-02","2027-01-31")),[0,0,29]);
  assert.deepEqual(units(calculate("2026-08-31","2026-09-29")),[0,0,29]);
  const first = {from:"2026-03-01",to:"2026-03-17"};
  const second = {from:"2026-04-01",to:"2026-04-13"};
  const total = calculateYeosuTenure([second,first]);
  assert.deepEqual(units(total),[0,1,0]);
  assert.equal(total.daysBeforeCarry,30);
  assert.equal(total.rows[0].from,first.from);
  assert.match(calculateYeosuTenure([first,{from:first.to,to:second.to}]).error,/겹칩니다/u);
  assert.equal(calculate("2026-12-01","2026-11-30").field,"to");
});

test("지역 비교표의 공식 근거·학교별 예시와 전남 월배점이 수록 자료에 연결된다", () => {
  const {personnelComparison:{sections}} = data("regions");
  assert.deepEqual(sections.map(({id}) => id), ["promotion","transfer","schools"]);
  const sources = new Map([...data("sources").sources,...transfers.sources].map(source=>[source.id,source]));
  for (const {rows, references} of sections) {
    assert.ok(rows.length > 0 && references.length > 0);
    for (const row of rows) {
      assert.ok(row.jeonnam.lead && row.jeonnam.body && row.gwangju.lead && row.gwangju.body, row.label);
    }
    for (const reference of references) {
      assert.equal(new URL(sources.get(reference.sourceId).url).protocol,"https:");
      if (reference.page) assert.match(sources.get(reference.sourceId).url,/pdf|filedownload|downpost/iu);
    }
  }
  const example = sections[2].rows.find(row => row.label === "학교별 조회 예시");
  const school = area => {
    const {params} = parseRoute(example[area].link.href);
    const result = schoolResults(archive,params,transfers.localRules);
    assert.equal(result.count,1,area);
    return result.items[0].record;
  };
  assert.equal(school("jeonnam").grade,"b");
  assert.equal(school("gwangju").group,"동-5");
  const edition = transfers.gradeEditions.find(({id}) => id === "jne-2027");
  const mokpo = edition.rows.find(row => row.districts.includes("목포"));
  const points = mokpo.rates.find(rate=>rate.grade === "b").points;
  const workedExample = sections[1].rows.find(row => row.label === "24개월 경력 예시");
  assert.ok(workedExample.jeonnam.lead.includes(`${(24 * Number(points)).toFixed(1)}점`));
  assert.ok(workedExample.jeonnam.body.includes(`월 ${points}점`));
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
  assert.equal(result.count, 1);
  assert.equal(result.groups[0].length, 3);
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

const yeosuRule = transfers.localRules.find(item => item.id === "yeosu-2027");
const yeosuScore = (overrides = {}) => calculateTransferScore(yeosuRule, {
  jobId:"elementary", schoolId:"여수한려", years:2, months:0, days:0, ...overrides,
});

test("여수 전보 계산기는 직종별 배점표에서 지역점을 구하고 경력점에 더한다", () => {
  for (const [jobId, tableLabel, regionalRate, regionalPoints, total] of [
    ["elementary", "제13조 <표 2>", "0.10", 2.4, 11.4],
    ["kindergarten", "제13조 <표 2>", "0.10", 2.4, 11.4],
    ["special", "제13조 <표 2>", "0.10", 2.4, 11.4],
    ["health", "제13조 <표 2-1>", "0.12", 2.88, 11.88],
    ["nutrition", "제13조 <표 2-1>", "0.12", 2.88, 11.88],
    ["counsel", "제13조 <표 2-2>", "0.08", 1.92, 10.92],
    ["library", "제13조 <표 2-2>", "0.08", 1.92, 10.92],
  ]) {
    const { applied, profile, recognizedMonths } = yeosuScore({jobId});
    assert.equal(profile.pointLabel, tableLabel);
    assert.equal(recognizedMonths, 24);
    assert.deepEqual([applied.grade, applied.career, applied.regionalRate, applied.regional, applied.total],
      ["나c", 9, regionalRate, regionalPoints, total]);
  }
});

test("15일 경계와 일반지·특수지 점수 산정 상한을 적용한다", () => {
  for (const [days, months, total] of [[14, 11, 5.225], [15, 12, 5.7]]) {
    const result = yeosuScore({years:0, months:11, days});
    assert.equal(result.recognizedMonths, months);
    assert.equal(result.applied.total, total);
  }
  assert.equal(yeosuScore({years:0, days:14}).applied.total, 0);
  for (const [jobId, schoolId, months, regional, total] of [
    ["counsel", "소라", 48, 7.68, 25.68],
    ["elementary", "경호", 36, 5.76, 23.76],
    ["elementary", "여남", 36, 7.2, 25.2],
    ["elementary", "거문", 24, 7.2, 25.2],
    ["special", "dongbaekwon", 24, 7.2, 25.2],
    ["special", "special-education-center", 24, 7.2, 25.2],
    ["counsel", "education-office-counselor", 24, 7.2, 25.2],
  ]) {
    const { applied, recognizedMonths } = yeosuScore({jobId, schoolId, years:5});
    assert.equal(recognizedMonths, 60, schoolId);
    assert.deepEqual([applied.appliedMonths, applied.career, applied.regional, applied.total], [months, 18, regional, total]);
  }
});

test("급지 변경 학교는 같은 직종에서 개정 전 급지를 찾아 2027학년도 배점으로 비교한다", () => {
  const elementary = yeosuScore({includePrevious:true});
  assert.deepEqual([elementary.previous.grade, elementary.previous.total, elementary.applied.grade], ["가b", 10.44, "나c"]);
  const counsel = yeosuScore({jobId:"counsel", includePrevious:true});
  assert.deepEqual([counsel.current.grade, counsel.previous.grade, counsel.applied.total], ["나c", "가b", 12.36]);
  assert.equal(counsel.school.previousReference.page, 8);
  const anil = yeosuScore({schoolId:"안일", years:4, includePrevious:true});
  assert.deepEqual([anil.current.grade, anil.applied.grade, anil.applied.appliedMonths, anil.applied.total], ["나b","라",36,23.76]);
  assert.equal(yeosuScore({schoolId:"안일", years:4}).applied.grade, "나b");
  assert.equal(yeosuScore({schoolId:"거문", includePrevious:true}).previous, null);
  assert.equal(yeosuScore({years:0, days:1, includePrevious:true}).applied.grade, "나c");
});

test("학교 후보와 기간을 검증하고 선택 직종에서만 별도 근무지를 적용한다", () => {
  const schools = transferCalculatorSchools(yeosuRule, "elementary");
  assert.ok(schools.some(({id,label}) => id === "여수한려" && label === "여수한려초"));
  assert.ok(transferCalculatorSchools(yeosuRule, "kindergarten").some(({id}) => id === "송현유"));
  assert.ok(!schools.some(({id}) => ["(상봉)","(연도)","(월호)","(여자)","송현유"].includes(id)));
  for (const overrides of [
    {schoolId:"송현유"}, {schoolId:"(연도)"}, {schoolId:"dongbaekwon"}, {jobId:"principal"},
    {jobId:"library", schoolId:"education-office-counselor"}, {years:0}, {years:-1}, {months:12}, {days:31},
    {days:0.5}, {years:Number.MAX_SAFE_INTEGER},
  ]) assert.equal(yeosuScore(overrides), null);
});

test("날짜로 계산한 환산 전 인정 일수와 개정 전후 근무를 구분한다", () => {
  const period = values => calculateTransferPeriod({changeOn:"2027-03-01", ...values});
  const year = period({start:"2026-03-01",end:"2027-02-28"});
  assert.deepEqual([year.years,year.months,year.days,year.actualDays,year.includePrevious],[1,0,0,365,false]);
  const changed = period({start:"2027-02-01",end:"2027-03-02",exclusions:[
    {from:"2027-02-10",to:"2027-02-20"}, {from:"2027-02-15",to:"2027-02-24"},
  ]});
  assert.deepEqual([changed.months,changed.days,changed.actualDays,changed.excludedDays,changed.includePrevious],[0,15,15,15,true]);
  assert.equal(yeosuScore(changed).recognizedMonths, 1);
  assert.equal(period({start:"2024-02-29",end:"2024-02-29"}).actualDays,1);
  assert.equal(period({start:"2027-03-02",end:"2027-03-01"}).error.length > 0,true);
  for (const days of [
    [{from:"2027-02-28",to:"2027-03-02"}], [{from:"2027-03-01",to:"2027-03-02"}],
  ]) assert.ok(period({start:"2027-03-01",end:"2027-03-02",exclusions:days}).error);
  const beforeOnly = period({start:"2027-02-28",end:"2027-03-02",exclusions:[{from:"2027-03-01",to:"2027-03-02"}]});
  assert.equal(beforeOnly.includePrevious,false);
});

test("제13조 제6항 가산점을 기본점수와 구분해 상한까지 더한다", () => {
  const result = yeosuScore({bonus:0.25});
  assert.deepEqual([result.applied.total,result.bonus,result.total],[11.4,0.25,11.65]);
  assert.equal(yeosuScore({bonus:0.5}).total,11.9);
  assert.equal(yeosuScore({bonus:0.501}),null);
});

test("변경표는 새 판본을 직전 판본과 대조하고 양쪽의 원문을 표시한다", () => {
  const baseline = {transfers, archive, sources:data("sources").sources};
  assert.deepEqual(compareTransferData(baseline,baseline),[]);
  const [rates, school] = compareTransferData(baseline,baseline,["jne-school-2027", "jne-2027"]);
  const effective = rates.entries.find(row => row.label === "시행일");
  assert.deepEqual([effective.previous.value,effective.candidate.value,effective.candidate.reference.page],
    ["2026-03-01","2027-03-01",38]);
  const sijeon = school.entries.find(row => row.label.includes("시전"));
  assert.deepEqual([sijeon.previous.value,sijeon.candidate.value,sijeon.candidate.reference.page],["a급지","b급지",5]);
  const [gwangju] = compareTransferData(baseline,baseline,["gj-kindergarten-2027"]);
  const hwagae = gwangju.entries.find(row => row.label.includes("화개초등학교병설유치원"));
  assert.equal(hwagae.candidate.value,"서-2 · 휴원");
  assert.equal(hwagae.candidate.reference.label,"제7조 표 1");
  assert.equal(new URL(hwagae.candidate.source.url).searchParams.get("acode"),"24892");
  const draft = structuredClone(baseline);
  draft.transfers.localRules[0].rates["health-nutrition"]["나c"] = "0.13";
  const [yeosu] = compareTransferData(baseline,draft);
  assert.equal(yeosu.entries.length,2);
  assert.equal(yeosu.entries[0].candidate.source.noticeNo,"제2026-46호");
  assert.equal(yeosu.entries[0].candidate.reference.page,13);
});

test("학교 질문과 다른 원문의 이름을 묶고 동명 학교와 분교를 구분한다", () => {
  const regions = data("regions").regions;
  const find = query => schoolResults(archive,new URLSearchParams(query),transfers.localRules,regions);
  const question = find({q:"여수한려초 몇 급지?"});
  assert.equal(question.lookup,"여수한려초");
  assert.equal(question.count,1);
  assert.equal(question.groups[0].length,3);
  assert.equal(find({q:"여수 한려초 급지가 어떻게 되나요?"}).count,1);
  const kyungho = find({q:"경호초",province:"전남",district:"여수"});
  assert.equal(kyungho.count,2);
  assert.deepEqual(kyungho.groups[0].map(item=>item.set.kind),["local","grade","grade","islands","rural"]);
  assert.match(kyungho.groups[1][0].record.name,/분교장/);
  const seoul = find({province:"서울"});
  assert.equal(seoul.province,"서울");
  assert.equal(seoul.count,0);
  assert.equal(find({q:"경호초",province:"전남",district:"목포"}).count,0);
  const fixture = {sets:[{id:"sample",kind:"grade",records:[
    {name:"한려초",province:"전남",district:"여수"},{name:"한려초",province:"전남",district:"목포"},
  ]}]};
  assert.equal(schoolResults(fixture,new URLSearchParams({q:"한려초"})).count,2);
});

test("지역 기준일과 학교 판본의 조회 조건을 이어받고 다른 지역 표를 적용하지 않는다", () => {
  const regions = data("regions").regions;
  const catalog = {transfers,regions,regionById:new Map(regions.map(region=>[region.id,region]))};
  const context = query => transferContext(catalog,new URLSearchParams(query),"2026-12-05");
  assert.equal(context({region:"jeonnam",asOf:"2027-03-01"}).edition.id,"jne-2027");
  const carried = context({set:"jne-school-2027",province:"전남",district:"여수",asOf:"2027-04-01"});
  assert.deepEqual([carried.edition.id,carried.region.id,carried.district,carried.date],["jne-2027","jeonnam","여수","2027-04-01"]);
  assert.equal(context({region:"seoul"}).edition,undefined);
});

test("학교 자료의 시·도 충돌과 전국 별표의 미등재 지역을 구분한다", () => {
  const regions = data("regions").regions;
  const find = params => schoolResults(archive,new URLSearchParams(params),transfers.localRules,regions);
  assert.equal(find({set:"jne-school-2027",province:"서울"}).conflict,true);
  assert.equal(find({kind:"local",province:"서울"}).conflict,true);
  assert.equal(find({set:"jne-school-2027",province:"전남",q:"여수한려초"}).count,1);
  const national = find({set:"kr-islands-2026",province:"서울"});
  assert.equal(national.conflict,false);
  assert.equal(national.count,0);
});

test("초교 약칭을 인식하고 조회 범위에 학교명 오타 후보가 한 곳일 때 제안한다", () => {
  const regions = data("regions").regions;
  const find = params => schoolResults(archive,new URLSearchParams(params),transfers.localRules,regions);
  assert.equal(find({q:"여수한려초교 몇 급지?"}).count,1);
  assert.equal(find({q:"돌산초교두라분교장"}).count,1);
  const typo = find({q:"여수한례초",province:"전남",district:"여수"});
  assert.equal(typo.count,0);
  assert.equal(typo.suggestion,"여수한려초");
  assert.equal(find({q:"여수한례초",province:"전남",district:"목포"}).suggestion,"");
  const fixture = {sets:[{id:"sample",kind:"grade",records:[
    {name:"학교비초",province:"전남",district:"나주"},
    {name:"학교미초",province:"전남",district:"나주"},
  ]}]};
  assert.equal(schoolResults(fixture,new URLSearchParams({q:"학교기초"})).suggestion,"");
});

test("선택한 검색 유형이 비어 있을 때만 다른 유형의 결과로 연결한다", () => {
  const params = new URLSearchParams({q:"교감 자격연수",view:"schools"});
  assert.match(searchAlternatives(params,{documents:5,schools:0,videos:13}),/자료 5건 보기.*영상 13건 보기/s);
  assert.equal(searchAlternatives(params,{documents:5,schools:1,videos:13}),"");
  assert.equal(searchAlternatives(params,{documents:5,schools:NaN,videos:13}),"");
});

test("제외 기간의 겹치는 날짜와 필드별 오류를 계산 결과에 제공한다", () => {
  const values = {start:"2026-03-01",end:"2027-02-28",changeOn:"2027-03-01"};
  const exclusions = [{from:"2026-09-01",to:"2026-09-30"},{from:"2026-09-15",to:"2026-10-01"}];
  const result = calculateTransferPeriod({...values,exclusions});
  assert.deepEqual(result.excludedPeriods,[{from:"2026-09-01",to:"2026-10-01",days:31}]);
  assert.deepEqual(result.keptPeriods.map(period=>[period.from,period.to,period.days]),
    [["2026-03-01","2026-08-31",184],["2026-10-02","2027-02-28",150]]);
  assert.equal(calculateTransferPeriod({...values,start:"2027-03-01"}).field,"end");
  const invalid = calculateTransferPeriod({...values,exclusions:[exclusions[0],{from:"2027-03-01",to:"2027-03-02"}]});
  assert.deepEqual([invalid.field,invalid.index],["excludeFrom",1]);
});

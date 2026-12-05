import { appliesOn, isDate, normalizeSearch } from "./model.mjs";

export const transferTabs = {
  grades:"인사 급지",
  schools:"학교 검색",
  rural:"농어촌 점수",
  islands:"도서·벽지",
  moves:"전보·교류",
  forms:"작성·서식",
  calculator:"여수 전보 계산기",
};

export const transferKinds = {
  grade:"전보 인사 급지",
  local:"교육지원청 관내 전보 급지",
  zone:"광주 전보 인사구역",
  rural:"농어촌 지정 이력",
  islands:"도서·벽지·접적",
};

export const gradeLabels = {
  a:"일반지", b:"일반지", c:"일반지", "c-1":"일반지", "c-2":"일반지",
  d:"벽지 라", e:"벽지 다", f:"도서 라", g:"도서 다", h:"도서 나", i:"도서 가 일반", j:"도서 가 낙도",
};

export function gradeSelection(editions, params, today) {
  const sorted = [...editions].sort((a, b) => b.from.localeCompare(a.from));
  const date = isDate(params.get("asOf")) ? params.get("asOf") : today;
  const edition = sorted.find(item => item.id === params.get("edition")) ??
    sorted.find(item => appliesOn(item, date)) ?? sorted.find(item => appliesOn(item, today)) ?? sorted[0];
  const collator = new Intl.Collator("ko-KR");
  const districts = [...new Set(edition.rows.flatMap(row => row.districts))].sort(collator.compare);
  const district = districts.includes(params.get("district")) ? params.get("district") : "";
  return { editions:sorted, edition, districts, district };
}

function schoolTerm(value) {
  return normalizeSearch(value).replace(/초등학교/g, "").replace(/(?:초교|초)(?=[가-힣]+분교(?:장)?$|$)/u, "").replace(/분교장|분교/g, "");
}

function districtKey(name = "") {
  return normalizeSearch(name).replace(/(.+)[시군구]$/u, "$1");
}

export function schoolQueryName(query) {
  return query.replace(/\s+(?:학교\s*)?(?:(?:인사\s*)?급지(?:가|는)?\s*(?:몇\s*급지|뭐|어떻게|어디서\s*확인)|몇\s*(?:인사\s*)?급지)(?:인가요|인가|인지|예요|이에요|야|이야|\s*되나요|\s*확인하나요)?[?？.!]*$/u,"").trim();
}

export function schoolQueryRegion(query, regions) {
  const name = query.split(/\s+/u)[0];
  return regions.find(region => name === region.name ||
    [`${region.name}시`, `${region.name}도`, `${region.name}특별시`, `${region.name}광역시`].includes(name));
}

function localSchoolSet(rule) {
  const records = new Map();
  for (const profile of rule.profiles.filter(item => item.lookup)) {
    const table = rule.schoolTables[profile.schoolTable];
    for (const row of table.rows) {
      for (const school of row.schools) {
        const evidence = rule.schoolNotes[school];
        const name = evidence?.name ?? school;
        if (records.has(name)) continue;
        records.set(name, {
          name, province:rule.province, district:rule.district, grade:row.code, page:table.page,
          printedPage:table.printedPage,
          qualifier:profile.label, points:rule.rates[profile.rates][row.code], limit:row.limit,
          schoolId:school, role:profile.id,
          status:evidence?.status, statusNote:evidence?.note, statusPage:evidence?.page,
        });
      }
    }
  }
  return {
    id:rule.id, kind:"local", label:`${rule.district} ${rule.year}학년도 관내 전보 급지`,
    note:"수석·초등·특수 기준과 별도 등재 유치원 · 직종별 세부 기준은 전보·교류에서 확인",
    year:rule.year, from:rule.from, until:rule.until, sourceId:rule.sourceId,
    historySourceId:rule.schoolHistorySource, records:[...records.values()],
    calculator:Boolean(rule.calculator),
  };
}

function groupSchoolResults(matches) {
  const groups = new Map();
  for (const entry of matches) {
    const {set, record} = entry;
    const id = record.district
      ? JSON.stringify([record.province, districtKey(record.district), schoolTerm(record.name)])
      : groups.size;
    if (!groups.has(id)) groups.set(id, []);
    const group = groups.get(id);
    // 같은 판본에 이름이 같고 소재지가 다른 별도 등재는 함께 묶지 않는다.
    if (group.some(item => item.set.id === set.id && item.record.place && record.place && item.record.place !== record.place)) {
      groups.set(groups.size, [entry]);
      continue;
    }
    groups.get(id).push(entry);
  }
  return [...groups.values()];
}

export function schoolSetProvinces(sets) {
  // 전국 법정 별표는 학교가 등재되지 않은 지역도 조회할 수 있다.
  if (sets.some(set => set.kind === "islands")) return [];
  return [...new Set(sets.flatMap(set => set.records.map(record => record.province)))];
}

function oneSchoolNameEdit(left, right) {
  if (Math.abs(left.length - right.length) > 1) return false;
  const [shorter, longer] = left.length <= right.length ? [left,right] : [right,left];
  const first = [...longer].findIndex((letter, index) => letter !== shorter[index]);
  return first >= 0 && longer.slice(first + 1) === shorter.slice(first + (left.length === right.length ? 1 : 0));
}

function schoolSuggestion(query, scoped) {
  const input = schoolTerm(query);
  if (input.length < 3 || !/^[가-힣]+$/u.test(input)) return "";
  const candidates = new Map();
  for (const {record} of scoped) {
    const names = [record.name, ...(record.aliases ?? [])];
    if (!names.some(name => oneSchoolNameEdit(input,schoolTerm(name)))) continue;
    const id = JSON.stringify([record.province,districtKey(record.district),schoolTerm(record.name)]);
    const standard = names.find(name => /(?:초등학교|초)$/u.test(name)) ??
      (record.role === "elementary" && !/분교(?:장)?$/u.test(record.name) ? `${record.name}초` : "");
    if (standard || !candidates.has(id)) {
      candidates.set(id,(standard ?? record.name).replace(/초등학교$/u,"초"));
    }
    if (candidates.size > 1) return "";
  }
  return candidates.values().next().value ?? "";
}

export function schoolResults(archive, params, localRules = [], regions = []) {
  const q = (params.get("q") ?? "").trim().slice(0, 80);
  const allSets = [...localRules.map(localSchoolSet), ...archive.sets];
  const setId = allSets.some(set => set.id === params.get("set")) ? params.get("set") : "";
  const kind = Object.hasOwn(transferKinds, params.get("kind")) ? params.get("kind") : "";
  const provinces = [...new Set([...regions.map(region => region.name),
    ...allSets.flatMap(set => set.records.map(record => record.province))])].sort((a, b) => a.localeCompare(b, "ko-KR"));
  const province = provinces.includes(params.get("province")) ? params.get("province") : "";
  const district = (params.get("district") ?? "").trim().slice(0,30);
  const districtFilter = districtKey(district);
  const lookup = schoolQueryName(q);
  const terms = lookup.split(/\s+/u).map(schoolTerm).filter(Boolean);
  const hasFilter = Boolean(q || setId || kind || province || district);
  const sets = allSets.filter(set => (!setId || set.id === setId) && (!kind || set.kind === kind));
  const materialProvinces = schoolSetProvinces(sets);
  const conflict = Boolean((setId || kind) && province && materialProvinces.length && !materialProvinces.includes(province));
  const scoped = hasFilter && !conflict ? sets.flatMap(set => set.records.filter(record =>
    (!province || record.province === province) && (!districtFilter || districtKey(record.district) === districtFilter),
  ).map(record => ({set,record}))) : [];
  const found = q ? scoped.filter(({record}) => {
    if (!terms.length) return false;
    const text = [record.name, ...(record.aliases ?? []), record.province, record.district, record.place,
      record.designation, record.group, record.grade ? `${record.grade}급지 ${record.grade}지역` : ""].map(value => schoolTerm(value ?? "")).join(" ");
    return terms.every(term => text.includes(term));
  }) : scoped;
  const groups = groupSchoolResults(found);
  const size = 15;
  const pages = Math.max(1, Math.ceil(groups.length / size));
  const page = Math.min(pages, Math.max(1, Number.parseInt(params.get("page"), 10) || 1));
  const visibleGroups = groups.slice((page - 1) * size, page * size);
  const suggestion = q && !groups.length ? schoolSuggestion(lookup,scoped) : "";
  return { q, lookup, suggestion, setId, kind, provinces, province, district, allSets, hasFilter, conflict, count:groups.length, page, pages,
    groups:visibleGroups, items:visibleGroups.flat() };
}

export const transferCalculatorJobs = [
  { id:"elementary", label:"초등교사", profileId:"elementary" },
  { id:"kindergarten", label:"유치원교사", profileId:"kindergarten" },
  { id:"special", label:"특수교사", profileId:"elementary" },
  { id:"health", label:"보건교사", profileId:"health" },
  { id:"nutrition", label:"영양교사", profileId:"nutrition" },
  { id:"counsel", label:"전문상담교사", profileId:"counsel-library" },
  { id:"library", label:"사서교사", profileId:"counsel-library" },
];

function calculatorProfile(rule, jobId) {
  const job = transferCalculatorJobs.find(item => item.id === jobId);
  return rule.profiles.find(profile => profile.id === job?.profileId);
}

export function transferCalculatorSchools(rule, jobId) {
  const profile = calculatorProfile(rule, jobId);
  if (!profile) return [];
  const table = rule.schoolTables[profile.schoolTable];
  const previousTable = rule.calculator.previousGrades[profile.schoolTable];
  const previousGrades = new Map(Object.entries(previousTable?.changes ?? {})
    .flatMap(([grade, schools]) => schools.map(id => [id, grade])));
  const schools = table.rows.flatMap(row => row.schools.filter(id => !rule.schoolNotes[id]?.status).map(id => ({
    id,
    label:rule.schoolNotes[id]?.name ?? (jobId === "kindergarten" ? `${id} (유치원)` : `${id}초`),
    grade:row.code,
    reference:table,
    previousGrade:previousGrades.get(id),
    previousReference:previousTable,
  })));
  return [...schools, ...(rule.calculator.specialAssignments[jobId] ?? [])]
    .sort((a, b) => a.label.localeCompare(b.label, "ko-KR"));
}

const milliPoints = value => Math.round(Number(value) * 1000);

function scoreForGrade(rule, profile, grade, recognizedMonths) {
  const band = grade === "사" ? "sa" : ["라", "마", "바"].includes(grade) ? "special" : "general";
  const careerRate = rule.calculator.careerRates[band];
  const appliedMonths = Math.min(recognizedMonths, careerRate.months);
  const regionalRate = rule.rates[profile.rates][grade];
  // Keep fractional points exact when adding or comparing grade scores.
  const career = Math.min(appliedMonths * milliPoints(careerRate.points), milliPoints(rule.calculator.careerLimit));
  const regional = Math.min(appliedMonths * milliPoints(regionalRate), milliPoints(profile.regionalLimit));
  return {
    grade, appliedMonths, maxMonths:careerRate.months, careerRate:careerRate.points, regionalRate,
    career:career / 1000, regional:regional / 1000, total:(career + regional) / 1000,
  };
}

export function calculateTransferScore(rule, {jobId, schoolId, years, months, days, includePrevious = false, bonus = 0}) {
  const school = transferCalculatorSchools(rule, jobId).find(item => item.id === schoolId);
  if (!school || ![years, months, days].every(value => Number.isSafeInteger(value) && value >= 0)) return null;
  if (!Number.isFinite(bonus) || bonus < 0 || bonus > rule.calculator.bonusLimit) return null;
  const fullMonths = years * 12 + months;
  const extraMonth = days >= rule.calculator.roundingDays ? 1 : 0;
  const recognizedMonths = fullMonths + extraMonth;
  if (months > 11 || days > 30 || !Number.isSafeInteger(recognizedMonths) || (!fullMonths && !days)) return null;
  const profile = calculatorProfile(rule, jobId);
  const current = scoreForGrade(rule, profile, school.grade, recognizedMonths);
  const previous = includePrevious && school.previousGrade
    ? scoreForGrade(rule, profile, school.previousGrade, recognizedMonths)
    : null;
  const applied = previous && previous.total > current.total ? previous : current;
  return {
    school, profile, job:transferCalculatorJobs.find(item => item.id === jobId),
    years, months, days, extraMonth, recognizedMonths, current, previous,
    applied, bonus, total:(milliPoints(applied.total) + milliPoints(bonus)) / 1000,
  };
}

const dayMs = 86_400_000;
const utcDay = date => Date.parse(date + "T00:00:00Z") / dayMs;

function calendarMonths(from, until) {
  const start = new Date(from * dayMs);
  const end = new Date(until * dayMs);
  let months = (end.getUTCFullYear() - start.getUTCFullYear()) * 12 + end.getUTCMonth() - start.getUTCMonth();
  function monthBoundary(offset) {
    const day = start.getUTCDate();
    const first = new Date(from * dayMs);
    first.setUTCDate(1);
    first.setUTCMonth(first.getUTCMonth() + offset);
    const last = new Date(first);
    last.setUTCMonth(last.getUTCMonth() + 1, 0);
    first.setUTCDate(Math.min(day, last.getUTCDate()));
    return first.getTime() / dayMs;
  }
  if (monthBoundary(months) > until) months--;
  return {months, days:until - monthBoundary(months)};
}

export function calculateTransferPeriod({start, end, exclusions = [], changeOn}) {
  if (!isDate(start)) return {error:"근무 시작일을 입력하세요.", field:"start"};
  if (!isDate(end) || start > end) return {error:"평정 기준일은 근무 시작일과 같거나 이후여야 합니다.", field:"end"};
  const first = utcDay(start);
  const last = utcDay(end) + 1;
  const removed = [];
  for (const [index, {from, to}] of exclusions.entries()) {
    if (!isDate(from) || from < start || from > end) return {error:"제외 시작일을 근무기간 안에서 선택하세요.", field:"excludeFrom", index};
    if (!isDate(to) || from > to || to > end) return {error:"제외 마지막 날은 제외 시작일부터 평정 기준일까지 선택하세요.", field:"excludeTo", index};
    removed.push([utcDay(from), utcDay(to) + 1]);
  }
  removed.sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const [from, until] of removed) {
    const ongoing = merged.at(-1);
    if (ongoing && from <= ongoing[1]) ongoing[1] = Math.max(ongoing[1], until);
    else merged.push([from,until]);
  }
  const intervals = [];
  let cursor = first;
  for (const [from, until] of merged) {
    if (cursor < from) intervals.push([cursor, from]);
    cursor = Math.max(cursor, until);
  }
  if (cursor < last) intervals.push([cursor, last]);
  if (!intervals.length) return {error:"제외 기간을 반영한 뒤 남은 근무일이 있어야 합니다.", field:"excludeTo", index:exclusions.length - 1};

  const describe = ([from, until]) => ({
    from:new Date(from * dayMs).toISOString().slice(0, 10),
    to:new Date((until - 1) * dayMs).toISOString().slice(0, 10),
    days:until - from,
  });
  const keptPeriods = intervals.map(range => {
    const {months, days:remainder} = calendarMonths(...range);
    return {...describe(range), months, remainder};
  });
  const actualDays = keptPeriods.reduce((sum, period) => sum + period.days, 0);
  const remainingDays = keptPeriods.reduce((sum, period) => sum + period.remainder, 0);
  const fullMonths = keptPeriods.reduce((sum, period) => sum + period.months, Math.floor(remainingDays / 30));
  const boundary = utcDay(changeOn);
  return {
    start, end, actualDays, excludedDays:last - first - actualDays, years:Math.floor(fullMonths / 12),
    months:fullMonths % 12, days:remainingDays % 30, excludedPeriods:merged.map(describe), keptPeriods,
    includePrevious:intervals[0][0] < boundary && intervals.at(-1)[1] > boundary,
  };
}

function tenureSpan(from, to) {
  const start = new Date(utcDay(from) * dayMs);
  const end = new Date(utcDay(to) * dayMs);
  const startDay = start.getUTCDate();
  const endDay = end.getUTCDate();
  const months = (end.getUTCFullYear() - start.getUTCFullYear()) * 12 + end.getUTCMonth() - start.getUTCMonth();
  const lastDay = offset => new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1 + offset, 0)).getUTCDate();
  const endMonth = lastDay(0);
  const sameMonthRemainder = endDay - startDay + 1;
  if (endDay >= startDay) {
    if (sameMonthRemainder === endMonth) return {months:months + 1,days:0};
    return {months,days:sameMonthRemainder === 30 ? 29 : sameMonthRemainder};
  }
  const previousMonth = lastDay(-1);
  const days = Math.max(0,previousMonth - startDay + 1) + endDay;
  const adjustment = endDay - Math.min(endMonth,startDay - 1);
  // 서식 5 계산월수(AL)와 계산일수(AM)는 끝 달과 바로 전 달의 일수를 각각 사용한다.
  if (adjustment >= 0 && (days >= previousMonth || days >= endMonth)) return {months,days:0};
  return {months:months - 1,days:days === 30 ? 29 : days};
}

export function calculateYeosuTenure(periods) {
  if (!periods.length) return {error:"인정 근무기간을 한 구간 이상 입력하세요."};
  for (const [index,{from,to}] of periods.entries()) {
    if (!isDate(from)) return {error:"근무 시작일을 입력하세요.",index,field:"from"};
    if (!isDate(to) || to < from) return {error:"종료일은 시작일과 같거나 이후여야 합니다.",index,field:"to"};
  }
  const sorted = periods.map((period,index)=>({...period,index})).sort((a,b)=>a.from.localeCompare(b.from));
  for (let index = 1; index < sorted.length; index++) {
    if (sorted[index].from <= sorted[index - 1].to) {
      return {error:"근무기간이 겹칩니다. 중복 날짜를 한 구간에만 입력하세요.",index:sorted[index].index,field:"from"};
    }
  }
  const rows = sorted.map(({name,from,to})=>({name,from,to,...tenureSpan(from,to)}));
  const monthsBeforeCarry = rows.reduce((sum,row)=>sum + row.months,0);
  const daysBeforeCarry = rows.reduce((sum,row)=>sum + row.days,0);
  const fullMonths = monthsBeforeCarry + Math.floor(daysBeforeCarry / 30);
  return {rows,monthsBeforeCarry,daysBeforeCarry,years:Math.floor(fullMonths / 12),months:fullMonths % 12,days:daysBeforeCarry % 30};
}

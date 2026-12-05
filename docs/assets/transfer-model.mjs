import { appliesOn, isDate, normalizeSearch } from "./model.mjs";

export const transferTabs = {
  grades:"인사 급지",
  schools:"학교 검색",
  rural:"농어촌 점수",
  islands:"도서·벽지",
  moves:"전보·교류",
  calculator:"여수 전보 계산기",
};

export const transferKinds = {
  grade:"전보 인사 급지",
  local:"교육지원청 관내 전보 급지",
  rural:"농어촌 지정 이력",
  islands:"도서·벽지·접적",
};

export const gradeLabels = {
  a:"일반지", b:"일반지", c:"일반지", "c-1":"일반지", "c-2":"일반지",
  d:"벽지 라", e:"벽지 다", f:"도서 라", g:"도서 다", h:"도서 나", i:"도서 가 일반", j:"도서 가 낙도",
};

export function gradeSelection(editions, params, today) {
  const sorted = [...editions].sort((a, b) => b.from.localeCompare(a.from));
  const edition = sorted.find(item => item.id === params.get("edition")) ??
    sorted.find(item => appliesOn(item, today)) ?? sorted[0];
  const collator = new Intl.Collator("ko-KR");
  const districts = [...new Set(edition.rows.flatMap(row => row.districts))].sort(collator.compare);
  const district = districts.includes(params.get("district")) ? params.get("district") : "";
  return { editions:sorted, edition, districts, district };
}

function schoolTerm(value) {
  return normalizeSearch(value).replace(/초등학교|분교장|분교/g, "").replace(/초$/u, "");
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
    const comparable = set.kind === "grade" || set.kind === "local";
    const id = comparable
      ? JSON.stringify([record.province, record.district, schoolTerm(record.name)])
      : groups.size;
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(entry);
  }
  return [...groups.values()];
}

export function schoolResults(archive, params, localRules = []) {
  const q = (params.get("q") ?? "").trim().slice(0, 80);
  const allSets = [...localRules.map(localSchoolSet), ...archive.sets];
  const setId = allSets.some(set => set.id === params.get("set")) ? params.get("set") : "";
  const kind = Object.hasOwn(transferKinds, params.get("kind")) ? params.get("kind") : "";
  const provinces = [...new Set(allSets.flatMap(set => set.records.map(record => record.province)))].sort((a, b) => a.localeCompare(b, "ko-KR"));
  const province = provinces.includes(params.get("province")) ? params.get("province") : "";
  const terms = q.split(/\s+/u).map(schoolTerm).filter(Boolean);
  const hasFilter = Boolean(q || setId || kind || province);
  const sets = allSets.filter(set => (!setId || set.id === setId) && (!kind || set.kind === kind));
  const found = hasFilter ? sets.flatMap(set => set.records.filter(record => {
    if (province && record.province !== province) return false;
    if (!q) return true;
    if (!terms.length) return false;
    const text = [record.name, ...(record.aliases ?? []), record.province, record.district, record.place,
      record.designation, record.grade ? `${record.grade}급지 ${record.grade}지역` : ""].map(value => schoolTerm(value ?? "")).join(" ");
    return terms.every(term => text.includes(term));
  }).map(record => ({ set, record }))) : [];
  const groups = groupSchoolResults(found);
  const size = 15;
  const pages = Math.max(1, Math.ceil(groups.length / size));
  const page = Math.min(pages, Math.max(1, Number.parseInt(params.get("page"), 10) || 1));
  const visibleGroups = groups.slice((page - 1) * size, page * size);
  return { q, setId, kind, provinces, province, allSets, hasFilter, count:groups.length, page, pages,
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
  if (!isDate(start) || !isDate(end) || start > end) return {error:"기간의 시작일과 평정 기준일을 순서대로 입력하세요."};
  const first = utcDay(start);
  const last = utcDay(end) + 1;
  const removed = [];
  for (const {from, to} of exclusions) {
    if (!isDate(from) || !isDate(to) || from > to || from < start || to > end) {
      return {error:"제외 기간의 시작일과 마지막 날을 근무기간 안에서 순서대로 입력하세요."};
    }
    removed.push([utcDay(from), utcDay(to) + 1]);
  }
  removed.sort((a, b) => a[0] - b[0]);
  const intervals = [];
  let cursor = first;
  for (const [from, until] of removed) {
    if (cursor < from) intervals.push([cursor, from]);
    cursor = Math.max(cursor, until);
  }
  if (cursor < last) intervals.push([cursor, last]);
  if (!intervals.length) return {error:"제외 기간을 반영한 뒤 남은 근무일이 있어야 합니다."};

  let fullMonths = 0;
  let remainingDays = 0;
  let actualDays = 0;
  for (const [from, until] of intervals) {
    const period = calendarMonths(from, until);
    fullMonths += period.months;
    remainingDays += period.days;
    actualDays += until - from;
  }
  fullMonths += Math.floor(remainingDays / 30);
  const boundary = utcDay(changeOn);
  return {
    start, end, actualDays, excludedDays:last - first - actualDays, years:Math.floor(fullMonths / 12),
    months:fullMonths % 12, days:remainingDays % 30,
    includePrevious:intervals[0][0] < boundary && intervals.at(-1)[1] > boundary,
  };
}

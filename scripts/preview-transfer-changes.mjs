import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { e } from "../docs/assets/views.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const metric = (label, value, reference) => ({label, value:String(value), reference});

function collect(transfers, archive) {
  const series = [];
  const proof = (sourceId, page, label) => ({sourceId, page, label});
  function add(item, family, label, dates, rows) {
    const entries = new Map();
    if (item.from) entries.set("from",metric("시행일",item.from,dates));
    if (item.until) entries.set("until",metric("적용 종료 경계",item.until,item.untilReference));
    for (const row of rows) {
      const existing = entries.get(row.label);
      if (existing?.value === row.value) continue;
      if (existing) throw new Error(`중복 검수 항목 ${item.id} ${row.label}`);
      entries.set(row.label,row);
    }
    series.push({id:item.id,family,label,from:item.from,entries});
  }

  for (const edition of transfers.gradeEditions) {
    const rows = edition.rows.flatMap(row => row.districts.flatMap(district => row.rates.map(rate => {
      // 두 기존 판본의 저장본에서 생략된 여수 행 제목은 원문 표의 순서와 급지로 복원한다.
      const legacyYeosu = ["jne-2026","jne-2027"].includes(edition.id) && district === "여수" && row.zone === "나-D";
      const condition = row.condition || (legacyYeosu ? (row.rates.some(item => item.grade === "a") ? "동" : "읍·면") : "");
      const label = [district,condition,`${rate.grade}급지`].filter(Boolean).join(" · ");
      const value = `월 ${rate.points}점${rate.share === undefined ? "" : ` · 배정 ${rate.share}%`}`;
      return metric(label,value,edition.reference);
    })));
    add(edition,`provincial-rates/${edition.region}`,`${edition.year}학년도 시·군 급지와 월배점`,edition.effectiveReference,rows);
  }

  for (const set of archive.sets) {
    const edition = transfers.gradeEditions.find(item => item.schoolSet === set.id);
    const provinces = [...new Set(set.records.map(row => row.province))].sort().join("·");
    const rows = set.records.map(row => {
      const label = [row.province,row.district,row.name,row.place,row.designation].filter(Boolean).join(" · ");
      const value = [row.grade && `${row.grade}급지`,row.group,row.status,row.gradeDate].filter(Boolean).join(" · ") || "등재";
      const historyPage = row.gradeHistory?.page;
      return metric(label,value,proof(set.sourceId,historyPage ?? row.page,historyPage ? "변동 일람" : set.referenceLabel));
    });
    add(set,set.kind === "islands" ? "islands" : [set.kind,provinces,set.schoolLevel].filter(Boolean).join("/"),set.label,
      set.effectiveReference ?? edition?.effectiveReference,rows);
  }

  for (const rule of transfers.localRules) {
    const tables = Object.values(rule.schoolTables).flatMap(table => table.rows.flatMap(row => row.schools.map(school => {
      const note = rule.schoolNotes[school];
      const label = `${table.label} · ${note?.name ?? school}`;
      return metric(label,`${row.code}급지${note?.status ? ` · ${note.status}` : ""}`,proof(rule.sourceId,table.page,table.label));
    })));
    const rates = rule.profiles.flatMap(profile => Object.entries(rule.rates[profile.rates]).map(([grade,points]) =>
      metric(`${profile.label} · ${grade}급지 월배점`,`${points}점`,proof(rule.sourceId,rule.pointReference.page,profile.pointLabel))));
    add(rule,`local/${rule.province}/${rule.district}`,`${rule.district} 관내 · ${rule.year}학년도`,
      rule.effectiveReference,[...tables,...rates]);
  }
  return series;
}

function previousEdition(collections, current) {
  if (!current.from) return undefined;
  return collections.filter(item => item.family === current.family && item.from && item.from < current.from)
    .sort((a,b) => b.from.localeCompare(a.from))[0];
}

function compareEntries(before, after, oldSources, newSources) {
  const entries = [];
  const oldEntries = before?.entries ?? new Map();
  const newEntries = after?.entries ?? new Map();
  for (const key of new Set([...newEntries.keys(), ...oldEntries.keys()])) {
    const oldValue = oldEntries.get(key);
    const newValue = newEntries.get(key);
    if (oldValue?.value === newValue?.value) continue;
    const previous = oldValue && {...oldValue, source:oldSources.get(oldValue.reference?.sourceId)};
    const candidate = newValue && {...newValue, source:newSources.get(newValue.reference?.sourceId)};
    entries.push({
      status:!previous ? "추가" : !candidate ? "등재 제외" : "변경",
      label:(newValue ?? oldValue).label, previous, candidate,
    });
  }
  return entries;
}

export function compareTransferData(base, draft, editionIds = []) {
  const current = collect(draft.transfers,draft.archive);
  const baseline = editionIds.length ? draft : base;
  const originals = editionIds.length ? current : collect(base.transfers,base.archive);
  const sourceIndex = data => new Map([...(data.sources ?? []), ...data.transfers.sources].map(item => [item.id,item]));
  const oldSources = sourceIndex(baseline);
  const newSources = sourceIndex(draft);
  const byId = new Map(originals.map(item => [item.id,item]));
  for (const id of editionIds) {
    if (!current.some(item => item.id === id)) throw new Error(`알 수 없는 판본 ${id}`);
  }
  const pairs = current.filter(item => !editionIds.length || editionIds.includes(item.id)).map(item => [
    (!editionIds.length && byId.get(item.id)) || previousEdition(originals,item), item,
  ]);
  if (!editionIds.length) {
    const retained = new Set(current.map(item => item.id));
    for (const item of originals.filter(item => !retained.has(item.id))) pairs.push([item,undefined]);
  }
  return pairs.map(([before,after]) => ({
    label:(after ?? before).label, before:before?.label, entries:compareEntries(before,after,oldSources,newSources),
  })).filter(group => group.entries.length);
}

function citation(entry) {
  if (!entry) return "—";
  const {reference, source} = entry;
  const pieces = [source?.title, source?.noticeNo && `공고 ${source.noticeNo}`, reference?.label,
    reference?.page ? `PDF ${reference.page}쪽` : reference?.label ? "" : "쪽수 검수 필요"].filter(Boolean);
  if (source?.url) {
    const url = new URL(source.url);
    if (reference?.page) url.hash = `page=${reference.page}`;
    return `<a href="${e(url.href)}">${e(pieces.join(" · "))}</a>`;
  }
  return e(pieces.join(" · "));
}

function renderReport(groups, baseline) {
  const count = groups.reduce((sum,group) => sum + group.entries.length,0);
  return `<!doctype html>
<html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>교원 인사이동 판본 변경표</title>
<style>
body{font:1rem/1.55 system-ui,"Malgun Gothic",sans-serif;color:#172e50;background:#f2f5fa;margin:0}
main{max-width:1120px;margin:auto;padding:1.2rem}h1{font-size:1.7rem}h2{font-size:1.2rem}
.summary{background:#e3ecf6;padding:.7rem 1rem;border-radius:.5rem}.table{overflow:auto}
table{width:100%;border-collapse:collapse;background:white;font-size:.91rem}
caption{text-align:left;padding-block:.55rem}th,td{padding:.45rem .55rem;text-align:start;vertical-align:top;border-bottom:1px solid #ccd7e5}
thead{background:#152d4e;color:white}td:nth-child(1){white-space:nowrap}a{color:#164d86}small{display:block;color:#485c73}
</style>
<main><h1>교원 인사이동 판본 변경표</h1>
<p class="summary">${e(baseline)} · ${groups.length}개 자료 · 변경 항목 ${count}건</p>
<p>정리한 데이터를 비교한 검수용 표입니다. 등재 제외는 목록에서 사라진 항목을 뜻합니다. 폐교 여부와 시행일은 원문을 대조하세요.</p>
${groups.map(group => `<section><h2>${e(group.label)}</h2><div class="table" tabindex="0"><table>
  <caption>${group.before ? `비교 기준 ${e(group.before)}` : "새로 등록한 자료"}</caption>
  <thead><tr><th scope="col">상태</th><th scope="col">항목</th><th scope="col">종전</th><th scope="col">변경안</th></tr></thead>
  <tbody>${group.entries.map(row => `<tr><td>${e(row.status)}</td><th scope="row">${e(row.label)}</th>
    <td>${e(row.previous?.value ?? "—")}<small>${citation(row.previous)}</small></td>
    <td>${e(row.candidate?.value ?? "—")}<small>${citation(row.candidate)}</small></td></tr>`).join("")}</tbody>
  </table></div></section>`).join("")}
${count ? "" : "<p>급지·월배점·적용 기간에 표시할 변경이 없습니다.</p>"}
</main></html>`;
}

function loadData(getFile) {
  return {transfers:JSON.parse(getFile("transfers")), archive:JSON.parse(getFile("transfer-schools")), sources:JSON.parse(getFile("sources")).sources};
}

function reportFromArgs() {
  const {values} = parseArgs({options:{
    base:{type:"string",default:"HEAD"}, edition:{type:"string",multiple:true,default:[]},
    output:{type:"string"},
  }});
  const draft = loadData(name => readFileSync(resolve(root,`docs/data/${name}.json`),"utf8"));
  const base = values.edition.length ? draft : loadData(name => execFileSync("git",
    ["show",`${values.base}:docs/data/${name}.json`],{cwd:root,encoding:"utf8"}));
  const groups = compareTransferData(base,draft,values.edition);
  const baseline = values.edition.length ? "현재 데이터의 직전 학년도와 비교" : `${values.base}와 현재 작업 파일 비교`;
  const report = renderReport(groups,baseline);
  if (values.output) {
    writeFileSync(resolve(values.output),report,"utf8");
    const count = groups.reduce((sum,group) => sum + group.entries.length,0);
    console.log(`변경표 저장 · ${count}건 · ${resolve(values.output)}`);
  } else {
    process.stdout.write(report);
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) reportFromArgs();

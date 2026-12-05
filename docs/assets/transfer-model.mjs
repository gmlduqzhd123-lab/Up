import { appliesOn, normalizeSearch } from "./model.mjs";

export const transferTabs = {
  grades:"인사 급지",
  schools:"학교 검색",
  rural:"농어촌 점수",
  islands:"도서·벽지",
  moves:"전보·교류",
};

export const transferKinds = {
  grade:"전보 인사 급지",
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

export function schoolResults(archive, params) {
  const q = (params.get("q") ?? "").trim().slice(0, 80);
  const allSets = archive.sets;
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
  const size = 15;
  const pages = Math.max(1, Math.ceil(found.length / size));
  const page = Math.min(pages, Math.max(1, Number.parseInt(params.get("page"), 10) || 1));
  return { q, setId, kind, provinces, province, allSets, hasFilter, count:found.length, page, pages,
    items:found.slice((page - 1) * size, page * size) };
}

import { appliesOn, displayDate, isDate } from "./model.mjs";
import { gradeSelection } from "./transfer-model.mjs";
import { e, route } from "./views.mjs";

export const transferRoute = (tab, params) => route(tab === "grades" ? "transfers" : `transfers/${tab}`, params);
export const calculatorRoute = (id, params) => transferRoute("calculator", {local:id, ...params});

export function transferContext(catalog, params, today) {
  const selectedRegion = catalog.regionById.get(params.get("region")) ??
    catalog.regions.find(region => region.name === params.get("province"));
  const editions = catalog.transfers.gradeEditions;
  const bySet = editions.find(item => item.schoolSet === params.get("set"));
  const explicit = editions.find(item => item.id === params.get("edition")) ?? bySet;
  const date = isDate(params.get("asOf")) ? params.get("asOf") : "";
  const region = selectedRegion ?? catalog.regionById.get(explicit?.region);
  const available = region ? editions.filter(item => item.region === region.id) : editions;
  if (!available.length) return {region, date, edition:undefined, district:""};
  const choices = new URLSearchParams({edition:explicit?.id ?? "", asOf:date, district:params.get("district") ?? ""});
  const {edition, district} = gradeSelection(available, choices, today);
  const carried = explicit || date || region || district;
  return {
    region:region ?? catalog.regionById.get(edition.region),
    date:date && appliesOn(edition,date) ? date : carried ? edition.from : "",
    edition:carried ? edition : undefined, district,
  };
}

export function referenceLink(catalog, {sourceId, page, label}) {
  const source = catalog.sourceById.get(sourceId);
  if (!source.url) return `<span class="compact transfer-source-text">${e(label ?? source.title)}</span>`;
  const url = new URL(source.url);
  if (page) url.hash = `page=${page}`;
  return `<a href="${e(url.href)}" target="_blank" rel="noopener noreferrer">${e(label ?? source.title)}<span class="sr-only"> (새 탭)</span></a>`;
}

export function references(catalog, list) {
  return `<div class="source-links" aria-label="공식 근거">${list.map(item => referenceLink(catalog, item)).join("")}</div>`;
}

export function time(date) {
  return `<time datetime="${e(date)}">${e(displayDate(date))}</time>`;
}

export function sourceReviewed(catalog, sourceId) {
  const date = catalog.sourceById.get(sourceId)?.reviewedOn;
  return isDate(date) ? `원문 확인 ${time(date)}` : "";
}

export function options(items, chosen) {
  return items.map(([value, label]) => `<option value="${e(value)}"${value === chosen ? " selected" : ""}>${e(label)}</option>`).join("");
}

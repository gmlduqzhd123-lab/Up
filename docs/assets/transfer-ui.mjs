import { displayDate } from "./model.mjs";
import { e, route } from "./views.mjs";

export const transferRoute = (tab, params) => route(tab === "grades" ? "transfers" : `transfers/${tab}`, params);
export const calculatorRoute = (id, params) => transferRoute("calculator", {local:id, ...params});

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

export function options(items, chosen) {
  return items.map(([value, label]) => `<option value="${e(value)}"${value === chosen ? " selected" : ""}>${e(label)}</option>`).join("");
}

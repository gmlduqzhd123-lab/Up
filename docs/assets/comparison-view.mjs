import { references } from "./transfer-ui.mjs";
import { e, heading, route, sharePageControl } from "./views.mjs";

function comparisonCell({lead, body, link}) {
  return `<td>
    <strong>${e(lead)}</strong>
    <p>${e(body)}</p>
    ${link ? `<a class="comparison-cell-link" href="${e(link.href)}">${e(link.label)}</a>` : ""}
  </td>`;
}

function comparisonSection(catalog, section, selected) {
  const titleId = `comparison-${section.id}-title`;
  return `<section class="stack comparison-section" aria-labelledby="${titleId}">
    <h2 class="section-heading" id="${titleId}" tabindex="-1"${selected ? " data-comparison-target" : ""}>${e(section.title)}</h2>
    <p class="compact">${e(section.note)}</p>
    <div class="comparison-sheet">
      <table class="comparison-table" aria-labelledby="${titleId}">
        <colgroup><col class="comparison-criterion"><col span="2"></colgroup>
        <thead><tr><th scope="col">항목</th><th scope="col">전남</th><th scope="col">광주</th></tr></thead>
        <tbody>
          ${section.rows.map(row => `<tr><th scope="row">${e(row.label)}</th>${comparisonCell(row.jeonnam)}${comparisonCell(row.gwangju)}</tr>`).join("")}
        </tbody>
      </table>
    </div>
    <div class="actions">
      ${section.links.map(link => `<a class="button" href="${e(link.href)}">${e(link.label)}</a>`).join("")}
    </div>
    <details class="transfer-details comparison-sources">
      <summary>${e(section.title)} 공식 근거</summary>
      ${references(catalog,section.references)}
    </details>
  </section>`;
}

export function personnelComparisonPage(catalog, topic) {
  const comparison = catalog.personnelComparison;
  return `<div class="shell subpage personnel-comparison">
    ${heading(comparison.title,comparison.summary,{label:"지역 기준",href:"#/regions"})}
    <nav class="chips comparison-topics" aria-label="비교표 바로가기">
      ${comparison.sections.map(section => `<a class="chip" href="${route("regions/compare",{topic:section.id})}"${topic === section.id ? ' aria-current="location"' : ""}>${e(section.title)}</a>`).join("")}
    </nav>
    ${comparison.sections.map(section => comparisonSection(catalog,section,topic === section.id)).join("")}
    ${sharePageControl()}
  </div>`;
}

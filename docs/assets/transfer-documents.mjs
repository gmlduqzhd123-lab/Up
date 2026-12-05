import { normalizeSearch } from "./model.mjs";
import { options, references, time, transferRoute } from "./transfer-ui.mjs";
import { e, sharePageControl } from "./views.mjs";

const yeosuId = "yeosu-2027";

export function transferFormsPage(catalog, params) {
  const { stages, evidence, yeosuForms } = catalog.transfers.filingGuide;
  return `<div class="stack">
    <section class="panel stack" aria-labelledby="transfer-filing-title">
      <h2 class="section-heading" id="transfer-filing-title">전남 인사시스템에서 내신서 작성</h2>
      <p class="compact">2027년 3월 1일자 종전 전남 유·초등 교사 전보 · 학교용 설명서 기준</p>
      <ol class="timeline">
        ${stages.map((stage,index) => `<li class="timeline-step">
          <span class="step-number" aria-hidden="true">${index + 1}</span>
          <div class="stack"><h3>${e(stage.title)}</h3><p class="compact">${e(stage.locator)}</p>
            <ul class="transfer-list">${stage.items.map(item=>`<li>${e(item)}</li>`).join("")}</ul>
          </div>
        </li>`).join("")}
      </ol>
      <p class="compact">권역·구역·시·군 구분과 근속상한은 최종 인사관리기준 제34조 표 1을 확인하세요.</p>
      <div class="actions">
        <a class="button" href="${transferRoute("grades",{edition:"jne-2027"})}">전남 근속상한·월배점</a>
        <a class="button" href="${transferRoute("moves",{region:"jeonnam",item:"combined-school-teaching"})}">겸임수업 부가점</a>
      </div>
      ${references(catalog,[
        {sourceId:"move-jne27-system-manual",label:"학교용 설명서 PDF"},
        {sourceId:"move-jne27-system-video",label:"교육청 설명 영상"},
        {sourceId:"move-jne27-system-notice",label:"설명 자료 다운로드 안내"},
        {sourceId:"jne-2027-forms",label:"2027학년도 작성 안내와 공식 서식"},
        {sourceId:"move-jne27-pdf",page:20,label:"최종 인사관리기준 제34조"},
      ])}
      <details class="transfer-details">
        <summary>내신서에 첨부할 증빙 확인</summary>
        <table class="transfer-point-table">
          <caption>학교용 설명서 PDF 26쪽</caption>
          <thead><tr><th scope="col">해당 항목</th><th scope="col">증빙 자료</th></tr></thead>
          <tbody>${evidence.map(([item, proof])=>`<tr><th scope="row">${e(item)}</th><td>${e(proof)}</td></tr>`).join("")}</tbody>
        </table>
      </details>
    </section>
    <section class="panel stack" aria-labelledby="yeosu-transfer-forms-title">
      <h2 class="section-heading" id="yeosu-transfer-forms-title" tabindex="-1"${params.get("local") === yeosuId ? " data-transfer-item" : ""}>여수 관내 전보 서식 1~5</h2>
      <p class="compact">2027년 3월 1일자 여수교육지원청 관내 전보</p>
      <table class="transfer-point-table">
        <caption class="sr-only">서식별 작성 내용</caption>
        <thead><tr><th scope="col">서식</th><th scope="col">작성 내용</th></tr></thead>
        <tbody>${yeosuForms.map(([id,title,description])=>`<tr><th scope="row">${e(id)}</th><td><strong>${e(title)}</strong><p>${e(description)}</p></td></tr>`).join("")}</tbody>
      </table>
      <p class="note">제공 엑셀의 보건·영양교사 참고표에는 개정 전 월배점이 들어 있습니다. 대백과 계산기는 2027학년도 여수 인사관리기준 표 2-1의 배점을 적용합니다.</p>
      <div class="actions">
        <a class="button primary" href="${transferRoute("calculator",{local:yeosuId,view:"tenure"})}">여수시 근속기간 계산</a>
        <a class="button" href="${transferRoute("calculator",{local:yeosuId})}">여수 전보 점수 계산</a>
        <a class="button" href="${transferRoute("moves",{local:yeosuId})}">여수 관내 전보 기준</a>
      </div>
      ${references(catalog,[
        {sourceId:"move-yeosu27-forms",label:"제공 관내 인사자료표 · 서식 1~4"},
        {sourceId:"move-yeosu27-tenure",label:"제공 여수시 근속기간 · 서식 5"},
        {sourceId:"move-yeosu27",page:13,label:"여수 인사관리기준 PDF 13쪽 · 직종별 월배점"},
      ])}
    </section>
    ${sharePageControl()}
  </div>`;
}

const changeLabels = { change:"급지 변경", open:"신설", close:"폐교" };

export function matchingSchoolChanges(schoolChanges, query, year) {
  const terms = query.trim().split(/\s+/u).map(word=>normalizeSearch(word).replace(/초교$/u,"초")).filter(Boolean);
  return schoolChanges.records.filter(record => (!year || record.from.startsWith(year + "-")) &&
    terms.every(term=>normalizeSearch(record.district + record.name).includes(term)));
}

export function schoolChangesPage(catalog, params) {
  const changes = catalog.transfers.schoolChanges;
  const q = (params.get("q") ?? "").trim().slice(0,80);
  const years = Array.from(new Set(changes.records.map(record=>record.from.slice(0,4)))).sort().reverse();
  const year = years.includes(params.get("year")) ? params.get("year") : "";
  const filtered = matchingSchoolChanges(changes,q,year).sort((a,b)=>b.from.localeCompare(a.from));
  return `<section class="stack" aria-labelledby="school-changes-title">
    <div class="split-heading">
      <h2 class="section-heading" id="school-changes-title" tabindex="-1">전남 학교 급지 변동표</h2>
      <a class="button" href="${transferRoute("schools",{set:changes.rosterSet,province:"전남"})}">2027 전남 급지 일람표</a>
    </div>
    <p>2027학년도 안내용 변동표에는 2027년과 2026년에 적용되는 급지 변경, 학교 신설과 폐교가 함께 실려 있습니다.</p>
    <form class="panel transfer-grade-form school-changes-form" data-form="transfer-changes" aria-label="학교 급지 변동 검색">
      <div class="form-field"><label for="school-change-query">학교명 또는 시·군</label>
        <input type="search" id="school-change-query" name="q" value="${e(q)}" maxlength="80" autocomplete="off" enterkeyhint="search"></div>
      <div class="form-field"><label for="school-change-year">변동 시행 학년도</label>
        <select id="school-change-year" name="year">${options([["","전체 학년도"],...years.map(y=>[y,`${y}학년도`])],year)}</select></div>
      <button class="button primary" type="submit">변동 검색</button>
    </form>
    <p class="compact" role="status">${filtered.length}건</p>
    ${filtered.length ? `<div class="comparison-sheet">
      <table class="comparison-table school-changes-table" aria-labelledby="school-changes-title">
        <colgroup><col class="school-changes-school"><col><col class="school-changes-date"></colgroup>
        <thead><tr><th scope="col">학교</th><th scope="col">변동 사항</th><th scope="col">시행일</th></tr></thead>
        <tbody>${filtered.map(record => `<tr>
          <th scope="row">${record.schoolQuery ? `<a href="${transferRoute("schools",{set:changes.rosterSet,province:"전남",district:record.district,q:record.schoolQuery})}">${e(record.name)}</a>` : e(record.name)}
            <p class="compact">${e(record.district)}</p>
          </th>
          <td><strong>${record.type === "change" ? `${e(record.before)} → ${e(record.grade)}` : `${e(changeLabels[record.type])}${record.grade ? ` · ${e(record.grade)}급지` : ""}`}</strong></td>
          <td>${time(record.from)}</td>
        </tr>`).join("")}</tbody>
      </table>
    </div>` : `<p class="panel empty">해당 조건의 급지 변동을 찾지 못했습니다.</p>`}
    ${references(catalog,[
      {sourceId:changes.sourceId,label:"제공 HWPX 붙임 2 · 2026학년도 대비 변동 사항"},
      {sourceId:changes.noticeSourceId,label:"전남 학교인사급지 일람표 공식 게시글"},
    ])}
    ${sharePageControl()}
  </section>`;
}

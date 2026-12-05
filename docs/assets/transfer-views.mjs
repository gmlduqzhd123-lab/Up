import { appliesOn, dayBefore, isDate, ruleState } from "./model.mjs";
import { gradeLabels, gradeSelection, schoolQueryRegion, schoolResults, schoolSetProvinces, transferCalculatorJobs, transferKinds, transferTabs } from "./transfer-model.mjs";
import { calculatorPage } from "./transfer-calculator.mjs";
import { matchingSchoolChanges, schoolChangesPage, transferFormsPage } from "./transfer-documents.mjs";
import { yeosuTenurePage } from "./transfer-tenure.mjs";
import { calculatorRoute, options, referenceLink, references, sourceReviewed, time, transferContext, transferRoute } from "./transfer-ui.mjs";
import { e, heading, route, ruleBadge, searchTypes, sharePageControl } from "./views.mjs";

const gwangjuSchoolRoute = q => transferRoute("schools",{q,kind:"zone",province:"광주"});

function gradePage(catalog, params, today) {
  const context = transferContext(catalog,params,today);
  if (context.region?.id === "gwangju") return `<section class="panel stack" aria-labelledby="transfer-rates-title">
    <h2 class="section-heading" id="transfer-rates-title" tabindex="-1">광주 교원 전보 인사구역</h2>
    <p>종전 광주 관할은 동·서부를 단일 인사지역으로 운영합니다. 전보 희망 학교와 유치원의 구역, 현임교·현임원 근무경력점은 각각의 2027학년도 기준에서 확인하세요.</p>
    <div class="actions">
      <a class="button primary" href="${gwangjuSchoolRoute()}">광주 학교군·유치원군 찾기</a>
      <a class="button" href="${transferRoute("moves",{region:"gwangju"})}">광주 전보 기준과 서식</a>
      <a class="button" href="#/guide/gwangju-personnel-2027">광주 승진·전보 길잡이</a>
    </div>
    ${sharePageControl()}
  </section>`;
  const requested = params.get("asOf");
  const available = catalog.transfers.gradeEditions.filter(edition => !context.region || edition.region === context.region.id);
  const supported = available.length > 0;
  const { editions, edition, districts, district } = gradeSelection(supported ? available : catalog.transfers.gradeEditions, params, today);
  if (!supported) return `<section class="panel stack" aria-labelledby="transfer-rates-title">
    <h2 class="section-heading" id="transfer-rates-title" tabindex="-1">${e(context.region.name)} 인사 자료</h2>
    <p>이 화면에는 ${e(catalog.regionById.get(edition.region).name)} 시·군 인사급지의 월배점이 수록돼 있습니다. ${e(context.region.name)} 자료는 교육청 공식 게시처에서 확인할 수 있습니다.</p>
    <div class="actions"><a class="button primary" href="${route(`regions/${context.region.id}`,{asOf:context.date})}">${e(context.region.name)} 교육청 자료 보기</a>
      <a class="button" href="${transferRoute("grades")}">전남 인사급지 보기</a></div>
    ${sharePageControl()}
  </section>`;
  const found = edition.rows.filter(row => !district || row.districts.includes(district));
  const limits = edition.limits.filter(row => !district || row.districts.includes(district));
  const province = catalog.regionById.get(edition.region).name;
  const schoolHref = transferRoute("schools", {set:edition.schoolSet, province, district, asOf:context.date});
  const multiRegion = editions.some(item => item.region !== edition.region);
  const localRules = (catalog.transfers.localRules ?? []).filter(rule => rule.year === edition.year &&
    rule.province === catalog.regionById.get(edition.region).name && (!district || district === rule.district));
  return `<section class="stack" aria-labelledby="transfer-rates-title">
    <form class="panel transfer-grade-form" data-form="transfer-grades" aria-label="인사 급지 지역과 학년도">
      <div class="form-field"><label for="transfer-edition">기준 학년도</label><select name="edition" id="transfer-edition">
        ${options(editions.map(item => [item.id, `${multiRegion ? catalog.regionById.get(item.region).name + " " : ""}${item.year}학년도`]), edition.id)}
      </select></div>
      <div class="form-field"><label for="transfer-district">시·군</label><select name="district" id="transfer-district">
        ${options([["", "전체 시·군"], ...districts.map(name => [name, name])], district)}
      </select></div>
      <input type="hidden" name="asOf" value="${e(context.date)}">
      <button type="submit" class="button primary">월배점 보기</button>
    </form>
    <div class="panel transfer-summary">
      <div class="stack">
        <div class="rule-tags">${ruleBadge(ruleState(edition, today))}<span class="compact">${e(edition.scope)}</span></div>
        <h2 class="section-heading" id="transfer-rates-title" tabindex="-1">${e(district || catalog.regionById.get(edition.region).name)} 인사 급지 월배점</h2>
        <p class="compact">${time(edition.from)} 시행${edition.until ? ` · ${time(dayBefore(edition.until))}까지의 학년도 기준` : ""}</p>
        <p class="compact">조회 조건 · ${e(province)}${district ? ` · ${e(district)}` : ""} · ${e(edition.year)}학년도${context.date ? ` · ${time(context.date)} 기준` : ""}</p>
        ${isDate(requested) && !appliesOn(edition,requested) ? `<p class="note">${time(requested)}에 해당하는 수록 판본을 선택할 수 없어 위 학년도 표를 표시합니다.</p>` : ""}
        <p class="compact">${sourceReviewed(catalog,edition.reference.sourceId)}</p>
      </div>
      <div class="actions">
        <a class="button" href="${schoolHref}">이 학년도 학교 급지 검색</a>
        ${localRules.map(rule => `<a class="button" href="${transferRoute("moves",{local:rule.id})}">${e(rule.district)} 관내 전보 기준</a>`).join("")}
      </div>
      ${sharePageControl()}
    </div>
    <details class="panel transfer-details">
      <summary>인사권역과 근속상한연한</summary>
      <p class="compact">${e(edition.limitsNote)}</p>
      <div class="transfer-limit-list">
        ${limits.map(row => `<div class="transfer-limit">
          <strong>${e(row.zone)}</strong><span>${e(row.districts.join("·"))}</span>
          <span>시·군 ${e(row.cityLimit)} · 구역 ${e(row.zoneLimit)} · 권역 ${e(row.territoryLimit)}</span>
        </div>`).join("")}
      </div>
      ${references(catalog, [edition.limitReference])}
    </details>
    <p class="compact">괄호 안은 해당 일반지로 배정하는 학교 비율입니다.</p>
    ${found.map(row => `<article class="panel transfer-rate-card">
      <div class="split-heading">
        <h3>${e(district || row.districts.join("·"))}${row.condition ? ` <span class="compact">${e(row.condition)}</span>` : ""}</h3>
        <span class="status outline">${e(row.zone)}</span>
      </div>
      <dl class="transfer-rate-grid">
        ${row.rates.map(rate => `<div><dt>${e(rate.grade)} <span>${e(gradeLabels[rate.grade])}</span></dt>
          <dd><strong>${e(rate.points)}점</strong>${rate.share ? ` <small>(${e(rate.share)}%)</small>` : ""}</dd></div>`).join("")}
      </dl>
    </article>`).join("")}
    <div class="panel stack">
      <h3>급지표 적용 조건</h3>
      <p>개별 학교의 인사 급지는 관할 교육지원청이 정합니다.</p>
      <ul class="transfer-list">${edition.notes.map(note => `<li>${e(note)}</li>`).join("")}</ul>
      ${references(catalog, [edition.reference])}
    </div>
  </section>`;
}

function ruralRateTable(period) {
  return `<table class="transfer-point-table">
    <caption>${e(period.label)}</caption>
    <thead><tr><th scope="col">급지</th><th scope="col">월 배점</th><th scope="col">일 배점</th></tr></thead>
    <tbody>${period.rates.map(([grade, month, day]) => `<tr><th scope="row">${e(grade)}${period.rates.length > 1 ? "급지" : ""}</th><td>${e(month)}점</td><td>${e(day)}점</td></tr>`).join("")}</tbody>
  </table>`;
}

function ruralPage(catalog, region) {
  if (region?.id === "gwangju") return `<section class="panel stack" aria-labelledby="transfer-rural-title">
    <div class="rule-tags"><span class="status">승진 선택가산점</span><span class="compact">종전 광주 관할 유·초등</span></div>
    <h2 class="section-heading" id="transfer-rural-title">광주 농촌지역학교 근무 경력</h2>
    <p>2027학년도 초등·유치원 작성 요령은 지정 학교·유치원의 2015년 3월 1일 이후 근무경력에 월 0.0095점을 적용합니다. 1개월 미만 경력은 일 0.00032점으로 평정합니다.</p>
    <p>농촌지역학교 근무경력과 도서·벽지, 인사특구 등 원문이 열거한 항목의 합산 상한은 1.0점입니다. 근무 기관의 지정 기간과 인정 예외는 해당 학교급의 표에서 확인하세요.</p>
    ${references(catalog,[
      {sourceId:"gj-2027-elementary-rural"},
      {sourceId:"gj-2027-kindergarten-rural"},
    ])}
  </section>`;
  const rural = catalog.transfers.rural;
  return `<section class="stack" aria-labelledby="transfer-rural-title">
    <div class="panel transfer-summary">
      <div class="stack">
        <div class="rule-tags"><span class="status">승진 선택가산점</span><span class="compact">종전 전남 관할 유·초등</span></div>
        <h2 class="section-heading" id="transfer-rural-title">농·어촌교육진흥학교와 시 지역 균형발전학교</h2>
        <p>교육청이 지정한 학교에서 인정받는 근무기간에 배점합니다. 시 지역 균형발전학교는 ${time(rural.rateFrom)} 이후 지정 4~6급지의 배점을 적용합니다.</p>
      </div>
      <a class="button" href="${transferRoute("schools", {kind:"rural"})}">전남 농어촌 지정 이력 검색</a>
    </div>
    <div class="panel stack">
      <h3>평정 기준일별 합산 상한</h3>
      <dl class="transfer-rate-grid transfer-caps">
        <div><dt>${time(dayBefore(rural.limitChange))} 평정까지</dt><dd><strong>${e(rural.transitionLimit)}점</strong></dd></div>
        <div><dt>${time(rural.limitChange)} 평정부터</dt><dd><strong>${e(rural.limit)}점</strong></dd></div>
      </dl>
      <p class="compact">시 지역 균형발전학교만의 상한은 ${e(rural.cityOnlyLimit)}점입니다. 근무기간이 겹치는 농어촌과 도서·벽지 가산점은 원문의 중복 평정 기준을 적용합니다.</p>
    </div>
    <div class="panel stack">
      <h3>근무 시기별 급지와 배점</h3>${ruralRateTable(rural.periods[0])}
      <details class="transfer-details">
        <summary>2026. 3. 1. 이전 근무 배점</summary>
        <div class="stack">${rural.periods.slice(1).map(ruralRateTable).join("")}</div>
      </details>
      ${references(catalog, rural.references)}
    </div>
  </section>`;
}

function islandsPage(catalog, region) {
  const island = catalog.transfers.islands;
  const source = catalog.sourceById.get(island.nationalSource);
  const gwangju = region?.id === "gwangju";
  return `<section class="stack" aria-labelledby="transfer-islands-title">
    <div class="panel transfer-summary">
      <div class="stack">
        <div class="rule-tags"><span class="status">전국 법정 지정</span><span class="compact">${e(source.locator)}</span></div>
        <h2 class="section-heading" id="transfer-islands-title">도서·벽지·접적 지역의 법정 등급</h2>
        <p>학교와 기관의 법정 분류 및 가·나·다·라 등급은 시행규칙 별표에서 확인합니다. 승진 가산점이나 전보 배점은 해당 근무기간의 등급과 관할 교육청의 기준을 함께 적용합니다.</p>
      </div>
      <a class="button primary" href="${transferRoute("schools", {set:island.nationalSet,province:gwangju ? region.name : ""})}">학교·기관 등급 검색</a>
    </div>
    ${gwangju ? `<div class="panel stack">
      <h3>광주 승진 선택가산점</h3>
      <p>광주 유·초등의 도서·벽지 근무경력과 합산 상한은 2027학년도 학교급별 작성 요령에서 확인하세요.</p>
      ${references(catalog,[
        {sourceId:"gj-2027-elementary-rural",page:93,label:"초등 작성 요령 PDF 93쪽"},
        {sourceId:"gj-2027-kindergarten-rural",page:71,label:"유치원 작성 요령 PDF 71쪽부터"},
      ])}
    </div>` : `<div class="panel stack">
      <h3>전남 승진 선택가산점</h3>
      <p class="compact">도서·벽지학교 근무 가산점의 합계 상한은 ${e(island.promotionLimit)}점입니다.</p>
      <table class="transfer-point-table">
        <caption>전남 도서·벽지 승진 월·일 배점</caption>
        <colgroup span="1"></colgroup><colgroup span="2"></colgroup><colgroup span="2"></colgroup>
        <thead>
          <tr><th rowspan="2" scope="col">등급</th><th colspan="2" scope="colgroup">도서</th><th colspan="2" scope="colgroup">벽지</th></tr>
          <tr><th scope="col">월</th><th scope="col">일</th><th scope="col">월</th><th scope="col">일</th></tr>
        </thead>
        <tbody>${island.promotionRates.map(([grade, ...rates]) => `<tr><th scope="row">${e(grade)}</th>${rates.map(rate => `<td>${e(rate)}</td>`).join("")}</tr>`).join("")}</tbody>
      </table>
      <p class="compact">배점 단위는 점입니다. 전보용 법정도서 경력부가점은 전보·교류 안내에서 보세요.</p>
      <div><a class="button" href="${transferRoute("moves",{item:"statutory-island-transfer"})}">법정도서 전보 부가점</a></div>
      ${references(catalog, island.references)}
    </div>`}
  </section>`;
}

function schoolBadge(set, record, today) {
  if (set.kind === "zone") return `<span class="status outline">${e(record.group)}</span>${ruleBadge(ruleState(set,today))}`;
  if (set.kind === "grade" || set.kind === "local") {
    const grade = set.kind === "local" ? `관내 ${record.grade}급지` : `${record.grade}급지`;
    return `<span class="status outline">${e(grade)}</span>${record.status ? "" : ruleBadge(ruleState(set,today))}`;
  }
  if (set.kind === "islands") return `<span class="status">${e(record.designation)} · ${e(record.grade)}지역</span>`;
  return record.grade ? `<span class="status outline">일람표 ${e(record.grade)}급지</span>` : "";
}

function schoolScope(catalog, set, record, today) {
  const title = set.kind === "local" ? `${record.district} 관내 · ${set.year}학년도`
    : set.kind === "grade" ? `${record.province} 시·군 · ${set.year}학년도` : set.label;
  return `<li class="school-scope">
    <div class="stack">
      <div class="rule-tags"><strong>${e(title)}</strong>
        ${schoolBadge(set, record, today)}${record.status ? `<span class="status outline">${e(record.status)}</span>` : ""}</div>
      ${set.kind === "local" && !record.status ? `<p class="compact">${e(record.qualifier)} 기준 · 지역점 월 <strong>${e(record.points)}점</strong> · 현임교 상한 ${e(record.limit)}년</p>` : ""}
      ${set.kind === "zone" && record.designation ? `<p class="compact">${e(record.designation)}</p>` : ""}
      ${record.note ? `<p class="compact">${e(record.note)}</p>` : ""}
      ${record.place ? `<p class="compact">${e(record.place)}</p>` : ""}
      ${record.statusNote ? `<p class="compact">${e(record.statusNote)} ${referenceLink(catalog,{
        sourceId:set.historySourceId ?? set.sourceId, page:record.statusPage, label:`일람표 PDF ${record.statusPage}쪽`,
      })}</p>` : ""}
      ${record.gradeHistory ? `<details class="transfer-details">
        <summary>${e(set.year)}학년도 급지 변동</summary>
        <p class="compact">${record.gradeHistory.before ? `${e(record.gradeHistory.before)}급지 → ${e(record.grade)}급지` : `신설 · ${e(record.grade)}급지`}</p>
        ${referenceLink(catalog,{sourceId:set.sourceId,page:record.gradeHistory.page,label:`변동 일람 PDF ${record.gradeHistory.page}쪽`})}
      </details>` : ""}
      ${record.gradeDate ? `<p class="compact">일람표 급지 적용일 ${e(record.gradeDate)}</p>` : ""}
      ${record.events?.length ? `<details class="transfer-details"><summary>지정 이력</summary><ul class="transfer-list">
        ${[record.designated ? `최초 지정 ${record.designated}` : "", ...record.events].filter(Boolean).map(event => `<li>${e(event)}</li>`).join("")}
      </ul></details>` : ""}
    </div>
    <div class="school-record-reference">
      ${set.kind === "local" ? `<div class="actions">
        <a href="${transferRoute("moves",{local:set.id,role:record.role === "kindergarten" ? "kindergarten" : ""})}">관내 전보 기준 보기</a>
        ${set.calculator && !record.status ? `<a href="${calculatorRoute(set.id,{job:record.role,school:record.schoolId})}">이 학교 전보 점수 계산</a>` : ""}
        </div><p class="compact">공고문 PDF ${e(record.page)}쪽(인쇄 ${e(record.printedPage)}쪽)</p>`
      : referenceLink(catalog,{sourceId:set.sourceId,page:record.page,label:record.page ? `원문 PDF ${record.page}쪽` : `교육청 공고 · ${set.referenceLabel}`})}
      <p class="compact">${set.from ? `${time(set.from)} 시행 · ` : ""}${sourceReviewed(catalog,set.sourceId)}</p>
    </div>
  </li>`;
}

const schoolPurposes = {
  local:"교육지원청 관내 전보",
  grade:"시·군 인사 급지",
  zone:"광주 전보 인사구역",
  islands:"도서·벽지·접적 법정 지정",
  rural:"농어촌·균형발전 지정 이력",
};

function schoolPurpose(catalog, kind, records, today, date) {
  const dated = kind === "local" || kind === "grade" || kind === "zone";
  const sorted = dated ? [...records].sort((a,b) => (b.set.from ?? "").localeCompare(a.set.from ?? "")) : records;
  const primary = sorted.find(item => appliesOn(item.set,date)) ??
    sorted.findLast(item => item.set.from > date) ?? sorted[0];
  const visible = dated ? sorted.filter(item => item.set.id === primary.set.id) : sorted;
  const other = dated ? sorted.filter(item => item.set.id !== primary.set.id) : [];
  const otherLabel = other.every(item => item.set.from < primary.set.from) ? "이전 판본 보기"
    : other.every(item => item.set.from > today) ? "시행 예정 판본 보기" : "다른 학년도 판본 보기";
  const scopes = items => `<ul class="school-scopes">${items.map(item=>schoolScope(catalog,item.set,item.record,today)).join("")}</ul>`;
  return `<li class="school-purpose">
    <h4>${schoolPurposes[kind]}</h4>
    ${scopes(visible)}
    ${other.length ? `<details class="transfer-details school-other-editions">
      <summary>${otherLabel} (${new Set(other.map(item=>item.set.id)).size}개)</summary>${scopes(other)}
    </details>` : ""}
  </li>`;
}

function schoolCards(catalog, groups, today, date = today) {
  return `<ul class="school-records">
    ${groups.map(group => {
      const {record} = group.find(({record}) => /(?:초등학교|분교장|유치원)$/u.test(record.name)) ?? group[0];
      return `<li class="panel school-record stack">
        <div>
          <h3>${e(record.name)}</h3>
          <p class="compact">${e([record.province,record.district].filter(Boolean).join(" · "))}</p>
        </div>
        <ul class="school-purposes" aria-label="업무별 적용 기준">
          ${Object.keys(schoolPurposes).map(kind => {
            const records = group.filter(item=>item.set.kind === kind);
            return records.length ? schoolPurpose(catalog,kind,records,today,date) : "";
          }).join("")}
        </ul>
      </li>`;
    }).join("")}
  </ul>`;
}

function schoolPagination({page, pages}, href, focusId) {
  return pages > 1 ? `<nav class="video-pages" aria-label="학교 검색 결과 페이지">
    ${page > 1 ? `<a class="button" data-route-focus="${focusId}" href="${href(page - 1)}">이전</a>` : '<span></span>'}
    <span class="compact">${page} / ${pages} 페이지</span>
    ${page < pages ? `<a class="button" data-route-focus="${focusId}" href="${href(page + 1)}">다음</a>` : '<span></span>'}
  </nav>` : "";
}

function schoolCoverage(result) {
  if (result.province === "광주" && (result.kind === "zone" || result.allSets.some(set=>set.id === result.setId && set.kind === "zone"))) {
    return '<p class="compact">수록 범위 · 광주동·서부 11개 인사구역의 초등·특수학교와 공립 유치원. 휴교·휴원·폐원은 공식 일람표의 표기를 따릅니다.</p>';
  }
  const scopes = [...new Set(result.allSets.filter(set=>set.kind === "grade")
    .flatMap(set=>set.records.map(record=>record.province)))];
  const zones = result.allSets.some(set=>set.kind === "zone");
  return `<p class="compact">수록 범위 · 학교 인사급지 ${e(scopes.join("·") || "수록 지역")} 유·초등 및 별도 등록한 관내 기준.${zones ? " 광주는 초등 학교군과 유치원군의 인사구역을 조회합니다." : ""} 농어촌·도서벽지는 해당 자료에 등재된 학교와 기관을 조회합니다.</p>`;
}

function schoolNoMatch(catalog, result, suggestionHref) {
  const region = catalog.regions.find(item=>item.name === result.province) ?? schoolQueryRegion(result.lookup,catalog.regions);
  return `<div class="panel empty stack"><p>선택한 자료에서 일치하는 학교를 찾지 못했습니다.</p>
    ${result.suggestion ? `<div><a class="button primary" data-route-focus="${suggestionHref.focus}" href="${suggestionHref.url}">${e(result.suggestion)}로 다시 검색</a></div>` : ""}
    <div class="actions">
      <a class="button" href="${region ? route(`regions/${region.id}`) : "#/regions"}">${region ? `${e(region.name)} 교육청 자료 보기` : "전국 교육청 자료 보기"}</a>
      ${result.setId || result.kind || result.province || result.district ? `<a class="button" href="${transferRoute("schools",{q:result.q})}">필터 초기화</a>` : ""}
    </div>
  </div>`;
}

function schoolQueryFeedback(result) {
  return result.lookup !== result.q ? `<p class="compact">학교명 ‘${e(result.lookup)}’ 기준으로 검색했습니다.</p>` : "";
}

function schoolResultControls(result, inputId) {
  return `<div class="school-result-controls actions">
    ${result.q ? `<p class="compact">검색어 <strong>${e(result.q)}</strong></p>` : ""}
    <button class="button" type="button" data-action="edit-school-filters" aria-controls="${inputId}">조건 수정</button>
  </div>`;
}

export function integratedSchoolSearch(catalog, archive, status, params, today) {
  const q = (params.get("q") ?? "").slice(0,80).trim();
  const schoolView = params.get("view") === "schools";
  if (!q) return {count:0, panel:""};
  const heading = '<h2 class="section-heading" id="integrated-school-title" tabindex="-1">학교 검색 결과</h2>';
  if (status === "error") return {
    count:"확인 불가",
    panel:schoolView ? `${heading}<div class="panel stack"><p role="status">학교 자료를 불러오지 못했습니다.</p>
      <div><button type="button" class="button" data-action="retry-schools">학교 자료 다시 불러오기</button></div></div>` : "",
  };
  if (!archive) return {count:"…", panel:schoolView ? `${heading}<p class="panel" role="status">학교 자료를 불러오는 중입니다.</p>` : ""};
  const result = schoolResults(archive,new URLSearchParams({q,page:schoolView ? params.get("page") ?? "" : ""}),catalog.transfers.localRules,catalog.regions);
  const type = params.get("type");
  if (!schoolView && (!result.count || params.get("view") === "videos" || (type !== "all" && Object.hasOwn(searchTypes,type)))) {
    return {count:result.count, panel:""};
  }
  const indexHref = transferRoute("schools",{q});
  const fullHref = page => route("search",{q,view:"schools",page:page > 1 ? page : ""});
  return {
    count:result.count,
    panel:`<div class="split-heading school-results-heading">${heading}
      <a class="button" href="${schoolView ? indexHref : fullHref(1)}">${schoolView ? "학년도·지역 필터로 검색" : "학교 검색 결과 모두 보기"}</a>
    </div>
    ${schoolView ? schoolResultControls(result,"search-query") : ""}
    ${schoolQueryFeedback(result)}
    ${schoolView ? schoolCoverage(result) + sharePageControl() : ""}
    ${result.count ? schoolCards(catalog,schoolView ? result.groups : result.groups.slice(0,2),today) : schoolNoMatch(catalog,result,{
      url:route("search",{q:result.suggestion,type,view:"schools"}), focus:"integrated-school-title",
    })}
    ${schoolView ? schoolPagination(result,fullHref,"integrated-school-title") : ""}`,
  };
}

function schoolMaterialOptions(allSets, selected) {
  const materials = [
    ["","모든 자료",[]],
    ...Object.entries(transferKinds).map(([kind,label])=>[`kind:${kind}`,`${label} 전체`,allSets.filter(set=>set.kind === kind)]),
    ...allSets.map(set=>[set.id,set.label,[set]]),
  ];
  return materials.map(([value,label,sets])=>`<option value="${e(value)}" data-provinces="${e(schoolSetProvinces(sets).join("|"))}"${value === selected ? " selected" : ""}>${e(label)}</option>`).join("");
}

function schoolsPage(catalog, archive, status, params, today) {
  if (params.get("view") === "changes") return schoolChangesPage(catalog,params);
  if (status === "error") return `<section class="panel stack" aria-labelledby="transfer-school-title">
    <h2 class="section-heading" id="transfer-school-title" tabindex="-1">학교별 자료를 불러오지 못했습니다</h2>
    <div><button type="button" class="button primary" data-action="retry-schools">다시 불러오기</button></div>
    ${references(catalog, [{sourceId:"move-school27"}, {sourceId:catalog.transfers.islands.nationalSource}, {sourceId:"move-rural25"}])}
  </section>`;
  if (!archive) return '<p class="panel" role="status">학교별 자료를 불러오는 중입니다.</p>';
  const result = schoolResults(archive, params, catalog.transfers.localRules,catalog.regions);
  const { q, setId, kind, provinces, province, district, allSets, hasFilter, conflict, groups, count } = result;
  const context = transferContext(catalog,params,today);
  const pagination = number => transferRoute("schools", {q, set:setId, kind, province, district, asOf:context.date, page:number > 1 ? number : ""});
  const activeSets = allSets.filter(set => (!setId || set.id === setId) && (!kind || set.kind === kind));
  const scopeLabel = [province,district,setId ? activeSets[0]?.label : transferKinds[kind]].filter(Boolean).join(" · ");
  const selectedSet = setId ? activeSets[0] : undefined;
  const noticeSourceId = selectedSet?.noticeSourceId ?? (selectedSet?.kind === "zone" ? selectedSet.sourceId : undefined);
  const zoneScope = activeSets.length > 0 && activeSets.every(set=>set.kind === "zone");
  const relevantChanges = province !== "광주" && q ? matchingSchoolChanges(catalog.transfers.schoolChanges,q,"").length : 0;
  return `<section class="stack" aria-labelledby="transfer-school-title">
    ${allSets.some(set=>set.kind === "zone") ? `<nav class="chips" aria-label="지역별 전보 학교 자료">
      <a class="chip" href="${transferRoute("schools",{q,kind:"grade",province:"전남"})}"${province === "전남" && activeSets.length && activeSets.every(set=>set.kind === "grade") ? ' aria-current="page"' : ""}>전남 인사 급지</a>
      <a class="chip" href="${gwangjuSchoolRoute(q)}"${province === "광주" && zoneScope ? ' aria-current="page"' : ""}>광주 학교군·유치원군</a>
      <a class="chip" href="#/regions/compare?topic=schools">전남·광주 기준 비교</a>
      ${province !== "광주" ? `<a class="chip" href="${transferRoute("schools",{view:"changes",q:relevantChanges ? q : ""})}">${relevantChanges ? `검색 학교의 급지 변동 ${relevantChanges}건` : "전남 급지 변동표"}</a>` : ""}
    </nav>` : ""}
    <form class="panel transfer-school-form" data-form="transfer-schools" aria-label="학교별 인사 급지와 지정 이력 검색">
      <div class="form-field"><label for="transfer-school-query">${zoneScope ? "학교·유치원 이름 또는 인사구역" : "학교명 또는 시·군"}</label>
        <input type="search" id="transfer-school-query" name="q" autocomplete="off" maxlength="80" enterkeyhint="search" placeholder="${zoneScope ? "예: 효광초, 화개, 서-2" : "예: 여수한려초, 가거도초"}" value="${e(q)}"></div>
      <div class="form-field"><label for="transfer-school-set">자료 판본</label><select id="transfer-school-set" name="set" aria-describedby="school-filter-message">
        ${schoolMaterialOptions(allSets,setId || (kind ? `kind:${kind}` : ""))}
      </select></div>
      <div class="form-field"><label for="transfer-school-province">시·도</label><select id="transfer-school-province" name="province" aria-describedby="school-filter-message">
        ${options([["","전국"], ...provinces.map(name => [name, name])], province)}
      </select></div>
      <input type="hidden" name="previousProvince" value="${e(province)}">
      <input type="hidden" name="district" value="${e(district)}">
      <input type="hidden" name="asOf" value="${e(context.date)}">
      <button type="submit" class="button primary"${conflict ? " disabled" : ""}>학교 검색</button>
      <div class="school-filter-conflict warning stack" data-school-filter-conflict${conflict ? "" : " hidden"}>
        <p id="school-filter-message" role="status">${conflict ? `선택한 판본에는 ${e(province)} 자료가 없습니다. 판본이나 시·도를 바꿔 주세요.` : ""}</p>
        <div class="actions">
          <button class="button" type="button" data-action="clear-school-material">판본만 해제</button>
          <button class="button" type="button" data-action="search-school-province">${e(province)}에서 조회 가능한 자료 보기</button>
        </div>
      </div>
      <div class="stack school-filter-context">
        ${scopeLabel || context.date ? `<p class="compact">조회 조건${scopeLabel ? ` · ${e(scopeLabel)}` : ""}${context.date ? ` · ${time(context.date)} 기준` : ""}</p>` : ""}
        ${district ? `<a class="standalone-link" href="${transferRoute("schools",{q,set:setId,kind,province,asOf:context.date})}">시·군 조건 지우기</a>` : ""}
        ${schoolCoverage(result)}
        ${noticeSourceId ? `<div class="source-links">${referenceLink(catalog,{sourceId:noticeSourceId,label:zoneScope ? "인사구역 일람표 교육청 게시글" : "학교급지표 교육청 게시글"})}</div>` : ""}
      </div>
    </form>
    <div class="split-heading school-results-heading">
      <div class="school-results-title">
        <h2 class="section-heading" id="transfer-school-title" tabindex="-1">학교별 조회 결과</h2>
        ${hasFilter && !conflict ? `<p class="compact" role="status">${count}건</p>` : ""}
      </div>
      ${hasFilter ? schoolResultControls(result,"transfer-school-query") : ""}
    </div>
    ${sharePageControl()}
    ${schoolQueryFeedback(result)}
    ${hasFilter ? "" : `<p class="note">학교명을 입력하거나 아래 자료에서 학교 목록을 열어 보세요.</p>`}
    ${conflict ? '<p class="note">자료 판본과 시·도 조건을 수정하면 검색할 수 있습니다.</p>' : ""}
    ${hasFilter && !count && !conflict ? schoolNoMatch(catalog,result,{
      url:transferRoute("schools",{q:result.suggestion,set:setId,kind,province,district,asOf:context.date}), focus:"transfer-school-title",
    }) : ""}
    ${groups.length ? schoolCards(catalog,groups,today,context.date || today) : ""}
    ${schoolPagination(result,pagination,"transfer-school-title")}
    <div class="panel stack">
      <h3>학교별 자료와 수록 범위</h3>
      <ul class="transfer-datasets">
        ${(activeSets.length ? activeSets : allSets).map(set => `<li><a href="${transferRoute("schools", {set:set.id,province:set.kind === "zone" ? "광주" : ""})}">${e(set.label)}</a><p class="compact">${e(set.note)}</p></li>`).join("")}
      </ul>
    </div>
  </section>`;
}

function localMovesPage(catalog, rule, params, today) {
  const profile = rule.profiles.find(item => item.id === params.get("role")) ?? rule.profiles[0];
  const table = rule.schoolTables[profile.schoolTable];
  const rates = rule.rates[profile.rates];
  const gradeEdition = catalog.transfers.gradeEditions.find(item => item.year === rule.year &&
    catalog.regionById.get(item.region).name === rule.province);
  const source = catalog.sourceById.get(rule.sourceId);
  return `<article class="stack" aria-labelledby="transfer-local-title">
    <nav class="chips" aria-label="전보 기준 찾아가기"><a class="chip" href="${transferRoute("moves")}">전보·교류 목록</a>
      <a class="chip" href="${transferRoute("grades",{edition:gradeEdition?.id,district:rule.district})}">${e(rule.province)} 시·군 기준</a></nav>
    <header class="panel transfer-summary">
      <div class="stack">
        <div class="rule-tags">${ruleBadge(ruleState(rule,today))}<span class="compact">${e(rule.scope)}</span></div>
        <h2 class="section-heading" id="transfer-local-title" tabindex="-1">${e(rule.year)}학년도 ${e(rule.district)} 관내 전보</h2>
        <p class="compact">${time(rule.from)} 시행${source.noticeNo ? ` · ${e(source.noticeNo)}` : ""} · ${sourceReviewed(catalog,rule.sourceId)}</p>
        <p>${e(rule.summary)}</p>
      </div>
      <div class="actions">
        ${rule.calculator ? `<a class="button primary" href="${calculatorRoute(rule.id,{job:transferCalculatorJobs.find(item => item.profileId === profile.id)?.id})}">전보 점수 계산기</a>` : ""}
        <a class="button" href="${transferRoute("schools",{set:rule.id})}">${e(rule.district)} 관내 학교 급지 검색</a>
        ${rule.id === "yeosu-2027" ? '<a class="button" href="#/transfers/forms?local=yeosu-2027">여수 전보 서식 1~5</a>' : ""}
      </div>
      ${sharePageControl()}
    </header>
    <section class="panel stack" aria-labelledby="transfer-local-rates">
      <h3 id="transfer-local-rates">급지별 월배점과 근속상한연한</h3>
      <nav class="chips" aria-label="직종별 관내 전보 기준">
        ${rule.profiles.map(item => `<a class="chip" id="local-role-${e(item.id)}" data-route-focus="local-role-${e(item.id)}" href="${transferRoute("moves",{local:rule.id,role:item.id})}"${item.id === profile.id ? ' aria-current="page"' : ""}>${e(item.label)}</a>`).join("")}
      </nav>
      <table class="transfer-point-table local-rate-table">
        <caption>${e(profile.label)} · 관내 지역점 상한 ${e(profile.regionalLimit)}점</caption>
        <thead><tr><th scope="col">급지</th><th scope="col">월배점</th><th scope="col">현임교</th>
          ${profile.schoolOnly ? "" : '<th scope="col">동일 급지</th>'}</tr></thead>
        <tbody>${table.rows.map(row => `<tr><th scope="row">${e(row.code)}</th>
          <td>${e(rates[row.code])}점</td><td>${e(row.limit)}년</td>
          ${profile.schoolOnly || !row.sameSpan ? "" : `<td rowspan="${e(row.sameSpan)}">${row.sameLimit === null ? "—" : `${e(row.sameLimit)}년`}</td>`}</tr>`).join("")}</tbody>
      </table>
      ${profile.schoolOnly ? "" : '<p class="compact">—는 원문 표의 기호입니다. 같은 칸에 표시된 급지는 동일 급지 상한을 함께 적용합니다.</p>'}
      ${profile.note ? `<p class="compact">${e(profile.note)}</p>` : ""}
      <details class="transfer-details">
        <summary>선택 직종의 급지별 학교 목록</summary>
        <dl class="local-school-groups">
          ${table.rows.map(row => `<div><dt>${e(row.code)}급지</dt><dd>${e(row.schools.map(school => {
            const entry = rule.schoolNotes[school];
            const name = entry?.name ?? school;
            return entry?.status ? `${name} [${entry.status}]` : name;
          }).join(", "))}</dd></div>`).join("")}
        </dl>
      </details>
      ${references(catalog,[
        {sourceId:rule.sourceId,page:table.page,label:`${table.label} · PDF ${table.page}쪽(인쇄 ${table.printedPage}쪽)`},
        {sourceId:rule.sourceId,page:rule.pointReference.page,
          label:`${profile.pointLabel} · PDF ${rule.pointReference.page}쪽(인쇄 ${rule.pointReference.printedPage}쪽)`},
      ])}
    </section>
    <section class="stack" aria-labelledby="transfer-local-provisions">
      <h3 class="section-heading" id="transfer-local-provisions">전보 절차와 적용 요건</h3>
      <details class="panel transfer-details">
        <summary>전보 용어 바로 보기</summary>
        <dl class="transfer-period-breakdown">
          <dt>내신</dt><dd>근무 학교를 통해 전보 희망과 관련 서류를 제출하는 절차입니다.</dd>
          <dt>만료자</dt><dd>현임교 등 자신에게 적용되는 근속상한연한을 채운 교원입니다.</dd>
          <dt>과원교사</dt><dd>학교의 교원 정원 조정으로 전보 대상이 된 교원입니다.</dd>
        </dl>
        <p class="compact">세부 대상과 예외는 제10조, 제12조, 제14조, 제19조에서 확인합니다.</p>
      </details>
      ${rule.articles.map(item => `<section class="panel stack">
        <div class="split-heading"><h4>${e(item.title)}</h4><p class="compact">${e(item.label)} · ${e(item.pages)}</p></div>
        <p>${e(item.text)}</p>
        ${item.details?.length ? `<ul class="transfer-list">${item.details.map(detail=>`<li>${e(detail)}</li>`).join("")}</ul>` : ""}
      </section>`).join("")}
      <p class="compact">${e(source.title)} · ${e(source.agency)} · ${time(source.publishedOn)} 공고</p>
    </section>
  </article>`;
}

function movesPage(catalog, params, today) {
  const localRules = catalog.transfers.localRules ?? [];
  const rule = localRules.find(entry => entry.id === params.get("local"));
  if (rule) return localMovesPage(catalog, rule, params, today);
  const selected = params.get("item");
  const regionId = params.get("region") ?? catalog.transfers.gradeEditions.find(item=>item.id === params.get("edition"))?.region;
  const region = catalog.regionById.get(regionId);
  const allBriefs = catalog.transfers.briefs;
  const scoped = region ? allBriefs.filter(item=>item.region === region.id) : [];
  const briefs = scoped.length ? scoped : allBriefs;
  return `<section class="stack" aria-labelledby="transfer-moves-title">
    <div class="transfer-summary">
      <h2 class="section-heading" id="transfer-moves-title">${scoped.length ? `${e(region.name)} ` : ""}전보·교류 기준과 서식</h2>
      <div class="actions">
        ${regionId !== "gwangju" ? '<a class="button" href="#/transfers/forms">전보 내신서 작성·서식</a>' : ""}
        <a class="button" href="#/regions">전국 교육청 공식 자료</a>
      </div>
    </div>
    ${(regionId === "gwangju" ? [] : localRules).map(item => `<div class="panel transfer-summary">
      <div class="stack"><h3>${e(item.year)}학년도 ${e(item.district)} 관내 전보</h3>
        <p class="compact">학교별 관내 급지, 직종별 월배점과 근속상한연한 · ${time(item.from)} 시행</p></div>
      <div class="actions">
        <a class="button primary" href="${transferRoute("moves",{local:item.id})}">${e(item.district)} 관내 전보 기준 보기</a>
        ${item.calculator ? `<a class="button" href="${calculatorRoute(item.id)}">전보 점수 계산기</a>` : ""}
      </div>
    </div>`).join("")}
    <div class="two-column">
      ${briefs.map(item => `<article class="information-card" id="transfer-${e(item.id)}" tabindex="-1"${selected === item.id ? " data-transfer-item" : ""}>
        <p class="compact">${e(item.scope)}</p>
        <h3>${e(item.title)}</h3>
        <p>${e(item.body)}</p>
        ${item.details?.length ? `<ul class="transfer-list">${item.details.map(detail => `<li>${e(detail)}</li>`).join("")}</ul>` : ""}
        ${references(catalog, item.references)}
      </article>`).join("")}
    </div>
  </section>`;
}

function transferTabHref(catalog, current, target, params, today) {
  if (target === current) return transferRoute(target,Object.fromEntries(params));
  if (target === "calculator") return transferRoute(target);
  const context = transferContext(catalog,params,today);
  const {edition,region,date,district} = context;
  if (target === "schools") {
    if (region?.id === "gwangju") return gwangjuSchoolRoute();
    const schoolProvince = edition || params.get("region") ? region?.name : undefined;
    return transferRoute(target,{set:edition?.schoolSet,province:schoolProvince,district,asOf:date});
  }
  return transferRoute(target,{
    edition:edition?.id, region:!edition ? params.get("region") ?? (params.get("province") ? region?.id : "") : "", district, asOf:date,
  });
}

export function transferPage(catalog, archive, status, tab, params, today) {
  const {region} = transferContext(catalog,params,today);
  let content;
  switch (tab) {
    case "schools": content = schoolsPage(catalog, archive, status, params, today); break;
    case "rural": content = ruralPage(catalog, region); break;
    case "islands": content = islandsPage(catalog, region); break;
    case "moves": content = movesPage(catalog, params, today); break;
    case "forms": content = transferFormsPage(catalog, params); break;
    case "calculator": content = params.get("view") === "tenure" ? yeosuTenurePage(catalog) : calculatorPage(catalog, params, today); break;
    default: content = gradePage(catalog, params, today);
  }
  return `<div class="shell subpage transfer-page${tab === "calculator" ? " transfer-calculator-page" : ""}">
    ${heading("교원 인사이동", tab === "calculator" ? "" : "전보에 쓰는 인사 급지와 승진에 쓰는 농어촌·도서벽지 가산점, 학교별 지정 근거를 찾아보세요.")}
    <div class="stack">
      <nav class="chips transfer-tabs" aria-label="교원 인사이동 자료 유형">
        ${Object.entries(transferTabs).map(([key, label]) => `<a class="chip" href="${transferTabHref(catalog,tab,key,params,today)}"${tab === key ? ' aria-current="page"' : ""}>${key === "grades" && region?.id === "gwangju" ? "전보 인사구역" : e(label)}</a>`).join("")}
      </nav>
      ${tab !== "schools" && tab !== "calculator" && tab !== "forms" ? `<nav class="chips" aria-label="교원 인사이동 관할">
        <a class="chip" href="${transferRoute(tab,{region:"jeonnam",asOf:params.get("asOf")})}"${region?.id === "jeonnam" && (tab !== "moves" || params.has("region") || params.has("edition") || params.has("local")) ? ' aria-current="page"' : ""}>전남 기준</a>
        <a class="chip" href="${transferRoute(tab,{region:"gwangju"})}"${region?.id === "gwangju" ? ' aria-current="page"' : ""}>광주 기준</a>
        <a class="chip" href="#/regions/compare?topic=transfer">전남·광주 기준 비교</a>
      </nav>` : ""}
      ${content}
    </div>
  </div>`;
}

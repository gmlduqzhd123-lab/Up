import { dayBefore, displayDate, ruleState } from "./model.mjs";
import {
  calculateTransferScore, gradeLabels, gradeSelection, schoolResults, transferCalculatorJobs,
  transferCalculatorSchools, transferKinds, transferTabs,
} from "./transfer-model.mjs";
import { e, heading, route, ruleBadge } from "./views.mjs";

const transferRoute = (tab, params) => route(tab === "grades" ? "transfers" : `transfers/${tab}`, params);
const calculatorRoute = (id, params) => transferRoute("calculator", {local:id, ...params});

function referenceLink(catalog, {sourceId, page, label}) {
  const source = catalog.sourceById.get(sourceId);
  if (!source.url) return `<span class="compact transfer-source-text">${e(label ?? source.title)}</span>`;
  const url = new URL(source.url);
  if (page) url.hash = `page=${page}`;
  return `<a href="${e(url.href)}" target="_blank" rel="noopener noreferrer">${e(label ?? source.title)}<span class="sr-only"> (새 탭)</span></a>`;
}

function references(catalog, list) {
  return `<div class="source-links" aria-label="공식 근거">${list.map(item => referenceLink(catalog, item)).join("")}</div>`;
}

function time(date) {
  return `<time datetime="${e(date)}">${e(displayDate(date))}</time>`;
}

function options(items, chosen) {
  return items.map(([value, label]) => `<option value="${e(value)}"${value === chosen ? " selected" : ""}>${e(label)}</option>`).join("");
}

function gradePage(catalog, params, today) {
  const { editions, edition, districts, district } = gradeSelection(catalog.transfers.gradeEditions, params, today);
  const found = edition.rows.filter(row => !district || row.districts.includes(district));
  const limits = edition.limits.filter(row => !district || row.districts.includes(district));
  const schoolHref = transferRoute("schools", {set:edition.schoolSet, q:district});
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
      <button type="submit" class="button primary">월배점 보기</button>
    </form>
    <div class="panel transfer-summary">
      <div class="stack">
        <div class="rule-tags">${ruleBadge(ruleState(edition, today))}<span class="compact">${e(edition.scope)}</span></div>
        <h2 class="section-heading" id="transfer-rates-title" tabindex="-1">${e(district || catalog.regionById.get(edition.region).name)} 인사 급지 월배점</h2>
        <p class="compact">${time(edition.from)} 시행${edition.until ? ` · ${time(dayBefore(edition.until))}까지의 학년도 기준` : ""}</p>
      </div>
      <div class="actions">
        <a class="button" href="${schoolHref}">이 학년도 학교 급지 검색</a>
        ${localRules.map(rule => `<a class="button" href="${transferRoute("moves",{local:rule.id})}">${e(rule.district)} 관내 전보 기준</a>`).join("")}
      </div>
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

function ruralPage(catalog) {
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

function islandsPage(catalog) {
  const island = catalog.transfers.islands;
  const source = catalog.sourceById.get(island.nationalSource);
  return `<section class="stack" aria-labelledby="transfer-islands-title">
    <div class="panel transfer-summary">
      <div class="stack">
        <div class="rule-tags"><span class="status">전국 법정 지정</span><span class="compact">${e(source.locator)}</span></div>
        <h2 class="section-heading" id="transfer-islands-title">도서·벽지·접적 지역의 법정 등급</h2>
        <p>학교와 기관의 법정 분류 및 가·나·다·라 등급은 시행규칙 별표에서 확인합니다. 승진 가산점이나 전보 배점은 해당 근무기간의 등급과 관할 교육청의 기준을 함께 적용합니다.</p>
      </div>
      <a class="button primary" href="${transferRoute("schools", {set:island.nationalSet})}">학교·기관 등급 검색</a>
    </div>
    <div class="panel stack">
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
    </div>
  </section>`;
}

function schoolBadge(set, record, today) {
  if (set.kind === "grade" || set.kind === "local") {
    const grade = set.kind === "local" ? `관내 ${record.grade}급지` : `${record.grade}급지`;
    return `<span class="status outline">${e(grade)}</span>${record.status ? "" : ruleBadge(ruleState(set,today))}`;
  }
  if (set.kind === "islands") return `<span class="status">${e(record.designation)} · ${e(record.grade)}지역</span>`;
  return record.grade ? `<span class="status outline">일람표 ${e(record.grade)}급지</span>` : "";
}

function schoolsPage(catalog, archive, status, params, today) {
  if (status === "error") return `<section class="panel stack" aria-labelledby="transfer-school-title">
    <h2 class="section-heading" id="transfer-school-title" tabindex="-1">학교별 자료를 불러오지 못했습니다</h2>
    <div><button type="button" class="button primary" data-action="retry-schools">다시 불러오기</button></div>
    ${references(catalog, [{sourceId:"move-school27"}, {sourceId:catalog.transfers.islands.nationalSource}, {sourceId:"move-rural25"}])}
  </section>`;
  if (!archive) return '<p class="panel" role="status">학교별 자료를 불러오는 중입니다.</p>';
  const result = schoolResults(archive, params, catalog.transfers.localRules);
  const { q, setId, kind, provinces, province, allSets, hasFilter, items, count, page, pages } = result;
  const pagination = number => transferRoute("schools", {q, set:setId, kind, province, page:number > 1 ? number : ""});
  const activeSets = allSets.filter(set => (!setId || set.id === setId) && (!kind || set.kind === kind));
  return `<section class="stack" aria-labelledby="transfer-school-title">
    <form class="panel transfer-school-form" data-form="transfer-schools" aria-label="학교별 인사 급지와 지정 이력 검색">
      <div class="form-field"><label for="transfer-school-query">학교명 또는 시·군</label>
        <input type="search" id="transfer-school-query" name="q" autocomplete="off" maxlength="80" enterkeyhint="search" placeholder="예: 여수한려초, 가거도초" value="${e(q)}"></div>
      <div class="form-field"><label for="transfer-school-set">자료 판본</label><select id="transfer-school-set" name="set">
        ${options([["","모든 자료"], ...Object.entries(transferKinds).map(([key, label]) => [`kind:${key}`, `${label} 전체`]),
          ...allSets.map(set => [set.id,set.label])], setId || (kind ? `kind:${kind}` : ""))}
      </select></div>
      <div class="form-field"><label for="transfer-school-province">시·도</label><select id="transfer-school-province" name="province">
        ${options([["","전국"], ...provinces.map(name => [name, name])], province)}
      </select></div>
      <button type="submit" class="button primary">학교 검색</button>
    </form>
    <div class="split-heading">
      <h2 class="section-heading" id="transfer-school-title" tabindex="-1">학교별 조회 결과</h2>
      ${hasFilter ? `<p class="compact" role="status">${count}건</p>` : ""}
    </div>
    ${hasFilter ? "" : `<p class="note">학교명을 입력하거나 아래 자료에서 학교 목록을 열어 보세요.</p>`}
    ${hasFilter && !count ? `<div class="panel empty stack"><p>선택 조건에 맞는 학교가 없습니다. 학교명 일부로 검색하거나 자료 판본을 바꿔 보세요.</p>
      ${setId || kind || province ? `<div><a class="button" href="${transferRoute("schools",{q})}">필터 초기화</a></div>` : ""}</div>` : ""}
    ${items.length ? `<ul class="school-records">
      ${items.map(({set, record}) => `<li class="panel school-record">
        <div class="stack">
          <div class="rule-tags">${schoolBadge(set, record, today)}${record.status ? `<span class="status outline">${e(record.status)}</span>` : ""}</div>
          <h3>${e(record.name)}</h3>
          <p class="compact">${e([record.province, record.district, record.qualifier, record.place].filter(Boolean).join(" · "))}</p>
          ${set.kind === "local" && !record.status ? `<p class="compact">관내 지역점 월 <strong>${e(record.points)}점</strong> · 현임교 근속상한 ${e(record.limit)}년</p>` : ""}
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
          <p class="compact">${e(set.label)}</p>
          ${set.kind === "local" ? `<a href="${transferRoute("moves",{local:set.id, role:record.role === "kindergarten" ? "kindergarten" : ""})}">관내 전보 기준 보기</a>
            ${set.calculator && !record.status ? `<a href="${calculatorRoute(set.id,{job:record.role, school:record.schoolId})}">이 학교 전보 점수 계산</a>` : ""}
            <p class="compact">공고문 PDF ${e(record.page)}쪽(인쇄 ${e(record.printedPage)}쪽)</p>` :
            referenceLink(catalog,{sourceId:set.sourceId,page:record.page,label:`원문 PDF ${record.page}쪽`})}
        </div>
      </li>`).join("")}
    </ul>` : ""}
    ${pages > 1 ? `<nav class="video-pages" aria-label="학교 검색 결과 페이지">
      ${page > 1 ? `<a class="button" data-route-focus="transfer-school-title" href="${pagination(page - 1)}">이전</a>` : '<span></span>'}
      <span class="compact">${page} / ${pages} 페이지</span>
      ${page < pages ? `<a class="button" data-route-focus="transfer-school-title" href="${pagination(page + 1)}">다음</a>` : '<span></span>'}
    </nav>` : ""}
    <div class="panel stack">
      <h3>학교별 자료와 수록 범위</h3>
      <ul class="transfer-datasets">
        ${(activeSets.length ? activeSets : allSets).map(set => `<li><a href="${transferRoute("schools", {set:set.id})}">${e(set.label)}</a><p class="compact">${e(set.note)}</p></li>`).join("")}
      </ul>
    </div>
  </section>`;
}

const scoreFormatter = new Intl.NumberFormat("ko-KR", {maximumFractionDigits:3});
const formatScore = value => scoreFormatter.format(value);

function calculatorSchoolOptions(schools, selected = "") {
  return options([["","근무 학교 선택"], ...schools.map(school => [school.id,school.label])], selected);
}

function calculatorPage(catalog, params, today) {
  const rules = catalog.transfers.localRules.filter(rule => rule.calculator);
  const rule = rules.find(item => item.id === params.get("local")) ?? rules[0];
  if (!rule) return '<p class="panel">계산할 수 있는 관내 전보 기준이 없습니다.</p>';
  const job = transferCalculatorJobs.find(item => item.id === params.get("job")) ?? transferCalculatorJobs[0];
  const schools = transferCalculatorSchools(rule, job.id);
  const selected = schools.find(school => school.id === params.get("school"));
  const dayLimit = rule.calculator.roundingDays;
  const source = catalog.sourceById.get(rule.sourceId);
  return `<section class="stack" aria-labelledby="transfer-calculator-title">
    <div class="transfer-summary">
      <div class="stack">
        <h2 class="section-heading" id="transfer-calculator-title" tabindex="-1">${e(rule.district)} 관내 전보 점수 계산기</h2>
        <div class="rule-tags">${ruleBadge(ruleState(rule,today))}<p class="compact">${e(rule.year)}학년도 · ${time(rule.from)} 시행</p></div>
      </div>
      <a class="button" href="${transferRoute("moves",{local:rule.id})}">관내 전보 기준 보기</a>
    </div>
    <div class="two-column transfer-calculator-layout">
      <form class="panel stack transfer-calculator-form" data-transfer-calculator="${e(rule.id)}" aria-label="여수 관내 전보 점수 입력">
        <div class="form-field"><label for="transfer-calculator-job">직종</label>
          <select id="transfer-calculator-job" name="job" required>
            ${options(transferCalculatorJobs.map(item => [item.id,item.label]), job.id)}
          </select>
        </div>
        <div class="form-field"><label for="transfer-calculator-school">근무 학교</label>
          <select id="transfer-calculator-school" name="school" required>
            ${calculatorSchoolOptions(schools, selected?.id)}
          </select>
        </div>
        <fieldset aria-describedby="transfer-calculator-period-help">
          <legend>인정 근무기간</legend>
          <div class="transfer-duration">
            <div class="form-field"><label for="transfer-calculator-years">년</label>
              <input id="transfer-calculator-years" name="years" type="number" inputmode="numeric" min="0" step="1" placeholder="0"></div>
            <div class="form-field"><label for="transfer-calculator-months">개월</label>
              <input id="transfer-calculator-months" name="months" type="number" inputmode="numeric" min="0" max="11" step="1" placeholder="0"></div>
            <div class="form-field"><label for="transfer-calculator-days">남은 일</label>
              <input id="transfer-calculator-days" name="days" type="number" inputmode="numeric" min="0" max="30" step="1" placeholder="0"></div>
          </div>
          <p class="compact" id="transfer-calculator-period-help">휴직 등 인정 제외 기간을 빼고 입력하세요. 남은 날이 ${e(dayLimit)}일 이상이면 1개월을 더합니다.</p>
        </fieldset>
        <div class="stack transfer-history-choice" data-calculator-history${selected?.previousGrade ? "" : " hidden"}>
          <label class="check-row"><input type="checkbox" name="previous" aria-describedby="transfer-calculator-history-help"${selected?.previousGrade ? "" : " disabled"}>
            <span>급지 개정 전후에 모두 근무했어요</span></label>
          <p class="compact" id="transfer-calculator-history-help">${time(rule.from)} 전후 같은 학교에서 계속 근무했다면 선택하세요.</p>
        </div>
        <button class="button primary" type="submit">전보 점수 계산</button>
      </form>
      <section class="panel stack score-card transfer-calculator-result" aria-labelledby="transfer-calculator-result-title">
        <h3 id="transfer-calculator-result-title" tabindex="-1">예상 기본점수</h3>
        <div class="stack" data-calculator-output><p>근무 학교와 기간을 입력하면 적용 급지와 산식이 표시됩니다.</p></div>
        <p class="compact">예상 기본점수는 경력점과 지역점의 합계입니다. 실적 등 가산점은 제13조 제6항을 확인해 별도로 더합니다.</p>
      </section>
    </div>
    <details class="panel transfer-details">
      <summary>입력 전 확인할 근무기간과 예외</summary>
      <div class="stack">
        <ul class="transfer-list">
          <li>초빙·파견·휴직·타 시·도 교환·늘봄전담실장 근무가 6개월 이상이면 제외 기간을 빼고 전후 기간을 합산합니다. 영양교사의 파견기간은 합산합니다.</li>
          <li>급지 개정 전후 비교는 2027학년도 배점표를 적용합니다. 분교장과 본교를 오가거나 정원 조정으로 학교가 바뀐 경우에는 근속 합산 기준을 확인하세요.</li>
          <li>수석교사·기초학력전담교사는 별도 전보 계획을 따릅니다. 순회학급 및 일부 교육센터 근무는 가산점이나 지역점 특례를 확인하세요.</li>
        </ul>
        <p class="compact">${e(source.title)} · 공고 ${e(source.noticeNo)} · 제10조, 제11조, 제13조, 제23조</p>
      </div>
    </details>
  </section>`;
}

function calculatorResult(catalog, rule, result) {
  const { school, job, profile, applied, current, previous, years, months, days, extraMonth, recognizedMonths } = result;
  const duration = [years && `${years}년`, months && `${months}개월`, days && `${days}일`].filter(Boolean).join(" ");
  const reference = item => ({
    sourceId:rule.sourceId, page:item.page, label:`${item.label} · PDF ${item.page}쪽(인쇄 ${item.printedPage}쪽)`,
  });
  const sourceItems = [
    reference(school.reference),
    reference({...rule.calculator.durationReference, label:"제11조 제2항·제13조 제1–2항"}),
    reference({...rule.pointReference, label:profile.pointLabel}),
  ];
  if (previous) sourceItems.push(reference(school.previousReference),
    reference({...rule.calculator.historyReference, label:"제10조 제2항"}));
  return `<div class="stack transfer-score-lead">
    <div class="rule-tags"><span class="status outline" data-calculator-grade>적용 ${e(applied.grade)}급지</span>
      <p class="compact">${e(school.label)} · ${e(job.label)}</p></div>
    <p class="score-big" data-calculator-score>${formatScore(applied.total)}<span>점</span></p>
  </div>
  <dl class="score-detail transfer-calculation-lines">
    <dt>경력점 <small>월 ${e(applied.careerRate)}점 × ${applied.appliedMonths}개월</small></dt>
    <dd data-calculator-career>${formatScore(applied.career)}점</dd>
    <dt>지역점 <small>월 ${e(applied.regionalRate)}점 × ${applied.appliedMonths}개월</small></dt>
    <dd data-calculator-regional>${formatScore(applied.regional)}점</dd>
  </dl>
  <p class="compact">${e(duration)} → ${formatScore(recognizedMonths)}개월 인정${days ? ` (남은 ${days}일 ${extraMonth ? "1개월 환산" : "미산입"})` : ""}${recognizedMonths > applied.maxMonths ? ` · ${applied.maxMonths}개월 상한 적용` : ""}</p>
  <p class="compact">경력점 상한 ${e(rule.calculator.careerLimit)}점 · 지역점 상한 ${e(profile.regionalLimit)}점</p>
  ${previous ? `<div class="transfer-grade-comparison">
    <p><strong>개정 전후 급지 비교</strong></p>
    <p class="compact">개정 전 ${e(previous.grade)}급지 ${formatScore(previous.total)}점 · 개정 후 ${e(current.grade)}급지 ${formatScore(current.total)}점</p>
    <p class="compact">${previous.total === current.total ? "점수가 같아 개정 후 급지로 표시합니다." : "제10조 제2항에 따라 이 계산에서 점수가 높은 급지를 적용했습니다."}</p>
  </div>` : ""}
  <details class="transfer-details transfer-calculation-sources">
    <summary>계산 근거 조항과 쪽수</summary>
    ${references(catalog, sourceItems)}
  </details>`;
}

export function mountTransferCalculator(scope, catalog) {
  const form = scope.querySelector("[data-transfer-calculator]");
  if (!form) return;
  const rule = catalog.transfers.localRules.find(item => item.id === form.dataset.transferCalculator);
  const { job, school, years, months, days, previous } = form.elements;
  const historyChoice = form.querySelector("[data-calculator-history]");
  const output = scope.querySelector("[data-calculator-output]");
  const title = scope.querySelector("#transfer-calculator-result-title");
  let schools = transferCalculatorSchools(rule, job.value);
  let hasResult = false;

  form.addEventListener("change", event => {
    if (event.target === job) {
      const selected = school.value;
      schools = transferCalculatorSchools(rule, job.value);
      school.innerHTML = calculatorSchoolOptions(schools, selected);
    }
    if (event.target === job || event.target === school) {
      const hasHistory = Boolean(schools.find(item => item.id === school.value)?.previousGrade);
      historyChoice.hidden = !hasHistory;
      previous.disabled = !hasHistory;
      previous.checked = false;
    }
  });
  form.addEventListener("input", () => {
    years.setCustomValidity("");
    if (hasResult) {
      output.innerHTML = "<p>입력이 바뀌었습니다. 전보 점수를 다시 계산해 주세요.</p>";
      hasResult = false;
    }
  });
  form.addEventListener("submit", event => {
    event.preventDefault();
    const result = calculateTransferScore(rule, {
      jobId:job.value, schoolId:school.value, years:Number(years.value), months:Number(months.value),
      days:Number(days.value), includePrevious:!previous.disabled && previous.checked,
    });
    if (!result) {
      years.setCustomValidity("인정 근무기간을 년, 개월 또는 일로 입력하세요.");
      years.reportValidity();
      return;
    }
    output.innerHTML = calculatorResult(catalog, rule, result);
    hasResult = true;
    title.focus({preventScroll:true});
    title.scrollIntoView({block:"nearest"});
  });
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
        <p class="compact">${time(rule.from)} 시행${source.noticeNo ? ` · ${e(source.noticeNo)}` : ""}</p>
        <p>${e(rule.summary)}</p>
      </div>
      <div class="actions">
        ${rule.calculator ? `<a class="button primary" href="${calculatorRoute(rule.id,{job:transferCalculatorJobs.find(item => item.profileId === profile.id)?.id})}">전보 점수 계산기</a>` : ""}
        <a class="button" href="${transferRoute("schools",{set:rule.id})}">${e(rule.district)} 관내 학교 급지 검색</a>
      </div>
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
  return `<section class="stack" aria-labelledby="transfer-moves-title">
    <div class="transfer-summary">
      <h2 class="section-heading" id="transfer-moves-title">전보·교류 기준과 서식</h2>
      <a class="button" href="#/regions">전국 교육청 공식 자료</a>
    </div>
    ${localRules.map(item => `<div class="panel transfer-summary">
      <div class="stack"><h3>${e(item.year)}학년도 ${e(item.district)} 관내 전보</h3>
        <p class="compact">학교별 관내 급지, 직종별 월배점과 근속상한연한 · ${time(item.from)} 시행</p></div>
      <div class="actions">
        <a class="button primary" href="${transferRoute("moves",{local:item.id})}">${e(item.district)} 관내 전보 기준 보기</a>
        ${item.calculator ? `<a class="button" href="${calculatorRoute(item.id)}">전보 점수 계산기</a>` : ""}
      </div>
    </div>`).join("")}
    <div class="two-column">
      ${catalog.transfers.briefs.map(item => `<article class="information-card" id="transfer-${e(item.id)}" tabindex="-1"${selected === item.id ? " data-transfer-item" : ""}>
        <p class="compact">${e(item.scope)}</p>
        <h3>${e(item.title)}</h3>
        <p>${e(item.body)}</p>
        ${item.details?.length ? `<ul class="transfer-list">${item.details.map(detail => `<li>${e(detail)}</li>`).join("")}</ul>` : ""}
        ${references(catalog, item.references)}
      </article>`).join("")}
    </div>
  </section>`;
}

export function transferPage(catalog, archive, status, tab, params, today) {
  let content;
  switch (tab) {
    case "schools": content = schoolsPage(catalog, archive, status, params, today); break;
    case "rural": content = ruralPage(catalog); break;
    case "islands": content = islandsPage(catalog); break;
    case "moves": content = movesPage(catalog, params, today); break;
    case "calculator": content = calculatorPage(catalog, params, today); break;
    default: content = gradePage(catalog, params, today);
  }
  return `<div class="shell subpage transfer-page">
    ${heading("교원 인사이동", "전보에 쓰는 인사 급지와 승진에 쓰는 농어촌·도서벽지 가산점, 학교별 지정 근거를 찾아보세요.")}
    <div class="stack">
      <nav class="chips transfer-tabs" aria-label="교원 인사이동 자료 유형">
        ${Object.entries(transferTabs).map(([key, label]) => `<a class="chip" href="${transferRoute(key)}"${tab === key ? ' aria-current="page"' : ""}>${e(label)}</a>`).join("")}
      </nav>
      ${content}
    </div>
  </div>`;
}

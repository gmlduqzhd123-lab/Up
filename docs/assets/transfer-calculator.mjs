import { normalizeSearch, ruleState } from "./model.mjs";
import {
  calculateTransferPeriod, calculateTransferScore, transferCalculatorJobs, transferCalculatorSchools,
} from "./transfer-model.mjs";
import { options, references, time, transferRoute } from "./transfer-ui.mjs";
import { e, ruleBadge } from "./views.mjs";

const formatter = new Intl.NumberFormat("ko-KR", {maximumFractionDigits:3});
const number = value => formatter.format(value);

function edition(rule, today) {
  return `<div class="rule-tags">${ruleBadge(ruleState(rule,today))}
    <p class="compact">${e(rule.district)} 관내 · ${e(rule.year)}학년도 · ${time(rule.from)} 시행</p></div>`;
}

function schoolOptions(schools, selected = "") {
  return options([["",schools.length ? "근무 학교 선택" : "일치하는 학교 없음"],
    ...schools.map(school => [school.id,school.label])], selected);
}

function dateInput(id, name, label, value = "") {
  return `<div class="form-field"><label for="${id}">${label}</label>
    <input type="date" id="${id}" name="${name}" value="${e(value)}" required></div>`;
}

function exclusionRow(id, {from = "", to = ""} = {}) {
  return `<div class="transfer-exclusion">
    ${dateInput(`transfer-exclude-from-${id}`, "excludeFrom", "제외 시작일", from)}
    ${dateInput(`transfer-exclude-to-${id}`, "excludeTo", "제외 마지막 날", to)}
    <button class="button" type="button" data-exclusion="remove" aria-label="제외 기간 ${id} 삭제">삭제</button>
  </div>`;
}

export function calculatorPage(catalog, params, today) {
  const rules = catalog.transfers.localRules.filter(rule => rule.calculator);
  const rule = rules.find(item => item.id === params.get("local")) ?? rules[0];
  if (!rule) return '<p class="panel">계산할 수 있는 관내 전보 기준이 없습니다.</p>';
  const job = transferCalculatorJobs.find(item => item.id === params.get("job")) ?? transferCalculatorJobs[0];
  const schools = transferCalculatorSchools(rule, job.id);
  const source = catalog.sourceById.get(rule.sourceId);
  return `<section class="stack" aria-labelledby="transfer-calculator-title">
    <div class="transfer-calculator-heading">
      <h2 class="section-heading" id="transfer-calculator-title" tabindex="-1">${e(rule.district)} 관내 전보 점수 계산기</h2>
      ${edition(rule,today)}
    </div>
    <div class="two-column transfer-calculator-layout">
      <form class="panel stack transfer-calculator-form" data-transfer-calculator="${e(rule.id)}" aria-label="여수 관내 전보 점수 입력">
        <div class="form-field"><label for="transfer-calculator-job">직종</label>
          <select id="transfer-calculator-job" name="job" required>
            ${options(transferCalculatorJobs.map(item => [item.id,item.label]), job.id)}
          </select>
        </div>
        <div class="transfer-school-fields">
          <div class="form-field"><label for="transfer-school-filter">학교명 검색</label>
            <input type="search" id="transfer-school-filter" name="schoolQuery" autocomplete="off" maxlength="80" placeholder="예: 한려"></div>
          <div class="form-field"><label for="transfer-calculator-school">근무 학교</label>
            <select id="transfer-calculator-school" name="school" aria-describedby="transfer-school-matches" required>
              ${schoolOptions(schools,params.get("school") ?? "")}
            </select></div>
          <p class="compact" id="transfer-school-matches" role="status" hidden></p>
        </div>
        <fieldset>
          <legend>인정 근무기간</legend>
          <div class="transfer-period-modes">
            <label><input type="radio" name="periodMode" value="manual" checked> 기간 직접 입력</label>
            <label><input type="radio" name="periodMode" value="dates"> 날짜로 계산</label>
          </div>
          <fieldset data-period-mode="manual" aria-label="기간 직접 입력" aria-describedby="transfer-calculator-period-help">
            <div class="transfer-duration">
              <div class="form-field"><label for="transfer-calculator-years">년</label>
                <input id="transfer-calculator-years" name="years" type="number" inputmode="numeric" min="0" step="1" placeholder="0"></div>
              <div class="form-field"><label for="transfer-calculator-months">개월</label>
                <input id="transfer-calculator-months" name="months" type="number" inputmode="numeric" min="0" max="11" step="1" placeholder="0"></div>
              <div class="form-field"><label for="transfer-calculator-days">남은 일</label>
                <input id="transfer-calculator-days" name="days" type="number" inputmode="numeric" min="0" max="30" step="1" placeholder="0"></div>
            </div>
            <p class="compact" id="transfer-calculator-period-help">직접 입력할 때는 확인한 제외 기간을 빼세요. 남은 날이 ${rule.calculator.roundingDays}일 이상이면 1개월을 더합니다.</p>
            <div class="stack transfer-history-choice" data-calculator-history hidden>
              <label class="check-row"><input type="checkbox" name="previous" aria-describedby="transfer-calculator-history-help" disabled>
                <span>급지 개정 전후에 모두 근무했어요</span></label>
              <p class="compact" id="transfer-calculator-history-help">${time(rule.from)} 전후 같은 학교에서 계속 근무했다면 선택하세요.</p>
            </div>
          </fieldset>
          <fieldset class="stack" data-period-mode="dates" aria-label="날짜로 계산" aria-describedby="transfer-date-help" hidden disabled>
            <div class="transfer-date-fields">
              ${dateInput("transfer-start-date", "start", "근무 시작일")}
              ${dateInput("transfer-end-date", "end", "평정 기준일")}
            </div>
            <p class="compact" id="transfer-date-help">시작일과 기준일을 모두 포함합니다. 확인받은 제외 기간만 추가하세요.</p>
            <div class="stack" data-exclusion-list></div>
            <div><button type="button" class="button" data-exclusion="add">제외 기간 추가</button></div>
          </fieldset>
        </fieldset>
        <details class="transfer-details" data-calculator-bonus>
          <summary>확인한 가산점 입력 <span class="compact">(선택)</span></summary>
          <div class="form-field">
            <label for="transfer-bonus">가산점 합계 (점)</label>
            <input type="number" id="transfer-bonus" name="bonus" inputmode="decimal" min="0" max="${rule.calculator.bonusLimit}" step="0.001" aria-describedby="transfer-bonus-help">
            <p class="compact" id="transfer-bonus-help">제13조 제6항에서 인정받은 점수를 합산해 입력합니다. 상한은 ${rule.calculator.bonusLimit}점입니다.</p>
          </div>
        </details>
        <p class="note" data-calculator-error role="alert" hidden></p>
        <button class="button primary" type="submit">전보 점수 계산</button>
      </form>
      <section class="panel stack score-card transfer-calculator-result" aria-labelledby="transfer-calculator-result-title">
        <h3 id="transfer-calculator-result-title" tabindex="-1">계산 결과</h3>
        <div class="stack" data-calculator-output><p>근무 학교와 기간을 입력하면 적용 급지와 산식이 표시됩니다.</p></div>
        <div><a class="button" data-calculator-basis href="${transferRoute("moves",{local:rule.id})}">관내 전보 기준 보기</a></div>
      </section>
    </div>
    <details class="panel transfer-details">
      <summary>근무기간과 가산점 예외</summary>
      <div class="stack">
        <ul class="transfer-list">
          <li>초빙·파견·휴직·타 시·도 교환·늘봄전담실장 근무가 6개월 이상이면 제외 기간을 빼고 전후 기간을 합산합니다. 영양교사의 파견기간은 합산합니다.</li>
          <li>날짜로 계산할 때 제외 기간이 겹치면 한 번만 뺍니다. 남은 근무 구간의 달력 월수와 일수를 각각 더하고, 합산한 남은 날은 30일당 1개월로 모은 뒤 15일 기준을 적용합니다.</li>
          <li>급지 개정 전후 비교에는 이 화면의 학년도 배점표를 적용합니다. 본교와 분교장을 오가거나 정원 조정으로 학교가 바뀐 경우에는 근속 합산 기준을 확인하세요.</li>
          <li>수석교사·기초학력전담교사는 별도 전보 계획을 따릅니다. 순회학급과 일부 교육센터 근무는 가산점이나 지역점 특례를 확인하세요.</li>
        </ul>
        <p class="compact">${e(source.title)} · 공고 ${e(source.noticeNo)} · 제10조, 제11조, 제12조, 제13조, 제23조</p>
      </div>
    </details>
  </section>`;
}

function calculatorResult(catalog, rule, today, result, dates, hasBonus) {
  const {school, job, profile, applied, current, previous, years, months, days, extraMonth, recognizedMonths} = result;
  const duration = [years && `${years}년`, months && `${months}개월`, days && `${days}일`].filter(Boolean).join(" ");
  const reference = item => ({
    sourceId:rule.sourceId, page:item.page, label:`${item.label} · PDF ${item.page}쪽(인쇄 ${item.printedPage}쪽)`,
  });
  const sourceItems = [
    reference(school.reference),
    reference({...rule.calculator.durationReference, label:"제11조 제2항·제13조 제1–2항"}),
    reference({...rule.calculator.durationReference, label:"제12조 제1항"}),
    reference({...rule.pointReference, label:profile.pointLabel}),
    reference({...rule.calculator.bonusReference, label:"제13조 제6항"}),
  ];
  if (previous) sourceItems.push(reference(school.previousReference),
    reference({...rule.calculator.historyReference, label:"제10조 제2항"}));
  const minimum = rule.calculator.minimumDays;
  return `${edition(rule,today)}
  <div class="stack transfer-score-lead">
    <div class="rule-tags"><span class="status outline" data-calculator-grade>적용 ${e(applied.grade)}급지</span>
      <p class="compact">${e(school.label)} · ${e(job.label)}</p></div>
    <p class="compact">${hasBonus ? "가산점 포함 예상 점수" : "예상 기본점수"}</p>
    <p class="score-big" data-calculator-score>${number(result.total)}<span>점</span></p>
  </div>
  <dl class="score-detail transfer-calculation-lines">
    <dt>경력점 <small>월 ${e(applied.careerRate)}점 × ${applied.appliedMonths}개월</small></dt>
    <dd data-calculator-career>${number(applied.career)}점</dd>
    <dt>지역점 <small>월 ${e(applied.regionalRate)}점 × ${applied.appliedMonths}개월</small></dt>
    <dd data-calculator-regional>${number(applied.regional)}점</dd>
    ${hasBonus ? `<dt>기본점수</dt><dd>${number(applied.total)}점</dd>
    <dt>확인한 가산점</dt><dd data-calculator-bonus-score>+ ${number(result.bonus)}점</dd>` : ""}
  </dl>
  ${hasBonus ? "" : '<p class="compact">기본점수는 경력점과 지역점의 합계입니다. 확인한 가산점은 별도로 입력할 수 있습니다.</p>'}
  ${dates ? `<p class="compact">${time(dates.start)}부터 ${time(dates.end)}까지 · 제외 ${number(dates.excludedDays)}일 · 인정 ${number(dates.actualDays)}일</p>` : ""}
  <p class="compact">${e(duration)} → ${number(recognizedMonths)}개월 인정${days ? ` (남은 ${days}일 ${extraMonth ? "1개월 환산" : "미산입"})` : ""}${recognizedMonths > applied.maxMonths ? ` · ${applied.maxMonths}개월 상한 적용` : ""}</p>
  <div class="transfer-eligibility">
    <p><strong>정기전보 기본 요건</strong> · 현임교 ${minimum}일 이상</p>
    <p class="compact">${dates
      ? `입력 기간 기준 ${minimum}일 ${dates.actualDays >= minimum ? "요건 충족" : "미만"}`
      : "날짜로 계산하면 환산 전 인정 일수를 이 요건과 대조할 수 있습니다."} · 제12조 제1항</p>
  </div>
  <p class="compact">경력점 상한 ${rule.calculator.careerLimit}점 · 지역점 상한 ${e(profile.regionalLimit)}점</p>
  ${previous ? `<div class="transfer-grade-comparison">
    <p><strong>개정 전후 급지 비교</strong></p>
    <p class="compact">개정 전 ${e(previous.grade)}급지 ${number(previous.total)}점 · 개정 후 ${e(current.grade)}급지 ${number(current.total)}점</p>
    <p class="compact">${previous.total === current.total ? "점수가 같아 개정 후 급지로 표시합니다." : "제10조 제2항에 따라 이 계산에서 점수가 높은 급지를 적용했습니다."}</p>
  </div>` : ""}
  <details class="transfer-details transfer-calculation-sources">
    <summary>계산 근거 조항과 쪽수</summary>
    ${references(catalog, sourceItems)}
  </details>`;
}

export function mountTransferCalculator(scope, catalog, today, draft, save) {
  const form = scope.querySelector("[data-transfer-calculator]");
  if (!form) return false;
  const rule = catalog.transfers.localRules.find(item => item.id === form.dataset.transferCalculator);
  const {job, school, schoolQuery, periodMode, years, months, days, start, end, previous, bonus} = form.elements;
  const historyChoice = form.querySelector("[data-calculator-history]");
  const matches = form.querySelector("#transfer-school-matches");
  const exclusionList = form.querySelector("[data-exclusion-list]");
  const bonusDetails = form.querySelector("[data-calculator-bonus]");
  const error = form.querySelector("[data-calculator-error]");
  const output = scope.querySelector("[data-calculator-output]");
  const title = scope.querySelector("#transfer-calculator-result-title");
  let rowId = 0;
  let hasResult = false;

  function updatePeriods() {
    for (const fields of form.querySelectorAll("[data-period-mode]")) {
      fields.hidden = fields.disabled = fields.dataset.periodMode !== periodMode.value;
    }
  }

  function updateSchools() {
    const term = normalizeSearch(schoolQuery.value).replace(/초등학교|분교장|분교|초$/gu, "");
    const schools = transferCalculatorSchools(rule, job.value).filter(item =>
      !term || [item.id, item.label].some(name => normalizeSearch(name).includes(term)));
    school.innerHTML = schoolOptions(schools, school.value);
    matches.hidden = !term;
    matches.textContent = schools.length ? `학교 ${schools.length}개` : "일치하는 학교가 없습니다.";
    updateHistory(schools);
  }

  function updateHistory(schools = transferCalculatorSchools(rule, job.value)) {
    const selected = schools.find(item => item.id === school.value);
    historyChoice.hidden = previous.disabled = !selected?.previousGrade;
    if (previous.disabled) previous.checked = false;
  }

  function exclusions() {
    return [...exclusionList.children].map(row => ({
      from:row.querySelector('[name="excludeFrom"]').value, to:row.querySelector('[name="excludeTo"]').value,
    }));
  }

  function remember() {
    if (!form.isConnected) return;
    save({
      job:job.value, school:school.value, schoolQuery:schoolQuery.value, mode:periodMode.value,
      years:years.value, months:months.value, days:days.value, start:start.value, end:end.value,
      previous:previous.checked, bonus:bonus.value, bonusOpen:bonusDetails.open, exclusions:exclusions(), calculated:hasResult,
      sourcesOpen:output.querySelector("details")?.open ?? false,
    });
  }

  function invalidate() {
    years.setCustomValidity("");
    error.hidden = true;
    if (hasResult) {
      output.innerHTML = "<p>입력이 바뀌었습니다. 전보 점수를 다시 계산해 주세요.</p>";
      hasResult = false;
    }
  }

  function calculate(focus) {
    const dates = periodMode.value === "dates"
      ? calculateTransferPeriod({start:start.value, end:end.value, exclusions:exclusions(), changeOn:rule.from})
      : null;
    if (dates?.error) {
      error.textContent = dates.error;
      error.hidden = false;
      return false;
    }
    const period = dates ?? {years:Number(years.value), months:Number(months.value), days:Number(days.value)};
    const result = calculateTransferScore(rule, {
      ...period, jobId:job.value, schoolId:school.value, includePrevious:dates?.includePrevious ?? previous.checked,
      bonus:Number(bonus.value),
    });
    if (!result) {
      years.setCustomValidity("인정 근무기간을 년, 개월 또는 일로 입력하세요.");
      if (focus) years.reportValidity();
      return false;
    }
    output.innerHTML = calculatorResult(catalog, rule, today, result, dates, bonus.value !== "");
    hasResult = true;
    if (focus) {
      title.focus({preventScroll:true});
      title.scrollIntoView({block:"nearest"});
    }
    return true;
  }

  if (draft) {
    job.value = draft.job;
    schoolQuery.value = draft.schoolQuery;
    updateSchools();
    school.value = draft.school;
    periodMode.value = draft.mode;
    years.value = draft.years;
    months.value = draft.months;
    days.value = draft.days;
    start.value = draft.start;
    end.value = draft.end;
    bonus.value = draft.bonus;
    bonusDetails.open = draft.bonusOpen;
    exclusionList.innerHTML = draft.exclusions.map(row => exclusionRow(++rowId, row)).join("");
  }
  updateHistory();
  updatePeriods();
  previous.checked = !previous.disabled && Boolean(draft?.previous);
  if (draft?.calculated && calculate(false)) output.querySelector("details").open = draft.sourcesOpen;

  form.addEventListener("input", event => {
    if (event.target === job || event.target === school) previous.checked = false;
    if (event.target === job || event.target === schoolQuery) updateSchools();
    if (event.target === school) updateHistory();
    if (event.target.name === "periodMode") updatePeriods();
    invalidate();
    remember();
  });
  schoolQuery.addEventListener("keydown", event => {
    if (event.key !== "Enter" || event.isComposing) return;
    event.preventDefault();
    school.focus();
  });
  form.addEventListener("click", event => {
    const action = event.target.closest("[data-exclusion]");
    if (!action) return;
    if (action.dataset.exclusion === "add") {
      exclusionList.insertAdjacentHTML("beforeend", exclusionRow(++rowId));
      exclusionList.lastElementChild.querySelector("input").focus();
    } else {
      action.closest(".transfer-exclusion").remove();
      form.querySelector('[data-exclusion="add"]').focus();
    }
    invalidate();
    remember();
  });
  form.addEventListener("invalid", event => {
    if (event.target === bonus) bonusDetails.open = true;
  }, true);
  bonusDetails.addEventListener("toggle", remember);
  output.addEventListener("toggle", remember, true);
  form.addEventListener("submit", event => {
    event.preventDefault();
    calculate(true);
    remember();
  });
  return hasResult;
}

import { calculateYeosuTenure } from "./transfer-model.mjs";
import { references, time, transferRoute } from "./transfer-ui.mjs";
import { e, sharePageControl } from "./views.mjs";

function tenureRow(index) {
  return `<fieldset class="transfer-tenure-row" data-tenure-row>
    <legend>근무기간 ${index}</legend>
    <div class="form-field"><label for="tenure-school-${index}">근무 학교 (선택)</label>
      <input type="text" id="tenure-school-${index}" name="school" maxlength="60" autocomplete="off"></div>
    <div class="form-field"><label for="tenure-from-${index}">근무 시작일</label>
      <input type="date" id="tenure-from-${index}" name="from" required></div>
    <div class="form-field"><label for="tenure-to-${index}">근무 종료일</label>
      <input type="date" id="tenure-to-${index}" name="to" required></div>
    <button class="button" type="button" data-tenure-action="remove" aria-label="근무기간 ${index} 삭제"${index === 1 ? " disabled" : ""}>삭제</button>
  </fieldset>`;
}

export function yeosuTenurePage(catalog) {
  const scope = {local:"yeosu-2027"};
  return `<section class="stack" aria-labelledby="transfer-tenure-title">
    <div class="transfer-calculator-heading">
      <h2 class="section-heading" id="transfer-tenure-title">여수시 근속기간 계산</h2>
      <p class="compact">2027년 3월 1일자 여수 관내 전보 · 교사 서식 5</p>
    </div>
    <form class="panel stack transfer-tenure-form" data-transfer-tenure aria-label="여수시 근속기간 입력" aria-describedby="tenure-help" novalidate>
      <p id="tenure-help">근속이 인정되는 구간을 학교별로 입력하세요. 제외되는 날을 사이에 두고 기간을 나누어 입력할 수 있습니다. 시작일과 종료일을 모두 포함합니다.</p>
      <details class="transfer-details">
        <summary>서식 5에 입력할 근속 구간 확인</summary>
        <ul class="transfer-list">
          <li>연속 6개월 이상 휴직, 파견, 초빙 등은 해당 경력 제외 기준을 확인합니다. 영양교사 파견 등 별도 인정 요건은 관내 인사관리기준을 적용합니다.</li>
          <li>법정도서 2년, 벽지 3년, 교육장 지정학교 4년 이상 근무하면 여수시 근속을 새로 산정합니다. 기준에 못 미친 기간은 근속에서 제외합니다. 해당 근무가 이어진 경우 합산 요건을 확인하세요.</li>
          <li>교육장 지정학교 경력은 2008년 3월 1일자로 지정된 학교에서 2027년 2월 28일까지 근무한 경력이 인정 대상입니다.</li>
          <li>서식 5는 구간별 계산월수와 계산일수를 합산해 30일을 1개월로, 12개월을 1년으로 환산합니다.</li>
        </ul>
      </details>
      <div class="stack" data-tenure-rows>${tenureRow(1)}</div>
      <div class="actions">
        <button class="button" type="button" data-tenure-action="add">근무기간 추가</button>
        <button class="button primary" type="submit">근속기간 계산</button>
      </div>
      <p class="warning" id="transfer-tenure-error" data-tenure-error role="alert" hidden></p>
    </form>
    <div class="panel stack" data-tenure-result role="status" hidden></div>
    <div class="actions">
      <a class="button" href="${transferRoute("calculator",scope)}">여수 전보 점수 계산기</a>
      <a class="button" href="${transferRoute("forms",scope)}">여수 전보 서식 1~5</a>
    </div>
    ${references(catalog,[
      {sourceId:"move-yeosu27-tenure",label:"제공 여수시 근속기간 서식 5 · 근속일수 계산기"},
      {sourceId:"move-yeosu27",page:12,label:"여수 인사관리기준 PDF 12쪽 · 경력 계산"},
      {sourceId:"move-jne27-pdf",page:22,label:"전남 인사관리기준 제34조 · 여수시 근속 산정"},
      {sourceId:"move-yeosu27",page:34,label:"여수 법정도서·벽지 및 교육장 지정학교"},
    ])}
    ${sharePageControl()}
  </section>`;
}

export function mountYeosuTenure(form) {
  const list = form.querySelector("[data-tenure-rows]");
  const error = form.querySelector("[data-tenure-error]");
  const result = form.parentElement.querySelector("[data-tenure-result]");
  let index = 1;
  const clearOutput = () => {
    form.querySelector("[aria-invalid]")?.removeAttribute("aria-invalid");
    form.querySelector('[aria-describedby="transfer-tenure-error"]')?.removeAttribute("aria-describedby");
    error.hidden = true;
    result.hidden = true;
  };
  form.addEventListener("input", clearOutput);
  form.addEventListener("click", event => {
    const control = event.target.closest("[data-tenure-action]");
    if (!control) return;
    clearOutput();
    if (control.dataset.tenureAction === "add") {
      list.insertAdjacentHTML("beforeend",tenureRow(++index));
      list.lastElementChild.querySelector("input").focus();
    } else {
      control.closest("[data-tenure-row]").remove();
      form.querySelector('[data-tenure-action="add"]').focus();
    }
  });
  form.addEventListener("submit", event => {
    event.preventDefault();
    clearOutput();
    const fields = [...list.querySelectorAll("[data-tenure-row]")];
    const outcome = calculateYeosuTenure(fields.map(row=>({
      name:row.querySelector('[name="school"]').value.trim(),
      from:row.querySelector('[name="from"]').value,
      to:row.querySelector('[name="to"]').value,
    })));
    if (outcome.error) {
      const invalid = fields[outcome.index]?.querySelector(`[name="${outcome.field}"]`);
      error.textContent = outcome.error;
      error.hidden = false;
      invalid?.setAttribute("aria-invalid","true");
      invalid?.setAttribute("aria-describedby",error.id);
      invalid?.focus();
      return;
    }
    result.innerHTML = `<h3 tabindex="-1">예상 여수시 근속기간</h3>
      <p><strong class="transfer-tenure-total">${outcome.years}년 ${outcome.months}개월 ${outcome.days}일</strong></p>
      <p class="compact">구간별 합계 ${outcome.monthsBeforeCarry}개월 + ${outcome.daysBeforeCarry}일 · 남은 일수 30일마다 1개월로 환산</p>
      <ul class="transfer-list">${outcome.rows.map(row=>`<li>${row.name ? `${e(row.name)} · ` : ""}${time(row.from)}~${time(row.to)} · ${row.months}개월 ${row.days}일</li>`).join("")}</ul>`;
    result.hidden = false;
    result.querySelector("h3").focus();
  });
}

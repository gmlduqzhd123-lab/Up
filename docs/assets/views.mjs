import { appliesOn, dayBefore, displayDate, makeRoute, normalizeSearch, practiceModes, practiceResult, ruleState, search, shorterQuestion, videoCollections, videoFilter, videoResults, videoTopics } from "./model.mjs";

const escapes = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const e = value => String(value ?? "").replace(/[&<>"']/g, char => escapes[char]);
export const route = (path, params) => e(makeRoute(path, params));
const icon = type => `<span class="ui-icon" data-icon="${type}" aria-hidden="true"></span>`;
const source = entry => entry.url
  ? `<a href="${e(entry.url)}" target="_blank" rel="noopener noreferrer">${e(entry.title)}<span class="sr-only"> (새 탭)</span></a>`
  : e(entry.title);

export const searchTypes = { all: "전체", guide: "길잡이", term: "용어", region: "지역", rule: "지역 상세 기준", professional: "교육전문직", transfer:"교원 인사이동" };

export function sharePageControl() {
  return `<div class="page-share">
    <button type="button" class="button" data-action="share-page">이 페이지 링크 복사</button>
    <p class="compact" data-share-status role="status"></p>
    <div class="form-field" data-share-fallback hidden><label for="page-share-url">현재 페이지 주소</label>
      <input id="page-share-url" type="url" readonly></div>
  </div>`;
}

function sourceLinks(sourceIds, catalog) {
  return `<div class="source-links" aria-label="관련 공식 근거">
    ${sourceIds.map(id => source(catalog.sourceById.get(id))).join("")}
  </div>`;
}

export function heading(title, description, parent) {
  return `<header class="page-heading">
    ${parent ? `<nav class="breadcrumb" aria-label="현재 위치"><a href="${e(parent.href)}">${e(parent.label)}</a><span aria-hidden="true">/</span><span>${e(title)}</span></nav>` : ""}
    <h1 tabindex="-1" data-page-title>${e(title)}</h1>
    ${description ? `<p>${e(description)}</p>` : ""}
  </header>`;
}

function searchForm({query = "", type = "all", view = ""} = {}) {
  return `<form data-form="search" class="search-page-form" aria-label="승진 통합검색">
    <label for="search-query"${view ? "" : ' class="sr-only"'}>자료·학교·영상 검색</label>
    <div class="search-form">
      <div class="search-field">
        ${icon("search")}
        <input id="search-query" type="search" name="q" value="${e(query)}" maxlength="80" autocomplete="off" enterkeyhint="search"
          placeholder="${view === "schools" ? "예: 여수한려초 몇 급지?" : "학교명, 자격연수, 장학사"}">
      </div>
      <button class="button primary" type="submit">검색</button>
    </div>
    ${view === "documents" ? `<div class="form-field search-options"><label for="search-type">자료 유형</label>
      <select id="search-type" name="type" data-search-filter>
        ${Object.entries(searchTypes).map(([key, label]) => `<option value="${key}"${type === key ? " selected" : ""}>${e(label)}</option>`).join("")}
      </select></div>` : ""}
    ${view === "videos" || view === "schools" ? `<input type="hidden" name="view" value="${view}"><input type="hidden" name="type" value="${e(type)}">` : ""}
  </form>`;
}

export function home(catalog) {
  const paths = [
    { title:"교감·교장 준비", body:"자격연수부터 승진임용까지", href:"#/guide", icon:"book" },
    { title:"내 교육청 기준", body:`${catalog.regions.length}개 권역의 공식 자료`, href:"#/regions", icon:"pin" },
    { title:"장학사·장학관 전직", body:"법정 자격과 지역별 전형", href:"#/professional", icon:"briefcase" },
    { title:"교원 인사이동", body:"인사 급지와 학교 지정 현황", href:"#/transfers", icon:"transfer" },
  ];
  const asOf = "2027-03-01";
  const regions = ["jeonnam", "gwangju"].map(id => catalog.regionById.get(id));
  return `<div class="shell home">
    <section class="hero" aria-labelledby="home-title">
      <div class="hero-copy">
        <h1 id="home-title" tabindex="-1" data-page-title>초등교사 승진과 <span>교육전문직 전직</span></h1>
        <p class="hero-summary">국공립 초등교사를 위한 승진 절차와 교육청별 기준, 장학사·장학관 전직 요건을 확인하세요.</p>
        ${searchForm()}
        <nav class="hero-quick" aria-label="학교 급지와 전보 점수 바로가기">
          <a href="#/transfers/schools">학교 급지 찾기</a>
          <a href="#/transfers/calculator">여수 전보 점수 계산</a>
        </nav>
      </div>
      <aside class="hero-regions" aria-labelledby="home-region-title">
        <h2 id="home-region-title">2027학년도 지역 기준</h2>
        ${regions.map(region => `<a href="${route(`regions/${region.id}`, {asOf})}" aria-label="${e(region.name)} 2027학년도 기준">
          <span><strong>${e(region.name)}</strong><time datetime="${asOf}">${e(displayDate(asOf))} 기준</time></span>
          ${icon("arrow-up-right")}
        </a>`).join("")}
        <a class="hero-compare" href="#/regions/compare"><strong>전남·광주 기준 비교</strong>${icon("arrow-up-right")}</a>
      </aside>
    </section>
    <nav class="home-cards" aria-label="주요 바로가기">
      ${paths.map(path => `<a class="home-card" href="${e(path.href)}" aria-labelledby="home-${path.icon}-title" aria-describedby="home-${path.icon}-description">
        <span class="icon-box">${icon(path.icon)}</span>
        <span><strong id="home-${path.icon}-title">${e(path.title)}</strong><small id="home-${path.icon}-description">${e(path.body)}</small></span>
        ${icon("chevron")}
      </a>`).join("")}
    </nav>
    <nav class="home-resources" aria-label="자주 찾는 자료">
      <a href="#/glossary">승진 용어사전</a>
      <a href="#/practice">가상 점수 체험</a>
      <a href="#/videos">참조영상</a>
    </nav>
  </div>`;
}

function guideBlock(block, catalog, showSourceHeading = false) {
  return `<section class="information-card">
    <h2>${e(block.title)}</h2><p>${e(block.body)}</p>
    ${block.steps ? `<ol class="timeline">
        ${block.steps.map((step, index) => `<li class="timeline-step">
          <span class="step-number" aria-hidden="true">${index + 1}</span>
          <div><h3>${e(step.title)}</h3><p>${e(step.body)}</p></div>
        </li>`).join("")}
      </ol>` : ""}
    ${block.rows ? `<dl class="reference-table">${block.rows.map(([label, value]) => `<div class="reference-row"><dt>${e(label)}</dt><dd>${e(value)}</dd></div>`).join("")}</dl>` : ""}
    ${block.bullets ? `<ul class="bullet-list">${block.bullets.map(item => `<li>${e(item)}</li>`).join("")}</ul>` : ""}
    ${block.note ? `<p class="note">${e(block.note)}</p>` : ""}
    ${showSourceHeading && block.sources.length ? '<h3 class="references-heading">공식 근거</h3>' : ""}
    ${sourceLinks(block.sources, catalog)}
  </section>`;
}

export function guidePage(catalog, guide) {
  return `<div class="shell subpage">
    ${heading(guide.title, guide.summary, {label:"홈",href:"#/"})}
    <div class="guide-layout">
      <nav class="guide-nav" aria-label="승진 길잡이 항목">
        ${catalog.guides.map(item => `<a href="${route(`guide/${item.id}`)}"${item.id === guide.id ? ' aria-current="page"' : ""}>${e(item.label)}</a>`).join("")}
        <a href="#/glossary">용어사전</a>
      </nav>
      <div class="stack">
        ${guide.links?.length ? `<nav class="actions" aria-label="관련 인사 기준">
          ${guide.links.map(link=>`<a class="button" href="${e(link.href)}">${e(link.label)}</a>`).join("")}
        </nav>` : '<a class="standalone-link" href="#/practice">점수 체험하기</a>'}
        ${guide.id === "paths" ? '<a class="standalone-link" href="#/professional">장학사·장학관 전직 길잡이</a>' : ""}
        ${guide.blocks.map(block => guideBlock(block, catalog)).join("")}
      </div>
    </div>
  </div>`;
}

const professionalMaterial = {
  notice: "선발 공고",
  criteria: "인사·전형 기준",
  result: "전형 결과",
  directory: "공식 게시처",
};

function professionalDirectory(catalog, regionId) {
  const selected = catalog.professionalRegions.find(entry => entry.id === regionId);
  const detail = selected ? `<section class="panel stack" aria-labelledby="professional-region-title">
    <h2 class="section-heading" id="professional-region-title">${e(catalog.regionById.get(selected.id).name)} 교육전문직 선발 자료</h2>
    <p>${e(selected.summary)}</p>
    ${selected.sourceIds.map(id => {
      const entry = catalog.sourceById.get(id);
      return `<div class="official-row"><div><div class="official-title">${e(entry.title)}</div><p class="compact">${e(entry.agency)} · ${e(entry.locator)}${entry.publishedOn ? ` · 게시 ${e(displayDate(entry.publishedOn))}` : ""}</p></div>
        <a class="official-link" href="${e(entry.url)}" target="_blank" rel="noopener noreferrer">공식 자료 열기<span class="sr-only"> · ${e(entry.title)} (새 탭)</span></a></div>`;
    }).join("")}
  </section>` : "";
  return `${detail}<section class="stack" aria-labelledby="professional-region-picker">
    <div class="split-heading"><h2 class="section-heading" id="professional-region-picker">권역 선택</h2><p class="compact">${catalog.professionalRegions.length}개 권역</p></div>
    <nav class="region-grid" aria-label="교육전문직 권역 선택">
      ${catalog.professionalRegions.map(entry => `<a class="region-card" href="${route("professional/regions",{region:entry.id})}"${entry.id === regionId ? ' aria-current="page"' : ""}>
        <strong>${e(catalog.regionById.get(entry.id).name)}</strong><span class="status ${entry.status === "notice" ? "" : "outline"}">${e(professionalMaterial[entry.status])}</span>
      </a>`).join("")}
    </nav>
  </section>`;
}

export function professionalPage(catalog, guide, regionId) {
  const landing = guide === catalog.professionalGuides[0];
  const qualifications = guide.id === "qualifications";
  return `<div class="shell subpage${qualifications ? " professional-qualifications" : ""}">
    ${heading(guide.title, guide.summary, landing ? {label:"홈",href:"#/"} : {label:"교육전문직",href:"#/professional"})}
    ${landing ? `<div class="actions professional-actions">
      <a class="button primary" href="#/professional/qualifications">법정 자격 확인</a>
      <a class="button" href="#/professional/regions">지역별 전형 찾기</a>
      <a class="button" href="${route("videos",{collection:"professional"})}">전직 영상 보기</a>
    </div>` : ""}
    <div class="guide-layout">
      <nav class="guide-nav" aria-label="교육전문직 안내 주제">
        ${catalog.professionalGuides.map((entry, index) => `<a href="${index ? route(`professional/${entry.id}`) : "#/professional"}"${entry.id === guide.id ? ' aria-current="page"' : ""}>${e(entry.label)}</a>`).join("")}
      </nav>
      <div class="stack">
        ${guide.id === "regions" ? professionalDirectory(catalog, regionId) : ""}
        ${guide.blocks.map(block => guideBlock(block, catalog, qualifications)).join("")}
        <p class="compact">교육전문직 자료 확인 ${e(displayDate(catalog.professionalReviewedOn))}</p>
      </div>
    </div>
  </div>`;
}

function regionDirectory(entries, selected, selectedDate) {
  return `<section class="stack" aria-labelledby="other-regions">
    <div class="split-heading">
      <h2 id="other-regions">${selected ? "다른 권역 기준" : "전국 권역별 공식 자료"}</h2>
      <p class="compact">${entries.length}개 권역</p>
    </div>
    <div class="region-grid">
      ${entries.map(region => `<a class="region-card" href="${route(`regions/${region.id}`, {asOf:region.coverage === "detailed" ? selectedDate : ""})}"${region.id === selected?.id ? ' aria-current="page"' : ""}>
        <strong>${e(region.name)}</strong><span class="status ${region.coverage === "detailed" ? "" : "outline"}">${region.coverage === "detailed" ? "상세 해설" : "공식 자료"}</span>
      </a>`).join("")}
    </div>
  </section>`;
}

function officialSources(region, catalog, activeRules) {
  const localIds = new Set(region.sourceIds);
  const applicableIds = [...activeRules].sort((a, b) => b.from.localeCompare(a.from)).flatMap(rule => rule.sources);
  const orderedIds = new Set([...applicableIds.filter(id => localIds.has(id)), ...localIds]);
  const rows = Array.from(orderedIds, id => {
    const entry = catalog.sourceById.get(id);
    return `<div class="region-source-row">
      <a href="${e(entry.url)}" target="_blank" rel="noopener noreferrer">${e(entry.title)}<span class="sr-only"> · 공식 원문 열기 (새 탭)</span></a>
      <p class="compact source-date">${entry.publishedOn ? `게시 <time datetime="${e(entry.publishedOn)}">${e(displayDate(entry.publishedOn))}</time> · ` : ""}
        원문 확인 <time datetime="${e(entry.reviewedOn)}">${e(displayDate(entry.reviewedOn))}</time></p>
      <p class="compact">${e(entry.agency)} · ${e(entry.locator)}</p>
    </div>`;
  }).join("");
  if (region.sourceIds.length === 1) return rows;
  return `<details class="region-sources">
    <summary>공식 원문 ${region.sourceIds.length}건</summary>
    <div>${rows}</div>
  </details>`;
}

const ruleStates = {
  current: { label:"현재 시행", css:"" },
  future: { label:"시행 예정", css:"future" },
  past: { label:"종전 기준", css:"outline" },
  verify: { label:"원문 확인 필요", css:"caution" },
};

export function ruleBadge(state) {
  const { label, css } = ruleStates[state];
  return `<span class="status ${css}">${label}</span>`;
}

function regionOverview(region, catalog, chosen, today, activeRules) {
  const guide = catalog.guides.find(item=>item.id === region.guideId);
  const counts = { current:0, future:0, past:0, verify:0 };
  for (const rule of activeRules) counts[ruleState(rule, today)]++;
  return `<section class="panel region-overview" aria-label="${region.coverage === "detailed" ? "조회 기준일과 공식 원문" : "교육청 공식 자료"}">
    ${region.coverage === "detailed" ? `<div class="region-overview-meta">
      <p class="region-query-date"><strong>조회 기준일</strong> <time datetime="${e(chosen)}">${e(displayDate(chosen))}</time></p>
      <p class="compact region-status-date">시행 상태는 오늘(<time datetime="${e(today)}">${e(displayDate(today))}</time>) 기준</p>
      <div class="rule-tags">
        ${Object.entries(ruleStates).map(([key, {label, css}]) => counts[key] ? `<span class="status ${css}">${label} ${counts[key]}건</span>` : "").join("")}
        ${activeRules.length ? "" : '<span class="compact">이 날짜의 상세 해설이 없습니다.</span>'}
      </div>
    </div>` : '<h2 class="region-official-heading">교육청 공식 자료</h2>'}
    ${officialSources(region, catalog, activeRules)}
    ${guide ? `<div class="actions">
      <a class="button primary" href="${route(`guide/${guide.id}`)}">${e(guide.title)} 보기</a>
      <a class="button" href="#/regions/compare">전남·광주 기준 비교</a>
    </div>` : ""}
    ${sharePageControl()}
  </section>`;
}

function ruleCard(rule, catalog, today, context) {
  return `<article class="information-card" id="rule-${e(rule.id)}" tabindex="-1" aria-labelledby="rule-title-${e(rule.id)}"${context ? ' data-selected-rule' : ""}>
    ${context ? `<p class="rule-context"><strong>${e(context.name)}</strong> · 조회 기준일 <time datetime="${e(context.date)}">${e(displayDate(context.date))}</time></p>` : ""}
    <div class="rule-tags">
      ${ruleBadge(ruleState(rule, today))}
      <span class="rule-date">${e(rule.level)} · ${e(rule.basis)}</span>
    </div>
    <h3 id="rule-title-${e(rule.id)}">${e(rule.title)}</h3>
    <p class="rule-date">적용 시작일 <time datetime="${e(rule.from)}">${e(displayDate(rule.from))}</time>${rule.until ? ` · 적용 종료일 ${e(displayDate(dayBefore(rule.until)))}` : ""}</p>
    <p class="rule-value">${e(rule.amount)}</p>
    <p>${e(rule.body)}</p>
    ${rule.condition ? `<p class="note">${e(rule.condition)}</p>` : ""}
    ${sourceLinks(rule.sources, catalog)}
  </article>`;
}

function regionChanges(region, rules, chosen, today) {
  const starts = new Set(rules.map(rule => rule.from));
  const dates = [...new Set(rules.map(rule => rule.until).filter(date => starts.has(date)))].sort();
  if (!dates.length) return "";
  return `<section class="stack" aria-labelledby="region-comparison-title">
    <h2 class="section-heading" id="region-comparison-title">변경 전·후 비교</h2>
    ${dates.map(date => {
      const previous = dayBefore(date);
      const sides = [
        { key:"before", label:"변경 전", date:previous, rules:rules.filter(rule => rule.until === date) },
        { key:"after", label:"변경 후", date, rules:rules.filter(rule => rule.from === date) },
      ];
      const topics = new Map();
      for (const side of sides) {
        for (const rule of side.rules) {
          const key = JSON.stringify([rule.key ?? rule.title, rule.basis]);
          if (!topics.has(key)) topics.set(key, { title:rule.title, basis:rule.basis, before:[], after:[] });
          topics.get(key)[side.key].push(rule);
        }
      }
      return `<details class="panel rule-comparison"${chosen === date || chosen === previous ? " open" : ""}>
        <summary>${e(displayDate(date))} 적용 전·후</summary>
        <nav class="chips change-dates" aria-label="비교 기준일 선택">
          ${sides.map(side => `<a class="chip" href="${route(`regions/${region.id}`, {asOf:side.date})}"${chosen === side.date ? ' aria-current="date"' : ""}>${e(displayDate(side.date))}</a>`).join("")}
        </nav>
        <div class="change-topics">
          ${Array.from(topics.values(), topic => `<article class="change-topic">
            <h3>${e(topic.title)}</h3><p class="compact">${e(topic.basis)}</p>
            <div class="change-columns">
              ${sides.map(side => `<div class="change-side">
                <p class="change-caption"><strong>${side.label}</strong> <time datetime="${e(side.date)}">${e(displayDate(side.date))}</time></p>
                ${topic[side.key].length ? topic[side.key].map(rule => `<div class="change-value">
                  <strong>${e(rule.amount)}</strong>
                  ${ruleBadge(ruleState(rule, today))}
                  <a href="${route(`regions/${region.id}`,{asOf:side.date,rule:rule.id})}">상세 기준<span class="sr-only"> · ${e(rule.title)} ${side.label}</span></a>
                </div>`).join("") : `<p class="compact">${side.key === "before" ? "새 판본에 수록된 항목입니다." : "이전 기준의 적용이 종료된 항목입니다."}</p>`}
              </div>`).join("")}
            </div>
          </article>`).join("")}
        </div>
      </details>`;
    }).join("")}
  </section>`;
}

export function regionsPage(catalog, region, asOf, today, selectedRuleId) {
  const detailed = region?.coverage === "detailed";
  const chosen = detailed && asOf ? asOf : today;
  const regionRules = detailed ? catalog.rules.filter(rule => rule.region === region.id) : [];
  const activeRules = regionRules.filter(rule => appliesOn(rule, chosen));
  return `<div class="shell subpage">
    ${region ? heading(`${region.name} 지역 기준`, region.summary, {label:"지역 기준",href:"#/regions"}) :
      heading("내 지역 기준", "권역을 선택해 교육청의 공식 인사자료를 찾으세요. 전남·광주는 조회 기준일에 따른 상세 해설도 제공합니다.")}
    <div class="stack">
      ${region ? regionOverview(region, catalog, chosen, today, activeRules) : '<div><a class="button" href="#/regions/compare">전남·광주 기준 비교</a></div>'}
      <form class="panel region-filters" data-form="region" aria-label="지역과 조회 기준일 선택">
        <div class="form-field"><label for="region-select">권역</label>
          <select id="region-select" name="region" required>
            <option value=""${region ? "" : " selected"} disabled>권역을 선택하세요</option>
            ${catalog.regions.map(item => `<option value="${e(item.id)}"${item.id === region?.id ? " selected" : ""}>${e(item.name)}${item.coverage === "detailed" ? " (상세)" : ""}</option>`).join("")}
          </select>
        </div>
        <div class="form-field region-date" id="region-date-field"${detailed ? "" : " hidden"}>
          <label for="as-of">조회 기준일</label>
          <input id="as-of" name="asOf" type="date" required min="1900-01-01" max="2100-12-31" value="${e(chosen)}"${detailed ? "" : " disabled"}>
        </div>
        <button class="button primary" type="submit">이 기준 보기</button>
      </form>
      ${detailed ? `${regionChanges(region, regionRules, chosen, today)}
      <section class="stack" aria-labelledby="region-rules">
        <h2 class="section-heading" id="region-rules">선택일에 확인할 기준</h2>
        ${chosen > today ? '<p class="note">미래 날짜입니다. 현재 공개된 판본 가운데 선택일이 적용 기간에 들어가는 기준을 보여줍니다.</p>' : ""}
        ${activeRules.length ? `<div class="two-column">${activeRules.map(rule => ruleCard(rule, catalog, today,
          rule.id === selectedRuleId ? {name:region.name, date:chosen} : null)).join("")}</div>` :
          '<p class="note">해당 연도의 기준은 위쪽 공식 원문에서 확인하세요.</p>'}
      </section>` : ""}
      ${regionDirectory(catalog.regions, region, detailed ? chosen : "")}
    </div>
  </div>`;
}

function searchParameters(params) {
  const query = (params.get("q") ?? "").slice(0, 80).trim();
  const requestedType = params.get("type");
  const type = Object.hasOwn(searchTypes, requestedType) ? requestedType : "all";
  const requestedView = params.get("view");
  const view = query && ["videos", "schools"].includes(requestedView) ? requestedView : "documents";
  return { query, type, view };
}

function searchScopeHref(query,type,view) {
  return route("search",{q:query,type:type === "all" ? "" : type,view:view === "documents" ? "" : view});
}

export function searchAlternatives(params, counts) {
  const { query, type, view } = searchParameters(params);
  if (!query || counts[view] !== 0) return "";
  const links = [["documents","자료"],["schools","학교"],["videos","영상"]]
    .filter(([value]) => value !== view && counts[value] > 0);
  if (!links.length) return "";
  return `<p>다른 유형에서 일치하는 결과를 찾았습니다.</p><div class="actions">
    ${links.map(([value,label])=>`<a class="button" data-route-focus="search-${value}-view" href="${searchScopeHref(query,type,value)}">${label} ${counts[value]}건 보기</a>`).join("")}
  </div>`;
}

const searchExamples = ["근평", "교감 자격연수", "장학사", "학폭 가산점", "전남 가산점", "여수한려초"];

function searchSuggestions(query, view = "") {
  const terms = query ? ["교감 승진", "교감 자격연수", "장학사", "연구학교 가산점"] : searchExamples;
  return terms.filter(term => normalizeSearch(term) !== normalizeSearch(query)).map(term =>
    `<a class="chip" href="${route("search",{q:term,view})}">${e(term)}</a>`).join("");
}

function emptySearch(query, type, view, suggested) {
  const videos = view === "videos";
  const filtered = type !== "all" && !videos;
  return `<div class="panel empty stack">
    <h3>${videos ? "일치하는 영상이 없습니다." : "일치하는 자료를 찾지 못했습니다."}</h3>
    ${suggested ? `<div><a class="button primary" href="${route("search",{q:suggested, type:type === "all" ? "" : type, view:videos ? view : ""})}">‘${e(suggested)}’로 검색</a></div>` : ""}
    ${filtered ? `<a class="standalone-link" href="${route("search",{q:query})}">자료 필터 초기화</a>` : ""}
    <div class="stack">
      <p class="compact">추천 검색어</p>
      <nav class="chips" aria-label="추천 검색어">${searchSuggestions(query, videos ? view : "")}</nav>
    </div>
  </div>`;
}

export function searchVideoContent(catalog, status, params) {
  const { query, type, view } = searchParameters(params);
  const results = status === "ready"
    ? videoResults(normalizeSearch(query) ? catalog.videos : [], query, "", Number.parseInt(params.get("page"), 10))
    : null;
  let panel = "";
  if (view === "videos") {
    const pageHref = number => route("search", { q:query, type:type === "all" ? "" : type, view, page:number > 1 ? number : "" });
    const shorter = !results?.count && shorterQuestion(query);
    const suggested = shorter && catalog && videoResults(catalog.videos, shorter, "", 1).count ? shorter : "";
    panel = results
      ? videoList(results, pageHref, emptySearch(query, type, view, suggested))
      : videoLoadStatus(status);
  }
  return { count:results?.count ?? (status === "error" ? "확인 불가" : "…"), panel };
}

export function searchPage(index, catalog, status, params, school) {
  const { query, type, view } = searchParameters(params);
  const results = search(index, query, type);
  const shorter = !results.length && shorterQuestion(query);
  const suggested = shorter && search(index, shorter, type).length ? shorter : "";
  const video = query ? searchVideoContent(catalog, status, params) : null;
  const scopeHref = tab => searchScopeHref(query,type,tab);
  const schools = `<section class="stack" id="search-school-results" aria-labelledby="integrated-school-title"${school.panel ? "" : " hidden"}>${school.panel}</section>`;
  const alternatives = searchAlternatives(params,{documents:results.length,schools:school.count,videos:video?.count});
  return `<div class="shell subpage">
    ${heading("통합검색", "승진 자료와 학교별 인사 급지, 참조영상을 찾을 수 있어요.")}
    <div class="stack">
      <div class="panel">${searchForm({query,type,view})}</div>
      ${query ? `<nav class="chips result-views" aria-label="검색 결과 유형">
        <a class="chip" id="search-documents-view" data-route-focus="search-documents-view" href="${scopeHref("documents")}"${view === "documents" ? ' aria-current="page"' : ""}>자료 ${results.length}</a>
        <a class="chip" id="search-schools-view" data-route-focus="search-schools-view" href="${scopeHref("schools")}"${view === "schools" ? ' aria-current="page"' : ""}>학교 <span id="search-school-count" aria-live="polite">${school.count}</span></a>
        <a class="chip" id="search-videos-view" data-route-focus="search-videos-view" href="${scopeHref("videos")}"${view === "videos" ? ' aria-current="page"' : ""}>영상 <span id="search-video-count" aria-live="polite">${video.count}</span></a>
      </nav>
      <div class="panel stack search-alternatives" id="search-alternatives" data-documents-count="${results.length}"${alternatives ? "" : " hidden"}>${alternatives}</div>
      ${view === "videos" ? `<section class="stack" aria-labelledby="video-results-title">
        <h2 class="section-heading" id="video-results-title" tabindex="-1">영상 검색 결과</h2>
        ${type !== "all" ? `<div><a class="chip" href="${route("search",{q:query,view,page:params.get("page")})}">자료 필터 해제 · ${e(searchTypes[type])}</a></div>` : ""}
        <div class="stack" id="search-video-results">${video.panel}</div>
      </section>` : view === "schools" ? schools : `${schools}<section class="stack" aria-labelledby="search-results">
        <h2 class="section-heading" id="search-results">자료 검색 결과</h2>
        ${results.length ? results.map(item => `<article class="result-item">
          <div class="result-title"><span class="status outline">${e(searchTypes[item.type])}</span>${item.state ? ruleBadge(item.state) : ""}</div>
          <a href="${e(item.href)}">${e(item.title)}</a><p>${e(item.summary)}</p>
        </article>`).join("") : emptySearch(query, type, view, suggested)}
      </section>`}` : `<nav class="chips" aria-label="검색 예시">
        ${searchSuggestions("")}
        <a class="chip" href="#/glossary">용어사전 열기</a>
      </nav>`}
    </div>
  </div>`;
}

export function glossaryPage(catalog, selected) {
  return `<div class="shell subpage">
    ${heading(selected?.term ?? "승진 용어사전", selected?.summary ?? "교육청 공고와 학교 안내에서 만나는 용어를 쉬운 말로 확인하세요.",
      selected ? {label:"용어사전",href:"#/glossary"} : {label:"승진 길잡이",href:"#/guide"})}
    ${selected ? `<div class="panel stack">
      <a class="standalone-link" href="${route(`guide/${selected.guideId}`)}">관련 절차와 설명 보기</a>
      ${sourceLinks(selected.sources, catalog)}
    </div>` : `<div class="glossary-list">
      ${catalog.glossary.map(term => `<article class="information-card"><h2><a href="${route(`glossary/${term.id}`)}">${e(term.term)}</a></h2><p>${e(term.summary)}</p></article>`).join("")}
    </div>`}
  </div>`;
}

function yearLabel(index) {
  return index === 0 ? "가장 최근 학년도" : `${index + 1}번째 최근 학년도`;
}

export function practiceSelection(selected) {
  const remaining = 3 - selected.length;
  const result = practiceResult("vice", selected);
  return `<strong>선택 ${selected.length}/3</strong>
    <p>${result
      ? `근무성적 <b>${result.weighted.toFixed(3)}점</b><br>가산점 전 합계 <b>${result.subtotal.toFixed(3)}점</b>`
      : remaining > 0 ? `${remaining}개 더 고르면 계산됩니다.` : `선택을 ${-remaining}개 해제하면 계산됩니다.`}</p>`;
}

export function practiceOutput(mode, selected) {
  const config = practiceModes[mode];
  const result = practiceResult(mode, selected);
  return result ? `<h2 class="section-heading">계산 결과</h2>
    <p class="compact">${e(config.scoreTitle)}</p>
    <p class="score-big"><output id="weighted-score">${result.weighted.toFixed(3)}</output><span>점</span></p>
    <dl class="score-detail">
      ${result.rows.map(row => `<dt>${yearLabel(row.index)} · ${row.rating} × ${row.weight}%</dt><dd>${(row.thousandths / 1000).toFixed(3)}점</dd>`).join("")}
      <dt>다른 기본 항목 합계</dt><dd>${config.fixed.reduce((sum, [, n]) => sum + n, 0)}점</dd>
      <dt class="total-row">가산점 전 가상 합계</dt><dd class="total-row"><output id="example-total">${result.subtotal.toFixed(3)}</output>점</dd>
    </dl>` : `<h2 class="section-heading">계산 결과</h2><p>현재 ${selected.length}개를 선택했어요. 학년도 평정점을 3개 선택하면 계산 결과가 표시됩니다.</p>`;
}

export function practicePage(catalog, mode, selected) {
  const config = practiceModes[mode];
  const weights = new Map(practiceResult(mode, selected)?.rows.map(row => [row.index, row.weight]));
  return `<div class="shell subpage">
    ${heading("점수 구조 체험", "가상의 근무성적을 사용해 승진 평정의 기본점과 34%·33%·33% 계산을 살펴봅니다.")}
    <div class="stack">
      <nav class="chips" aria-label="체험할 직위">
        ${Object.entries(practiceModes).map(([key, item]) => `<a class="chip" href="${route(`practice/${key}`)}"${mode === key ? ' aria-current="page"' : ""}>${e(item.title)}</a>`).join("")}
      </nav>
      <details class="panel practice-overview">
        <summary><strong>${config.label} 기본점 ${config.maximum}점</strong><span>항목별 점수</span></summary>
        <ul class="score-overview">
          <li><span>경력평정</span><strong>70점</strong></li>
          <li><span>근무성적</span><strong>100점</strong></li>
          <li><span>연수성적</span><strong>${mode === "vice" ? 27 : 15}점</strong></li>
          <li><span>연구실적</span><strong>${mode === "vice" ? "3점" : "일반 평정 제외"}</strong></li>
        </ul>
      </details>
      <div class="practice-grid">
        <section class="panel stack">
          <h2 class="section-heading">${mode === "vice" ? "학년도 세 개 고르기" : "최근 세 학년도 점수 보기"}</h2>
          <p class="detail-text">${mode === "vice" ? "최근 5개 학년도에서 3개를 고르면" : "최근 세 학년도에"} 최근순으로 34%·33%·33%를 적용합니다.</p>
          ${mode === "vice" ? `<div class="practice-selection" id="practice-selection" role="status" aria-atomic="true">${practiceSelection(selected)}</div>` : ""}
          <fieldset class="checks"><legend class="sr-only">가상 근무성적 선택</legend>
            ${config.years.map((score, index) => `<${mode === "vice" ? "label" : "div"} class="check-row">
              ${mode === "vice" ? `<input type="checkbox" data-practice-index="${index}"${selected.includes(index) ? " checked" : ""}>` : ""}
              <span class="check-year">${yearLabel(index)}</span>
              <span class="check-weight" title="적용 가중치" data-practice-weight="${index}"${weights.has(index) ? "" : " hidden"}>${weights.has(index) ? `${weights.get(index)}%` : ""}</span>
              <strong>${score}점</strong>
            </${mode === "vice" ? "label" : "div"}>`).join("")}
          </fieldset>
          ${mode === "vice" ? '<button type="button" class="button" data-action="practice-reset">예제 초기화</button>' : ""}
        </section>
        <section class="panel stack score-card" id="practice-output">
          ${practiceOutput(mode, selected)}
        </section>
      </div>
      <div class="panel stack">
        <p>가산점과 개별 경력 인정은 교육청의 해당 회차 기준을 확인하세요.</p>
        <div class="actions"><a class="button" href="#/guide/scores">평정점 설명 보기</a><a class="button" href="#/regions">지역 기준 찾기</a></div>
        ${sourceLinks(["points"], catalog)}
      </div>
    </div>
  </div>`;
}

function videoCard(video) {
  const id = e(encodeURIComponent(video.id));
  return `<li class="video-card" data-topic="${e(video.topic)}">
    <article>
      <h3><button class="video-link" type="button" aria-haspopup="dialog" data-play-video="${id}" aria-labelledby="video-title-${id}" aria-describedby="video-info-${id}">
        <span class="video-preview" aria-hidden="true">
          <img loading="lazy" decoding="async" referrerpolicy="no-referrer" width="320" height="180" alt="" src="https://i.ytimg.com/vi/${id}/mqdefault.jpg">
          <span class="video-play"></span>
          <span class="video-length">${e(video.duration)}</span>
        </span>
        <span class="video-copy">
          <span class="video-title-text" id="video-title-${id}">${e(video.title)}<span class="sr-only"> 재생</span></span>
          <span class="video-byline" id="video-info-${id}">${e(video.channel)}${video.publishedOn ? ` · <time datetime="${e(video.publishedOn)}">${e(displayDate(video.publishedOn))}</time>` : ""}<span class="sr-only"> · 재생 시간 ${e(video.duration)}</span></span>
          <span class="video-category">${e(videoTopics[video.topic])} <span aria-hidden="true">·</span> ${e(video.context)}</span>
        </span>
      </button></h3>
      <div class="video-title-actions" hidden>
        <button type="button" class="button" data-action="video-title-toggle" aria-expanded="false" aria-controls="video-title-${id}" aria-describedby="video-title-${id}">제목 펼치기</button>
      </div>
    </article>
  </li>`;
}

function videoLoadStatus(status) {
  return status === "error"
    ? '<div class="panel stack"><p role="status">영상 목록을 불러오지 못했습니다.</p><button type="button" class="button" data-action="retry-videos">영상 목록 다시 불러오기</button></div>'
    : '<p class="panel" role="status">영상 목록을 불러오는 중입니다.</p>';
}

function videoList({ items, page, pages }, pageHref, empty) {
  if (!items.length) return empty;
  const pager = position => pages > 1 ? `<nav class="video-pages" aria-label="영상 목록 ${position} 페이지 이동">
    ${page > 1 ? `<a class="button" data-route-focus="video-results-title" href="${pageHref(page - 1)}">이전 페이지</a>` : ""}
    <p class="compact">${page} / ${pages}쪽</p>
    ${page < pages ? `<a class="button" data-route-focus="video-results-title" href="${pageHref(page + 1)}">다음 페이지</a>` : ""}
  </nav>` : "";
  return `${pager("상단")}<ul class="video-grid">${items.map(videoCard).join("")}</ul>${pager("하단")}`;
}

export function videosPage(catalog, status, params) {
  const pageHeading = heading("참조영상", "교원 승진과 교육전문직 전직 영상을 주제별로 찾아보세요.");
  if (status !== "ready") {
    return `<div class="shell subpage">${pageHeading}${videoLoadStatus(status)}</div>`;
  }
  const q = (params.get("q") ?? "").slice(0, 80);
  const filter = videoFilter(params.get("collection"), params.get("topic"));
  const { collection, topic } = filter;
  const topics = collection ? videoCollections[collection].topics : videoTopics;
  const professional = collection === "professional" || Object.hasOwn(videoCollections.professional.topics, topic);
  const [guideHref, guideLabel] = !professional ? ["#/regions", "지역별 공식 기준"]
    : topic === "pro-supervisor" ? ["#/professional/supervisor", "장학관·교육연구관 전직 기준"]
    : ["#/professional/regions", "지역별 교육전문직 전형"];
  const collections = [["", {label:"전체 영상", topics:videoTopics}], ...Object.entries(videoCollections)];
  const counts = Object.fromEntries(collections.map(([id, group]) => [id,
    catalog.videos.filter(video => Object.hasOwn(group.topics, video.topic)).length,
  ]));
  const results = videoResults(catalog.videos, q, topic, Number.parseInt(params.get("page"), 10), collection);
  const pageHref = number => route("videos", { q, ...filter, page: number > 1 ? number : "" });
  return `<div class="shell subpage">
    ${pageHeading}
    <div class="stack">
      <nav class="chips video-collections" aria-label="영상 분야">
        ${collections.map(([id, group]) => `<a class="chip" id="video-collection-${id || "all"}" data-route-focus="video-collection-${id || "all"}" href="${route("videos",{q, collection:id})}"${collection === id ? ' aria-current="page"' : ""}>${e(group.label)} <span class="video-collection-count">${counts[id]}</span></a>`).join("")}
      </nav>
      <form class="panel video-filters" data-form="videos" aria-label="참조영상 검색">
        <div class="form-field">
          <label for="video-query">영상 검색</label>
          <input type="search" id="video-query" name="q" maxlength="80" enterkeyhint="search" autocomplete="off" value="${e(q)}" placeholder="${collection === "professional" ? "장학사, 정책논술" : "교감 자격연수, 장학사"}">
        </div>
        <div class="form-field">
          <label for="video-topic">영상 주제</label>
          <select id="video-topic" name="topic" data-video-filter>
            <option value="">모든 주제</option>
            ${Object.entries(topics).map(([id, title]) => `<option value="${id}"${topic === id ? " selected" : ""}>${e(title)}</option>`).join("")}
          </select>
        </div>
        <input type="hidden" name="collection" value="${e(collection)}">
        <button type="submit" class="button primary">검색</button>
      </form>
      <p class="compact video-guidance">영상은 게시 당시의 사례와 설명을 담고 있습니다. 현재 적용 기준은 <a href="${guideHref}">${guideLabel}</a>에서 확인하세요.</p>
      <section class="stack" aria-labelledby="video-results-title">
        <div class="split-heading">
          <h2 class="section-heading" id="video-results-title" tabindex="-1">영상 목록</h2>
          <p class="compact" role="status"><strong id="video-count">${results.count}개</strong>${q || topic ? ` / ${collection ? `${e(videoCollections[collection].label)} ` : "전체 "}${counts[collection]}개` : ""}</p>
        </div>
        ${videoList(results, pageHref, `<div class="panel empty"><p>조건에 맞는 영상이 없습니다.</p><a class="standalone-link" href="${route("videos",{collection})}">${collection ? "이 분야의 모든 영상 보기" : "모든 영상 보기"}</a></div>`)}
      </section>
      <p class="compact">영상 목록 업데이트 ${e(displayDate(catalog.checkedOn))}</p>
    </div>
  </div>`;
}

const sourceGroups = {
  law: "공통 법령·훈령",
  regional: "교육청 승진 기준",
  professional: "교육전문직 전형",
  transfers: "교원 인사이동",
};

export function sourcesPage(catalog, group) {
  const available = Object.entries(sourceGroups).filter(([key]) => catalog.sources.some(entry => entry.group === key));
  const selection = Object.hasOwn(sourceGroups, group) ? group : "";
  return `<div class="shell subpage">
    ${heading("출처 및 적용 기준", "문서 유형을 선택해 발행 기관, 게시일, 적용 조항을 확인하세요.")}
    <div class="stack">
      <nav class="chips" aria-label="출처 종류">
        ${[["", "전체"], ...available].map(([key, label]) => `<a class="chip" id="sources-tab-${key || "all"}" data-route-focus="sources-tab-${key || "all"}" href="${route("sources", {group:key})}"${selection === key ? ' aria-current="page"' : ""}>${label}</a>`).join("")}
      </nav>
      ${available.filter(([key]) => !selection || selection === key).map(([key, label]) => {
        const entries = catalog.sources.filter(entry => entry.group === key);
        return `<section class="source-section" aria-labelledby="sources-${key}">
          <div class="split-heading"><h2 class="section-heading" id="sources-${key}">${label}</h2><p class="compact">${entries.length}건</p></div>
          <ul class="source-list">
            ${entries.map(entry => `<li class="source-list-row">
              <div><h3>${source(entry)}</h3><p class="compact">${e(entry.agency)} · ${e(entry.locator)}</p></div>
              <p class="source-list-dates">
                ${entry.publishedOn ? `<span><time datetime="${e(entry.publishedOn)}">${e(displayDate(entry.publishedOn))}</time> 게시·개정</span>` : ""}
                <span><time datetime="${e(entry.reviewedOn)}">${e(displayDate(entry.reviewedOn))}</time> 확인</span>
              </p>
            </li>`).join("")}
          </ul>
        </section>`;
      }).join("")}
    </div>
  </div>`;
}

export function noticePage(title, body, retry = false) {
  return `<div class="shell subpage">${heading(title, body)}
    <div class="actions">
      ${retry ? '<button type="button" class="button primary" data-action="retry">다시 불러오기</button>' : '<a class="button primary" href="#/">홈으로</a>'}
      <a class="button" href="https://www.law.go.kr/LSW/lsInfoP.do?lsiSeq=287009">교육공무원 승진규정 열기</a>
    </div>
  </div>`;
}

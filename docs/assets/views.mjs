import { appliesOn, dayBefore, displayDate, makeRoute, practiceModes, practiceResult, search, videoResults, videoTopics } from "./model.mjs";

const escapes = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const e = value => String(value ?? "").replace(/[&<>"']/g, char => escapes[char]);
const route = (path, params) => e(makeRoute(path, params));
const icon = type => `<span class="ui-icon" data-icon="${type}" aria-hidden="true"></span>`;
const source = entry => `<a href="${e(entry.url)}" target="_blank" rel="noopener noreferrer">${e(entry.title)}<span class="sr-only"> (새 탭)</span></a>`;

export const searchTypes = { all: "전체", guide: "길잡이", term: "용어", region: "지역", rule: "지역 상세 기준", professional: "교육전문직" };

function sourceLinks(sourceIds, catalog) {
  return `<div class="source-links" aria-label="관련 공식 근거">
    ${sourceIds.map(id => source(catalog.sourceById.get(id))).join("")}
  </div>`;
}

function heading(title, description, parent) {
  return `<header class="page-heading">
    ${parent ? `<nav class="breadcrumb" aria-label="현재 위치"><a href="${e(parent.href)}">${e(parent.label)}</a><span aria-hidden="true">/</span><span>${e(title)}</span></nav>` : ""}
    <h1 tabindex="-1" data-page-title>${e(title)}</h1>
    <p>${e(description)}</p>
  </header>`;
}

function searchForm({query = "", type = "all", showFilters = false} = {}) {
  return `<form data-form="search" class="search-page-form" aria-label="승진 자료 검색">
    <label for="search-query" class="${showFilters ? "" : "sr-only"}">용어·지역·승진 자료 검색</label>
    <div class="search-form">
      <div class="search-field">
        ${icon("search")}
        <input id="search-query" type="search" name="q" value="${e(query)}" maxlength="80" autocomplete="off" enterkeyhint="search"
          placeholder="근평, 교감 자격연수, 전남">
      </div>
      <button class="button primary" type="submit">검색</button>
    </div>
    ${showFilters ? `<div class="form-field search-options"><label for="search-type">자료 유형</label>
      <select id="search-type" name="type" data-search-filter>
        ${Object.entries(searchTypes).map(([key, label]) => `<option value="${key}"${type === key ? " selected" : ""}>${e(label)}</option>`).join("")}
      </select></div>` : ""}
  </form>`;
}

export function home(catalog) {
  const cards = [
    {title:"자격연수와 승진",body:"교감 자격을 얻고 실제로 임용되기까지의 단계를 찾아봐요.",href:"#/guide/start",icon:"book",color:""},
    {title:"지역별 가산점",body:"농어촌 근무, 연구학교, 보직 경력의 인정 요건을 지역별로 확인해요.",href:"#/regions",icon:"pin",color:"warm"},
    {title:"가상 점수 체험",body:"교감 200점과 교장 185점의 구성, 근무성적을 합산하는 법을 살펴봐요.",href:"#/practice",icon:"calc",color:"cool"},
  ];
  return `<div class="shell home">
    <section class="hero" aria-labelledby="home-title">
      <div class="hero-copy">
        <p class="eyebrow">국공립 초등교사 길잡이</p>
        <h1 id="home-title" tabindex="-1" data-page-title><span>초등교사 승진,</span><span>처음부터 차근차근</span></h1>
        <p class="hero-summary">교사에서 교감·교장까지의 과정을 알아보고 내 지역의 공식 기준을 찾아보세요.</p>
        <div class="hero-actions">
          <a class="button primary" href="#/guide">승진 과정 보기</a>
          <a class="button" href="#/regions">내 지역 기준 찾기</a>
        </div>
      </div>
      <div class="hero-visual"><img src="assets/guidebook.webp" width="1536" height="1024" fetchpriority="high" alt=""></div>
    </section>
    <div class="home-search">${searchForm()}</div>
    <section aria-labelledby="home-topics">
      <h2 class="home-section-heading" id="home-topics">처음 보는 승진제도</h2>
      <div class="home-cards">
        ${cards.map(card => `<a class="home-card" href="${e(card.href)}">
          <span class="icon-box ${card.color}">${icon(card.icon)}</span>
          <h3>${e(card.title)}</h3><p>${e(card.body)}</p>
        </a>`).join("")}
      </div>
    </section>
    <div class="home-update">
      <p><strong>전남·광주 2027학년도 기준</strong> · 연구학교 가산점과 지역별 우선임용 기준을 확인할 수 있어요.</p>
      <a class="standalone-link" href="${route("regions/jeonnam", {asOf:"2027-03-01"})}">달라지는 기준 보기</a>
    </div>
    <p class="sr-only">자료 확인일 ${e(displayDate(catalog.reviewedOn))}</p>
  </div>`;
}

function guideBlock(block, catalog) {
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
        <a class="standalone-link" href="#/practice">점수 체험하기</a>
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
  return `<div class="shell subpage">
    ${heading(guide.title, guide.summary, guide === catalog.professionalGuides[0] ? {label:"홈",href:"#/"} : {label:"교육전문직",href:"#/professional"})}
    <div class="guide-layout">
      <nav class="guide-nav" aria-label="교육전문직 안내 주제">
        ${catalog.professionalGuides.map((entry, index) => `<a href="${index ? route(`professional/${entry.id}`) : "#/professional"}"${entry.id === guide.id ? ' aria-current="page"' : ""}>${e(entry.label)}</a>`).join("")}
      </nav>
      <div class="stack">
        ${guide.id === "regions" ? professionalDirectory(catalog, regionId) : ""}
        ${guide.blocks.map(block => guideBlock(block, catalog)).join("")}
        ${guide === catalog.professionalGuides[0] ? `<div class="actions">
          <a class="button primary" href="#/professional/qualifications">법정 자격 확인</a>
          <a class="button" href="#/professional/regions">지역별 전형 찾기</a>
          <a class="button" href="${route("videos",{topic:"leadership",q:"교육전문직"})}">관련 영상 보기</a>
        </div>` : ""}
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
      ${entries.map(region => `<a class="region-card" href="${route(`regions/${region.id}`, {asOf:selectedDate})}"${region.id === selected?.id ? ' aria-current="page"' : ""}>
        <strong>${e(region.name)}</strong><span class="status ${region.coverage === "detailed" ? "" : "outline"}">${region.coverage === "detailed" ? "상세 해설" : "공식 자료"}</span>
      </a>`).join("")}
    </div>
  </section>`;
}

function officialSources(region, catalog) {
  return `<section class="panel stack" aria-labelledby="regional-sources">
    <h2 class="section-heading" id="regional-sources">${e(region.name)} 공식 자료</h2>
    ${region.sourceIds.map(id => {
      const entry = catalog.sourceById.get(id);
      return `<div class="official-row"><div><div class="official-title">${e(entry.title)}</div><p class="compact">${e(entry.agency)} · ${e(entry.locator)}${entry.publishedOn ? ` · 게시 ${e(displayDate(entry.publishedOn))}` : ""}</p></div>
        <a class="official-link" href="${e(entry.url)}" target="_blank" rel="noopener noreferrer">공식 원문 열기<span class="sr-only"> · ${e(entry.title)} (새 탭)</span></a></div>`;
    }).join("")}
  </section>`;
}

function ruleCard(rule, catalog, today) {
  const warning = rule.status === "verify";
  const future = rule.from > today;
  let stateLabel = "선택일 적용 기준";
  let stateClass = "";
  if (warning) { stateLabel = "원문 확인 필요"; stateClass = "caution"; }
  else if (future) { stateLabel = "시행 예정"; stateClass = "future"; }
  else if (rule.until && rule.until <= today) { stateLabel = "종전 기준"; stateClass = "outline"; }
  return `<article class="information-card" id="rule-${e(rule.id)}" tabindex="-1">
    <div class="rule-tags">
      <span class="status ${stateClass}">${stateLabel}</span>
      <span class="rule-date">${e(rule.level)} · ${e(rule.basis)} · ${e(displayDate(rule.from))}부터${rule.until ? ` ${e(displayDate(dayBefore(rule.until)))}까지` : ""}</span>
    </div>
    <h3>${e(rule.title)}</h3>
    <p class="rule-value">${e(rule.amount)}</p>
    <p>${e(rule.body)}</p>
    ${rule.condition ? `<p class="note">${e(rule.condition)}</p>` : ""}
    ${sourceLinks(rule.sources, catalog)}
  </article>`;
}

export function regionsPage(catalog, region, asOf, today) {
  const chosen = asOf || today;
  const detailed = region?.coverage === "detailed";
  const activeRules = detailed ? catalog.rules.filter(rule => rule.region === region.id && appliesOn(rule, chosen)) : [];
  return `<div class="shell subpage">
    ${region ? heading(`${region.name} 지역 기준`, region.summary, {label:"지역 기준",href:"#/regions"}) :
      heading("내 지역 기준", "권역을 선택해 교육청의 공식 인사자료를 찾으세요. 전남·광주는 조회 기준일에 따른 상세 해설도 제공합니다.")}
    <div class="stack">
      <form class="panel region-filters" data-form="region" aria-label="지역과 조회 기준일 선택">
        <div class="form-field"><label for="region-select">권역</label>
          <select id="region-select" name="region" required>
            <option value=""${region ? "" : " selected"} disabled>권역을 선택하세요</option>
            ${catalog.regions.map(item => `<option value="${e(item.id)}"${item.id === region?.id ? " selected" : ""}>${e(item.name)}${item.coverage === "detailed" ? " (상세)" : ""}</option>`).join("")}
          </select>
        </div>
        <div class="form-field"><label for="as-of">조회 기준일</label><input id="as-of" name="asOf" type="date" required min="1900-01-01" max="2100-12-31" value="${e(chosen)}"></div>
        <button class="button primary" type="submit">이 기준 보기</button>
      </form>
      ${detailed ? `<p class="compact">조회일 <strong>${e(displayDate(chosen))}</strong> · 실제 평정에는 항목별 적용 날짜를 확인하세요.</p>
      ${region.id === "jeonnam" ? `<nav class="chips" aria-label="전남 변경일 예시">
        ${["2027-02-28","2027-03-01","2028-02-29","2028-03-01"].map(date => `<a class="chip" href="${route("regions/jeonnam",{asOf:date})}"${chosen === date ? ' aria-current="date"' : ""}>${e(displayDate(date))}</a>`).join("")}
      </nav>` : ""}
      <section class="stack" aria-labelledby="region-rules">
        <h2 class="section-heading" id="region-rules">선택일에 확인할 기준</h2>
        ${chosen > today ? '<p class="note">미래 날짜입니다. 현재 공개된 판본 가운데 선택일이 적용 기간에 들어가는 기준을 보여줍니다.</p>' : ""}
        ${activeRules.length ? `<div class="two-column">${activeRules.map(rule => ruleCard(rule, catalog, today)).join("")}</div>` :
          '<p class="note">이 날짜의 상세 해설을 찾을 수 없습니다. 해당 연도의 공식 자료를 아래에서 확인하세요.</p>'}
      </section>` : ""}
      ${region ? `${!detailed ? '<p class="compact">배점과 시행일은 공식 자료의 첨부 원문에서 확인하세요.</p>' : ""}
        ${officialSources(region, catalog)}` : ""}
      ${regionDirectory(catalog.regions, region, chosen)}
    </div>
  </div>`;
}

export function searchPage(index, query, type) {
  const results = search(index, query, type);
  const hasQuery = query.trim() !== "";
  return `<div class="shell subpage">
    ${heading("자료 검색", "약칭이나 익숙한 표현으로도 찾을 수 있어요. ‘근평’, ‘부장교사’, ‘학폭 가산점’, ‘광주’를 입력해 보세요.")}
    <div class="stack">
      <div class="panel">${searchForm({query,type,showFilters:true})}</div>
      ${hasQuery ? `<section class="stack" aria-labelledby="search-results">
        <div class="split-heading"><h2 id="search-results">검색 결과</h2><p role="status" class="compact">${results.length}개</p></div>
        ${results.length ? results.map(item => `<article class="result-item">
          <div class="result-title"><span class="status outline">${e(searchTypes[item.type])}</span></div>
          <a href="${e(item.href)}">${e(item.title)}</a><p>${e(item.summary)}</p>
        </article>`).join("") : `<div class="panel empty"><h3>일치하는 자료를 찾지 못했습니다.</h3><p>짧은 단어로 다시 찾거나 자료 유형을 전체로 바꿔 보세요.</p></div>`}
      </section>` : `<nav class="chips" aria-label="검색 예시">
        ${["근평","교감 자격연수","학폭 가산점","전남 가산점"].map(term => `<a class="chip" href="${route("search",{q:term})}">${e(term)}</a>`).join("")}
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
  return `<div class="shell subpage">
    ${heading("점수 구조 체험", "가상의 근무성적을 사용해 승진 평정의 기본점과 34%·33%·33% 계산을 살펴봅니다.")}
    <div class="stack">
      <nav class="chips" aria-label="체험할 직위">
        ${Object.entries(practiceModes).map(([key, item]) => `<a class="chip" href="${route(`practice/${key}`)}"${mode === key ? ' aria-current="page"' : ""}>${e(item.title)}</a>`).join("")}
      </nav>
      <section class="panel stack" aria-labelledby="score-overview">
        <div class="split-heading"><h2 id="score-overview">${config.label} 기본점 ${config.maximum}점</h2><span class="status">학습용 가상 사례</span></div>
        <ul class="score-overview">
          <li><span>경력평정</span><strong>70점</strong></li>
          <li><span>근무성적</span><strong>100점</strong></li>
          <li><span>연수성적</span><strong>${mode === "vice" ? 27 : 15}점</strong></li>
          <li><span>연구실적</span><strong>${mode === "vice" ? "3점" : "일반 평정 제외"}</strong></li>
        </ul>
      </section>
      <div class="practice-grid">
        <section class="panel stack">
          <h2 class="section-heading">${mode === "vice" ? "학년도 세 개 고르기" : "최근 세 학년도 점수 보기"}</h2>
          <p class="detail-text">${mode === "vice" ? "최근 5개 학년도 중 3개를 골라 보세요." : "최근 3개 평정에 최근순으로 가중치를 적용합니다."} 선택한 학년도 중 가장 최근에 34%, 나머지에 각각 33%를 적용합니다.</p>
          <fieldset class="checks"><legend class="sr-only">가상 근무성적 선택</legend>
            ${config.years.map((score, index) => `<label class="check-row">
              ${mode === "vice" ? `<input type="checkbox" data-practice-index="${index}"${selected.includes(index) ? " checked" : ""}>` : ""}
              <span>${yearLabel(index)}</span><strong>${score}점</strong>
            </label>`).join("")}
          </fieldset>
          ${mode === "vice" ? '<button type="button" class="button" data-action="practice-reset">예제 초기화</button>' : ""}
        </section>
        <section class="panel stack score-card" id="practice-output" aria-live="polite" aria-atomic="true">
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
      <h3><button class="video-link" type="button" aria-haspopup="dialog" data-play-video="${id}">
        <span class="video-preview" aria-hidden="true">
          <img loading="lazy" decoding="async" referrerpolicy="no-referrer" width="320" height="180" alt="" src="https://i.ytimg.com/vi/${id}/mqdefault.jpg">
          <span class="video-play"></span>
          <span class="video-length">${e(video.duration)}</span>
        </span>
        <span class="video-title-text">${e(video.title)}<span class="sr-only"> 재생</span></span>
      </button></h3>
      <p class="video-byline">${e(video.channel)}${video.publishedOn ? ` · <time datetime="${e(video.publishedOn)}">${e(displayDate(video.publishedOn))}</time>` : ""}<span class="sr-only"> · 재생 시간 ${e(video.duration)}</span></p>
      <p class="video-category">${e(videoTopics[video.topic])} <span aria-hidden="true">·</span> ${e(video.context)}</p>
    </article>
  </li>`;
}

export function videosPage(catalog, status, params) {
  const pageHeading = heading("참조영상", "승진 제도부터 자격연수, 교원 연구대회와 가산점 실무까지 주제별로 찾아보세요.");
  if (status !== "ready") {
    const message = status === "error"
      ? '<div class="panel stack"><p role="status">영상 목록을 불러오지 못했습니다.</p><button type="button" class="button" data-action="retry-videos">영상 목록 다시 불러오기</button></div>'
      : '<p class="panel" role="status">영상 목록을 불러오는 중입니다.</p>';
    return `<div class="shell subpage">${pageHeading}${message}</div>`;
  }
  const q = (params.get("q") ?? "").slice(0, 80);
  const requestedTopic = params.get("topic");
  const topic = Object.hasOwn(videoTopics, requestedTopic) ? requestedTopic : "";
  const { items, count, page, pages } = videoResults(catalog.videos, q, topic, Number.parseInt(params.get("page"), 10));
  const pageHref = number => route("videos", { q, topic, page: number > 1 ? number : "" });
  return `<div class="shell subpage">
    ${pageHeading}
    <div class="stack">
      <form class="panel video-filters" data-form="videos" aria-label="참조영상 검색">
        <div class="form-field">
          <label for="video-query">영상 검색</label>
          <input type="search" id="video-query" name="q" maxlength="80" enterkeyhint="search" autocomplete="off" value="${e(q)}" placeholder="교감 자격연수, 교육자료전">
        </div>
        <div class="form-field">
          <label for="video-topic">영상 주제</label>
          <select id="video-topic" name="topic" data-video-filter>
            <option value="">모든 주제</option>
            ${Object.entries(videoTopics).map(([id, title]) => `<option value="${id}"${topic === id ? " selected" : ""}>${e(title)}</option>`).join("")}
          </select>
        </div>
        <button type="submit" class="button primary">검색</button>
      </form>
      <p class="compact video-guidance">영상은 게시 당시의 사례나 설명을 담고 있습니다. 현재 배점과 인정 요건은 <a href="#/regions">지역별 공식 기준</a>에서 확인하세요.</p>
      <section class="stack" aria-labelledby="video-results-title">
        <div class="split-heading">
          <h2 class="section-heading" id="video-results-title" tabindex="-1">영상 목록</h2>
          <p class="compact" role="status"><strong id="video-count">${count}개</strong>${q || topic ? ` / 전체 ${catalog.videos.length}개` : ""}</p>
        </div>
        ${items.length ? `<ul class="video-grid">${items.map(videoCard).join("")}</ul>`
          : '<div class="panel empty"><p>조건에 맞는 영상이 없습니다.</p><a class="standalone-link" href="#/videos">모든 영상 보기</a></div>'}
        ${pages > 1 ? `<nav class="video-pages" aria-label="영상 목록 페이지">
          ${page > 1 ? `<a class="button" href="${pageHref(page - 1)}">이전 페이지</a>` : ""}
          <p class="compact">${page} / ${pages}쪽</p>
          ${page < pages ? `<a class="button" href="${pageHref(page + 1)}">다음 페이지</a>` : ""}
        </nav>` : ""}
      </section>
      <p class="compact">YouTube 공개 링크 확인 ${e(displayDate(catalog.checkedOn))}</p>
    </div>
  </div>`;
}

export function sourcesPage(catalog) {
  return `<div class="shell subpage">
    ${heading("출처 및 적용 기준", `공식 법령과 교육청 자료를 바탕으로 풀이했습니다. 자료 확인일은 ${displayDate(catalog.reviewedOn)}이며, 실제 평정에는 해당 회차의 공식 기준이 적용됩니다.`)}
    <div class="two-column">
      ${catalog.sources.map(entry => `<article class="information-card">
        <h2>${source(entry)}</h2>
        <p>${e(entry.agency)} · ${e(entry.locator)}</p>
        <p class="compact">${entry.publishedOn ? `공고·개정일 ${e(displayDate(entry.publishedOn))} · ` : ""}확인일 ${e(displayDate(entry.reviewedOn))}</p>
      </article>`).join("")}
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

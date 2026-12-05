import { appliesOn, displayDate, isDate, makeRoute, makeSearchIndex, parseRoute, practiceModes, practiceResult, todayInKorea, videoTopics } from "./model.mjs";
import { glossaryPage, guidePage, home, noticePage, practiceOutput, practicePage, practiceSelection, professionalPage, regionsPage, searchAlternatives, searchPage, searchTypes, searchVideoContent, sourcesPage, videosPage } from "./views.mjs";
import { closeVideo, showVideo } from "./video-player.mjs";
import { transferTabs } from "./transfer-model.mjs";
import { mountTransferCalculator } from "./transfer-calculator.mjs";
import { integratedSchoolSearch, transferPage } from "./transfer-views.mjs";
import { transferContext } from "./transfer-ui.mjs";
import { mountYeosuTenure } from "./transfer-tenure.mjs";
import { personnelComparisonPage } from "./comparison-view.mjs";

const main = document.querySelector("#main-content");
const sitebar = document.querySelector(".sitebar");
const menuToggle = document.querySelector(".menu-toggle");
const utilities = document.querySelector(".header-utilities");
const videoDialog = document.querySelector("#video-player");
const offlineStatus = document.querySelector("#offline-status");
const regionNav = document.querySelector('[data-nav="regions"]');
const transferNav = document.querySelector('[data-nav="transfers"]');
const compactVideoLayout = matchMedia("(max-width: 34rem)");
const resultSelector = ".video-card [data-play-video], .result-item > a, .school-record a";
const homeTitle = "초등승진 대백과";
const koreanToday = todayInKorea();
let catalog;
let searchIndex;
let videoCatalog;
let videoStatus = "idle";
let schoolArchive;
let schoolStatus = "idle";
let selectedYears = [...practiceModes.vice.initial];
let pendingFocus = "";
let loading = false;
let renderedHash;
let videoEntryClosing = false;
const calculatorDrafts = new Map();
let videoTitleFrame = 0;

function readCalculatorDraft(key) {
  if (calculatorDrafts.has(key)) return calculatorDrafts.get(key);
  try {
    const draft = JSON.parse(sessionStorage.getItem(key));
    if (Array.isArray(draft?.exclusions)) return draft;
  } catch {
    // The form still works when browser storage is unavailable.
  }
}

function saveCalculatorDraft(key, draft) {
  if (draft) calculatorDrafts.set(key,draft);
  else calculatorDrafts.delete(key);
  try {
    if (draft) sessionStorage.setItem(key,JSON.stringify(draft));
    else sessionStorage.removeItem(key);
  } catch {
    // Keep the draft in memory for screen changes within this visit.
  }
}

async function readJson(name) {
  const response = await fetch(new URL(`../data/${name}.json`, import.meta.url));
  if (!response.ok) throw new Error(`${name} HTTP ${response.status}`);
  return response.json();
}

async function loadVideos() {
  if (videoStatus === "loading") return;
  videoStatus = "loading";
  try {
    const data = await readJson("videos");
    if (!Array.isArray(data.videos) || !isDate(data.checkedOn)) throw new Error("Invalid video catalog");
    videoCatalog = data;
    videoStatus = "ready";
  } catch {
    videoStatus = "error";
  }
  const { segments, params } = parseRoute(window.location.hash);
  if (segments.length !== 1) return;
  if (segments[0] === "videos") {
    render({ focus: main.contains(document.activeElement) });
  } else if (segments[0] === "search") {
    const count = document.getElementById("search-video-count");
    if (!count) return;
    const content = searchVideoContent(videoCatalog, videoStatus, params);
    count.textContent = content.count;
    const panel = document.getElementById("search-video-results");
    if (panel) {
      panel.innerHTML = content.panel;
      refreshVideoTitles();
      restoreResultPosition();
      restoreVideoEntry();
    }
    refreshSearchAlternatives(params);
  }
}

async function loadSchools() {
  if (schoolStatus === "loading") return;
  schoolStatus = "loading";
  try {
    schoolArchive = await readJson("transfer-schools");
    if (schoolArchive.schemaVersion !== 1 || !Array.isArray(schoolArchive.sets)) throw new Error("Invalid school archive");
    schoolStatus = "ready";
  } catch {
    schoolArchive = undefined;
    schoolStatus = "error";
  }
  const { segments, params } = parseRoute(window.location.hash);
  if (segments.length === 2 && segments[0] === "transfers" && segments[1] === "schools" && params.get("view") !== "changes") {
    const wasFocused = main.contains(document.activeElement);
    render({ focus:wasFocused });
  } else if (segments.length === 1 && segments[0] === "search") {
    const count = document.getElementById("search-school-count");
    const panel = document.getElementById("search-school-results");
    if (!count) return;
    const school = integratedSchoolSearch(catalog, schoolArchive, schoolStatus, params, koreanToday);
    count.textContent = school.count;
    if (panel) {
      panel.innerHTML = school.panel;
      panel.hidden = !school.panel;
      if (school.panel) restoreResultPosition();
    }
    refreshSearchAlternatives(params);
  }
}

async function init() {
  if (loading) return;
  loading = true;
  main.setAttribute("aria-busy", "true");
  try {
    const [sourceData, guides, regions, rules, professional, transfers] = await Promise.all(
      ["sources", "guides", "regions", "rules", "professional", "transfers"].map(readJson),
    );
    const sources = [
      ...sourceData.sources.map(entry => ({
        ...entry,
        group:entry.group ?? (entry.agency === "국가법령정보센터" ? "law" : "regional"),
      })),
      ...professional.professionalSources.map(entry => ({ ...entry, group:"professional" })),
      ...transfers.sources.map(entry => ({ ...entry, group:"transfers" })),
    ];
    const sourceById = new Map(sources.map(entry => [entry.id, entry]));
    const regionById = new Map(regions.regions.map(entry => [entry.id, entry]));
    catalog = { ...sourceData, ...guides, ...regions, ...rules, ...professional, transfers, sources, sourceById, regionById };
    searchIndex = makeSearchIndex(catalog, koreanToday);

    document.querySelector("#review-date").textContent = `공통 자료 확인 ${displayDate(catalog.reviewedOn)}`;
    render();
  } catch (error) {
    console.error("승진 대백과 자료 로딩 오류", error);
    catalog = undefined;
    main.innerHTML = noticePage("자료를 불러오지 못했습니다", "연결을 확인한 뒤 다시 시도해 주세요. 승진규정 원문도 바로 열 수 있습니다.", true);
    main.querySelector("[data-action=retry]")?.focus();
  } finally {
    main.setAttribute("aria-busy", "false");
    loading = false;
  }
}

function contentFor(segments, params) {
  const [section, id, unnecessary] = segments;
  if (!section) return home(catalog);
  if (unnecessary) return noticePage("해당 화면을 찾을 수 없습니다", "홈으로 돌아가 승진 길잡이와 지역 기준을 다시 찾아보세요.");

  switch (section) {
    case "guide": {
      const guide = id ? catalog.guides.find(item => item.id === id) : catalog.guides[0];
      if (guide) return guidePage(catalog, guide);
      break;
    }
    case "regions": {
      if (id === "compare" && catalog.personnelComparison) return personnelComparisonPage(catalog,params.get("topic"));
      const region = catalog.regionById.get(id);
      const date = params.get("asOf");
      if (!id || region) return regionsPage(catalog, region, isDate(date) ? date : "", koreanToday, params.get("rule"));
      break;
    }
    case "search": if (!id) return searchPage(searchIndex, videoCatalog, videoStatus, params,
      integratedSchoolSearch(catalog, schoolArchive, schoolStatus, params, koreanToday)); break;
    case "glossary": {
      const term = id ? catalog.glossary.find(item => item.id === id) : null;
      if (!id || term) return glossaryPage(catalog, term);
      break;
    }
    case "practice": {
      const mode = id ?? "vice";
      if (Object.hasOwn(practiceModes, mode)) return practicePage(catalog, mode, mode === "vice" ? selectedYears : practiceModes[mode].initial);
      break;
    }
    case "professional": {
      const guide = id ? catalog.professionalGuides.find(item => item.id === id) : catalog.professionalGuides[0];
      if (guide) return professionalPage(catalog, guide, params.get("region"));
      break;
    }
    case "videos": if (!id) return videosPage(videoCatalog, videoStatus, params); break;
    case "transfers": {
      const tab = id ?? "grades";
      if (Object.hasOwn(transferTabs, tab)) return transferPage(catalog, schoolArchive, schoolStatus, tab, params, koreanToday);
      break;
    }
    case "sources": if (!id) return sourcesPage(catalog, params.get("group")); break;
  }
  return noticePage("해당 화면을 찾을 수 없습니다", "홈으로 돌아가 승진 길잡이와 지역 기준을 다시 찾아보세요.");
}

function resultCard(control) {
  return control.closest(".video-card, .result-item, .school-record");
}

function resultKey(control) {
  return control.dataset.playVideo ?? control.getAttribute("href");
}

function rememberResultPosition(target) {
  const controls = Array.from(main.querySelectorAll(resultSelector));
  if (!controls.length) return;
  const control = controls.includes(target) ? target : controls.find(item => {
    const { top, bottom } = resultCard(item).getBoundingClientRect();
    return bottom > 0 && top < window.innerHeight;
  });
  const resultPosition = {
    hash:window.location.hash,
    y:window.scrollY,
    key:control ? resultKey(control) : null,
    offset:control ? resultCard(control).getBoundingClientRect().top : 0,
  };
  history.replaceState({ ...history.state, resultPosition }, "");
}

function restoreResultPosition() {
  const position = history.state?.resultPosition ?? history.state?.videoListPosition;
  if (position?.hash !== window.location.hash) return false;
  const controls = Array.from(main.querySelectorAll(resultSelector));
  if (!controls.length) return false;
  const control = controls.find(item => resultKey(item) === (position.key ?? position.videoId));
  control?.focus({ preventScroll:true });
  const y = control ? window.scrollY + resultCard(control).getBoundingClientRect().top - position.offset : position.y;
  window.scrollTo(0, y);
  return true;
}

function activeVideoEntry() {
  const entry = history.state?.videoOverlay;
  return entry?.hash === window.location.hash ? entry.id : null;
}

function restoreVideoEntry() {
  const id = activeVideoEntry();
  if (!id) {
    closeVideo();
  } else if (!videoDialog.open) {
    const button = Array.from(main.querySelectorAll("[data-play-video]")).find(control => control.dataset.playVideo === id);
    const video = videoCatalog?.videos.find(item => item.id === id);
    if (video && button) showVideo(video, button);
  }
}

function refreshSearchAlternatives(params) {
  const container = document.getElementById("search-alternatives");
  if (!container) return;
  const markup = searchAlternatives(params,{
    documents:Number(container.dataset.documentsCount),
    schools:Number(document.getElementById("search-school-count")?.textContent),
    videos:Number(document.getElementById("search-video-count")?.textContent),
  });
  const focusedHref = container.contains(document.activeElement) ? document.activeElement.getAttribute("href") : "";
  container.innerHTML = markup;
  container.hidden = !markup;
  if (focusedHref) [...container.querySelectorAll("a")].find(link=>link.getAttribute("href") === focusedHref)?.focus({preventScroll:true});
}

function refreshVideoTitles() {
  const anchor = document.activeElement?.closest(".video-card");
  const offset = anchor?.getBoundingClientRect().top;
  const controls = [...main.querySelectorAll(".video-card")].map(card => {
    const title = card.querySelector(".video-title-text");
    const collapsed = !card.classList.contains("video-title-expanded");
    return {
      element:card.querySelector(".video-title-actions"),
      hidden:!compactVideoLayout.matches || (collapsed && title.scrollHeight <= title.clientHeight + 1),
    };
  });
  for (const {element,hidden} of controls) element.hidden = hidden;
  if (anchor) window.scrollBy(0,anchor.getBoundingClientRect().top - offset);
}

function scheduleVideoTitles() {
  if (videoTitleFrame) return;
  videoTitleFrame = requestAnimationFrame(() => {
    videoTitleFrame = 0;
    refreshVideoTitles();
  });
}

function updateSectionLinks(segments, params) {
  const region = segments[0] === "regions" ? catalog.regionById.get(segments[1]) : null;
  const asOf = isDate(params.get("asOf")) ? params.get("asOf") : region?.coverage === "detailed" ? koreanToday : "";
  transferNav.href = makeRoute("transfers",region ? {region:region.id,asOf} : {});
  const carried = segments[0] === "transfers" ? transferContext(catalog,params,koreanToday) : null;
  regionNav.href = carried?.region && (carried.edition || params.has("region") || params.has("province"))
    ? makeRoute(`regions/${carried.region.id}`,{asOf:carried.date})
    : makeRoute("regions");
}

function updateOfflineStatus() {
  if (offlineStatus) offlineStatus.hidden = navigator.onLine;
}

async function copyPageLink(button) {
  const state = button.closest(".page-share");
  const status = state.querySelector("[data-share-status]");
  const fallback = state.querySelector("[data-share-fallback]");
  const url = new URL(window.location.href);
  url.search = "";
  const {segments, params} = parseRoute(url.hash);
  if (segments[0] === "transfers" && segments[1] === "calculator") {
    const local = catalog.transfers.localRules.find(rule=>rule.id === params.get("local") && rule.calculator)?.id;
    url.hash = makeRoute("transfers/calculator",{local,view:params.get("view") === "tenure" ? "tenure" : ""});
  }
  try {
    await navigator.clipboard.writeText(url.href);
    status.textContent = "이 페이지 링크를 복사했습니다.";
    fallback.hidden = true;
  } catch {
    const address = fallback.querySelector("input");
    address.value = url.href;
    fallback.hidden = false;
    address.focus();
    address.select();
    status.textContent = "주소가 선택되었습니다. 브라우저의 복사 명령을 사용하세요.";
  }
}

function render({ focus = false, focusId = "" } = {}) {
  if (!catalog) return;
  if (window.location.hash === "#/learning") window.history.replaceState(null, "", makeRoute("videos"));
  renderedHash = window.location.hash;
  const { segments, params } = parseRoute(window.location.hash);
  const needsVideos = segments[0] === "videos" || (segments[0] === "search" && params.get("q")?.trim());
  if (segments.length === 1 && needsVideos && videoStatus === "idle") loadVideos();
  const needsSchools = (segments[0] === "transfers" && segments[1] === "schools" && params.get("view") !== "changes") ||
    (segments[0] === "search" && params.get("q")?.trim());
  if (segments.length <= 2 && needsSchools && schoolStatus === "idle") loadSchools();
  const section = segments[0] === "glossary" ? "guide" : segments[0];
  updateSectionLinks(segments,params);
  for (const link of document.querySelectorAll("[data-nav]")) {
    if (link.dataset.nav === section) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  main.innerHTML = contentFor(segments, params);
  if (main.querySelector(".video-card")) {
    refreshVideoTitles();
    document.fonts?.ready.then(scheduleVideoTitles);
  }
  if (section === "transfers" && segments[1] === "calculator") {
    const tenureForm = main.querySelector("[data-transfer-tenure]");
    if (tenureForm) mountYeosuTenure(tenureForm);
    const form = main.querySelector("[data-transfer-calculator]");
    if (form) {
      const preset = [form.dataset.transferCalculator,form.elements.job.value,form.elements.school.value];
      const key = `up-transfer-draft:v1:${JSON.stringify(preset)}`;
      form.dataset.draftKey = key;
      const restored = mountTransferCalculator(main,catalog,koreanToday,readCalculatorDraft(key),
        draft => saveCalculatorDraft(key,draft));
      if (restored && focus) focusId ||= "transfer-calculator-result-title";
    }
  }
  const title = main.querySelector("[data-page-title]");
  document.title = segments.length && title ? `${title.textContent.trim()} | ${homeTitle}` : homeTitle;

  if (!focusId && restoreResultPosition()) {
    restoreVideoEntry();
    return;
  }
  const ruleId = segments[0] === "regions" ? params.get("rule") : null;
  if (ruleId) {
    const card = document.getElementById(`rule-${ruleId}`);
    if (card) {
      card.focus({ preventScroll: true });
      card.scrollIntoView({ block: "center" });
      return;
    }
  }
  const pageTarget = main.querySelector("[data-transfer-item], [data-comparison-target]");
  if (pageTarget) {
    pageTarget.focus({ preventScroll:true });
    pageTarget.scrollIntoView({ block:pageTarget.hasAttribute("data-comparison-target") ? "start" : "center" });
    return;
  }
  if (focus) {
    if (!focusId) window.scrollTo(0, 0);
    const target = document.getElementById(focusId) ?? title ?? main;
    target.focus();
    if (["video-results-title","transfer-rates-title","transfer-school-title","integrated-school-title","transfer-calculator-result-title","school-changes-title"].includes(target.id)) {
      target.scrollIntoView({block:"start"});
    }
  }
  restoreVideoEntry();
}

function navigate(href, focusId = "") {
  if (window.location.hash === href) {
    render({ focus: true, focusId });
  } else {
    rememberResultPosition();
    pendingFocus = focusId;
    window.location.hash = href;
  }
}

function submitSearch(form, focusId = "") {
  const values = new FormData(form);
  const q = String(values.get("q") ?? "").trim().slice(0, 80);
  const type = values.get("type");
  const submittedView = values.get("view");
  const view = q && ["videos", "schools"].includes(submittedView) ? submittedView : "";
  navigate(makeRoute("search", { q, type: Object.hasOwn(searchTypes, type) && type !== "all" ? type : "", view }), focusId);
}

function updateSchoolFilter(form) {
  const province = form.elements.province.value;
  const regions = form.elements.set.selectedOptions[0]?.dataset.provinces;
  const conflict = Boolean(province && regions && !regions.split("|").includes(province));
  const notice = form.querySelector("[data-school-filter-conflict]");
  notice.hidden = !conflict;
  notice.querySelector("[role=status]").textContent = conflict
    ? `선택한 판본에는 ${province} 자료가 없습니다. 판본이나 시·도를 바꿔 주세요.` : "";
  notice.querySelector('[data-action="search-school-province"]').textContent = `${province}에서 조회 가능한 자료 보기`;
  form.querySelector('button[type="submit"]').disabled = conflict;
  return conflict;
}

function submitVideoSearch(form, focusId) {
  const values = new FormData(form);
  const q = String(values.get("q") ?? "").trim().slice(0, 80);
  const topic = values.get("topic");
  navigate(makeRoute("videos", { q, topic: Object.hasOwn(videoTopics, topic) ? topic : "" }), focusId);
}

function closeSiteMenu() {
  menuToggle?.setAttribute("aria-expanded", "false");
  if (utilities) utilities.open = false;
}

menuToggle?.addEventListener("click", () => {
  if (menuToggle.getAttribute("aria-expanded") === "true") closeSiteMenu();
  else menuToggle.setAttribute("aria-expanded", "true");
});

window.addEventListener("hashchange", () => {
  closeVideo();
  closeSiteMenu();
  const focusId = pendingFocus;
  pendingFocus = "";
  render({ focus: true, focusId });
});

window.addEventListener("popstate", () => {
  videoEntryClosing = false;
  if (window.location.hash === renderedHash) restoreVideoEntry();
});

function endVideoEntry(event) {
  if (!activeVideoEntry()) return;
  event.preventDefault();
  if (videoEntryClosing) return;
  videoEntryClosing = true;
  history.back();
}

videoDialog.addEventListener("cancel", endVideoEntry);
videoDialog.addEventListener("submit", endVideoEntry);

document.addEventListener("focusin", event => {
  if (menuToggle?.getAttribute("aria-expanded") !== "true") return;
  if (!sitebar.contains(event.target) && !event.target.closest(".ysi-back, .yq-back")) closeSiteMenu();
});

document.addEventListener("click", event => {
  const insideDialog = event.target.closest(".ysi-back, .yq-back");
  if (!insideDialog && !sitebar.contains(event.target)) closeSiteMenu();
  else if (utilities?.open && !insideDialog && !utilities.contains(event.target)) utilities.open = false;
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link = event.target.closest('a[href^="#/"]');
  if (!link) return;
  if (link.hash === window.location.hash) {
    if (sitebar.contains(link) && menuToggle?.getAttribute("aria-expanded") === "true") {
      closeSiteMenu();
      menuToggle.focus();
    }
    return;
  }
  if (link.dataset.routeFocus) {
    event.preventDefault();
    navigate(link.hash, link.dataset.routeFocus);
  } else {
    rememberResultPosition(link);
  }
});

utilities?.addEventListener("keydown", event => {
  if (event.key !== "Escape" || !utilities.open) return;
  event.stopPropagation();
  utilities.open = false;
  utilities.querySelector("summary").focus();
});

sitebar.addEventListener("keydown", event => {
  if (event.key !== "Escape" || menuToggle?.getAttribute("aria-expanded") !== "true") return;
  event.preventDefault();
  closeSiteMenu();
  menuToggle.focus();
});

document.querySelector(".skip-link").addEventListener("click", event => {
  event.preventDefault();
  main.focus();
  main.scrollIntoView();
});

main.addEventListener("submit", event => {
  const form = event.target;
  if (form.dataset.form === "search") {
    event.preventDefault();
    submitSearch(form);
  } else if (form.dataset.form === "videos") {
    event.preventDefault();
    submitVideoSearch(form, "video-results-title");
  } else if (form.dataset.form === "region") {
    event.preventDefault();
    const values = new FormData(form);
    const region = catalog.regionById.get(values.get("region"));
    if (!region) return;
    const date = values.get("asOf");
    const asOf = region.coverage === "detailed" && isDate(date) ? date : "";
    navigate(makeRoute(`regions/${region.id}`, { asOf }));
  } else if (form.dataset.form === "transfer-grades") {
    event.preventDefault();
    const values = new FormData(form);
    const edition = catalog.transfers.gradeEditions.find(item=>item.id === values.get("edition"));
    if (!edition) return;
    const previousDate = values.get("asOf");
    const asOf = appliesOn(edition,previousDate) ? previousDate : edition.from;
    navigate(makeRoute("transfers", {edition:edition.id, district:values.get("district"), asOf}), "transfer-rates-title");
  } else if (form.dataset.form === "transfer-schools") {
    event.preventDefault();
    if (updateSchoolFilter(form)) return;
    const values = new FormData(form);
    const q = String(values.get("q") ?? "").trim().slice(0, 80);
    const choice = String(values.get("set") ?? "");
    const kind = choice.startsWith("kind:") ? choice.slice(5) : "";
    const province = values.get("province");
    const district = province === values.get("previousProvince") ? values.get("district") : "";
    const edition = catalog.transfers.gradeEditions.find(item=>item.schoolSet === choice);
    const prev = values.get("asOf");
    const asOf = edition ? (appliesOn(edition,prev) ? prev : edition.from) : "";
    navigate(makeRoute("transfers/schools", {q, set:kind ? "" : choice, kind, province, district, asOf}), "transfer-school-title");
  } else if (form.dataset.form === "transfer-changes") {
    event.preventDefault();
    const values = new FormData(form);
    const q = String(values.get("q") ?? "").trim().slice(0,80);
    navigate(makeRoute("transfers/schools",{view:"changes",q,year:values.get("year")}),"school-changes-title");
  }
});

main.addEventListener("change", event => {
  const control = event.target;
  if (control.hasAttribute("data-search-filter")) {
    submitSearch(control.form, "search-type");
  } else if (control.hasAttribute("data-video-filter")) {
    submitVideoSearch(control.form, "video-topic");
  } else if (control.id === "transfer-school-set" || control.id === "transfer-school-province") {
    updateSchoolFilter(control.form);
  } else if (control.id === "region-select") {
    const dateField = document.getElementById("region-date-field");
    if (!dateField) return;
    const detailed = catalog.regionById.get(control.value)?.coverage === "detailed";
    dateField.hidden = !detailed;
    dateField.querySelector("input").disabled = !detailed;
  } else if (control.hasAttribute("data-practice-index")) {
    selectedYears = Array.from(main.querySelectorAll("[data-practice-index]:checked"), input => Number(input.dataset.practiceIndex));
    refreshPractice();
  }
});

function refreshPractice() {
  const rows = practiceResult("vice", selectedYears)?.rows ?? [];
  for (const badge of main.querySelectorAll("[data-practice-weight]")) {
    const row = rows.find(item => item.index === Number(badge.dataset.practiceWeight));
    badge.hidden = !row;
    badge.textContent = row ? `${row.weight}%` : "";
  }
  document.getElementById("practice-selection").innerHTML = practiceSelection(selectedYears);
  document.getElementById("practice-output").innerHTML = practiceOutput("vice", selectedYears);
}

main.addEventListener("click", event => {
  const button = event.target.closest("button");
  if (!button) return;
  const action = button.dataset.action;
  if (button.hasAttribute("data-play-video")) {
    if (videoEntryClosing || videoDialog.open) return;
    const video = videoCatalog?.videos.find(item => item.id === button.dataset.playVideo);
    if (video) {
      rememberResultPosition(button);
      const videoOverlay = { hash:window.location.hash, id:video.id };
      history.pushState({ ...history.state, videoOverlay }, "");
      showVideo(video, button);
    }
  } else if (action === "video-title-toggle") {
    const expanded = button.closest(".video-card").classList.toggle("video-title-expanded");
    button.setAttribute("aria-expanded",String(expanded));
    button.textContent = expanded ? "제목 접기" : "제목 펼치기";
  } else if (action === "share-page") {
    copyPageLink(button);
  } else if (action === "edit-school-filters") {
    const query = document.getElementById(button.getAttribute("aria-controls"));
    query.focus({preventScroll:true});
    query.scrollIntoView({block:"center"});
  } else if (action === "clear-school-material" || action === "search-school-province") {
    const form = button.form;
    form.elements.set.value = "";
    updateSchoolFilter(form);
    if (action === "search-school-province") form.requestSubmit();
    else form.elements.set.focus();
  } else if (action === "reset-calculator") {
    saveCalculatorDraft(button.form.dataset.draftKey,null);
    render({focus:true,focusId:"transfer-calculator-job"});
  } else if (action === "retry") {
    init();
  } else if (action === "retry-videos") {
    loadVideos();
    render({ focus:true, focusId:document.getElementById("video-results-title")?.id });
  } else if (action === "retry-schools") {
    loadSchools();
    render({ focus:true });
  } else if (action === "practice-reset") {
    selectedYears = [...practiceModes.vice.initial];
    for (const control of main.querySelectorAll("[data-practice-index]")) {
      control.checked = selectedYears.includes(Number(control.dataset.practiceIndex));
    }
    refreshPractice();
  }
});

history.scrollRestoration = "manual";
window.addEventListener("resize",scheduleVideoTitles);
window.addEventListener("online",updateOfflineStatus);
window.addEventListener("offline",updateOfflineStatus);
updateOfflineStatus();
init();

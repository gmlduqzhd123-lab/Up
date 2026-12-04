import { displayDate, isDate, learningKey, makeRoute, makeSearchIndex, parseLearning, parseRoute, practiceModes, todayInKorea } from "./model.mjs";
import { glossaryPage, guidePage, home, learningPage, noticePage, practiceOutput, practicePage, regionsPage, searchPage, searchTypes, sourcesPage } from "./views.mjs";

const main = document.querySelector("#main-content");
const homeTitle = "초등승진 대백과";
const koreanToday = todayInKorea();
let catalog;
let searchIndex;
let bookmarkById;
let validChecklist;
let learning = { checked: [], bookmarks: [] };
let storageAvailable = true;
let selectedYears = [...practiceModes.vice.initial];
let pendingFocus = "";
let loading = false;

async function readJson(name) {
  const response = await fetch(new URL(`../data/${name}.json`, import.meta.url));
  if (!response.ok) throw new Error(`${name} HTTP ${response.status}`);
  return response.json();
}

function restoreLearning() {
  const bookmarkIds = new Set(bookmarkById.keys());
  try {
    const raw = window.localStorage.getItem(learningKey);
    try {
      learning = parseLearning(raw, validChecklist, bookmarkIds);
    } catch {
      learning = { checked: [], bookmarks: [] };
    }
  } catch {
    storageAvailable = false;
  }
}

function saveLearning() {
  try {
    window.localStorage.setItem(learningKey, JSON.stringify(learning));
    storageAvailable = true;
  } catch {
    storageAvailable = false;
  }
  const feedback = document.querySelector("#storage-feedback");
  if (feedback) feedback.hidden = storageAvailable;
}

async function init() {
  if (loading) return;
  loading = true;
  main.setAttribute("aria-busy", "true");
  try {
    const [sourceData, guides, regions, rules] = await Promise.all(
      ["sources", "guides", "regions", "rules"].map(readJson),
    );
    const sourceById = new Map(sourceData.sources.map(entry => [entry.id, entry]));
    const regionById = new Map(regions.regions.map(entry => [entry.id, entry]));
    catalog = { ...sourceData, ...guides, ...regions, ...rules, sourceById, regionById };
    searchIndex = makeSearchIndex(catalog, koreanToday);

    bookmarkById = new Map([
      ...catalog.guides.map(guide => [`guide/${guide.id}`, { title: guide.title, href: makeRoute(`guide/${guide.id}`) }]),
      ...catalog.regions.map(region => [`region/${region.id}`, { title: `${region.name} 지역 기준`, href: makeRoute(`regions/${region.id}`) }]),
    ]);
    validChecklist = new Set(catalog.checklist.map(item => item.id));
    restoreLearning();
    document.querySelector("#review-date").textContent = `자료 확인 ${displayDate(catalog.reviewedOn)}`;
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
      if (guide) return guidePage(catalog, guide, learning.bookmarks);
      break;
    }
    case "regions": {
      const region = catalog.regionById.get(id);
      const date = params.get("asOf");
      if (!id || region) return regionsPage(catalog, region, isDate(date) ? date : "", koreanToday, learning.bookmarks);
      break;
    }
    case "search": {
      if (id) break;
      const query = (params.get("q") ?? "").slice(0, 80);
      const requestedType = params.get("type");
      return searchPage(searchIndex, query, Object.hasOwn(searchTypes, requestedType) ? requestedType : "all");
    }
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
    case "learning": if (!id) return learningPage(catalog, learning, bookmarkById, storageAvailable); break;
    case "sources": if (!id) return sourcesPage(catalog); break;
  }
  return noticePage("해당 화면을 찾을 수 없습니다", "홈으로 돌아가 승진 길잡이와 지역 기준을 다시 찾아보세요.");
}

function render({ focus = false, focusId = "" } = {}) {
  if (!catalog) return;
  const { segments, params } = parseRoute(window.location.hash);
  const section = segments[0] === "glossary" ? "guide" : segments[0];
  for (const link of document.querySelectorAll("[data-nav]")) {
    if (link.dataset.nav === section) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  main.innerHTML = contentFor(segments, params);
  const title = main.querySelector("[data-page-title]");
  document.title = segments.length && title ? `${title.textContent.trim()} | ${homeTitle}` : homeTitle;

  const ruleId = segments[0] === "regions" ? params.get("rule") : null;
  if (ruleId) {
    const card = document.getElementById(`rule-${ruleId}`);
    if (card) {
      card.focus({ preventScroll: true });
      card.scrollIntoView({ block: "start" });
      return;
    }
  }
  if (focus) {
    if (!focusId) window.scrollTo(0, 0);
    (document.getElementById(focusId) ?? title ?? main).focus();
  }
}

function navigate(href, focusId = "") {
  if (window.location.hash === href) {
    render({ focus: true, focusId });
  } else {
    pendingFocus = focusId;
    window.location.hash = href;
  }
}

function submitSearch(form, focusId = "") {
  const values = new FormData(form);
  const q = String(values.get("q") ?? "").trim().slice(0, 80);
  const type = values.get("type");
  navigate(makeRoute("search", { q, type: Object.hasOwn(searchTypes, type) && type !== "all" ? type : "" }), focusId);
}

window.addEventListener("hashchange", () => {
  const focusId = pendingFocus;
  pendingFocus = "";
  render({ focus: true, focusId });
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
  } else if (form.dataset.form === "region") {
    event.preventDefault();
    const values = new FormData(form);
    const region = catalog.regionById.get(values.get("region"));
    const asOf = values.get("asOf");
    if (region && isDate(asOf)) navigate(makeRoute(`regions/${region.id}`, { asOf }));
  }
});

main.addEventListener("change", event => {
  const control = event.target;
  if (control.hasAttribute("data-search-filter")) {
    submitSearch(control.form, "search-type");
  } else if (control.hasAttribute("data-practice-index")) {
    selectedYears = Array.from(main.querySelectorAll("[data-practice-index]:checked"), input => Number(input.dataset.practiceIndex));
    document.querySelector("#practice-output").innerHTML = practiceOutput("vice", selectedYears);
  } else if (control.hasAttribute("data-checklist") && validChecklist.has(control.dataset.checklist)) {
    const id = control.dataset.checklist;
    learning.checked = control.checked ? [...new Set([...learning.checked, id])] : learning.checked.filter(value => value !== id);
    saveLearning();
    document.querySelector("#learning-progress").value = learning.checked.length;
    document.querySelector("#learning-count").textContent = `${learning.checked.length} / ${catalog.checklist.length}`;
    document.querySelector("[data-action=learning-reset]").hidden = !learning.checked.length && !learning.bookmarks.length;
  }
});

main.addEventListener("click", event => {
  const button = event.target.closest("button");
  if (!button) return;
  const action = button.dataset.action;
  const id = button.dataset.bookmark ?? button.dataset.removeBookmark;
  if (action === "retry") {
    init();
  } else if (action === "practice-reset") {
    selectedYears = [...practiceModes.vice.initial];
    for (const control of main.querySelectorAll("[data-practice-index]")) {
      control.checked = selectedYears.includes(Number(control.dataset.practiceIndex));
    }
    document.querySelector("#practice-output").innerHTML = practiceOutput("vice", selectedYears);
  } else if (action === "learning-reset") {
    if (!window.confirm("이 브라우저의 학습 체크와 즐겨찾기를 초기화할까요?")) return;
    learning = { checked: [], bookmarks: [] };
    saveLearning();
    render({ focus: true, focusId: "learning-checklist" });
  } else if (bookmarkById?.has(id)) {
    const saved = learning.bookmarks.includes(id);
    learning.bookmarks = saved ? learning.bookmarks.filter(value => value !== id) : [...learning.bookmarks, id];
    saveLearning();
    if (button.hasAttribute("data-remove-bookmark")) {
      render({ focus: true, focusId: "saved-links" });
    } else {
      button.setAttribute("aria-pressed", String(!saved));
      button.textContent = saved ? "즐겨찾기 추가" : "즐겨찾기 제거";
    }
  }
});

init();

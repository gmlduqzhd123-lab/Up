import { displayDate, isDate, makeRoute, makeSearchIndex, parseRoute, practiceModes, todayInKorea, videoTopics } from "./model.mjs";
import { glossaryPage, guidePage, home, noticePage, practiceOutput, practicePage, professionalPage, regionsPage, searchPage, searchTypes, sourcesPage, videosPage } from "./views.mjs";

const main = document.querySelector("#main-content");
const videoPlayer = document.querySelector("#video-player");
const videoPlayerTitle = document.querySelector("#video-player-title");
const videoPlayerFrame = document.querySelector("#video-player-frame");
const homeTitle = "초등승진 대백과";
const koreanToday = todayInKorea();
let catalog;
let searchIndex;
let videoCatalog;
let videoStatus = "idle";
let videoTrigger;
let selectedYears = [...practiceModes.vice.initial];
let pendingFocus = "";
let loading = false;

async function readJson(name) {
  const response = await fetch(new URL(`../data/${name}.json`, import.meta.url));
  if (!response.ok) throw new Error(`${name} HTTP ${response.status}`);
  return response.json();
}

async function loadVideos() {
  videoStatus = "loading";
  try {
    const data = await readJson("videos");
    if (!Array.isArray(data.videos) || !isDate(data.checkedOn)) throw new Error("Invalid video catalog");
    videoCatalog = data;
    videoStatus = "ready";
  } catch {
    videoStatus = "error";
  }
  const { segments } = parseRoute(window.location.hash);
  if (segments.length === 1 && segments[0] === "videos") {
    render({ focus: main.contains(document.activeElement) });
  }
}

async function init() {
  if (loading) return;
  loading = true;
  main.setAttribute("aria-busy", "true");
  try {
    const [sourceData, guides, regions, rules, professional] = await Promise.all(
      ["sources", "guides", "regions", "rules", "professional"].map(readJson),
    );
    const sources = [...sourceData.sources, ...professional.professionalSources];
    const sourceById = new Map(sources.map(entry => [entry.id, entry]));
    const regionById = new Map(regions.regions.map(entry => [entry.id, entry]));
    catalog = { ...sourceData, ...guides, ...regions, ...rules, ...professional, sources, sourceById, regionById };
    searchIndex = makeSearchIndex(catalog, koreanToday);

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
      if (guide) return guidePage(catalog, guide);
      break;
    }
    case "regions": {
      const region = catalog.regionById.get(id);
      const date = params.get("asOf");
      if (!id || region) return regionsPage(catalog, region, isDate(date) ? date : "", koreanToday);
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
    case "professional": {
      const guide = id ? catalog.professionalGuides.find(item => item.id === id) : catalog.professionalGuides[0];
      if (guide) return professionalPage(catalog, guide, params.get("region"));
      break;
    }
    case "videos": if (!id) return videosPage(videoCatalog, videoStatus, params); break;
    case "sources": if (!id) return sourcesPage(catalog); break;
  }
  return noticePage("해당 화면을 찾을 수 없습니다", "홈으로 돌아가 승진 길잡이와 지역 기준을 다시 찾아보세요.");
}

function render({ focus = false, focusId = "" } = {}) {
  if (!catalog) return;
  if (window.location.hash === "#/learning") window.history.replaceState(null, "", makeRoute("videos"));
  const { segments, params } = parseRoute(window.location.hash);
  if (segments.length === 1 && segments[0] === "videos" && videoStatus === "idle") loadVideos();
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

function submitVideoSearch(form, focusId) {
  const values = new FormData(form);
  const q = String(values.get("q") ?? "").trim().slice(0, 80);
  const topic = values.get("topic");
  navigate(makeRoute("videos", { q, topic: Object.hasOwn(videoTopics, topic) ? topic : "" }), focusId);
}

function playVideo(button) {
  const video = videoCatalog?.videos.find(item => item.id === button.dataset.playVideo);
  if (!video) return;

  const url = new URL(`https://www.youtube-nocookie.com/embed/${encodeURIComponent(video.id)}`);
  url.search = new URLSearchParams({ autoplay: "1", playsinline: "1", rel: "0" });
  const frame = document.createElement("iframe");
  frame.title = `${video.title} · YouTube 플레이어`;
  frame.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
  frame.allowFullscreen = true;
  frame.referrerPolicy = "strict-origin-when-cross-origin";
  frame.src = url.href;

  videoPlayerTitle.textContent = video.title;
  videoTrigger = button;
  videoPlayer.showModal();
  videoPlayerFrame.replaceChildren(frame);
}

videoPlayer.addEventListener("close", () => {
  if (videoPlayer.open) return;
  videoPlayerFrame.replaceChildren();
  if (videoTrigger?.isConnected) videoTrigger.focus({ preventScroll: true });
  videoTrigger = undefined;
});

window.addEventListener("hashchange", () => {
  if (videoPlayer.open) videoPlayer.close();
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
  } else if (form.dataset.form === "videos") {
    event.preventDefault();
    submitVideoSearch(form, "video-results-title");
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
  } else if (control.hasAttribute("data-video-filter")) {
    submitVideoSearch(control.form, "video-topic");
  } else if (control.hasAttribute("data-practice-index")) {
    selectedYears = Array.from(main.querySelectorAll("[data-practice-index]:checked"), input => Number(input.dataset.practiceIndex));
    document.querySelector("#practice-output").innerHTML = practiceOutput("vice", selectedYears);
  }
});

main.addEventListener("click", event => {
  const button = event.target.closest("button");
  if (!button) return;
  const action = button.dataset.action;
  if (button.hasAttribute("data-play-video")) {
    playVideo(button);
  } else if (action === "retry") {
    init();
  } else if (action === "retry-videos") {
    loadVideos();
    render({ focus: true });
  } else if (action === "practice-reset") {
    selectedYears = [...practiceModes.vice.initial];
    for (const control of main.querySelectorAll("[data-practice-index]")) {
      control.checked = selectedYears.includes(Number(control.dataset.practiceIndex));
    }
    document.querySelector("#practice-output").innerHTML = practiceOutput("vice", selectedYears);
  }
});

init();

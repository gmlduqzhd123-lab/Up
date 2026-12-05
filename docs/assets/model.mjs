export const videoCollections = {
  promotion: {
    label: "교원 승진",
    topics: {
      promotion: "승진·평정",
      leadership: "자격연수·관리직",
      research: "연구실적·연구학교",
      records: "가산점·인사 실무",
    },
  },
  professional: {
    label: "교육전문직 전직",
    topics: {
      "pro-selection": "지원·선발",
      "pro-writing": "정책논술·기획",
      "pro-interview": "면접·현장평가",
      "pro-experience": "합격·전직 경험",
      "pro-officer": "장학사·교육연구사 직무",
      "pro-supervisor": "장학관·교육연구관 직무",
      "pro-support": "학교 지원·장학 실무",
    },
  },
};

export const videoTopics = Object.assign({}, ...Object.values(videoCollections).map(entry => entry.topics));

export function videoFilter(collection, topic) {
  const validCollection = Object.hasOwn(videoCollections, collection) ? collection : "";
  const topics = validCollection ? videoCollections[validCollection].topics : videoTopics;
  return { collection:validCollection, topic:Object.hasOwn(topics, topic) ? topic : "" };
}

export const practiceModes = {
  vice: {
    title: "교감 승진",
    label: "교감",
    maximum: 200,
    scoreTitle: "근무성적·다면평가 합산점",
    years: [99, 95, 97, 98, 94],
    initial: [0, 2, 3],
    fixed: [["경력평정", 70], ["직무연수", 18], ["교감 자격연수", 9], ["연구실적", 3]],
  },
  principal: {
    title: "교장 승진",
    label: "교장",
    maximum: 185,
    scoreTitle: "근무성적 평정점",
    years: [99, 97, 96],
    initial: [0, 1, 2],
    fixed: [["경력평정", 70], ["직무연수", 6], ["교장 자격연수", 9]],
  },
};

export function todayInKorea(now = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function isDate(date) {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(`${date}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}

export function displayDate(date) {
  const [year, month, day] = date.split("-").map(Number);
  return `${year}. ${month}. ${day}.`;
}

export function dayBefore(date) {
  return new Date(new Date(`${date}T00:00:00Z`).getTime() - 86_400_000).toISOString().slice(0, 10);
}

export function appliesOn(rule, date) {
  return isDate(date) && (!rule.from || rule.from <= date) && (!rule.until || date < rule.until);
}

export function ruleState(rule, today) {
  if (rule.status === "verify") return "verify";
  if (rule.from > today) return "future";
  if (rule.until && rule.until <= today) return "past";
  return "current";
}

export function practiceResult(mode, selected) {
  const config = practiceModes[mode];
  if (!config || selected.length !== 3 || new Set(selected).size !== 3 ||
      selected.some(index => !Number.isInteger(index) || index < 0 || index >= config.years.length)) return null;

  const weights = [34, 33, 33];
  const rows = [...selected].sort((a, b) => a - b).map((index, order) => ({
    index,
    rating: config.years[index],
    weight: weights[order],
    thousandths: Math.round(config.years[index] * weights[order] * 10),
  }));
  const weightedThousandths = rows.reduce((sum, row) => sum + row.thousandths, 0);
  const fixed = config.fixed.reduce((sum, [, score]) => sum + score, 0);
  return { rows, weighted: weightedThousandths / 1000, subtotal: (weightedThousandths + fixed * 1000) / 1000 };
}

export function normalizeSearch(value) {
  return value.normalize("NFKC").toLocaleLowerCase("ko-KR").replace(/[\p{P}\p{Z}\s]/gu, "");
}

export function shorterQuestion(query) {
  const ending = /\s+(?:몇\s*(?:점|년|개월)(?:이야|인가요|인지|인가|이에요|일까요)?|얼마(?:예요|인가요|인가|인지|일까요)?|어떻게\s*(?:되나요|하나요)|알려\s*주(?:세요|실래요))\s*[?？.!]*$/u;
  const original = query.trim();
  const shorter = original.replace(ending, "");
  return shorter !== original && normalizeSearch(shorter).length >= 2 ? shorter : "";
}

const queryGroups = [
  ["교감 자격연수"],
  ["교장 자격연수"],
  ["교감 승진", "교감 되려면", "교감이 되려면", "교감 되는 법", "교감 준비", "교감 승진 준비"],
  ["교장 승진", "교장 되려면", "교장이 되려면", "교장 되는 법", "교장 준비"],
  ["장학사", "장학사 되려면", "장학사가 되려면", "장학사 되는 법"],
  ["장학관", "장학관 되려면", "장학관이 되려면", "장학관 되는 법"],
  ["연구학교 가산점", "연구학교 점수"],
  ["연구대회", "교원 연구대회"],
];
const canonicalQueries = new Map(queryGroups.flatMap(group => group.map(query => [normalizeSearch(query), group[0]])));

function searchTerms(query) {
  const normalized = normalizeSearch(query);
  const canonical = canonicalQueries.get(normalized) ?? query;
  return {
    normalized:normalizeSearch(canonical),
    words:canonical.normalize("NFKC").match(/[\p{L}\p{N}]+/gu)?.map(normalizeSearch) ?? [],
  };
}

function matchesQuery(text, {normalized, words}) {
  return text.includes(normalized) || (words.length > 0 && words.every(word => text.includes(word)));
}

export function makeRoute(path, params = {}) {
  const query = new URLSearchParams(Object.entries(params).filter(([, value]) => value));
  return `#/${path}${query.size ? `?${query}` : ""}`;
}

export function parseRoute(hash) {
  const [path, query] = (hash.startsWith("#/") ? hash.slice(2) : "").split("?", 2);
  return { segments: path.split("/").filter(Boolean), params: new URLSearchParams(query) };
}

function indexedText(value) {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.map(indexedText).join(" ");
  if (value !== null && typeof value === "object") return Object.values(value).map(indexedText).join(" ");
  return "";
}

const preferredGuides = new Map([
  ["교감승진", ["#/guide/start"]],
  ["교장승진", ["#/guide/principal"]],
  ["장학사", ["#/professional/application", "#/professional/qualifications"]],
  ["장학관", ["#/professional/supervisor", "#/professional/qualifications"]],
]);

export function makeSearchIndex(catalog, today) {
  const regionById = new Map(catalog.regions.map(region => [region.id, region]));
  const comparison = catalog.personnelComparison;
  const items = [
    ...catalog.guides.map(guide => ({ type: "guide", title: guide.title, summary: guide.summary, aliases: [guide.label, ...guide.aliases], body: indexedText(guide.blocks), href: makeRoute(`guide/${guide.id}`) })),
    ...catalog.professionalGuides.map(guide => ({ type: "professional", title: guide.title, summary: guide.summary, aliases: [guide.label, ...guide.aliases], body: indexedText(guide.blocks), href: makeRoute(`professional/${guide.id}`) })),
    ...catalog.professionalRegions.map(entry => {
      const region = regionById.get(entry.id);
      return { type: "professional", title: `${region.name} 교육전문직 선발 자료`, summary: entry.summary, aliases: [`${region.name} 장학사`, `${region.name} 장학관`], href: makeRoute("professional/regions",{region:region.id}) };
    }),
    ...catalog.glossary.map(term => ({ type: "term", title: term.term, summary: term.summary, aliases: term.aliases, href: makeRoute(`glossary/${term.id}`) })),
    ...catalog.regions.map(region => ({ type: "region", title: `${region.name} 지역 기준`, summary: region.summary, aliases: [region.name, ...region.aliases], body: region.authority, href: makeRoute(`regions/${region.id}`) })),
    ...(comparison ? [{ type:"region", title:comparison.title, summary:comparison.summary, aliases:comparison.aliases, href:makeRoute("regions/compare") }] : []),
    ...catalog.rules.map(rule => {
      const region = regionById.get(rule.region);
      const asOf = appliesOn(rule, today) ? today : rule.from;
      const state = ruleState(rule, today);
      return {
        type: "rule", title: `${region.name} ${rule.title}`, summary: `${rule.amount} · ${displayDate(rule.from)} 적용 기준`,
        aliases: [rule.title, ...region.aliases.map(alias => `${alias} ${rule.title}`)], body: `${rule.body} ${rule.condition ?? ""}`, current: state === "current", state,
        href: makeRoute(`regions/${rule.region}`, { asOf, rule: rule.id }),
      };
    }),
    ...(catalog.transfers?.searchEntries ?? []).map(item => ({
      type:"transfer", title:item.title, summary:item.summary, aliases:item.aliases,
      href:makeRoute(item.path ? `transfers/${item.path}` : "transfers", item.params),
    })),
  ];
  return items.map(item => ({ ...item, normalized: normalizeSearch(indexedText([item.title, item.aliases, item.summary, item.body ?? ""])) }));
}

export function search(index, query, type = "all") {
  const terms = searchTerms(query);
  const { normalized } = terms;
  if (!normalized) return [];
  const preferred = preferredGuides.get(normalized) ?? [];
  return index
    .filter(item => (type === "all" || item.type === type) && matchesQuery(item.normalized, terms))
    .map(item => {
      const title = normalizeSearch(item.title);
      const aliasMatch = item.aliases.some(alias => normalizeSearch(alias) === normalized);
      const relevance = (title === normalized || aliasMatch ? 50 : 0) + (title.includes(normalized) ? 20 : 0) + (item.current ? 2 : 0);
      const position = preferred.indexOf(item.href);
      const priority = position === -1 ? 0 : preferred.length - position;
      return { item, priority, relevance };
    })
    .sort((a, b) => b.priority - a.priority || b.relevance - a.relevance || a.item.title.localeCompare(b.item.title, "ko-KR"))
    .map(row => row.item);
}

export function videoResults(videos, query, requestedTopic, requestedPage, requestedCollection = "") {
  const terms = searchTerms(query);
  const { collection, topic } = videoFilter(requestedCollection, requestedTopic);
  const filtered = videos.filter(video => {
    if (topic && video.topic !== topic) return false;
    if (collection && !Object.hasOwn(videoCollections[collection].topics, video.topic)) return false;
    const text = normalizeSearch([video.title, video.channel, video.context, videoTopics[video.topic]].join(" "));
    return matchesQuery(text, terms);
  });
  const pageSize = 12;
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const page = Math.min(pages, Math.max(1, requestedPage || 1));
  const start = (page - 1) * pageSize;
  return { items: filtered.slice(start, start + pageSize), count: filtered.length, page, pages };
}

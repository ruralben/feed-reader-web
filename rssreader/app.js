"use strict";
/* Feed Reader front end. Talks to server.py on the same address; no third-party requests. */

/* ---------- recommended feeds (every address returned live stories when tested on November 4, 2026) ---------- */
const GN = (q) => "https://news.google.com/rss/search?q=" + q + "+when:7d&hl=en-US&gl=US&ceid=US:en";
const RECS = [
  {g: "Small-town residents (blogs by people promoting their own communities)", note: "Personal blogs and newsletters by people who live in small towns and write about local people, places and community life. Each returned live stories when tested on November 4, 2026.", items: [
    ["This Stays Here", "https://nicolebaart.substack.com/feed", "Nicole Baart on neighbors and community in a small Iowa town"],
    ["Exit 18", "https://ironchefredneck.substack.com/feed", "James Snyder on the people, places and food of a town of 378"],
    ["You Live Where?", "https://juliannecouch.substack.com/feed", "Julianne Couch on small-town life in the rural Midwest and Wyoming"],
    ["Ozarks history blog", "https://ozarks-history.blogspot.com/feeds/posts/default", "Larry Wood on the history of small Missouri towns"],
    ["Becky McCray", "https://www.beckymccray.com/feed", "A small-town Oklahoma business owner on helping her community thrive"],
    ["Rural Magic", "https://sararamsey.substack.com/feed", "Sara Ramsey on life back in her tiny Iowa hometown after two decades in San Francisco"],
    ["Letters from the Prairie", "https://lettersfromtheprairie.substack.com/feed", "Reagan Dregge, personal letters from Blooming Prairie, Minnesota"],
    ["The McLeod County Citizen", "https://jonahheuer.substack.com/feed", "Jonah Heuer's local newsletter on Glencoe and McLeod County, Minnesota"],
    ["Why I Stay", "https://piecemaker.substack.com/feed", "Sarah Scull, essays on staying put in a small Iowa town of about 7,500"],
    ["HeidiTown", "https://www.heiditown.com/feed", "A Nebraska blogger visiting and promoting small towns and local events (includes some sponsored travel posts)"]]},
  {g: "Google News searches", note: "Search feeds that refill daily. The first three are the exact searches Rural Narrative Watch runs each Monday; the other four extend them to Wisconsin, Iowa and the Dakotas.", items: [
    ["rural Minnesota", GN("rural+Minnesota"), "Search: rural Minnesota, past 7 days"],
    ["\"Greater Minnesota\"", GN("%22Greater+Minnesota%22"), "Search: \"Greater Minnesota\", past 7 days"],
    ["\"small town\" Minnesota", GN("%22small+town%22+Minnesota"), "Search: \"small town\" Minnesota, past 7 days"],
    ["rural Wisconsin", GN("rural+Wisconsin"), "Search: rural Wisconsin, past 7 days"],
    ["rural Iowa", GN("rural+Iowa"), "Search: rural Iowa, past 7 days"],
    ["rural North Dakota", GN("rural+%22North+Dakota%22"), "Search: rural \"North Dakota\", past 7 days"],
    ["rural South Dakota", GN("rural+%22South+Dakota%22"), "Search: rural \"South Dakota\", past 7 days"]]},
  {g: "State and regional news (the tool's media voice)", note: "Outlets named in the Rural Narrative Watch weekly scan prompt.", items: [
    ["Minnesota Reformer", "https://minnesotareformer.com/feed/localFeed/", "State politics and policy"],
    ["Wisconsin Examiner", "https://wisconsinexaminer.com/feed/localFeed/", "Wisconsin state news"],
    ["Iowa Capital Dispatch", "https://iowacapitaldispatch.com/feed/localFeed/", "Iowa state news"],
    ["South Dakota Searchlight", "https://southdakotasearchlight.com/feed/localFeed/", "South Dakota state news"],
    ["North Dakota Monitor", "https://northdakotamonitor.com/feed/localFeed/", "North Dakota state news"],
    ["MPR News", "https://www.mprnews.org/feed/homepage", "Minnesota Public Radio, homepage stories"],
    ["Star Tribune", "https://www.startribune.com/rss", "Minneapolis daily, top stories"],
    ["InForum (Forum News)", "https://www.inforum.com/index.rss", "Fargo-Moorhead and the surrounding region"],
    ["Agweek", "https://www.agweek.com/index.rss", "Agriculture news for ND, MN and the Dakotas"],
    ["Post Bulletin", "https://www.postbulletin.com/index.rss", "Rochester and southeast Minnesota"],
    ["Marshall Independent", "https://www.marshallindependent.com/feed", "Southwest Minnesota"],
    ["Sahan Journal", "https://sahanjournal.com/feed/", "Minnesota immigrant communities"],
    ["Stateline", "https://stateline.org/feed/localFeed/", "State policy reporting from Pew"]]},
  {g: "Advocacy and research (the tool's advocacy and researcher voices)", note: "Organizations the scan prompt names, plus people on its proposed researcher list who run a working feed. Slower, but each posts every few weeks.", items: [
    ["Housing Assistance Council", "https://ruralhome.org/feed/", "Rural housing research and policy"],
    ["Center for Rural Policy and Development", "https://www.ruralmn.org/feed/", "Minnesota rural policy research"],
    ["Center on Rural Innovation", "https://ruralinnovation.us/feed", "Rural tech and remote work (Matt Dunne)"],
    ["Minnesota Farmers Union", "https://mfu.org/feed/", "Farm and rural policy"],
    ["Rural Policy Research Institute", "https://rupri.org/feed/", "RUPRI policy analysis"],
    ["Carsey School of Public Policy", "https://carsey.unh.edu/rss.xml", "Rural demography research"],
    ["NADO", "https://www.nado.org/feed/", "Regional development organizations"],
    ["Rural Sociological Society", "https://ruralsociology.org/feed/", "Professional society news"],
    ["Headwaters Economics", "https://headwaterseconomics.org/feed/", "Western rural economies (Megan Lawson)"],
    ["Economic Innovation Group", "https://eig.org/feed/", "Place-based economics (Kenan Fikri)"],
    ["Deep Midwest", "https://rleonard.substack.com/feed", "Bob Leonard's newsletter on Midwest politics and culture"]]}
];
const NOT_FOUND_NOTE = "Not included because no working feed was found: Blandin Foundation, USDA Rural Development, USDA Economic Research Service, Rural Health Info Hub, Minneapolis Fed, Brookings. Center for Rural Affairs and Minnesota Housing do have feeds, but neither has posted in over a year.";

/* known replacements, found when every feed in the list was tested on November 4, 2026 */
const REPL = [
  {m: /junk\s*charts/i, url: "https://www.junkcharts.com/rss/", title: "Junk Charts", why: "The old Typepad address no longer works. The site's own feed is current."},
  {m: /aaron\s*gleeman/i, url: "https://www.aarongleeman.com/rss/", title: "AaronGleeman.com", why: "The FeedBurner copy stopped years ago. The site's own feed is current."},
  {m: /canis\s*hoopus/i, url: "https://www.canishoopus.com/rss/index.xml", title: "Canis Hoopus", why: "The FeedBurner copy stopped. The site's own feed is current."},
  {m: /daily\s*norseman/i, url: "https://www.dailynorseman.com/rss/index.xml", title: "Daily Norseman", why: "The FeedBurner copy stopped. The site's own feed is current."},
  {m: /probably\s*overthinking/i, url: "https://allendowney.substack.com/feed", title: "Probably Overthinking It", why: "The blog moved to Substack."},
  {m: /fivethirtyeight/i, url: "https://abcnews.go.com/abcnews/politicsheadlines", title: "Politics, ABC News", why: "FiveThirtyEight's feed ended when ABC closed the site. This is the closest match."}
];
const NOTES = [
  {m: /vikings\s*gab/i, text: "The old domain now serves an unrelated site. Safe to delete."}
];

/* ---------- state ---------- */
const S = {tab: "reader", view: "unread", scope: {type: "all", value: null}, q: "", sel: null,
  feeds: [], saved: 0, unread: 0, refresh: {running: false, done: 0, total: 0, last: 0},
  stories: [], more: false, loading: false, expanded: new Set(), full: {}, sticky: new Set(),
  open: new Set(), adminTab: "feeds", statusFilter: "all", aq: "", picked: new Set(), recFolder: "Recommended",
  addErrors: [], busy: "", keep: new Set(), drag: null, gclosed: new Set(), tag: "", topic: "", tags: [], sf: {year: "", basis: "pub", feed: ""}, facets: null, total: null};
try { JSON.parse(localStorage.getItem("fr-keep") || "[]").forEach(i => S.keep.add(i)); } catch (e) {}
S.ign = new Set(); S.showIgn = false;
try { JSON.parse(localStorage.getItem("fr-ignored") || "[]").forEach(u => S.ign.add(u)); } catch (e) {}
function saveIgn() { try { localStorage.setItem("fr-ignored", JSON.stringify([...S.ign])); } catch (e) {} }
let listToken = 0, firstLoad = true;

/* ---------- helpers ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
const safeHref = u => /^https?:\/\//i.test(u || "") ? u : "";
const feedOf = id => S.feeds.find(f => f.id === id);
const HUES = 10;
let hueMap = {};
try { hueMap = JSON.parse(localStorage.getItem("fr-hues") || "{}") || {}; } catch (e) {}
function hueOf(folder) {
  if (!folder) return "";
  const top = folder.split(" / ")[0];
  if (!(top in hueMap)) {
    const used = new Array(HUES).fill(0);
    Object.values(hueMap).forEach(h => { if (h >= 0 && h < HUES) used[h]++; });
    hueMap[top] = used.indexOf(Math.min(...used));
    try { localStorage.setItem("fr-hues", JSON.stringify(hueMap)); } catch (e) {}
  }
  return " hued hue" + hueMap[top];
}
const nowSec = () => Date.now() / 1000;
const folderOk = (f, v) => f === v || f.startsWith(v + " / ");

async function api(path, body) {
  const opt = body === undefined ? {} : {method: "POST", headers: {"X-Requested-With": "RSSReader", "Content-Type": "application/json"}, body: JSON.stringify(body)};
  const r = await fetch(path, opt);
  let d = {};
  try { d = await r.json(); } catch (e) {}
  if (!r.ok) throw new Error(d.error || ("Server error " + r.status));
  return d;
}
function clock(d) {
  return d.toLocaleTimeString("en-US", {hour: "numeric", minute: "2-digit"}).replace(" AM", "am").replace(" PM", "pm");
}
function fmtTime(sec) {
  if (!sec) return "";
  const d = new Date(sec * 1000), n = new Date();
  if (d.toDateString() === n.toDateString()) return "Today, " + clock(d);
  const o = {month: "short", day: "numeric"};
  if (d.getFullYear() !== n.getFullYear()) o.year = "numeric";
  return d.toLocaleDateString("en-US", o) + ", " + clock(d);
}
function fmtAge(sec) {
  if (!sec) return "no stories";
  const d = Math.floor((nowSec() - sec) / 86400);
  if (d < 1) return "today";
  if (d === 1) return "yesterday";
  if (d < 60) return d + " days ago";
  if (d < 700) return Math.round(d / 30) + " months ago";
  return Math.round(d / 365) + " years ago";
}
let toastTimer;
function toast(msg, label, fn) {
  const t = $("#toast");
  t.innerHTML = "<span>" + esc(msg) + "</span>" + (fn ? '<button id="toastBtn">' + esc(label || "Undo") + "</button>" : "");
  t.classList.add("on");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("on"), fn ? 8000 : 3500);
  if (fn) $("#toastBtn").onclick = () => { t.classList.remove("on"); fn(); };
}
function openModal(html, onclick) {
  const m = $("#modal");
  m.innerHTML = html;
  m.onclick = onclick || null;
  $("#overlay").classList.add("on");
}
function closeModal() { $("#overlay").classList.remove("on"); }
function askText(title, label, initial, ok) {
  openModal('<header><h3>' + esc(title) + '</h3></header><div class="mb"><label for="askIn" class="hint">' + esc(label) + '</label>' +
    '<input id="askIn" class="search" type="text" value="' + esc(initial || "") + '"></div>' +
    '<div class="mf"><button class="btn" data-close="1">Cancel</button><button class="btn primary" id="askOk">OK</button></div>',
    e => { if (e.target.closest("[data-close]")) closeModal(); if (e.target.id === "askOk") submit(); });
  const inp = $("#askIn");
  inp.focus(); inp.select();
  inp.onkeydown = e => { if (e.key === "Enter") submit(); };
  function submit() { const v = inp.value.trim(); if (!v) return; closeModal(); ok(v); }
}

/* ---------- feed status (worked out from the live data) ---------- */
function replFor(f) {
  const r = REPL.find(x => x.m.test(f.title) || x.m.test(f.xml_url));
  return r && r.url !== f.xml_url ? r : null;
}
function statusOf(f) {
  if (f.error) return /\b(401|403|429)\b|forbidden|too many/i.test(f.error) ? "blocked" : "error";
  if (!f.last_fetch) return "new";
  if (!f.total || (f.newest && nowSec() - f.newest > 365 * 86400)) return "stale";
  return "ok";
}
const ST = {ok: "Working", stale: "Quiet", error: "Not working", blocked: "Blocked", new: "Waiting"};
const pill = s => '<span class="pill ' + s + '">' + ST[s] + "</span>";
function needsAttention(f) { return !S.keep.has(f.id) && (replFor(f) || statusOf(f) !== "ok" && statusOf(f) !== "new"); }
function saveKeep() { try { localStorage.setItem("fr-keep", JSON.stringify([...S.keep])); } catch (e) {} }

/* ---------- loading ---------- */
async function loadFeeds() {
  const d = await api("api/feeds");
  S.feeds = d.feeds; S.saved = d.saved; S.unread = d.unread; S.refresh = d.refresh;
  S.feeds.sort((x, y) => (x.pos || 0) - (y.pos || 0));
  S.feeds.forEach(f => { f.status = statusOf(f); });
  return d;
}
function scopeParams() {
  const p = new URLSearchParams(), sc = S.scope;
  if (sc.type === "saved") p.set("view", "saved");
  else if (S.view === "unread") p.set("view", "unread");
  if (sc.type === "feed") p.set("feed", sc.value);
  if (sc.type === "folder") p.set("folder", sc.value);
  if (S.q) p.set("q", S.q);
  if (sc.type === "saved" && S.tag) p.set("tag", S.tag);
  if (sc.type === "saved" && S.topic) p.set("topic", S.topic);
  if (sc.type === "saved") {
    if (S.sf.year) { p.set("year", S.sf.year); p.set("ybasis", S.sf.basis === "saved" ? "saved" : "pub"); }
    if (S.sf.feed) p.set("feed", S.sf.feed);
  }
  return p;
}
async function loadStories(append) {
  const token = ++listToken;
  const p = scopeParams();
  p.set("limit", "50");
  if (append) p.set("offset", String(S.stories.length));
  S.loading = true;
  try {
    const d = await api("api/stories?" + p.toString());
    if (token !== listToken) return;
    S.stories = append ? S.stories.concat(d.stories) : d.stories;
    S.more = d.more;
    if (d.total != null) { S.total = d.total; const ct = $("#sfCount"); if (ct) ct.textContent = savedCountText(); }
  } catch (e) {
    if (token !== listToken) return;
    toast("Could not load stories: " + e.message);
  }
  S.loading = false;
  renderList();
}

/* ---------- reader: nav ---------- */
function allFolders() {
  const set = new Set(), rank = {};
  S.feeds.forEach(f => {
    if (!f.folder) return;
    const parts = f.folder.split(" / ");
    for (let i = 1; i <= parts.length; i++) {
      const k = parts.slice(0, i).join(" / ");
      set.add(k);
      rank[k] = Math.min(rank[k] == null ? 1e9 : rank[k], f.pos || 0);
    }
  });
  const key = k => { const p = k.split(" / "); return p.map((_, i) => rank[p.slice(0, i + 1).join(" / ")]); };
  return [...set].sort((x, y) => {
    const kx = key(x), ky = key(y);
    for (let i = 0; i < Math.max(kx.length, ky.length); i++) {
      if (kx[i] == null) return -1;
      if (ky[i] == null) return 1;
      if (kx[i] !== ky[i]) return kx[i] - ky[i];
    }
    return 0;
  });
}
const unreadIn = fn => S.feeds.filter(fn).reduce((n, f) => n + (f.unread || 0), 0);
function feedRow(f, depth) {
  const n = f.unread;
  const flag = (f.status === "error") ? '<span class="warn-dot bad" title="Not working: see Settings"></span>' :
    (f.status === "stale" || f.status === "blocked") ? '<span class="warn-dot" title="Check in Settings"></span>' : "";
  return '<div draggable="true" data-dragfeed="' + f.id + '" class="nav-row feed' + hueOf(f.folder) + (depth < 0 ? " top" : depth ? " deep" : "") + (S.scope.type === "feed" && S.scope.value === f.id ? " sel" : "") + (fadeSet.has(f.id) && !(f.unread > 0) ? " fadeout" : "") + '" data-feed="' + f.id + '">' + flag +
    '<span class="name">' + esc(f.title) + "</span>" + (n ? '<span class="count">' + n + "</span>" : "") + "</div>";
}
const byName = (x, y) => (x.title || "").localeCompare(y.title || "", "en", {sensitivity: "base", numeric: true});
/* With "Unread" chosen at the bottom of the panel, each folder lists only feeds that have unread stories (plus ones you just read, so rows do not jump). Folders always show. */
let navVis = null, navMode = "unread";
try { navMode = localStorage.getItem("fr-navmode") === "all" ? "all" : "unread"; } catch (e) {}
/* A feed whose last unread story was just read fades out of the list (fadeSet), then is removed. */
const fadeSet = new Set(), navSeen = new Map();
function computeNavVis() {
  if (navMode !== "unread" || !(S.unread > 0 || S.sticky.size > 0 || fadeSet.size > 0)) return null;
  return f => f.unread > 0 || fadeSet.has(f.id);
}
function trackFades() {
  S.feeds.forEach(f => {
    if (navMode === "unread" && navSeen.get(f.id) > 0 && !(f.unread > 0) && !fadeSet.has(f.id)) {
      fadeSet.add(f.id);
      setTimeout(() => { fadeSet.delete(f.id); if (S.tab === "reader") renderNav(); }, 1800);
    }
    navSeen.set(f.id, f.unread || 0);
  });
}
/* A folder is open when you opened it, or (in Unread mode) when it holds feeds with unread stories, unless you closed it yourself. */
const nclosed = new Set();
function isOpen(name) {
  if (nclosed.has(name)) return false;
  return S.open.has(name) || !!(navVis && S.feeds.some(f => folderOk(f.folder, name) && navVis(f)));
}
/* On page load and after Refresh: open the folders again (every folder in All mode, folders with unread stories in Unread mode). */
function uncollapse() {
  nclosed.clear();
  if (navMode === "unread") S.open.clear();   /* Unread mode: only folders with unread stories (and the one you are viewing) stay open */
  allFolders().forEach(f => {
    const hasUnread = S.feeds.some(x => folderOk(x.folder, f) && x.unread);
    if (navMode === "all" || hasUnread) S.open.add(f);
  });
  const sc = S.scope, here = sc.type === "folder" ? sc.value : sc.type === "feed" ? (feedOf(sc.value) || {}).folder : "";
  if (here) { const p = here.split(" / "); for (let i = 1; i <= p.length; i++) S.open.add(p.slice(0, i).join(" / ")); }
}
function folderBlock(name, depth, folders) {
  const own = S.feeds.filter(f => f.folder === name && (!navVis || navVis(f))).sort(byName);
  const subs = folders.filter(f => f.startsWith(name + " / ") && f.split(" / ").length === depth + 2);
  const open = isOpen(name), label = name.split(" / ").pop();
  const n = unreadIn(f => folderOk(f.folder, name));
  let h = '<div draggable="true" data-dragfolder="' + esc(name) + '" class="nav-row folder' + hueOf(name) + (depth ? " deep" : "") + (S.scope.type === "folder" && S.scope.value === name ? " sel" : "") + '" data-folder="' + esc(name) + '">' +
    '<button class="chev" aria-expanded="' + open + '" aria-label="Toggle ' + esc(label) + '" data-chev="' + esc(name) + '">&#9656;</button>' +
    '<span class="name">' + esc(label) + "</span>" + (n ? '<span class="count">' + n + "</span>" : "") + "</div>";
  if (open) { own.forEach(f => h += feedRow(f, depth)); subs.forEach(s => h += folderBlock(s, depth + 1, folders)); }
  return h;
}
function renderNav() {
  const folders = allFolders();
  trackFades();
  document.title = "Feed Reader" + (S.unread > 0 ? " (" + S.unread + ")" : "");
  navVis = computeNavVis();
  let h = '<div class="nav-row' + (S.scope.type === "all" ? " sel" : "") + '" data-scope="all"><span class="name">All stories</span>' + (S.unread ? '<span class="count">' + S.unread + "</span>" : "") + "</div>" +
    '<div class="nav-row' + (S.scope.type === "saved" ? " sel" : "") + '" data-scope="saved"><span class="name">&#9733; Saved</span><span class="count quiet">' + S.saved + '</span></div><div class="nav-sep"></div>';
  S.feeds.filter(f => !f.folder && (!navVis || navVis(f))).sort(byName).forEach(f => h += feedRow(f, -1));
  folders.filter(f => !f.includes(" / ")).forEach(f => h += folderBlock(f, 0, folders));
  h += '<div class="nav-foot"><div class="footrow"><div class="seg" role="group" aria-label="Feeds shown in this list"><button data-navmode="all" aria-pressed="' + (navMode === "all") + '">All</button><button data-navmode="unread" aria-pressed="' + (navMode === "unread") + '">Unread</button></div></div>' + (navVis ? '<p class="hint navnote">Folders show only feeds with unread stories.</p>' : "") + "</div>";
  $("#nav").innerHTML = h;
}

/* ---------- reader: toolbar + story cards ---------- */
function scopeTitle() {
  const sc = S.scope;
  if (sc.type === "all") return "All stories";
  if (sc.type === "saved") return "Saved stories";
  if (sc.type === "folder") return sc.value.split(" / ").pop();
  if (sc.type === "feed") return (feedOf(sc.value) || {}).title || "";
  return "Stories";
}
function scopeUnread() {
  const sc = S.scope;
  if (sc.type === "feed") return (feedOf(sc.value) || {}).unread || 0;
  if (sc.type === "folder") return unreadIn(f => folderOk(f.folder, sc.value));
  return S.unread;
}
function savedCountText() {
  const f = S.sf, filtered = !!(f.year || f.feed || S.tag || S.topic || S.q);
  if (S.total == null) return "";
  return (filtered ? "Showing " : "") + S.total.toLocaleString() + " saved " + (S.total === 1 ? "story" : "stories") + (filtered ? " that match" : "");
}
function savedFilterHtml() {
  const fc = S.facets || {years_pub: [], years_saved: [], sources: []}, f = S.sf;
  const years = fc.years_pub;   /* the year filter always means the date a story was published */
  return '<div class="row filters" role="group" aria-label="Browse saved stories">' +
    '<label class="sr" for="sfYear">Year</label><select id="sfYear"><option value="">All years</option>' + years.map(y => '<option value="' + esc(y.y) + '"' + (f.year === y.y ? " selected" : "") + ">" + esc(y.y) + " (" + y.n + ")</option>").join("") + "</select>" +
    '<label class="sr" for="sfSource">Source</label><select id="sfSource"><option value="">All sources</option>' + fc.sources.map(x => '<option value="' + x.id + '"' + (String(f.feed) === String(x.id) ? " selected" : "") + ">" + esc(x.title) + " (" + x.n + ")</option>").join("") + "</select>" +
    '<button class="btn small" id="sfClear">Clear filters</button></div>' +
    '<div class="nbline"><span id="sfCount" class="hint" role="status">' + esc(savedCountText()) + "</span></div>";
}
function renderToolbar() {
  const saved = S.scope.type === "saved", un = scopeUnread();
  $("#toolbar").innerHTML = '<div class="row"><button class="btn small" id="backBtn" aria-label="Back to the feed list" title="Back to the feed list">&larr;</button><h2>' + esc(scopeTitle()) + "</h2>" +
    (saved ? '<button class="btn small" id="exportBtn">Export saved</button>' : "") +
    "</div>" +
    '<div class="row">' + (saved ? "" : '<div class="seg" role="group" aria-label="Show"><button data-view="all" aria-pressed="' + (S.view === "all") + '">All</button><button data-view="unread" aria-pressed="' + (S.view === "unread") + '">Unread</button></div>') +
    '<button class="btn small" id="refreshBtn" aria-label="Check all feeds for new stories"' + (S.refresh.running ? " disabled" : "") + ">&#8635; Refresh</button>" +
    (saved ? "" : '<button class="btn small" id="markAll"' + (un ? "" : " disabled") + ">Mark all as read" + (un ? " (" + un + ")" : "") + "</button>") +
    '<label class="sr" for="q">Search stories</label><input class="search" id="q" type="search" placeholder="' + (saved ? "Keyword in title or text" : "Search stories") + '" value="' + esc(S.q) + '"></div>' + (saved ? savedFilterHtml() : "") +
    (saved ? "" : '<label class="hint autoread"><input type="checkbox" id="autoRead"' + (autoReadOn() ? " checked" : "") + '> Mark stories as read when I scroll past them</label>');
  if (saved && !S.tagsLoaded) loadSavedTags();
  const ar = $("#autoRead"); if (ar) ar.onchange = () => { try { localStorage.setItem("fr-autoread", ar.checked ? "1" : "0"); } catch (e) {} };
  let t;
  $("#q").oninput = e => { S.q = e.target.value; clearTimeout(t); t = setTimeout(() => loadStories(false), 250); };
}
function cardHtml(s) {
  const open = S.expanded.has(s.id), full = S.full[s.id];
  const link = safeHref(s.link);
  let body;
  if (open) {
    body = '<div class="full">' + (full === undefined ? '<p class="hint">Loading the full story…</p>' : '<div class="body">' + (full.content || "<p>(This story has no text in its feed.)</p>") + "</div>") + "</div>" +
      '<div class="acts"><button class="more-btn" data-less="' + esc(s.id) + '">Show less</button></div>';
  } else {
    body = (s.snippet ? '<p class="pv">' + esc(s.snippet) + "</p>" : "") +
      (s.more || !s.snippet ? '<div class="acts"><button class="more-btn" data-more="' + esc(s.id) + '">Read more &darr;</button></div>' : "");
  }
  return '<article class="scard ' + (s.is_read ? "read" : "unread") + (S.sel === s.id ? " sel" : "") + '" data-card="' + esc(s.id) + '">' +
    '<div class="fh' + hueOf((feedOf(s.feed_id) || {}).folder) + '"><span>' + esc(s.feed_title) + '</span><span class="sp"></span>' +
    '<button class="step" data-step="up" aria-label="Top of this story, or the previous story" title="Top of this story, or the previous story">&#9650;</button>' +
    '<button class="step" data-step="down" aria-label="Next story" title="Next story">&#9660;</button>' +
    '<button class="star" data-star="' + esc(s.id) + '" aria-pressed="' + !!s.saved + '" aria-label="' + (s.saved ? "Remove from saved" : "Save story") + '">' + (s.saved ? "&#9733;" : "&#9734;") + "</button></div>" +
    '<div class="inner"><div class="hd"><div class="hdt"><h3>' + (link ? '<a href="' + esc(link) + '" target="_blank" rel="noopener noreferrer">' + esc(s.title) + "</a>" : esc(s.title)) + "</h3>" +
    '<div class="byl">' + esc(fmtTime(s.published)) + (s.author ? " &middot; " + esc(s.author) : "") + "</div>" +
    "</div>" +
    (!open && s.image ? '<img class="thumb" src="' + esc(s.image) + '" alt="" loading="lazy" referrerpolicy="no-referrer">' : "") + "</div>" + body +
    '<div class="acts"><button class="btn small" data-toggleread="' + esc(s.id) + '">Mark as ' + (s.is_read ? "unread" : "read") + "</button>" +
    (link ? '<a class="btn small" href="' + esc(link) + '" target="_blank" rel="noopener noreferrer">Open original</a>' : "") +
    '<button class="btn small savebtn" data-star="' + esc(s.id) + '" aria-pressed="' + !!s.saved + '">' + (s.saved ? "&#9733; Saved" : "Save") + "</button></div></div></article>";
}
function visibleStories() {
  return S.stories.filter(s => S.scope.type === "saved" || S.view !== "unread" || !s.is_read || S.sticky.has(s.id));
}
function renderList() {
  const a = visibleStories(), el = $("#list");
  if (!a.length) {
    el.innerHTML = '<div class="empty">' + (S.loading ? "Loading…" : S.scope.type === "saved" ? (S.tag ? "No saved stories with that tag." : "No saved stories yet. Click the star on any story.") :
      S.q ? "No stories match your search." : S.view === "unread" ? "You are all caught up." : "No stories here yet.") + "</div>";
    return;
  }
  el.innerHTML = a.map(cardHtml).join("") + (S.more ? '<button class="btn more" id="loadMore">Load more stories</button>' : "") +
    '<div class="endpad" aria-hidden="true"></div>';   /* blank space (a third of the window) so the last story can scroll up and be marked read */
  lastTop = el.scrollTop;
}
function renderOne(id) {
  const s = S.stories.find(x => x.id === id), el = document.querySelector('[data-card="' + CSS.escape(id) + '"]');
  if (s && el) el.outerHTML = cardHtml(s); else renderList();
}
function renderReader() { renderNav(); renderToolbar(); renderList(); }

/* ---------- mark as read when scrolled past ---------- */
let lastTop = 0, scrollQueued = false;
function autoReadOn() { try { return localStorage.getItem("fr-autoread") !== "0"; } catch (e) { return true; } }
async function markPassed() {
  scrollQueued = false;
  const list = $("#list");
  if (!autoReadOn() || S.tab !== "reader" || S.scope.type === "saved") { lastTop = list.scrollTop; return; }
  const down = list.scrollTop > lastTop;
  lastTop = list.scrollTop;
  const atBottom = list.scrollHeight > list.clientHeight + 4 && list.scrollTop + list.clientHeight >= list.scrollHeight - 3;
  if (!down && !atBottom) return;
  const box = list.getBoundingClientRect(), edge = box.top + 2, ids = [];
  list.querySelectorAll(".scard.unread").forEach(el => {
    const r = el.getBoundingClientRect();
    /* passed the top edge, or (at the very bottom, where nothing can scroll past) fully on screen */
    if (r.bottom < edge || (atBottom && r.bottom <= box.bottom + 2)) ids.push(el.dataset.card);
  });
  if (!ids.length) return;
  ids.forEach(id => {
    const s = S.stories.find(x => x.id === id);
    if (!s || s.is_read) return;
    s.is_read = 1; S.sticky.add(id); bump(s.feed_id, -1);
    const el = document.querySelector('[data-card="' + CSS.escape(id) + '"]');
    if (el) { el.classList.remove("unread"); el.classList.add("read"); const b = el.querySelector("[data-toggleread]"); if (b) b.textContent = "Mark as unread"; }
  });
  renderNav(); renderToolbar();
  try { await api("api/read", {ids, read: true}); } catch (e) { toast("Could not save read status: " + e.message); }
}
/* Clicking into a story (or the empty pane when everything already fits on screen) counts as reading it,
   so a short list that cannot scroll can still be marked read. */
$("#list").addEventListener("click", e => {
  if (!autoReadOn() || S.tab !== "reader" || S.scope.type === "saved") return;
  if (e.target.closest("button")) return;
  const list = $("#list"), card = e.target.closest(".scard");
  if (card) { if (card.classList.contains("unread")) setRead(card.dataset.card, true); return; }
  if (list.scrollHeight <= list.clientHeight + 4) list.querySelectorAll(".scard.unread").forEach(el => setRead(el.dataset.card, true));
});
$("#list").addEventListener("scroll", () => {
  if (scrollQueued) return;
  scrollQueued = true; setTimeout(markPassed, 120);
}, {passive: true});

/* ---------- reader: actions ---------- */
function bump(feedId, delta) {
  const f = feedOf(feedId);
  if (f) f.unread = Math.max(0, (f.unread || 0) + delta);
  S.unread = Math.max(0, S.unread + delta);
}
async function setRead(id, read) {
  const s = S.stories.find(x => x.id === id);
  if (!s || !!s.is_read === read) return;
  s.is_read = read ? 1 : 0;
  if (read) S.sticky.add(id); else S.sticky.delete(id);
  bump(s.feed_id, read ? -1 : 1);
  renderNav(); renderToolbar(); renderOne(id);
  try { await api("api/read", {ids: [id], read}); } catch (e) { toast("Could not save that change: " + e.message); }
}
function cardTop(id) {
  const el = document.querySelector('[data-card="' + CSS.escape(id) + '"]'), l = $("#list");
  return el && l ? el.getBoundingClientRect().top - l.getBoundingClientRect().top : null;
}
async function expand(id) {
  const list = $("#list"), t0 = cardTop(id);
  /* keep the story where it was on screen, so it opens downward instead of the page jumping */
  const pin = () => { const t = cardTop(id); if (t0 != null && t != null && Math.abs(t - t0) > 1) list.scrollTop += t - t0; return list.scrollTop; };
  S.expanded.add(id); S.sel = id;
  renderOne(id); pin();
  setRead(id, true);
  let st = pin();
  if (S.full[id] === undefined) {
    try { S.full[id] = await api("api/story?id=" + encodeURIComponent(id)); } catch (e) { S.full[id] = {content: "<p>Could not load this story: " + esc(e.message) + "</p>"}; }
    const untouched = Math.abs(list.scrollTop - st) < 2;   /* only re-pin if you have not scrolled while it loaded */
    renderOne(id);
    if (untouched) pin();
  }
}
function collapse(id) {
  S.expanded.delete(id);
  renderOne(id);
  const el = document.querySelector('[data-card="' + CSS.escape(id) + '"]');
  if (el) el.scrollIntoView({block: "nearest"});
}
async function toggleSave(id) {
  const s = S.stories.find(x => x.id === id);
  if (!s) return;
  s.saved = s.saved ? 0 : 1;
  S.saved += s.saved ? 1 : -1;
  renderNav(); renderOne(id);
  try { await api("api/save", {id, saved: !!s.saved}); toast(s.saved ? "Saved" : "Removed from saved"); }
  catch (e) { toast("Could not save that change: " + e.message); }
}
/* Phone layout (narrow screens): two screens. The feed list comes first; tapping a feed (or All stories) opens its stories, with a
   Back arrow (and the phone's own Back button) returning to the list. Wide screens show both side by side and ignore all this. */
const phoneMq = matchMedia("(max-width:720px)");
function phoneSet(on) { $("#reader").classList.toggle("phone-stories", on); document.body.classList.toggle("ps", on); document.body.classList.remove("hdr-off"); }
/* Tablet and phone: the tall header (title, tabs, buttons) slides away while you scroll down through stories and comes back when you scroll up. */
(function () {
  const mq = matchMedia("(max-width:1000px)");
  let last = 0, at = 0;
  $("#list").addEventListener("scroll", () => {
    if (!mq.matches || S.tab !== "reader") { document.body.classList.remove("hdr-off"); return; }
    const y = $("#list").scrollTop, now = Date.now();
    if (now - at < 350) { last = y; return; }
    if (y > 80 && y > last + 12) { document.body.classList.add("hdr-off"); at = now; }
    else if (y < 30 || y < last - 40) { document.body.classList.remove("hdr-off"); at = now; }
    last = y;
  }, {passive: true});
})();   /* "ps" hides the tall header so stories get the whole screen */
function phoneShowStories() {
  if (!phoneMq.matches || $("#reader").classList.contains("phone-stories")) return;
  phoneSet(true);
  try { history.pushState({fr: "stories"}, ""); } catch (e) {}
}
function phoneShowFeeds() { phoneSet(false); renderNav(); }
function phoneBack() { if (history.state && history.state.fr === "stories") history.back(); else phoneShowFeeds(); }
window.addEventListener("popstate", () => { if ($("#reader").classList.contains("phone-stories")) phoneShowFeeds(); });
function setScope(type, value) {
  S.scope = {type, value: value == null ? null : value};
  S.sticky.clear(); S.expanded.clear(); S.q = ""; S.sel = null; S.tag = ""; S.topic = ""; S.sf = {year: "", basis: "pub", feed: ""}; S.total = null;
  syncTabs();
  phoneShowStories(); document.body.classList.remove("hdr-off");
  renderNav(); renderToolbar(); $("#list").innerHTML = '<div class="empty">Loading…</div>';
  loadStories(false); $("#list").scrollTop = 0;
}
async function markAll() {
  const sc = S.scope, body = {};
  if (sc.type === "feed") body.feed = sc.value;
  if (sc.type === "folder") body.folder = sc.value;
  try {
    const d = await api("api/mark_all", body);
    await loadFeeds();
    S.stories.forEach(s => { if (d.ids.includes(s.id)) { s.is_read = 1; } });
    S.sticky.clear();
    renderNav(); renderToolbar(); renderList();
    if (S.view === "unread") loadStories(false);
    toast("Marked " + d.ids.length + " stories as read", "Undo", async () => {
      await api("api/read", {ids: d.ids, read: false});
      await loadFeeds(); renderNav(); renderToolbar(); loadStories(false);
    });
  } catch (e) { toast("Could not mark as read: " + e.message); }
}

/* ---------- refresh ---------- */
function renderStatus() {
  const r = S.refresh;
  $("#statusline").textContent = r.running ? (r.total ? "Checking feeds " + r.done + " of " + r.total + "…" : "Checking feeds…") : r.last ? "Updated " + fmtTime(r.last).replace("Today, ", "") : "";
}
async function waitForRefresh(before) {
  const t0 = Date.now();
  for (;;) {
    await new Promise(r => setTimeout(r, 1500));
    try { await loadFeeds(); } catch (e) { break; }
    renderStatus();
    if (S.tab === "reader") renderNav();
    if (!S.refresh.running && S.refresh.last !== before) break;
    if (Date.now() - t0 > 180000) break;
  }
  renderAll(); if (S.tab === "reader") loadStories(false);
}
async function refreshNow() {
  const before = S.refresh.last;
  try { await api("api/refresh", {}); } catch (e) { toast("Could not start refresh: " + e.message); return; }
  S.refresh.running = true; renderToolbar(); renderStatus();
  await waitForRefresh(before);
  uncollapse(); if (S.tab === "reader") renderNav();
  toast("Feeds checked");
}

/* ---------- push: the server tells the page when new stories arrive ---------- */
let pushTimer = 0, pushBusy = false, pushLost = false;
function queuePull() { clearTimeout(pushTimer); pushTimer = setTimeout(pullNew, 1200); }
async function pullNew() {
  if (pushBusy) { queuePull(); return; }
  pushBusy = true;
  try {
    await loadFeeds();
    renderStatus();
    if (S.tab !== "reader") return;
    renderNav();
    const ae = document.activeElement;
    if (!(ae && ae.closest && ae.closest("#toolbar") && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName))) renderToolbar();
    if (S.scope.type === "saved" || S.q || S.loading) return;
    const token = listToken, p = scopeParams();
    p.set("limit", "50");
    const d = await api("api/stories?" + p.toString());
    if (token !== listToken || S.loading) return;
    const have = new Set(S.stories.map(s => s.id));
    const fresh = d.stories.filter(s => !have.has(s.id) && !s.is_read);
    if (!fresh.length) return;
    const list = $("#list"), atTop = list.scrollTop < 30;
    let anchor = null, before = 0;
    if (!atTop) {
      const top = list.getBoundingClientRect().top;
      const el = [...list.querySelectorAll(".scard")].find(c => c.getBoundingClientRect().bottom > top + 1);
      if (el) { anchor = el.dataset.card; before = cardTop(anchor); }
    }
    S.stories = fresh.concat(S.stories).sort((a, b) => (b.published || 0) - (a.published || 0));
    renderList();
    if (anchor) { const now = cardTop(anchor); if (now != null) list.scrollTop += now - before; }
    lastTop = list.scrollTop;
    toast(fresh.length === 1 ? "1 new story" : fresh.length + " new stories");
  } catch (e) {
  } finally { pushBusy = false; }
}
(function () {
  if (!window.EventSource) return;
  const es = new EventSource("api/events");
  es.onmessage = () => queuePull();
  es.onerror = () => { pushLost = true; };
  es.onopen = () => { if (pushLost) { pushLost = false; queuePull(); } };
})();

/* ---------- saved-story filters (years and sources) ---------- */
async function loadSavedTags() {
  try { const d = await api("api/saved_facets"); S.facets = d; S.tags = d.tags || []; S.tagsLoaded = true; if (S.tab === "reader" && S.scope.type === "saved") renderToolbar(); } catch (e) {}
}

/* ---------- export ---------- */
function openExport() {
  openModal('<header><h3>Export saved stories</h3></header><div class="mb"><p class="hint">You have ' + S.saved + ' saved ' + (S.saved === 1 ? "story" : "stories") + '. Each button downloads a file with all of them.</p>' +
    '<div class="exports"><a class="btn" href="api/export?fmt=html" download>Web page (HTML)</a><a class="btn" href="api/export?fmt=md" download>Markdown</a><a class="btn" href="api/export?fmt=csv" download>Spreadsheet (CSV)</a><a class="btn" href="api/export?fmt=json" download>JSON</a></div></div>' +
    '<div class="mf"><button class="btn" data-close="1">Close</button></div>', e => { if (e.target.closest("[data-close]")) closeModal(); });
}

/* ---------- admin ---------- */
function sameUrl(a, b) { return (a || "").replace(/\/+$/, "").toLowerCase() === (b || "").replace(/\/+$/, "").toLowerCase(); }
function folderList() { return allFolders(); }
function folderOptions(sel, extra) {
  const fs = ["", ...folderList()];
  if (extra && !fs.includes(extra)) fs.push(extra);
  if (sel && !fs.includes(sel)) fs.push(sel);
  return fs.map(f => '<option value="' + esc(f) + '"' + (f === sel ? " selected" : "") + ">" + (f === "" ? "Ungrouped" : esc(f)) + "</option>").join("") + '<option value="__new__">New folder…</option>';
}
const countBy = s => S.feeds.filter(f => f.status === s).length;
function hostOf(u) { return (u || "").replace(/^https?:\/\//, "").split("/")[0]; }
function ext(url, text) { const h = safeHref(url); return h ? '<a href="' + esc(h) + '" target="_blank" rel="noopener noreferrer">' + esc(text) + "</a>" : esc(text); }
function feedRowHtml(f, canDrag) {
  return '<tr class="' + hueOf(f.folder).trim() + '"' + (canDrag ? ' draggable="true" data-dragfeed="' + f.id + '"' : "") + '><td>' + (canDrag ? '<span class="grip" title="Drag to reorder" aria-hidden="true">&#8942;&#8942;</span>' : "") + '<input type="checkbox" data-pick="' + f.id + '" aria-label="Select ' + esc(f.title) + '"' + (S.picked.has(f.id) ? " checked" : "") + "></td>" +
    '<td class="nm"><b>' + esc(f.title) + "</b><small>" + feedLinks(f) + (f.error ? ' &middot; <span class="err">' + esc(f.error) + "</span>" : "") + "</small></td>" +
    '<td><select class="rowsel" data-move="' + f.id + '" aria-label="Folder for ' + esc(f.title) + '">' + folderOptions(f.folder) + "</select></td>" +
    "<td>" + pill(f.status) + "</td><td>" + fmtAge(f.newest) + '</td><td class="num">' + (f.unread || "") + "</td>" +
    '<td><button class="btn small" data-rename="' + f.id + '">Rename</button> <button class="btn small danger" data-del="' + f.id + '" aria-label="Delete ' + esc(f.title) + '">Delete</button></td></tr>';
}
function folderKey(name) { return name === "" ? "__none__" : name; }
function groupedRows(list, canDrag, forceOpen) {
  const groups = new Map();
  list.forEach(f => { if (!groups.has(f.folder)) groups.set(f.folder, []); groups.get(f.folder).push(f); });
  const names = [...groups.keys()].sort((x, y) => {
    if (x === "") return -1;
    if (y === "") return 1;
    const px = x.split(" / "), py = y.split(" / ");
    for (let i = 0; i < Math.max(px.length, py.length); i++) {
      if (px[i] == null) return -1;
      if (py[i] == null) return 1;
      const c = px[i].localeCompare(py[i], "en", {sensitivity: "base", numeric: true});
      if (c) return c;
    }
    return 0;
  });
  return names.map(n => {
    const fs = groups.get(n).slice().sort(byName), key = folderKey(n), open = forceOpen || !S.gclosed.has(key);
    const un = fs.reduce((t, f) => t + (f.unread || 0), 0), depth = n ? n.split(" / ").length - 1 : 0;
    return '<tr class="grouprow' + hueOf(n) + '" data-dropinto="' + esc(n) + '"><td colspan="7"><button class="tog" data-gtoggle="' + esc(key) + '" aria-expanded="' + open + '" aria-label="' + (open ? "Close " : "Open ") + esc(n || "Ungrouped") + '">' + (open ? "&minus;" : "+") + "</button>" +
      '<b class="gname d' + Math.min(depth, 3) + '">' + esc(n ? n.split(" / ").pop() : "Ungrouped") + '</b><span class="gn">' + fs.length + " feed" + (fs.length === 1 ? "" : "s") + (un ? " &middot; " + un + " unread" : "") + "</span></td></tr>" +
      (open ? fs.map(f => feedRowHtml(f, canDrag)).join("") : "");
  }).join("");
}
function feedLinks(f) {
  let site = safeHref(f.html_url);
  if (!site) { const m = /^(https?:\/\/[^\/]+)/i.exec(f.xml_url || ""); site = m ? m[1] + "/" : ""; }
  return ext(f.xml_url, hostOf(f.xml_url)) + (site ? " &middot; " + ext(site, "site") : "");
}

async function addFeeds(items, folder) {
  /* items: [{url, title}] */
  const added = [], failed = [];
  for (let i = 0; i < items.length; i++) {
    S.busy = "Adding " + (i + 1) + " of " + items.length + "…"; renderAdmin();
    try { added.push(await api("api/add_feed", {url: items[i].url, title: items[i].title || "", folder})); }
    catch (e) { failed.push({url: items[i].url, msg: e.message}); }
  }
  S.busy = ""; S.addErrors = failed;
  await loadFeeds(); if (folder) S.open.add(folder);
  renderAll();
  /* On the web edition an address is only queued (id 0): GitHub still has to find a feed there, so do not say "Added" yet. */
  const queued = added.filter(a => !a.id), done = added.filter(a => a.id);
  if (queued.length) toast("Not added yet: GitHub is checking " + queued.map(a => a.title).slice(0, 3).join(", ") + ". You will see the result in a few minutes.");
  else if (done.length) toast("Added " + done.map(a => a.title).slice(0, 3).join(", ") + (done.length > 3 ? " and " + (done.length - 3) + " more" : ""), "Undo", () => removeFeeds(done.map(a => a.id), "Removed"));
  else if (failed.length) toast("Nothing was added. See the messages under the box.");
  return added.length;
}
async function removeFeeds(ids, label) {
  const gone = S.feeds.filter(f => ids.includes(f.id)).map(f => ({id: f.id, url: f.xml_url, title: f.title, folder: f.folder}));
  if (!gone.length) return;
  for (const g of gone) { try { await api("api/remove_feed", {id: g.id}); } catch (e) { toast("Could not remove " + g.title + ": " + e.message); } S.picked.delete(g.id); }
  if (S.scope.type === "feed" && ids.includes(S.scope.value)) S.scope = {type: "all", value: null};
  await loadFeeds(); renderAll(); if (S.tab === "reader") loadStories(false);
  toast((label || "Removed " + gone.length + " feed" + (gone.length > 1 ? "s" : "")) + ". Saved stories were kept.", "Undo", async () => {
    for (const g of gone) { try { await api("api/add_feed", {url: g.url, title: g.title, folder: g.folder}); } catch (e) {} }
    await loadFeeds(); renderAll(); if (S.tab === "reader") loadStories(false);
  });
}
async function editFeed(id, patch) {
  const f = feedOf(id); if (!f) return;
  const title = patch.title != null ? patch.title : f.title, folder = patch.folder != null ? patch.folder : f.folder;
  try { await api("api/edit_feed", {id, title, folder}); } catch (e) { toast("Could not save: " + e.message); return; }
  f.title = title; f.folder = folder; if (folder) S.open.add(folder);
  renderAll();
}
async function swapFeed(id) {
  const f = feedOf(id), r = f && replFor(f); if (!r) return;
  S.busy = "Switching " + f.title + "…"; renderAdmin();
  try { await api("api/replace_feed", {id, url: r.url}); toast("Switched " + f.title + " to " + r.url.replace(/^https?:\/\//, "").split("/")[0]); }
  catch (e) { toast("Could not switch: " + e.message); }
  S.busy = ""; await loadFeeds(); renderAll();
}
function newFolder(cb) { askText("New folder", "Folder name. Use “Parent / Child” for a sub-folder.", "", cb); }

function ignoredHtml() {
  const rows = [];
  RECS.forEach((g, gi) => g.items.forEach((it, ii) => { if (S.ign.has(it[1])) rows.push([it, gi, ii]); }));
  if (!rows.length) return "";
  return '<h3 class="group-h">Ignored <span class="pill blocked">' + rows.length + '</span><span class="sp"></span><button class="btn small" data-toggleign="1" aria-expanded="' + S.showIgn + '">' + (S.showIgn ? "Hide" : "Show") + "</button></h3>" +
    '<p class="group-note">Hidden from the list above and left out of &ldquo;Add all&rdquo;. Restore any time.</p>' +
    (S.showIgn ? '<div class="items">' + rows.map(r => '<div class="item"><div class="ti">' + esc(r[0][0]) + '</div><div class="sub">' + esc(r[0][2]) + " &middot; " + ext(r[0][1], hostOf(r[0][1])) + '</div><div class="acts"><button class="btn small" data-unignore="' + r[1] + "-" + r[2] + '">Restore</button></div></div>').join("") + "</div>" : "");
}
function renderAdmin() {
  const q = S.aq.toLowerCase();
  const list = S.feeds.filter(f => (S.statusFilter === "all" || f.status === S.statusFilter) && (!q || (f.title + " " + f.xml_url + " " + f.folder).toLowerCase().includes(q)));
  const attn = S.feeds.filter(needsAttention).length;
  const recLeft = RECS.reduce((n, g) => n + g.items.filter(it => !S.ign.has(it[1]) && !S.feeds.some(f => sameUrl(f.xml_url, it[1]))).length, 0);
  const recAdded = RECS.reduce((n, g) => n + g.items.filter(it => S.feeds.some(f => sameUrl(f.xml_url, it[1]))).length, 0);
  const tabs = '<div class="subtabs" role="tablist">' + [["feeds", "All feeds", S.feeds.length], ["attention", "Needs attention", attn], ["recs", "Recommended", recLeft]].map(t =>
    '<button class="subtab" role="tab" aria-selected="' + (S.adminTab === t[0]) + '" data-sub="' + t[0] + '">' + t[1] + '<span class="n">' + t[2] + "</span>" + "</button>").join("") + "</div>";
  let body = "";
  const canDrag = !S.aq && S.statusFilter === "all";
  if (S.adminTab === "feeds") {
    body = '<div class="card"><div class="addbar"><label class="sr" for="addUrl">Feed or site addresses</label><input id="addUrl" type="text" placeholder="Paste one or more site or feed addresses" autocomplete="off"' + (S.busy ? " disabled" : "") + ">" +
      '<label class="sr" for="addFolder">Folder for the new feed</label><select id="addFolder" aria-describedby="addFolderHint">' + (S.recFolderAdd == null ? '<option value="__choose__" selected>Choose a folder&hellip;</option>' : "") + folderOptions(S.recFolderAdd == null ? null : S.recFolderAdd) + '</select><button class="btn primary" id="addBtn"' + (S.busy ? " disabled" : "") + ">Add feed</button></div>" +
      '<div class="hint" id="addFolderHint"><b>Pick the folder</b> the new feed should go in, or choose &ldquo;New folder&hellip;&rdquo; to make one. Press Enter to add. Paste several addresses separated by spaces or new lines to add them all at once. The reader finds the feed from a site\'s front page and checks that it works before adding.</div>' +
      (S.busy ? '<div class="progress">' + esc(S.busy) + "</div>" : "") +
      S.addErrors.map(e => '<div class="err">Could not add ' + esc(e.url) + ": " + esc(e.msg) + "</div>").join("") + "</div>" +
      '<div class="chips" role="group" aria-label="Filter by status">' + [["all", "All", S.feeds.length], ["ok", "Working", countBy("ok")], ["stale", "Quiet", countBy("stale")], ["error", "Not working", countBy("error")], ["blocked", "Blocked", countBy("blocked")], ["new", "Waiting", countBy("new")]].filter(c => c[0] === "all" || c[2]).map(c =>
        '<button class="chip" data-status="' + c[0] + '" aria-pressed="' + (S.statusFilter === c[0]) + '">' + c[1] + " " + c[2] + "</button>").join("") + "</div>" +
      '<div class="tools"><label class="sr" for="aq">Search feeds</label><input class="admin-search" id="aq" type="search" placeholder="Search feeds" value="' + esc(S.aq) + '">' +
      '<a class="btn" href="api/export_opml" download>Export feeds (OPML)</a><label class="btn" for="opmlFile">Import OPML</label><input class="fileinput" type="file" id="opmlFile" accept=".opml,.xml,text/xml"><button class="btn" id="collapseAll">Collapse all</button><button class="btn" id="expandAll">Expand all</button></div>' +
      '<div class="bulk' + (S.picked.size ? " on" : "") + '"><b>' + S.picked.size + ' selected</b><button class="btn small danger" id="delPicked">Delete selected</button><button class="btn small" id="clearPicked">Clear</button></div>' +
      '<div class="tblwrap"><table class="tbl"><thead><tr><th><input type="checkbox" id="pickAll" aria-label="Select all shown"' + (list.length && list.every(f => S.picked.has(f.id)) ? " checked" : "") + '></th><th>Feed</th><th>Folder</th><th>Status</th><th>Newest post</th><th class="num">Unread</th><th><span class="sr">Actions</span></th></tr></thead><tbody>' +
      (list.length ? groupedRows(list, canDrag, !!(S.aq || S.statusFilter !== "all")) : '<tr><td colspan="7" class="empty">No feeds match.</td></tr>') + "</tbody></table></div>";
  }
  if (S.adminTab === "attention") {
    const pool = S.feeds.filter(f => !S.keep.has(f.id));
    const rep = pool.filter(f => replFor(f));
    const rest = pool.filter(f => !replFor(f));
    const err = rest.filter(f => f.status === "error"), blk = rest.filter(f => f.status === "blocked"), stale = rest.filter(f => f.status === "stale");
    const noteFor = f => { const n = NOTES.find(x => x.m.test(f.title) || x.m.test(f.xml_url)); return n ? n.text : ""; };
    const host = f => feedLinks(f);
    const row = (f, acts, sub) => '<div class="item"><div class="ti">' + esc(f.title) + '</div><div class="sub">' + sub + '</div><div class="acts">' + acts + "</div></div>";
    const del = f => '<button class="btn small danger" data-del="' + f.id + '">Delete</button>';
    const keep = (f, label) => '<button class="btn small" data-keep="' + f.id + '">' + (label || "Keep") + "</button>";
    body = '<div class="sumrow"><div class="tile"><b>' + S.feeds.length + '</b><span>feeds</span></div><div class="tile"><b>' + countBy("ok") + '</b><span>working</span></div><div class="tile"><b>' + attn + "</b><span>need a look</span></div></div>" +
      '<p class="lede">These come from the last time each feed was fetched. A feed counts as quiet when it works but has not posted in over a year. Press Refresh in the Reader to check them all again.</p>' +
      '<h3 class="group-h">Replace with a working feed <span class="pill replace">' + rep.length + '</span></h3><p class="group-note">The old address stopped working or updating, and a live feed exists on the same site.</p><div class="items">' +
      (rep.map(f => { const r = replFor(f); return row(f, '<button class="btn small primary" data-swap="' + f.id + '">Switch to new feed</button>' + del(f),
        esc(r.why) + '<br><span class="arrow">New:</span> ' + esc(r.title) + " &middot; " + esc(r.url.replace(/^https?:\/\//, ""))); }).join("") || '<div class="empty">Nothing to replace.</div>') + "</div>" +
      '<h3 class="group-h">Not working <span class="pill error">' + err.length + '</span><span class="sp"></span>' + (err.length ? '<button class="btn small danger" data-delgroup="error">Delete all ' + err.length + "</button>" : "") + '</h3><p class="group-note">The last fetch failed. Some of these are temporary, so Refresh once before deleting.</p><div class="items">' +
      (err.map(f => row(f, del(f) + keep(f), esc(noteFor(f) || f.error) + " &middot; " + host(f))).join("") || '<div class="empty">None.</div>') + "</div>" +
      '<h3 class="group-h">Blocked <span class="pill blocked">' + blk.length + '</span></h3><p class="group-note">These sites refused the request (login wall or rate limit). Reddit feeds often do this.</p><div class="items">' +
      (blk.map(f => row(f, keep(f, "Leave it") + del(f), esc(f.error) + " &middot; " + host(f))).join("") || '<div class="empty">None.</div>') + "</div>" +
      '<h3 class="group-h">Quiet <span class="pill stale">' + stale.length + '</span><span class="sp"></span>' + (stale.length ? '<button class="btn small danger" data-delgroup="stale">Delete all ' + stale.length + "</button>" : "") + '</h3><p class="group-note">The feed works, but nothing new has been posted for over a year.</p><div class="items">' +
      (stale.map(f => row(f, del(f) + keep(f), esc(noteFor(f)) + (noteFor(f) ? " &middot; " : "") + "newest " + esc(fmtAge(f.newest)) + " &middot; " + host(f))).join("") || '<div class="empty">None.</div>') + "</div>";
  }
  if (S.adminTab === "recs") {
    body = '<p class="lede">Suggested feeds drawn from the sources Rural Narrative Watch scans each week: its three Google News searches, the outlets and organizations in its weekly scan prompt, and researchers on its proposed roster. Every address below returned live stories when tested on November 4, 2026.</p>' +
      (S.busy ? '<div class="progress">' + esc(S.busy) + "</div>" : "") +
      S.addErrors.map(e => '<div class="err">Could not add ' + esc(e.url) + ": " + esc(e.msg) + "</div>").join("") +
      RECS.map((g, gi) => {
        const shown = g.items.map((it, ii) => [it, ii]).filter(p => !S.ign.has(p[0][1]) && !S.feeds.some(f => sameUrl(f.xml_url, p[0][1])));
        if (!shown.length) return "";
        const left = shown.filter(p => !S.feeds.some(f => sameUrl(f.xml_url, p[0][1])));
        return '<h3 class="group-h">' + esc(g.g) + '<span class="sp"></span>' + (left.length ? '<button class="btn small" data-addgroup="' + gi + '"' + (S.busy ? " disabled" : "") + ">Add all " + left.length + "</button>" : '<span class="pill ok">All added</span>') +
          '</h3><p class="group-note">' + esc(g.note) + '</p><div class="items">' + shown.map(p => {
            const it = p[0], ii = p[1], done = S.feeds.some(f => sameUrl(f.xml_url, it[1]));
            return '<div class="item"><div class="ti">' + esc(it[0]) + '</div><div class="sub">' + esc(it[2]) + " &middot; " + ext(it[1], hostOf(it[1])) + '</div><div class="acts">' +
              ('<button class="btn small" data-previewrec="' + gi + "-" + ii + '">Preview</button> ') + (done ? '<span class="pill ok">Added</span>' : '<button class="btn small" data-ignorerec="' + gi + "-" + ii + '" title="Hide this suggestion">Ignore</button> <button class="btn small primary" data-addrec="' + gi + "-" + ii + '"' + (S.busy ? " disabled" : "") + ">Add</button>") + "</div></div>";
          }).join("") + "</div>";
      }).join("") + (recLeft ? "" : '<div class="empty">Every suggestion is either added or ignored.</div>') + ignoredHtml() + (recAdded ? '<p class="group-note">' + recAdded + " recommended feed" + (recAdded === 1 ? " is" : "s are") + " already in your feeds, so " + (recAdded === 1 ? "it is" : "they are") + " not listed here.</p>" : "") + '<p class="group-note">' + esc(NOT_FOUND_NOTE) + "</p>";
  }
  const keepId = document.activeElement && document.activeElement.id;
  const dark = document.documentElement.dataset.theme === "dark";
  const look = '<h3 class="sechead">Light / dark</h3><div class="card"><button type="button" class="theme-toggle" id="themeBtn" aria-label="' + (dark ? "Switch to light mode" : "Switch to dark mode") + '" title="Switch color theme"><span class="glyph" id="themeGlyph" aria-hidden="true">' + (dark ? "&#9728;" : "&#9790;") + "</span></button></div>";
  const key = window.FR_WEB ? '<h3 class="sechead">GitHub key</h3>' + window.FR_WEB.deviceHtml() : "";   /* web edition only */
  $("#admin").innerHTML = '<div class="wrap"><div class="sethead"><h2>Settings</h2><button type="button" class="btn" id="closeSettings">&#10005; Close</button></div>' + look + key + '<h3 class="sechead">Feeds</h3><p class="lede">Add, rename, move and delete the feeds behind the reader. Deleting a feed removes its unsaved stories; saved stories stay. Every delete can be undone for a few seconds.</p>' + tabs + body + "</div>";
  if (keepId && (keepId === "aq" || keepId === "addUrl")) { const el = document.getElementById(keepId); if (el) { el.focus(); const v = el.value; el.value = ""; el.value = v; } }
}
async function previewFeed(url, title, pair) {
  const dt = s => s ? fmtTime(s) : "";
  openModal('<header><h3>' + esc(title) + '</h3></header><div class="mb"><p class="hint">Loading the latest stories…</p></div><div class="mf"><button class="btn" data-close="1">Close</button></div>', e => { if (e.target.closest("[data-close]")) closeModal(); });
  let d;
  try { d = await api("api/preview?url=" + encodeURIComponent(url)); }
  catch (e) { openModal('<header><h3>' + esc(title) + '</h3></header><div class="mb"><p class="err">Could not load a preview: ' + esc(e.message) + '</p></div><div class="mf"><button class="btn" data-close="1">Close</button></div>', ev => { if (ev.target.closest("[data-close]")) closeModal(); }); return; }
  const done = S.feeds.some(f => sameUrl(f.xml_url, url));
  openModal('<header><h3>' + esc(title) + '</h3></header><div class="mb"><p class="hint">The ' + d.entries.length + ' newest of ' + d.count + ' stories in this feed. Nothing is added until you click Add. &middot; ' + ext(url, hostOf(url)) + '</p>' +
    (d.entries.length ? d.entries.map(en => '<article class="pvitem"><h4>' + (safeHref(en.link) ? '<a href="' + esc(safeHref(en.link)) + '" target="_blank" rel="noopener noreferrer">' + esc(en.title) + "</a>" : esc(en.title)) + '</h4><div class="byl">' + esc(dt(en.published)) + (en.author ? " &middot; " + esc(en.author) : "") + "</div>" + (en.snippet ? "<p>" + esc(en.snippet) + "</p>" : "") + "</article>").join("") : '<p class="hint">This feed has no stories right now.</p>') +
    '</div><div class="mf"><button class="btn" data-close="1">Close</button>' + (pair && !done ? '<button class="btn primary" data-pvadd="1">Add&hellip;</button>' : done ? '<span class="pill ok">Added</span>' : "") + "</div>",
    e => { if (e.target.closest("[data-close]")) closeModal(); if (e.target.closest("[data-pvadd]")) { closeModal(); recAdd([pair]); } });
}
function recAdd(pairs) {
  if (!pairs.length) return;
  const items = pairs.map(([gi, ii]) => ({url: RECS[gi].items[ii][1], title: RECS[gi].items[ii][0]}));
  const names = items.map(i => i.title), label = names.length === 1 ? names[0] : names.length + " feeds";
  const draw = sel => {
    openModal('<header><h3>Which folder?</h3></header><div class="mb"><p class="hint">Add <b>' + esc(label) + '</b> to this folder:</p>' +
      '<label class="sr" for="pickFolder">Folder</label><select id="pickFolder" class="rowsel wide">' + folderOptions(sel, "Recommended") + '</select></div>' +
      '<div class="mf"><button class="btn" data-close="1">Cancel</button><button class="btn primary" id="pickGo">Add</button></div>',
      e => {
        if (e.target.closest("[data-close]")) closeModal();
        if (e.target.id === "pickGo") { const v = $("#pickFolder").value; if (v === "__new__") return; S.recFolder = v; closeModal(); addFeeds(items, v); }
      });
    $("#pickFolder").onchange = ev => { if (ev.target.value === "__new__") askText("New folder", "Folder name. Use “Parent / Child” for a sub-folder.", "", v => draw(v)); };
    $("#pickFolder").focus();
  };
  draw(S.recFolder);
}

function renderAll() { renderNav(); if (S.tab === "reader") { renderToolbar(); renderList(); } else renderAdmin(); renderStatus(); }

/* ---------- events ---------- */
function syncTabs() {
  const saved = S.tab === "reader" && S.scope.type === "saved";
  $("#tab-reader").setAttribute("aria-selected", S.tab === "reader" && !saved);
  $("#tab-saved").setAttribute("aria-selected", saved);
  $("#tab-admin").setAttribute("aria-selected", S.tab === "admin");
}
function showTab(tab) {
  if (tab === "saved") { tab = "reader"; S.scope = {type: "saved", value: null}; S.sticky.clear(); S.expanded.clear(); S.q = ""; S.tag = ""; S.topic = ""; S.sel = null; S.sf = {year: "", basis: "pub", feed: ""}; S.total = null; }
  else if (tab === "reader" && S.scope.type === "saved" && S.tabClick) { S.scope = {type: "all", value: null}; }
  S.tab = tab;
  syncTabs();
  $("#reader").hidden = tab !== "reader"; $("#admin").hidden = tab !== "admin";
  $("#navToggle").hidden = tab !== "reader";
  if (tab === "reader") { phoneSet(tab === "reader" && S.scope.type === "saved" && phoneMq.matches); renderReader(); loadFeeds().then(renderNav).catch(() => {}); loadStories(false); }
  else { renderAdmin(); loadFeeds().then(renderAdmin).catch(() => {}); }
}
document.addEventListener("click", async e => {
  const t = e.target, c = a => t.closest("[" + a + "]");
  let x;
  if ((x = c("data-tab"))) { S.tabClick = true; showTab(x.dataset.tab); S.tabClick = false; return; }
  if (c("data-go")) { showTab("admin"); return; }
  if ((x = c("data-chev"))) { const n = x.dataset.chev; if (isOpen(n)) { S.open.delete(n); nclosed.add(n); } else { S.open.add(n); nclosed.delete(n); } renderNav(); return; }
  if ((x = c("data-folder"))) { S.open.add(x.dataset.folder); nclosed.delete(x.dataset.folder); setScope("folder", x.dataset.folder); return; }
  if ((x = c("data-feed"))) { setScope("feed", +x.dataset.feed); return; }
  if ((x = c("data-scope"))) { setScope(x.dataset.scope); return; }
  if ((x = c("data-step"))) {
    const card = x.closest(".scard"), list = $("#list"); if (!card || !list) return;
    const goTo = el => { if (el) list.scrollTop += el.getBoundingClientRect().top - list.getBoundingClientRect().top; };
    if (x.dataset.step === "down") goTo(card.nextElementSibling && card.nextElementSibling.classList.contains("scard") ? card.nextElementSibling : null);
    else if (card.getBoundingClientRect().top < list.getBoundingClientRect().top - 8) goTo(card);
    else goTo(card.previousElementSibling && card.previousElementSibling.classList.contains("scard") ? card.previousElementSibling : null);
    return;
  }
  if ((x = c("data-star"))) { e.preventDefault(); toggleSave(x.dataset.star); return; }
  if ((x = c("data-more"))) { expand(x.dataset.more); return; }
  if ((x = c("data-less"))) { collapse(x.dataset.less); return; }
  if ((x = c("data-toggleread"))) { const s = S.stories.find(v => v.id === x.dataset.toggleread); if (s) setRead(s.id, !s.is_read); return; }
  if ((x = c("data-navmode"))) { navMode = x.dataset.navmode; try { localStorage.setItem("fr-navmode", navMode); } catch (e) {} uncollapse(); renderNav(); return; }
  if ((x = c("data-view"))) { S.view = x.dataset.view; S.sticky.clear(); renderNav(); renderToolbar(); loadStories(false); return; }
  if (t.id === "loadMore") { loadStories(true); return; }
  if (t.id === "markAll") { markAll(); return; }
  if (t.id === "refreshBtn") { refreshNow(); return; }
  if (t.id === "exportBtn") { openExport(); return; }
  if (t.id === "sfClear") { S.sf = {year: "", basis: "pub", feed: ""}; S.tag = ""; S.topic = ""; S.q = ""; renderToolbar(); loadStories(false); $("#list").scrollTop = 0; return; }
  if (t.closest("#backBtn")) { phoneBack(); return; }
  if (t.closest("#navToggle")) { $("#reader").classList.toggle("show-nav"); return; }
  if (t.id === "overlay") { closeModal(); return; }
  if (t.closest("#fsDown")) { setFs(fsNow() - 5); return; }
  if (t.closest("#fsUp")) { setFs(fsNow() + 5); return; }
  if (t.closest("#closeSettings")) { showTab("reader"); return; }   /* back to the stories you were on */
  if (t.closest("#themeBtn")) { setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark"); return; }
  /* admin */
  if ((x = c("data-sub"))) { S.adminTab = x.dataset.sub; S.addErrors = []; renderAdmin(); return; }
  if ((x = c("data-status"))) { S.statusFilter = x.dataset.status; renderAdmin(); return; }
  if ((x = c("data-gtoggle"))) { const k = x.dataset.gtoggle; S.gclosed.has(k) ? S.gclosed.delete(k) : S.gclosed.add(k); renderAdmin(); return; }
  if (t.id === "collapseAll") { S.gclosed = new Set(S.feeds.map(f => folderKey(f.folder))); renderAdmin(); return; }
  if (t.id === "expandAll") { S.gclosed.clear(); renderAdmin(); return; }
  if (t.id === "addBtn") { doAdd(); return; }
  if (t.id === "delPicked") { removeFeeds([...S.picked]); return; }
  if (t.id === "clearPicked") { S.picked.clear(); renderAdmin(); return; }
  if ((x = c("data-del"))) { removeFeeds([+x.dataset.del]); return; }
  if ((x = c("data-delgroup"))) { removeFeeds(S.feeds.filter(f => !S.keep.has(f.id) && !replFor(f) && f.status === x.dataset.delgroup).map(f => f.id)); return; }
  if ((x = c("data-keep"))) { S.keep.add(+x.dataset.keep); saveKeep(); renderAdmin(); return; }
  if ((x = c("data-swap"))) { swapFeed(+x.dataset.swap); return; }
  if ((x = c("data-rename"))) { const f = feedOf(+x.dataset.rename); askText("Rename feed", "New name", f.title, v => editFeed(f.id, {title: v})); return; }
  if ((x = c("data-addrec"))) { const [gi, ii] = x.dataset.addrec.split("-").map(Number); recAdd([[gi, ii]]); return; }
  if ((x = c("data-ignorerec"))) {
    const [gi, ii] = x.dataset.ignorerec.split("-").map(Number), it = RECS[gi].items[ii];
    S.ign.add(it[1]); saveIgn(); renderAdmin();
    toast("Ignored " + it[0], "Undo", () => { S.ign.delete(it[1]); saveIgn(); renderAdmin(); });
    return;
  }
  if ((x = c("data-unignore"))) { const [gi, ii] = x.dataset.unignore.split("-").map(Number); S.ign.delete(RECS[gi].items[ii][1]); saveIgn(); renderAdmin(); return; }
  if (c("data-toggleign")) { S.showIgn = !S.showIgn; renderAdmin(); return; }
  if ((x = c("data-previewrec"))) { const [gi, ii] = x.dataset.previewrec.split("-").map(Number), it = RECS[gi].items[ii]; previewFeed(it[1], it[0], [gi, ii]); return; }
  if ((x = c("data-addgroup"))) {
    const gi = +x.dataset.addgroup, pairs = [];
    RECS[gi].items.forEach((it, ii) => { if (!S.ign.has(it[1]) && !S.feeds.some(f => sameUrl(f.xml_url, it[1]))) pairs.push([gi, ii]); });
    recAdd(pairs); return;
  }
});
document.addEventListener("change", async e => {
  const t = e.target;
  if (t.id === "sfYear" || t.id === "sfSource") {
    if (t.id === "sfYear") S.sf.year = t.value;
    if (t.id === "sfSource") S.sf.feed = t.value;
    renderToolbar(); loadStories(false); $("#list").scrollTop = 0; return;
  }
  if (t.dataset.pick) { t.checked ? S.picked.add(+t.dataset.pick) : S.picked.delete(+t.dataset.pick); renderAdmin(); return; }
  if (t.id === "pickAll") {
    const q = S.aq.toLowerCase();
    S.feeds.filter(f => (S.statusFilter === "all" || f.status === S.statusFilter) && (!q || (f.title + " " + f.xml_url + " " + f.folder).toLowerCase().includes(q)))
      .forEach(f => t.checked ? S.picked.add(f.id) : S.picked.delete(f.id));
    renderAdmin(); return;
  }
  if (t.dataset.move) {
    const id = +t.dataset.move;
    if (t.value === "__new__") { newFolder(v => editFeed(id, {folder: v})); renderAdmin(); return; }
    editFeed(id, {folder: t.value}); return;
  }
  if (t.id === "addFolder") { if (t.value === "__new__") { newFolder(v => { S.recFolderAdd = v; renderAdmin(); }); S.recFolderAdd = null; renderAdmin(); } else S.recFolderAdd = t.value === "__choose__" ? null : t.value; return; }
  if (t.id === "recFolder") { if (t.value === "__new__") { newFolder(v => { S.recFolder = v; renderAdmin(); }); renderAdmin(); } else S.recFolder = t.value; return; }
  if (t.id === "opmlFile" && t.files && t.files[0]) {
    try {
      const r = await fetch("api/import_opml", {method: "POST", headers: {"X-Requested-With": "RSSReader"}, body: await t.files[0].arrayBuffer()});
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Import failed");
      toast("Imported " + d.added + " new feed" + (d.added === 1 ? "" : "s") + ". Checking them now.");
      await loadFeeds(); renderAll();
      waitForRefresh(S.refresh.last);
    } catch (err) { toast("Could not import: " + err.message); }
  }
});
document.addEventListener("input", e => { if (e.target.id === "aq") { S.aq = e.target.value; renderAdmin(); } });
document.addEventListener("keydown", e => {
  if (e.key === "Enter" && e.target.id === "addUrl") { doAdd(); return; }
  if (e.key === "Escape") closeModal();
  if (S.tab !== "reader" || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.metaKey || e.ctrlKey || $("#overlay").classList.contains("on")) return;
  const a = visibleStories(), i = a.findIndex(s => s.id === S.sel);
  const go = j => { if (!a.length) return; const s = a[Math.max(0, Math.min(a.length - 1, j))]; const old = S.sel; S.sel = s.id; if (old) renderOne(old); renderOne(s.id);
    const el = document.querySelector('[data-card="' + CSS.escape(s.id) + '"]'); if (el) el.scrollIntoView({block: "start"}); };
  if (e.key === "j") go(i + 1);
  if (e.key === "k") go(i - 1);
  if ((e.key === "o" || e.key === "Enter") && S.sel) { S.expanded.has(S.sel) ? collapse(S.sel) : expand(S.sel); }
  if (e.key === "s" && S.sel) toggleSave(S.sel);
  if (e.key === "m" && S.sel) { const s = S.stories.find(v => v.id === S.sel); if (s) setRead(s.id, !s.is_read); }
});
async function doAdd() {
  const inp = $("#addUrl"); if (!inp || !inp.value.trim() || S.busy) return;
  const pick = $("#addFolder").value;
  if (pick === "__choose__" || pick === "__new__") { toast("Choose a folder for the new feed first."); $("#addFolder").focus(); return; }
  const urls = inp.value.split(/[\s,]+/).filter(Boolean), folder = pick;
  S.recFolderAdd = folder;
  const n = await addFeeds(urls.map(u => ({url: u})), folder);
  const again = $("#addUrl"); if (again) { again.value = S.addErrors.map(e => e.url).join("\n"); again.focus(); }
  if (n) waitForRefresh(S.refresh.last);
}

/* ---------- drag and drop to rearrange ---------- */
const parentOf = n => n.includes(" / ") ? n.slice(0, n.lastIndexOf(" / ")) : "";
function clearDrop() { document.querySelectorAll(".drop-before,.drop-after,.drop-into").forEach(x => x.classList.remove("drop-before", "drop-after", "drop-into")); }
function dropInfo(e) {
  const d = S.drag; if (!d || !e.target.closest) return null;
  const row = e.target.closest("[data-dragfeed],[data-dragfolder],[data-dropinto]"); if (!row) return null;
  if (row.dataset.dropinto !== undefined) return d.kind === "feed" ? {row, kind: "folder", name: row.dataset.dropinto, pos: "into"} : null;
  const r = row.getBoundingClientRect(), upper = (e.clientY - r.top) < r.height / 2;
  if (row.dataset.dragfeed) {
    const id = +row.dataset.dragfeed;
    if (d.kind !== "feed" || d.id === id) return null;
    return {row, kind: "feed", id, pos: upper ? "before" : "after"};
  }
  const name = row.dataset.dragfolder;
  if (d.kind === "feed") return {row, kind: "folder", name, pos: "into"};
  if (d.name === name || parentOf(d.name) !== parentOf(name)) return null;
  return {row, kind: "folder", name, pos: upper ? "before" : "after"};
}
async function applyOrder(items) {
  await api("api/reorder", {items});
  const byId = new Map(S.feeds.map(f => [f.id, f]));
  items.forEach((it, k) => { const f = byId.get(it.id); if (f) { f.pos = k; f.folder = it.folder; } });
  S.feeds.sort((x, y) => x.pos - y.pos);
}
async function applyDrop(i, d) {
  const order = S.feeds.slice().sort((x, y) => x.pos - y.pos);
  const snap = order.map(f => ({id: f.id, folder: f.folder}));
  const moving = d.kind === "feed" ? order.filter(f => f.id === d.id) : order.filter(f => folderOk(f.folder, d.name));
  if (!moving.length) return;
  const ids = new Set(moving.map(f => f.id)), rest = order.filter(f => !ids.has(f.id));
  let at, newFolder = null;
  if (i.kind === "feed") {
    const t = rest.findIndex(f => f.id === i.id); if (t < 0) return;
    at = i.pos === "before" ? t : t + 1; newFolder = rest[t].folder;
  } else if (d.kind === "feed") {
    const own = rest.map((f, k) => f.folder === i.name ? k : -1).filter(k => k >= 0);
    const blk = rest.map((f, k) => folderOk(f.folder, i.name) ? k : -1).filter(k => k >= 0);
    at = own.length ? own[own.length - 1] + 1 : blk.length ? blk[blk.length - 1] + 1 : rest.length;
    newFolder = i.name; S.open.add(i.name);
  } else {
    const blk = rest.map((f, k) => folderOk(f.folder, i.name) ? k : -1).filter(k => k >= 0);
    if (!blk.length) return;
    at = i.pos === "before" ? blk[0] : blk[blk.length - 1] + 1;
  }
  const merged = rest.slice(0, at).concat(moving, rest.slice(at));
  const items = merged.map(f => ({id: f.id, folder: (d.kind === "feed" && f.id === d.id) ? newFolder : f.folder}));
  try { await applyOrder(items); }
  catch (err) { toast("Could not rearrange: " + err.message); return; }
  renderAll();
  const label = d.kind === "feed" ? (feedOf(d.id) || {}).title : d.name.split(" / ").pop();
  toast("Moved " + label, "Undo", async () => { try { await applyOrder(snap); renderAll(); } catch (err) { toast("Could not undo: " + err.message); } });
}
document.addEventListener("dragstart", e => {
  const row = e.target.closest && e.target.closest("[data-dragfeed],[data-dragfolder]"); if (!row) return;
  S.drag = row.dataset.dragfeed ? {kind: "feed", id: +row.dataset.dragfeed} : {kind: "folder", name: row.dataset.dragfolder};
  e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", "feed-reader");
  row.classList.add("dragging");
});
document.addEventListener("dragover", e => {
  const i = dropInfo(e); clearDrop();
  if (i) { e.preventDefault(); e.dataTransfer.dropEffect = "move"; i.row.classList.add("drop-" + i.pos); }
});
document.addEventListener("drop", e => {
  const i = dropInfo(e), d = S.drag; clearDrop(); S.drag = null;
  if (i && d) { e.preventDefault(); applyDrop(i, d); }
});
document.addEventListener("dragend", () => { S.drag = null; clearDrop(); document.querySelectorAll(".dragging").forEach(x => x.classList.remove("dragging")); });

/* ---------- server status light (green = answering, red = not) ---------- */
async function checkServer() {
  let up = false;
  try {
    const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 3000);
    const r = await fetch("api/sync_status", {cache: "no-store", signal: ctl.signal});
    clearTimeout(tm);
    up = r.ok;
  } catch (e) {}
  const el = $("#srv");
  el.className = "srv " + (up ? "up" : "down");
  el.querySelector("b").textContent = up ? "Server running" : "Server stopped";
  el.title = up ? "The reader server is answering." : "The reader server is not answering. Start it from the Server Hub.";
}
checkServer();
setInterval(checkServer, 4000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) checkServer(); });

/* ---------- install as an app (Android: browser menu > Install app) ---------- */
if ("serviceWorker" in navigator) navigator.serviceWorker.register("rssreader-sw.js", {scope: "./rssreader.html"}).catch(() => {});

/* ---------- GitHub sync light (green = synced, amber = working, red = could not) ---------- */
async function checkSync() {
  const el = $("#syncBtn");
  try {
    const r = await fetch("api/sync_status", {cache: "no-store"});
    const d = await r.json();
    el.hidden = !d.enabled;
    if (!d.enabled) return;
    const t = d.last_ok ? new Date(d.last_ok * 1000).toLocaleTimeString("en-US", {hour: "numeric", minute: "2-digit"}).replace(" ", "").toLowerCase() : "";
    el.className = "srv syncbtn " + (d.state === "ok" ? "up" : d.state === "error" ? "down" : "");
    el.querySelector("b").textContent = d.state === "ok" ? "GitHub synced " + t : d.state === "syncing" ? "GitHub syncing…" : d.state === "error" ? "GitHub: not synced" : "GitHub";
    el.title = (d.state === "error" ? d.message + " " : "") + "Click to sync now. Stories and read/saved status are kept in a private GitHub repository so another computer can open the same reader.";
  } catch (e) {}
}
checkSync();
setInterval(checkSync, 6000);
document.addEventListener("click", async e => {
  if (!e.target.closest("#syncBtn")) return;
  try { await api("api/sync_now", {}); } catch (err) {}
  setTimeout(checkSync, 800);
});

/* ---------- text size (A- / A+); default 90% ---------- */
function fsNow() { return parseInt(document.documentElement.dataset.fs, 10) || 90; }
function setFs(v) {
  v = Math.max(70, Math.min(160, Math.round(v / 5) * 5));
  document.documentElement.dataset.fs = v;
  $("#fsDown").disabled = v <= 70;
  $("#fsUp").disabled = v >= 160;
  $("#fsDown").title = "Smaller text (now " + v + "%)";
  $("#fsUp").title = "Larger text (now " + v + "%)";
  try { localStorage.setItem("fr-fs", v); } catch (e) {}
}
(function () {
  let v = 90; try { v = parseInt(localStorage.getItem("fr-fs"), 10) || 90; } catch (e) {}
  setFs(v);
})();

/* ---------- theme + byline ---------- */
function setTheme(t) {
  document.documentElement.dataset.theme = t;
  const b = $("#themeBtn");   /* the button lives in Settings, so it is only there while Settings is open */
  if (b) {
    $("#themeGlyph").textContent = t === "dark" ? "☀" : "☾";   /* sun when dark, moon when light */
    b.setAttribute("aria-label", t === "dark" ? "Switch to light mode" : "Switch to dark mode");
  }
  try { localStorage.setItem("fr-theme", t); } catch (e) {}
}
(function () {
  let t = null; try { t = localStorage.getItem("fr-theme"); } catch (e) {}
  if (t !== "dark" && t !== "light") t = "light";   /* light by default; the browser's own dark setting is ignored */
  setTheme(t);
  const d = new Date();
  $("#byline").textContent = "by Ben Winchester, Rural Sociologist. " + d.toLocaleDateString("en-US", {month: "long"}) + ", " + d.getFullYear() + ".";
})();

/* ---------- start ---------- */
(async function start() {
  $("#list").innerHTML = '<div class="empty">Loading…</div>';
  try {
    await loadFeeds();
    uncollapse();
    renderReader(); renderStatus();
    loadStories(false);
    if (S.refresh.running) waitForRefresh(-1);
  } catch (e) {
    $("#list").innerHTML = '<div class="empty">Could not reach the reader\'s server (' + esc(e.message) + "). Start it with python server.py.</div>";
  }
  setInterval(async () => {
    if (document.hidden) return;
    const last = S.refresh.last;
    try { await loadFeeds(); } catch (e) { return; }
    renderStatus(); if (S.tab === "reader") renderNav();
    if (S.refresh.last !== last && S.tab === "reader") toast("New stories were fetched.", "Show", () => loadStories(false));
  }, 120000);
})();

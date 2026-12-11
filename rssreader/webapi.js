"use strict";
/* Feed Reader, web edition: this file stands in for server.py.
 *
 * The page (app.js) asks for "api/feeds", "api/stories" and so on. In the web edition there is no server, so this file
 * answers those calls from your private GitHub repository instead:
 *   - it downloads the repository's files (feeds, stories, read and saved lists) once, keeps a copy in this browser, and after that
 *     only downloads what changed;
 *   - read / save clicks are written back to the repository a few seconds later;
 *   - new stories are fetched by a GitHub Actions job (engine/ci_fetch.py in the data repository), which Refresh can start.
 * The key (a GitHub fine-grained token) is typed once per device and stays in this browser. */
(function () {
  const REAL_FETCH = window.fetch.bind(window);
  const API_DEFAULT = "https://api.github.com";
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const nowSec = () => Math.floor(Date.now() / 1000);
  const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  const lsDel = k => { try { localStorage.removeItem(k); } catch (e) {} };
  const escH = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
  const tellUser = msg => { if (typeof window.toast === "function") window.toast(msg); };

  /* ------------------------------------------------------------------ settings (this device only) */
  let cfg = null;
  try { cfg = JSON.parse(lsGet("fr-gh") || "null"); } catch (e) {}
  if (cfg && !(cfg.repo && cfg.token)) cfg = null;
  if (cfg && !cfg.branch) cfg.branch = "main";
  function apiBase() {
    const q = new URLSearchParams(location.search).get("api");   /* testing only: honored on localhost, never on the real site */
    return q && /^(127\.0\.0\.1|localhost)$/.test(location.hostname) ? q : API_DEFAULT;
  }

  /* ------------------------------------------------------------------ talking to GitHub */
  class GhError extends Error { constructor(msg, status) { super(msg); this.status = status || 0; } }
  async function gh(path, opt) {
    opt = opt || {};
    const headers = Object.assign({Authorization: "Bearer " + cfg.token, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28"}, opt.headers || {});
    try { return await REAL_FETCH(apiBase() + "/repos/" + cfg.repo + path, Object.assign({}, opt, {headers})); }
    catch (e) { throw new GhError("Cannot reach GitHub (offline?).", 0); }
  }
  async function errFrom(r) {
    let msg = "GitHub said " + r.status + ".";
    try { const j = await r.clone().json(); if (j && j.message) msg = j.message; } catch (e) {}
    if (r.status === 401) return new GhError("GitHub no longer accepts this key. It may have expired.", 401);
    if (r.status === 403 && r.headers.get("x-ratelimit-remaining") === "0") return new GhError("GitHub's hourly request limit was reached. Try again in a few minutes.", 403);
    if (r.status === 403 || r.status === 404) msg += " The key may be missing a permission (it needs Contents and Actions, read and write, on the data repository).";
    return new GhError(msg, r.status);
  }
  async function ghOk(path, opt) {
    const r = await gh(path, opt);
    if (r.ok || r.status === 304) return r;
    throw await errFrom(r);
  }
  const enc = p => p.split("/").map(encodeURIComponent).join("/");
  function b64enc(str) {
    const b = new TextEncoder().encode(str);
    let s = "";
    for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function b64dec(b64) {
    const s = atob(b64.replace(/\s/g, "")), b = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    return new TextDecoder().decode(b);
  }
  async function blobText(sha) {
    const r = await ghOk("/git/blobs/" + sha, {headers: {Accept: "application/vnd.github.raw+json"}, cache: "no-store"});
    return r.text();
  }
  async function getFile(path) {
    const r = await gh("/contents/" + enc(path) + "?ref=" + encodeURIComponent(cfg.branch), {cache: "no-store"});
    if (r.status === 404) return {sha: null, text: ""};
    if (!r.ok) throw await errFrom(r);
    const j = await r.json();
    if (j.encoding === "base64" && j.content) return {sha: j.sha, text: b64dec(j.content)};
    return {sha: j.sha, text: await blobText(j.sha)};
  }

  /* ------------------------------------------------------------------ this browser's copy (IndexedDB) */
  let idb = null;
  function idbOpen() {
    return new Promise(res => {
      try {
        const rq = indexedDB.open("fr-web", 1);
        rq.onupgradeneeded = () => rq.result.createObjectStore("files", {keyPath: "path"});
        rq.onsuccess = () => { idb = rq.result; res(true); };
        rq.onerror = () => res(false);
      } catch (e) { res(false); }
    });
  }
  const idbDo = (mode, fn) => new Promise(res => {
    if (!idb) return res([]);
    try { const rq = fn(idb.transaction("files", mode).objectStore("files")); rq.onsuccess = () => res(rq.result || []); rq.onerror = () => res([]); } catch (e) { res([]); }
  });
  const idbAll = () => idbDo("readonly", s => s.getAll());
  const idbPut = rec => idbDo("readwrite", s => s.put(rec));
  const idbDel = path => idbDo("readwrite", s => s.delete(path));
  const idbClear = () => idbDo("readwrite", s => s.clear());

  /* ------------------------------------------------------------------ the data */
  const D = {
    files: new Map(),            /* path -> {sha, text}  (story files drop their text once parsed) */
    feeds: [], feedMap: new Map(), byFeed: new Map(), all: [],
    errors: {}, results: null,
    readSet: new Set(), savedMap: new Map(),
    pend: {read: {}, saved: {}},   /* changes made here that are not in GitHub yet */
    lastCheck: 0, loaded: false, run: null, lastRunPoll: 0,
    refresh: {running: false, done: 0, total: 0, last: 0},
    sync: {enabled: true, state: "syncing", last_ok: 0, last_try: 0, message: "", host: "this device"},
    onChange: null
  };
  try { const p = JSON.parse(lsGet("fr-pending") || "null"); if (p && p.read && p.saved) D.pend = p; } catch (e) {}
  const savePend = () => lsSet("fr-pending", JSON.stringify(D.pend));
  const wanted = p => p === "feeds.json" || p === "state/read.txt" || p === "state/saved.jsonl" || p === "state/fetch-errors.json" ||
    p === "state/inbox-results.json" || /^stories\/\d+\.jsonl$/.test(p);
  const lines = t => (t || "").split(/\r?\n/).filter(Boolean);

  function parseStories(fid, text) {
    const out = [];
    for (const line of lines(text)) {
      let o; try { o = JSON.parse(line); } catch (e) { continue; }
      o.feed_id = fid; o.published = o.published || 0; o.content = o.content || ""; o.title = o.title || ""; o.link = o.link || ""; o.author = o.author || "";
      out.push(o);
    }
    return out;
  }
  function ingest(paths) {
    /* rebuild what depends on the files in `paths` (all of them when null) */
    const every = !paths, has = p => every || paths.includes(p);
    if (has("feeds.json")) {
      let list = []; const f = D.files.get("feeds.json");
      try { list = JSON.parse((f && f.text) || "[]"); } catch (e) {}
      D.feeds = list; D.feedMap = new Map(list.map(x => [x.id, x]));
    }
    let storiesChanged = false;
    for (const [p, f] of D.files) {
      const m = /^stories\/(\d+)\.jsonl$/.exec(p);
      if (m && (every || paths.includes(p)) && f.text != null) { D.byFeed.set(+m[1], parseStories(+m[1], f.text)); f.text = null; storiesChanged = true; }
    }
    for (const fid of [...D.byFeed.keys()]) if (!D.files.has("stories/" + fid + ".jsonl")) { D.byFeed.delete(fid); storiesChanged = true; }
    if (has("state/read.txt")) { const f = D.files.get("state/read.txt"); D.readSet = new Set(lines(f && f.text)); }
    if (has("state/saved.jsonl")) {
      const f = D.files.get("state/saved.jsonl"); D.savedMap = new Map();
      for (const l of lines(f && f.text)) { try { const o = JSON.parse(l); D.savedMap.set(o.id, o.saved_at || 0); } catch (e) {} }
    }
    if (has("state/fetch-errors.json")) { const f = D.files.get("state/fetch-errors.json"); try { D.errors = JSON.parse((f && f.text) || "{}"); } catch (e) { D.errors = {}; } }
    if (has("state/inbox-results.json")) { const f = D.files.get("state/inbox-results.json"); try { D.results = JSON.parse((f && f.text) || "null"); } catch (e) { D.results = null; } }
    if (storiesChanged || every) {
      D.all = [].concat(...D.byFeed.values()).sort((a, b) => (b.published - a.published) || (a.id < b.id ? -1 : 1));
    }
    applyState();
  }
  function applyState() {
    const P = D.pend;
    for (const s of D.all) {
      const pr = P.read[s.id];
      s.is_read = pr !== undefined ? pr : (D.readSet.has(s.id) ? 1 : 0);
      const ps = P.saved[s.id];
      if (ps !== undefined) { s.saved = ps ? 1 : 0; s.saved_at = ps || 0; }
      else if (D.savedMap.has(s.id)) { s.saved = 1; s.saved_at = D.savedMap.get(s.id) || 0; }
      else { s.saved = 0; s.saved_at = 0; }
    }
  }

  /* ------------------------------------------------------------------ serialize the slow work (one GitHub job at a time) */
  let chain = Promise.resolve();
  function exclusive(fn) { const p = chain.then(fn); chain = p.catch(() => {}); return p; }

  /* ------------------------------------------------------------------ sync status (the GitHub button) */
  function setSync(state, message) {
    D.sync.state = state; D.sync.last_try = nowSec();
    if (state === "ok") { D.sync.last_ok = nowSec(); D.sync.message = ""; } else if (message) D.sync.message = message;
  }
  function failed(e) {
    if (e && e.status === 401) { setSync("error", e.message); if (D.loaded) reconnect(e.message); return; }
    setSync("error", (e && e.message) || "Something went wrong talking to GitHub.");
  }

  /* ------------------------------------------------------------------ loading from GitHub */
  let loadBar = null;
  function showLoad(text, frac) {
    if (!loadBar) {
      loadBar = document.createElement("div"); loadBar.id = "webload"; loadBar.setAttribute("role", "status");
      loadBar.innerHTML = '<div class="wl-card"><b id="wlText"></b><div class="wl-track"><i id="wlFill"></i></div><p class="hint" id="wlNote"></p></div>';
      document.body.appendChild(loadBar);
    }
    loadBar.hidden = false;
    document.getElementById("wlText").textContent = text;
    document.getElementById("wlFill").style.width = Math.round((frac || 0) * 100) + "%";
    document.getElementById("wlNote").textContent = frac !== undefined && D.all.length === 0 ? "The first visit on a device downloads your whole library once. After that only changes are downloaded." : "";
  }
  const hideLoad = () => { if (loadBar) loadBar.hidden = true; };

  async function pool(items, n, fn) {
    let i = 0;
    await Promise.all(Array.from({length: Math.min(n, items.length)}, async () => { while (i < items.length) { const k = i++; await fn(items[k], k); } }));
  }

  async function checkRemote(force, quiet) {
    if (!cfg) return false;
    return exclusive(async () => {
      const t = Date.now();
      if (!force && t - D.lastCheck < 45000) return false;
      D.lastCheck = t;
      if (!quiet) setSync("syncing");
      try {
        const r = await ghOk("/git/trees/" + encodeURIComponent(cfg.branch) + "?recursive=1", {cache: "no-cache"});
        const j = await r.json();
        if (j.truncated) throw new GhError("The data repository is too large for the web reader to list.", 0);
        const remote = new Map();
        for (const e of j.tree) if (e.type === "blob" && wanted(e.path)) remote.set(e.path, e.sha);
        if (!remote.has("feeds.json")) throw new GhError("This repository has no feeds.json. Is it the right repository?", 0);
        const todo = [...remote.keys()].filter(p => { const c = D.files.get(p); return !c || c.sha !== remote.get(p); });
        const gone = [...D.files.keys()].filter(p => !remote.has(p));
        if (!todo.length && !gone.length) { setSync("ok"); return false; }
        let done = 0;
        if (!D.loaded || todo.length > 12) showLoad("Downloading " + todo.length + " file" + (todo.length === 1 ? "" : "s") + " from GitHub…", 0);
        const got = new Map();
        await pool(todo, 6, async p => {
          got.set(p, await blobText(remote.get(p)));
          done++;
          if (loadBar && !loadBar.hidden) showLoad("Downloading " + done + " of " + todo.length + " files…", done / todo.length);
        });
        for (const [p, text] of got) { D.files.set(p, {sha: remote.get(p), text}); }
        for (const p of gone) D.files.delete(p);
        ingest(todo.concat(gone));
        for (const [p, text] of got) idbPut({path: p, sha: remote.get(p), text});
        for (const p of gone) idbDel(p);
        setSync("ok");
        hideLoad();
        announceResults();
        if (D.loaded && D.onChange) D.onChange();
        return true;
      } catch (e) { hideLoad(); failed(e); return false; }
    });
  }

  let lastResultsSeen = parseInt(lsGet("fr-results-seen") || "0", 10) || 0;
  function announceResults() {
    const r = D.results;
    if (!r || !r.time || r.time <= lastResultsSeen || !D.loaded) return;
    lastResultsSeen = r.time; lsSet("fr-results-seen", String(r.time));
    const bad = (r.results || []).filter(x => !x.ok), good = (r.results || []).filter(x => x.ok);
    if (good.length) tellUser("Added " + good.map(x => x.title).slice(0, 3).join(", ") + (good.length > 3 ? " and " + (good.length - 3) + " more" : "") + ".");
    if (bad.length) setTimeout(() => tellUser("Could not add " + bad[0].url + ": " + bad[0].error), good.length ? 3800 : 0);
  }

  /* ------------------------------------------------------------------ writing to GitHub */
  async function mutate(path, fn, message) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const cur = await getFile(path);
      const next = fn(cur.text);
      if (next === cur.text) { return {changed: false, text: cur.text}; }
      const body = {message, content: b64enc(next), branch: cfg.branch};
      if (cur.sha) body.sha = cur.sha;
      const r = await gh("/contents/" + enc(path), {method: "PUT", headers: {"Content-Type": "application/json"}, body: JSON.stringify(body)});
      if (r.ok) {
        const j = await r.json();
        D.files.set(path, {sha: j.content.sha, text: next});
        if (!/^stories\//.test(path)) idbPut({path, sha: j.content.sha, text: next});
        return {changed: true, text: next};
      }
      if (r.status === 409 || r.status === 422) { await sleep(400 + attempt * 600); continue; }
      throw await errFrom(r);
    }
    throw new GhError("GitHub kept changing this file while the reader tried to save. Try again in a moment.", 409);
  }

  let flushTimer = 0, flushing = false, flushAgain = false;
  function flushSoon(ms) { clearTimeout(flushTimer); flushTimer = setTimeout(flushNow, ms == null ? 4000 : ms); }
  function flushNow() {
    clearTimeout(flushTimer);
    if (!cfg) return Promise.resolve();
    if (flushing) { flushAgain = true; return Promise.resolve(); }
    flushing = true;
    return exclusive(async () => {
      try {
        const rd = Object.assign({}, D.pend.read), sv = Object.assign({}, D.pend.saved);
        const nr = Object.keys(rd).length, ns = Object.keys(sv).length;
        if (!nr && !ns) return;
        setSync("syncing");
        if (nr) {
          const n1 = Object.values(rd).filter(Boolean).length;
          await mutate("state/read.txt", txt => {
            const set = new Set(lines(txt));
            for (const id of Object.keys(rd)) rd[id] ? set.add(id) : set.delete(id);
            return [...set].sort().map(x => x + "\n").join("");
          }, "Web reader: " + (n1 ? n1 + " marked read" : "") + (n1 && nr - n1 ? ", " : "") + (nr - n1 ? (nr - n1) + " marked unread" : ""));
          ingest(["state/read.txt"]);
          for (const id of Object.keys(rd)) if (D.pend.read[id] === rd[id]) delete D.pend.read[id];
        }
        if (ns) {
          await mutate("state/saved.jsonl", txt => {
            const m = new Map();
            for (const l of lines(txt)) { try { const o = JSON.parse(l); m.set(o.id, o.saved_at || 0); } catch (e) {} }
            for (const id of Object.keys(sv)) sv[id] ? m.set(id, sv[id]) : m.delete(id);
            return [...m.keys()].sort().map(id => JSON.stringify({id, saved_at: m.get(id)}) + "\n").join("");
          }, "Web reader: " + ns + " saved or unsaved");
          ingest(["state/saved.jsonl"]);
          for (const id of Object.keys(sv)) if (D.pend.saved[id] === sv[id]) delete D.pend.saved[id];
        }
        savePend();
        setSync("ok");
      } catch (e) { failed(e); if (!(e && e.status === 401)) flushSoon(30000); }
      finally { flushing = false; if (flushAgain) { flushAgain = false; flushSoon(500); } }
    });
  }

  function editFeeds(fn, message) {
    return exclusive(async () => {
      try {
        setSync("syncing");
        const out = await mutate("feeds.json", txt => {
          let list = []; try { list = JSON.parse(txt || "[]"); } catch (e) {}
          const next = fn(list) || list;
          const sk = o => { const r = {}; Object.keys(o).sort().forEach(k => { r[k] = o[k]; }); return r; };
          return JSON.stringify(next.slice().sort((a, b) => a.id - b.id).map(sk), null, 1) + "\n";
        }, message);
        ingest(["feeds.json"]);
        setSync("ok");
        return out;
      } catch (e) { failed(e); throw e; }
    });
  }

  /* ------------------------------------------------------------------ the fetch job on GitHub */
  let dispatchTimer = 0;
  function askForFetch(delay) {
    D.refresh.running = true; D.refresh.done = 0; D.refresh.total = 0;
    D.run = {since: Date.now(), dispatched: false};
    clearTimeout(dispatchTimer);
    dispatchTimer = setTimeout(async () => {
      try {
        const r = await gh("/actions/workflows/fetch.yml/dispatches", {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({ref: cfg.branch})});
        if (!r.ok) throw await errFrom(r);
        D.run.dispatched = true; D.run.since = Date.now();
      } catch (e) {
        D.refresh.running = false; D.run = null;
        tellUser("Could not start the fetch on GitHub: " + e.message);
        failed(e);
      }
    }, delay == null ? 2500 : delay);
  }
  async function watchRun(force) {
    if (!cfg) return;
    if (!D.run && !force) return;
    const t = Date.now();
    if (!force && t - D.lastRunPoll < 4500) return;
    D.lastRunPoll = t;
    let runs;
    try {
      const r = await gh("/actions/workflows/fetch.yml/runs?per_page=5", {cache: "no-store"});
      if (!r.ok) { if (D.run && t - D.run.since > 60000) { D.refresh.running = false; D.run = null; } return; }
      runs = (await r.json()).workflow_runs || [];
    } catch (e) { return; }
    const latest = runs[0];
    if (!D.run) {                                        /* first look: is a fetch running right now, and when did the last one finish? */
      const done = runs.find(x => x.status === "completed");
      if (done) D.refresh.last = Math.floor(Date.parse(done.updated_at) / 1000);
      if (latest && latest.status !== "completed") { D.refresh.running = true; D.run = {since: Date.parse(latest.created_at) - 1000, dispatched: true}; }
      return;
    }
    if (!D.run.dispatched) return;
    const mine = runs.filter(x => Date.parse(x.created_at) >= D.run.since - 60000).sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))[0];
    if (!mine) { if (t - D.run.since > 120000) { D.refresh.running = false; D.run = null; tellUser("The fetch on GitHub did not start. Check the Actions tab of the data repository."); } return; }
    if (mine.status !== "completed") return;
    await checkRemote(true, true);
    D.refresh.last = Math.floor(Date.parse(mine.updated_at) / 1000);
    D.refresh.running = false; D.run = null;
    if (mine.conclusion && mine.conclusion !== "success") tellUser("The fetch on GitHub ended with: " + mine.conclusion + ".");
  }

  /* GitHub's own timer runs only a few times a day, so when the app is opened (or comes back to the front)
     and the last fetch finished more than 30 minutes ago, ask GitHub for a fresh one. At most once every 10 minutes. */
  const STALE_MS = 30 * 60 * 1000;
  let lastAuto = 0;
  async function refreshIfStale() {
    if (!cfg || !D.loaded || D.refresh.running || D.run || navigator.onLine === false) return;
    if (Date.now() - lastAuto < 10 * 60 * 1000) return;
    await watchRun(true);                                  /* learns when the last fetch finished, and whether one is running right now */
    if (D.refresh.running || D.run) return;
    if (D.refresh.last && Date.now() - D.refresh.last * 1000 < STALE_MS) return;
    lastAuto = Date.now();
    askForFetch(1500);
    for (let i = 0; i < 30 && (D.run || D.refresh.running); i++) { await new Promise(r => setTimeout(r, 6000)); await watchRun(false); }
  }

  /* ------------------------------------------------------------------ queries (the same questions server.py asked SQLite) */
  const ta = document.createElement("textarea");
  const unesc = s => { if (s.indexOf("&") < 0) return s; ta.innerHTML = s; return ta.value; };
  const toText = s => unesc((s || "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
  const undouble = t => { t = t.trim(); const n = t.length; return n >= 4 && n % 2 === 0 && t.slice(0, n / 2) === t.slice(n / 2) ? t.slice(0, n / 2).trim() : t; };
  const sourceKey = t => t.toLowerCase().trim().replace(/^talkwalker alert: \d+ results for /, "alert: ").replace(/[\[\]"“”]/g, "").replace(/\s+/g, " ");
  const feedTitle = fid => { const f = D.feedMap.get(fid); return f ? f.title : ""; };
  const yearOf = sec => String(new Date(sec * 1000).getFullYear());

  function scopeFilter(q) {
    const ids = q.feed ? new Set(String(q.feed).split(",").map(x => x.trim()).filter(x => /^\d+$/.test(x)).map(Number)) : null;
    if (ids && !ids.size) ids.add(0);
    const folder = q.folder || "", view = q.view, needle = (q.q || "").toLowerCase();
    return s => {
      const f = D.feedMap.get(s.feed_id);
      if (!f) return false;
      if (ids && !ids.has(s.feed_id)) return false;
      if (folder && !(f.folder === folder || (f.folder || "").startsWith(folder + " / "))) return false;
      if (view !== "saved" && f.hidden) return false;
      if (view === "unread" && s.is_read) return false;
      if (view === "saved" && !s.saved) return false;
      if (q.year && /^\d{4}$/.test(q.year) && yearOf(q.ybasis === "saved" ? s.saved_at : s.published) !== q.year) return false;
      if (needle) { if (s._lc === undefined) s._lc = (s.title + "\n" + s.content).toLowerCase(); if (!s._lc.includes(needle)) return false; }
      return true;
    };
  }
  function storyOut(s) {
    const c = s.content.slice(0, 8000), m = /<img[^>]+src="([^"]+)"/.exec(c), image = m ? unesc(m[1]) : "", full = toText(c);
    return {id: s.id, feed_id: s.feed_id, title: s.title, link: s.link, author: s.author, published: s.published, is_read: s.is_read, saved: s.saved,
      tags: [], topics: [], clen: s.content.length, feed_title: feedTitle(s.feed_id), image,
      snippet: full.slice(0, 650) + (full.length > 650 ? "…" : ""), more: full.length > 650 || s.content.length > 8000 || !!image};
  }
  function apiStories(q) {
    const limit = Math.min(parseInt(q.limit || "100", 10) || 100, 300), offset = parseInt(q.offset || "0", 10) || 0, ok = scopeFilter(q);
    let list = D.all.filter(ok);
    if (q.view === "saved") list = list.sort((a, b) => (b.saved_at - a.saved_at) || (b.published - a.published));
    const res = {stories: list.slice(offset, offset + limit).map(storyOut), more: list.length > offset + limit};
    if (q.view === "saved" && offset === 0) res.total = list.length;
    return res;
  }
  function apiFeeds() {
    const feeds = []; let unread = 0, saved = 0;
    for (const s of D.all) if (s.saved) saved++;
    for (const f of D.feeds) {
      if (f.hidden) continue;
      const list = D.byFeed.get(f.id) || [];
      let u = 0, newest = 0;
      for (const s of list) { if (!s.is_read) u++; if (s.published > newest) newest = s.published; }
      unread += u;
      feeds.push({id: f.id, title: f.title, xml_url: f.xml_url, html_url: f.html_url || "", folder: f.folder || "", pos: f.pos || 0, error: D.errors[f.id] || "",
        last_fetch: D.refresh.last || D.sync.last_ok || nowSec(), unread: u, total: list.length, newest: newest || null});
    }
    feeds.sort((a, b) => (a.folder < b.folder ? -1 : a.folder > b.folder ? 1 : 0) || a.pos - b.pos);
    return {feeds, saved, unread, refresh: Object.assign({}, D.refresh)};
  }
  function savedFacets() {
    const saved = D.all.filter(s => s.saved), tally = (arr, keyf) => { const m = new Map(); for (const x of arr) { const k = keyf(x); if (k != null) m.set(k, (m.get(k) || 0) + 1); } return [...m].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([y, n]) => ({y, n})); };
    const perFeed = new Map(); for (const s of saved) perFeed.set(s.feed_id, (perFeed.get(s.feed_id) || 0) + 1);
    const groups = new Map();
    for (const [fid, n] of perFeed) {
      const f = D.feedMap.get(fid); if (!f) continue;
      let title = undouble(f.title || "");
      const m = /^Talkwalker Alert: \d+ results for (.*)$/.exec(title);
      if (m) title = "Alert: " + m[1].trim().replace(/^[ \[\]"“”]+|[ \[\]"“”]+$/g, "");
      const key = sourceKey(title);
      let g = groups.get(key); if (!g) { g = {title, n: 0, ids: [], best: [-1, -1]}; groups.set(key, g); }
      g.n += n; g.ids.push(fid);
      const rank = [f.hidden ? 0 : 1, n];
      if (rank[0] > g.best[0] || (rank[0] === g.best[0] && rank[1] > g.best[1])) { g.best = rank; g.title = title; }
    }
    const sources = [...groups.values()].map(g => ({id: g.ids.join(","), title: g.title, n: g.n})).sort((a, b) => (a.title.toLowerCase() < b.title.toLowerCase() ? -1 : 1));
    return {years_pub: tally(saved, s => yearOf(s.published)), years_saved: tally(saved.filter(s => s.saved_at > 0), s => yearOf(s.saved_at)), sources, tags: [], topics: []};
  }

  /* ------------------------------------------------------------------ changes made in the page */
  function setRead(ids, flag) {
    const byId = new Map(); let any = false;
    for (const s of D.all) if (ids.length < 50 ? ids.includes(s.id) : true) byId.set(s.id, s);
    for (const id of ids) {
      const s = byId.get(id); if (!s) continue;
      s.is_read = flag ? 1 : 0;
      if ((D.readSet.has(id) ? 1 : 0) === s.is_read) delete D.pend.read[id]; else D.pend.read[id] = s.is_read;
      any = true;
    }
    if (any) { savePend(); flushSoon(); }
  }
  function setSaved(id, flag) {
    const s = D.all.find(x => x.id === id); if (!s) return;
    s.saved = flag ? 1 : 0; s.saved_at = flag ? nowSec() : 0;
    const was = D.savedMap.has(id);
    if (!!flag === was) delete D.pend.saved[id]; else D.pend.saved[id] = flag ? s.saved_at || 1 : 0;
    savePend(); flushSoon();
  }

  /* ------------------------------------------------------------------ export of saved stories */
  function exportSaved(fmt) {
    const rows = D.all.filter(s => s.saved).sort((a, b) => (b.saved_at - a.saved_at)), stamp = new Date().toISOString().slice(0, 10);
    const p2 = n => String(n).padStart(2, "0");
    const fd = t => { if (!t) return ""; const d = new Date(t * 1000); return d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate()) + " " + p2(d.getHours()) + ":" + p2(d.getMinutes()); };
    if (fmt === "json") return [JSON.stringify(rows.map(r => ({title: r.title, feed: feedTitle(r.feed_id), author: r.author, link: r.link, published: fd(r.published), saved: fd(r.saved_at), content_html: r.content})), null, 2), "application/json", "saved-stories-" + stamp + ".json"];
    if (fmt === "csv") {
      const q = v => { v = String(v == null ? "" : v); return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
      const out = [["title", "feed", "author", "published", "saved", "link", "text"].join(",")];
      for (const r of rows) out.push([r.title, feedTitle(r.feed_id), r.author, fd(r.published), fd(r.saved_at), r.link, toText(r.content)].map(q).join(","));
      return ["﻿" + out.join("\r\n") + "\r\n", "text/csv", "saved-stories-" + stamp + ".csv"];
    }
    if (fmt === "md") {
      const parts = ["# Saved stories (" + stamp + ")\n"];
      for (const r of rows) parts.push("## [" + r.title.replace(/\[/g, "(").replace(/\]/g, ")") + "](" + r.link + ")\n\n*" + feedTitle(r.feed_id) + (r.author ? ", " + r.author : "") + ", " + fd(r.published) + "*\n\n" + toText(r.content) + "\n");
      return [parts.join("\n"), "text/markdown", "saved-stories-" + stamp + ".md"];
    }
    const body = rows.map(r => '<article><h2><a href="' + escH(r.link || "#") + '">' + escH(r.title) + '</a></h2><p class="meta">' + escH(feedTitle(r.feed_id)) + (r.author ? " &middot; " + escH(r.author) : "") + " &middot; " + fd(r.published) + "</p>" + r.content + "</article>").join("");
    return ['<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Saved stories</title><style>body{font:16px/1.6 Georgia,serif;max-width:46rem;margin:2rem auto;padding:0 1rem;color:#222}article{border-bottom:1px solid #ccc;padding-bottom:1.5rem;margin-bottom:2rem}.meta{color:#666;font:14px sans-serif}img{max-width:100%;height:auto}</style></head><body><h1>Saved stories</h1><p class="meta">Exported ' + stamp + " &middot; " + rows.length + " stories</p>" + body + "</body></html>", "text/html", "saved-stories-" + stamp + ".html"];
  }
  function exportOpml() {
    const x = s => escH(s);
    const out = ['<?xml version="1.0" encoding="UTF-8"?>', '<opml version="1.1"><head><title>Feeds</title></head><body>'];
    let cur = null;
    for (const f of D.feeds.slice().sort((a, b) => ((a.folder || "") < (b.folder || "") ? -1 : (a.folder || "") > (b.folder || "") ? 1 : 0) || (a.pos - b.pos))) {
      if ((f.folder || "") !== cur) { if (cur) out.push("</outline>"); cur = f.folder || ""; if (cur) out.push('<outline text="' + x(cur) + '" title="' + x(cur) + '">'); }
      out.push('<outline text="' + x(f.title) + '" title="' + x(f.title) + '" type="rss" xmlUrl="' + x(f.xml_url) + '" htmlUrl="' + x(f.html_url || "") + '"/>');
    }
    if (cur) out.push("</outline>");
    out.push("</body></opml>");
    return [out.join("\n"), "text/xml", "feeds.opml"];
  }
  function download(body, type, name) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([body], {type: type + ";charset=utf-8"}));
    a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 8000);
  }
  document.addEventListener("click", e => {
    const a = e.target.closest && e.target.closest('a[href^="api/export"]');
    if (!a) return;
    e.preventDefault();
    const href = a.getAttribute("href");
    const [body, type, name] = href.startsWith("api/export_opml") ? exportOpml() : exportSaved(new URLSearchParams(href.split("?")[1] || "").get("fmt") || "html");
    download(body, type, name);
  }, true);

  /* ------------------------------------------------------------------ feed list changes */
  const hostOf = u => (u || "").replace(/^https?:\/\//, "").split("/")[0];
  async function addFeed(b) {
    let url = (b.url || "").trim();
    if (!url) throw new Error("Paste an address first.");
    if (!/^https?:\/\//i.test(url)) url = "https://" + url;
    const have = D.feeds.find(f => (f.xml_url || "").replace(/\/+$/, "").toLowerCase() === url.replace(/\/+$/, "").toLowerCase());
    if (have) {
      if (have.hidden || (b.folder && have.folder !== b.folder)) await editFeeds(list => { const f = list.find(x => x.id === have.id); if (f) { f.hidden = 0; if (b.folder) f.folder = b.folder; } }, "Web reader: restore " + have.title);
      return {id: have.id, title: have.title, xml_url: have.xml_url};
    }
    try {
      await exclusive(async () => {
        await mutate("inbox/add_feeds.json", txt => {
          let list = []; try { list = JSON.parse(txt || "[]"); } catch (e) {}
          if (!list.some(x => x.url === url)) list.push({url, title: b.title || "", folder: b.folder || "", requested: new Date().toISOString()});
          return JSON.stringify(list, null, 1) + "\n";
        }, "Web reader: ask GitHub to add " + hostOf(url));
      });
    } catch (e) { failed(e); throw e; }
    askForFetch(4000);
    return {id: 0, title: b.title || hostOf(url), xml_url: url};
  }
  async function removeFeed(id) {
    const f = D.feedMap.get(id);
    const savedN = (D.byFeed.get(id) || []).filter(s => s.saved).length;
    await editFeeds(list => {
      const i = list.findIndex(x => x.id === id); if (i < 0) return;
      if (savedN) list[i].hidden = 1; else list.splice(i, 1);
    }, "Web reader: remove " + (f ? f.title : "feed " + id));
    if (!savedN) { D.byFeed.delete(id); D.all = D.all.filter(s => s.feed_id !== id); }
    else D.all = D.all.filter(s => s.feed_id !== id || s.saved);
    if (savedN) D.byFeed.set(id, (D.byFeed.get(id) || []).filter(s => s.saved));
    return {kept_saved: savedN};
  }
  async function importOpml(buf) {
    const doc = new DOMParser().parseFromString(new TextDecoder().decode(buf), "text/xml");
    if (doc.querySelector("parsererror") || !doc.querySelector("body")) throw new Error("That file is not an OPML list of feeds.");
    const found = [];
    (function walk(el, path) {
      for (const o of el.children) {
        if (o.tagName !== "outline") continue;
        const url = o.getAttribute("xmlUrl");
        if (url) found.push({url, title: o.getAttribute("title") || o.getAttribute("text") || url, html_url: o.getAttribute("htmlUrl") || "", folder: path.join(" / ")});
        else { const name = o.getAttribute("title") || o.getAttribute("text") || ""; walk(o, name ? path.concat(name) : path); }
      }
    })(doc.querySelector("body"), []);
    let added = 0;
    await editFeeds(list => {
      const have = new Set(list.map(f => (f.xml_url || "").toLowerCase()));
      let id = list.reduce((m, f) => Math.max(m, f.id), 0), pos = list.reduce((m, f) => Math.max(m, f.pos || 0), 0);
      for (const f of found) {
        if (have.has(f.url.toLowerCase())) continue;
        have.add(f.url.toLowerCase());
        list.push({id: ++id, title: f.title, xml_url: f.url, html_url: f.html_url, folder: f.folder, pos: ++pos, hidden: 0});
        added++;
      }
    }, "Web reader: import " + found.length + " feeds from OPML");
    if (added) askForFetch(3000);
    return {added};
  }

  /* ------------------------------------------------------------------ the answers, by address */
  const J = (obj, status) => new Response(JSON.stringify(obj), {status: status || 200, headers: {"Content-Type": "application/json"}});
  const ROUTES = {
    "api/feeds": async () => { checkRemote(false); watchRun(false); return apiFeeds(); },
    "api/stories": async (q) => apiStories(q),
    "api/saved_facets": async () => savedFacets(),
    "api/saved_tags": async () => ({tags: savedFacets().tags}),
    "api/story": async (q) => {
      const s = D.all.find(x => x.id === q.id);
      if (!s) throw Object.assign(new Error("not found"), {status: 404});
      return {id: s.id, feed_id: s.feed_id, title: s.title, link: s.link, author: s.author, content: s.content, published: s.published, fetched: s.fetched || 0, is_read: s.is_read, saved: s.saved, saved_at: s.saved_at, feed_title: feedTitle(s.feed_id)};
    },
    "api/read": async (q, b) => { setRead(b.ids || [], b.read !== false); return {ok: true}; },
    "api/save": async (q, b) => { setSaved(b.id, b.saved !== false); return {ok: true}; },
    "api/mark_all": async (q, b) => {
      const ok = scopeFilter(Object.assign({}, b, {view: "unread", q: ""})), ids = D.all.filter(ok).map(s => s.id);
      setRead(ids, true); return {ids};
    },
    "api/refresh": async () => { if (!D.refresh.running) askForFetch(0); return {ok: true}; },
    "api/sync_now": async () => { checkRemote(true); flushNow(); return {ok: true}; },
    "api/add_feed": async (q, b) => addFeed(b),
    "api/remove_feed": async (q, b) => removeFeed(+b.id),
    "api/edit_feed": async (q, b) => { await editFeeds(list => { const f = list.find(x => x.id === +b.id); if (f) { f.title = b.title; f.folder = b.folder || ""; } }, "Web reader: edit feed"); return {ok: true}; },
    "api/reorder": async (q, b) => {
      await editFeeds(list => { const m = new Map(list.map(f => [f.id, f])); (b.items || []).forEach((it, i) => { const f = m.get(+it.id); if (f) { f.pos = i; f.folder = it.folder || ""; } }); }, "Web reader: rearrange feeds");
      return {ok: true};
    },
    "api/replace_feed": async (q, b) => {
      const old = D.feedMap.get(+b.id); if (!old) throw new Error("That feed is not in the list.");
      const r = await addFeed({url: b.url, title: old.title, folder: old.folder});
      await removeFeed(old.id);
      return {id: r.id, xml_url: b.url};
    },
    "api/preview": async () => { throw Object.assign(new Error("Previews are not available in the web edition. Add the feed and its stories appear after the next fetch."), {status: 400}); },
  };
  async function handleApi(url, init) {
    const u = new URL(url, "http://local/"), name = u.pathname.replace(/^\//, ""), q = Object.fromEntries(u.searchParams);
    if (name === "api/sync_status") return J(Object.assign({}, D.sync));
    if (name === "api/events") return J({});
    const route = ROUTES[name];
    try {
      await ready;
      if (name === "api/import_opml") return J(await importOpml(init.body));
      if (!route) return J({error: "not found"}, 404);
      let body = {};
      if (init && init.body && typeof init.body === "string") { try { body = JSON.parse(init.body); } catch (e) {} }
      return J(await route(q, body));
    } catch (e) { return J({error: e.message || "Something went wrong."}, e.status && e.status >= 400 && e.status < 600 && e.status !== 401 ? e.status : 500); }
  }
  window.fetch = function (input, init) {
    const url = typeof input === "string" ? input : (input && input.url) || "";
    return /^api\//.test(url) ? handleApi(url, init || {}) : REAL_FETCH(input, init);
  };
  /* the page listens for "new stories" pushes; here a push means GitHub's copy changed */
  window.EventSource = class {
    constructor() { D.onChange = () => { if (this.onmessage) this.onmessage({data: "{}"}); }; setTimeout(() => this.onopen && this.onopen(), 0); }
    close() { D.onChange = null; }
  };

  /* ------------------------------------------------------------------ connecting this device */
  let connectBox = null, connectDone = null;
  function connectUI(note) {
    return new Promise(resolve => {
      connectDone = resolve;
      if (!connectBox) {
        connectBox = document.createElement("div"); connectBox.id = "webconnect"; connectBox.setAttribute("role", "dialog"); connectBox.setAttribute("aria-modal", "true");
        connectBox.innerHTML =
          '<div class="wc-card"><h2>Connect this device</h2>' +
          '<p>Your feeds, stories and read/saved lists live in a private GitHub repository. Each device gets its own key to open it. The key stays in this browser and is never sent anywhere except GitHub.</p>' +
          '<p class="wc-err" id="wcNote" role="alert"></p>' +
          '<ol class="wc-steps"><li>Open <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener noreferrer">github.com/settings/personal-access-tokens/new</a> and sign in.</li>' +
          '<li>Name it for this device (for example &ldquo;Android phone&rdquo;). Expiration: one year.</li>' +
          '<li>Repository access: <b>Only select repositories</b>, then pick <b>feed-reader-data</b>.</li>' +
          '<li>Under Repository permissions set <b>Contents</b> and <b>Actions</b> to <b>Read and write</b>. Leave the rest alone.</li>' +
          '<li>Click Generate token, copy it, and paste it here.</li></ol>' +
          '<label for="wcRepo">Repository</label><input id="wcRepo" class="search" type="text" autocomplete="off" spellcheck="false">' +
          '<label for="wcKey">Key</label><div class="wc-keyrow"><input id="wcKey" class="search" type="text" autocomplete="off" spellcheck="false" placeholder="github_pat_…"><button type="button" class="wc-x" id="wcClear" aria-label="Clear the key box" title="Clear" hidden>&times;</button></div>' +
          '<div class="wc-row"><button class="btn primary" id="wcGo" type="button">Connect</button><button class="btn" id="wcCancel" type="button" hidden>Cancel</button></div></div>';
        document.body.appendChild(connectBox);
        const key = connectBox.querySelector("#wcKey"), x = connectBox.querySelector("#wcClear");
        key.addEventListener("input", () => { x.hidden = !key.value; });
        x.addEventListener("click", () => { key.value = ""; x.hidden = true; key.focus(); });
        key.addEventListener("keydown", e => { if (e.key === "Enter") connectGo(); });
        connectBox.querySelector("#wcGo").addEventListener("click", connectGo);
        connectBox.querySelector("#wcCancel").addEventListener("click", () => { connectBox.hidden = true; if (connectDone) connectDone(false); });
      }
      connectBox.hidden = false;
      connectBox.querySelector("#wcRepo").value = (cfg && cfg.repo) || "ruralben/feed-reader-data";
      connectBox.querySelector("#wcKey").value = ""; connectBox.querySelector("#wcClear").hidden = true;
      connectBox.querySelector("#wcNote").textContent = note || "";
      connectBox.querySelector("#wcCancel").hidden = !D.loaded;
      hideLoad();
      connectBox.querySelector("#wcKey").focus();
    });
  }
  async function connectGo() {
    const repo = connectBox.querySelector("#wcRepo").value.trim().replace(/^https?:\/\/github\.com\//, "").replace(/\.git$/, ""), token = connectBox.querySelector("#wcKey").value.trim();
    const note = connectBox.querySelector("#wcNote"), btn = connectBox.querySelector("#wcGo");
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) { note.textContent = "The repository should look like ruralben/feed-reader-data."; return; }
    if (!token) { note.textContent = "Paste the key first."; return; }
    btn.disabled = true; note.textContent = "Checking the key…";
    const prev = cfg; cfg = {repo, token, branch: "main"};
    try {
      const r = await gh("");
      if (r.status === 401) throw new Error("GitHub does not accept that key. Copy it again from GitHub (it is shown only once).");
      if (r.status === 404) throw new Error("That key cannot see " + repo + ". Check the repository name and that the key was given access to it.");
      if (!r.ok) throw await errFrom(r);
      const j = await r.json();
      cfg.branch = j.default_branch || "main";
      if (j.permissions && j.permissions.push === false) throw new Error("This key can only read the repository. Give it Contents: Read and write.");
      const w = await gh("/actions/workflows/fetch.yml");
      if (!w.ok) note.textContent = "Connected, but this key cannot use Actions, so Refresh and Add feed will not work until it has Actions: Read and write.";
      if (prev && prev.repo !== repo) { await idbClear(); D.files = new Map(); D.loaded = false; }
      lsSet("fr-gh", JSON.stringify(cfg));
      connectBox.hidden = true;
      if (connectDone) connectDone(true);
    } catch (e) { cfg = prev; note.textContent = e.message; }
    btn.disabled = false;
  }
  let reconnecting = false;
  async function reconnect(msg) {
    if (reconnecting) return; reconnecting = true;
    const ok = await connectUI(msg);
    reconnecting = false;
    if (ok) { checkRemote(true); flushSoon(1000); }
  }

  /* Settings > GitHub key: the connection, a new key, or disconnect */
  function deviceHtml() {
    const fmt = t => t ? new Date(t * 1000).toLocaleString("en-US") : "never";
    const waiting = Object.keys(D.pend.read).length + Object.keys(D.pend.saved).length;
    return '<div class="card"><p>Connected to <b>' + escH(cfg ? cfg.repo : "nothing") + '</b>. Last confirmed with GitHub: ' + escH(fmt(D.sync.last_ok)) + '.' +
      (waiting ? " Changes waiting to be saved: " + waiting + "." : "") + '</p>' +
      '<p class="hint">Disconnecting removes the key and this device\'s copy of the library. Your data on GitHub is not touched. To revoke the key itself, delete it at github.com/settings/personal-access-tokens.</p>' +
      '<div class="tools"><button class="btn" id="devNew" type="button">Use a different key</button><button class="btn danger" id="devOff" type="button">Disconnect this device</button></div></div>';
  }
  document.addEventListener("click", e => {
    const b = e.target.closest && e.target.closest("#devNew, #devOff");
    if (!b) return;
    if (b.id === "devNew") reconnect("");
    else if (confirm("Disconnect this device? You will need the key (or a new one) to connect again.")) { lsDel("fr-gh"); lsDel("fr-pending"); idbClear().then(() => location.reload()); }
  });

  /* ------------------------------------------------------------------ start up */
  async function bootstrap() {
    await idbOpen();
    if (!cfg) { const ok = await connectUI(""); if (!ok) return; }
    const repoTag = await idbDo("readonly", s => s.get("__repo"));
    const cached = await idbAll();
    if (repoTag && repoTag.sha !== cfg.repo) { await idbClear(); cached.length = 0; }
    idbPut({path: "__repo", sha: cfg.repo, text: ""});
    for (const r of cached) if (r.path !== "__repo" && r.path !== undefined && repoTag && repoTag.sha === cfg.repo) D.files.set(r.path, {sha: r.sha, text: r.text});
    if (D.files.has("feeds.json")) {
      ingest(null);
      D.loaded = true;
      setSync("syncing");
      checkRemote(true, true);
    } else {
      showLoad("Connecting to GitHub…", 0);
      for (;;) {
        const ok = await checkRemote(true);
        if (D.files.has("feeds.json")) break;
        if (D.sync.state === "error") { const again = await connectUI(D.sync.message || "Could not open the repository."); if (!again) return; }
      }
      D.loaded = true;
    }
    hideLoad();
    announceResults();
    watchRun(true).then(refreshIfStale);
    if (Object.keys(D.pend.read).length || Object.keys(D.pend.saved).length) flushSoon(2500);
  }
  const ready = bootstrap();
  window.addEventListener("online", () => { checkRemote(true); flushSoon(500); });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { if (Object.keys(D.pend.read).length || Object.keys(D.pend.saved).length) flushNow(); }
    else { checkRemote(false); watchRun(false); refreshIfStale(); }
  });
  window.FR_WEB = {data: D, checkRemote, flushNow, deviceHtml};
})();

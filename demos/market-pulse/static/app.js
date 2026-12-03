// market-pulse screener page. Plain DOM, no dependencies.
// All server data is written with textContent / DOM nodes, never innerHTML.
"use strict";

const $ = (id) => document.getElementById(id);
const el = (tag, attrs = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === "class") n.className = v;
    else if (k === "text") n.textContent = v;
    else n.setAttribute(k, v === true ? "" : v);
  }
  for (const k of kids) if (k != null) n.append(k);
  return n;
};

const state = { meta: null, controller: null };

/* ---------------- data layer: server or static export ----------------
   Server mode calls the API with relative URLs, so the page also works under a subpath.
   Static mode (set by `make static-demo` via <html data-mode="static">) reads recorded
   responses from data/*.json next to the page and never needs a server. */

const STATIC = document.documentElement.dataset.mode === "static";
const recorded = { screens: null };

// Same rule as screener/cache.py normalise(): lowercase, collapse spaces, trim trailing ?.!
const normalise = (q) => q.trim().toLowerCase().replace(/\s+/g, " ").replace(/[?.! ]+$/, "");

async function getJSON(url) {
  const r = await fetch(url, { cache: "no-store" });
  if (!r.ok) throw Object.assign(new Error(String(r.status)), { status: r.status });
  return r.json();
}

const api = {
  meta: () => getJSON(STATIC ? "data/meta.json" : "meta"),
  prices: () => getJSON(STATIC ? "data/prices.json" : "prices"),
  async screen(question, signal) {
    if (!STATIC) {
      const r = await fetch("screen", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question }),
        signal,
      });
      return { status: r.status, body: await r.json().catch(() => ({})) };
    }
    recorded.screens ??= await getJSON("data/screens.json");
    const hit = recorded.screens[normalise(question)];
    if (hit) return { status: hit.status, body: hit.body };
    return { status: 422, body: { detail: null }, notRecorded: true };
  },
};

/* ---------------- number formatting ---------------- */

const fmt = {
  money: (v) => "$" + v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
  capB: (v) => "$" + v.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + "B",
  pct: (v) => v.toFixed(2) + "%",
  signedPct: (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(2) + "%",
  pe: (v) => v.toFixed(1),
};

const COLUMNS = [
  { key: "symbol", label: "Symbol", cls: "sym" },
  { key: "name", label: "Company", cls: "name" },
  { key: "sector", label: "Sector", cls: "sector" },
  { key: "price", label: "Price", num: true, f: fmt.money },
  { key: "market_cap_b", label: "Mkt cap", num: true, f: fmt.capB },
  { key: "pe_ratio", label: "P/E", num: true, f: fmt.pe, nullText: "n/m", nullTitle: "Not meaningful: negative earnings" },
  { key: "dividend_yield_pct", label: "Yield", num: true, f: fmt.pct },
  { key: "change_1d_pct", label: "1D", num: true, f: fmt.signedPct, signed: true },
  { key: "change_5d_pct", label: "5D", num: true, f: fmt.signedPct, signed: true },
  { key: "change_30d_pct", label: "30D", num: true, f: fmt.signedPct, signed: true },
];

/* ---------------- meta, badge, examples ---------------- */

async function loadMeta() {
  try {
    state.meta = await api.meta();
  } catch {
    state.meta = { mode: "live", translator: "claude", examples: [] };
  }
  const m = state.meta;
  const badge = $("mode");
  if (m.mode === "static") {
    badge.textContent = "Static demo \u00b7 recorded responses";
    badge.title = "Recorded from the real app in demo mode. Nothing runs on a server.";
    $("spec-title").textContent = "JSON spec (recorded)";
    $("spec-note").textContent =
      "Recorded from the app's demo mode. Live, Claude fills this in under a strict schema. Either way it is data, not SQL.";
    const note = $("ask-note");
    note.replaceChildren("This static page has recorded answers for the sample questions only. Free-text questions need the live version: ",
      readmeLink(), ".");
    note.hidden = false;
  } else if (m.mode === "demo") {
    badge.textContent = "Demo mode · recorded translations";
    badge.title = "Specs come from demo/recorded_specs.json. No API key is used.";
    $("spec-title").textContent = "JSON spec (recorded)";
    $("spec-note").textContent =
      "In demo mode this spec is read from a file. Live, Claude fills it in under a strict schema. Either way it is data, not SQL.";
  } else {
    badge.textContent = m.model ? `Translations by ${m.model}` : "Translations by Claude";
    badge.classList.add("live");
    $("spec-note").textContent = "Claude fills in this structure under a strict schema. It cannot write SQL.";
  }
  badge.hidden = false;

  const screens = $("chips-screens");
  const refusals = $("chips-refusals");
  refusals.classList.add("refusals");
  for (const ex of m.examples || []) {
    const b = el("button", { type: "button", class: "chip", text: ex.question });
    b.addEventListener("click", () => {
      $("q").value = ex.question;
      run(ex.question);
    });
    (ex.refusal ? refusals : screens).append(el("li", {}, b));
  }
  $("examples").hidden = !(m.examples || []).length;
}

function markChip(question) {
  const key = normalise(question);
  for (const c of document.querySelectorAll(".chip")) {
    if (normalise(c.textContent) === key) c.setAttribute("aria-current", "true");
    else c.removeAttribute("aria-current");
  }
}

function readmeLink() {
  const url = state.meta?.readme_url;
  const text = "see the project README";
  return url ? el("a", { href: url, text }) : el("span", { text: `${text} (README.md in the market-pulse repository)` });
}

function announce(text) {
  // Separate polite live region, so screen readers hear a short summary, not the whole table.
  const n = $("announce");
  n.textContent = "";
  setTimeout(() => { n.textContent = text; }, 50);
}

/* ---------------- syntax highlighting ---------------- */

function jsonNodes(value, indent = 0) {
  // Pretty-print JSON into a list of span nodes.
  const out = [];
  const pad = (n) => "  ".repeat(n);
  const push = (text, cls) => out.push(cls ? el("span", { class: cls, text }) : document.createTextNode(text));
  const walk = (v, d) => {
    if (v === null) return push("null", "j-lit");
    if (typeof v === "boolean") return push(String(v), "j-lit");
    if (typeof v === "number") return push(String(v), "j-num");
    if (typeof v === "string") return push(JSON.stringify(v), "j-str");
    if (Array.isArray(v)) {
      if (!v.length) return push("[]", "j-pun");
      // short arrays of scalars stay on one line
      if (v.every((x) => x === null || typeof x !== "object") && JSON.stringify(v).length < 48) {
        push("[", "j-pun");
        v.forEach((x, i) => { if (i) push(", ", "j-pun"); walk(x, d); });
        return push("]", "j-pun");
      }
      push("[\n", "j-pun");
      v.forEach((x, i) => {
        push(pad(d + 1)); walk(x, d + 1);
        push(i < v.length - 1 ? ",\n" : "\n", "j-pun");
      });
      return push(pad(d) + "]", "j-pun");
    }
    const keys = Object.keys(v);
    if (!keys.length) return push("{}", "j-pun");
    push("{\n", "j-pun");
    keys.forEach((k, i) => {
      push(pad(d + 1)); push(JSON.stringify(k), "j-key"); push(": ", "j-pun");
      walk(v[k], d + 1);
      push(i < keys.length - 1 ? ",\n" : "\n", "j-pun");
    });
    push(pad(d) + "}", "j-pun");
  };
  walk(value, indent);
  return out;
}

const SQL_KW = new Set(["SELECT", "FROM", "WHERE", "AND", "OR", "IN", "ORDER", "BY", "ASC", "DESC",
  "NULLS", "LAST", "FIRST", "LIMIT", "NOT"]);
const SQL_FN = new Set(["lower"]);

function sqlForReading(sql) {
  // Line breaks only; the compiled SQL never contains string literals, so this is safe.
  return sql
    .replace(/ FROM /, "\nFROM ")
    .replace(/ WHERE /, "\nWHERE ")
    .replace(/ AND /g, "\n  AND ")
    .replace(/ ORDER BY /, "\nORDER BY ")
    .replace(/ LIMIT /, "\nLIMIT ");
}

function sqlNodes(sql) {
  const out = [];
  let i = 0;
  const re = /(\?)|([A-Za-z_][A-Za-z0-9_]*)|(\d+(?:\.\d+)?)|(\s+)|(.)/g;
  for (const m of sql.matchAll(re)) {
    const [tok, ph, word, num] = m;
    if (ph) {
      i += 1;
      out.push(el("span", { class: "ph", "data-i": i, title: `Bound parameter ${i}` }, "?", el("sub", { text: String(i) })));
    } else if (word) {
      const cls = SQL_KW.has(word.toUpperCase()) ? "s-kw" : SQL_FN.has(word) ? "s-fn" : "s-col";
      out.push(el("span", { class: cls, text: word }));
    } else if (num) {
      out.push(el("span", { class: "j-num", text: tok }));
    } else {
      out.push(document.createTextNode(tok));
    }
  }
  return out;
}

function linkParams(root) {
  const light = (i, on) => {
    for (const n of root.querySelectorAll(`[data-i="${i}"]`)) n.classList.toggle("lit", on);
  };
  for (const n of root.querySelectorAll("[data-i]")) {
    const i = n.getAttribute("data-i");
    n.addEventListener("mouseenter", () => light(i, true));
    n.addEventListener("mouseleave", () => light(i, false));
    n.addEventListener("focus", () => light(i, true));
    n.addEventListener("blur", () => light(i, false));
  }
}

/* ---------------- rendering ---------------- */

function renderQuestion(question, explanation) {
  const body = $("step-question");
  body.replaceChildren(el("p", { class: "q-quote", text: question }));
  if (explanation) {
    body.append(el("p", { class: "q-explain" }, el("strong", { text: "Read as: " }), explanation));
  }
}

function renderSpec(spec) {
  const shown = { ...spec };
  delete shown.explanation; // shown under the question instead
  $("step-spec").replaceChildren(el("pre", { class: "code", tabindex: "0", "aria-label": "JSON spec" }, ...jsonNodes(shown)));
}

function renderSql(sql, params) {
  const body = $("step-sql");
  const pre = el("pre", { class: "code sql", tabindex: "0", "aria-label": "Compiled SQL",
    title: "Line breaks added for reading" }, ...sqlNodes(sqlForReading(sql)));
  const list = el("ol");
  params.forEach((p, idx) => {
    const i = idx + 1;
    list.append(el("li", { class: "param", "data-i": i, tabindex: "0" },
      el("span", { class: "param-i", text: `?${i}` }),
      el("span", { class: "param-v", text: JSON.stringify(p) })));
  });
  const box = el("div", { class: "params" },
    el("p", { class: "params-title", text: "Bound parameters" }),
    params.length ? list : el("p", { class: "params-none", text: "None: this screen has no filter values." }));
  body.replaceChildren(pre, box);
  linkParams(body);
}

function renderBlocked() {
  $("step-spec").replaceChildren(el("p", { class: "blocked",
    text: "The translator flagged this question as unsupported, so there is no spec to compile." }));
  $("step-sql").replaceChildren(el("p", { class: "blocked",
    text: "No SQL was generated and nothing ran against the database." }));
}

function metaItems(target, items) {
  target.replaceChildren();
  items.forEach(([label, value]) => {
    target.append(el("span", {}, `${label} `, el("b", { text: value })));
  });
}

function renderRows(rows, spec) {
  const box = $("results");
  if (!rows.length) {
    const n = spec.filters.length;
    box.replaceChildren(el("p", { class: "empty",
      text: `No companies match ${n === 1 ? "this filter" : `all ${n} filters`} right now. The screener reports what the data says; try loosening a condition.` }));
    return;
  }
  const sort = spec.sort;
  const head = el("tr", {}, ...COLUMNS.map((c) => {
    const sorted = sort && sort.field === c.key;
    return el("th", {
      scope: "col",
      class: [c.num && "num", sorted && "sorted", sorted && sort.direction].filter(Boolean).join(" ") || null,
      "aria-sort": sorted ? (sort.direction === "asc" ? "ascending" : "descending") : null,
      text: c.label,
    });
  }));
  const body = el("tbody");
  for (const r of rows) {
    body.append(el("tr", {}, ...COLUMNS.map((c, idx) => {
      const v = r[c.key];
      const attrs = { class: [c.num && "num", c.cls].filter(Boolean).join(" ") || null };
      if (idx === 0) attrs.scope = "row";
      if (v == null) {
        return el(idx === 0 ? "th" : "td", { ...attrs, class: `${attrs.class || ""} na`, title: c.nullTitle || null,
          text: c.nullText || "–" });
      }
      let text = c.f ? c.f(v) : String(v);
      if (c.signed) attrs.class += v > 0 ? " up" : v < 0 ? " down" : " flat";
      return el(idx === 0 ? "th" : "td", { ...attrs, text });
    })));
  }
  const table = el("table", {},
    el("caption", { text: "Screen results" }),
    el("thead", {}, head), body);
  box.replaceChildren(el("div", { class: "table-scroll", tabindex: "0", role: "region",
    "aria-label": "Results table, scrolls sideways" }, table));
}

function renderRefusal(title, reason, hint) {
  $("results").replaceChildren(el("div", { class: "refusal", role: "status" },
    el("span", { class: "refusal-icon", "aria-hidden": "true", text: "!" }),
    el("div", {},
      el("h3", { text: title }),
      el("p", { class: "reason", text: reason }),
      hint ? el("p", {}, ...[].concat(hint)) : null)));
  announce(`${title}. ${reason}`);
}

function renderError(message) {
  $("results").replaceChildren(el("div", { class: "error", role: "alert" },
    el("p", { text: "The screen did not run." }),
    el("p", { text: message })));
  announce(`The screen did not run. ${message}`);
}

/* ---------------- running a screen ---------------- */

async function run(question) {
  question = question.trim();
  if (question.length < 3) {
    $("q").focus();
    return;
  }
  markChip(question);
  const url = new URL(location.href);
  url.searchParams.set("q", question);
  history.replaceState(null, "", url);

  state.controller?.abort();
  const controller = (state.controller = new AbortController());
  const button = $("run");
  // Keep the button enabled (disabling it would drop keyboard focus); a new run aborts the old one.
  button.setAttribute("aria-busy", "true");
  button.textContent = "Running\u2026";
  renderQuestion(question, "");
  $("results").replaceChildren(el("p", { class: "loading", text: "Translating and running the screen\u2026" }));
  $("trace-meta").replaceChildren();
  $("results-meta").replaceChildren();

  try {
    const { status, body, notRecorded } = await api.screen(question, controller.signal);
    if (controller.signal.aborted) return;
    if (status === 200) {
      renderQuestion(body.question, body.spec.explanation);
      renderSpec(body.spec);
      renderSql(body.sql, body.params);
      renderRows(body.rows, body.spec);
      metaItems($("trace-meta"), [["Spec from cache:", body.cached ? "yes" : "no"],
        [STATIC ? "Elapsed (when recorded):" : "Elapsed:", `${body.elapsed_ms} ms`]]);
      metaItems($("results-meta"), [[body.rows.length === 1 ? "Row:" : "Rows:", String(body.rows.length)],
        ["Limit:", String(body.spec.limit)]]);
      const n = body.rows.length;
      announce(n ? `${n} ${n === 1 ? "company matches" : "companies match"}. Results table updated.`
        : "No companies match this screen.");
    } else if (notRecorded) {
      renderBlocked();
      renderRefusal("Not one of the recorded questions",
        "This static demo only has answers for the sample questions above.",
        ["To ask anything else, run the live version: ", readmeLink(), "."]);
    } else if (status === 422) {
      renderBlocked();
      const detail = Array.isArray(body.detail)
        ? "Questions must be between 3 and 500 characters."
        : String(body.detail || "The question could not be translated.");
      if (state.meta?.mode === "demo" && detail.startsWith("Demo mode")) {
        renderRefusal("Not one of the demo questions", detail, "Pick one of the examples above.");
      } else {
        renderRefusal("Can't answer from this data", detail,
          "The screener can filter and sort on price, market cap, P/E, dividend yield and recent price change.");
      }
    } else {
      renderBlocked();
      renderError(`The server answered ${status}${body.detail ? `: ${body.detail}` : ""}.`);
    }
  } catch (err) {
    if (err.name === "AbortError") return;
    renderError(STATIC ? "Could not load the recorded answers next to this page."
      : "Could not reach the screener API. Is the server running?");
  } finally {
    if (state.controller === controller) {
      button.removeAttribute("aria-busy");
      button.textContent = "Run screen";
    }
  }
}

/* ---------------- price tape ---------------- */

const tape = { last: new Map(), timer: null, items: new Map(), walk: null };

async function pollPrices() {
  if (document.hidden) return schedulePrices();
  try {
    let prices;
    if (STATIC) {
      // No server: start from the recorded snapshot and take a small random walk in the browser.
      tape.walk ??= (await api.prices()).prices;
      for (const p of Object.values(tape.walk)) {
        const z = (Math.random() + Math.random() + Math.random() - 1.5) * 1.4; // roughly N(0, 1)
        p.price = Math.max(0.01, p.price * Math.exp(0.0008 * z));
        p.ts_ms = Date.now();
      }
      prices = tape.walk;
    } else {
      prices = (await api.prices()).prices;
    }
    drawTape(prices || {});
    document.querySelector(".tape").classList.add("on");
    $("tape-status").hidden = true;
  } catch (err) {
    if (err.status === 503) {
      $("tape").hidden = true;
      $("tape-status").hidden = false;
      $("tape-status").textContent = "Live prices are not configured on this server.";
      return; // stop polling
    }
    document.querySelector(".tape").classList.remove("on");
  }
  schedulePrices();
}

function schedulePrices() {
  clearTimeout(tape.timer);
  tape.timer = setTimeout(pollPrices, 2000);
}

function drawTape(prices) {
  const list = $("tape");
  $("tape-source").textContent = STATIC ? "Simulated in your browser" : "Simulated feed";
  for (const [sym, p] of Object.entries(prices)) {
    let item = tape.items.get(sym);
    if (!item) {
      const px = el("span", { class: "tape-px" });
      const li = el("li", {}, el("span", { class: "tape-sym", text: sym }), px);
      list.append(li);
      item = { px };
      tape.items.set(sym, item);
    }
    const prev = tape.last.get(sym);
    item.px.textContent = p.price.toFixed(2);
    if (prev != null && p.price !== prev) {
      item.px.classList.toggle("up", p.price > prev);
      item.px.classList.toggle("down", p.price < prev);
    }
    tape.last.set(sym, p.price);
  }
}

/* ---------------- boot ---------------- */

document.addEventListener("DOMContentLoaded", async () => {
  $("ask").addEventListener("submit", (e) => {
    e.preventDefault();
    run($("q").value);
  });
  pollPrices();
  await loadMeta();
  const q = new URLSearchParams(location.search).get("q");
  const first = (state.meta?.examples || []).find((ex) => !ex.refusal);
  const start = q || (state.meta?.mode !== "live" && first ? first.question : "");
  if (start) {
    // Demo pages open with a sample answer, so visitors see the whole flow at once.
    $("q").value = start;
    run(start);
  }
});

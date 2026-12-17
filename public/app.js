const workspace = document.querySelector("#workspace");
const tree = document.querySelector("#tree");
const search = document.querySelector("#search");
const keyword = document.querySelector("#keyword");
const results = document.querySelector("#results");
const toggle = document.querySelector("#split-toggle");
const viewer = document.querySelector("#viewer");
const viewBody = document.querySelector("#view-body");
const breadcrumb = document.querySelector("#breadcrumb");
const fullscreen = document.querySelector("#fullscreen");
const newWindow = document.querySelector("#new-window");
const narrow = matchMedia("(max-width: 650px)");
const reader = new URLSearchParams(location.search).has("reader");
const hash = id => `#id=${encodeURIComponent(id)}`;
const currentId = () => new URLSearchParams(location.hash.slice(1)).get("id") ?? "-1";
const normalize = value => value.normalize("NFKC").toUpperCase().trim();
const codeKey = value => normalize(value).replace(/\s/g, "").replace(/^E0+(?=\d)/, "E");
const faultLabel = fault => `${fault.code} · ${fault.title}`;
const MANUAL = "Installer Technical Manual";
const TRAINING = "Specialized Training";
const CODED = "Solutions with Error Codes";
const SYMPTOMS = "Solutions without Error Codes";

function make(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function icon(name) {
  const node = make("span", `icon icon-${name}`);
  node.setAttribute("aria-hidden", "true");
  return node;
}

function routeLink(label, id, iconName, className) {
  const link = make("a", className);
  link.href = hash(id);
  if (iconName) link.append(icon(iconName));
  link.append(make("span", "", label));
  return link;
}

function setCollapsed(collapsed) {
  workspace.classList.toggle("collapsed", collapsed);
  toggle.setAttribute("aria-expanded", String(!collapsed));
  toggle.title = collapsed ? "Expand contents" : "Collapse contents";
  toggle.setAttribute("aria-label", toggle.title);
}

function closeResults() {
  results.hidden = true;
  keyword.setAttribute("aria-expanded", "false");
}

function showWelcome(title, description) {
  const panel = make("div", "welcome");
  const inner = make("div", "welcome-inner");
  const mark = make("div", "welcome-mark");
  mark.setAttribute("aria-hidden", "true");
  mark.append(icon("book"));
  inner.append(mark, make("h1", "", title), make("p", "", description));
  panel.append(inner);
  viewBody.replaceChildren(panel);
}

let pdfSession;
async function showPdf(file, title, position) {
  const session = new AbortController();
  pdfSession = session;
  const host = make("div", "document");
  const status = make("p", "pdf-status", "Loading PDF…");
  status.setAttribute("role", "status");
  host.append(status);
  viewBody.replaceChildren(host);
  try {
    const { mountPdf } = await import("./pdf-reader.js");
    if (!session.signal.aborted) await mountPdf(host, file, title, session.signal, position);
  } catch (error) {
    if (session.signal.aborted) return;
    console.error(error);
    status.textContent = "The preview could not be loaded.";
    const link = make("a", "pdf-download", "Download PDF");
    link.href = file;
    link.download = `${title}.pdf`;
    host.replaceChildren(status, link);
  }
}

function setFolder(button, open) {
  button.setAttribute("aria-expanded", String(open));
  document.getElementById(button.getAttribute("aria-controls")).hidden = !open;
}

let listCount = 0;
function listItem(label, { id, glyph, children } = {}) {
  const item = make("li");
  const row = make("div", "tree-row");
  item.append(row);
  if (id) row.append(routeLink(label, id, glyph, id === "-1" ? "intro-link" : ""));
  if (children?.length) {
    const list = make("ul");
    list.id = `directory-${++listCount}`;
    list.hidden = true;
    list.append(...children);
    const button = make("button", id ? "tree-expander" : "folder-button");
    button.type = "button";
    button.setAttribute("aria-controls", list.id);
    button.setAttribute("aria-expanded", "false");
    if (id) button.setAttribute("aria-label", `Expand or collapse ${label}`);
    if (!id) button.append(icon("folder"), make("span", "", label));
    button.append(make("span", "arrow"));
    button.addEventListener("click", () => setFolder(button, list.hidden));
    row.append(button);
    item.append(list);
  }
  return item;
}

function selectTreeLinks(id, parentId) {
  for (const link of tree.querySelectorAll("a")) {
    const exact = link.getAttribute("href") === hash(id);
    if (!exact && link.getAttribute("href") !== hash(parentId)) {
      link.removeAttribute("aria-current");
      continue;
    }
    link.setAttribute("aria-current", exact ? "page" : "location");
    for (let list = link.closest("ul"); list?.id; list = list.parentElement.closest("ul")) {
      const button = list.previousElementSibling.querySelector("button");
      setFolder(button, true);
    }
  }
}

function assignFullscreen(enabled) {
  workspace.classList.toggle("viewer-full", enabled);
  fullscreen.title = enabled ? "Exit full screen" : "Full screen";
  fullscreen.setAttribute("aria-label", fullscreen.title);
}

fullscreen.addEventListener("click", async () => {
  if (document.fullscreenElement === viewer) {
    await document.exitFullscreen();
  } else if (workspace.classList.contains("viewer-full")) {
    assignFullscreen(false);
  } else {
    assignFullscreen(true);
    try {
      await viewer.requestFullscreen?.();
    } catch {
      // Keep the viewer expanded when the host does not allow native fullscreen.
    }
  }
});
document.addEventListener("fullscreenchange", () => assignFullscreen(document.fullscreenElement === viewer));
document.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    if (!results.hidden) {
      keyword.focus();
      closeResults();
    } else if (!document.fullscreenElement) {
      assignFullscreen(false);
    }
  }
});
document.addEventListener("click", event => {
  const path = event.composedPath();
  if (!path.includes(search) && !path.includes(results)) closeResults();
});
toggle.addEventListener("click", () => setCollapsed(!workspace.classList.contains("collapsed")));
narrow.addEventListener("change", event => setCollapsed(event.matches));
setCollapsed(narrow.matches);
workspace.classList.toggle("reader", reader);

async function loadCatalog(file) {
  const response = await fetch(`content/${file}.json`);
  if (!response.ok) throw new Error(`Could not load ${file}.`);
  return response.json();
}

function searchText(value) {
  return normalize(value).replace(/[^A-Z0-9]+/g, " ").trim();
}

const manualKeywords = {
  "2": "safety warning precautions R290 refrigerant",
  "4": "model identification specification technical data equipment",
  "7": "water piping hydraulic freeze protection plumbing",
  "8": "wiring electrical phase three phase 230V 400V",
  "9": "wired controller display operation menu Wi-Fi WiFi",
  "11": "startup commissioning test run checklist",
  "14": "wiring diagram control board refrigerant circuit specifications",
  "15": "servicing maintenance repair",
};
const symptomKeywords = {
  "16.3.1": "poor heating cooling performance no heat no cooling",
  "16.3.2": "water target setpoint not reaching cold outlet temperature",
  "16.3.3": "compressor won t wont start tripped not starting no start",
  "16.3.4": "noise vibration rattling loud system commissioning",
  "16.3.5": "noisy pump cavitation vibration",
  "16.3.6": "safety relief valve discharge opens water pressure",
  "16.3.7": "air vent leak gas separator",
  "16.3.8": "low ambient temperature cold weather heating capacity",
  "16.3.9": "high pressure hot water tap tapping point",
};

const siteTitle = "iGARDEN ATW Heat Pump Service Manual Library";

async function initialize() {
  showWelcome(siteTitle, "Loading the service library…");
  const [models, training] = await Promise.all([loadCatalog("library"), loadCatalog("training")]);
  const directory = make("ul");
  directory.append(listItem("Introduction", { id: "-1", glyph: "book" }));
  const pages = new Map();
  const catalog = [];

  for (const model of models) {
    const series = model.id === "x7" ? "INVER X7" : "INVER X5";
    const route = id => model.id + "-" + id;
    const sections = new Map(model.sections.map(section => [section.id, section]));
    const folders = new Map([MANUAL, CODED, SYMPTOMS].map(name => [name, []]));

    function register(item, category, kind, keywords = "", visible = true) {
      const id = route(item.id);
      const detail = series + " / " + category;
      pages.set(id, { ...item, detail, parent: item.parent && route(item.parent) });
      if (visible) folders.get(category).push(listItem(item.title, { id, glyph: "document" }));
      if (!kind) return;
      const scope = category === MANUAL ? "manual" : "solutions";
      catalog.push({
        id, label: item.title, code: item.code, detail, kind, scope,
        text: searchText([series, item.title, keywords].join(" ")),
        titleText: searchText(item.title),
      });
    }

    register({ id: "full", title: "Full Installer Manual", file: model.full }, MANUAL, "Manual");
    for (const section of model.sections) {
      const key = section.id;
      const chapter = key.split(".")[0];
      if (chapter !== "16") {
        register({ ...section, parent: chapter }, MANUAL, "Manual", manualKeywords[key], key === chapter);
      } else if (key.startsWith("16.3.")) {
        const terms = key === "16.3.7" && model.id === "x5" ? "leaking relief valve" : symptomKeywords[key];
        register(section, SYMPTOMS, "Solution", terms);
      } else if (key.startsWith("16.4.")) {
        register(section, CODED, section.title.includes("recovery") ? "Guide" : null);
      } else {
        register(section, key === "16.3" ? SYMPTOMS : CODED, "Guide", "", key === "16.4" || key === "16.2");
      }
    }
    for (const fault of model.faults) {
      const routes = fault.routes.length ? fault.routes : ["16.4"];
      for (const key of routes) {
        const target = sections.get(key);
        const suffix = routes.length > 1 ? " · " + key : "";
        const title = faultLabel(fault) + suffix;
        register({
          ...target, title, code: fault.code, parent: key,
          id: fault.code.replace(/\s/g, "") + "-" + key,
          page: fault.routes.length ? target.page : fault.page,
        }, CODED, fault.routes.length ? "Solution" : "Error Code", "", false);
      }
    }
    const children = Array.from(folders, ([name, items]) => listItem(name, { children: items }));
    directory.append(listItem(series, { children }));
  }
  const lessons = training.map(lesson => {
    pages.set(lesson.id, { ...lesson, detail: TRAINING });
    catalog.push({
      id: lesson.id, label: lesson.title, detail: TRAINING, kind: "Training", scope: "training",
      text: searchText([lesson.title, lesson.keywords].join(" ")),
      titleText: searchText(lesson.title),
    });
    return listItem(lesson.title, { id: lesson.id, glyph: "document" });
  });
  directory.append(listItem(TRAINING, { children: lessons }));
  tree.append(directory);
  const references = [
    ["solutions", "Solutions", "E169", "Enter a code such as E169, or describe a symptom such as “compressor won't start”."],
    ["manual", "Manual", "hydraulic installation", "Look for a manual topic, such as “hydraulic installation”."],
    ["training", "Training", "defrost", "Find a training topic, such as “defrost”."],
  ];
  const scopes = [["suggested", "Suggested"], ...references];
  let scope = "suggested";

  function render() {
    pdfSession?.abort();
    const id = currentId();
    const page = pages.get(id);
    const title = page ? page.detail + " / " + page.title : "Introduction";
    breadcrumb.textContent = title;
    breadcrumb.title = title;
    document.title = title + " | " + siteTitle;
    const newUrl = new URL(location.href);
    newUrl.searchParams.set("reader", "1");
    newWindow.href = newUrl.href;
    if (page?.format === "html") {
      const frame = make("iframe", "resource-frame");
      frame.title = page.title;
      frame.src = page.file;
      viewBody.replaceChildren(frame);
    } else if (page) {
      showPdf(page.file, title, page);
    } else {
      showWelcome(siteTitle, "Choose INVER X7 or INVER X5 for installation and troubleshooting. Browse Specialized Training or search by error code or symptom.");
    }
    selectTreeLinks(id, page?.parent);
    viewBody.scrollTop = 0;
  }

  function navigate(id) {
    closeResults();
    if (narrow.matches) setCollapsed(true);
    if (currentId() === id) render();
    else location.hash = hash(id);
    if (narrow.matches) viewBody.focus({ preventScroll: true });
  }

  function handleLink(event) {
    const link = event.target.closest("a[href^='#id=']");
    if (!link || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(new URLSearchParams(link.hash.slice(1)).get("id"));
  }

  function matchesFor(query) {
    const key = codeKey(query);
    const looksLikeCode = /^E\d+$|^ER\.[A-Z0-9]+(?:\(\d+\))?$/.test(key);
    const terms = searchText(query).split(" ").filter(Boolean);
    if (!terms.length) return [];
    const eligible = catalog.filter(entry => scope === "suggested" || entry.scope === scope);
    const matches = eligible.filter(entry => {
      if (looksLikeCode && entry.code) {
        const entryCode = codeKey(entry.code);
        return entryCode === key || entryCode.replace(/\(\d+\)$/, "") === key;
      }
      if (looksLikeCode) return entry.text.split(" ").includes(key);
      return terms.every(term => /^E\d+$/.test(term) ? entry.text.split(" ").includes(term) : entry.text.includes(term));
    });
    const priorities = { Solution: 0, "Error Code": 1, Guide: 2, Manual: 3, Training: 3 };
    const score = entry => terms.filter(term => entry.titleText.includes(term)).length;
    return matches.sort((a, b) => priorities[a.kind] - priorities[b.kind] || score(b) - score(a));
  }

  function showSuggestions() {
    const query = keyword.value.trim();
    const filterBar = make("div", "search-filters");
    filterBar.setAttribute("role", "group");
    filterBar.setAttribute("aria-label", "Search category");
    for (const [id, label] of scopes) {
      const button = make("button", "", label);
      button.type = "button";
      button.dataset.scope = id;
      button.setAttribute("aria-pressed", String(scope === id));
      filterBar.append(button);
    }

    results.replaceChildren(filterBar);
    const matches = query ? matchesFor(query) : [];
    if (matches.length) {
      const list = make("ul");
      for (const match of matches) {
        const item = make("li");
        const link = routeLink(match.label, match.id, "", "search-hit");
        const heading = make("span", "search-hit-heading");
        heading.append(link.firstChild, make("span", `search-tag tag-${match.kind.toLowerCase().replace(" ", "-")}`, match.kind));
        link.append(heading, make("small", "", match.detail));
        item.append(link);
        list.append(item);
      }
      results.append(list);
    } else {
      const status = make("p", "search-status", query ? "No matching topics. Try an error code, symptom, or topic name." : "Search tips");
      status.setAttribute("role", "status");
      results.append(status);
      for (const [id, , example, tip] of references) {
        if (scope !== "suggested" && scope !== id) continue;
        const row = make("div", "search-tip");
        const button = make("button", "", example);
        button.type = "button";
        button.dataset.example = example;
        button.dataset.scope = id;
        row.append(make("span", "", tip), button);
        results.append(row);
      }
    }
    results.scrollTop = 0;
    results.hidden = false;
    keyword.setAttribute("aria-expanded", "true");
  }

  search.addEventListener("submit", event => {
    event.preventDefault();
    showSuggestions();
  });
  keyword.addEventListener("focus", showSuggestions);
  keyword.addEventListener("input", showSuggestions);
  keyword.addEventListener("keydown", event => {
    if (event.key === "ArrowDown" && !results.hidden) {
      event.preventDefault();
      const first = results.querySelector(".search-hit, .search-tip button") ?? results.querySelector(".search-filters button");
      first?.focus();
    }
  });
  search.addEventListener("focusout", event => {
    if (event.relatedTarget && !search.contains(event.relatedTarget) && !results.contains(event.relatedTarget)) closeResults();
  });
  results.addEventListener("focusout", event => {
    if (event.relatedTarget && !results.contains(event.relatedTarget) && !search.contains(event.relatedTarget)) closeResults();
  });
  results.addEventListener("click", event => {
    const button = event.target.closest("button[data-scope]");
    if (button) {
      scope = button.dataset.scope;
      if (button.dataset.example) keyword.value = button.dataset.example;
      showSuggestions();
      results.querySelector(`button[data-scope="${scope}"]`)?.focus();
      return;
    }
    handleLink(event);
  });
  tree.addEventListener("click", handleLink);
  viewBody.addEventListener("click", handleLink);
  addEventListener("hashchange", render);
  render();
}

initialize().catch(error => {
  console.error(error);
  showWelcome("The service library could not be loaded", "Refresh the page to try again.");
});

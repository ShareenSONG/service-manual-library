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
async function showPdf(file, title) {
  const session = new AbortController();
  pdfSession = session;
  const host = make("div", "document");
  const status = make("p", "pdf-status", "Loading PDF…");
  status.setAttribute("role", "status");
  host.append(status);
  viewBody.replaceChildren(host);
  try {
    const { mountPdf } = await import("./pdf-reader.js");
    if (!session.signal.aborted) await mountPdf(host, file, title, session.signal);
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

function appendNav(parent, links) {
  const nav = make("nav");
  nav.setAttribute("aria-label", "Related sections");
  for (const [label, id] of links) nav.append(routeLink(label, id));
  parent.append(nav);
}

function showFaultRecord(fault) {
  const article = make("article", "detail");
  article.append(make("h1", "", faultLabel(fault)));
  const details = make("dl");
  for (const [label, value] of [
    ["Manual description", fault.title],
    ["Error category", fault.group],
    ["Manual note", fault.note],
  ]) {
    if (value) details.append(make("dt", "", label), make("dd", "", value));
  }
  article.append(details, make("p", "", "This entry comes from the error code table. Contact your supplier or service team for help resolving the fault."));
  appendNav(article, [["View the error code table", "16.4"], ["View troubleshooting precautions", "16.2"]]);
  viewBody.replaceChildren(article);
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

function readableCode(code) {
  return code.normalize("NFKC");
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
  "16.3.3": "compressor wont start tripped not starting no start",
  "16.3.4": "noise vibration rattling loud system commissioning",
  "16.3.5": "noisy pump cavitation vibration",
  "16.3.6": "safety relief valve discharge opens water pressure",
  "16.3.7": "air vent leak gas separator",
  "16.3.8": "low ambient temperature cold weather heating capacity",
  "16.3.9": "high pressure hot water tap tapping point",
};

async function initialize() {
  showWelcome("Heat Pump Service Manual Library", "Loading the service library…");
  const [library, training] = await Promise.all([loadCatalog("library"), loadCatalog("training")]);
  const sections = new Map(library.sections.map(section => [section.id, section]));
  const faultById = new Map(library.faults.map(fault => [fault.id, { ...fault, code: readableCode(fault.code) }]));
  const trainingById = new Map(training.map(entry => [entry.id, entry]));
  const manual = library.sections.filter(section => Number(section.id.split(".")[0]) <= 15);
  const symptoms = library.sections.filter(section => section.parent === "16.3");
  const procedures = library.sections.filter(section => section.parent === "16.4" && section.id !== "16.4.20");
  const manualChapters = manual.filter(section => !section.parent);

  const documentItem = ({ id, title }) => listItem(title, { id, glyph: "document" });
  const directory = make("ul");
  directory.append(
    listItem("Introduction", { id: "-1", glyph: "book" }),
    listItem(MANUAL, { children: manualChapters.map(documentItem) }),
    listItem(TRAINING, { children: training.map(documentItem) }),
    listItem(CODED, { children: [
      ...procedures.map(documentItem),
      documentItem({ id: "16.4", title: "Error Code Table" }),
      documentItem(sections.get("16.4.20")),
    ] }),
    listItem(SYMPTOMS, { children: symptoms.map(documentItem) }),
  );
  tree.append(directory);

  const catalog = [
    ...[...faultById.values()].map(fault => ({
      id: fault.id, label: faultLabel(fault), code: fault.code,
      detail: `${CODED} / ${fault.section ? sections.get(fault.section).title : fault.group}`,
      kind: fault.section ? "Solution" : "Error Code", scope: "solutions", keywords: fault.note,
    })),
    ...symptoms.map(section => ({
      id: section.id, label: section.title, detail: SYMPTOMS,
      kind: "Solution", scope: "solutions", keywords: symptomKeywords[section.id],
    })),
    ...["16.1", "16.2", "16.4", "16.4.20"].map(id => ({
      id, label: id === "16.4" ? "Error Code Table" : sections.get(id).title,
      detail: id.startsWith("16.4") ? CODED : "Troubleshooting guidance",
      kind: "Guide", scope: "solutions", keywords: sections.get(id).title,
    })),
    ...manual.map(section => ({
      id: section.id, label: section.title, detail: section.parent ? `${MANUAL} / ${sections.get(section.parent).title}` : MANUAL,
      kind: "Manual", scope: "manual", keywords: manualKeywords[section.id],
    })),
    ...training.map(entry => ({
      id: entry.id, label: entry.title, detail: TRAINING,
      kind: "Training", scope: "training", keywords: entry.keywords,
    })),
  ].map(entry => ({
    ...entry,
    text: searchText([entry.label, entry.keywords].filter(Boolean).join(" ")),
    titleText: searchText(entry.label),
  }));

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
    const section = sections.get(id);
    const fault = faultById.get(id);
    const lesson = trainingById.get(id);
    const solution = fault?.section ? sections.get(fault.section) : null;
    const prefix = id.startsWith("16.4") ? CODED : id.startsWith("16.3") ? SYMPTOMS :
      id.startsWith("16") ? "Troubleshooting" : MANUAL;
    const title = fault ? `${CODED} / ${faultLabel(fault)}` :
      section ? `${prefix} / ${section.title}` :
      lesson ? `${TRAINING} / ${lesson.title}` : id === "full" ? "Full Installer Technical Manual" : "Introduction";
    breadcrumb.textContent = title;
    breadcrumb.title = title;
    document.title = `${title} | Heat Pump Service Manual Library`;
    const newUrl = new URL(location.href);
    newUrl.searchParams.set("reader", "1");
    newUrl.hash = hash(id);
    newWindow.href = newUrl.href;

    if (solution) showPdf(solution.file, `${faultLabel(fault)} — ${solution.id}`);
    else if (fault) showFaultRecord(fault);
    else if (lesson?.format === "html") {
      const frame = make("iframe", "resource-frame");
      frame.title = lesson.title;
      frame.src = lesson.file;
      viewBody.replaceChildren(frame);
    } else if (lesson) showPdf(lesson.file, lesson.title);
    else if (section) showPdf(section.file, section.title);
    else if (id === "full") showPdf(library.full, title);
    else if (id === "-1") {
      showWelcome("Welcome to the Service Manual Library", "Search by error code or symptom, or browse the installer manual and specialized training in the contents.");
    } else showWelcome("This item could not be found", "Choose a document from the contents or search by error code, symptom, or topic.");

    const chapterId = section && Number(section.id.split(".")[0]) <= 15 ? section.id.split(".")[0] : null;
    selectTreeLinks(id, solution?.id ?? chapterId);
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
      return terms.every(term => entry.text.includes(term));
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

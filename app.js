(() => {
  "use strict";

  const DEFAULT_PROJECT = {
    name: "Untitled Project",
    html: "",
    css: "",
    js: "",
    updatedAt: Date.now()
  };

  const STORAGE_KEY = "pocketjs-projects-v1";
  const APP_VERSION_KEY = "pocketjs-app-version";
  const APP_VERSION = "1.0-stable";
  const SETTINGS_KEY = "pocketjs-settings-v1";

  const editor = document.getElementById("editor");
  const lineNumbers = document.getElementById("lineNumbers");
  const preview = document.getElementById("preview");
  const consolePanel = document.getElementById("console");
  const autocomplete = document.getElementById("autocomplete");
  const projectNameLabel = document.getElementById("projectNameLabel");
  const projectNameInput = document.getElementById("projectNameInput");
  const drawer = document.getElementById("drawer");
  const toast = document.getElementById("toast");
  const projectList = document.getElementById("projectList");

  let currentFile = "html";
  let currentProject = structuredCloneSafe(DEFAULT_PROJECT);
  let currentProjectId = null;
  let autoRunTimer = null;
  let autoSaveTimer = null;
  let isDirty = false;
  let lastFindIndex = 0;
  let suggestions = [];
  let selectedSuggestion = 0;
  let completionRange = null;

  const JS_KEYWORDS = [
    "const", "let", "var", "function", "return", "if", "else", "for", "while",
    "do", "switch", "case", "break", "continue", "try", "catch", "finally",
    "throw", "class", "extends", "new", "this", "super", "import", "export",
    "async", "await", "true", "false", "null", "undefined", "typeof", "instanceof",
    "in", "of", "delete", "yield", "static", "get", "set"
  ];

  const GLOBALS = [
    "console", "document", "window", "localStorage", "sessionStorage", "fetch",
    "setTimeout", "setInterval", "clearTimeout", "clearInterval", "JSON", "Math",
    "Date", "Array", "Object", "String", "Number", "Boolean", "Map", "Set",
    "Promise", "Error", "RegExp", "URL", "URLSearchParams", "navigator", "location",
    "alert", "confirm", "prompt", "requestAnimationFrame"
  ];

  const SNIPPETS = {
    "log": 'console.log();',
    "func": 'function name() {\n  \n}',
    "arrow": 'const name = () => {\n  \n};',
    "if": 'if (condition) {\n  \n}',
    "for": 'for (let i = 0; i < items.length; i++) {\n  \n}',
    "foreach": 'items.forEach((item) => {\n  \n});',
    "event": 'element.addEventListener("click", () => {\n  \n});',
    "query": 'document.querySelector("");',
    "id": 'document.getElementById("");',
    "class": 'class Name {\n  constructor() {\n    \n  }\n}'
  };

  const MEMBER_COMPLETIONS = {
    console: ["log", "warn", "error", "info", "table", "clear", "time", "timeEnd"],
    document: ["getElementById", "querySelector", "querySelectorAll", "createElement",
      "addEventListener", "body", "head", "title", "forms", "images"],
    window: ["addEventListener", "innerWidth", "innerHeight", "location", "history",
      "localStorage", "setTimeout", "setInterval", "requestAnimationFrame"],
    Math: ["random", "floor", "ceil", "round", "max", "min", "abs", "pow", "sqrt", "PI"],
    JSON: ["parse", "stringify"],
    Array: ["isArray", "from", "of"],
    Object: ["keys", "values", "entries", "assign", "create", "freeze"],
    String: ["fromCharCode", "raw"],
    Date: ["now", "parse", "UTC"]
  };

  const HTML_TAGS = [
    "html", "head", "body", "title", "meta", "link", "style", "script",
    "main", "header", "footer", "nav", "section", "article", "aside",
    "div", "span", "p", "h1", "h2", "h3", "h4", "h5", "h6",
    "button", "input", "label", "form", "textarea", "select", "option",
    "ul", "ol", "li", "a", "img", "video", "audio", "canvas", "iframe",
    "table", "thead", "tbody", "tr", "th", "td", "br", "hr"
  ];

  const HTML_SNIPPETS = {
    "div": "<div></div>",
    "button": "<button></button>",
    "section": "<section></section>",
    "input": "<input type=\"text\">",
    "link-css": "<link rel=\"stylesheet\" href=\"style.css\">",
    "script-js": "<script src=\"script.js\"><\/script>",
    "doctype": "<!DOCTYPE html>",
    "page": "<!DOCTYPE html>\n<html>\n<head>\n  <meta charset=\"UTF-8\">\n  <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n  <title></title>\n</head>\n<body>\n  \n</body>\n</html>"
  };

  const HTML_ATTRIBUTES = [
    "id", "class", "style", "title", "name", "value", "type", "placeholder",
    "href", "src", "alt", "target", "rel", "width", "height", "disabled",
    "checked", "selected", "required", "readonly", "multiple", "hidden",
    "role", "aria-label", "data-", "onclick", "oninput", "onchange"
  ];

  const CSS_PROPERTIES = [
    "display", "position", "top", "right", "bottom", "left", "z-index",
    "width", "height", "min-width", "min-height", "max-width", "max-height",
    "margin", "margin-top", "margin-right", "margin-bottom", "margin-left",
    "padding", "padding-top", "padding-right", "padding-bottom", "padding-left",
    "color", "background", "background-color", "background-image",
    "font", "font-size", "font-family", "font-weight", "font-style",
    "line-height", "text-align", "text-decoration", "text-transform",
    "border", "border-width", "border-style", "border-color", "border-radius",
    "box-shadow", "opacity", "overflow", "overflow-x", "overflow-y",
    "cursor", "visibility", "white-space", "word-break",
    "flex", "flex-direction", "flex-wrap", "justify-content", "align-items",
    "align-content", "gap", "grid", "grid-template-columns", "grid-template-rows",
    "object-fit", "transform", "transition", "animation"
  ];

  const CSS_VALUES = [
    "block", "inline", "inline-block", "flex", "grid", "none",
    "static", "relative", "absolute", "fixed", "sticky",
    "auto", "hidden", "scroll", "visible",
    "center", "left", "right", "top", "bottom",
    "row", "column", "wrap", "nowrap",
    "space-between", "space-around", "space-evenly",
    "bold", "normal", "italic",
    "transparent", "inherit", "initial", "unset",
    "pointer", "default", "100%", "100vh", "100vw", "1rem", "0"
  ];

  function structuredCloneSafe(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function migrateFromDemoVersion() {
    if (localStorage.getItem(APP_VERSION_KEY) === APP_VERSION) return;

    try {
      const projects = JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
      const demoHtml = `<main>
  <h1>Hello from PocketJS</h1>
  <p>Edit the files, then press Run.</p>
  <button id="helloBtn">Click me</button>
</main>`;

      for (const [id, project] of Object.entries(projects)) {
        if (
          project?.html === demoHtml &&
          project?.name === "Untitled Project"
        ) {
          delete projects[id];
        }
      }

      localStorage.setItem(STORAGE_KEY, JSON.stringify(projects));
    } catch {
      // Keep existing user data if it cannot be read safely.
    }

    localStorage.setItem(APP_VERSION_KEY, APP_VERSION);
  }

  function getProjects() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
    } catch {
      return {};
    }
  }

  function setProjects(projects) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(projects));
  }

  function getSettings() {
    try {
      return Object.assign({ autoRun: true, fontSize: 16, wordWrap: true },
        JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {});
    } catch {
      return { autoRun: true, fontSize: 16, wordWrap: true };
    }
  }

  function saveSettings(settings) {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  }

  function showToast(message) {
    toast.textContent = message;
    toast.classList.remove("hidden");
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => toast.classList.add("hidden"), 1800);
  }


  function scheduleAutosave() {
    isDirty = true;
    clearTimeout(autoSaveTimer);
    autoSaveTimer = setTimeout(() => {
      syncEditorToProject();
      const projects = getProjects();

      if (!currentProjectId) {
        currentProjectId = crypto.randomUUID ? crypto.randomUUID() : String(Date.now());
      }

      projects[currentProjectId] = structuredCloneSafe(currentProject);
      setProjects(projects);
      isDirty = false;
      renderProjectList();
    }, 700);
  }

  function syncEditorToProject() {
    currentProject[currentFile] = editor.value;
    currentProject.updatedAt = Date.now();
  }

  function loadCurrentFile() {
    editor.value = currentProject[currentFile] || "";
    projectNameLabel.textContent = currentProject.name;
    projectNameInput.value = currentProject.name;
    updateLineNumbers();
    hideAutocomplete();
    editor.focus();
  }

  function switchFile(file) {
    syncEditorToProject();
    currentFile = file;
    document.querySelectorAll(".tab").forEach(tab => {
      tab.classList.toggle("active", tab.dataset.file === file);
    });
    loadCurrentFile();
  }

  function updateLineNumbers() {
    const count = Math.max(1, editor.value.split("\n").length);
    lineNumbers.textContent = Array.from({ length: count }, (_, i) => i + 1).join("\n");
    lineNumbers.scrollTop = editor.scrollTop;
  }

  function buildSrcdoc() {
    syncEditorToProject();
    const bridge = `
<script>
(() => {
  const send = (type, values) => {
    parent.postMessage({
      source: "pocketjs-preview",
      type,
      values: values.map(value => {
        try {
          if (typeof value === "string") return value;
          return JSON.stringify(value, null, 2);
        } catch {
          return String(value);
        }
      })
    }, "*");
  };

  ["log", "info", "warn", "error"].forEach(type => {
    const original = console[type];
    console[type] = (...values) => {
      send(type, values);
      original.apply(console, values);
    };
  });

  window.addEventListener("error", event => {
    send("error", [event.message + " at line " + event.lineno]);
  });

  window.addEventListener("unhandledrejection", event => {
    send("error", ["Unhandled promise rejection:", event.reason]);
  });
})();
<\/script>`;

    return `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>${currentProject.css}</style>
</head>
<body>
${currentProject.html}
${bridge}
<script>
try {
${currentProject.js}
} catch (error) {
  console.error(error.stack || error.message || String(error));
}
<\/script>
</body>
</html>`;
  }

  function runProject() {
    consolePanel.textContent = "";
    preview.srcdoc = buildSrcdoc();
    showToast("Project running");
  }

  function scheduleRun() {
    migrateFromDemoVersion();

  const settings = getSettings();
    if (!settings.autoRun) return;
    clearTimeout(autoRunTimer);
    autoRunTimer = setTimeout(runProject, 650);
  }

  function appendConsole(type, values) {
    const prefix = {
      log: "›",
      info: "ℹ",
      warn: "⚠",
      error: "✕"
    }[type] || "›";
    consolePanel.textContent += `${prefix} ${values.join(" ")}\n`;
    consolePanel.scrollTop = consolePanel.scrollHeight;
  }

  window.addEventListener("message", event => {
    if (event.data?.source !== "pocketjs-preview") return;
    appendConsole(event.data.type, event.data.values || []);
  });

  function saveProject(forceNew = false) {
    syncEditorToProject();
    const name = projectNameInput.value.trim() || currentProject.name || "Untitled Project";
    currentProject.name = name;
    currentProject.updatedAt = Date.now();

    const projects = getProjects();
    if (!currentProjectId || forceNew) {
      currentProjectId = crypto.randomUUID ? crypto.randomUUID() : String(Date.now());
    }
    projects[currentProjectId] = structuredCloneSafe(currentProject);
    setProjects(projects);
    projectNameLabel.textContent = currentProject.name;
    renderProjectList();
    showToast("Project saved");
  }

  function loadProject(id) {
    const projects = getProjects();
    if (!projects[id]) return;
    syncEditorToProject();
    currentProjectId = id;
    currentProject = structuredCloneSafe(projects[id]);
    loadCurrentFile();
    runProject();
    drawer.classList.add("hidden");
    showToast("Project loaded");
  }

  function newProject() {
    syncEditorToProject();
    currentProjectId = null;
    currentProject = structuredCloneSafe(DEFAULT_PROJECT);
    currentProject.name = "Untitled Project";
    loadCurrentFile();
    runProject();
    showToast("New project created");
  }

  function deleteProject() {
    if (!currentProjectId) {
      showToast("This project has not been saved");
      return;
    }
    if (!confirm(`Delete "${currentProject.name}"?`)) return;
    const projects = getProjects();
    delete projects[currentProjectId];
    setProjects(projects);
    newProject();
    renderProjectList();
  }

  function exportProject() {
    syncEditorToProject();
    const payload = {
      app: "PocketJS",
      version: 1,
      project: currentProject
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${safeFilename(currentProject.name)}.pocketjs.json`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("Project exported");
  }

  function safeFilename(name) {
    return (name || "project").replace(/[^\w\-]+/g, "_").slice(0, 60);
  }

  async function importProject(file) {
    try {
      const data = JSON.parse(await file.text());
      const project = data.project || data;
      if (!project.html || project.css === undefined || project.js === undefined) {
        throw new Error("Not a valid PocketJS project");
      }
      currentProject = {
        name: project.name || "Imported Project",
        html: String(project.html),
        css: String(project.css),
        js: String(project.js),
        updatedAt: Date.now()
      };
      currentProjectId = null;
      loadCurrentFile();
      runProject();
      saveProject(true);
      showToast("Project imported");
    } catch (error) {
      alert(error.message);
    }
  }

  function renderProjectList() {
    const projects = getProjects();
    const entries = Object.entries(projects).sort((a, b) =>
      (b[1].updatedAt || 0) - (a[1].updatedAt || 0)
    );

    projectList.innerHTML = "";
    if (!entries.length) {
      projectList.innerHTML = `<p style="color:var(--muted)">No saved projects yet.</p>`;
      return;
    }

    entries.forEach(([id, project]) => {
      const card = document.createElement("div");
      card.className = "project-card";
      const date = new Date(project.updatedAt || Date.now()).toLocaleString();
      card.innerHTML = `
        <div>
          <strong></strong>
          <small></small>
        </div>
        <button>Open</button>`;
      card.querySelector("strong").textContent = project.name;
      card.querySelector("small").textContent = date;
      card.querySelector("button").addEventListener("click", () => loadProject(id));
      projectList.appendChild(card);
    });
  }

  function getCustomIdentifiers(code) {
    const found = new Set();
    const patterns = [
      /\b(?:const|let|var|function|class)\s+([A-Za-z_$][\w$]*)/g,
      /\bfunction\s+\w*\s*\(([^)]*)\)/g,
      /\(([^)]*)\)\s*=>/g
    ];

    let match;
    while ((match = patterns[0].exec(code))) found.add(match[1]);
    for (let i = 1; i < patterns.length; i++) {
      while ((match = patterns[i].exec(code))) {
        match[1].split(",").map(v => v.trim()).filter(Boolean).forEach(v => {
          const name = v.match(/[A-Za-z_$][\w$]*/)?.[0];
          if (name) found.add(name);
        });
      }
    }
    return [...found];
  }

  function findObjectProperties(code, objectName) {
    const escaped = objectName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`(?:const|let|var)\\s+${escaped}\\s*=\\s*\\{([\\s\\S]*?)\\}`, "m");
    const match = code.match(regex);
    if (!match) return [];
    const props = [];
    const propRegex = /(?:^|,|\n)\s*([A-Za-z_$][\w$]*)\s*:/g;
    let prop;
    while ((prop = propRegex.exec(match[1]))) props.push(prop[1]);
    return props;
  }

  function getCompletionContext() {
    const position = editor.selectionStart;
    const before = editor.value.slice(0, position);

    if (currentFile === "html") {
      const tagMatch = before.match(/<([A-Za-z][\w-]*)?$/);
      if (tagMatch) {
        const prefix = tagMatch[1] || "";
        return { type: "html-tag", prefix, start: position - prefix.length, end: position };
      }

      const attrMatch = before.match(/<[^>]*\s([A-Za-z_:][\w:.-]*)?$/);
      if (attrMatch) {
        const prefix = attrMatch[1] || "";
        return { type: "html-attribute", prefix, start: position - prefix.length, end: position };
      }

      return { type: "none", prefix: "", start: position, end: position };
    }

    if (currentFile === "css") {
      const line = before.split("\n").pop() || "";
      const valueMatch = line.match(/:\s*([A-Za-z0-9#.%(),\-\s]*)$/);
      if (valueMatch) {
        const raw = valueMatch[1];
        const prefix = raw.split(/\s+/).pop() || "";
        return { type: "css-value", prefix, start: position - prefix.length, end: position };
      }

      const propertyMatch = line.match(/^\s*([A-Za-z-]*)$/) || line.match(/[;{]\s*([A-Za-z-]*)$/);
      if (propertyMatch) {
        const prefix = propertyMatch[1] || "";
        return { type: "css-property", prefix, start: position - prefix.length, end: position };
      }

      return { type: "none", prefix: "", start: position, end: position };
    }

    const memberMatch = before.match(/([A-Za-z_$][\w$]*)\.([A-Za-z_$][\w$]*)?$/);
    if (memberMatch) {
      const objectName = memberMatch[1];
      const prefix = memberMatch[2] || "";
      return {
        type: "member",
        objectName,
        prefix,
        start: position - prefix.length,
        end: position
      };
    }

    const wordMatch = before.match(/[A-Za-z_$][\w$]*$/);
    const prefix = wordMatch ? wordMatch[0] : "";
    return {
      type: "word",
      prefix,
      start: position - prefix.length,
      end: position
    };
  }

  function buildSuggestions(context) {
    const starts = (item) => item.toLowerCase().startsWith(context.prefix.toLowerCase());

    if (currentFile === "html") {
      if (context.type === "html-tag") {
        return HTML_TAGS.filter(starts).slice(0, 40).map(label => ({
          label,
          insert: label,
          type: "tag"
        })).concat(
          Object.entries(HTML_SNIPPETS)
            .filter(([label]) => starts(label))
            .map(([label, insert]) => ({ label, insert, type: "snippet" }))
        ).slice(0, 40);
      }

      if (context.type === "html-attribute") {
        return HTML_ATTRIBUTES.filter(starts).slice(0, 40).map(label => ({
          label,
          insert: label.endsWith("-") ? label : `${label}=""`,
          type: "attribute"
        }));
      }

      return [];
    }

    if (currentFile === "css") {
      if (context.type === "css-property") {
        return CSS_PROPERTIES.filter(starts).slice(0, 40).map(label => ({
          label,
          insert: `${label}: ;`,
          type: "property"
        }));
      }

      if (context.type === "css-value") {
        return CSS_VALUES.filter(starts).slice(0, 40).map(label => ({
          label,
          insert: label,
          type: "value"
        }));
      }

      return [];
    }

    const code = editor.value;

    if (context.type === "member") {
      let choices = MEMBER_COMPLETIONS[context.objectName] || findObjectProperties(code, context.objectName);
      return choices
        .filter(starts)
        .slice(0, 30)
        .map(label => ({ label, insert: label, type: "property" }));
    }

    if (!context.prefix) return [];
    const identifiers = getCustomIdentifiers(code);
    const all = [
      ...identifiers.map(label => ({ label, insert: label, type: "variable" })),
      ...Object.keys(SNIPPETS).map(label => ({ label, insert: SNIPPETS[label], type: "snippet" })),
      ...JS_KEYWORDS.map(label => ({ label, insert: label, type: "keyword" })),
      ...GLOBALS.map(label => ({ label, insert: label, type: "global" }))
    ];

    const unique = new Map();
    all.forEach(item => {
      if (starts(item.label)) {
        unique.set(`${item.label}:${item.type}`, item);
      }
    });
    return [...unique.values()].slice(0, 40);
  }

  function showAutocomplete() {
    syncEditorToProject();
    const context = getCompletionContext();
    suggestions = buildSuggestions(context);
    completionRange = context;

    if (!suggestions.length) {
      hideAutocomplete();
      return;
    }

    selectedSuggestion = 0;
    autocomplete.innerHTML = "";
    suggestions.forEach((item, index) => {
      const row = document.createElement("div");
      row.className = `suggestion${index === 0 ? " selected" : ""}`;
      row.innerHTML = `<span></span><small></small>`;
      row.querySelector("span").textContent = item.label;
      row.querySelector("small").textContent = item.type;
      row.addEventListener("pointerdown", event => {
        event.preventDefault();
        acceptSuggestion(index);
      });
      autocomplete.appendChild(row);
    });
    autocomplete.classList.remove("hidden");
  }

  function hideAutocomplete() {
    autocomplete.classList.add("hidden");
    suggestions = [];
    completionRange = null;
  }

  function acceptSuggestion(index = selectedSuggestion) {
    const item = suggestions[index];
    if (!item || !completionRange) return;
    const start = completionRange.start;
    const end = completionRange.end;
    const before = editor.value.slice(0, start);
    const after = editor.value.slice(end);
    editor.value = before + item.insert + after;

    let cursor = start + item.insert.length;
    const marker = item.insert.indexOf("condition");
    if (marker >= 0) {
      editor.setSelectionRange(start + marker, start + marker + "condition".length);
    } else if (item.insert.includes('""')) {
      cursor = start + item.insert.indexOf('""') + 1;
      editor.setSelectionRange(cursor, cursor);
    } else if (item.insert.endsWith(": ;")) {
      cursor = start + item.insert.length - 1;
      editor.setSelectionRange(cursor, cursor);
    } else {
      editor.setSelectionRange(cursor, cursor);
    }

    syncEditorToProject();
    updateLineNumbers();
    hideAutocomplete();
    scheduleRun();
    editor.focus();
  }

  function moveSuggestion(direction) {
    if (autocomplete.classList.contains("hidden")) return;
    selectedSuggestion = (selectedSuggestion + direction + suggestions.length) % suggestions.length;
    autocomplete.querySelectorAll(".suggestion").forEach((row, index) => {
      row.classList.toggle("selected", index === selectedSuggestion);
    });
    autocomplete.children[selectedSuggestion]?.scrollIntoView({ block: "nearest" });
  }

  function insertText(text) {
    const start = editor.selectionStart;
    const end = editor.selectionEnd;
    editor.setRangeText(text, start, end, "end");
    editor.dispatchEvent(new Event("input"));
    editor.focus();
  }

  editor.addEventListener("input", () => {
    syncEditorToProject();
    updateLineNumbers();
    scheduleAutosave();
    scheduleRun();
    showAutocomplete();
  });

  editor.addEventListener("scroll", () => {
    lineNumbers.scrollTop = editor.scrollTop;
  });

  editor.addEventListener("keydown", event => {
    if (!autocomplete.classList.contains("hidden")) {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        moveSuggestion(1);
        return;
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        moveSuggestion(-1);
        return;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        event.preventDefault();
        acceptSuggestion();
        return;
      }
      if (event.key === "Escape") {
        hideAutocomplete();
        return;
      }
    }

    if (event.key === "Tab") {
      event.preventDefault();
      insertText("  ");
      return;
    }

    if (currentFile === "html" && event.key === ">") {
      const position = editor.selectionStart;
      const before = editor.value.slice(0, position);
      const match = before.match(/<([A-Za-z][\w-]*)(?:\s[^<>]*)?$/);
      const voidTags = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"]);

      if (match && !before.endsWith("/") && !voidTags.has(match[1].toLowerCase())) {
        event.preventDefault();
        const tag = match[1];
        editor.setRangeText(`></${tag}>`, position, position, "end");
        editor.setSelectionRange(position + 1, position + 1);
        editor.dispatchEvent(new Event("input"));
        return;
      }
    }

    if (event.key === "Enter") {
      const before = editor.value.slice(0, editor.selectionStart);
      const line = before.split("\n").pop() || "";
      const indent = line.match(/^\s*/)?.[0] || "";
      const extra = /[{[(]\s*$/.test(line) ? "  " : "";
      event.preventDefault();
      insertText("\n" + indent + extra);
      return;
    }

  });


  const AUTO_PAIRS = {
    "(": ")",
    "[": "]",
    "{": "}",
    '"': '"',
    "'": "'",
    "`": "`"
  };

  const CLOSING_CHARACTERS = new Set(Object.values(AUTO_PAIRS));

  editor.addEventListener("beforeinput", event => {
    if (event.inputType === "insertText" && event.data) {
      const typed = event.data;
      const start = editor.selectionStart;
      const end = editor.selectionEnd;
      const selectedText = editor.value.slice(start, end);
      const nextCharacter = editor.value.slice(start, start + 1);

      // Opening brackets and quotes insert their matching closing character.
      // Selected text is wrapped instead of replaced.
      if (AUTO_PAIRS[typed]) {
        event.preventDefault();
        const closing = AUTO_PAIRS[typed];
        editor.setRangeText(typed + selectedText + closing, start, end, "end");

        if (selectedText) {
          editor.setSelectionRange(start + 1, start + 1 + selectedText.length);
        } else {
          editor.setSelectionRange(start + 1, start + 1);
        }

        editor.dispatchEvent(new Event("input", { bubbles: true }));
        return;
      }

      // Typing a closing character when it is already ahead of the cursor
      // moves over it instead of inserting a duplicate.
      if (start === end && CLOSING_CHARACTERS.has(typed) && nextCharacter === typed) {
        event.preventDefault();
        editor.setSelectionRange(start + 1, start + 1);
      }
    }

    // Backspace between an empty pair removes both characters.
    if (event.inputType === "deleteContentBackward" && editor.selectionStart === editor.selectionEnd) {
      const cursor = editor.selectionStart;
      const previous = editor.value.slice(cursor - 1, cursor);
      const next = editor.value.slice(cursor, cursor + 1);

      if (AUTO_PAIRS[previous] === next) {
        event.preventDefault();
        editor.setRangeText("", cursor - 1, cursor + 1, "end");
        editor.dispatchEvent(new Event("input", { bubbles: true }));
      }
    }
  });

  editor.addEventListener("blur", () => {
    setTimeout(hideAutocomplete, 120);
  });

  document.querySelectorAll(".tab").forEach(tab =>
    tab.addEventListener("click", () => switchFile(tab.dataset.file))
  );


  function findNext() {
    const query = document.getElementById("findInput").value;
    if (!query) return;

    const text = editor.value;
    let index = text.indexOf(query, lastFindIndex);
    if (index === -1) index = text.indexOf(query, 0);

    if (index !== -1) {
      editor.focus();
      editor.setSelectionRange(index, index + query.length);
      lastFindIndex = index + query.length;
    } else {
      showToast("Not found");
    }
  }

  function replaceCurrent() {
    const query = document.getElementById("findInput").value;
    const replacement = document.getElementById("replaceInput").value;
    const selected = editor.value.slice(editor.selectionStart, editor.selectionEnd);

    if (query && selected === query) {
      editor.setRangeText(replacement, editor.selectionStart, editor.selectionEnd, "end");
      editor.dispatchEvent(new Event("input"));
    } else {
      findNext();
    }
  }

  function replaceAll() {
    const query = document.getElementById("findInput").value;
    const replacement = document.getElementById("replaceInput").value;
    if (!query) return;

    const count = editor.value.split(query).length - 1;
    editor.value = editor.value.split(query).join(replacement);
    editor.dispatchEvent(new Event("input"));
    showToast(`${count} replaced`);
  }

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (const byte of bytes) {
      crc ^= byte;
      for (let i = 0; i < 8; i++) {
        crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
      }
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function makeWebsiteZip(files) {
    const encoder = new TextEncoder();
    const chunks = [];
    const central = [];
    let offset = 0;

    const u16 = value => [value & 255, (value >>> 8) & 255];
    const u32 = value => [value & 255, (value >>> 8) & 255, (value >>> 16) & 255, (value >>> 24) & 255];

    for (const [name, content] of Object.entries(files)) {
      const nameBytes = encoder.encode(name);
      const data = encoder.encode(content);
      const checksum = crc32(data);
      const local = new Uint8Array([
        0x50, 0x4b, 0x03, 0x04,
        ...u16(20), ...u16(0), ...u16(0), ...u16(0), ...u16(0),
        ...u32(checksum), ...u32(data.length), ...u32(data.length),
        ...u16(nameBytes.length), ...u16(0), ...nameBytes, ...data
      ]);
      chunks.push(local);

      central.push(new Uint8Array([
        0x50, 0x4b, 0x01, 0x02,
        ...u16(20), ...u16(20), ...u16(0), ...u16(0), ...u16(0), ...u16(0),
        ...u32(checksum), ...u32(data.length), ...u32(data.length),
        ...u16(nameBytes.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0),
        ...u32(0), ...u32(offset), ...nameBytes
      ]));
      offset += local.length;
    }

    const centralSize = central.reduce((sum, part) => sum + part.length, 0);
    const end = new Uint8Array([
      0x50, 0x4b, 0x05, 0x06,
      ...u16(0), ...u16(0), ...u16(central.length), ...u16(central.length),
      ...u32(centralSize), ...u32(offset), ...u16(0)
    ]);

    return new Blob([...chunks, ...central, end], { type: "application/zip" });
  }

  function exportWebsite() {
    syncEditorToProject();
    const safeTitle = String(currentProject.name || "PocketJS Project").replace(/[<>]/g, "");
    const files = {
      "index.html": `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="style.css">
<title>${safeTitle}</title>
</head>
<body>
${currentProject.html}
<script src="script.js"><\/script>
</body>
</html>`,
      "style.css": currentProject.css,
      "script.js": currentProject.js
    };

    const blob = makeWebsiteZip(files);
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${safeFilename(currentProject.name)}-website.zip`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("Website ZIP exported");
  }

  async function checkForUpdate() {
    if (!("serviceWorker" in navigator)) {
      showToast("Updates unavailable");
      return;
    }

    const registration = await navigator.serviceWorker.getRegistration();
    if (!registration) {
      showToast("Service worker not ready");
      return;
    }

    await registration.update();
    showToast("Checked for update");
  }

  document.querySelectorAll(".editor-toolbar [data-insert]").forEach(button =>
    button.addEventListener("click", () => insertText(button.dataset.insert))
  );

  document.querySelectorAll(".editor-toolbar [data-pair]").forEach(button => {
    button.addEventListener("click", () => {
      const pair = button.dataset.pair;
      const start = editor.selectionStart;
      const end = editor.selectionEnd;
      const selected = editor.value.slice(start, end);

      if (selected) {
        editor.setRangeText(pair[0] + selected + pair[1], start, end, "end");
        editor.setSelectionRange(start + 1, start + 1 + selected.length);
      } else {
        editor.setRangeText(pair, start, end, "end");
        const back = Number(button.dataset.cursorBack || 1);
        const cursor = start + pair.length - back;
        editor.setSelectionRange(cursor, cursor);
      }

      editor.dispatchEvent(new Event("input"));
      editor.focus();
    });
  });

  document.getElementById("undoBtn").addEventListener("click", () => {
    editor.focus();
    document.execCommand("undo");
  });

  document.getElementById("redoBtn").addEventListener("click", () => {
    editor.focus();
    document.execCommand("redo");
  });

  document.getElementById("runBtn").addEventListener("click", runProject);
  document.getElementById("resetPreviewBtn").addEventListener("click", () => {
    preview.srcdoc = "";
    consolePanel.textContent = "";
    setTimeout(runProject, 40);
  });
  document.getElementById("menuBtn").addEventListener("click", () => {
    renderProjectList();
    drawer.classList.remove("hidden");
  });
  document.getElementById("closeMenuBtn").addEventListener("click", () => drawer.classList.add("hidden"));

  document.getElementById("newProjectBtn").addEventListener("click", newProject);
  document.getElementById("saveProjectBtn").addEventListener("click", () => saveProject(false));
  document.getElementById("saveAsBtn").addEventListener("click", () => saveProject(true));
  document.getElementById("deleteProjectBtn").addEventListener("click", deleteProject);
  document.getElementById("exportBtn").addEventListener("click", exportProject);
  document.getElementById("exportWebsiteBtn").addEventListener("click", exportWebsite);
  document.getElementById("checkUpdateBtn").addEventListener("click", checkForUpdate);
  document.getElementById("importBtn").addEventListener("click", () => document.getElementById("importFile").click());
  document.getElementById("importFile").addEventListener("change", event => {
    const file = event.target.files?.[0];
    if (file) importProject(file);
    event.target.value = "";
  });


  document.getElementById("searchToggleBtn").addEventListener("click", () => {
    document.getElementById("searchBar").classList.toggle("hidden");
    document.getElementById("findInput").focus();
  });
  document.getElementById("closeSearchBtn").addEventListener("click", () => {
    document.getElementById("searchBar").classList.add("hidden");
  });
  document.getElementById("findNextBtn").addEventListener("click", findNext);
  document.getElementById("replaceBtn").addEventListener("click", replaceCurrent);
  document.getElementById("replaceAllBtn").addEventListener("click", replaceAll);
  document.getElementById("findInput").addEventListener("input", () => {
    lastFindIndex = 0;
  });

  projectNameInput.addEventListener("input", () => {
    currentProject.name = projectNameInput.value || "Untitled Project";
    projectNameLabel.textContent = currentProject.name;
  });

  document.querySelectorAll(".output-tab").forEach(tab => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".output-tab").forEach(t => t.classList.remove("active"));
      tab.classList.add("active");
      const showPreview = tab.dataset.panel === "preview";
      preview.classList.toggle("hidden", !showPreview);
      consolePanel.classList.toggle("hidden", showPreview);
    });
  });

  document.getElementById("clearConsoleBtn").addEventListener("click", () => {
    consolePanel.textContent = "";
  });

  migrateFromDemoVersion();

  const settings = getSettings();
  const autoRunToggle = document.getElementById("autoRunToggle");
  const fontSizeRange = document.getElementById("fontSizeRange");
  const wordWrapToggle = document.getElementById("wordWrapToggle");

  autoRunToggle.checked = settings.autoRun;
  fontSizeRange.value = settings.fontSize;
  wordWrapToggle.checked = settings.wordWrap;

  function applySettings() {
    const next = {
      autoRun: autoRunToggle.checked,
      fontSize: Number(fontSizeRange.value),
      wordWrap: wordWrapToggle.checked
    };
    editor.style.fontSize = `${next.fontSize}px`;
    lineNumbers.style.fontSize = `${next.fontSize}px`;
    editor.style.whiteSpace = next.wordWrap ? "pre-wrap" : "pre";
    saveSettings(next);
  }

  autoRunToggle.addEventListener("change", applySettings);
  fontSizeRange.addEventListener("input", applySettings);
  wordWrapToggle.addEventListener("change", applySettings);

  applySettings();
  loadCurrentFile();
  renderProjectList();
  runProject();

  function updateVisibleViewport() {
    const viewport = window.visualViewport;
    const visibleHeight = viewport ? viewport.height : window.innerHeight;
    const keyboardHeight = viewport
      ? Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop)
      : 0;

    document.documentElement.style.setProperty("--visible-height", `${visibleHeight}px`);
    document.documentElement.style.setProperty("--keyboard-height", "0px");
    document.documentElement.style.setProperty("--viewport-offset-top", `${viewport?.offsetTop || 0}px`);
    document.body.style.height = `${visibleHeight}px`;
    document.body.style.transform = `translateY(${viewport?.offsetTop || 0}px)`;
  }

  updateVisibleViewport();
  window.addEventListener("resize", updateVisibleViewport);
  window.visualViewport?.addEventListener("resize", updateVisibleViewport);
  window.visualViewport?.addEventListener("scroll", updateVisibleViewport);


  window.addEventListener("beforeunload", event => {
    if (!isDirty) return;
    event.preventDefault();
    event.returnValue = "";
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "hidden" || !isDirty) return;
    clearTimeout(autoSaveTimer);
    syncEditorToProject();
    const projects = getProjects();
    if (!currentProjectId) {
      currentProjectId = crypto.randomUUID ? crypto.randomUUID() : String(Date.now());
    }
    projects[currentProjectId] = structuredCloneSafe(currentProject);
    setProjects(projects);
    isDirty = false;
  });

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", async () => {
      try {
        const registration = await navigator.serviceWorker.register("./service-worker.js");

        registration.addEventListener("updatefound", () => {
          const worker = registration.installing;
          if (!worker) return;

          worker.addEventListener("statechange", () => {
            if (worker.state === "installed" && navigator.serviceWorker.controller) {
              const reload = confirm("A new PocketJS update is ready. Reload now?");
              if (reload) worker.postMessage({ type: "SKIP_WAITING" });
            }
          });
        });

        navigator.serviceWorker.addEventListener("controllerchange", () => {
          location.reload();
        });
      } catch (error) {
        console.warn("Service worker registration failed:", error);
      }
    });
  }
})();
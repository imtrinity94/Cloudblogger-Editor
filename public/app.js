/*
 * Cloudblogger Editor — vRO script console.
 *
 * Scripts run on real Rhino 1.9.1 (Orchestrator 9.1): compiled to JavaScript with TeaVM on the main page
 * (index.html), or inside CheerpJ's WebAssembly JVM on the Java engine page (cheerpj.html).
 * The page only builds a request (engine/request.js), calls
 * vroconsole.Launcher.run(engine, json) and renders the JSON it returns.
 */
(function () {
    "use strict";

    // One engine: Orchestrator 9.1 on Rhino 1.9.1 (8.x and 9.0 were removed in 3.0.0).
    var ENGINES = ["91x"];
    var ENGINE_LABEL = { "91x": "9.1 · Rhino 1.9.1" };
    var ENGINE_SHORT = { "91x": "9.1" };
    var STORE_KEY = "cbe.state.v3";
    var MY_KEY = "cbe.myscripts.v1";

    function loadMine() {
        try { return JSON.parse(localStorage.getItem(MY_KEY)) || []; } catch (e) { return []; }
    }
    function saveMine(list) {
        try { localStorage.setItem(MY_KEY, JSON.stringify(list)); } catch (e) { /* private mode */ }
    }
    var BLANK = "// Your script. It runs like an Orchestrator action:\n" +
        "//   - `return` gives the return value\n" +
        "//   - add inputs in the Inputs tab (name = JavaScript expression)\n" +
        "//   - System, Server, VcPlugin, RESTHost... are mocked (see the Mocks tab)\n\n" +
        "System.log(\"Hello\");\n";

    // A link can open a script: #code=<base64url, UTF-8>&run=1&embed=1&java=1&title=...
    // (an older &v= parameter is accepted and ignored)
    // Link mode never overwrites the visitor's saved script.
    var link = readLink();
    // Short sample links (3.10.0): #sample=<id> opens a built-in sample; &run=1 also runs it once ready.
    var sampleLink = (function () {
        var h = (location.hash || "").replace(/^#/, "");
        var m = /(?:^|&)sample=([\w-]+)/.exec(h);
        return m && !link ? { id: m[1], run: /(?:^|&)run=1(?:&|$)/.test(h) } : null;
    })();
    function readLink() {
        var h = (location.hash || "").replace(/^#/, "");
        if (h.indexOf("code=") === -1) return null;
        var q = {};
        h.split("&").forEach(function (kv) {
            var i = kv.indexOf("=");
            if (i > 0) q[kv.substr(0, i)] = decodeURIComponent(kv.substr(i + 1));
        });
        try {
            var b64 = q.code.replace(/-/g, "+").replace(/_/g, "/");
            while (b64.length % 4) b64 += "=";
            q.code = decodeURIComponent(escape(atob(b64)));
        } catch (e) { return null; }
        q.inputs = [];
        if (q["in"]) {
            try {
                var ib = q["in"].replace(/-/g, "+").replace(/_/g, "/");
                while (ib.length % 4) ib += "=";
                q.inputs = cleanInputs(JSON.parse(decodeURIComponent(escape(atob(ib)))));
            } catch (e) { q.inputs = []; }
        }
        return q;
    }
    // Inputs from a link or a host page: [{ name, value }], value being a JavaScript expression.
    function cleanInputs(list) {
        if (!(list instanceof Array)) return [];
        return list.filter(function (x) { return x && typeof x.name === "string" && /^[A-Za-z_$][\w$]*$/.test(x.name); })
            .map(function (x) { return { name: x.name, value: String(x.value === undefined ? "" : x.value) }; });
    }

    var state = load() || {
        version: "91x",
        sample: "rw-naming",
        code: null,
        inputs: [],
        fixtureText: null
    };
    if (!state || typeof state !== "object") state = {};
    if (!Array.isArray(state.inputs)) state.inputs = [];
    if (!state.sample && !state.code) state.sample = "rw-naming";

    if (link) {
        state.code = link.code;
        state.inputs = link.inputs;
        state.sample = "link";
        if (link.embed === "1") document.body.classList.add("cbe-embed");
        if (link.java === "1") state.javaNative = true;
    }

    var els = {
        runBtn: byId("runBtn"),
        status: byId("engineStatus"),
        output: byId("output"),
        sidebar: byId("sidebar"),
        inputs: byId("inputs"),
        editorTitle: byId("editorTitle"),
        fixtureError: byId("fixtureError"),
        severity: byId("logSeverity")
    };

    var editor = null, fixtureEditor = null;
    var mocksSource = "", profiles = null, defaultFixtureText = "";
    var launcher = null;
    var engineDir = "engines";
    // Main page (index.html): Rhino compiled to JavaScript with TeaVM, no CheerpJ. The Java engine
    // page (cheerpj.html) runs the same editor on CheerpJ, for scripts that use Java classes or E4X.
    var TEAVM = window.CBE_TEAVM || null;
    var loadedEngines = {};
    var ENGINE_NAME = { "91x": "9.1 (Rhino 1.9.1)" };

    // Shows elapsed seconds while something slow is happening.
    var tickTimer = null;
    function busy(text) {
        clearInterval(tickTimer);
        var start = Date.now();
        setStatus("busy", text);
        tickTimer = setInterval(function () {
            setStatus("busy", text + " " + Math.round((Date.now() - start) / 1000) + "s");
        }, 1000);
    }
    function idle(kind, text) {
        clearInterval(tickTimer);
        setStatus(kind, text);
    }

    // One load, shared by every caller (CheerpJ runs Java calls one at a time).
    var LATEST = "91x";
    var engineReady = {};
    function ensureEngine(engine, quiet) {
        if (!loadedEngines[engine]) {
            loadedEngines[engine] = withTimeout(launcher.warm(engine), 120000, "Loading the " + ENGINE_NAME[engine] + " engine").then(function (r) {
                if (String(r) !== "ok") { loadedEngines[engine] = null; throw new Error(String(r)); }
                engineReady[engine] = true;
            });
        }
        if (!quiet && !engineReady[engine]) busy("Loading " + ENGINE_NAME[engine] + " engine…");
        return loadedEngines[engine];
    }

    var running = false;

    function byId(id) { return document.getElementById(id); }

    function load() {
        try { return JSON.parse(localStorage.getItem(STORE_KEY)); } catch (e) { return null; }
    }
    var saveTimer = null;
    function save() {
        if (link) return;
        clearTimeout(saveTimer);
        saveTimer = setTimeout(function () {
            try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* private mode */ }
        }, 300);
    }

    function setStatus(kind, text) {
        els.status.className = "cbe-status " + kind;
        els.status.querySelector(".txt").textContent = text;
    }

    function refreshButtons() {
        var ready = !!launcher && !!editor && !running;
        els.runBtn.disabled = !ready;
    }

    // ------------------------------------------------------------- controls

    state.version = "91x";   // saved state from before 3.0.0 may name a removed engine
    if (sampleLink) {
        var linked = findSample(sampleLink.id);
        if (linked) {
            state.sample = linked.id;
            state.code = linked.code;
            state.inputs = (linked.inputs || []).map(function (x) { return { name: x.name, value: x.value }; });
            if (linked.java) state.javaNative = true;
        } else {
            sampleLink = null;
        }
    }

    // Java access: the server's allow-native-object setting.
    var javaToggle = byId("javaToggle");
    function paintJava() {
        javaToggle.checked = !!state.javaNative;
        byId("javaField").hidden = false;
    }
    javaToggle.addEventListener("change", function () {
        if (TEAVM) {
            // The TeaVM engine has no Java classes: open this script on the Java engine page instead.
            javaToggle.checked = false;
            openOnJavaPage();
            return;
        }
        state.javaNative = javaToggle.checked; save();
    });
    // The Java engine page (CheerpJ), with the current script and inputs in the link.
    var JAVA_PAGE = "cheerpj.html";
    function b64url(s) {
        return btoa(unescape(encodeURIComponent(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    }
    function javaPageLink() {
        var code = editor ? editor.getValue() : (state.code || "");
        var ins = (state.inputs || []).filter(function (x) { return x && x.name; });
        return JAVA_PAGE + "#java=1&title=" + encodeURIComponent((link && link.title) || "From the main editor") +
            "&code=" + b64url(code) + (ins.length ? "&in=" + b64url(JSON.stringify(ins)) : "");
    }
    function openOnJavaPage() { window.open(javaPageLink(), "_blank", "noopener"); }

    // --------------------------------------------------------- inputs/outputs

    function renderIo() {
        els.inputs.innerHTML = "";
        state.inputs.forEach(function (inp, i) {
            var row = document.createElement("div");
            row.className = "io-row";
            row.innerHTML = '<input class="name" spellcheck="false" placeholder="name"><span>=</span>' +
                '<input class="value" spellcheck="false" placeholder="JavaScript expression, e.g. &quot;web-01&quot; or VcPlugin.getAllVirtualMachines()[0]">' +
                '<button class="rm" title="Remove" aria-label="Remove input">×</button>';
            var n = row.querySelector(".name"), v = row.querySelector(".value");
            n.value = inp.name; v.value = inp.value;
            n.addEventListener("input", function () { inp.name = n.value.trim(); save(); });
            v.addEventListener("input", function () { inp.value = v.value; save(); });
            row.querySelector(".rm").addEventListener("click", function () { state.inputs.splice(i, 1); renderIo(); save(); });
            els.inputs.appendChild(row);
        });
        paintInputsBtn();
    }
    // Inputs button (3.4.0): the inputs live in the side pane, which is often hidden, so a script that
    // takes inputs shows this button in the title bar. It shakes until it is clicked once for that set
    // of input names; clicking opens the side pane at Properties and focuses the first value.
    var inputsSeen = null;
    function inputsKey() {
        return state.inputs.map(function (x) { return x.name; }).join(",");
    }
    function paintInputsBtn() {
        var b = byId("inputsBtn");
        var n = state.inputs.length;
        b.hidden = n === 0;
        (b.querySelector(".lbl") || b).textContent = "Inputs (" + n + ")";
        byId("sideTabInputs").textContent = n ? "Inputs (" + n + ")" : "Inputs";
        b.classList.toggle("cbe-shake", n > 0 && inputsSeen !== inputsKey());
    }
    byId("inputsBtn").addEventListener("click", function () {
        inputsSeen = inputsKey();
        paintInputsBtn();
        // On small screens the side pane is normally not shown at all; this shows it over the editor.
        document.body.classList.add("cbe-side-forced");
        window.cbeSideTab("accProps");
        var first = els.inputs.querySelector(".value");
        if (first) first.focus({ preventScroll: true });
    });
    byId("addInput").addEventListener("click", function () { state.inputs.push({ name: "", value: "" }); renderIo(); save(); });

    // ---------------------------------------------------------------- tabs

    function showTab(name) {
        Array.prototype.forEach.call(document.querySelectorAll(".cbe-panel .tabs [role=tab]"), function (t) {
            t.classList.toggle("active", t.dataset.tab === name);
        });
        Array.prototype.forEach.call(document.querySelectorAll(".cbe-tab-body"), function (b) {
            b.classList.toggle("active", b.dataset.tab === name);
        });
        if (name === "mocks" && fixtureEditor) fixtureEditor.layout();
    }
    document.querySelector(".cbe-panel .tabs").addEventListener("click", function (e) {
        var t = e.target.closest("[role=tab]");
        if (t) showTab(t.dataset.tab);
    });

    // Log filters, like Orchestrator's Logs tab: minimum severity, Server / System sources, search.
    var LEVEL_RANK = { debug: 0, info: 1, warning: 2, error: 3 };
    var logFilter = { min: "debug", server: true, system: true, q: "" };
    function applyLogFilter() {
        var q = logFilter.q.toLowerCase();
        Array.prototype.forEach.call(els.output.querySelectorAll(".log-line[data-level]"), function (line) {
            var lvl = line.dataset.level;
            var isServer = line.classList.contains("server");
            var show = (LEVEL_RANK[lvl] === undefined ? 1 : LEVEL_RANK[lvl]) >= LEVEL_RANK[logFilter.min] &&
                (isServer ? logFilter.server : logFilter.system);
            var msgEl = line.querySelector(".msg");
            if (msgEl) {
                var text = msgEl.dataset.text;
                msgEl.textContent = text;
                if (q) {
                    var i = text.toLowerCase().indexOf(q);
                    if (i === -1 && line.textContent.toLowerCase().indexOf(q) === -1) show = false;
                    else if (i !== -1) {
                        msgEl.textContent = "";
                        msgEl.appendChild(document.createTextNode(text.substring(0, i)));
                        msgEl.appendChild(el("mark", "", text.substr(i, q.length)));
                        msgEl.appendChild(document.createTextNode(text.substring(i + q.length)));
                    }
                }
            }
            line.classList.toggle("hidden", !show);
        });
    }
    els.severity.addEventListener("change", function () { logFilter.min = els.severity.value; applyLogFilter(); });
    function sourceToggle(btn, key) {
        btn.addEventListener("click", function () {
            logFilter[key] = !logFilter[key];
            btn.classList.toggle("on", logFilter[key]);
            btn.setAttribute("aria-pressed", String(logFilter[key]));
            applyLogFilter();
        });
    }
    sourceToggle(byId("logServer"), "server");
    sourceToggle(byId("logSystem"), "system");
    var searchTimer = null;
    byId("logSearch").addEventListener("input", function (e) {
        clearTimeout(searchTimer);
        var v = e.target.value;
        searchTimer = setTimeout(function () { logFilter.q = v.trim(); applyLogFilter(); }, 150);
    });

    // Side pane: hide it to a slim rail, or widen it for long class and member names. Remembered.
    // Hidden by default; the rail on the right brings it back.
    var side = { hidden: true, wide: false };
    try { side = JSON.parse(localStorage.getItem("cbe.side2")) || side; } catch (e) { /* ignore */ }
    function paintSide() {
        document.body.classList.toggle("cbe-side-hidden", !!side.hidden);
        document.body.classList.toggle("cbe-side-wide", !!side.wide);
        byId("sideShow").hidden = !side.hidden;
        if (side.hidden) document.body.classList.remove("cbe-side-forced");
        var w = byId("sideWide");
        w.setAttribute("aria-pressed", String(!!side.wide));
        w.title = side.wide ? "Narrow the side pane" : "Widen the side pane";
        try { localStorage.setItem("cbe.side2", JSON.stringify(side)); } catch (e) { /* ignore */ }
        if (editor) editor.layout();
    }
    byId("sideHide").addEventListener("click", function () { side.hidden = true; paintSide(); });
    byId("sideShow").addEventListener("click", function () { side.hidden = false; paintSide(); });
    byId("sideWide").addEventListener("click", function () { side.wide = !side.wide; paintSide(); });
    paintSide();
    window.cbeShowSide = function () { if (side.hidden) { side.hidden = false; paintSide(); } };

    // Side pane tabs (3.5.0): API Explorer and Inputs, one at a time. The last one picked is remembered.
    function sideTab(id) {
        Array.prototype.forEach.call(document.querySelectorAll(".cbe-side-tab"), function (t) {
            var on = t.dataset.pane === id;
            t.classList.toggle("active", on);
            t.setAttribute("aria-selected", String(on));
            byId(t.dataset.pane).classList.toggle("open", on);
        });
        side.tab = id;
        try { localStorage.setItem("cbe.side2", JSON.stringify(side)); } catch (e) { /* ignore */ }
    }
    window.cbeSideTab = function (id) { window.cbeShowSide(); sideTab(id); };
    Array.prototype.forEach.call(document.querySelectorAll(".cbe-side-tab"), function (t) {
        t.addEventListener("click", function () { sideTab(t.dataset.pane); });
    });
    sideTab(side.tab === "accProps" ? "accProps" : "accApi");
    byId("clearBtn").addEventListener("click", function () {
        els.output.innerHTML = '<div class="empty">Output will appear here...</div>';
        byId("resultView").innerHTML = '<div class="empty">The action result and outputs will appear here after a run.</div>';
        if (editor) monaco.editor.setModelMarkers(editor.getModel(), "vro", []);
    });

    // -------------------------------------------------------------- sidebar

    function renderSidebar() {
        els.sidebar.innerHTML = "";
        var mh = document.createElement("div");
        mh.className = "cbe-nav-group";
        mh.textContent = "My scripts";
        els.sidebar.appendChild(mh);

        var actions = document.createElement("div");
        actions.className = "cbe-nav-actions";
        var newBtn = document.createElement("button");
        newBtn.className = "cbe-link";
        newBtn.textContent = "+ New script";
        newBtn.addEventListener("click", function () {
            applyScript({ id: "mine:new", code: BLANK, inputs: [] });
        });
        var saveBtn = document.createElement("button");
        saveBtn.className = "cbe-link";
        saveBtn.textContent = "Save current";
        saveBtn.addEventListener("click", saveCurrent);
        actions.appendChild(newBtn);
        actions.appendChild(saveBtn);
        els.sidebar.appendChild(actions);

        loadMine().forEach(function (m) {
            var row = document.createElement("div");
            row.className = "cbe-nav-row";
            var b = document.createElement("button");
            b.className = "cbe-nav-link";
            b.dataset.id = "mine:" + m.name;
            b.textContent = m.name;
            b.addEventListener("click", function () {
                applyScript({ id: "mine:" + m.name, code: m.code, inputs: m.inputs || [] });
            });
            var del = document.createElement("button");
            del.className = "cbe-nav-del";
            del.title = "Delete " + m.name;
            del.setAttribute("aria-label", "Delete " + m.name);
            del.textContent = "×";
            del.addEventListener("click", function () {
                if (!window.confirm("Delete \"" + m.name + "\" from My scripts?")) return;
                saveMine(loadMine().filter(function (x) { return x.name !== m.name; }));
                renderSidebar();
            });
            row.appendChild(b);
            row.appendChild(del);
            els.sidebar.appendChild(row);
        });

        window.VRO_SAMPLES.forEach(function (g) {
            var h = document.createElement("div");
            h.className = "cbe-nav-group";
            h.textContent = g.group;
            els.sidebar.appendChild(h);
            g.items.forEach(function (s) {
                var b = document.createElement("button");
                b.className = "cbe-nav-link";
                b.dataset.id = s.id;
                b.textContent = s.title;
                b.addEventListener("click", function () { applySample(s); });
                els.sidebar.appendChild(b);
            });
        });
        markSample();
    }

    function markSample() {
        var title = null;
        Array.prototype.forEach.call(els.sidebar.querySelectorAll(".cbe-nav-link"), function (b) {
            var on = b.dataset.id === state.sample;
            b.classList.toggle("active", on);
            if (on) title = b.textContent;
        });
        if (!title) title = state.sample === "link" ? ((link && link.title) || "Shared script") : state.sample === "mine:new" ? "New script" : "Script";
        byId("scriptTitle").textContent = title;
        byId("scriptTitle").title = title;
    }

    function findSample(id) {
        for (var i = 0; i < window.VRO_SAMPLES.length; i++) {
            var items = window.VRO_SAMPLES[i].items;
            for (var j = 0; j < items.length; j++) if (items[j].id === id) return items[j];
        }
        return null;
    }

    function saveCurrent() {
        var current = state.sample && state.sample.indexOf("mine:") === 0 && state.sample !== "mine:new"
            ? state.sample.substr(5) : "";
        var name = window.prompt("Save this script to My scripts as:", current || "My script");
        if (!name) return;
        name = name.trim();
        if (!name) return;
        var list = loadMine().filter(function (x) { return x.name !== name; });
        list.unshift({
            name: name,
            code: editor ? editor.getValue() : state.code,
            inputs: state.inputs.filter(function (i) { return i.name; }),
            saved: Date.now()
        });
        saveMine(list);
        state.sample = "mine:" + name;
        save();
        renderSidebar();
    }

    function applyScript(s) { applySample(s); }

    function applySample(s) {
        state.sample = s.id;
        // Samples that use Java classes switch on Java access (allow-native-object) for 9.1.
        if (s.java) { state.javaNative = true; paintJava(); }
        state.inputs = (s.inputs || []).map(function (x) { return { name: x.name, value: x.value }; });
        if (editor) editor.setValue(s.code);
        state.code = s.code;
        renderIo();
        markSample();
        save();
    }

    // ---------------------------------------------------------------- run

    function fixtureObject() {
        var text = fixtureEditor ? fixtureEditor.getValue() : (state.fixtureText || defaultFixtureText);
        try {
            var obj = JSON.parse(text);
            els.fixtureError.textContent = "";
            return obj;
        } catch (e) {
            els.fixtureError.textContent = "Mocks JSON is invalid (" + e.message + "). Using the default inventory for this run.";
            return JSON.parse(defaultFixtureText);
        }
    }

    // Names of the globals on a real 9.1.2 server (names only, engine-profiles/globals-9.1.2.txt).
    var vroGlobals = null;
    function loadVroGlobals() {
        fetchText("engine/globals-9.1.2.txt").then(function (t) {
            var set = {};
            t.split(/\r?\n/).forEach(function (n) { n = n.trim(); if (n) set[n] = 1; });
            vroGlobals = set;
        }).catch(function (e) { console.warn("9.1 global names not loaded:", e); });
    }
    var JS_GLOBALS = ("JSON Math Array Object String Number Boolean Date RegExp Error TypeError RangeError SyntaxError Function " +
        "Map Set WeakMap WeakSet Promise Symbol Proxy Reflect Intl BigInt XML XMLList Namespace QName java javax org com edu net " +
        "Packages JavaImporter JavaAdapter getClass globalThis console").split(" ");
    function namesOnly(texts, have) {
        var seen = {}, out = [];
        JS_GLOBALS.forEach(function (n) { seen[n] = 1; });
        have.forEach(function (n) { seen[n] = 1; });
        texts.forEach(function (t) {
            var re = /[A-Za-z_$][\w$]*/g, m;
            t = String(t || "");
            while ((m = re.exec(t))) {
                var id = m[0];
                if (seen[id] || !vroGlobals[id] || window.CbeApi.isCatalogClass(id)) continue;
                seen[id] = 1;
                out.push(id);
            }
        });
        return out;
    }

    // Syntax gate: marks syntax before a run. ES6+ that Rhino 1.9.1 parses gets a quiet note
    // (not ES5.1, so not portable to 8.x servers); the three forms Orchestrator rejects
    // (class, spread in a call, async) are errors with the server's message.
    var GATE_ES6 = [
        { re: /\blet\s+[A-Za-z_$\[{]/g, what: "let" },
        { re: /\bconst\s+[A-Za-z_$\[{]/g, what: "const" },
        { re: /=>/g, what: "Arrow function" },
        { re: /\bfor\s*\([^;)]*\s+of\s/g, what: "for...of" },
        { re: /\?\.(?!\d)/g, what: "Optional chaining (?.)" },
        { re: /\?\?/g, what: "Nullish coalescing (??)" },
        { re: /\*\*/g, what: "Exponentiation (**)" },
        { re: /\bfunction\s*\*/g, what: "Generator (function*)" }
    ];
    var GATE_HARD = [
        { re: /\bclass\s+[A-Za-z_$]/g, what: "class", msg: "SyntaxError: identifier is a reserved word: class" },
        { re: /\basync\s+(function\b|\(|[A-Za-z_$][\w$]*\s*=>)/g, what: "async", msg: "SyntaxError: missing ; before statement" }
    ];
    // Blanks out comments, strings and regex-free text inside template literals, keeping offsets.
    var templateStarts = [];
    function maskCode(src) {
        var out = src.split(""), i = 0, n = src.length;
        templateStarts = [];
        function blank(a, b) { for (var k = a; k < b; k++) if (out[k] !== "\n") out[k] = " "; }
        while (i < n) {
            var c = src[i], d = src[i + 1];
            if (c === "/" && d === "/") { var e = src.indexOf("\n", i); e = e < 0 ? n : e; blank(i, e); i = e; continue; }
            if (c === "/" && d === "*") { var e2 = src.indexOf("*/", i + 2); e2 = e2 < 0 ? n : e2 + 2; blank(i, e2); i = e2; continue; }
            if (c === "'" || c === '"' || c === "`") {
                if (c === "`") templateStarts.push(i);
                var j = i + 1;
                while (j < n && src[j] !== c) { if (src[j] === "\\") j++; j++; }
                blank(i + 1, Math.min(j, n));
                i = j + 1;
                continue;
            }
            i++;
        }
        return out.join("");
    }
    // Spread in a call: "..." directly inside "(" that belongs to a call, not a parameter list.
    function callSpreads(masked) {
        var hits = [], stack = [];
        for (var i = 0; i < masked.length; i++) {
            var c = masked[i];
            if (c === "(" || c === "[" || c === "{") {
                var kind = c;
                if (c === "(") {
                    var before = masked.substring(Math.max(0, i - 60), i);
                    var isCall = /[\w$\)\]]\s*$/.test(before) && !/\b(function(\s+[\w$]+)?|if|while|for|switch|catch|with|return|typeof)\s*$/.test(before);
                    kind = isCall ? "call" : "(";
                }
                stack.push(kind);
            } else if (c === ")" || c === "]" || c === "}") {
                stack.pop();
            } else if (c === "." && masked.substr(i, 3) === "..." && stack[stack.length - 1] === "call") {
                var prev = masked.substring(0, i).replace(/\s+$/, "");
                if (/[(,]$/.test(prev)) hits.push(i);
                i += 2;
            }
        }
        return hits;
    }
    var gateTimer = null;
    function syntaxGate() {
        if (!editor || !window.monaco) return;
        var model = editor.getModel();
        var src = model.getValue();
        var masked = maskCode(src);
        var marks = [];
        function mark(index, length, severity, message) {
            var a = model.getPositionAt(index), b = model.getPositionAt(index + length);
            marks.push({ startLineNumber: a.lineNumber, startColumn: a.column, endLineNumber: b.lineNumber, endColumn: b.column,
                severity: severity, message: message, source: "Orchestrator syntax" });
        }
        GATE_HARD.forEach(function (g) {
            var m; g.re.lastIndex = 0;
            while ((m = g.re.exec(masked))) mark(m.index, g.what.length, monaco.MarkerSeverity.Error, g.what + " fails on Orchestrator: " + g.msg);
        });
        callSpreads(masked).forEach(function (i) {
            mark(i, 3, monaco.MarkerSeverity.Error, "Spread in a function call fails on Orchestrator: SyntaxError: syntax error (array and object spread work)");
        });
        function es6(index, len, what) {
            mark(index, len, monaco.MarkerSeverity.Info, what + " is ES6+: runs on Orchestrator 9.1, but 8.x servers reject it. Plain ES5.1 keeps packages portable.");
        }
        GATE_ES6.forEach(function (g) {
            var m; g.re.lastIndex = 0;
            while ((m = g.re.exec(masked))) es6(m.index, Math.max(1, m[0].replace(/\s+$/, "").length), g.what);
        });
        templateStarts.forEach(function (i) { es6(i, 1, "Template literal"); });
        monaco.editor.setModelMarkers(model, "cbe-syntax", marks);
    }

    function buildRequest(engine) {
        var code = editor.getValue();
        var inputs = state.inputs.filter(function (i) { return i.name; });
        var texts = [code].concat(inputs.map(function (i) { return i.value; }));
        var stubGlobals = window.CbeApi.referencedClasses(texts);
        var lines = window.CbeApi.catalogFor(engine, stubGlobals);
        // 9.1: every plug-in type is a global on the server. Names the catalog has no data for
        // still exist as empty classes (typeof X === "function", new X() works).
        if (vroGlobals && profiles[engine].flags.indexOf("vroGlobals") !== -1) {
            var extra = namesOnly(texts, stubGlobals);
            if (extra.length) {
                stubGlobals = stubGlobals.concat(extra);
                lines = (lines ? lines + "\n" : "") + extra.map(function (n) { return n + "\t-1\t\t\t"; }).join("\n");
            }
        }
        return window.VroRequest.buildRequest({
            code: code,
            stubGlobals: stubGlobals,
            catalogLines: lines,
            javaAccess: (state.javaNative && !TEAVM) ? "native" : "none",
            mocks: mocksSource,
            fixture: fixtureObject(),
            profile: profiles[engine],
            mode: "action",
            inputs: inputs,
            timeoutMs: 15000
        });
    }

    function withTimeout(promise, ms, what) {
        return new Promise(function (resolve, reject) {
            var t = setTimeout(function () {
                reject(new Error(what + " did not respond within " + Math.round(ms / 1000) +
                    "s. Reload the page; if it keeps happening, open debug.html and send the result."));
            }, ms);
            promise.then(function (v) { clearTimeout(t); resolve(v); }, function (e) { clearTimeout(t); reject(e); });
        });
    }

    function callEngine(engine, request) {
        return withTimeout(launcher.run(engine, request), 90000, "The " + ENGINE_NAME[engine] + " engine").then(function (r) {
            if (typeof r === "string") return r;
            return r && typeof r.toString === "function" ? r.toString() : String(r);
        }).then(function (text) {
            try { return JSON.parse(text); }
            catch (e) { return { ok: false, logs: [], error: { name: "EngineError", message: "Unreadable engine response: " + text } }; }
        }, function (err) {
            window.CbeApi.forgetSent(engine);
            return { ok: false, logs: [], error: { name: "EngineError", message: String(err && err.message || err) } };
        });
    }

    function run(engines) {
        if (!launcher || !editor || running) return;
        running = true;
        refreshButtons();
        showTab("output");
        setRunState("busy", "Running");
        monaco.editor.setModelMarkers(editor.getModel(), "vro", []);

        var results = [];
        var chain = Promise.resolve();
        engines.forEach(function (engine) {
            chain = chain.then(function () {
                // CheerpJ runs one Java call at a time: say why a run waits for a background start.
                return ensureEngine(engine);
            }).then(function () {
                // The class list arrives just after Ready; a very quick first run waits for it.
                return window.CbeApi.prepare();
            }).then(function () {
                busy("Running on " + ENGINE_NAME[engine] + "…");
                var started = Date.now();
                return callEngine(engine, buildRequest(engine)).then(function (res) {
                    results.push({ engine: engine, res: res, started: started });
                });
            });
        });
        chain.then(function () {
            renderResults(results);
            markErrors(results);
            // Logs first, as in Orchestrator; Result / Inputs only when there is nothing to read in the log.
            var hasLog = results.some(function (r) { return !r.res.ok || (r.res.logs || []).length > 0; });
            showTab(hasLog ? "output" : "result");
            idle("ready", "Ready");
        }).catch(function (e) {
            idle("error", "Run failed: " + e);
        }).then(function () {
            running = false;
            refreshButtons();
            tellParent({ type: "cbe-done" });
            if (pendingRun) { pendingRun = false; run([state.version]); }
        });
    }

    els.runBtn.addEventListener("click", function () { run([state.version]); });

    // Embed mode: the host page keeps one runner and sends scripts to it, so the engine loads once.
    // Message: { type: "cbe-run", code: "...", inputs: [...], java: true|false } from the parent window only.
    function tellParent(msg) {
        if (link && link.embed === "1" && window.parent !== window) window.parent.postMessage(msg, "*");
    }
    window.addEventListener("message", function (e) {
        if (!link || link.embed !== "1" || e.source !== window.parent) return;
        var d = e.data || {};
        if (d.type !== "cbe-run" || typeof d.code !== "string") return;
        lastEmbedMsg = { type: d.type, code: d.code, inputs: d.inputs || [], java: d.java, title: d.title };
        applyEmbed(d);
    });
    var lastEmbedMsg = null;
    function applyEmbed(d) {
        if (typeof d.java === "boolean") { state.javaNative = d.java; paintJava(); }
        if (d.title) byId("linkNote").textContent = "Opened from a link: " + d.title;
        if (editor) editor.setValue(d.code);
        state.code = d.code;
        state.inputs = cleanInputs(d.inputs || []);
        renderIo();
        if (launcher && editor && !running && engineReady[LATEST]) run([state.version]);
        else pendingRun = true;
    }
    var pendingRun = false;
    // A script the guide sent just before a stall-retry reload (see onStall).
    (function () {
        var saved = null;
        try { saved = JSON.parse(sessionStorage.getItem("cbe.pendingEmbed") || "null"); sessionStorage.removeItem("cbe.pendingEmbed"); } catch (e) { saved = null; }
        if (saved && link && link.embed === "1") { lastEmbedMsg = saved; applyEmbed(saved); }
    })();

    // ------------------------------------------------------------ rendering

    function el(tag, cls, text) {
        var e = document.createElement(tag);
        if (cls) e.className = cls;
        if (text !== undefined) e.textContent = text;
        return e;
    }

    var LEVEL = { info: "INFO", warning: "WARNING", error: "ERROR", debug: "DEBUG" };

    // Orchestrator's log prefix: "2026-12-09 12:18:05.123 +05:30", in the viewer's time zone.
    function pad(n, w) { n = String(n); while (n.length < (w || 2)) n = "0" + n; return n; }
    function vroTimestamp(ms) {
        var d = new Date(ms);
        var off = -d.getTimezoneOffset();
        return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + " " +
            pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds()) + "." + pad(d.getMilliseconds(), 3) + " " +
            (off < 0 ? "-" : "+") + pad(Math.floor(Math.abs(off) / 60)) + ":" + pad(Math.abs(off) % 60);
    }

    function renderResults(results) {
        els.output.innerHTML = "";
        results.forEach(function (r) {
            var res = r.res;
            var col = el("div", "run-col");
            setRunState(res.ok ? "ok" : "fail", res.ok ? "Completed" : "Failed",
                (res.engineVersion || "") + (res.durationMs !== undefined ? " · " + res.durationMs + " ms" : ""));

            var log = el("div", "log");
            (res.logs || []).forEach(function (l) {
                var msg = String(l.msg);
                var server = msg.indexOf("[Server] ") === 0;
                var line = el("div", "log-line " + l.level + (server ? " server" : ""));
                line.dataset.level = l.level;
                var ts = el("span", "ts", vroTimestamp((r.started || Date.now()) + (l.t || 0)));
                ts.title = "+" + ((l.t || 0) / 1000).toFixed(3) + " s into the run";
                line.appendChild(ts);
                line.appendChild(document.createTextNode(" "));
                line.appendChild(el("span", "lvl", LEVEL[l.level] || l.level));
                line.appendChild(document.createTextNode(" "));
                var msgEl = el("span", "msg", server ? msg.substring(9) : msg);
                msgEl.dataset.text = msgEl.textContent;
                line.appendChild(msgEl);
                log.appendChild(line);
            });
            if (res.logsTruncated) log.appendChild(el("div", "log-line warning", "… log truncated after 5000 lines"));
            if (!(res.logs || []).length && res.ok) log.appendChild(el("div", "log-line note", "(no log output)"));

            if (!res.ok) {
                log.appendChild(errorBox(res.error || { name: "Error", message: "Unknown failure" }));
            }
            col.appendChild(log);
            els.output.appendChild(col);
        });
        applyLogFilter();
        renderResultTable(results);
    }

    // Orchestrator passes values between workflow elements serialized; some JS values can't make the trip.
    // The Result tab, like Orchestrator's "Result / Inputs": one row per value with its type.
    function renderResultTable(results) {
        var view = byId("resultView");
        view.innerHTML = "";
        var multi = results.length > 1;
        var grid = el("div", "cbe-grid");
        var table = el("table", "cbe-result");
        var head = el("tr");
        if (multi) head.appendChild(el("th", "", "Orchestrator"));
        ["Name", "Value", "Type", "Description"].forEach(function (h) { head.appendChild(el("th", "", h)); });
        var thead = el("thead");
        thead.appendChild(head);
        table.appendChild(thead);
        var body = el("tbody");
        var notes = [], count = 0;
        function row(engine, name, value, type, desc, cls) {
            var tr = el("tr", cls || "");
            if (multi) tr.appendChild(el("td", "eng", ENGINE_SHORT[engine] || engine));
            tr.appendChild(el("td", "name", name));
            var v = el("td", "val");
            v.appendChild(el("pre", "", value));
            tr.appendChild(v);
            tr.appendChild(el("td", "type", type));
            tr.appendChild(el("td", "desc", desc || ""));
            body.appendChild(tr);
            count++;
        }
        var inputs = state.inputs.filter(function (i) { return i.name; });
        results.forEach(function (r) {
            var res = r.res;
            if (!res.ok) {
                var e = res.error || {};
                row(r.engine, "Action Result", "Run failed: " + (e.name ? e.name + ": " : "") + (e.message || "unknown error"), "", "See Logs", "failed");
            } else if (res.resultType === "undefined") {
                row(r.engine, "Action Result", "(no return value)", "void", "", "none");
            } else {
                row(r.engine, "Action Result", res.result, res.resultType, "");
                var rn = serializationNote("the return value", res.resultType, true);
                if (rn) notes.push((multi ? ENGINE_SHORT[r.engine] + ": " : "") + rn);
            }
            var types = res.outputTypes || {};
            Object.keys(res.outputs || {}).forEach(function (k) {
                row(r.engine, k, res.outputs[k], types[k] || "", "Output");
                var n = serializationNote("output '" + k + "'", types[k], false);
                if (n) notes.push((multi ? ENGINE_SHORT[r.engine] + ": " : "") + n);
            });
            inputs.forEach(function (i) { row(r.engine, i.name, i.value, "input", "Input (JavaScript expression)"); });
        });
        table.appendChild(body);
        grid.appendChild(table);
        grid.appendChild(el("div", "cbe-grid-foot", count + (count === 1 ? " variable" : " variables")));
        view.appendChild(grid);
        notes.forEach(function (n) { view.appendChild(el("p", "cbe-result-note", n)); });
    }

    // Status pill next to the script name, like Orchestrator's "Completed".
    function setRunState(kind, text, detail) {
        var p = byId("runState");
        if (!kind) { p.hidden = true; return; }
        p.hidden = false;
        p.className = "cbe-state " + kind;
        p.textContent = text;
        p.title = detail || "";
    }

    function serializationNote(what, type, isAction) {
        if (type === "XML" || type === "XMLList") {
            return "In Orchestrator, " + what + " (E4X " + type + ") is not serialized between workflow elements. " +
                "Convert it with .toXMLString() first.";
        }
        if (type === "function") {
            return "In Orchestrator, " + what + " is a function and cannot be passed to another workflow element.";
        }
        return null;
    }

    function box(title, text) {
        var b = el("div", "result-box");
        b.appendChild(el("h5", "", title));
        b.appendChild(el("pre", "", text));
        return b;
    }

    // Formatted like Orchestrator: "TypeError: msg (Dynamic Script Module name : myAction#3)"
    function errorBox(e) {
        var b = el("div", "result-box err");
        b.appendChild(el("h5", "", e.name || "Error"));
        var pre = el("pre");
        var text = (e.name ? e.name + ": " : "") + e.message;
        if (e.source) text += " (" + e.source + "#" + e.line + ")";
        pre.appendChild(document.createTextNode(text));
        if (e.lineSource && e.lineSource.trim()) {
            pre.appendChild(el("div", "src", "\n" + e.line + " | " + e.lineSource.replace(/^\(function\([^)]*\)\{/, "")));
        }
        b.appendChild(pre);
        return b;
    }

    function markErrors(results) {
        var markers = [];
        results.forEach(function (r) {
            var e = r.res.error;
            if (!e || !e.line || e.line < 1) return;
            if (e.source && /^input:/.test(e.source)) return;
            var line = Math.min(e.line, editor.getModel().getLineCount());
            markers.push({
                severity: monaco.MarkerSeverity.Error,
                message: "[" + ENGINE_LABEL[r.engine] + "] " + e.name + ": " + e.message,
                startLineNumber: line, endLineNumber: line,
                startColumn: 1, endColumn: editor.getModel().getLineMaxColumn(line)
            });
        });
        monaco.editor.setModelMarkers(editor.getModel(), "vro", markers);
        if (markers.length) editor.revealLineInCenterIfOutsideViewport(markers[0].startLineNumber);
    }

    // ---------------------------------------------------------------- theme

    // Light by default, as in Orchestrator; the header button switches to the dark palette.
    var themeBtn = byId("themeBtn");
    var darkMode = false;
    try { darkMode = localStorage.getItem("cbe.theme2") === "dark"; } catch (e) { /* ignore */ }

    function isDark() { return darkMode; }

    // Editor text size: the - / + buttons and Ctrl+- / Ctrl+= / Ctrl+0 in the editor; remembered in this browser.
    var ZOOM_DEFAULT = 13, ZOOM_MIN = 10, ZOOM_MAX = 24;
    var editorZoom = ZOOM_DEFAULT;
    try { editorZoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, parseInt(localStorage.getItem("cbe.zoom"), 10) || ZOOM_DEFAULT)); } catch (e) { /* ignore */ }
    function setZoom(size) {
        editorZoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, size));
        byId("zoomReset").textContent = editorZoom + "px";
        byId("zoomOut").disabled = editorZoom <= ZOOM_MIN;
        byId("zoomIn").disabled = editorZoom >= ZOOM_MAX;
        var opts = { fontSize: editorZoom, lineHeight: Math.round(editorZoom * 1.4) };
        if (editor) editor.updateOptions(opts);
        if (fixtureEditor) fixtureEditor.updateOptions(opts);
        try { localStorage.setItem("cbe.zoom", String(editorZoom)); } catch (e) { /* ignore */ }
    }
    byId("zoomOut").addEventListener("click", function () { setZoom(editorZoom - 1); });
    byId("zoomIn").addEventListener("click", function () { setZoom(editorZoom + 1); });
    byId("zoomReset").addEventListener("click", function () { setZoom(ZOOM_DEFAULT); });
    setZoom(editorZoom);

    // Monaco themes matching the page palette (3.8.0): white or near-black page, purple accents.
    var monacoThemesReady = false;
    function monacoTheme() {
        if (window.monaco && !monacoThemesReady) {
            monacoThemesReady = true;
            monaco.editor.defineTheme("cbe-light", {
                base: "vs", inherit: true, rules: [],
                colors: {
                    "editor.background": "#ffffff",
                    "editorLineNumber.foreground": "#a19c90",
                    "editorLineNumber.activeForeground": "#5b3fa0",
                    "editor.lineHighlightBackground": "#f7f5fb",
                    "editor.lineHighlightBorder": "#00000000",
                    "editor.selectionBackground": "#ddd3f3",
                    "editorCursor.foreground": "#5b3fa0",
                    "editorIndentGuide.background1": "#ece9e1"
                }
            });
            monaco.editor.defineTheme("cbe-dark", {
                base: "vs-dark", inherit: true, rules: [],
                colors: {
                    "editor.background": "#18171c",
                    "editorLineNumber.foreground": "#5f5a6b",
                    "editorLineNumber.activeForeground": "#b7a1f0",
                    "editor.lineHighlightBackground": "#201e26",
                    "editor.lineHighlightBorder": "#00000000",
                    "editor.selectionBackground": "#3d3260",
                    "editorCursor.foreground": "#b7a1f0",
                    "editorIndentGuide.background1": "#2e2b36"
                }
            });
        }
        return isDark() ? "cbe-dark" : "cbe-light";
    }

    function setTheme(dark) {
        darkMode = dark;
        document.body.setAttribute("cds-theme", dark ? "dark" : "light");
        themeBtn.title = dark ? "Switch to light theme" : "Switch to dark theme";
        if (window.monaco) monaco.editor.setTheme(monacoTheme());
        try { localStorage.setItem("cbe.theme2", dark ? "dark" : "light"); } catch (e) { /* ignore */ }
    }
    themeBtn.addEventListener("click", function () { setTheme(!darkMode); });
    setTheme(darkMode);

    // ------------------------------------------------------------- info bar

    var BANNER_KEY = TEAVM ? "cbe.mainBannerHidden" : "cbe.javaBannerHidden";
    try { if (localStorage.getItem(BANNER_KEY) === "1") document.body.classList.add("cbe-banner-hidden"); }
    catch (e) { /* ignore */ }
    byId("bannerClose").addEventListener("click", function () {
        document.body.classList.add("cbe-banner-hidden");
        try { localStorage.setItem(BANNER_KEY, "1"); } catch (e) { /* ignore */ }
        if (editor) editor.layout();
    });

    // ------------------------------------------------------------- enlarge

    // Fills the window with the editor, run row and output; also asks the browser
    // for real full screen when allowed. Esc (or the button) goes back.
    var enlargeBtn = byId("enlargeBtn");
    function setEnlarged(on) {
        var isOn = document.body.classList.contains("cbe-fullscreen");
        if (on === isOn) return;
        document.body.classList.toggle("cbe-fullscreen", on);
        enlargeBtn.setAttribute("aria-pressed", String(on));
        enlargeBtn.title = on ? "Exit full screen (Esc)" : "Enlarge to full screen (Esc to exit)";
        enlargeBtn.querySelector(".lbl").textContent = on ? "Exit full screen" : "Enlarge";
        enlargeBtn.title = on ? "Exit full screen (Esc)" : "Enlarge to full screen (Esc to exit)";
        try {
            if (on && document.documentElement.requestFullscreen && !document.fullscreenElement) {
                document.documentElement.requestFullscreen().catch(function () { /* window-filling view still works */ });
            } else if (!on && document.fullscreenElement && document.exitFullscreen) {
                document.exitFullscreen().catch(function () { /* ignore */ });
            }
        } catch (e) { /* ignore */ }
        if (editor) { editor.layout(); editor.focus(); }
    }
    enlargeBtn.addEventListener("click", function () {
        setEnlarged(!document.body.classList.contains("cbe-fullscreen"));
    });
    // Leaving browser full screen with Esc also leaves the enlarged view.
    document.addEventListener("fullscreenchange", function () {
        if (!document.fullscreenElement) setEnlarged(false);
    });
    document.addEventListener("keydown", function (e) {
        if (e.key === "Escape" && document.body.classList.contains("cbe-fullscreen")) setEnlarged(false);
    });

    // ------------------------------------------------------------- splitter

    (function () {
        var splitter = byId("splitter"), panel = byId("panel"), dragging = false;
        splitter.addEventListener("pointerdown", function (e) {
            dragging = true;
            splitter.setPointerCapture(e.pointerId);
        });
        splitter.addEventListener("pointermove", function (e) {
            if (!dragging) return;
            var ws = document.querySelector(".cbe-editor").getBoundingClientRect();
            var h = Math.max(120, Math.min(ws.bottom - e.clientY, ws.height - 140));
            panel.style.flex = "0 0 " + h + "px";
            if (editor) editor.layout();
        });
        splitter.addEventListener("pointerup", function () { dragging = false; });
    })();

    // --------------------------------------------------------------- monaco

    // Everything else comes from the API catalog (api.js loads it per plug-in).
    var VRO_DTS = [
        "declare var java: any;",
        "declare var Packages: any;"
    ].join("\n");

    function initMonaco() {
        return new Promise(function (resolve) {
            require.config({ paths: { vs: "https://cdnjs.cloudflare.com/ajax/libs/monaco-editor/0.52.2/min/vs" } });
            require(["vs/editor/editor.main"], function () {
                // Rhino is the judge of syntax (E4X, for each, JS 1.7) — Monaco only colours.
                monaco.languages.typescript.javascriptDefaults.setDiagnosticsOptions({
                    noSemanticValidation: true, noSyntaxValidation: true
                });
                monaco.languages.typescript.javascriptDefaults.setCompilerOptions({
                    target: monaco.languages.typescript.ScriptTarget.ES2017, allowNonTsExtensions: true, noLib: false,
                    // Rhino has no DOM; leaving it out also keeps File, URL and Event to the Orchestrator classes.
                    lib: ["es2017"]
                });
                monaco.languages.typescript.javascriptDefaults.addExtraLib(VRO_DTS, "vro.d.ts");

                var initial = state.code;
                if (initial === null || initial === undefined) {
                    // First visit: load the default sample with its inputs.
                    var s = findSample(state.sample) || window.VRO_SAMPLES[0].items[0];
                    initial = s.code;
                    state.sample = s.id;
                    state.inputs = (s.inputs || []).map(function (x) { return { name: x.name, value: x.value }; });
                    renderIo();
                    markSample();
                }
                editor = monaco.editor.create(byId("editor"), {
                    value: initial,
                    language: "javascript",
                    theme: monacoTheme(),
                    automaticLayout: true,
                    // IBM Plex Mono (served from this site); size from the zoom buttons (default 13px).
                    fontFamily: "'IBM Plex Mono', ui-monospace, 'Cascadia Mono', Menlo, monospace",
                    fontSize: editorZoom,
                    lineHeight: Math.round(editorZoom * 1.4),
                    minimap: { enabled: false },
                    renderLineHighlight: "all",
                    scrollBeyondLastLine: false,
                    glyphMargin: true,
                    folding: true,
                    roundedSelection: false,
                    tabSize: 4
                });
                editor.onDidChangeModelContent(function () {
                    state.code = editor.getValue();
                    save();
                    clearTimeout(gateTimer);
                    gateTimer = setTimeout(syntaxGate, 400);
                });
                syntaxGate();
                editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, function () { run([state.version]); });
                editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Equal, function () { setZoom(editorZoom + 1); });
                editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Minus, function () { setZoom(editorZoom - 1); });
                editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Digit0, function () { setZoom(ZOOM_DEFAULT); });
                // F11-style toggle that works while typing in the editor.
                editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.KeyF, function () {
                    setEnlarged(!document.body.classList.contains("cbe-fullscreen"));
                });
                resolve();
            });
        });
    }

    function initFixtureEditor() {
        fixtureEditor = monaco.editor.create(byId("fixtureEditor"), {
            value: state.fixtureText || defaultFixtureText,
            language: "json",
            theme: monacoTheme(),
            automaticLayout: true,
            fontFamily: "'IBM Plex Mono', ui-monospace, 'Cascadia Mono', Menlo, monospace",
            fontSize: editorZoom,
            minimap: { enabled: false },
            scrollBeyondLastLine: false,
            tabSize: 2
        });
        fixtureEditor.onDidChangeModelContent(function () {
            var v = fixtureEditor.getValue();
            state.fixtureText = v === defaultFixtureText ? null : v;
            save();
        });
        byId("resetFixture").addEventListener("click", function () {
            fixtureEditor.setValue(defaultFixtureText);
            state.fixtureText = null;
            els.fixtureError.textContent = "";
            save();
        });
    }

    // ----------------------------------------------------------------- engine

    // Start-up watchdog (3.1.8). CheerpJ downloads the Java runtime from leaningtech.com; on a bad
    // network a download can stall and CheerpJ then waits forever. If a start-up step makes no
    // progress for 30 s, reload once (CheerpJ can only start once per page); if the second try
    // stalls too, stop and offer a Retry button.
    var STALL_MS = 30000;
    var JAVA_START_MS = 180000;
    var TRY_KEY = "cbe.bootTry";
    var PENDING_KEY = "cbe.pendingEmbed";
    function bootTries() {
        try { return Number(sessionStorage.getItem(TRY_KEY)) || 0; } catch (e) { return 0; }
    }
    function setBootTries(n) {
        try { if (n) sessionStorage.setItem(TRY_KEY, String(n)); else sessionStorage.removeItem(TRY_KEY); } catch (e) { /* blocked */ }
    }
    var stalled = false;
    function onStall() {
        if (stalled) return;
        stalled = true;
        if (bootTries() < 1) {
            setBootTries(bootTries() + 1);
            // A script the guide sent before the engine was ready survives the reload.
            if (pendingRun && lastEmbedMsg) {
                try { sessionStorage.setItem(PENDING_KEY, JSON.stringify(lastEmbedMsg)); } catch (e) { /* blocked */ }
            }
            idle("busy", "Java runtime download stalled, retrying…");
            tellParent({ type: "cbe-retry" });
            setTimeout(function () { location.reload(); }, 600);
            return;
        }
        setBootTries(0);
        idle("error", "The Java runtime didn't download from leaningtech.com in time (slow network?)");
        byId("engineRetry").hidden = false;
        tellParent({ type: "cbe-error", reason: "runtime-timeout" });
    }
    // Wraps one start-up step: if it takes longer than STALL_MS, treat start-up as stalled.
    // Time while the tab is in the background doesn't count: Chrome slows background tabs on purpose.
    // limitMs: how long this step may take (default STALL_MS). slowText: shown once STALL_MS has passed on a
    // longer step, so a slow but working download says so instead of looking stuck (3.9.1).
    function watched(promise, limitMs, slowText) {
        var t = null, s = null;
        var limit = limitMs || STALL_MS;
        function arm() {
            t = setTimeout(function () {
                if (document.hidden) arm();
                else onStall();
            }, limit);
        }
        arm();
        if (slowText && limit > STALL_MS) {
            s = setTimeout(function () { if (!stalled) busy(slowText); }, STALL_MS);
        }
        // Promise.resolve first: CheerpJ's own thenables (e.g. lib.vroconsole.Launcher) don't chain like real
        // promises, so calling their then() directly lost the value (3.3.1).
        return Promise.resolve(promise).then(function (v) { clearTimeout(t); clearTimeout(s); return v; },
            function (e) { clearTimeout(t); clearTimeout(s); throw e; });
    }
    byId("engineRetry").addEventListener("click", function () { location.reload(); });

    // TeaVM engine (main page): the same request/response JSON, run synchronously by the compiled engine.
    var NO_TEAVM = /"(java|javax|Packages|JavaImporter|JavaAdapter|XML|XMLList)" is not defined/;
    function teavmLauncher(mod) {
        return {
            setBaseDir: function () { return Promise.resolve(); },
            warm: function () { return Promise.resolve("ok"); },
            run: function (engine, request) {
                return new Promise(function (resolve) {
                    // Let the "Running" status paint before the engine takes the main thread.
                    setTimeout(function () {
                        var text = mod.run(request);
                        try {
                            var r = JSON.parse(text);
                            if (r.error && NO_TEAVM.test(r.error.message || "")) {
                                r.error.message += " (Java classes and E4X need the Java engine page: tick Java access to open this script there, or go to /" + JAVA_PAGE + ")";
                                text = JSON.stringify(r);
                            }
                        } catch (e) { /* engine text is passed on as it is */ }
                        resolve(text);
                    }, 20);
                });
            }
        };
    }
    function initTeavm() {
        var t0 = performance.now();
        busy("Loading the TeaVM engine…");
        return watched(import(TEAVM.url))
            .then(function (mod) {
                launcher = teavmLauncher(mod);
                return ensureEngine(LATEST);
            })
            .then(function () {
                setBootTries(0);
                idle("ready", "Ready (TeaVM engine, " + ((performance.now() - t0) / 1000).toFixed(1) + " s)");
                refreshButtons();
                loadVroGlobals();
                apiP.then(function () { window.CbeApi.prepare(); window.CbeApi.startTypes(); });
                editorP.then(function () {
                    if ((link && link.run === "1") || pendingRun || (sampleLink && sampleLink.run)) {
                        pendingRun = false;
                        if (sampleLink) sampleLink.run = false;
                        run([state.version]);
                    }
                    tellParent({ type: "cbe-ready" });
                });
            });
    }

    function initEngine() {
        if (TEAVM) return initTeavm();
        if (typeof cheerpjInit !== "function") {
            return Promise.reject(new Error("CheerpJ runtime could not be loaded (blocked network or ad blocker?)"));
        }
        // First visit downloads the Java runtime (cached afterwards), so show progress.
        busy("Starting Java runtime (first visit can take ~30s)…");
        // Java 11 runtime: Rhino 1.9.1 (Orchestrator 9.1) needs it.
        return watched(cheerpjInit({ status: "none", version: 11 }))
            // Starting Java downloads the Java class library from leaningtech.com; on a slow connection that
            // takes minutes while still progressing, so this step gets 3 minutes before it counts as stalled.
            .then(function () {
                return watched(cheerpjRunLibrary("/app/" + engineDir + "/launcher.jar"), JAVA_START_MS,
                    "Still downloading the Java runtime from leaningtech.com (slow connection)…");
            })
            .then(function (lib) { return watched(lib.vroconsole.Launcher); })
            .then(function (L) {
                launcher = L;
                return watched(L.setBaseDir("/app/" + engineDir));
            })
            .then(function () {
                return watched(ensureEngine(LATEST));
            })
            .then(function () {
                if (stalled) return;   // a reload is on its way
                setBootTries(0);
                idle("ready", "Ready");
                refreshButtons();
                // Loaded only now so they don't slow the Java runtime's start (3.1.7).
                loadVroGlobals();
                apiP.then(function () { window.CbeApi.prepare(); window.CbeApi.startTypes(); });
                editorP.then(function () {
                    if ((link && link.run === "1") || pendingRun || (sampleLink && sampleLink.run)) {
                        pendingRun = false;
                        if (sampleLink) sampleLink.run = false;
                        run([state.version]);
                    }
                    tellParent({ type: "cbe-ready" });
                });
            });
    }

    // ------------------------------------------------------------------ boot

    function fetchText(url) {
        return fetch(url, { cache: "no-cache" }).then(function (r) {
            if (!r.ok) throw new Error(url + ": HTTP " + r.status);
            return r.text();
        });
    }

    renderSidebar();
    renderIo();
    if (link) {
        var note = byId("linkNote");
        note.textContent = link.title ? "Opened from a link: " + link.title : "Opened from a link (not saved in this browser)";
        note.hidden = false;
    }

    // Start order matters: the Java runtime boots on the page's main thread, so it starts first and
    // the big catalog files wait until it is ready. The code editor loads alongside it.
    var apiP = window.CbeApi.load({ showApiTab: function () { showTab("api"); } }).catch(function (e) {
        // The API catalog is optional: without it the editor still runs scripts.
        console.warn("API catalog not loaded:", e);
    });
    var configP = Promise.all([
        fetchText("engine/vro-mocks.js"),
        fetchText("engine/profiles.json"),
        fetchText("engine/fixture.default.json"),
        fetchText("engine/engines.json")
    ]).then(function (texts) {
        engineDir = JSON.parse(texts[3]).dir;
        mocksSource = texts[0];
        profiles = JSON.parse(texts[1]);
        paintJava();
        if (TEAVM) {
            var jt = byId("javaToggle");
            jt.checked = false;
            byId("javaField").title = "This engine has no Java classes or E4X. Tick to open this script on the Java engine page (CheerpJ), which loads more slowly.";
        }
        defaultFixtureText = texts[2].replace(/\s+$/, "") + "\n";
    });
    var editorP = configP.then(function () { return initMonaco(); }).then(function () {
        initFixtureEditor();
        refreshButtons();
    });
    Promise.all([apiP, editorP]).then(function () {
        if (window.CbeApi.ready()) window.CbeApi.attachMonaco(monaco, editor);
    });
    Promise.all([configP.then(function () { return initEngine(); }), editorP]).catch(function (e) {
        console.error(e);
        idle("error", e.message || String(e));
    });
})();

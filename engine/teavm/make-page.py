#!/usr/bin/env python3
"""Generate public/index.html (the main editor, TeaVM engine) from public/cheerpj.html (the Java
engine page, CheerpJ), so both pages share the same editor. Run after changing cheerpj.html or
updating public/teavm/engine.js:
    python3 engine/teavm/make-page.py"""
import hashlib, pathlib, sys

root = pathlib.Path(__file__).resolve().parents[2] / "public"
html = (root / "cheerpj.html").read_text(encoding="utf-8")
engine = root / "teavm" / "engine.js"
ver = hashlib.sha256(engine.read_bytes()).hexdigest()[:12]

def rep(old, new):
    global html
    if html.count(old) != 1:
        sys.exit("make-page: expected exactly one %r in cheerpj.html" % old[:60])
    html = html.replace(old, new)

rep("<title>Cloudblogger Editor · Java engine (CheerpJ)</title>", "<title>Cloudblogger Editor</title>")
rep('content="Run VCF Orchestrator 9.1 JavaScript that uses Java classes or E4X on the real Rhino 1.9.1 engine, in a Java runtime in your browser (CheerpJ)."',
    'content="Run VCF Orchestrator 9.1 JavaScript on the real Rhino 1.9.1 engine in your browser, with mocked vRO APIs."')
rep('localStorage.getItem("cbe.javaBannerHidden")', 'localStorage.getItem("cbe.mainBannerHidden")')
rep('Java engine page: Rhino 1.9.1 in a full Java runtime (CheerpJ), for scripts that use Java classes (java.*, Packages, the Java access switch) or E4X. It takes longer to start. <a href="./">Main editor</a>',
    'VCF Orchestrator 9.1 code editor running the real Rhino 1.9.1 engine with simulated vRO classes for testing and learning. '
    'Scripts that use Java classes or E4X run on the <a href="cheerpj.html">Java engine page</a>.')
rep('    <script src="https://cjrtnc.leaningtech.com/4.3/loader.js"></script>\n', "")
rep('''                            <strong>1.9.1</strong>, compiled from the official release tag and executed in a
                            WebAssembly JVM (<a href="https://cheerpj.com" target="_blank" rel="noopener">CheerpJ</a>) inside your browser.''',
    '''                            <strong>1.9.1</strong>, compiled from the official release tag. On this page it is compiled to JavaScript with
                            <a href="https://teavm.org" target="_blank" rel="noopener">TeaVM</a> and runs in your browser
                            with no Java runtime. Scripts that use Java classes or E4X run on the <a href="cheerpj.html">Java engine page</a>,
                            which uses a WebAssembly JVM (<a href="https://cheerpj.com" target="_blank" rel="noopener">CheerpJ</a>).''')
rep('    <script src="app.js"></script>',
    '    <script>window.CBE_TEAVM = { url: "./teavm/engine.js?v=%s" };</script>\n    <script src="app.js"></script>' % ver)
rep("CheerpJ is used under its Community license; Rhino is MPL 2.0.",
    "This page uses TeaVM (Apache 2.0); the Java engine page uses CheerpJ under its Community license; Rhino is MPL 2.0.")
rep('<span class="txt">Loading Java runtime…</span>', '<span class="txt">Loading the engine…</span>')
rep('<input type="checkbox" id="javaToggle"> Java access', '<input type="checkbox" id="javaToggle"> Java access ↗')
# First visit to the main editor shows the landing page (3.10.0). Not for shared links (#code= / #sample=),
# the guide's embedded runner, ?editor, or anyone who has used the editor or seen the landing page before.
rep('    <meta charset="UTF-8">\n', '''    <meta charset="UTF-8">
    <script>
        (function () {
            try {
                var h = location.hash || "", q = location.search || "";
                if (/[?&]editor(=|&|$)/.test(q)) {
                    localStorage.setItem("cbe.landingSeen", "1");
                    history.replaceState(null, "", location.pathname + h);
                    return;
                }
                if (/(^|[#&])(code|sample)=/.test(h) || /embed=1/.test(h) || window.top !== window) return;
                if (localStorage.getItem("cbe.landingSeen") === "1" || localStorage.getItem("cbe.state.v3")) return;
                localStorage.setItem("cbe.landingSeen", "1");
                if (localStorage.getItem("cbe.landingSeen") === "1") location.replace("landing.html");
            } catch (e) { /* storage blocked: stay on the editor */ }
        })();
    </script>
''')
(root / "index.html").write_text(html, encoding="utf-8")
print("wrote public/index.html (engine %s)" % ver)

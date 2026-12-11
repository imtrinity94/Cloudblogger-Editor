#!/usr/bin/env python3
"""Generate public/teavm.html (the TeaVM engine demo) from public/index.html, so both pages share
the same editor. Run after changing index.html or updating public/teavm/engine.js:
    python3 engine/teavm/make-page.py"""
import hashlib, pathlib, sys

root = pathlib.Path(__file__).resolve().parents[2] / "public"
html = (root / "index.html").read_text(encoding="utf-8")
engine = root / "teavm" / "engine.js"
ver = hashlib.sha256(engine.read_bytes()).hexdigest()[:12]

def rep(old, new):
    global html
    if html.count(old) != 1:
        sys.exit("make-page: expected exactly one %r in index.html" % old[:60])
    html = html.replace(old, new)

rep("<title>Cloudblogger Editor</title>", "<title>Cloudblogger Editor · TeaVM demo</title>")
rep('content="Run VCF Orchestrator 9.1 JavaScript on the real Rhino 1.9.1 engine in your browser, with mocked vRO APIs."',
    'content="Experimental: Rhino 1.9.1 compiled to JavaScript with TeaVM and served from this site, without CheerpJ."')
rep('localStorage.getItem("cbe.bannerHidden")', 'localStorage.getItem("cbe.teavmBannerHidden")')
rep("VCF Orchestrator 9.1 code editor running the real Rhino 1.9.1 engine with simulated vRO classes for testing and learning.",
    'Experimental engine: Rhino 1.9.1 compiled to JavaScript with TeaVM, served from this site with no Java runtime to download. '
    'Java classes (java.*) and E4X are not available here. <a href="./">Back to the main editor</a>')
rep('    <script src="https://cjrtnc.leaningtech.com/4.3/loader.js"></script>\n', "")
rep('''compiled from the official release tag and executed in a
                            WebAssembly JVM (<a href="https://cheerpj.com" target="_blank" rel="noopener">CheerpJ</a>) inside your browser.''',
    '''compiled from the official release tag. On this demo page it is compiled to JavaScript with
                            <a href="https://teavm.org" target="_blank" rel="noopener">TeaVM</a> and runs in your browser
                            with no Java runtime; Java classes and E4X are not available here.''')
rep('    <script src="app.js"></script>',
    '    <script>window.CBE_TEAVM = { url: "./teavm/engine.js?v=%s" };</script>\n    <script src="app.js"></script>' % ver)
rep("CheerpJ is used under its Community license; Rhino is MPL 2.0.",
    "This page uses no CheerpJ; TeaVM's runtime is Apache 2.0 and Rhino is MPL 2.0.")
rep('<span class="txt">Loading Java runtime…</span>', '<span class="txt">Loading the TeaVM engine…</span>')
(root / "teavm.html").write_text(html, encoding="utf-8")
print("wrote public/teavm.html (engine %s)" % ver)

# Cloudblogger Editor

**A VCF Operations Orchestrator 9.1 script console that runs your JavaScript on the real Rhino 1.9.1 engine, in the browser.**

What it does exactly like a real server, what it only simulates and what it can't do: [About the editor](https://cloudblogger-editor.vercel.app/about.html).

| Orchestrator | Engine | Language level |
|---|---|---|
| VCF Operations Orchestrator 9.1 | Mozilla Rhino **1.9.1** | ES6 mode, engine settings read from a real 9.1.2 server |

Earlier versions emulated vRO with the browser's own JavaScript engine. That could never reproduce Rhino's behaviour (Java strings, `for each`, E4X, exactly which ES6+ syntax parses). The editor compiles the actual Rhino 1.9.1 release tag and runs it in your browser, with two engines:

- **Main editor** ([`/`](https://cloudblogger-editor.vercel.app/)): Rhino compiled to JavaScript with [TeaVM](https://teavm.org), served from this site. Ready in about a second. No Java classes or E4X.
- **Java engine page** ([`/cheerpj.html`](https://cloudblogger-editor.vercel.app/cheerpj.html)): Rhino as Java 11 bytecode in [CheerpJ](https://cheerpj.com), a WebAssembly JVM. Takes 30 seconds or more to start, but runs everything, including Java classes (`java.*`, the Java access switch, Java collections) and E4X. On the main editor, ticking **Java access ↗** opens the current script there.

The pages are fully static, so it hosts on Vercel and nothing is sent to a server. Versions up to 2.8.0 also ran 8.x (Rhino 1.7R4) and 9.0 (Rhino 1.7.15); 3.0.0 removed them.

- Landing page: [/landing.html](https://cloudblogger-editor.vercel.app/landing.html). Built-in samples open with `#sample=<id>` (add `&run=1` to run on open).

## What behaves like Orchestrator

- **Syntax and built-ins come from the real parser and runtime.** Arrow functions, `let`/`const`, template literals, `?.`, `??`, destructuring and array/object spread work; `class`, spread in a function call and `async` fail, with the server's messages. See the [measured feature matrix](docs/feature-matrix.md).
- **The 9.1 profile is checked against a real server.** All 58 language probes give the same result as Orchestrator 9.1.1 (build 25643527), and the test suite fails if that ever changes.
- **Scripts run like an action.** They are wrapped in a function, so `return` gives the return value, and the Inputs tab supplies the parameters.
- **Your own scripts.** "+ New script" starts a blank one and "Save current" keeps it under My scripts in your browser.
- **The engine copies a real 9.1.2 server** (build 25907470), read from inside the appliance:
  - language version 200, interpreted, debug info on, interpreter stack depth 1500, cancel check every 10,000 instructions;
  - Rhino features exactly as the server reports them: 3, 5, 6, 14, 16 and 20 on, everything else off (so no `Intl`);
  - **Java access** switch for `com.vmware.scripting.javascript.allow-native-object`: off (the server default) removes `java`, `Packages` and `JavaImporter` and only `java.util.*` loads; on keeps the Java globals and lets Java classes load, as on a server where the property is true;
  - wrapped Java objects hide `getClass()`, Java lists become JavaScript arrays, maps become `Properties`, `java.util.Properties` becomes an empty object;
  - a SafeJSON-style `JSON.stringify` fallback (circular references become `"[Circular Reference]"`, Java objects become `{ __javaClass, __toString }`), written from the observed behaviour;
  - `File`, `FileReader` and `FileWriter` follow the server's `js-io-rights.conf` rules (plus the writable temp directory measured on 9.1.1), with the server's error message;
  - no `console`, `Command.execute` disabled, and every plug-in type the server exposes exists as a global (names only where the API catalog has no data).
- **Syntax gate in the editor.** `class`, spread in a function call and `async` are marked as errors; other ES6+ syntax gets a quiet note, because 8.x servers would reject it (keep ES5.1 for portable packages).
- **Errors and line numbers come straight from Rhino.** They're labelled the way Orchestrator labels an action: `(Dynamic Script Module name : myAction#3)`.
- **Runaway loops are stopped** by Rhino's instruction observer after 15 s.
- **Serialization rules are flagged.** Returning an XML object or a function gets a note, because Orchestrator can't pass those between workflow elements.
- **vCenter plug-in array conversion is reproduced.** Assigning `[]` to `spec.deviceChange` and then writing `spec.deviceChange[0]` is silently lost, while building the array first works. See [the post](https://cloudblogger.co.in/2022/04/03/javascript-to-java-conversion-limitation-in-vro/).

## API catalog, explorer and autocomplete

The editor carries the scripting API of the core plug-in and 12 plug-ins from [modernvroapi.in](https://modernvroapi.in): **6,260 classes, 6,252 methods and 38,163 attributes** (vCenter, vAPI, REST, SQL, SSH, PowerShell, Active Directory, Aria Automation, VCF Automation, Infoblox, XML, Mail; AWS, F5 and Avi are not included yet).

- **API Explorer** (left, next to Scripts): plug-in → class tree, search across classes and members, and an **API** tab with constructors, attributes and methods, type links and *Insert* into the editor. Right-click a class name in the editor for *Open in API Explorer*.
- **Autocomplete, hover docs and signature help** come from generated TypeScript declarations. Small plug-ins load with the editor; vCenter, vAPI and Aria Automation load the first time a script names one of their classes.
- **Runtime stubs**: any catalog class without a hand-written mock (below) still works in a script. Constructors and static calls (`ActiveDirectory.search(...)`, `new SSHSession(...)`) work, attributes return a typed default, and every method call writes a `[stub] Class.method() → Type` debug line and returns a placeholder: `""`, `0`, `false`, `[]`, `null` for Any, a new `Properties`/`Date`, a finished `VcTask`, or a stub of the documented return type, so chains like `XMLManager.fromString(x).getDocumentElement()` keep going. Mock vCenter objects and hand-written classes keep their behaviour and only gain the members they lack. Stubs let a script run end to end; they do not produce real results.

The catalog is generated, not hand-edited:

```sh
npm run build:catalog -- ../modern-vroapi   # reads vro-doc-site/src/data/plugins/*.json
```

It writes `public/catalog/catalog.json` and a content-hashed `public/catalog/v-<hash>/` with per-plug-in details, `.d.ts` files and `stubs.txt`. The page sends the engine only the classes a script can reach (the names it uses plus every type reachable from them), once per engine.

## Mocked vRO APIs

Implemented in [`public/engine/vro-mocks.js`](public/engine/vro-mocks.js), which is plain ES5 loaded into Rhino before your script:

- **`System`**: the full o11n-core API — logging, `sleep`, `getModule`/`getAllModules`, `getContext`, `nextUUID`, dates (`formatDate`, `getDateFromFormat`, `getDate`), formatting (`formatNumber`, `formatDuration`, `formatBinaryValue`, `decimalToHex`/`hexToDecimal`), `compareVersionNumber`, path helpers, `getTempDirectory`/`createTempFile`, object helpers (`getObjectClassName`, `getObjectType`…), DNS helpers backed by the mock inventory, custom events. Outputs match a 9.1.1 server.
- **`Server`**: configuration and resource elements, `findForType`, `findAllForType`
- **`VcPlugin`** and VC objects:
  - VMs, hosts, clusters, datastores, networks
  - VM power operations, reconfigure, rename, snapshots, destroy
  - `VcTask`, plus `com.vmware.library.vc.basic/vim3WaitTaskEnd`
- **`RESTHost`, `RESTHostManager`, `RESTRequest`, `RESTResponse`**: canned responses from route rules
- **`URL`**: the real attributes and methods (`addPath`, `addParameter`, host/IP validation and escaping); `getContent`/`post` use the REST routes
- **`File`, `FileReader`, `FileWriter`, `ZipWriter`**: an in-memory file system that lasts for one run
- **`Properties`, `LockingSystem`, `ByteBuffer`, `MimeAttachment`, `Command`** (never executes anything)
- **Your own mocked actions**, called through `System.getModule("com.acme").myAction(...)`

Several core classes (System helpers, URL, File, ZipWriter, ByteBuffer, MimeAttachment, Command) started from [Stefan Schnell's VCF Automation emulator](https://github.com/StSchnell/Data-Center-Automation) (MIT, see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)). They were adapted to run without Java access inside the engine, limited to methods that exist in the real API, and changed to return what a real server returns.

All of this reads an editable JSON inventory: the **Mocks** tab, defaulting to [`fixture.default.json`](public/engine/fixture.default.json). Nothing connects to real infrastructure.

## Run locally

```sh
npm run dev          # serves public/ on http://localhost:8080
```

or `docker build -t cloudblogger-editor . && docker run -p 8080:80 cloudblogger-editor`.

The server must support HTTP Range requests, because CheerpJ loads the jars in chunks. `serve`, nginx and Vercel all do; `python -m http.server` does not.

## Deploy to Vercel

Import the repo. `vercel.json` sets `public/` as the output directory with no build step. The prebuilt jars in `public/engines/v-<hash>/` are committed; the folder name is a hash of their contents, so a changed jar always gets a new URL.

## Rebuilding the engines

```sh
npm run build:engine   # needs git + JDK 11+; clones the Rhino 1.9.1 tag and compiles it to Java 11
npm test               # 130 tests on a desktop JVM (same jars as the browser), incl. real 9.1.1 outputs
npm run matrix         # regenerates docs/feature-matrix.md
```

Layout:

```
engine/java/vroconsole/Runner.java     the Orchestrator rules around Rhino (shutter, wrapping, timeouts)
engine/launcher/vroconsole/Launcher.java  loads the engine in its own class loader
public/engines/v-<hash>/*.jar          rhino-1.9.1, runner-91x, launcher
public/engine/                         mocks, default inventory, 9.1 profile, 9.1.2 global names, request builder
engine/catalog/build-catalog.js        builds public/catalog/ from the modern-vroapi data
public/catalog/                        API catalog: index, per-plug-in details, .d.ts, stubs.txt
public/cheerpj.html, app.js, api.js    the console UI (Monaco editor, API Explorer), Java engine page
public/index.html                      main page, generated from cheerpj.html by engine/teavm/make-page.py
```

Version settings (language level, Rhino feature flags) live in [`public/engine/profiles.json`](public/engine/profiles.json). Add a profile there plus a `runner-<id>.jar` to support another Orchestrator release (e.g. 9.2).

## TeaVM engine (main editor)

The main page runs Rhino 1.9.1 and the runner compiled to JavaScript with [TeaVM](https://teavm.org)
(Apache 2.0). It is served entirely from this site, so there is no Java runtime to download and it
starts in about a second. The old `/teavm.html` address redirects to `/`. It passes 123 of the 130 tests and 56 of the 58 checks against a real
9.1.1 server; the gaps are **Java classes** (`java.*`, the Java access switch, Java collections) and
**E4X**, which need parts of Java that TeaVM does not have.

- Build: the **TeaVM engine build** workflow (`.github/workflows/teavm-build.yml`) compiles it on
  GitHub and pushes `engine.js` and the build log to the `teavm-build` branch. Patches applied to
  Rhino for TeaVM are in `engine/teavm/patch.py`; stand-in classes are in `engine/teavm/src`.
- Update the site: copy `engine.js` from the `teavm-build` branch to `public/teavm/engine.js`, then
  run `python3 engine/teavm/make-page.py` to regenerate `public/index.html` from `cheerpj.html`.
  Edit `cheerpj.html`, never `index.html`, and run the script after each change.
- Test: `CBE_TEAVM=public/teavm/engine.js npm test` runs the normal test suite on the TeaVM engine.

## Changelog

See [CHANGELOG.md](CHANGELOG.md).

## Limits

- Only the vCenter, REST and core classes listed above are simulated with data; other plug-in classes are stubs that return placeholders. Polyglot (Python, Node.js, PowerShell) actions aren't supported.
- Mocked objects cover common properties and methods, not the full vSphere API.
- On the Java engine page, the first visit downloads the CheerpJ Java 11 runtime and about 4 MB of engine jars, which takes around 30-40 seconds. The first run on each engine takes a few seconds while it warms up; later runs take under a second.

## Licences

- This project: MIT.
- Rhino: MPL 2.0. The jars are compiled unmodified from [mozilla/rhino](https://github.com/mozilla/rhino) tags `Rhino1_7R4_RELEASE`, `Rhino1_7_15_Release` and `Rhino1_9_1_Release` (core and E4X modules).
- Parts of the mock library are adapted from Stefan Schnell's emulator, MIT: see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
- The API catalog is generated from [modern-vroapi](https://github.com/imtrinity94/modern-vroapi) data, MIT.
- TeaVM's class library (in `public/teavm/engine.js`): Apache 2.0.
- On the Java engine page, CheerpJ is loaded from Leaning Technologies' CDN under its [Community licence](https://cheerpj.com/licensing/) (free for personal and open-source projects).
- Not affiliated with Broadcom or VMware.

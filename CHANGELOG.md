# Changelog

All notable changes to Cloudblogger Editor. Newest first.

## 3.11.2 — 2026-12-13

### Removed
- The lone "Script" tab above the code editor. It never switched anything; the code card now sits right under the title row.

## 3.11.1 — 2026-12-13

### Fixed
- Embedded runner (VCF Orchestrator Guide) and other widths under 860px: the title row wraps onto two lines again without sliding under the Script tab, so Run is visible and clickable. The segmented tab strip no longer shrinks into a scroll box with arrows.

## 3.11.0 — 2026-12-13

### Added
- 15 new samples in three Library groups: virtual machines (power cycle, bulk start, snapshot-change-rollback, keep newest N snapshots, deploy from template with customization, safe decommission); clusters, hosts and storage (cluster health, host maintenance mode with DRS, least-loaded host, datastore free-space alert, where a VM lives); folders, pools and networks (folder tree, create a folder path, pool usage, VMs on a port group).
- About 35 built-in Library actions mocked under their real module, name, inputs and return type: `com.vmware.library.vc.vm`, `.vm.power`, `.vm.snapshot`, `.host`, `.cluster`, `.datastore`, `.folder`, `.network` and `.resourcePool`. The bodies are this console's own.
- Richer vCenter inventory: a second cluster with DRS off, two more hosts, a nearly full datastore, a DMZ port group, four more VMs, VM folders and resource pools. Clusters, hosts, pools, folders, datastores and networks now list their VMs, and clusters have DRS / HA settings and a summary.
- vCenter behaviour: snapshots form a tree (new ones are children of the current snapshot, remove with or without children, revert restores hardware and power state), `cloneVM_Task` (a template needs a pool), `migrateVM_Task`, `relocateVM_Task`, host maintenance mode (evacuates with fully automated DRS, refuses otherwise), folder create / move / destroy, `markAsTemplate`, and `destroy_Task` refuses a running VM.
- `VcPlugin.getAllResourcePools`, `getAllVmFolders`, `getAllHostFolders`, `getAllVirtualMachineSnapshots` and `vimHosts`.

### Changed
- Header like VCFA Ledger and vRO Peekage: borderless 42px icon buttons (GitHub, sun / moon theme), pill page links with an icon and label (Examples, About), and an outlined pill for the page's one action. The Result / Logs / Mocks tabs are a segmented pill with a raised active tab.

### Fixed
- `Properties` now matches a 9.1.1 server: `keys` is an array property (`p.keys()` throws), and `values`, `size`, `containsKey`, `isEmpty` and `clear` don't exist.

## 3.10.0 — 2026-12-13

### Added
- Landing page (`landing.html`): what the editor is, what it does, six runnable examples, the VCF Orchestrator Guide's runnable samples and blog posts paired with samples. First-time visitors to `/` see it once; shared links, embeds, `?editor` and returning users go straight to the editor.
- Short sample links: `#sample=<id>` opens a built-in sample, `&run=1` also runs it once the engine is ready.
- Test: every built-in sample must parse on Orchestrator 9.1.

### Changed
- Removed the "Orchestrator script runner" subtitle from the top bar.
- About page: "Open the editor" goes to `./?editor`, the logo goes to the landing page.

### Fixed
- The "Modern JavaScript on 9.1" sample used `const` destructuring in `for…of`, which is a syntax error on a real 9.1 server; it now uses `let`.
- A partial saved state in browser storage no longer stops the editor from starting.

## 3.9.1 — 2026-12-13

### Fixed
- **Java engine page failed on slow connections.** Starting Java downloads the Java class library from leaningtech.com; at about 165 KB/s that takes well over 30 seconds while still progressing, and the 3.1.8 watchdog treated it as a stall, reloaded mid-download and then gave up. That step now gets 3 minutes; after 30 seconds the status says "Still downloading the Java runtime from leaningtech.com (slow connection)…" instead of restarting. The other start-up steps keep the 30-second limit.
- About page: the top bar is 58px high with proper spacing, as in the editor (it had collapsed to about 34px).

## 3.9.0 — 2026-12-13

### Added
- **About page, `about.html`:** what the editor does exactly like a real VCF Operations Orchestrator 9.1 server (the language, action-style runs, the server's engine settings, errors and logs, known gotchas), what it only simulates (vCenter/REST/core mocks, stubs for other plug-in classes, sample configuration elements, in-memory files, mocked actions, timing) and what it can't do (real systems, workflows, polyglot actions, your server's content, Java/E4X on the main editor, AWS/F5/Avi, 8.x). It also compares the two engines and lists what the editor is good for and not for. Same house style, light and dark.
- A round **?** button in the header and a link at the top of the About tab open it. Hidden in the guide's embedded runner.

### Fixed
- Phone header: the name and the round buttons keep their size and the status pill shortens instead, so the name is no longer squeezed out.

## 3.8.1 — 2026-12-13

### Changed
- **Brand line matches VCFA Ledger and vRO Peekage exactly:** 18px IBM Plex Sans, **Cloudblogger** in weight 800 and *Editor* in weight 500 (letter-spacing −0.18px), then the version as plain 12px text at 60% opacity on the bottom line, in place of the version chip.
- **New logo in the shared ink-and-amber style:** a code window in the brand ink (`#172033`, light `#e8edf5` in dark mode) with an amber (`#f2a60d`) `>` prompt and faint code lines, 30px like the other tools' marks. The purple accent stays for the rest of the editor.

## 3.8.0 — 2026-12-13

### Changed
- **New look, shared with VCFA Ledger and vRO Peekage.** The editor now uses the same house style as your other tools, with **purple** as its colour (Ledger is green, Peekage orange):
  - Warm "paper" background, white cards with 12px corners, a warm 1px border and a soft shadow.
  - **IBM Plex Sans** for the interface and **IBM Plex Mono** for code and the log (SIL Open Font License 1.1, served from this site), replacing Inter and JetBrains Mono.
  - A light top bar: a purple `</>` logo mark, the name, a version chip, and the status and theme toggle as round pills.
  - Sentence-case pill buttons with icons (**Run**, **Inputs**, **Enlarge**), pill tabs with the active one filled in purple, bordered rounded fields and selects, and soft chips for the run state.
  - The left script list marks the open script with a lilac row and a purple edge bar.
  - The code editor gets matching light and dark themes, and the log is a cool dark console in both themes.
- Plainer labels: **Runtime** (was Runtime Environment), the **Result** tab (was Result / Inputs) and **Add input** (was Add new input). The document icon before the script name is gone.
- On small screens the title row wraps, so the run state is no longer cut off.

### Removed
- The Inter and JetBrains Mono font files; `THIRD_PARTY_NOTICES.md` now lists IBM Plex.

## 3.7.0 — 2026-12-13

### Changed
- **New fonts.** The interface uses **Inter** instead of Metropolis (Clarity's typeface), and the code editor and log use **JetBrains Mono** instead of Consolas. Both are open source (SIL Open Font License 1.1) and are served from this site (`public/fonts/`, about 115 KB in all). The log text is 13px, since JetBrains Mono is a little wider.
- The engine diagnostics page (`debug.html`) uses the new colours and a system monospace font.

### Removed
- The Metropolis font files and their notice; `THIRD_PARTY_NOTICES.md` now lists Inter and JetBrains Mono.

## 3.6.0 — 2026-12-13

### Changed
- **New colour theme, "stone and emerald",** to give the editor its own look instead of the Clarity / Orchestrator palette: warm stone greys in place of cool blue-greys, an emerald accent in place of Clarity blue, a charcoal header in place of navy, and an emerald logo ring. Dark mode follows the same scheme. All text and accent pairs meet the 4.5:1 contrast minimum.
- **Log viewer colours** are now the editor's own: a warm near-black background, light text, blue INFO, grey DEBUG, amber WARNING, red ERROR and lavender for `Server.*` events.
- All colours are now theme tokens in `styles.css`; no hard-coded colours are left in the components.

## 3.5.0 — 2026-12-11

### Changed
- The side pane has two tabs, **API Explorer** and **Inputs**, in place of the two stacked sections (API Explorer and Properties). Each tab uses the full height of the pane, so the inputs are no longer squeezed. The Inputs tab shows the count, e.g. *Inputs (2)*. The pane remembers the last tab. The title-bar **Inputs** button opens the Inputs tab, and the API tab's links open API Explorer.

## 3.4.1 — 2026-12-11

### Fixed
- Side pane: with API Explorer collapsed, Properties now uses the whole pane instead of stopping at 45% of its height and scrolling inside a small box.

## 3.4.0 — 2026-12-11

### Added
- **Inputs button** in the title bar, next to Run, for scripts that take inputs (shown as *Inputs (n)*). The inputs live in the side pane, which is often hidden, so the button shakes until it is clicked once for that set of inputs. Clicking it opens the side pane at Properties and puts the cursor in the first value. On small screens, where the side pane is normally not shown, it opens over the editor until hidden again. The API Explorer side pane itself is unchanged. With reduced motion turned on, the button pulses instead of shaking.

### Fixed
- Small screens: the page can no longer scroll sideways when the header is a little wider than the screen.

## 3.3.2 — 2026-12-11

### Changed
- The info bar at the top is hidden on small screens (860 px wide or less).
- In the guide's runner (embed mode) the info bar and the other page chrome are hidden before the first paint, so they no longer flash while the page loads.

## 3.3.1 — 2026-12-11

### Fixed
- Java engine page (CheerpJ): start-up failed with "Cannot read properties of undefined (reading 'setBaseDir')". The current CheerpJ 4.3 runtime from leaningtech.com returns its own promise-like objects whose `then()` doesn't chain, so the start-up watchdog lost the Launcher class. The watchdog now wraps every step in a real Promise. The 3.2.1 page failed the same way, so this came from the runtime, not from the page move.

## 3.3.0 — 2026-12-11

### Changed
- The TeaVM engine is now the main editor at `/`: ready in about a second, served from this site, nothing from leaningtech.com.
- The CheerpJ editor moved to its own page, `/cheerpj.html` (the Java engine page), for scripts that use Java classes (`java.*`, `Packages`, the Java access switch, Java collections) or E4X.
- On the main editor, ticking **Java access ↗** opens the current script and inputs on the Java engine page in a new tab. A script that fails because Java classes or E4X are missing says where to run it.
- The old `/teavm.html` address redirects to `/`.
- `engine/teavm/make-page.py` now generates `index.html` from `cheerpj.html`. Each page has its own "hide info bar" setting.
- Embed mode (used by the VCF Orchestrator Guide) works on both pages; a host page picks the page for each sample.

## 3.2.1 — 2026-12-11

### Fixed
- TeaVM demo page: the footer and the first status line no longer mention CheerpJ or the Java runtime.
- The `teavm-build` branch (TeaVM build output) no longer triggers Vercel preview deployments.

## 3.2.0 — 2026-12-11

### Added
- Experimental demo page, `teavm.html`: the same editor running Rhino 1.9.1 compiled to JavaScript with TeaVM (Apache 2.0) instead of CheerpJ. Everything is served from this site, so there is no Java runtime to download from leaningtech.com, and it is ready in about a second. It passes 123 of 130 tests and 56 of 58 checks against a real 9.1.1 server. Not available there: Java classes (`java.*`, the Java access switch, Java collections) and E4X; scripts that use them get a clear message. The main editor is unchanged and still runs on CheerpJ.
- TeaVM build on GitHub Actions (`.github/workflows/teavm-build.yml`), build-time Rhino patches (`engine/teavm/patch.py`), and `CBE_TEAVM=<engine.js> npm test` to run the test suite on the TeaVM engine.

## 3.1.8 — 2026-12-10

### Added
- Start-up watchdog for slow Java runtime downloads. CheerpJ loads the Java runtime from leaningtech.com, and on a bad network a download can stall and CheerpJ waits forever (the status counter kept climbing). Now, if a start-up step makes no progress for 30 seconds, the page reloads once by itself ("Java runtime download stalled, retrying…"). If the second try stalls too, the status shows an error and a **Retry** button. Time while the tab is in the background doesn't count, because Chrome slows background tabs on purpose.
- Embed mode: a script the host page sent before the engine was ready survives the automatic reload and runs once the engine is ready. The runner tells the host page `{ type: "cbe-retry" }` when it reloads and `{ type: "cbe-error", reason: "runtime-timeout" }` when it gives up, so a host such as the guide can switch to a fallback.

## 3.1.7 — 2026-12-09

### Fixed
- Faster engine start. The Java runtime now starts as soon as its four small config files arrive, instead of waiting for the code editor and the API catalog. The class list (1.4 MB), the code-completion types (about 4 MB with vCenter) and the server's global names now load once the engine is ready, so they no longer slow the Java runtime's boot. A run started in the first moment after "Ready" waits briefly for the class list.

## 3.1.6 — 2026-12-09

### Fixed
- No more flash on load: the saved theme, the closed info bar and the side pane state are applied before the page first paints (the blue info bar used to show for a moment after a refresh).

## 3.1.5 — 2026-12-09

### Changed
- The side pane (API Explorer and Properties) starts **hidden**; click the "API Explorer" rail on the right to open it. Your choice is still remembered.

## 3.1.4 — 2026-12-09

### Added
- **Hide and widen buttons** at the top right of the side pane (API Explorer and Properties).
  - **Hide** gives the editor the full width and leaves a slim "API Explorer" rail on the right to bring the pane back.
  - **Widen** takes the pane from 340px to 560px, for long class and member names.
  - Both settings are remembered in your browser.
  - "Open in API Explorer" from the editor's right-click menu shows the pane again if it is hidden.

## 3.1.3 — 2026-12-09

### Changed
- After a run the panel opens **Logs**, as in Orchestrator; it opens **Result / Inputs** only when the run wrote nothing to the log.
- The script area and the bottom panel are Clarity cards: 1px border, slightly rounded corners and a soft shadow, separated from their tabs.

## 3.1.2 — 2026-12-09

### Added
- **Text size buttons** for the code editor (− / size / +) at the right of the Runtime Environment row, also on Ctrl+- / Ctrl+= / Ctrl+0 inside the editor. Range 10–24px, remembered in your browser; the Mocks editor follows the same size.

### Changed
- The editor's default text size is 13px (was Orchestrator's 12px), with line height scaled to match.

## 3.1.1 — 2026-12-09

### Fixed
- **Fonts now match Orchestrator.** 3.1.0 used a different Metropolis build (Fontsource) that renders wider and harsher on Windows. The editor now loads the Metropolis faces Clarity itself ships (from `@clr/ui`, MIT), the same 200/400/500/600 set the Orchestrator 9.1 UI loads, and no longer asks for a 700 weight that the browser had to fake.

## 3.1.0 — 2026-12-09

### Changed
- **The editor now looks like the Orchestrator 9.1 action editor.** Fonts, sizes and colours were read from a live 9.1.2 UI, and it is light by default, as in Orchestrator.
- **Type:** Metropolis, self-hosted, replaces the mixed fonts, including the odd "Rhino 1.9.1" label in the run row.
- **Header and title row:**
  - A dark VCF-style header.
  - The script name as the page title, with **RUN** and **ENLARGE** as link buttons and a *Completed* / *Failed* status pill beside them, as in Orchestrator.
  - A **Script** tab with Orchestrator's underline tabs.
- **Script area:** a *Runtime Environment* row (JavaScript, Rhino 1.9.1) with the Java access switch, and the editor in Orchestrator's 12px Consolas.
- **Right-hand pane:**
  - **API Explorer** (filter + plug-in tree) moved there from the left list.
  - **Properties** holds the **Inputs** (with an *Add new input* button); the separate Inputs tab is gone.
- **Bottom tabs:**
  - **Result / Inputs** is a data grid (Name, Value, Type, Description) with a variable count, and lists the inputs used.
  - **Logs** has Orchestrator's toolbar: search with highlighting, a *Severity* filter, and *Server* / *System* source toggles, which replace the "debug lines" checkbox. Log text uses `monospace` 14px on the dark log background, as on the server.
- Buttons, inputs, selects and the left script list use the 9.1 sizes: 32px uppercase buttons with 1px letter spacing, underlined inputs and 13px labels.

### Removed
- The external Clarity stylesheets from unpkg. The page now carries its own styles, so nothing outside overrides them.

## 3.0.0 — 2026-12-09

### Removed
- **The 8.x (Rhino 1.7R4) and 9.0 (Rhino 1.7.15) engines.** The editor now runs Orchestrator 9.1 on Rhino 1.9.1 only. This removed:
  - their jars and profiles;
  - the version picker;
  - "Run on all" and Ctrl+Shift+Enter;
  - background loading of older engines;
  - the per-sample version pickers in the guide demo.
- Links and embedding pages that pass `v=8x`, `9x` or `all` still work; the version is ignored.

### Changed
- Samples that compared versions now describe 9.1 behaviour. "java.util and the class shutter" shows the Java access switch.
- The syntax gate keeps a quiet note on ES6+ syntax: it runs on 9.1, but 8.x servers would reject it.
- `engine/build.sh` builds Rhino 1.9.1 only.
- The test suite runs on 9.1 only (130 tests), and the feature matrix compares the editor with the real 9.1.1 server.

## 2.8.0 — 2026-12-09

### Changed
- **The 9.1 profile copies a real Orchestrator 9.1.2 engine** (build 25907470), read from inside the appliance instead of inferred:
  - interpreter stack depth 1500 (was 2000) and a cancel check every 10,000 instructions (was 5,000);
  - every Rhino feature pinned to the server's value: 3, 5, 6, 14, 16 and 20 on, all others off.
- `File`, `FileReader` and `FileWriter` on 9.1 follow the server's `js-io-rights.conf`. Examples:
  - `/var/run/vco` is read/write; `/etc/vco`, `/usr/lib/vco` and `/var/log/vco` are read-only; the security folders are hidden; everything else is denied.
  - The temp directory stays writable, as measured on 9.1.1.

### Added
- **Java access switch** (9.1), for `allow-native-object`:
  - Off is the server default: `java`, `Packages` and `JavaImporter` are removed, and only `java.util.*` loads.
  - On keeps the Java globals and lets Java classes load.
  - The two samples that use Java classes switch it on.
  - Embedding pages can pass `java: true|false`; links can add `&java=1`.
- On 9.1, wrapped Java objects hide `getClass()`, and `java.util.Properties` (e.g. `System.getProperties()`) becomes an empty object.
- **SafeJSON fallback** on 9.1: `JSON.stringify` no longer throws on circular references (`"[Circular Reference]"`) or Java objects, and keeps `JSON.__original`. It is written from the observed behaviour; no Broadcom code is included.
- **Plug-in globals on 9.1:** every global name a 9.1.2 server exposes (6,419 names, names only) exists in scripts. Names the API catalog has no data for are empty classes.
- **Syntax gate:**
  - `class`, spread in a function call and `async` are marked as errors with the server's own message, because every version rejects them.
  - Other ES6+ syntax is a warning on 8.x and a quiet note on 9.x.
- Sample "9.1.2 engine rules".

## 2.7.1 — 2026-12-09

### Fixed
- **Run works as soon as the page says Ready.** In 2.6.2 the older engines started in Java straight after 9.1, and because CheerpJ runs one Java call at a time, a run waited until 9.0 and 8.x had finished starting. Now their jars download in the background over the network only (this never blocks a run), and each older engine starts in Java only once the page has been idle for a few seconds. If a run does arrive during such a start, the status line says it is finishing that start first.

## 2.7.0 — 2026-12-09

### Added
- **Result tab**, laid out like Orchestrator's "Result / Inputs": a Name / Value / Type table with the **Action Result** and any outputs. With "Run on all" each version gets its own rows. A failed run shows its error there and points to Logs.

### Changed
- The return value and outputs no longer appear in the log; the **Output** tab is now called **Logs**, as in Orchestrator, and keeps log lines and errors only.
- After a run the panel opens **Result** when every run succeeded and **Logs** when one failed. Serialization notes (E4X XML, functions) appear under the Result table.

## 2.6.2 — 2026-12-09

### Changed
- **Only the latest engine loads at start:** the page starts Rhino 1.9.1 (Orchestrator 9.1) whatever version was picked last, and is ready as soon as it has.
- **Older engines load in the background** right after, 9.0 then 8.x, so switching version usually doesn't wait. A run always goes first: background loading pauses while a script runs, and running on an engine that is still loading waits for it. Embedded runners (the guide demo) still load an older engine only when it's picked.

## 2.6.1 — 2026-12-09

### Changed
- **Log colours match Orchestrator's run log:** dark `#0f171c` background in both themes, grey timestamps, `INFO` blue, `DEBUG` teal, `WARNING` yellow and `ERROR` red (both bold), `System.*` messages light blue and `Server.*` events purple. Columns are separated by single spaces, so copied lines read like the server's.
- `Server.log`, `Server.warn` and `Server.error` show their second argument in brackets after the message, as the run log does.

## 2.6.0 — 2026-12-09

### Added
- **Inputs from a link or the host page:** `&in=<base64url JSON>` in a link, or `inputs` in a `cbe-run` message, sets the script's inputs as `[{ "name": "vmName", "value": "\"web-01\"" }]` (each value a JavaScript expression, as in the Inputs tab).
- `guide-demo.html`: three vCenter samples on the mock inventory, from the VCF Orchestrator Guide: `describeVcenters` and `findVmByName` (recipe 8.1, with an editable `vmName` input) and `countPoweredOnVms` (recipe 6.1).

### Fixed
- The mock vCenter's `about` object now has `apiVersion` (for example `9.0.0.0`); it was `undefined`.

## 2.5.2 — 2026-12-09

### Removed
- The "Open full editor" link in embed mode's header. Pages that embed the runner link to the editor from their own code blocks instead.

## 2.5.1 — 2026-12-09

### Changed
- **Output looks like Orchestrator's log viewer:** black in both light and dark mode, light text, yellow warnings and red errors.
- **Log lines carry Orchestrator's date prefix**, e.g. `2026-12-09 12:18:05.123 +05:30 INFO`, in your time zone; hover a timestamp for the offset into the run. Warnings are labelled `WARNING` as in Orchestrator.

## 2.5.0 — 2026-12-09

### Changed
- **Orchestrator version is a dropdown**, latest first: 9.1 · Rhino 1.9.1 (latest), 9.0 · Rhino 1.7.15, 8.x · Rhino 1.7R4. It replaces the three buttons.
- **New visitors start on 9.1** (was 9.0). A version a visitor picked before is kept.
- **Older engines load lazily:** only the chosen engine loads at start; 9.0 and 8.x load the first time a script runs on them, and the status line says so when you pick one.
- `guide-demo.html`: each sample has the same dropdown next to **Run**, with 9.1.1 selected; the runner loads an older engine only when it's picked.

## 2.4.0 — 2026-12-09

### Added
- **Embed message API:** in embed mode the host page can send `{ type: "cbe-run", code, v, title }` to the runner, which loads the script and runs it without reloading. The runner answers `cbe-ready` once its engine is loaded and `cbe-done` after each run. Messages are only taken from the parent window.

### Changed
- `guide-demo.html` now shows the chosen option only: samples run on 9.1.1 (Rhino 1.9.1) in the page, and one runner serves every sample, so the engine loads once per page.

## 2.3.0 — 2026-12-09

### Added
- **Open a script from a link:** `#code=<base64url UTF-8>` loads the script, `v=8x|9x|91x|all` picks the engine (`all` runs on 8.x, 9.0 and 9.1 side by side), `run=1` runs it once the engine is ready, and `title=` names it in the header. A script opened from a link is never saved over the visitor's own script.
- **Embed mode** (`embed=1`): a compact runner for other pages, without the info bar, script list or theme button, and with an "Open full editor" link.
- `guide-demo.html`: a mock-up of both options for the VCF Orchestrator Guide's code samples.

## 2.2.0 — 2026-11-20

### Added
- **API catalog** from modernvroapi.in: the core API and 12 plug-ins (vCenter, vAPI, REST, SQL, SSH, PowerShell, Active Directory, Aria Automation, VCF Automation, Infoblox, XML, Mail) — 6,260 classes, 6,252 methods and 38,163 attributes. Generated by `npm run build:catalog`.
- **API Explorer** next to the script list: plug-in and class tree, search across classes and members, an API tab with constructors, attributes and methods, type links, Insert into the editor and a link to the class on modernvroapi.in. Right-click a class name in the editor for "Open in API Explorer".
- **Autocomplete, hover docs and signature help** for the whole catalog, generated as TypeScript declarations; vCenter, vAPI and Aria Automation types load the first time a script names one of their classes.
- **Runtime stubs** for every catalog class without a hand-written mock: constructors and static calls work, attributes return typed defaults, and each method call writes a `[stub] Class.method() → Type` debug line and returns a typed placeholder (a finished task for `VcTask`, a stub of the return type for other classes).
- Mock vCenter objects, `VcPlugin` and the other hand-written mocks keep their behaviour and gain the catalog members they lacked (for example `vm.refreshStorageInfo()`, `VcPlugin.getAllResourcePools()`); `VcPlugin.allVirtualMachines` and the other `all…` attributes return the mock inventory.
- Samples: "SSH command (stubbed plug-in)" and "AD lookup + XML + mail".

### Changed
- The editor's type library no longer includes the browser DOM, so `File`, `URL` and the other Orchestrator classes autocomplete with their Orchestrator members.

## 2.1.0 — 2026-11-20

### Added
- **Orchestrator 9.1 profile on Rhino 1.9.1**, the engine a real VCF Operations Orchestrator 9.1.1 reports. Built from the `Rhino1_9_1_Release` tag (core plus E4X) as Java 11 bytecode; the page now starts CheerpJ's Java 11 runtime, which the 1.7 engines also run on.
- The 9.1 profile copies behaviour measured on Orchestrator 9.1.1 (build 25643527): language version 200 in interpreted mode, `java.util.ArrayList` turns into a JavaScript array, `java.util.HashMap` turns into `Properties`, no `console` object, `Command.execute` disabled with the server's message, and file reads outside `/var/run/vco` and the temp directory denied with the server's message.
- All 58 language probes give the same result on the 9.1 profile as on the real 9.1.1 server. The feature matrix has a "9.1.1 server" column and the test suite fails on any difference.
- Core classes ported from Stefan Schnell's VCF Automation emulator (MIT), limited to methods in the real API: the full `System` helper set (formatting, version compare, path helpers, object helpers, temp files, DNS helpers backed by the mock inventory, custom events), `URL`, `File`/`FileReader`/`FileWriter` on an in-memory file system, `ZipWriter`, `ByteBuffer` and `MimeAttachment`.
- "Run on all" runs a script on 8.x, 9.0 and 9.1 side by side.
- Samples: "What changed in 9.1.1" and "System utilities (formatting)".
- `THIRD_PARTY_NOTICES.md` with the MIT notice for the ported classes and the Rhino licence.

### Changed
- `System.getDateFromFormat` throws `InternalError: Unable to parse date [...] using pattern : ...` on a mismatch, as the server does, instead of returning null.
- `File.write` replaces the file's content (it appended before); `ByteBuffer.length` is a number attribute, not a method.
- `System.getTempDirectory()` returns `/usr/lib/vco/app-server/temp`; `formatDate` also handles `EEE`, `EEEE`, `MMMM`, `a`, `h`, `k`, `K` and `z`.
- `Properties` entries are readable as properties (`p.key`) as well as with `get()`.
- Removed `System.appendToArray`, which is not part of the Orchestrator API.
- The engine launcher sets each engine's class loader as the thread context loader, which Rhino 1.9 needs to find its RegExp and E4X implementations.
- "9.x" is now labelled "9.0" in the version picker.

## 2.0.4 — 2026-10-04
- Close button on the top info bar (remembered in the browser).
- Enlarge button: full-screen editor with the run controls and output (Esc to exit).

## 2.0.3 — 2026-10-04
- Fixed runs hanging in the browser: engine jars are built reproducibly, served from a content-hashed folder and cached as immutable, so cached byte ranges can no longer mix two versions of a jar.
- The engine compiles the mock library once and reuses it; engine calls time out with a clear message.
- Engines load on demand with a start-up progress counter; `debug.html` reports each loading step.
- The default sample loads with its inputs on a first visit.

## 2.0.2 — 2026-10-04
- Fixed Clarity CSS class clashes that stacked the layout vertically in dark mode.
- My scripts: new, save and delete your own scripts in the browser.

## 2.0.1 — 2026-10-04
- Restored the original Clarity look (banner, header, left navigation, Code tab, blue-on-dark output) with one font across the run row.
- Removed the Action / Scriptable task switch: scripts always run as an action.
- Real-world sample scripts (naming, snapshot report, compliance audit, IPAM, REST retry, capacity, VCFA subscription, request validation).

## 2.0.0 — 2026-10-04
- Scripts run on the real Rhino engines in the browser through CheerpJ: 1.7R4 for Orchestrator 8.x and 1.7.15 for 9.x, compiled from the official release tags.
- Orchestrator restrictions applied on top: `java.util.*`-only class shutter, action wrapping, per-version language level and Map access, runaway-loop timeout, Orchestrator-style error labels.
- Mocks for System, Server (configuration and resource elements), VcPlugin with VM tasks, RESTHost with canned routes, Properties and LockingSystem, driven by an editable inventory.
- Measured feature matrix and a desktop-JVM test suite.

## 1.x — 2025-05
- First emulator: the browser's own JavaScript engine with regex checks for ES5.1 and simulated vRO classes.

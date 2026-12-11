#!/usr/bin/env python3
"""Copy Rhino 1.9.1 and the vroconsole runner into engine/teavm/patched/ and swap out the JDK
features TeaVM does not provide. The repo's own sources are never changed.
Every replacement must match, so a Rhino or runner change fails the build loudly."""
import pathlib, shutil, sys

here = pathlib.Path(__file__).resolve().parent
rhino = here / "rhino-src" / "rhino" / "src" / "main" / "java"
out = here / "patched"
shutil.rmtree(out, ignore_errors=True)
shutil.copytree(rhino, out / "rhino")
shutil.copytree(here.parent / "java", out / "runner")

R = out / "rhino" / "org" / "mozilla" / "javascript"
patches = [
    (R / "dtoa/Decimal.java", "Math.multiplyHigh(", "teashim.Shims.multiplyHigh(", 2),
    (R / "dtoa/DoubleFormatter.java", "Math.multiplyHigh(", "teashim.Shims.multiplyHigh(", 3),
    (R / "SlotMapOwner.java",
     """        private static final VarHandle SLOT_MAP = getSlotMapHandle();

        private static VarHandle getSlotMapHandle() {
            try {
                return MethodHandles.lookup()
                        .findVarHandle(SlotMapOwner.class, "slotMap", SlotMap.class);
            } catch (NoSuchFieldException | IllegalAccessException e) {
                throw new Error(e);
            }
        }
""", "", 1),
    (R / "SlotMapOwner.java",
     "return (SlotMap) SLOT_MAP.compareAndExchange(owner, oldMap, newMap);",
     "SlotMap cur = owner.slotMap; if (cur == oldMap) owner.slotMap = newMap; return cur;", 1),
    (R / "config/RhinoProperties.java", "addConfig(System.getenv());", "", 1),
    (R / "config/RhinoProperties.java", "loadFromResource(cl.getResource(location));", "", 1),
    (R / "ImplementationVersion.java",
     """ImplementationVersion.class
                            .getClassLoader()
                            .getResources("META-INF/MANIFEST.MF");""",
     "teashim.Shims.noResources();", 1),
    (R / "NativeDate.java", "cx.getTimeZone().toZoneId()", "teashim.Shims.zoneId(cx.getTimeZone())", 2),
    (R / "NativeDate.java", "Locale.forLanguageTag(languageTag)", "teashim.Shims.locale(languageTag)", 1),
    (R / "regexp/UnicodeProperties.java", "Character.UnicodeScript", "teashim.UnicodeScript", 4),
    (R / "lc/type/impl/factory/FactoryBase.java", "type.getGenericSuperclass()",
     "teashim.Shims.genericSuperclass(type)", 1),
    (R / "lc/type/impl/factory/FactoryBase.java", "type.getGenericInterfaces()",
     "teashim.Shims.genericInterfaces(type)", 1),
    (R / "InterfaceAdapter.java", "Proxy.getProxyClass(loader, interfaces)",
     "teashim.Shims.proxyClass(loader, interfaces)", 1),
    (R / "JavaMembers.java", "new AllPermission()", "null", 1),
    (R / "JavaMembers.java", "sec = sm.getSecurityContext();", "sec = null;", 1),
    (R / "JavaMembers.java", "if (sec instanceof AccessControlContext) {", "if (false) {", 1),
    (R / "NativeString.java", "import java.text.Collator;", "import teashim.Collator;", 1),
    (R / "NativeString.java", "import java.text.Normalizer;", "import teashim.Normalizer;", 1),
    (R / "ThreadSafeEmbeddedSlotMap.java", "import java.util.concurrent.locks.StampedLock;",
     "import teashim.StampedLock;", 1),
    (R / "ThreadSafeHashSlotMap.java", "import java.util.concurrent.locks.StampedLock;",
     "import teashim.StampedLock;", 1),
    (out / "runner/vroconsole/Runner.java", "Thread.sleep(", "teashim.Shims.sleep(", 1),
    # Rhino's error messages come from a .properties bundle, which TeaVM cannot load; read the
    # generated teashim.RhinoMessages class instead (built from the same file below).
    (R / "ScriptRuntime.java",
     """            ResourceBundle rb = ResourceBundle.getBundle(defaultResource, locale);

            String formatString;
            try {
                formatString = rb.getString(messageId);
            } catch (java.util.MissingResourceException mre) {""",
     """            String formatString = teashim.RhinoMessages.get(messageId);
            if (formatString == null) {""", 1),
    # Rhino creates its interpreter and regex engine by class name (reflection); wire them directly.
    (R / "Context.java", ': Kit.classOrNull("org.mozilla.javascript.optimizer.Codegen");', ": null;", 1),
    (R / "Context.java", 'Kit.classOrNull("org.mozilla.javascript.Interpreter");', "Interpreter.class;", 1),
    (R / "Context.java", "return (Evaluator) Kit.newInstanceOrNull(interpreterClass);", "return new Interpreter();", 1),
    (R / "Context.java", "ScriptRuntime.loadOneServiceImplementation(RegExpLoader.class);",
     "new org.mozilla.javascript.regexp.RegExpLoaderImpl();", 1),
    # No jar manifest under TeaVM: report the version the real rhino-1.9.1.jar reports.
    (R / "ImplementationVersion.java", 'versionString = "Rhino Snapshot";', 'versionString = "Rhino 1.9.1";', 1),
    # Script stacks are found via Java stack frames of Interpreter.interpretLoop, which compiled
    # JavaScript does not have; one placeholder frame per interpreter level gives the same result.
    (R / "RhinoException.java", "StackTraceElement[] stack = getStackTrace();",
     "StackTraceElement[] stack = teashim.Shims.interpreterFrames(interpreterStack);", 1),
    # Reflective lookup at class load; only used for external array data, which scripts never set.
    (R / "ScriptableObject.java",
     """        try {
            GET_ARRAY_LENGTH = ScriptableObject.class.getMethod("getExternalArrayLength");
        } catch (NoSuchMethodException nsm) {
            throw new RuntimeException(nsm);
        }""", "        GET_ARRAY_LENGTH = null;", 1),
]

import re
def class_literals(path):
    text = path.read_text(encoding="utf-8")
    names = re.findall(r'Kit\.classOrNull\("((?:java\.lang|java\.util|java\.math|org\.mozilla\.javascript)\.[A-Za-z]+)"\)', text)
    for n in set(names):
        text = text.replace('Kit.classOrNull("%s")' % n, n + ".class")
    path.write_text(text, encoding="utf-8")
    return len(names)

failed = False
for path, old, new, count in patches:
    text = path.read_text(encoding="utf-8")
    found = text.count(old)
    if found != count:
        print(f"PATCH MISMATCH {path.relative_to(out)}: expected {count} x {old[:60]!r}, found {found}")
        failed = True
        continue
    path.write_text(text.replace(old, new), encoding="utf-8")
    print(f"patched {path.relative_to(out)} ({count}x)")

n = class_literals(R / "ScriptRuntime.java")
if n < 18:
    print("PATCH MISMATCH ScriptRuntime class constants: only %d found" % n); failed = True
else:
    print("patched ScriptRuntime class constants (%dx)" % n)

# Generate teashim/RhinoMessages.java from Rhino's English Messages.properties.
def parse_properties(text):
    lines, buf = [], ""
    for raw in text.splitlines():
        line = raw.lstrip() if not buf else raw.lstrip()
        if not buf and (not line or line[0] in "#!"):
            continue
        # a line ending in an odd number of backslashes continues on the next line
        trail = len(line) - len(line.rstrip("\\"))
        if trail % 2 == 1:
            buf += line[:-1]
            continue
        lines.append(buf + line)
        buf = ""
    if buf:
        lines.append(buf)
    props = {}
    for line in lines:
        i, key = 0, ""
        while i < len(line) and line[i] not in "=: \t":
            if line[i] == "\\" and i + 1 < len(line):
                key += line[i + 1]; i += 2; continue
            key += line[i]; i += 1
        while i < len(line) and line[i] in " \t":
            i += 1
        if i < len(line) and line[i] in "=:":
            i += 1
        while i < len(line) and line[i] in " \t":
            i += 1
        props[key] = unescape(line[i:])
    return props

def unescape(v):
    out, i = [], 0
    while i < len(v):
        c = v[i]
        if c == "\\" and i + 1 < len(v):
            n = v[i + 1]
            if n == "u" and i + 5 < len(v) + 0:
                out.append(chr(int(v[i + 2:i + 6], 16))); i += 6; continue
            out.append({"n": "\n", "t": "\t", "r": "\r", "f": "\f"}.get(n, n)); i += 2; continue
        out.append(c); i += 1
    return "".join(out)

def jstr(v):
    r = []
    for ch in v:
        o = ord(ch)
        if ch == "\\": r.append("\\\\")
        elif ch == '"': r.append('\\"')
        elif ch == "\n": r.append("\\n")
        elif o < 32 or o > 126: r.append("\\u%04x" % o)
        else: r.append(ch)
    return '"' + "".join(r) + '"'

msgs = parse_properties((here / "rhino-src/rhino/src/main/resources/org/mozilla/javascript/resources/Messages.properties").read_text(encoding="utf-8"))
items = sorted(msgs.items())
chunks = [items[i:i + 200] for i in range(0, len(items), 200)]
java = ["package teashim;", "", "import java.util.HashMap;", "import java.util.Map;", "",
        "/** Generated by engine/teavm/patch.py from Rhino's Messages.properties. */",
        "public final class RhinoMessages {", "    private static final Map<String, String> M = new HashMap<>();",
        "    static {"] + ["        fill%d();" % n for n in range(len(chunks))] + ["    }", "",
        "    private RhinoMessages() { }", "",
        "    public static String get(String id) { return M.get(id); }", ""]
for n, chunk in enumerate(chunks):
    java.append("    private static void fill%d() {" % n)
    java += ["        M.put(%s, %s);" % (jstr(k), jstr(v)) for k, v in chunk]
    java.append("    }")
java.append("}")
(out / "runner/teashim").mkdir(parents=True, exist_ok=True)
(out / "runner/teashim/RhinoMessages.java").write_text("\n".join(java) + "\n", encoding="utf-8")
print("generated teashim/RhinoMessages.java with %d messages" % len(items))
# The CheerpJ-only wrap factory for Rhino 1.9 is loaded by reflection and not needed here.
sys.exit(1 if failed else 0)

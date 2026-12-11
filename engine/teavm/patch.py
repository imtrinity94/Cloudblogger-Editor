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
    # Reflective lookup at class load; only used for external array data, which scripts never set.
    (R / "ScriptableObject.java",
     """        try {
            GET_ARRAY_LENGTH = ScriptableObject.class.getMethod("getExternalArrayLength");
        } catch (NoSuchMethodException nsm) {
            throw new RuntimeException(nsm);
        }""", "        GET_ARRAY_LENGTH = null;", 1),
]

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
# The CheerpJ-only wrap factory for Rhino 1.9 is loaded by reflection and not needed here.
sys.exit(1 if failed else 0)

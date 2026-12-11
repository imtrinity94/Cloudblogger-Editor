package teashim;

import java.io.IOException;
import java.lang.reflect.Type;
import java.net.URL;
import java.util.Collections;
import java.util.Enumeration;
import java.util.Locale;
import java.util.TimeZone;

/** Replacements for JDK methods that TeaVM's class library does not have. */
public final class Shims {
    private Shims() { }

    /** Math.multiplyHigh (Java 9+), same algorithm as the JDK. */
    public static long multiplyHigh(long x, long y) {
        if (x < 0 || y < 0) {
            long x1 = x >> 32, x2 = x & 0xFFFFFFFFL, y1 = y >> 32, y2 = y & 0xFFFFFFFFL;
            long z2 = x2 * y2, t = x1 * y2 + (z2 >>> 32);
            long z1 = t & 0xFFFFFFFFL, z0 = t >> 32;
            z1 += x2 * y1;
            return x1 * y1 + z0 + (z1 >> 32);
        }
        long x1 = x >>> 32, y1 = y >>> 32, x2 = x & 0xFFFFFFFFL, y2 = y & 0xFFFFFFFFL;
        long a = x1 * y1, b = x2 * y2, c = (x1 + x2) * (y1 + y2);
        long k = c - a - b;
        return (((b >>> 32) + k) >>> 32) + a;
    }

    public static Enumeration<URL> noResources() throws IOException {
        return Collections.emptyEnumeration();
    }

    public static java.time.ZoneId zoneId(TimeZone tz) {
        try { return java.time.ZoneId.of(tz.getID()); }
        catch (RuntimeException e) { return java.time.ZoneId.of("UTC"); }
    }

    public static Locale locale(String tag) {
        if (tag == null || tag.isEmpty()) return Locale.getDefault();
        String[] p = tag.split("-");
        return p.length > 1 ? new Locale(p[0], p[1]) : new Locale(p[0]);
    }

    public static Type genericSuperclass(Class<?> c) {
        return c.getSuperclass();
    }

    public static Type[] genericInterfaces(Class<?> c) {
        return c.getInterfaces();
    }

    public static Class<?> proxyClass(ClassLoader loader, Class<?>[] interfaces) {
        throw new UnsupportedOperationException(
                "Implementing Java interfaces from JavaScript is not supported in this engine");
    }

    public static StackTraceElement[] interpreterFrames(Object[] interpreterStack) {
        int n = interpreterStack == null ? 0 : interpreterStack.length;
        StackTraceElement[] frames = new StackTraceElement[n];
        for (int i = 0; i < n; i++) {
            frames[i] = new StackTraceElement("org.mozilla.javascript.Interpreter", "interpretLoop", null, -1);
        }
        return frames;
    }

    /** Thread.sleep: the caller already busy-waits until its deadline, so this only yields. */
    public static void sleep(long ms) throws InterruptedException { }
}

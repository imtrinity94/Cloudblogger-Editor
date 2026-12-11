package vroconsole;

import org.teavm.jso.JSExport;

/**
 * Experimental TeaVM entry point: the same request/response JSON as the CheerpJ launcher,
 * but compiled to JavaScript so no Java runtime has to be downloaded.
 */
public final class TeaMain {
    private TeaMain() {
    }

    public static void main(String[] args) {
        // Nothing to do at start-up; the page calls run() for each script.
    }

    @JSExport
    public static String run(String requestJson) {
        return Runner.run(requestJson);
    }

    /** Debug helper: plain Rhino eval with no runner and no error handling, so stack traces show. */
    @JSExport
    public static String evalRaw(String code) {
        org.mozilla.javascript.Context cx = org.mozilla.javascript.Context.enter();
        try {
            cx.setInterpretedMode(true);
            cx.setLanguageVersion(200);
            org.mozilla.javascript.Scriptable scope = cx.initStandardObjects();
            Object r = cx.evaluateString(scope, code, "raw", 1, null);
            return org.mozilla.javascript.Context.toString(r);
        } finally {
            org.mozilla.javascript.Context.exit();
        }
    }

    @JSExport
    public static String engineVersion() {
        return "Rhino 1.9.1 (TeaVM)";
    }
}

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

    @JSExport
    public static String engineVersion() {
        return "Rhino 1.9.1 (TeaVM)";
    }
}

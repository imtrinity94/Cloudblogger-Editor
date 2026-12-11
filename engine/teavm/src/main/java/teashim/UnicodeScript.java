package teashim;

/** Stand-in for Character.UnicodeScript under TeaVM: regexp \p{Script=...} is not supported. */
public enum UnicodeScript {
    UNKNOWN;

    public static UnicodeScript forName(String name) {
        throw new IllegalArgumentException("Unicode scripts are not supported in this engine: " + name);
    }

    public static UnicodeScript of(int codePoint) { return UNKNOWN; }
}

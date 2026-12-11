package teashim;

import java.util.Locale;

/** Stand-in for java.text.Collator under TeaVM: plain code-point order for String.localeCompare. */
public final class Collator {
    public static final int IDENTICAL = 3;
    public static final int CANONICAL_DECOMPOSITION = 1;

    public static Collator getInstance(Locale locale) { return new Collator(); }
    public void setStrength(int strength) { }
    public void setDecomposition(int decomposition) { }
    public int compare(String a, String b) {
        int c = a.compareTo(b);
        return c < 0 ? -1 : (c > 0 ? 1 : 0);
    }
}

package teashim;

/** Stand-in for java.text.Normalizer under TeaVM: String.normalize() returns the text unchanged. */
public final class Normalizer {
    public enum Form { NFD, NFC, NFKD, NFKC }

    private Normalizer() { }

    public static String normalize(CharSequence src, Form form) { return src.toString(); }
}

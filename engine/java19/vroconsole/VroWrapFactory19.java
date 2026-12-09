package vroconsole;

import org.mozilla.javascript.Context;
import org.mozilla.javascript.Scriptable;
import org.mozilla.javascript.lc.type.TypeInfo;

/**
 * Rhino 1.9 routes wrapping through TypeInfo overloads, so the Class-based overrides in
 * Runner.VroWrapFactory are not reached there. Built into runner-91x.jar only.
 */
final class VroWrapFactory19 extends Runner.VroWrapFactory {
    VroWrapFactory19(boolean collections, boolean restricted) {
        super(collections, restricted);
    }

    @Override
    public Object wrap(Context cx, Scriptable scope, Object obj, TypeInfo staticType) {
        Object c = convert(cx, scope, obj);
        return c != null ? c : super.wrap(cx, scope, obj, staticType);
    }

    @Override
    public Scriptable wrapAsJavaObject(Context cx, Scriptable scope, Object javaObject, TypeInfo staticType) {
        return restrict(super.wrapAsJavaObject(cx, scope, javaObject, staticType));
    }
}

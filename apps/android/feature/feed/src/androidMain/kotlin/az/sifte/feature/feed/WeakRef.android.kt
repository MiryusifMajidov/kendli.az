package az.sifte.feature.feed

import java.lang.ref.WeakReference

internal actual class WeakRef<T : Any> actual constructor(value: T) {
    private val reference = WeakReference(value)
    actual fun get(): T? = reference.get()
}

package az.sifte.core.ui

import java.lang.ref.WeakReference

actual class WeakRef<T : Any> actual constructor(value: T) {
    private val reference = WeakReference(value)
    actual fun get(): T? = reference.get()
}

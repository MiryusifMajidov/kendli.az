package az.sifte.feature.feed

import kotlin.experimental.ExperimentalNativeApi
import kotlin.native.ref.WeakReference

@OptIn(ExperimentalNativeApi::class)
internal actual class WeakRef<T : Any> actual constructor(value: T) {
    private val reference = WeakReference(value)
    actual fun get(): T? = reference.get()
}

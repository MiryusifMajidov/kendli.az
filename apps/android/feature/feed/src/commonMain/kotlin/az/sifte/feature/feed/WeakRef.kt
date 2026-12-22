package az.sifte.feature.feed

internal expect class WeakRef<T : Any>(value: T) {
    fun get(): T?
}

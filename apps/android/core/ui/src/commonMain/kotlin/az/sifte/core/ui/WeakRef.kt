package az.sifte.core.ui

expect class WeakRef<T : Any>(value: T) {
    fun get(): T?
}

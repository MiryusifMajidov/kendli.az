package az.kendli.feature.feed

/** Listings already counted as viewed in this app session, so a view event is sent once per listing. */
class SeenListings {
    private val ids = HashSet<String>()

    /** True the first time [id] is seen. */
    @Synchronized
    fun markSeen(id: String): Boolean = ids.add(id)
}

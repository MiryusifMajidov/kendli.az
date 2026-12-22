package az.sifte.core.network

import az.sifte.core.model.Category
import az.sifte.core.model.ListingCard
import az.sifte.core.model.SearchPage
import io.ktor.client.call.body
import io.ktor.client.request.get
import io.ktor.client.request.parameter

/** Public listing search, shared by the feed and the browse tabs. Other endpoints live in each feature's own API class. */
class SifteApi(private val http: SifteHttp) {
    suspend fun search(
        category: Category? = null,
        page: Int = 1,
        limit: Int = 20,
        extra: Map<String, String> = emptyMap(),
    ): SearchPage<ListingCard> = apiCall {
        http.client.get("search/listings") {
            category?.let { parameter("category", it.name.lowercase()) }
            parameter("page", page)
            parameter("limit", limit)
            extra.forEach { (k, v) -> parameter(k, v) }
        }.body()
    }
}

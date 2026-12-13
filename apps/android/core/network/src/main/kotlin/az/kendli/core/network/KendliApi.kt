package az.kendli.core.network

import az.kendli.core.model.Category
import az.kendli.core.model.ListingCard
import az.kendli.core.model.Page
import io.ktor.client.HttpClient
import io.ktor.client.call.body
import io.ktor.client.engine.okhttp.OkHttp
import io.ktor.client.plugins.HttpTimeout
import io.ktor.client.plugins.contentnegotiation.ContentNegotiation
import io.ktor.client.plugins.defaultRequest
import io.ktor.client.request.get
import io.ktor.client.request.parameter
import io.ktor.serialization.kotlinx.json.json
import kotlinx.serialization.json.Json

/** Thin client over the kəndli.az REST API. Endpoints mirror apps/api (OpenAPI at /api/docs). */
class KendliApi(baseUrl: String) {
    private val client = HttpClient(OkHttp) {
        expectSuccess = true
        install(ContentNegotiation) { json(Json { ignoreUnknownKeys = true; explicitNulls = false }) }
        install(HttpTimeout) { requestTimeoutMillis = 15_000; connectTimeoutMillis = 10_000 }
        defaultRequest { url(baseUrl.trimEnd('/') + "/") }
    }

    suspend fun listings(category: Category? = null, cursor: String? = null, limit: Int = 20): Page<ListingCard> =
        client.get("listings") {
            category?.let { parameter("category", it.name.lowercase()) }
            cursor?.let { parameter("cursor", it) }
            parameter("limit", limit)
        }.body()
}

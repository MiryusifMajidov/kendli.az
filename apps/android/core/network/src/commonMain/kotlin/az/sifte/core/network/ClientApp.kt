package az.sifte.core.network

import io.ktor.client.plugins.api.SendingRequest
import io.ktor.client.plugins.api.createClientPlugin
import io.ktor.http.Url

/** The app that is running. [build]: Android versionCode, iOS CFBundleVersion; null when it is not a whole number. */
data class ClientApp(val platform: String, val build: Long?) {
    /** Tell our own server who is asking (packages/shared/src/apps.ts). */
    val headers: Map<String, String> = buildMap {
        put("x-client-platform", platform)
        if (build != null) put("x-client-build", build.toString())
    }

    companion object {
        const val ANDROID = "android"
        const val IOS = "ios"
    }
}

/** Puts [ClientApp.headers] on requests to [baseUrl] and on nothing else, also when a request is redirected away. */
internal fun clientHeaders(app: ClientApp, baseUrl: String) = createClientPlugin("ClientHeaders") {
    val own = Url(baseUrl)
    val path = own.encodedPath.trimEnd('/') + "/"
    on(SendingRequest) { request, _ ->
        val url = request.url.build()
        val ours = url.protocol == own.protocol && url.host == own.host && url.port == own.port && url.encodedPath.startsWith(path)
        app.headers.forEach { (name, value) -> if (ours) request.headers[name] = value else request.headers.remove(name) }
    }
}

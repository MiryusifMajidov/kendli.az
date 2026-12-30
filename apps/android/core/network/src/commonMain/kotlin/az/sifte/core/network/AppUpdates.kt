package az.sifte.core.network

import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.filterNotNull
import kotlinx.coroutines.flow.update
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.longOrNull

/** The update screen's own words, from the administrators. */
@Serializable data class UpdateMessage(val az: String, val ru: String)

/** One platform of "apps" in GET /config. */
@Serializable data class AppVersionRule(
    val minBuild: Long? = null,
    val latestBuild: Long? = null,
    val message: UpdateMessage? = null,
    val storeUrl: String? = null,
)

/** What the installed build has to do about a newer one. */
sealed interface AppUpdate {
    data object None : AppUpdate
    /** One dismissible note. */
    data class Suggested(val latestBuild: Long, val storeUrl: String?) : AppUpdate
    /** The app shows only the update screen. */
    data class Required(val message: UpdateMessage?, val storeUrl: String?) : AppUpdate
}

/** The rule for [platform]. Whatever cannot be read counts as not set, so a mistake on the server blocks nobody. */
internal fun JsonElement?.ruleFor(platform: String): AppVersionRule? {
    val rule = (this as? JsonObject)?.get(platform) as? JsonObject ?: return null
    fun build(key: String) = (rule[key] as? JsonPrimitive)?.takeIf { !it.isString }?.longOrNull?.takeIf { it > 0 }
    fun JsonObject.text(key: String) = (this[key] as? JsonPrimitive)?.contentOrNull?.trim()?.takeIf { it.isNotEmpty() }
    val message = (rule["message"] as? JsonObject)?.let { UpdateMessage(it.text("az") ?: return@let null, it.text("ru") ?: return@let null) }
    return AppVersionRule(build("minBuild"), build("latestBuild"), message, rule.text("storeUrl"))
}

internal fun AppVersionRule?.updateFor(build: Long?): AppUpdate = when {
    this == null || build == null -> AppUpdate.None
    minBuild != null && build < minBuild -> AppUpdate.Required(message, storeUrl)
    latestBuild != null && build < latestBuild -> AppUpdate.Suggested(latestBuild, storeUrl)
    else -> AppUpdate.None
}

/** Addresses of the app's store page, the best one first. */
fun storeLinks(platform: String, storeUrl: String?): List<String> {
    val web = storeUrl?.takeIf { it.startsWith("https://") }
        ?: if (platform == ClientApp.IOS) "https://apps.apple.com/app/id6850894694" else "https://play.google.com/store/apps/details?id=az.sifte.app"
    val id = if (platform == ClientApp.ANDROID) Regex("[?&]id=([\\w.]+)").find(web)?.groupValues?.get(1) else null
    return listOfNotNull(id?.let { "market://details?id=$it" }, web)
}

/**
 * Whether this build is still allowed, by the server's last answer. Without an answer the rule of the last one is
 * used, and without that nobody is blocked.
 */
class AppUpdates(private val appConfig: AppConfig, private val prefs: AppPrefs, private val app: ClientApp) {
    private val _state = MutableStateFlow<AppUpdate?>(null)
    /** null for a moment after the start, until the rule kept on the phone is read. */
    val state: StateFlow<AppUpdate?> = _state.asStateFlow()

    private var asked = false
    /** The note on screen: it stays there until the user answers it. */
    private var openNote: Long? = null

    /** Follows every answer of the server, whichever screen asked for it. Runs while the app's window exists. */
    suspend fun watch() {
        if (appConfig.config.value == null) {
            val kept = attempt { prefs.updateRule(app.platform) }
            // The note can wait for the server; only a block matters offline.
            _state.value = kept.updateFor(app.build) as? AppUpdate.Required ?: AppUpdate.None
        }
        appConfig.config.filterNotNull().collect { config ->
            val rule = config.apps.ruleFor(app.platform)
            val update = rule.updateFor(app.build)
            _state.value = if (update is AppUpdate.Suggested && !mayShow(update)) AppUpdate.None else update
            attempt { prefs.setUpdateRule(app.platform, rule) }
        }
    }

    /** Asks the server again; for each time the app comes to the foreground. */
    suspend fun refresh() {
        attempt {
            // The first screens ask at the same moment: one request is enough then.
            appConfig.load(fresh = asked)
            asked = true
        }
    }

    /** Once per new version, also if the user never answers. */
    suspend fun noteShown(latestBuild: Long) {
        openNote = latestBuild
        attempt { prefs.setNotedBuild(latestBuild) }
    }

    fun closeNote() {
        openNote = null
        _state.update { if (it is AppUpdate.Suggested) AppUpdate.None else it }
    }

    private suspend fun mayShow(note: AppUpdate.Suggested): Boolean =
        note.latestBuild == openNote || note.latestBuild > (attempt { prefs.notedBuild() } ?: Long.MAX_VALUE)

    /** Offline, a broken answer or a full disk must never stand between the user and the app. */
    private suspend fun <T> attempt(block: suspend () -> T): T? = try {
        block()
    } catch (e: CancellationException) {
        throw e
    } catch (_: Exception) {
        null
    }
}

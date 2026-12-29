package az.sifte.app

import android.Manifest
import android.annotation.SuppressLint
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.util.Log
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.core.app.NotificationChannelCompat
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.core.content.edit
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavBackStackEntry
import androidx.navigation.NavDestination.Companion.hasRoute
import androidx.navigation.toRoute
import az.sifte.core.navigation.ChatRoute
import az.sifte.core.navigation.InboxRoute
import az.sifte.core.navigation.PostDoneRoute
import az.sifte.core.network.AppConfig
import az.sifte.core.network.PushConfig
import az.sifte.core.network.SessionManager
import az.sifte.core.network.SifteHttp
import az.sifte.core.network.SifteJson
import az.sifte.core.network.apiCall
import com.google.android.gms.tasks.Task
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions
import com.google.firebase.messaging.FirebaseMessaging
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import io.ktor.client.request.delete
import io.ktor.client.request.put
import io.ktor.client.request.setBody
import io.ktor.http.ContentType
import io.ktor.http.contentType
import io.ktor.http.encodeURLPathPart
import java.io.IOException
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.launch
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withTimeout
import kotlinx.serialization.Serializable
import org.koin.android.ext.android.inject
import org.koin.android.ext.koin.androidContext
import org.koin.compose.koinInject
import org.koin.dsl.module

private const val TAG = "Push"

val pushModule = module { single { Push(androidContext(), get(), get(), get()) } }

@Serializable private data class PushTokenBody(val token: String, val platform: String = "android")

/**
 * Push notifications through Firebase. The Firebase project comes from GET /config, so the app holds no keys of its
 * own; while the server names none, Firebase is never started.
 */
class Push(
    private val context: Context,
    private val http: SifteHttp,
    private val appConfig: AppConfig,
    private val session: SessionManager,
) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val saved = context.getSharedPreferences("push", Context.MODE_PRIVATE)
    private val lock = Mutex()
    /** The token this account has already sent since the app started. */
    private var sent: String? = null

    private val _registered = MutableStateFlow(false)
    /** This phone can receive the account's notifications, so asking for the permission makes sense. */
    val registered: StateFlow<Boolean> = _registered.asStateFlow()

    /** The conversation on screen: its messages appear there, not as notifications. */
    @Volatile var openChat: String? = null

    /** Called when the process starts, which a push can also cause: Firebase then needs the last known project at once. */
    fun start() {
        session.beforeSignOut = ::unregister
        saved.getString(KEY_CONFIG, null)
            ?.let { json -> runCatching { SifteJson.decodeFromString<PushConfig>(json) }.getOrNull() }
            ?.let(::startFirebase)
    }

    /** Runs while the app is on screen: keeps the server's token in step with the account. */
    suspend fun sync() {
        session.signedIn.collectLatest { signedIn ->
            when (signedIn) {
                true -> attempt("register") { register() }
                false -> attempt("forget") { forget() }
                null -> Unit
            }
        }
    }

    fun onNewToken(token: String) {
        scope.launch { attempt("new token") { send(token) } }
    }

    private suspend fun register() {
        val config = appConfig.load().push
        saved.edit { if (config == null) remove(KEY_CONFIG) else putString(KEY_CONFIG, SifteJson.encodeToString(config)) }
        if (config == null || !startFirebase(config)) return
        send(FirebaseMessaging.getInstance().token.await())
    }

    private suspend fun send(token: String) = lock.withLock {
        if (token == sent || session.tokens() == null) return@withLock
        apiCall {
            http.client.put("me/push-tokens") { contentType(ContentType.Application.Json); setBody(PushTokenBody(token)) }
        }
        sent = token
        saved.edit { putString(KEY_TOKEN, token) }
        _registered.value = true
    }

    /** Before a sign-out. If the server cannot be reached, [forget] still ends the token. */
    private suspend fun unregister() = lock.withLock {
        sent = null
        _registered.value = false
        val token = saved.getString(KEY_TOKEN, null) ?: return@withLock
        withTimeout(UNREGISTER_TIMEOUT_MS) { apiCall { http.client.delete("me/push-tokens/${token.encodeURLPathPart()}") } }
        Unit
    }

    /** Signed out, also when the server ended the session: the old account's notifications must not reach this phone. */
    private suspend fun forget() {
        sent = null
        _registered.value = false
        if (!saved.contains(KEY_TOKEN)) return
        NotificationManagerCompat.from(context).cancelAll()
        if (FirebaseApp.getApps(context).isNotEmpty()) FirebaseMessaging.getInstance().deleteToken().await()
        saved.edit { remove(KEY_TOKEN) }
    }

    /** False when Firebase cannot use [config], or already runs with another project: the new one starts next time. */
    private fun startFirebase(config: PushConfig): Boolean {
        val options = try {
            FirebaseOptions.Builder()
                .setProjectId(config.projectId)
                .setApplicationId(config.applicationId)
                .setApiKey(config.apiKey)
                .setGcmSenderId(config.senderId)
                .build()
        } catch (e: IllegalArgumentException) {
            Log.w(TAG, "Unusable Firebase settings", e)
            return false
        }
        val running = FirebaseApp.getApps(context).firstOrNull() ?: FirebaseApp.initializeApp(context, options)
        return running.options == options
    }

    /** A push that arrives while the app is on screen; in the background Android shows it by itself. */
    @SuppressLint("MissingPermission") // Without the permission notifications are not enabled.
    fun show(title: String, body: String?, data: Map<String, String>) {
        val chat = data["conversationId"].takeIf { data["type"] == "message" }
        val manager = NotificationManagerCompat.from(context)
        if ((chat != null && chat == openChat) || !manager.areNotificationsEnabled()) return
        val open = Intent(context, MainActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        data.forEach { (key, value) -> open.putExtra(key, value) }
        // One notification per chat: a newer message replaces the older one.
        val tag = chat ?: data["notificationId"].orEmpty()
        val notification = NotificationCompat.Builder(context, pushChannel(data["type"]))
            .setSmallIcon(R.drawable.ic_notification)
            .setColor(ContextCompat.getColor(context, R.color.notification))
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setAutoCancel(true)
            .setContentIntent(PendingIntent.getActivity(context, tag.hashCode(), open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE))
            .build()
        manager.notify(tag, NOTIFICATION_ID, notification)
    }

    fun chatOpened(conversationId: String) {
        openChat = conversationId
        NotificationManagerCompat.from(context).cancel(conversationId, NOTIFICATION_ID)
    }

    /** True once per installation, on phones that need the permission and do not have it yet. */
    fun shouldAskPermission(): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU || saved.getBoolean(KEY_ASKED, false)) return false
        if (ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) return false
        saved.edit { putBoolean(KEY_ASKED, true) }
        return true
    }

    /** Push is an extra: offline or without Play services the app works on, and the next start tries again. */
    private suspend fun attempt(what: String, block: suspend () -> Unit) {
        try {
            block()
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.w(TAG, "$what: $e")
        }
    }

    private companion object {
        const val KEY_CONFIG = "config"
        const val KEY_TOKEN = "token"
        const val KEY_ASKED = "asked"
        /** Firebase shows background pushes under 0 and the server's tag (the chat), so both kinds replace each other. */
        const val NOTIFICATION_ID = 0
        const val UNREGISTER_TIMEOUT_MS = 5_000L
    }
}

private suspend fun <T> Task<T>.await(): T = suspendCancellableCoroutine { continuation ->
    addOnCompleteListener(Runnable::run) { task ->
        if (task.isSuccessful) continuation.resume(task.result)
        else continuation.resumeWithException(task.exception ?: IOException("cancelled"))
    }
}

private const val CHANNEL_MESSAGES = "messages"
/** Also the default in the manifest, for pushes that name no channel. */
private const val CHANNEL_UPDATES = "updates"

internal fun pushChannel(type: String?): String = if (type == "message") CHANNEL_MESSAGES else CHANNEL_UPDATES

/** Safe to repeat: an existing channel only gets its name in the current language. */
internal fun createPushChannels(context: Context) {
    NotificationManagerCompat.from(context).createNotificationChannelsCompat(
        listOf(
            NotificationChannelCompat.Builder(CHANNEL_MESSAGES, NotificationManagerCompat.IMPORTANCE_HIGH)
                .setName(context.getString(R.string.push_channel_messages)).build(),
            NotificationChannelCompat.Builder(CHANNEL_UPDATES, NotificationManagerCompat.IMPORTANCE_DEFAULT)
                .setName(context.getString(R.string.push_channel_updates)).build(),
        ),
    )
}

/**
 * Tells [Push] which chat is on screen, and asks for the notification permission where its use is obvious:
 * in the inbox, in a chat, or right after posting a listing.
 */
@Composable
internal fun PushEffects(entry: NavBackStackEntry?) {
    val push: Push = koinInject()
    val destination = entry?.destination
    val chat = if (destination?.hasRoute(ChatRoute::class) == true) entry.toRoute<ChatRoute>().conversationId else null
    LifecycleResumeEffect(chat) {
        if (chat != null) push.chatOpened(chat)
        onPauseOrDispose { push.openChat = null }
    }
    val registered by push.registered.collectAsStateWithLifecycle()
    val goodMoment = chat != null || destination?.hasRoute(InboxRoute::class) == true || destination?.hasRoute(PostDoneRoute::class) == true
    val permission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) {}
    LaunchedEffect(registered && goodMoment) {
        if (registered && goodMoment && push.shouldAskPermission()) permission.launch(Manifest.permission.POST_NOTIFICATIONS)
    }
}

class PushMessagingService : FirebaseMessagingService() {
    private val push: Push by inject()

    override fun onNewToken(token: String) = push.onNewToken(token)

    override fun onMessageReceived(message: RemoteMessage) {
        val shown = message.notification ?: return
        push.show(shown.title ?: return, shown.body, message.data)
    }
}

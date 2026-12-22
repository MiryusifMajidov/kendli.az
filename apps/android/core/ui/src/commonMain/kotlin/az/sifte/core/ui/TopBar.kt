package az.sifte.core.ui

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.outlined.Forum
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import org.jetbrains.compose.resources.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import androidx.navigation.NavController
import az.sifte.core.designsystem.SifteColors
import az.sifte.core.navigation.InboxRoute
import az.sifte.core.navigation.LoginRoute
import az.sifte.core.network.SifteHttp
import az.sifte.core.network.SessionManager
import az.sifte.core.network.apiCall
import io.ktor.client.call.body
import io.ktor.client.request.get
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.serialization.Serializable
import org.koin.compose.koinInject
import org.koin.compose.viewmodel.koinViewModel
import az.sifte.core.ui.res.Res
import az.sifte.core.ui.res.ui_inbox
import az.sifte.core.ui.res.ui_back

@Serializable data class InboxCounts(val messages: Int = 0, val notifications: Int = 0)

/** Unread messages + notifications for the badge on the inbox icon. Shared by every main screen. */
class InboxBadgeViewModel(private val http: SifteHttp, private val session: SessionManager) : ViewModel() {
    private val _total = MutableStateFlow(0)
    val total = _total.asStateFlow()

    fun refresh() = viewModelScope.launch {
        if (session.tokens() == null) { _total.value = 0; return@launch }
        _total.value = runCatching { apiCall { http.client.get("me/inbox-counts").body<InboxCounts>() } }
            .map { it.messages + it.notifications }.getOrDefault(_total.value)
    }
}

/** Opens the inbox, or the login screen for guests. Shows the unread count in a red badge. */
@Composable
fun InboxButton(nav: NavController, tint: Color = SifteColors.Ink) {
    val vm: InboxBadgeViewModel = koinViewModel()
    val session: SessionManager = koinInject()
    val total by vm.total.collectAsStateWithLifecycle()
    val signedIn by session.signedIn.collectAsStateWithLifecycle()
    LaunchedEffect(signedIn) { vm.refresh() }
    val label = stringResource(Res.string.ui_inbox) + if (total > 0) ", $total" else ""
    IconButton(onClick = { nav.navigate(if (signedIn == true) InboxRoute() else LoginRoute) }, modifier = Modifier.heightIn(min = 48.dp)) {
        BadgedBox(badge = { if (total > 0) Badge(containerColor = SifteColors.Danger) { Text(if (total > 99) "99+" else "$total") } }) {
            Icon(Icons.Outlined.Forum, contentDescription = label, tint = tint)
        }
    }
}

/** Screen header: optional back arrow, a title and actions on the right. */
@Composable
fun SifteTopBar(title: String, onBack: (() -> Unit)? = null, modifier: Modifier = Modifier, actions: @Composable RowScope.() -> Unit = {}) {
    Row(
        modifier.fillMaxWidth().statusBarsPadding().heightIn(min = 60.dp).padding(horizontal = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (onBack != null) {
            IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Outlined.ArrowBack, contentDescription = stringResource(Res.string.ui_back)) }
        } else {
            Box(Modifier.offset(x = 8.dp))
        }
        Text(title, style = MaterialTheme.typography.headlineMedium, fontSize = MaterialTheme.typography.titleLarge.fontSize, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f).padding(horizontal = 8.dp))
        actions()
    }
}

package az.kendli.core.ui

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.res.stringResource
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavController
import az.kendli.core.navigation.LoginRoute
import az.kendli.core.network.SessionManager
import org.koin.compose.koinInject

/** Shows [content] to signed-in users; guests see a short explanation and a "Daxil ol" button. */
@Composable
fun RequireSignIn(nav: NavController, reason: String, content: @Composable () -> Unit) {
    val session: SessionManager = koinInject()
    val signedIn by session.signedIn.collectAsStateWithLifecycle()
    when (signedIn) {
        null -> LoadingState()
        true -> content()
        false -> MessageState(
            title = stringResource(R.string.ui_signin_title),
            body = reason,
            actionText = stringResource(R.string.ui_signin_action),
            onAction = { nav.navigate(LoginRoute) },
            icon = Icons.Outlined.Lock,
        )
    }
}

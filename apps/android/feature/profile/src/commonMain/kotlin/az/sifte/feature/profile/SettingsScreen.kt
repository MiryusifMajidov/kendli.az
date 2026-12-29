package az.sifte.feature.profile

import androidx.compose.material.icons.outlined.Devices
import az.sifte.core.ui.appLanguage
import az.sifte.feature.profile.res.*
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.HelpOutline
import androidx.compose.material.icons.automirrored.outlined.Login
import androidx.compose.material.icons.automirrored.outlined.Logout
import androidx.compose.material.icons.outlined.DeleteForever
import androidx.compose.material.icons.outlined.Shield
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalUriHandler
import org.jetbrains.compose.resources.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavController
import az.sifte.core.designsystem.SifteColors
import az.sifte.core.navigation.LoginRoute
import az.sifte.core.ui.SifteTopBar
import az.sifte.core.ui.SecondaryButton
import az.sifte.core.ui.Segmented
import az.sifte.core.ui.clientConfig
import org.koin.compose.viewmodel.koinViewModel

@Composable
fun SettingsScreen(nav: NavController) {
    val vm: SettingsViewModel = koinViewModel()
    val state by vm.state.collectAsStateWithLifecycle()
    val uriHandler = LocalUriHandler.current
    val snackbar = remember { SnackbarHostState() }
    val promotions = clientConfig().promotions
    var deleteStep by rememberSaveable { mutableStateOf(0) }
    var confirmSignOut by rememberSaveable { mutableStateOf(false) }
    var confirmSignOutAll by rememberSaveable { mutableStateOf(false) }

    LaunchedEffect(state.leftAccount) { if (state.leftAccount) nav.popBackStack() }
    val errorText = state.error?.let { stringResource(it.messageRes()) }
    LaunchedEffect(state.error) {
        if (errorText != null) { snackbar.showSnackbar(errorText); vm.errorShown() }
    }

    Box(Modifier.fillMaxSize().background(SifteColors.Ground)) {
        Column(Modifier.fillMaxSize()) {
            SifteTopBar(title = stringResource(Res.string.profile_settings_title), onBack = { nav.popBackStack() })
            Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 16.dp)) {
                // Language
                SectionTitle(stringResource(Res.string.profile_settings_language))
                var lang by remember { mutableStateOf(appLanguage()) }
                Segmented(
                    options = listOf("az" to stringResource(Res.string.profile_lang_az), "ru" to stringResource(Res.string.profile_lang_ru)),
                    selected = lang,
                    onSelect = { chosen ->
                        if (chosen != lang) {
                            if (changeAppLanguage(chosen)) {
                                lang = chosen
                                vm.onLanguageChosen(chosen)
                            }
                        }
                    },
                )
                if (!changesLanguageInApp) {
                    Text(stringResource(Res.string.profile_lang_in_settings), style = MaterialTheme.typography.bodyLarge, color = SifteColors.Ink2, modifier = Modifier.padding(top = 6.dp))
                }

                // Text size
                SectionTitle(stringResource(Res.string.profile_settings_text_size), Modifier.padding(top = 12.dp))
                Segmented(
                    options = listOf(
                        TextSize.Normal to stringResource(Res.string.profile_text_normal),
                        TextSize.Large to stringResource(Res.string.profile_text_large),
                        TextSize.Huge to stringResource(Res.string.profile_text_huge),
                    ),
                    selected = state.textSize,
                    onSelect = vm::setTextSize,
                )
                Spacer(Modifier.height(10.dp))
                ProfileCard {
                    Text(stringResource(Res.string.profile_text_sample_label), style = MaterialTheme.typography.labelLarge, color = SifteColors.Muted)
                    Spacer(Modifier.height(4.dp))
                    Text(stringResource(Res.string.profile_text_sample_title), style = MaterialTheme.typography.titleMedium)
                    Text(stringResource(Res.string.profile_text_sample_body), style = MaterialTheme.typography.bodyLarge, color = SifteColors.Ink2)
                }

                if (state.signedIn) {
                    SectionTitle(stringResource(Res.string.profile_settings_notifications), Modifier.padding(top = 12.dp))
                    ProfileCard {
                        val prefs = state.prefs
                        when {
                            prefs != null -> notificationTypes(promotions).forEachIndexed { i, type ->
                                if (i > 0) HorizontalDivider(color = SifteColors.Line)
                                PrefRow(notificationLabel(type), prefs[type] ?: true) { vm.setPref(type, it) }
                            }
                            state.prefsLoading -> Box(Modifier.fillMaxWidth().padding(16.dp), contentAlignment = Alignment.Center) {
                                CircularProgressIndicator(color = SifteColors.Field)
                            }
                            else -> Column {
                                Text(stringResource((state.prefsError ?: ProfileError.Unknown).messageRes()), style = MaterialTheme.typography.bodyLarge, color = SifteColors.Danger)
                                Spacer(Modifier.height(8.dp))
                                SecondaryButton(stringResource(Res.string.profile_retry), onClick = vm::loadPrefs)
                            }
                        }
                    }
                }

                SectionTitle(stringResource(Res.string.profile_settings_account), Modifier.padding(top = 12.dp))
                ProfileCard {
                    MenuRow(Icons.AutoMirrored.Outlined.HelpOutline, stringResource(Res.string.profile_menu_help), { runCatching { uriHandler.openUri(HELP_URL) } })
                    HorizontalDivider(color = SifteColors.Line)
                    MenuRow(Icons.Outlined.Shield, stringResource(Res.string.profile_menu_privacy), { runCatching { uriHandler.openUri(PRIVACY_URL) } })
                    HorizontalDivider(color = SifteColors.Line)
                    if (state.signedIn) {
                        MenuRow(Icons.AutoMirrored.Outlined.Logout, stringResource(Res.string.profile_sign_out), { confirmSignOut = true })
                        HorizontalDivider(color = SifteColors.Line)
                        MenuRow(Icons.Outlined.Devices, stringResource(Res.string.profile_sign_out_all), { confirmSignOutAll = true })
                        HorizontalDivider(color = SifteColors.Line)
                        MenuRow(Icons.Outlined.DeleteForever, stringResource(Res.string.profile_delete_account), { deleteStep = 1 }, tint = SifteColors.Danger)
                    } else {
                        MenuRow(Icons.AutoMirrored.Outlined.Login, stringResource(Res.string.profile_sign_in), { nav.navigate(LoginRoute) })
                    }
                }
                if (state.signingOut || state.deleting) {
                    Box(Modifier.fillMaxWidth().padding(12.dp), contentAlignment = Alignment.Center) { CircularProgressIndicator(color = SifteColors.Field) }
                }

                Text(
                    stringResource(Res.string.profile_app_version, appVersion()),
                    style = MaterialTheme.typography.bodyLarge, color = SifteColors.Muted, textAlign = TextAlign.Center,
                    modifier = Modifier.fillMaxWidth().padding(vertical = 24.dp),
                )
            }
        }
        SnackbarHost(snackbar, Modifier.align(Alignment.BottomCenter).padding(16.dp))
    }

    if (confirmSignOut) {
        ConfirmDialog(
            title = stringResource(Res.string.profile_sign_out_title),
            body = stringResource(Res.string.profile_sign_out_body),
            confirmText = stringResource(Res.string.profile_sign_out),
            onConfirm = { confirmSignOut = false; vm.signOut() },
            onDismiss = { confirmSignOut = false },
        )
    }
    if (confirmSignOutAll) {
        ConfirmDialog(
            title = stringResource(Res.string.profile_sign_out_all_title),
            body = stringResource(Res.string.profile_sign_out_all_body),
            confirmText = stringResource(Res.string.profile_sign_out_all_confirm),
            onConfirm = { confirmSignOutAll = false; vm.signOutEverywhere() },
            onDismiss = { confirmSignOutAll = false },
        )
    }
    when (deleteStep) {
        1 -> ConfirmDialog(
            title = stringResource(Res.string.profile_delete_account_title),
            body = stringResource(Res.string.profile_delete_account_body),
            confirmText = stringResource(Res.string.profile_continue),
            onConfirm = { deleteStep = 2 },
            onDismiss = { deleteStep = 0 },
            danger = true,
        )
        2 -> ConfirmDialog(
            title = stringResource(Res.string.profile_delete_account_sure_title),
            body = stringResource(Res.string.profile_delete_account_sure_body),
            confirmText = stringResource(Res.string.profile_delete_account_confirm),
            onConfirm = { deleteStep = 0; vm.deleteAccount() },
            onDismiss = { deleteStep = 0 },
            danger = true,
        )
    }
}

@Composable
private fun PrefRow(label: String, checked: Boolean, onChange: (Boolean) -> Unit) {
    Row(
        Modifier.fillMaxWidth().heightIn(min = 56.dp).toggleable(value = checked, role = Role.Switch, onValueChange = onChange),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(label, style = MaterialTheme.typography.bodyLarge, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f).padding(end = 12.dp))
        Switch(
            checked = checked,
            onCheckedChange = null,
            colors = SwitchDefaults.colors(checkedTrackColor = SifteColors.Field, checkedThumbColor = Color.White, uncheckedBorderColor = SifteColors.Line),
        )
    }
}

@Composable
private fun notificationLabel(type: String): String = stringResource(
    when (type) {
        "message" -> Res.string.profile_notif_message
        "comment" -> Res.string.profile_notif_comment
        "listing_approved" -> Res.string.profile_notif_approved
        "listing_rejected" -> Res.string.profile_notif_rejected
        "listing_moved" -> Res.string.profile_notif_moved
        "price_dropped" -> Res.string.profile_notif_price
        "saved_search" -> Res.string.profile_notif_saved_search
        "promotion_expiring" -> Res.string.profile_notif_promotion
        "payment_succeeded" -> Res.string.profile_notif_payment
        else -> Res.string.profile_notif_verification
    },
)

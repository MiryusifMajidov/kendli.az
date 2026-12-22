package az.sifte.feature.profile

import az.sifte.feature.profile.res.*
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.OpenInNew
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.HourglassTop
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material.icons.outlined.RocketLaunch
import androidx.compose.material.icons.outlined.WorkspacePremium
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RadioButton
import androidx.compose.material3.RadioButtonDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalUriHandler
import org.jetbrains.compose.resources.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavController
import az.sifte.core.designsystem.SifteColors
import az.sifte.core.model.formatAzn
import az.sifte.core.ui.ErrorState
import az.sifte.core.ui.SifteTopBar
import az.sifte.core.ui.LoadingState
import az.sifte.core.ui.MessageState
import az.sifte.core.ui.PrimaryButton
import az.sifte.core.ui.SecondaryButton
import org.koin.compose.viewmodel.koinViewModel

@Composable
fun PromoteScreen(nav: NavController) {
    val vm: PromoteViewModel = koinViewModel()
    val state by vm.state.collectAsStateWithLifecycle()
    val uriHandler = LocalUriHandler.current

    LaunchedEffect(state.openUrl) {
        state.openUrl?.let { url ->
            runCatching { uriHandler.openUri(url) }
            vm.checkoutOpened()
        }
    }
    // Coming back from the bank page: look the payment up without waiting for a tap.
    LifecycleResumeEffect(Unit) {
        if (vm.state.value.phase is PromotePhase.AwaitingPayment) vm.check()
        onPauseOrDispose { }
    }

    Column(Modifier.fillMaxSize().background(SifteColors.Ground)) {
        // Not every server offers promotions; an empty price list means this one does not.
        SifteTopBar(title = stringResource(if (state.prices.isEmpty()) Res.string.profile_my_listings else Res.string.profile_promote_title), onBack = { nav.popBackStack() })
        when {
            state.loading -> LoadingState()
            state.loadError != null -> ErrorState(onRetry = vm::load)
            state.prices.isEmpty() -> MessageState(
                title = stringResource(Res.string.profile_promote_free_title),
                body = stringResource(Res.string.profile_promote_free_body),
                actionText = stringResource(Res.string.profile_back),
                onAction = { nav.popBackStack() },
            )
            !state.listingActive -> MessageState(
                title = stringResource(Res.string.profile_err_not_active),
                body = stringResource(Res.string.profile_promote_only_active),
                actionText = stringResource(Res.string.profile_back),
                onAction = { nav.popBackStack() },
            )
            else -> when (val phase = state.phase) {
                is PromotePhase.Done -> PromoteDone(phase.type) { nav.popBackStack() }
                is PromotePhase.AwaitingPayment -> AwaitingPayment(state, phase, vm)
                else -> Choose(state, vm)
            }
        }
    }
}

@Composable
private fun Choose(state: PromoteUiState, vm: PromoteViewModel) {
    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 8.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        state.listing?.let { Text(it.title, style = MaterialTheme.typography.titleLarge, maxLines = 2) }
        Text(stringResource(Res.string.profile_promote_intro), style = MaterialTheme.typography.bodyLarge, color = SifteColors.Ink2)
        Column(Modifier.selectableGroup(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            state.prices.forEach { p ->
                PromotionOption(p, selected = p.type == state.selected, onSelect = { vm.select(p.type) })
            }
        }
        state.error?.let { Text(stringResource(it.messageRes()), color = SifteColors.Danger, style = MaterialTheme.typography.bodyLarge) }
        val price = state.selectedPrice
        PrimaryButton(
            text = price?.let { stringResource(Res.string.profile_promote_pay, formatAzn(it.amountQ)) } ?: stringResource(Res.string.profile_promote_choose),
            onClick = vm::pay,
            enabled = price != null,
            loading = state.phase == PromotePhase.Paying,
        )
        NoteBox(stringResource(Res.string.profile_promote_note), Icons.Outlined.Info, SifteColors.Line.copy(alpha = 0.6f), SifteColors.Ink2)
        Spacer(Modifier.height(16.dp))
    }
}

@Composable
private fun PromotionOption(p: PromotionPrice, selected: Boolean, onSelect: () -> Unit) {
    val isVip = p.type != "bump"
    Surface(
        modifier = Modifier.fillMaxWidth().selectable(selected = selected, onClick = onSelect, role = Role.RadioButton),
        shape = RoundedCornerShape(18.dp),
        color = if (selected) SifteColors.FieldSoft else Color.White,
        border = BorderStroke(if (selected) 2.dp else 1.dp, if (selected) SifteColors.Field else SifteColors.Line),
    ) {
        Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(
                Modifier.size(44.dp).background(if (isVip) SifteColors.Wheat.copy(alpha = 0.3f) else SifteColors.FieldSoft, CircleShape),
                contentAlignment = Alignment.Center,
            ) {
                Icon(
                    if (isVip) Icons.Outlined.WorkspacePremium else Icons.Outlined.RocketLaunch,
                    contentDescription = null,
                    tint = if (isVip) SifteColors.Ink else SifteColors.Field,
                )
            }
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Text(promotionTitle(p.type), style = MaterialTheme.typography.titleMedium)
                Text(promotionBody(p.type), style = MaterialTheme.typography.bodyLarge, fontSize = 16.sp, color = SifteColors.Ink2)
                Text(formatAzn(p.amountQ), style = MaterialTheme.typography.titleMedium, color = SifteColors.Field, modifier = Modifier.padding(top = 4.dp))
            }
            RadioButton(selected = selected, onClick = null, colors = RadioButtonDefaults.colors(selectedColor = SifteColors.Field))
        }
    }
}

@Composable
private fun promotionTitle(type: String) = stringResource(
    when (type) {
        "vip7" -> Res.string.profile_promo_vip7
        "vip30" -> Res.string.profile_promo_vip30
        else -> Res.string.profile_promo_bump
    },
)

@Composable
private fun promotionBody(type: String) = stringResource(
    when (type) {
        "vip7" -> Res.string.profile_promo_vip7_body
        "vip30" -> Res.string.profile_promo_vip30_body
        else -> Res.string.profile_promo_bump_body
    },
)

@Composable
private fun AwaitingPayment(state: PromoteUiState, phase: PromotePhase.AwaitingPayment, vm: PromoteViewModel) {
    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Icon(Icons.Outlined.HourglassTop, contentDescription = null, tint = SifteColors.Field, modifier = Modifier.size(56.dp))
        Text(stringResource(Res.string.profile_promote_return), style = MaterialTheme.typography.titleLarge, textAlign = TextAlign.Center)
        Text(stringResource(Res.string.profile_promote_return_body), style = MaterialTheme.typography.bodyLarge, color = SifteColors.Ink2, textAlign = TextAlign.Center)
        if (phase.stillWaiting) {
            NoteBox(stringResource(Res.string.profile_promote_still_waiting), Icons.Outlined.Info, SifteColors.Wheat.copy(alpha = 0.25f), SifteColors.Ink)
        }
        state.error?.let { Text(stringResource(it.messageRes()), color = SifteColors.Danger, style = MaterialTheme.typography.bodyLarge) }
        PrimaryButton(stringResource(Res.string.profile_promote_check), onClick = vm::check, loading = state.checking, icon = Icons.Outlined.Refresh)
        SecondaryButton(stringResource(Res.string.profile_promote_reopen), onClick = vm::reopenCheckout, modifier = Modifier.fillMaxWidth(), icon = Icons.AutoMirrored.Outlined.OpenInNew)
        TextButton(onClick = vm::cancelWaiting, modifier = Modifier.heightIn(min = 48.dp)) {
            Text(stringResource(Res.string.profile_promote_other), color = SifteColors.Ink2, fontSize = 16.sp)
        }
    }
}

@Composable
private fun PromoteDone(type: String, onClose: () -> Unit) {
    Column(
        Modifier.fillMaxSize().padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        Icon(Icons.Outlined.CheckCircle, contentDescription = null, tint = SifteColors.Field, modifier = Modifier.size(72.dp))
        Spacer(Modifier.height(12.dp))
        Text(stringResource(Res.string.profile_promote_done), style = MaterialTheme.typography.headlineMedium, fontSize = 24.sp, textAlign = TextAlign.Center)
        Spacer(Modifier.height(6.dp))
        Text(
            stringResource(if (type == "bump") Res.string.profile_promote_done_bump else Res.string.profile_promote_done_vip),
            style = MaterialTheme.typography.bodyLarge, color = SifteColors.Ink2, textAlign = TextAlign.Center,
        )
        Spacer(Modifier.height(24.dp))
        PrimaryButton(stringResource(Res.string.profile_done), onClick = onClose)
    }
}

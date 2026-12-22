package az.sifte.feature.profile

import az.sifte.feature.profile.res.*
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.Chat
import androidx.compose.material.icons.outlined.Edit
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material.icons.outlined.Phone
import androidx.compose.material.icons.outlined.RocketLaunch
import androidx.compose.material.icons.outlined.Sell
import androidx.compose.material.icons.outlined.Visibility
import androidx.compose.material.icons.outlined.Whatsapp
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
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
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import org.jetbrains.compose.resources.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavController
import az.sifte.core.designsystem.SifteColors
import az.sifte.core.navigation.EditListingRoute
import az.sifte.core.navigation.PromoteRoute
import az.sifte.core.ui.ErrorState
import az.sifte.core.ui.SifteTopBar
import az.sifte.core.ui.LoadingState
import az.sifte.core.ui.PrimaryButton
import az.sifte.core.ui.SecondaryButton
import az.sifte.core.ui.clientConfig
import org.koin.compose.viewmodel.koinViewModel
import org.koin.core.parameter.parametersOf

@Composable
fun StatsScreen(nav: NavController, listingId: String) {
    val vm: StatsViewModel = koinViewModel { parametersOf(listingId) }
    val state by vm.state.collectAsStateWithLifecycle()
    val snackbar = remember { SnackbarHostState() }
    var confirmSold by rememberSaveable { mutableStateOf(false) }
    val promotions = clientConfig().promotions

    val actionError = state.actionError?.let { stringResource(it.messageRes()) }
    LaunchedEffect(state.actionError) {
        if (actionError != null) { snackbar.showSnackbar(actionError); vm.actionErrorShown() }
    }
    val soldText = stringResource(Res.string.profile_notice_sold_stats)
    LaunchedEffect(state.soldNotice) {
        if (state.soldNotice) { snackbar.showSnackbar(soldText); vm.soldNoticeShown() }
    }

    RefreshWhenStale(state.loadedAt) { vm.refresh(quiet = true) }
    // Back from editing this listing: show the new title and status.
    RefreshRequests(nav, onRequest = { vm.refresh(quiet = true) })

    Box(Modifier.fillMaxSize()) {
    Column(Modifier.fillMaxSize().background(SifteColors.Ground)) {
        SifteTopBar(title = stringResource(Res.string.profile_stats_title), onBack = { nav.popBackStack() })
        val stats = state.stats
        SiftePullToRefresh(isRefreshing = state.refreshing, onRefresh = { vm.refresh() }, modifier = Modifier.fillMaxSize()) {
            when {
                state.loading && stats == null -> LoadingState()
                stats == null -> PullableColumn { ErrorState(onRetry = vm::load) }
                else -> Column(
                    Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 8.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    state.listing?.let { l ->
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(l.title, style = MaterialTheme.typography.titleLarge, modifier = Modifier.weight(1f), maxLines = 2)
                            Spacer(Modifier.padding(4.dp))
                            StatusBadge(ListingStatus.of(l.status))
                        }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        StatTile(stringResource(Res.string.profile_stats_views), stats.totals.views.toString(), Modifier.weight(1f), Icons.Outlined.Visibility)
                        StatTile(stringResource(Res.string.profile_stats_calls), stats.totals.phoneClicks.toString(), Modifier.weight(1f), Icons.Outlined.Phone)
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        StatTile(stringResource(Res.string.profile_stats_whatsapp), stats.totals.whatsappClicks.toString(), Modifier.weight(1f), Icons.Outlined.Whatsapp)
                        StatTile(stringResource(Res.string.profile_stats_messages), stats.totals.messages.toString(), Modifier.weight(1f), Icons.AutoMirrored.Outlined.Chat)
                    }
                    NoteBox(stringResource(Res.string.profile_stats_private_note), Icons.Outlined.Lock, SifteColors.Line.copy(alpha = 0.6f), SifteColors.Ink2)

                    ProfileCard {
                        Text(stringResource(Res.string.profile_stats_week), style = MaterialTheme.typography.titleMedium)
                        Text(
                            stringResource(Res.string.profile_stats_today, stats.today.views),
                            style = MaterialTheme.typography.bodyLarge, color = SifteColors.Ink2,
                        )
                        Spacer(Modifier.height(12.dp))
                        WeekChart(stats.daily)
                    }

                    val status = state.status
                    if (promotions && status != null && canPromote(status)) {
                        PrimaryButton(stringResource(Res.string.profile_action_promote), onClick = { nav.navigate(PromoteRoute(listingId)) }, icon = Icons.Outlined.RocketLaunch)
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        if (status == null || canEdit(status)) {
                            SecondaryButton(stringResource(Res.string.profile_action_edit), onClick = { nav.navigate(EditListingRoute(listingId)) }, modifier = Modifier.weight(1f), icon = Icons.Outlined.Edit)
                        }
                        if (status != null && canMarkSold(status)) {
                            SecondaryButton(stringResource(Res.string.profile_action_sold), onClick = { confirmSold = true }, modifier = Modifier.weight(1f), enabled = !state.markingSold, icon = Icons.Outlined.Sell)
                        }
                    }
                    Spacer(Modifier.height(16.dp))
                }
            }
        }
    }
    SnackbarHost(snackbar, Modifier.align(Alignment.BottomCenter).padding(16.dp))
    }

    if (confirmSold) {
        ConfirmDialog(
            title = stringResource(Res.string.profile_sold_title),
            body = stringResource(Res.string.profile_sold_body),
            confirmText = stringResource(Res.string.profile_action_sold),
            onConfirm = { confirmSold = false; vm.markSold() },
            onDismiss = { confirmSold = false },
        )
    }
}

/** Seven bars of daily views with the number above and the date below; read out as one sentence. */
@Composable
private fun WeekChart(daily: List<StatCounts>) {
    val days = daily.takeLast(7)
    val values = days.map { it.views }
    val fractions = barFractions(values)
    val total = values.sum()
    val best = days.maxByOrNull { it.views }
    val summary = if (best == null || total == 0) stringResource(Res.string.profile_stats_week_none)
    else stringResource(Res.string.profile_stats_week_summary, total, dayLabel(best.day), best.views)
    val barColor = SifteColors.Field
    val emptyColor = SifteColors.Line

    Column(Modifier.fillMaxWidth().clearAndSetSemantics { contentDescription = summary }) {
        Row(Modifier.fillMaxWidth()) {
            values.forEach { v ->
                Text(v.toString(), fontSize = 14.sp, color = SifteColors.Ink2, textAlign = TextAlign.Center, modifier = Modifier.weight(1f))
            }
        }
        Canvas(Modifier.fillMaxWidth().height(120.dp).padding(top = 4.dp)) {
            if (fractions.isEmpty()) return@Canvas
            val slot = size.width / fractions.size
            val barWidth = slot * 0.56f
            val minBar = 4.dp.toPx()
            fractions.forEachIndexed { i, f ->
                val h = if (f <= 0f) minBar else maxOf(minBar, f * size.height)
                drawRoundRect(
                    color = if (f <= 0f) emptyColor else barColor,
                    topLeft = Offset(i * slot + (slot - barWidth) / 2f, size.height - h),
                    size = Size(barWidth, h),
                    cornerRadius = CornerRadius(6.dp.toPx(), 6.dp.toPx()),
                )
            }
        }
        Row(Modifier.fillMaxWidth().padding(top = 6.dp)) {
            days.forEach { d ->
                Text(dayLabel(d.day), fontSize = 13.sp, color = SifteColors.Muted, textAlign = TextAlign.Center, modifier = Modifier.weight(1f))
            }
        }
        Spacer(Modifier.height(8.dp))
        Text(summary, style = MaterialTheme.typography.bodyLarge, color = SifteColors.Ink)
    }
}

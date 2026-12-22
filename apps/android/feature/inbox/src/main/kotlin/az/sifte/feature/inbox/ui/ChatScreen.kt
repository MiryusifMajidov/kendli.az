package az.sifte.feature.inbox.ui

import android.Manifest
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.automirrored.outlined.KeyboardArrowRight
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Verified
import androidx.compose.material.icons.outlined.Block
import androidx.compose.material.icons.outlined.Call
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.Done
import androidx.compose.material.icons.outlined.DoneAll
import androidx.compose.material.icons.outlined.ErrorOutline
import androidx.compose.material.icons.outlined.Flag
import androidx.compose.material.icons.outlined.MoreVert
import androidx.compose.material.icons.outlined.Schedule
import androidx.compose.material.icons.outlined.Shield
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.painter.ColorPainter
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavController
import az.sifte.core.designsystem.SifteColors
import az.sifte.core.ui.localizedMainPrice
import az.sifte.core.navigation.ListingRoute
import az.sifte.core.navigation.ReportRoute
import az.sifte.core.navigation.SellerRoute
import az.sifte.core.ui.SifteChip
import az.sifte.core.ui.LoadingState
import az.sifte.core.ui.clientConfig
import az.sifte.core.ui.MessageState
import az.sifte.core.ui.RequireSignIn
import az.sifte.feature.inbox.R
import az.sifte.feature.inbox.logic.ChatItem
import az.sifte.feature.inbox.logic.ChatMessage
import az.sifte.feature.inbox.logic.InboxError
import az.sifte.feature.inbox.logic.LOCAL_PREFIX
import az.sifte.feature.inbox.logic.MessageKind
import az.sifte.feature.inbox.logic.SendStatus
import az.sifte.feature.inbox.logic.buildChatItems
import az.sifte.feature.inbox.logic.clockText
import az.sifte.feature.inbox.logic.durationText
import coil3.compose.AsyncImage
import java.util.TimeZone
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.filter
import kotlinx.coroutines.launch
import org.koin.compose.viewmodel.koinViewModel

/** One conversation about one listing. */
@Composable
fun ChatScreen(nav: NavController) {
    RequireSignIn(nav, stringResource(R.string.inbox_signin_reason)) {
        ChatContent(nav, koinViewModel())
    }
}

@Composable
private fun ChatContent(nav: NavController, vm: ChatViewModel) {
    val state by vm.state.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val snackbar = remember { SnackbarHostState() }
    val scope = rememberCoroutineScope()
    val player = rememberVoicePlayer()
    val recorder = remember { VoiceRecorder(context.applicationContext) }
    var recording by remember { mutableStateOf(false) }
    var maxReached by remember { mutableStateOf(false) }
    var elapsedMs by remember { mutableLongStateOf(0L) }
    var showMicRationale by remember { mutableStateOf(false) }
    var confirmBlock by remember { mutableStateOf(false) }
    var showSafety by rememberSaveable { mutableStateOf(true) }

    fun toast(text: String) {
        scope.launch { snackbar.showSnackbar(text) }
    }

    fun startRecording() {
        player.stop()
        maxReached = false
        if (recorder.start(onMaxReached = { maxReached = true })) {
            elapsedMs = 0L
            recording = true
        } else {
            toast(context.getString(R.string.inbox_mic_failed))
        }
    }

    fun finishRecording() {
        recording = false
        recorder.stop()?.let { (file, duration) -> vm.sendVoice(file, duration) }
    }

    fun cancelRecording() {
        recording = false
        recorder.cancel()
    }

    val micPermission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) startRecording() else toast(context.getString(R.string.inbox_mic_denied))
    }

    fun onMicTap() {
        val granted = ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
        if (granted) startRecording() else showMicRationale = true
    }

    LaunchedEffect(recording) {
        while (recording) {
            elapsedMs = recorder.elapsedMs()
            delay(200)
        }
    }
    LaunchedEffect(maxReached) {
        if (maxReached && recording) finishRecording()
    }
    DisposableEffect(recorder) { onDispose { recorder.cancel() } }
    LifecycleResumeEffect(vm) {
        vm.setVisible(true)
        onPauseOrDispose {
            vm.setVisible(false)
            player.stop()
            if (recording) cancelRecording()
        }
    }
    LaunchedEffect(vm) {
        vm.effects.collect { effect ->
            when (effect) {
                is ChatEffect.Dial -> try {
                    context.startActivity(Intent(Intent.ACTION_DIAL, Uri.parse("tel:" + Uri.encode(effect.phone))))
                } catch (e: ActivityNotFoundException) {
                    snackbar.showSnackbar(context.getString(R.string.inbox_no_dialer))
                }
                is ChatEffect.Toast -> snackbar.showSnackbar(context.getString(effect.error.messageRes()))
                is ChatEffect.Notice -> snackbar.showSnackbar(
                    context.getString(
                        when (effect.notice) {
                            ChatNotice.VoiceTooShort -> R.string.inbox_voice_too_short
                            ChatNotice.Blocked -> R.string.inbox_blocked_done
                            ChatNotice.Unblocked -> R.string.inbox_unblocked_done
                        },
                    ),
                )
            }
        }
    }

    RefreshWhenStale(state.loadedAt, vm::refreshQuietly)

    Box(Modifier.fillMaxSize().background(SifteColors.Ground)) {
        Column(Modifier.fillMaxSize().imePadding()) {
            val header = state.header
            ChatTopBar(
                state = state,
                onBack = { nav.popBackStack() },
                onOpenSeller = { header?.let { nav.navigate(SellerRoute(it.otherId)) } },
                onCall = vm::call,
                onReport = { header?.let { nav.navigate(ReportRoute("user", it.otherId)) } },
                onBlock = { confirmBlock = true },
                onUnblock = vm::unblock,
            )
            when {
                state.loading -> LoadingState(Modifier.weight(1f))
                state.error != null || header == null -> {
                    val error = state.error ?: InboxError.Generic
                    SiftePullToRefresh(isRefreshing = false, onRefresh = vm::refresh, modifier = Modifier.weight(1f).fillMaxWidth()) {
                        PullableColumn {
                            MessageState(
                                title = stringResource(R.string.inbox_err_title),
                                body = stringResource(error.messageRes()),
                                actionText = if (error == InboxError.ConversationNotFound) null else stringResource(R.string.inbox_retry),
                                onAction = vm::load,
                            )
                        }
                    }
                }
                else -> {
                    ListingMiniCard(header, onClick = { nav.navigate(ListingRoute(header.listingId)) })
                    if (showSafety) SafetyBanner(onClose = { showSafety = false })
                    // Pull down at the top of the thread (the oldest messages) to fetch the newest again.
                    SiftePullToRefresh(isRefreshing = state.refreshing, onRefresh = vm::refresh, modifier = Modifier.weight(1f).fillMaxWidth()) {
                        MessagesList(
                            state = state,
                            player = player,
                            onRetry = vm::retry,
                            onDiscard = vm::discard,
                            onReportMessage = { nav.navigate(ReportRoute("message", it)) },
                            onLoadOlder = vm::loadOlder,
                            modifier = Modifier.fillMaxSize(),
                        )
                    }
                    if (state.blockedByMe) {
                        BlockedBar(onUnblock = vm::unblock, busy = state.blocking)
                    } else {
                        Composer(
                            draft = state.draft,
                            recording = recording,
                            elapsedMs = elapsedMs,
                            onDraftChange = vm::onDraftChange,
                            onSend = vm::sendDraft,
                            onQuickReply = vm::sendQuickReply,
                            onMic = ::onMicTap,
                            onCancelRecording = ::cancelRecording,
                            onFinishRecording = ::finishRecording,
                        )
                    }
                }
            }
        }
        // imePadding keeps messages (e.g. "no phone on a sample listing") above an open keyboard.
        SnackbarHost(snackbar, Modifier.align(Alignment.BottomCenter).navigationBarsPadding().imePadding().padding(bottom = 96.dp))
    }

    if (showMicRationale) {
        AlertDialog(
            onDismissRequest = { showMicRationale = false },
            icon = { Icon(Icons.Filled.Mic, contentDescription = null, tint = SifteColors.Field) },
            title = { Text(stringResource(R.string.inbox_mic_title)) },
            text = { Text(stringResource(R.string.inbox_mic_body), fontSize = 17.sp) },
            confirmButton = {
                TextButton(onClick = { showMicRationale = false; micPermission.launch(Manifest.permission.RECORD_AUDIO) }, modifier = Modifier.heightIn(min = 48.dp)) {
                    Text(stringResource(R.string.inbox_mic_continue), color = SifteColors.Field, fontSize = 16.sp, fontWeight = FontWeight.Bold)
                }
            },
            dismissButton = {
                TextButton(onClick = { showMicRationale = false }, modifier = Modifier.heightIn(min = 48.dp)) {
                    Text(stringResource(R.string.inbox_cancel), color = SifteColors.Ink2, fontSize = 16.sp)
                }
            },
            containerColor = Color.White,
        )
    }
    if (confirmBlock) {
        AlertDialog(
            onDismissRequest = { confirmBlock = false },
            icon = { Icon(Icons.Outlined.Block, contentDescription = null, tint = SifteColors.Danger) },
            title = { Text(stringResource(R.string.inbox_block_confirm_title)) },
            text = { Text(stringResource(R.string.inbox_block_confirm_body), fontSize = 17.sp) },
            confirmButton = {
                TextButton(onClick = { confirmBlock = false; vm.block() }, modifier = Modifier.heightIn(min = 48.dp)) {
                    Text(stringResource(R.string.inbox_block), color = SifteColors.Danger, fontSize = 16.sp, fontWeight = FontWeight.Bold)
                }
            },
            dismissButton = {
                TextButton(onClick = { confirmBlock = false }, modifier = Modifier.heightIn(min = 48.dp)) {
                    Text(stringResource(R.string.inbox_cancel), color = SifteColors.Ink2, fontSize = 16.sp)
                }
            },
            containerColor = Color.White,
        )
    }
}

// --- Header ---

@Composable
private fun ChatTopBar(
    state: ChatUiState,
    onBack: () -> Unit,
    onOpenSeller: () -> Unit,
    onCall: () -> Unit,
    onReport: () -> Unit,
    onBlock: () -> Unit,
    onUnblock: () -> Unit,
) {
    val header = state.header
    var menuOpen by remember { mutableStateOf(false) }
    Row(
        Modifier.fillMaxWidth().background(Color.White).statusBarsPadding().heightIn(min = 64.dp).padding(horizontal = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        IconButton(onClick = onBack, modifier = Modifier.size(48.dp)) {
            Icon(Icons.AutoMirrored.Outlined.ArrowBack, contentDescription = stringResource(R.string.inbox_back))
        }
        Column(
            Modifier
                .weight(1f)
                .clip(RoundedCornerShape(8.dp))
                .clickable(enabled = header != null && !header.otherDeleted, onClick = onOpenSeller)
                .heightIn(min = 48.dp)
                .padding(horizontal = 8.dp),
            verticalArrangement = Arrangement.Center,
        ) {
            if (header != null) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        personName(header.otherName, header.otherDeleted),
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f, fill = false),
                    )
                    if (header.verified) {
                        Spacer(Modifier.width(4.dp))
                        Icon(Icons.Filled.Verified, contentDescription = stringResource(R.string.inbox_verified), tint = SifteColors.Verify, modifier = Modifier.size(18.dp))
                    }
                }
                if (state.otherTyping) {
                    Text(stringResource(R.string.inbox_typing), color = SifteColors.Field, fontSize = 14.sp)
                }
            }
        }
        if (header != null && state.canCall && !state.blockedByMe) {
            Surface(
                onClick = onCall,
                enabled = !state.calling,
                shape = RoundedCornerShape(50),
                color = SifteColors.Field,
                modifier = Modifier.heightIn(min = 48.dp),
            ) {
                Row(Modifier.padding(horizontal = 14.dp, vertical = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                    if (state.calling) {
                        CircularProgressIndicator(Modifier.size(20.dp), color = Color.White, strokeWidth = 2.dp)
                    } else {
                        Icon(Icons.Outlined.Call, contentDescription = null, tint = Color.White, modifier = Modifier.size(20.dp))
                    }
                    Spacer(Modifier.width(6.dp))
                    Text(stringResource(R.string.inbox_call), color = Color.White, fontWeight = FontWeight.Bold, fontSize = 16.sp)
                }
            }
        }
        if (header != null) {
            Box {
                IconButton(onClick = { menuOpen = true }, modifier = Modifier.size(48.dp)) {
                    Icon(Icons.Outlined.MoreVert, contentDescription = stringResource(R.string.inbox_more))
                }
                DropdownMenu(expanded = menuOpen, onDismissRequest = { menuOpen = false }, containerColor = Color.White) {
                    DropdownMenuItem(
                        text = { Text(stringResource(R.string.inbox_report), fontSize = 17.sp) },
                        leadingIcon = { Icon(Icons.Outlined.Flag, contentDescription = null) },
                        onClick = { menuOpen = false; onReport() },
                        modifier = Modifier.heightIn(min = 52.dp),
                    )
                    DropdownMenuItem(
                        text = {
                            Text(
                                stringResource(if (state.blockedByMe) R.string.inbox_unblock else R.string.inbox_block),
                                fontSize = 17.sp,
                                color = if (state.blockedByMe) SifteColors.Ink else SifteColors.Danger,
                            )
                        },
                        leadingIcon = { Icon(Icons.Outlined.Block, contentDescription = null, tint = if (state.blockedByMe) SifteColors.Ink else SifteColors.Danger) },
                        enabled = !state.blocking,
                        onClick = { menuOpen = false; if (state.blockedByMe) onUnblock() else onBlock() },
                        modifier = Modifier.heightIn(min = 52.dp),
                    )
                }
            }
        }
    }
    HorizontalDivider(color = SifteColors.Line)
}

@Composable
private fun ListingMiniCard(header: ChatHeader, onClick: () -> Unit) {
    Row(
        Modifier
            .fillMaxWidth()
            .background(Color.White)
            .clickable(onClick = onClick)
            .heightIn(min = 64.dp)
            .padding(horizontal = 16.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        AsyncImage(
            model = header.listingPhotoUrl,
            contentDescription = null,
            placeholder = ColorPainter(SifteColors.Line),
            error = ColorPainter(SifteColors.Line),
            fallback = ColorPainter(SifteColors.Line),
            contentScale = ContentScale.Crop,
            modifier = Modifier.size(48.dp).clip(RoundedCornerShape(10.dp)),
        )
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) {
            Text(header.listingTitle, fontSize = 16.sp, maxLines = 1, overflow = TextOverflow.Ellipsis, color = SifteColors.Ink)
            Text(
                localizedMainPrice(header.listingPriceQ, header.listingUnitQ, header.listingUnit, header.listingQuantity)
                    ?: stringResource(R.string.inbox_negotiable),
                fontSize = 16.sp,
                fontWeight = FontWeight.Bold,
                color = SifteColors.Field,
            )
        }
        Text(stringResource(R.string.inbox_open_listing), color = SifteColors.Field, fontWeight = FontWeight.SemiBold, fontSize = 16.sp)
        Icon(Icons.AutoMirrored.Outlined.KeyboardArrowRight, contentDescription = null, tint = SifteColors.Field)
    }
    HorizontalDivider(color = SifteColors.Line)
}

@Composable
private fun SafetyBanner(onClose: () -> Unit) {
    Row(
        Modifier
            .fillMaxWidth()
            .padding(horizontal = 12.dp, vertical = 8.dp)
            .background(SifteColors.Wheat.copy(alpha = 0.18f), RoundedCornerShape(12.dp))
            .padding(start = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(Icons.Outlined.Shield, contentDescription = null, tint = SifteColors.Ink2, modifier = Modifier.size(22.dp))
        Spacer(Modifier.width(10.dp))
        Text(stringResource(R.string.inbox_safety), color = SifteColors.Ink, fontSize = 16.sp, modifier = Modifier.weight(1f).padding(vertical = 8.dp))
        IconButton(onClick = onClose, modifier = Modifier.size(48.dp)) {
            Icon(Icons.Outlined.Close, contentDescription = stringResource(R.string.inbox_close), tint = SifteColors.Muted)
        }
    }
}

@Composable
private fun BlockedBar(onUnblock: () -> Unit, busy: Boolean) {
    Row(
        Modifier.fillMaxWidth().background(Color.White).navigationBarsPadding().padding(horizontal = 16.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(Icons.Outlined.Block, contentDescription = null, tint = SifteColors.Danger)
        Spacer(Modifier.width(10.dp))
        Text(stringResource(R.string.inbox_blocked_banner), fontSize = 16.sp, modifier = Modifier.weight(1f))
        TextButton(onClick = onUnblock, enabled = !busy, modifier = Modifier.heightIn(min = 48.dp)) {
            Text(stringResource(R.string.inbox_unblock), color = SifteColors.Field, fontWeight = FontWeight.Bold, fontSize = 16.sp)
        }
    }
}

// --- Messages ---

@Composable
private fun MessagesList(
    state: ChatUiState,
    player: VoicePlayer,
    onRetry: (String) -> Unit,
    onDiscard: (String) -> Unit,
    onReportMessage: (String) -> Unit,
    onLoadOlder: () -> Unit,
    modifier: Modifier,
) {
    val myId = state.myId.orEmpty()
    val zone = remember { TimeZone.getDefault() }
    val rows = remember(state.messages, myId) { buildChatItems(state.messages, myId, System.currentTimeMillis(), zone) }
    val listState = rememberLazyListState()

    // Newest message at the bottom: follow it when the user is already there or just sent something.
    val newest = state.messages.firstOrNull()
    LaunchedEffect(newest?.id) {
        if (newest != null && (listState.firstVisibleItemIndex <= 2 || newest.senderId == myId)) listState.animateScrollToItem(0)
    }
    LaunchedEffect(listState, state.nextCursor) {
        if (state.nextCursor == null) return@LaunchedEffect
        snapshotFlow {
            val info = listState.layoutInfo
            info.totalItemsCount > 0 && (info.visibleItemsInfo.lastOrNull()?.index ?: 0) >= info.totalItemsCount - 5
        }.distinctUntilChanged().filter { it }.collect { onLoadOlder() }
    }

    LazyColumn(
        modifier = modifier.fillMaxWidth(),
        state = listState,
        reverseLayout = true,
        contentPadding = PaddingValues(vertical = 8.dp),
    ) {
        items(rows, key = { it.key }) { item ->
            when (item) {
                is ChatItem.Bubble -> MessageBubble(
                    message = item.message,
                    mine = item.mine,
                    zone = zone,
                    player = player,
                    onRetry = onRetry,
                    onDiscard = onDiscard,
                    onReport = onReportMessage,
                )
                is ChatItem.DaySeparator -> DaySeparator(item.label.text())
            }
        }
        if (state.loadingOlder) {
            item(key = "older") {
                Box(Modifier.fillMaxWidth().padding(12.dp), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator(color = SifteColors.Field, modifier = Modifier.size(28.dp))
                }
            }
        }
    }
}

@Composable
private fun DaySeparator(text: String) {
    Box(Modifier.fillMaxWidth().padding(vertical = 10.dp), contentAlignment = Alignment.Center) {
        Text(
            text,
            color = SifteColors.Ink2,
            fontSize = 14.sp,
            fontWeight = FontWeight.SemiBold,
            modifier = Modifier.background(SifteColors.Line, RoundedCornerShape(50)).padding(horizontal = 14.dp, vertical = 5.dp),
        )
    }
}

@Composable
private fun MessageBubble(
    message: ChatMessage,
    mine: Boolean,
    zone: TimeZone,
    player: VoicePlayer,
    onRetry: (String) -> Unit,
    onDiscard: (String) -> Unit,
    onReport: (String) -> Unit,
) {
    var menuOpen by remember { mutableStateOf(false) }
    val failed = message.status == SendStatus.Failed
    val shape = RoundedCornerShape(
        topStart = 18.dp,
        topEnd = 18.dp,
        bottomStart = if (mine) 18.dp else 4.dp,
        bottomEnd = if (mine) 4.dp else 18.dp,
    )
    val content = if (mine) Color.White else SifteColors.Ink
    val meta = if (mine) Color.White.copy(alpha = 0.85f) else SifteColors.Muted

    Column(
        Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 3.dp),
        horizontalAlignment = if (mine) Alignment.End else Alignment.Start,
    ) {
        Box {
            Column(
                Modifier
                    .widthIn(max = 320.dp)
                    .clip(shape)
                    .background(if (mine) SifteColors.Field else Color.White)
                    .then(if (mine) Modifier else Modifier.border(BorderStroke(1.dp, SifteColors.Line), shape))
                    .clickable(enabled = !mine || failed) { if (failed) onRetry(message.id) else menuOpen = true }
                    .padding(horizontal = 14.dp, vertical = 9.dp),
            ) {
                when (message.kind) {
                    MessageKind.Text -> Text(message.body.orEmpty(), color = content, fontSize = 17.sp, lineHeight = 23.sp)
                    MessageKind.Voice -> VoiceContent(message, mine, player)
                    MessageKind.Image -> AsyncImage(
                        model = message.mediaUrl,
                        contentDescription = stringResource(R.string.inbox_photo),
                        placeholder = ColorPainter(SifteColors.Line),
                        error = ColorPainter(SifteColors.Line),
                        contentScale = ContentScale.Crop,
                        modifier = Modifier.size(220.dp).clip(RoundedCornerShape(12.dp)),
                    )
                    MessageKind.Other -> Text(stringResource(R.string.inbox_unsupported_message), color = content, fontSize = 16.sp)
                }
                Row(Modifier.align(Alignment.End).padding(top = 2.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(clockText(message.createdAtMs, zone), color = meta, fontSize = 13.sp)
                    if (mine) {
                        Spacer(Modifier.width(4.dp))
                        StatusIcon(message, meta)
                    }
                }
            }
            if (!mine) {
                DropdownMenu(expanded = menuOpen, onDismissRequest = { menuOpen = false }, containerColor = Color.White) {
                    DropdownMenuItem(
                        text = { Text(stringResource(R.string.inbox_report_message), fontSize = 17.sp) },
                        leadingIcon = { Icon(Icons.Outlined.Flag, contentDescription = null) },
                        onClick = { menuOpen = false; onReport(message.id) },
                        modifier = Modifier.heightIn(min = 52.dp),
                    )
                }
            }
        }
        if (failed && message.id.startsWith(LOCAL_PREFIX)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Outlined.ErrorOutline, contentDescription = null, tint = SifteColors.Danger, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(4.dp))
                Text(stringResource(R.string.inbox_not_sent), color = SifteColors.Danger, fontSize = 16.sp)
                TextButton(onClick = { onRetry(message.id) }, modifier = Modifier.heightIn(min = 48.dp)) {
                    Text(stringResource(R.string.inbox_resend), color = SifteColors.Field, fontWeight = FontWeight.Bold, fontSize = 16.sp)
                }
                TextButton(onClick = { onDiscard(message.id) }, modifier = Modifier.heightIn(min = 48.dp)) {
                    Text(stringResource(R.string.inbox_delete), color = SifteColors.Ink2, fontSize = 16.sp)
                }
            }
        }
    }
}

@Composable
private fun StatusIcon(message: ChatMessage, tint: Color) {
    val (icon, label) = when {
        message.status == SendStatus.Sending -> Icons.Outlined.Schedule to stringResource(R.string.inbox_sending)
        message.status == SendStatus.Failed -> Icons.Outlined.ErrorOutline to stringResource(R.string.inbox_not_sent)
        message.read -> Icons.Outlined.DoneAll to stringResource(R.string.inbox_read)
        else -> Icons.Outlined.Done to stringResource(R.string.inbox_sent)
    }
    Icon(icon, contentDescription = label, tint = if (message.status == SendStatus.Failed) SifteColors.Wheat else tint, modifier = Modifier.size(16.dp))
}

@Composable
private fun VoiceContent(message: ChatMessage, mine: Boolean, player: VoicePlayer) {
    val playback = player.state
    val active = playback.messageId == message.id
    val playing = active && playback.playing
    val totalMs = (message.durationS ?: 0) * 1_000
    val progress = if (active && totalMs > 0) (playback.positionMs.toFloat() / totalMs).coerceIn(0f, 1f) else 0f
    val fg = if (mine) Color.White else SifteColors.Field
    val track = if (mine) Color.White.copy(alpha = 0.35f) else SifteColors.Line

    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.width(220.dp)) {
        Surface(
            onClick = { player.toggle(message.id, message.mediaUrl) },
            shape = CircleShape,
            color = if (mine) Color.White else SifteColors.Field,
            modifier = Modifier.size(48.dp),
        ) {
            Box(contentAlignment = Alignment.Center) {
                if (active && playback.preparing) {
                    CircularProgressIndicator(Modifier.size(22.dp), color = if (mine) SifteColors.Field else Color.White, strokeWidth = 2.dp)
                } else {
                    Icon(
                        if (playing) Icons.Filled.Pause else Icons.Filled.PlayArrow,
                        contentDescription = stringResource(if (playing) R.string.inbox_pause else R.string.inbox_play),
                        tint = if (mine) SifteColors.Field else Color.White,
                        modifier = Modifier.size(28.dp),
                    )
                }
            }
        }
        Spacer(Modifier.width(10.dp))
        Column(Modifier.weight(1f)) {
            LinearProgressIndicator(
                progress = { progress },
                color = fg,
                trackColor = track,
                modifier = Modifier.fillMaxWidth().height(4.dp),
            )
            Spacer(Modifier.size(6.dp))
            Text(
                when {
                    playback.failedId == message.id -> stringResource(R.string.inbox_voice_failed)
                    active && playback.positionMs > 0 -> durationText(playback.positionMs / 1_000)
                    else -> stringResource(R.string.inbox_voice_message) + " · " + durationText(message.durationS ?: 0)
                },
                color = if (mine) Color.White else SifteColors.Ink2,
                fontSize = 14.sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

// --- Composer ---

@Composable
private fun Composer(
    draft: String,
    recording: Boolean,
    elapsedMs: Long,
    onDraftChange: (String) -> Unit,
    onSend: () -> Unit,
    onQuickReply: (String) -> Unit,
    onMic: () -> Unit,
    onCancelRecording: () -> Unit,
    onFinishRecording: () -> Unit,
) {
    Column(Modifier.fillMaxWidth().background(Color.White).navigationBarsPadding()) {
        HorizontalDivider(color = SifteColors.Line)
        if (recording) {
            RecordingBar(elapsedMs, onCancelRecording, onFinishRecording)
        } else {
            DraftRow(draft, onDraftChange, onSend, onQuickReply, onMic)
        }
    }
}

@Composable
private fun DraftRow(
    draft: String,
    onDraftChange: (String) -> Unit,
    onSend: () -> Unit,
    onQuickReply: (String) -> Unit,
    onMic: () -> Unit,
) {
    Column(Modifier.fillMaxWidth()) {
        if (draft.isBlank()) {
            val replies = listOfNotNull(
                stringResource(R.string.inbox_quick_still_selling),
                stringResource(R.string.inbox_quick_send_address),
                // Accounts opened with Google have no number to call.
                if (clientConfig().login.phone) stringResource(R.string.inbox_quick_call_me) else null,
            )
            LazyRow(
                contentPadding = PaddingValues(horizontal = 12.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.padding(top = 8.dp),
            ) {
                items(replies) { reply -> SifteChip(reply, selected = false, onClick = { onQuickReply(reply) }) }
            }
        }
        Row(
            Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 8.dp),
            verticalAlignment = Alignment.Bottom,
        ) {
            OutlinedTextField(
                value = draft,
                onValueChange = onDraftChange,
                placeholder = { Text(stringResource(R.string.inbox_message_hint), fontSize = 17.sp) },
                textStyle = MaterialTheme.typography.bodyLarge.copy(fontSize = 17.sp),
                maxLines = 5,
                shape = RoundedCornerShape(24.dp),
                keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = SifteColors.Field,
                    unfocusedBorderColor = SifteColors.Line,
                    cursorColor = SifteColors.Field,
                    focusedContainerColor = SifteColors.Ground,
                    unfocusedContainerColor = SifteColors.Ground,
                ),
                modifier = Modifier.weight(1f).heightIn(min = 56.dp),
            )
            Spacer(Modifier.width(8.dp))
            val canSend = draft.isNotBlank()
            Surface(
                onClick = if (canSend) onSend else onMic,
                shape = CircleShape,
                color = SifteColors.Field,
                modifier = Modifier.size(56.dp),
            ) {
                Box(contentAlignment = Alignment.Center) {
                    Icon(
                        if (canSend) Icons.AutoMirrored.Filled.Send else Icons.Filled.Mic,
                        contentDescription = stringResource(if (canSend) R.string.inbox_send else R.string.inbox_record),
                        tint = Color.White,
                        modifier = Modifier.size(28.dp),
                    )
                }
            }
        }
    }
}

@Composable
private fun RecordingBar(elapsedMs: Long, onCancel: () -> Unit, onFinish: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().heightIn(min = 72.dp).padding(horizontal = 12.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        TextButton(onClick = onCancel, modifier = Modifier.heightIn(min = 48.dp)) {
            Icon(Icons.Outlined.Close, contentDescription = null, tint = SifteColors.Ink2)
            Spacer(Modifier.width(4.dp))
            Text(stringResource(R.string.inbox_cancel), color = SifteColors.Ink2, fontSize = 16.sp)
        }
        Row(Modifier.weight(1f), horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(12.dp).background(SifteColors.Danger, CircleShape))
            Spacer(Modifier.width(8.dp))
            Text(
                stringResource(R.string.inbox_recording) + "  " + durationText((elapsedMs / 1_000).toInt()),
                fontSize = 17.sp,
                fontWeight = FontWeight.SemiBold,
                color = SifteColors.Ink,
            )
        }
        Surface(onClick = onFinish, shape = RoundedCornerShape(50), color = SifteColors.Field, modifier = Modifier.heightIn(min = 56.dp)) {
            Row(Modifier.padding(horizontal = 18.dp, vertical = 14.dp), verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.AutoMirrored.Filled.Send, contentDescription = null, tint = Color.White)
                Spacer(Modifier.width(8.dp))
                Text(stringResource(R.string.inbox_send), color = Color.White, fontWeight = FontWeight.Bold, fontSize = 17.sp)
            }
        }
    }
}

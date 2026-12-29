package az.sifte.feature.feed

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.Verified
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.Flag
import androidx.compose.material.icons.outlined.MoreVert
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import az.sifte.core.model.isVerified
import az.sifte.core.designsystem.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import az.sifte.core.designsystem.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import az.sifte.core.designsystem.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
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
import org.jetbrains.compose.resources.stringResource
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import az.sifte.core.designsystem.SifteColors
import az.sifte.core.ui.Badge
import az.sifte.core.ui.PrimaryButton
import az.sifte.core.ui.SecondaryButton
import az.sifte.feature.feed.data.FeedComment
import az.sifte.feature.feed.res.*

/** Comments of one listing in a bottom sheet: read for everyone, write after signing in. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun CommentsSheet(
    ui: CommentsUi,
    /** Failed comments and deletes are reported inside the sheet: it covers the feed's own messages. */
    snackbar: SnackbarHostState,
    count: Int?,
    signedIn: Boolean,
    onDismiss: () -> Unit,
    onRetry: () -> Unit,
    onMore: () -> Unit,
    onSend: (String) -> Unit,
    onDelete: (String) -> Unit,
    onReport: (String) -> Unit,
    onLogin: () -> Unit,
) {
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    ModalBottomSheet(onDismissRequest = onDismiss, sheetState = sheetState, containerColor = Color.White) {
        Column(Modifier.fillMaxWidth().fillMaxHeight(0.85f).imePadding()) {
            Row(Modifier.fillMaxWidth().padding(start = 20.dp, end = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(
                    if (count != null) stringResource(Res.string.feed_comments_count, count) else stringResource(Res.string.feed_comments),
                    style = MaterialTheme.typography.titleLarge, color = SifteColors.Ink, modifier = Modifier.weight(1f),
                )
                IconButton(onClick = onDismiss, modifier = Modifier.size(48.dp)) {
                    Icon(Icons.Outlined.Close, contentDescription = stringResource(Res.string.feed_close), tint = SifteColors.Ink)
                }
            }
            HorizontalDivider(color = SifteColors.Line)

            Box(Modifier.weight(1f).fillMaxWidth()) {
                when {
                    ui.loading -> CircularProgressIndicator(Modifier.align(Alignment.Center), color = SifteColors.Field)
                    ui.error != null -> Column(
                        Modifier.fillMaxSize().padding(24.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.Center,
                    ) {
                        Text(stringResource(ui.error.textRes()), fontSize = 16.sp, color = SifteColors.Ink2, textAlign = TextAlign.Center)
                        Spacer(Modifier.size(16.dp))
                        SecondaryButton(stringResource(Res.string.feed_retry), onRetry)
                    }
                    ui.items.isEmpty() -> Text(
                        stringResource(Res.string.feed_comments_empty),
                        fontSize = 16.sp, color = SifteColors.Muted, textAlign = TextAlign.Center,
                        modifier = Modifier.align(Alignment.Center).padding(24.dp),
                    )
                    else -> LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(horizontal = 16.dp, vertical = 8.dp)) {
                        items(ui.items, key = { it.id }) { comment ->
                            CommentRow(
                                comment = comment,
                                canDelete = canDeleteComment(comment, ui.myId, ui.isOwner),
                                canReport = canReportComment(comment, ui.myId),
                                deleting = comment.id in ui.deleting,
                                onDelete = { onDelete(comment.id) },
                                onReport = { onReport(comment.id) },
                            )
                        }
                        if (ui.nextCursor != null) {
                            item(key = "more") {
                                Box(Modifier.fillMaxWidth().padding(vertical = 8.dp), contentAlignment = Alignment.Center) {
                                    if (ui.loadingMore) {
                                        CircularProgressIndicator(Modifier.size(28.dp), color = SifteColors.Field)
                                    } else {
                                        SecondaryButton(stringResource(Res.string.feed_comments_more), onMore)
                                    }
                                }
                            }
                        }
                    }
                }
                SnackbarHost(snackbar, Modifier.align(Alignment.BottomCenter))
            }

            HorizontalDivider(color = SifteColors.Line)
            if (signedIn) {
                CommentInput(sending = ui.sending, sentCount = ui.sentCount, onSend = onSend)
            } else {
                Column(Modifier.fillMaxWidth().padding(16.dp)) {
                    Text(stringResource(Res.string.feed_comment_signin), fontSize = 16.sp, color = SifteColors.Ink2)
                    Spacer(Modifier.size(10.dp))
                    PrimaryButton(stringResource(Res.string.feed_signin), onLogin)
                }
            }
        }
    }
}

@Composable
private fun CommentInput(sending: Boolean, sentCount: Int, onSend: (String) -> Unit) {
    var draft by rememberSaveable { mutableStateOf("") }
    LaunchedEffect(sentCount) { if (sentCount > 0) draft = "" }
    Row(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
        OutlinedTextField(
            value = draft,
            onValueChange = { if (it.length <= COMMENT_MAX_LENGTH) draft = it },
            placeholder = { Text(stringResource(Res.string.feed_comment_hint), fontSize = 16.sp) },
            textStyle = TextStyle(fontSize = 16.sp, color = SifteColors.Ink),
            shape = RoundedCornerShape(16.dp),
            maxLines = 4,
            enabled = !sending,
            modifier = Modifier.weight(1f).heightIn(min = 52.dp),
        )
        Spacer(Modifier.width(6.dp))
        IconButton(
            onClick = { onSend(draft) },
            enabled = !sending && commentInputValid(draft),
            modifier = Modifier.size(52.dp),
        ) {
            if (sending) {
                CircularProgressIndicator(Modifier.size(24.dp), color = SifteColors.Field, strokeWidth = 2.5.dp)
            } else {
                Icon(
                    Icons.AutoMirrored.Filled.Send,
                    contentDescription = stringResource(Res.string.feed_comment_send),
                    tint = if (commentInputValid(draft)) SifteColors.Field else SifteColors.Muted,
                )
            }
        }
    }
}

@Composable
private fun CommentRow(
    comment: FeedComment,
    canDelete: Boolean,
    canReport: Boolean,
    deleting: Boolean,
    onDelete: () -> Unit,
    onReport: () -> Unit,
) {
    var menuOpen by remember { mutableStateOf(false) }
    var confirmDelete by remember { mutableStateOf(false) }
    val author = comment.author
    val name = when {
        author.deleted -> stringResource(Res.string.feed_comment_deleted_user)
        author.name.isNullOrBlank() -> stringResource(Res.string.feed_unknown_user)
        else -> author.name.orEmpty()
    }

    Row(Modifier.fillMaxWidth().padding(vertical = 10.dp)) {
        Avatar(author.avatarUrl, 40.dp)
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    name, fontSize = 16.sp, fontWeight = FontWeight.Bold, color = SifteColors.Ink,
                    maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false),
                )
                if (isVerified(author.verifiedLevel)) {
                    Spacer(Modifier.width(4.dp))
                    Icon(Icons.Filled.Verified, contentDescription = stringResource(Res.string.feed_verified), tint = SifteColors.Verify, modifier = Modifier.size(18.dp))
                }
                if (author.isSeller) {
                    Spacer(Modifier.width(6.dp))
                    Badge(stringResource(Res.string.feed_comment_seller_badge), SifteColors.Field)
                }
            }
            Text(comment.body, fontSize = 16.sp, lineHeight = 22.sp, color = SifteColors.Ink2, modifier = Modifier.padding(top = 2.dp))
            shortDate(comment.createdAt)?.let {
                Text(it, fontSize = 13.sp, color = SifteColors.Muted, modifier = Modifier.padding(top = 2.dp))
            }
        }
        if (deleting) {
            Box(Modifier.size(48.dp), contentAlignment = Alignment.Center) {
                CircularProgressIndicator(Modifier.size(22.dp), color = SifteColors.Muted, strokeWidth = 2.dp)
            }
        } else if (canDelete || canReport) {
            Box {
                IconButton(onClick = { menuOpen = true }, modifier = Modifier.size(48.dp)) {
                    Icon(Icons.Outlined.MoreVert, contentDescription = stringResource(Res.string.feed_comment_actions), tint = SifteColors.Muted)
                }
                DropdownMenu(expanded = menuOpen, onDismissRequest = { menuOpen = false }) {
                    if (canDelete) {
                        DropdownMenuItem(
                            text = { Text(stringResource(Res.string.feed_comment_delete), fontSize = 16.sp) },
                            leadingIcon = { Icon(Icons.Outlined.Delete, contentDescription = null, tint = SifteColors.Danger) },
                            onClick = { menuOpen = false; confirmDelete = true },
                            modifier = Modifier.heightIn(min = 48.dp),
                        )
                    }
                    if (canReport) {
                        DropdownMenuItem(
                            text = { Text(stringResource(Res.string.feed_comment_report), fontSize = 16.sp) },
                            leadingIcon = { Icon(Icons.Outlined.Flag, contentDescription = null, tint = SifteColors.Ink2) },
                            onClick = { menuOpen = false; onReport() },
                            modifier = Modifier.heightIn(min = 48.dp),
                        )
                    }
                }
            }
        }
    }

    if (confirmDelete) {
        AlertDialog(
            onDismissRequest = { confirmDelete = false },
            title = { Text(stringResource(Res.string.feed_comment_delete_title)) },
            text = { Text(stringResource(Res.string.feed_comment_delete_body), fontSize = 16.sp) },
            confirmButton = {
                TextButton(onClick = { confirmDelete = false; onDelete() }, modifier = Modifier.heightIn(min = 48.dp)) {
                    Text(stringResource(Res.string.feed_comment_delete), color = SifteColors.Danger, fontSize = 16.sp, fontWeight = FontWeight.Bold)
                }
            },
            dismissButton = {
                TextButton(onClick = { confirmDelete = false }, modifier = Modifier.heightIn(min = 48.dp)) {
                    Text(stringResource(Res.string.feed_cancel), color = SifteColors.Ink, fontSize = 16.sp)
                }
            },
        )
    }
}

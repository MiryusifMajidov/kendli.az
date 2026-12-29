package az.sifte.feature.profile

import az.sifte.core.ui.PhotoFiles
import az.sifte.core.ui.rememberPhotoPicker
import kotlinx.io.IOException
import org.koin.compose.koinInject
import az.sifte.feature.profile.res.*
import az.sifte.core.ui.nowMillis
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
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.HelpOutline
import androidx.compose.material.icons.automirrored.outlined.Logout
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.BarChart
import androidx.compose.material.icons.outlined.BookmarkBorder
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.Edit
import androidx.compose.material.icons.outlined.ErrorOutline
import androidx.compose.material.icons.outlined.FavoriteBorder
import androidx.compose.material.icons.outlined.Forum
import androidx.compose.material.icons.outlined.Inventory2
import androidx.compose.material.icons.outlined.MoreVert
import androidx.compose.material.icons.outlined.Person
import androidx.compose.material.icons.outlined.Phone
import androidx.compose.material.icons.outlined.PhotoCamera
import androidx.compose.material.icons.outlined.RocketLaunch
import androidx.compose.material.icons.outlined.Sell
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material.icons.outlined.Verified
import androidx.compose.material.icons.outlined.Visibility
import az.sifte.core.designsystem.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import az.sifte.core.designsystem.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalUriHandler
import org.jetbrains.compose.resources.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavController
import az.sifte.core.designsystem.SifteColors
import az.sifte.core.navigation.EditListingRoute
import az.sifte.core.navigation.InboxRoute
import az.sifte.core.navigation.ListingRoute
import az.sifte.core.navigation.LoginRoute
import az.sifte.core.navigation.MyListingStatsRoute
import az.sifte.core.navigation.PostRoute
import az.sifte.core.navigation.PromoteRoute
import az.sifte.core.navigation.SavedListingsRoute
import az.sifte.core.navigation.SettingsRoute
import az.sifte.core.navigation.VerifyRoute
import az.sifte.core.ui.Badge
import az.sifte.core.ui.ChipRow
import az.sifte.core.ui.ErrorState
import az.sifte.core.ui.InboxButton
import az.sifte.core.ui.SifteTopBar
import az.sifte.core.ui.LoadingState
import az.sifte.core.ui.PrimaryButton
import az.sifte.core.ui.SecondaryButton
import az.sifte.core.ui.clientConfig
import az.sifte.core.ui.placeholderFor
import coil3.compose.AsyncImage
import org.koin.compose.viewmodel.koinViewModel

const val HELP_URL = "https://sifte.az/komek"
const val PRIVACY_URL = "https://sifte.az/mexfilik"

@Composable
fun ProfileScreen(nav: NavController) {
    val vm: ProfileViewModel = koinViewModel()
    val state by vm.state.collectAsStateWithLifecycle()
    LifecycleResumeEffect(Unit) {
        vm.refreshQuietly()
        onPauseOrDispose { }
    }
    when (state.signedIn) {
        null -> LoadingState()
        false -> GuestProfile(nav)
        true -> SignedInProfile(nav, state, vm)
    }
}

// ---------------------------------------------------------------- Guest

@Composable
private fun GuestProfile(nav: NavController) {
    val uriHandler = LocalUriHandler.current
    LazyColumn(
        Modifier.fillMaxSize().background(SifteColors.Ground),
        contentPadding = PaddingValues(start = 20.dp, end = 20.dp, bottom = 24.dp),
    ) {
        item { SifteTopBar(title = stringResource(Res.string.profile_title), modifier = Modifier.padding(horizontal = 0.dp)) }
        item {
            Column(Modifier.fillMaxWidth().padding(top = 8.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                Box(Modifier.size(88.dp).background(SifteColors.FieldSoft, CircleShape), contentAlignment = Alignment.Center) {
                    Icon(Icons.Outlined.Person, contentDescription = null, tint = SifteColors.Field, modifier = Modifier.size(48.dp))
                }
                Spacer(Modifier.height(16.dp))
                Text(stringResource(Res.string.profile_guest_title), style = MaterialTheme.typography.headlineMedium, fontSize = 24.sp, textAlign = TextAlign.Center)
                Spacer(Modifier.height(6.dp))
                Text(stringResource(Res.string.profile_guest_body), style = MaterialTheme.typography.bodyLarge, color = SifteColors.Muted, textAlign = TextAlign.Center)
            }
        }
        item {
            ProfileCard(Modifier.padding(top = 20.dp)) {
                Benefit(Icons.Outlined.Add, stringResource(Res.string.profile_guest_benefit_post))
                Benefit(Icons.Outlined.BookmarkBorder, stringResource(Res.string.profile_guest_benefit_save))
                Benefit(Icons.Outlined.Forum, stringResource(Res.string.profile_guest_benefit_chat))
                Benefit(Icons.Outlined.Verified, stringResource(Res.string.profile_guest_benefit_verify))
            }
        }
        item {
            Column(Modifier.fillMaxWidth().padding(top = 20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                PrimaryButton(stringResource(Res.string.profile_sign_in), onClick = { nav.navigate(LoginRoute) })
                ProfileCard {
                    MenuRow(Icons.Outlined.Settings, stringResource(Res.string.profile_menu_settings), { nav.navigate(SettingsRoute) })
                    HorizontalDivider(color = SifteColors.Line)
                    MenuRow(Icons.AutoMirrored.Outlined.HelpOutline, stringResource(Res.string.profile_menu_help), { runCatching { uriHandler.openUri(HELP_URL) } })
                }
            }
        }
    }
}

@Composable
private fun Benefit(icon: ImageVector, text: String) {
    Row(Modifier.fillMaxWidth().padding(vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.size(40.dp).background(SifteColors.FieldSoft, CircleShape), contentAlignment = Alignment.Center) {
            Icon(icon, contentDescription = null, tint = SifteColors.Field)
        }
        Spacer(Modifier.width(12.dp))
        Text(text, style = MaterialTheme.typography.bodyLarge)
    }
}

// ---------------------------------------------------------------- Signed in

@Composable
private fun SignedInProfile(nav: NavController, state: ProfileUiState, vm: ProfileViewModel) {
    val me = state.me
    if (me == null) {
        if (state.error != null) {
            Column(Modifier.fillMaxSize().background(SifteColors.Ground)) {
                SifteTopBar(title = stringResource(Res.string.profile_title))
                SiftePullToRefresh(isRefreshing = false, onRefresh = vm::retry, modifier = Modifier.fillMaxSize()) {
                    PullableColumn { ErrorState(onRetry = vm::retry) }
                }
            }
        } else {
            LoadingState()
        }
        return
    }

    val files: PhotoFiles = koinInject()
    val uriHandler = LocalUriHandler.current
    val snackbar = remember { SnackbarHostState() }
    val promotions = clientConfig().promotions
    var editingName by rememberSaveable { mutableStateOf(false) }
    var confirmSignOut by rememberSaveable { mutableStateOf(false) }
    var confirmSold by rememberSaveable { mutableStateOf<String?>(null) }
    var confirmDelete by rememberSaveable { mutableStateOf<String?>(null) }

    val pickAvatar = rememberPhotoPicker { picked ->
        picked.firstOrNull()?.let { photo -> vm.uploadAvatar { files.jpeg(photo, maxSide = 800) ?: throw IOException("unreadable") } }
    }

    val noticeText = state.notice?.let { noticeText(it) }
    LaunchedEffect(state.notice) {
        if (noticeText != null) {
            snackbar.showSnackbar(noticeText)
            vm.noticeShown()
        }
    }

    Box(Modifier.fillMaxSize().background(SifteColors.Ground)) {
        // Pull down to reload the stats and my listings.
        SiftePullToRefresh(isRefreshing = state.refreshing, onRefresh = vm::refresh, modifier = Modifier.fillMaxSize()) {
            LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(bottom = 24.dp)) {
                item {
                    SifteTopBar(title = stringResource(Res.string.profile_title)) {
                        InboxButton(nav)
                        IconButton(onClick = { nav.navigate(SettingsRoute) }, modifier = Modifier.size(48.dp)) {
                            Icon(Icons.Outlined.Settings, contentDescription = stringResource(Res.string.profile_menu_settings))
                        }
                    }
                }
                item {
                    ProfileHeader(
                        me = me,
                        uploadingAvatar = state.uploadingAvatar,
                        onChangeAvatar = { pickAvatar(1) },
                        onEditName = { editingName = true },
                    )
                }
                item {
                    Box(Modifier.padding(horizontal = 16.dp, vertical = 8.dp)) {
                        if (state.isVerified) VerifiedCard() else VerifyCard(state.verification) { nav.navigate(VerifyRoute) }
                    }
                }
                item { StatsGrid(state.totals) }
                item {
                    PrimaryButton(
                        stringResource(Res.string.profile_post_listing),
                        onClick = { nav.navigate(PostRoute) },
                        icon = Icons.Outlined.Add,
                        color = SifteColors.Wheat,
                        modifier = Modifier.padding(horizontal = 16.dp, vertical = 12.dp),
                    )
                }
                item {
                    Column(Modifier.fillMaxWidth().padding(bottom = 12.dp)) {
                        SectionTitle(stringResource(Res.string.profile_my_listings), Modifier.padding(horizontal = 16.dp).semantics { heading() })
                        ChipRow(
                            options = ListingStatus.Chips.map { it to statusLabel(it) },
                            selected = state.filter,
                            onSelect = vm::selectFilter,
                        )
                    }
                }
                when {
                    state.listingsLoading -> item {
                        Box(Modifier.fillMaxWidth().padding(32.dp), contentAlignment = Alignment.Center) { CircularProgressIndicator(color = SifteColors.Field) }
                    }
                    state.listingsError != null -> item {
                        Column(Modifier.fillMaxWidth().padding(horizontal = 16.dp)) {
                            Text(stringResource(state.listingsError.messageRes()), style = MaterialTheme.typography.bodyLarge, color = SifteColors.Danger)
                            Spacer(Modifier.height(8.dp))
                            SecondaryButton(stringResource(Res.string.profile_retry), onClick = vm::retryListings)
                        }
                    }
                    state.listings.isEmpty() -> item { EmptyListings(state.filter) { nav.navigate(PostRoute) } }
                    else -> {
                        items(state.listings, key = { it.id }) { item ->
                            MyListingRow(
                                item = item,
                                calls = state.callsById[item.id],
                                busy = state.busyListingId == item.id,
                                onOpen = { nav.navigate(ListingRoute(item.id)) },
                                onStats = { nav.navigate(MyListingStatsRoute(item.id)) },
                                onEdit = { nav.navigate(EditListingRoute(item.id)) },
                                onPromote = if (promotions) ({ nav.navigate(PromoteRoute(item.id)) }) else null,
                                onSold = { confirmSold = item.id },
                                onDelete = { confirmDelete = item.id },
                            )
                        }
                        if (state.nextCursor != null) item {
                            Box(Modifier.fillMaxWidth().padding(16.dp), contentAlignment = Alignment.Center) {
                                if (state.loadingMore) CircularProgressIndicator(color = SifteColors.Field)
                                else SecondaryButton(stringResource(Res.string.profile_load_more), onClick = vm::loadMore, modifier = Modifier.fillMaxWidth())
                            }
                        }
                    }
                }
                item {
                    ProfileCard(Modifier.padding(horizontal = 16.dp, vertical = 16.dp)) {
                        MenuRow(Icons.Outlined.BookmarkBorder, stringResource(Res.string.profile_menu_saved), { nav.navigate(SavedListingsRoute(SavedKind.SAVES)) })
                        HorizontalDivider(color = SifteColors.Line)
                        MenuRow(Icons.Outlined.FavoriteBorder, stringResource(Res.string.profile_menu_liked), { nav.navigate(SavedListingsRoute(SavedKind.LIKES)) })
                        HorizontalDivider(color = SifteColors.Line)
                        MenuRow(Icons.Outlined.Forum, stringResource(Res.string.profile_menu_inbox), { nav.navigate(InboxRoute()) })
                        HorizontalDivider(color = SifteColors.Line)
                        MenuRow(Icons.Outlined.Settings, stringResource(Res.string.profile_menu_settings), { nav.navigate(SettingsRoute) })
                        HorizontalDivider(color = SifteColors.Line)
                        MenuRow(Icons.AutoMirrored.Outlined.HelpOutline, stringResource(Res.string.profile_menu_help), { runCatching { uriHandler.openUri(HELP_URL) } })
                        HorizontalDivider(color = SifteColors.Line)
                        MenuRow(Icons.AutoMirrored.Outlined.Logout, stringResource(Res.string.profile_sign_out), { confirmSignOut = true }, tint = SifteColors.Danger)
                    }
                }
            }
        }
        SnackbarHost(snackbar, Modifier.align(Alignment.BottomCenter).padding(16.dp))
    }

    if (editingName) {
        NameDialog(
            initial = me.name.orEmpty(),
            verified = state.isVerified,
            saving = state.savingName,
            onSave = { vm.saveName(it); editingName = false },
            onDismiss = { editingName = false },
        )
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
    confirmSold?.let { id ->
        ConfirmDialog(
            title = stringResource(Res.string.profile_sold_title),
            body = stringResource(Res.string.profile_sold_body),
            confirmText = stringResource(Res.string.profile_action_sold),
            onConfirm = { confirmSold = null; vm.markSold(id) },
            onDismiss = { confirmSold = null },
        )
    }
    confirmDelete?.let { id ->
        ConfirmDialog(
            title = stringResource(Res.string.profile_delete_title),
            body = stringResource(Res.string.profile_delete_body),
            confirmText = stringResource(Res.string.profile_action_delete),
            onConfirm = { confirmDelete = null; vm.delete(id) },
            onDismiss = { confirmDelete = null },
            danger = true,
        )
    }
}

@Composable
private fun noticeText(n: ProfileNotice): String = when (n) {
    is ProfileNotice.Failed -> stringResource(n.error.messageRes())
    ProfileNotice.MarkedSold -> stringResource(Res.string.profile_notice_sold)
    ProfileNotice.Deleted -> stringResource(Res.string.profile_notice_deleted)
    ProfileNotice.NameSaved -> stringResource(Res.string.profile_notice_name)
    ProfileNotice.AvatarSaved -> stringResource(Res.string.profile_notice_avatar)
}

@Composable
fun statusLabel(s: ListingStatus): String = stringResource(
    when (s) {
        ListingStatus.Active -> Res.string.profile_status_active
        ListingStatus.Pending -> Res.string.profile_status_pending
        ListingStatus.Rejected -> Res.string.profile_status_rejected
        ListingStatus.Sold -> Res.string.profile_status_sold
        ListingStatus.Archived -> Res.string.profile_status_archived
    },
)

@Composable
private fun ProfileHeader(me: Me, uploadingAvatar: Boolean, onChangeAvatar: () -> Unit, onEditName: () -> Unit) {
    val changePhoto = stringResource(Res.string.profile_change_photo)
    Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
        Box(
            Modifier
                .size(84.dp)
                .clickable(onClickLabel = changePhoto, role = Role.Button, onClick = onChangeAvatar)
                .semantics { contentDescription = changePhoto },
        ) {
            Box(Modifier.size(84.dp).clip(CircleShape).background(SifteColors.FieldSoft), contentAlignment = Alignment.Center) {
                if (me.avatarUrl != null) {
                    AsyncImage(model = me.avatarUrl, contentDescription = null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize())
                } else {
                    Icon(Icons.Outlined.Person, contentDescription = null, tint = SifteColors.Field, modifier = Modifier.size(44.dp))
                }
                if (uploadingAvatar) CircularProgressIndicator(color = SifteColors.Field, modifier = Modifier.size(36.dp))
            }
            Box(
                Modifier.align(Alignment.BottomEnd).size(30.dp).background(SifteColors.Field, CircleShape).border(2.dp, Color.White, CircleShape),
                contentAlignment = Alignment.Center,
            ) { Icon(Icons.Outlined.PhotoCamera, contentDescription = null, tint = Color.White, modifier = Modifier.size(16.dp)) }
        }
        Spacer(Modifier.width(14.dp))
        Column(Modifier.weight(1f)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    me.name?.takeIf { it.isNotBlank() } ?: stringResource(Res.string.profile_no_name),
                    style = MaterialTheme.typography.titleLarge, fontSize = 21.sp, maxLines = 2, overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f, fill = false),
                )
                IconButton(onClick = onEditName, modifier = Modifier.size(48.dp)) {
                    Icon(Icons.Outlined.Edit, contentDescription = stringResource(Res.string.profile_edit_name), tint = SifteColors.Ink2)
                }
            }
            accountContact(me)?.let {
                Text(it, style = MaterialTheme.typography.bodyLarge, color = SifteColors.Ink2, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(top = 2.dp)) {
                Icon(Icons.Outlined.CheckCircle, contentDescription = null, tint = SifteColors.Field, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(4.dp))
                Text(stringResource(if (me.phone.isNullOrBlank()) Res.string.profile_account_verified else Res.string.profile_phone_verified), style = MaterialTheme.typography.bodyLarge, fontSize = 16.sp, color = SifteColors.Field)
            }
        }
    }
}

@Composable
private fun VerifiedCard() {
    Row(
        Modifier.fillMaxWidth().background(SifteColors.Verify.copy(alpha = 0.10f), RoundedCornerShape(16.dp)).padding(14.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(Icons.Outlined.Verified, contentDescription = null, tint = SifteColors.Verify, modifier = Modifier.size(28.dp))
        Spacer(Modifier.width(10.dp))
        Column {
            Text(stringResource(Res.string.profile_verified_title), style = MaterialTheme.typography.titleMedium, color = SifteColors.Ink)
            Text(stringResource(Res.string.profile_verified_body), style = MaterialTheme.typography.bodyLarge, fontSize = 16.sp, color = SifteColors.Ink2)
        }
    }
}

@Composable
private fun VerifyCard(status: VerificationStatus?, onOpen: () -> Unit) {
    val met = status?.let { conditionsMet(it) } ?: 1
    val pending = status?.let { verifyPhase(it) == VerifyPhase.Pending } == true
    Surface(
        onClick = onOpen,
        shape = RoundedCornerShape(16.dp),
        color = Color.White,
        border = BorderStroke(1.5.dp, SifteColors.Verify.copy(alpha = 0.4f)),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(Modifier.padding(16.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Outlined.Verified, contentDescription = null, tint = SifteColors.Verify, modifier = Modifier.size(26.dp))
                Spacer(Modifier.width(8.dp))
                Text(stringResource(Res.string.profile_become_verified), style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
            }
            Spacer(Modifier.height(6.dp))
            Text(
                stringResource(if (pending) Res.string.profile_verify_pending_short else Res.string.profile_verify_why),
                style = MaterialTheme.typography.bodyLarge, fontSize = 16.sp, color = SifteColors.Ink2,
            )
            Spacer(Modifier.height(10.dp))
            LinearProgressIndicator(
                progress = { met / 3f },
                color = SifteColors.Verify,
                trackColor = SifteColors.Line,
                strokeCap = StrokeCap.Round,
                modifier = Modifier.fillMaxWidth().height(8.dp),
            )
            Spacer(Modifier.height(6.dp))
            Text(stringResource(Res.string.profile_verify_progress, met, 3), style = MaterialTheme.typography.labelLarge, color = SifteColors.Verify)
        }
    }
}

@Composable
private fun StatsGrid(totals: ProfileTotals?) {
    val dash = "—"
    Column(Modifier.padding(horizontal = 16.dp, vertical = 4.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            StatTile(stringResource(Res.string.profile_stat_listings), totals?.listings?.toString() ?: dash, Modifier.weight(1f), Icons.Outlined.Inventory2)
            StatTile(stringResource(Res.string.profile_stat_views), totals?.views?.toString() ?: dash, Modifier.weight(1f), Icons.Outlined.Visibility)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            StatTile(stringResource(Res.string.profile_stat_likes), totals?.likes?.toString() ?: dash, Modifier.weight(1f), Icons.Outlined.FavoriteBorder)
            StatTile(stringResource(Res.string.profile_stat_calls), totals?.calls?.toString() ?: dash, Modifier.weight(1f), Icons.Outlined.Phone)
        }
    }
}

@Composable
private fun EmptyListings(filter: ListingStatus, onPost: () -> Unit) {
    Column(Modifier.fillMaxWidth().padding(horizontal = 24.dp, vertical = 20.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Icon(Icons.Outlined.Inventory2, contentDescription = null, tint = SifteColors.Muted, modifier = Modifier.size(40.dp))
        Spacer(Modifier.height(8.dp))
        Text(
            stringResource(
                when (filter) {
                    ListingStatus.Active -> Res.string.profile_empty_active
                    ListingStatus.Pending -> Res.string.profile_empty_pending
                    ListingStatus.Rejected -> Res.string.profile_empty_rejected
                    else -> Res.string.profile_empty_sold
                },
            ),
            style = MaterialTheme.typography.bodyLarge, color = SifteColors.Muted, textAlign = TextAlign.Center,
        )
        if (filter == ListingStatus.Active) {
            TextButton(onClick = onPost, modifier = Modifier.heightIn(min = 48.dp)) {
                Text(stringResource(Res.string.profile_post_listing), color = SifteColors.Field, fontWeight = FontWeight.Bold, fontSize = 16.sp)
            }
        }
    }
}

@Composable
private fun MyListingRow(
    item: MyListing,
    calls: Int?,
    busy: Boolean,
    onOpen: () -> Unit,
    onStats: () -> Unit,
    onEdit: () -> Unit,
    /** null: this server offers no promotions. */
    onPromote: (() -> Unit)?,
    onSold: () -> Unit,
    onDelete: () -> Unit,
) {
    val status = ListingStatus.of(item.status)
    val vip = isVipActive(item.vipUntil, nowMillis())
    var menuOpen by remember { mutableStateOf(false) }
    ProfileCard(Modifier.padding(horizontal = 16.dp, vertical = 6.dp)) {
        Row(Modifier.fillMaxWidth().clickable(onClick = onOpen)) {
            AsyncImage(
                model = item.photoUrl,
                contentDescription = null,
                placeholder = placeholderFor(item.category),
                error = placeholderFor(item.category),
                fallback = placeholderFor(item.category),
                contentScale = ContentScale.Crop,
                modifier = Modifier.size(92.dp).clip(RoundedCornerShape(12.dp)),
            )
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    StatusBadge(status)
                    if (vip) Badge("VIP", SifteColors.Wheat, SifteColors.Ink)
                }
                Spacer(Modifier.height(4.dp))
                Text(item.title, style = MaterialTheme.typography.bodyLarge, fontWeight = FontWeight.SemiBold, maxLines = 2, overflow = TextOverflow.Ellipsis)
                Text(
                    profileMainPrice(item.priceTotalQ, item.priceUnitQ, item.unit, item.quantity),
                    style = MaterialTheme.typography.titleMedium,
                )
                profileUnitPrice(item.priceUnitQ, item.unit, item.quantity)?.let {
                    Text(it, style = MaterialTheme.typography.bodyLarge, color = SifteColors.Field, fontWeight = FontWeight.SemiBold)
                }
            }
        }
        if (status == ListingStatus.Rejected) {
            Spacer(Modifier.height(10.dp))
            NoteBox(
                text = item.rejectionReason?.takeIf { it.isNotBlank() }?.let { stringResource(Res.string.profile_rejected_reason, it) } ?: stringResource(Res.string.profile_rejected_generic),
                icon = Icons.Outlined.ErrorOutline,
                background = SifteColors.Danger.copy(alpha = 0.08f),
                tint = SifteColors.Danger,
            )
        }
        Spacer(Modifier.height(10.dp))
        Row(verticalAlignment = Alignment.CenterVertically) {
            Metric(Icons.Outlined.Visibility, stringResource(Res.string.profile_metric_views, item.viewsCount))
            Spacer(Modifier.width(16.dp))
            Metric(Icons.Outlined.Phone, if (calls != null) stringResource(Res.string.profile_metric_calls, calls) else stringResource(Res.string.profile_metric_calls_unknown))
            Spacer(Modifier.weight(1f))
            if (busy) CircularProgressIndicator(Modifier.size(22.dp), color = SifteColors.Field, strokeWidth = 2.5.dp)
        }
        Spacer(Modifier.height(8.dp))
        HorizontalDivider(color = SifteColors.Line)
        Row(Modifier.fillMaxWidth()) {
            RowAction(Icons.Outlined.BarChart, stringResource(Res.string.profile_action_stats), onStats, Modifier.weight(1f))
            if (canEdit(status)) RowAction(Icons.Outlined.Edit, stringResource(Res.string.profile_action_edit), onEdit, Modifier.weight(1f))
        }
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            if (onPromote != null) {
                if (canPromote(status)) {
                    RowAction(Icons.Outlined.RocketLaunch, stringResource(Res.string.profile_action_promote), onPromote, Modifier.weight(1f))
                } else {
                    Spacer(Modifier.weight(1f))
                }
            }
            Box(Modifier.weight(1f)) {
                RowAction(Icons.Outlined.MoreVert, stringResource(Res.string.profile_action_more), { menuOpen = true }, Modifier.fillMaxWidth(), enabled = !busy)
                DropdownMenu(expanded = menuOpen, onDismissRequest = { menuOpen = false }, containerColor = Color.White) {
                    if (canMarkSold(status)) {
                        DropdownMenuItem(
                            text = { Text(stringResource(Res.string.profile_action_sold), fontSize = 16.sp) },
                            leadingIcon = { Icon(Icons.Outlined.Sell, contentDescription = null) },
                            onClick = { menuOpen = false; onSold() },
                            modifier = Modifier.heightIn(min = 48.dp),
                        )
                    }
                    DropdownMenuItem(
                        text = { Text(stringResource(Res.string.profile_action_delete), fontSize = 16.sp, color = SifteColors.Danger) },
                        leadingIcon = { Icon(Icons.Outlined.Delete, contentDescription = null, tint = SifteColors.Danger) },
                        onClick = { menuOpen = false; onDelete() },
                        modifier = Modifier.heightIn(min = 48.dp),
                    )
                }
            }
        }
    }
}

@Composable
private fun Metric(icon: ImageVector, text: String) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Icon(icon, contentDescription = null, tint = SifteColors.Muted, modifier = Modifier.size(18.dp))
        Spacer(Modifier.width(4.dp))
        Text(text, style = MaterialTheme.typography.bodyLarge, fontSize = 16.sp, color = SifteColors.Ink2)
    }
}

@Composable
private fun RowAction(icon: ImageVector, label: String, onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true) {
    TextButton(onClick = onClick, enabled = enabled, modifier = modifier.heightIn(min = 48.dp)) {
        Icon(icon, contentDescription = null, tint = SifteColors.Field, modifier = Modifier.size(20.dp))
        Spacer(Modifier.width(6.dp))
        Text(label, color = SifteColors.Ink, fontWeight = FontWeight.SemiBold, fontSize = 16.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

@Composable
private fun NameDialog(initial: String, verified: Boolean, saving: Boolean, onSave: (String) -> Unit, onDismiss: () -> Unit) {
    var name by rememberSaveable { mutableStateOf(initial) }
    val valid = name.trim().length in 1..ProfileViewModel.NAME_MAX
    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = Color.White,
        title = { Text(stringResource(Res.string.profile_name_title), style = MaterialTheme.typography.titleLarge) },
        text = {
            Column {
                Text(stringResource(Res.string.profile_name_hint), style = MaterialTheme.typography.bodyLarge, color = SifteColors.Ink2)
                Spacer(Modifier.height(10.dp))
                OutlinedTextField(
                    value = name,
                    onValueChange = { if (it.length <= ProfileViewModel.NAME_MAX) name = it },
                    singleLine = true,
                    textStyle = MaterialTheme.typography.bodyLarge.copy(fontSize = 18.sp),
                    keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Words),
                    label = { Text(stringResource(Res.string.profile_name_label)) },
                    modifier = Modifier.fillMaxWidth(),
                )
                // The ID was checked against the old name.
                if (verified) {
                    Spacer(Modifier.height(10.dp))
                    Text(stringResource(Res.string.profile_name_verified_warning), style = MaterialTheme.typography.bodyLarge, color = SifteColors.Danger)
                }
            }
        },
        confirmButton = {
            TextButton(onClick = { onSave(name) }, enabled = valid && !saving, modifier = Modifier.heightIn(min = 48.dp)) {
                Text(stringResource(Res.string.profile_save), fontWeight = FontWeight.Bold, fontSize = 16.sp, color = if (valid) SifteColors.Field else SifteColors.Muted)
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss, modifier = Modifier.heightIn(min = 48.dp)) {
                Text(stringResource(Res.string.profile_cancel), fontSize = 16.sp, color = SifteColors.Ink2)
            }
        },
    )
}

package az.sifte.feature.feed

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowForward
import androidx.compose.material.icons.filled.Bookmark
import androidx.compose.material.icons.filled.Call
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.Verified
import androidx.compose.material.icons.outlined.BookmarkBorder
import androidx.compose.material.icons.outlined.ChatBubbleOutline
import androidx.compose.material.icons.outlined.FavoriteBorder
import androidx.compose.material.icons.outlined.Forum
import androidx.compose.material.icons.outlined.Person
import androidx.compose.material.icons.outlined.Place
import androidx.compose.material.icons.outlined.Share
import androidx.compose.material.icons.outlined.Translate
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.blur
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.draw.shadow
import coil3.compose.LocalPlatformContext
import az.sifte.core.ui.canBlur
import az.sifte.core.ui.rememberReduceMotion
import org.jetbrains.compose.resources.StringResource
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shadow
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import org.jetbrains.compose.resources.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import az.sifte.core.designsystem.SifteColors
import az.sifte.core.model.Category
import az.sifte.core.model.ListingCard
import az.sifte.core.ui.localizedMainPrice
import az.sifte.core.ui.localizedUnitPrice
import az.sifte.core.ui.placeholderFor
import coil3.compose.AsyncImage
import coil3.request.ImageRequest
import az.sifte.feature.feed.res.*

/** What a feed page can ask for; the screen wires each to the view model or navigation. */
class FeedPageActions(
    val onLike: () -> Unit,
    val onSave: () -> Unit,
    val onComments: () -> Unit,
    val onShare: () -> Unit,
    val onCall: () -> Unit,
    val onChat: () -> Unit,
    val onTranslate: () -> Unit,
    val onOpen: () -> Unit,
    val onSeller: (String) -> Unit,
)

/** Readable white text over any photo. */
private val OverPhoto = TextStyle(shadow = Shadow(color = Color.Black.copy(alpha = 0.6f), offset = Offset(0f, 1f), blurRadius = 6f))

@Composable
internal fun FeedPage(
    item: ListingCard,
    details: FeedDetails?,
    reactions: Reactions?,
    translation: TranslationUi?,
    calling: Boolean,
    actions: FeedPageActions,
) {
    val photos = details?.photos?.takeIf { it.isNotEmpty() } ?: listOfNotNull(largerPhoto(item.photoUrl))
    val photoPager = rememberPagerState(pageCount = { photos.size })
    Box(Modifier.fillMaxSize().background(Color.Black)) {
        if (photos.size > 1) {
            HorizontalPager(state = photoPager, modifier = Modifier.fillMaxSize(), key = { photos.getOrElse(it) { "" } + it }) { p ->
                FeedPhoto(photos.getOrNull(p), item.category)
            }
        } else {
            FeedPhoto(photos.firstOrNull(), item.category)
        }

        // Scrims keep the white chips and text readable on bright photos.
        Box(
            Modifier.fillMaxWidth().height(170.dp)
                .background(Brush.verticalGradient(listOf(Color.Black.copy(alpha = 0.55f), Color.Transparent))),
        )
        Box(
            Modifier.align(Alignment.BottomCenter).fillMaxWidth().fillMaxHeight(0.6f)
                .background(Brush.verticalGradient(listOf(Color.Transparent, Color.Black.copy(alpha = 0.85f)))),
        )

        Row(
            Modifier.align(Alignment.BottomStart).fillMaxWidth().padding(start = 16.dp, end = 8.dp, bottom = 16.dp),
            verticalAlignment = Alignment.Bottom,
        ) {
            FeedInfo(
                item = item,
                details = details,
                translation = translation,
                photoCount = photos.size,
                photoIndex = photoPager.currentPage,
                actions = actions,
                modifier = Modifier.weight(1f),
            )
            Spacer(Modifier.width(8.dp))
            FeedRail(reactions = reactions, contact = railContact(details), calling = calling, actions = actions)
        }
    }
}

/**
 * The whole photo (never cut), centred over a soft, darkened copy of itself that fills the screen,
 * so there are no black bars. Where blur is missing (Android 11 and older) the backdrop is a tiny decode of the
 * same picture upscaled (which already looks soft) and a stronger darkening.
 */
@Composable
private fun FeedPhoto(url: String?, category: Category) {
    val placeholder = placeholderFor(category)
    val context = LocalPlatformContext.current
    Box(Modifier.fillMaxSize()) {
        if (url != null) {
            val backdrop = remember(url) {
                ImageRequest.Builder(context).data(url).apply { if (!canBlur) size(BACKDROP_SMALL_PX) }.build()
            }
            AsyncImage(
                model = backdrop,
                contentDescription = null,
                contentScale = ContentScale.Crop,
                modifier = Modifier.fillMaxSize().then(if (canBlur) Modifier.blur(24.dp) else Modifier),
            )
            Box(Modifier.fillMaxSize().background(Color.Black.copy(alpha = if (canBlur) 0.45f else 0.6f)))
        }
        AsyncImage(
            model = url,
            contentDescription = null,
            placeholder = placeholder,
            error = placeholder,
            fallback = placeholder,
            contentScale = ContentScale.Fit,
            alignment = Alignment.Center,
            modifier = Modifier.fillMaxSize(),
        )
    }
}

/** Decode size of the backdrop on phones without blur: tiny, so upscaling makes it soft. */
private const val BACKDROP_SMALL_PX = 24

/** Bottom-left: seller, title, price, village, description and the two text buttons. */
@Composable
private fun FeedInfo(
    item: ListingCard,
    details: FeedDetails?,
    translation: TranslationUi?,
    photoCount: Int,
    photoIndex: Int,
    actions: FeedPageActions,
    modifier: Modifier = Modifier,
) {
    val showingTranslation = translation?.showing == true && translation.text != null
    val title = (if (showingTranslation) translation?.title else null) ?: details?.title ?: item.title
    val description = if (showingTranslation) translation?.text.orEmpty() else details?.description.orEmpty()
    var expanded by rememberSaveable(item.id) { mutableStateOf(false) }

    Column(modifier, verticalArrangement = Arrangement.spacedBy(6.dp)) {
        if (photoCount > 1) PhotoDots(photoCount, photoIndex)

        if (details != null) {
            Row(
                Modifier.clip(RoundedCornerShape(24.dp))
                    .clickable(role = Role.Button) { actions.onSeller(details.sellerId) }
                    .heightIn(min = 48.dp)
                    .padding(end = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Avatar(details.sellerAvatar, 40.dp)
                Spacer(Modifier.width(10.dp))
                Text(
                    details.sellerName ?: stringResource(Res.string.feed_seller),
                    color = Color.White, fontSize = 17.sp, fontWeight = FontWeight.Bold, style = OverPhoto,
                    maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false),
                )
                if (details.sellerVerified) {
                    Spacer(Modifier.width(6.dp))
                    Icon(
                        Icons.Filled.Verified, contentDescription = stringResource(Res.string.feed_verified),
                        tint = SifteColors.Verify, modifier = Modifier.size(20.dp).background(Color.White, CircleShape),
                    )
                }
            }
        }

        Text(
            title, color = Color.White, fontSize = 20.sp, lineHeight = 25.sp, fontWeight = FontWeight.Bold, style = OverPhoto,
            maxLines = 2, overflow = TextOverflow.Ellipsis,
        )

        Row(verticalAlignment = Alignment.Bottom) {
            Text(
                item.localizedMainPrice() ?: stringResource(Res.string.feed_negotiable),
                color = Color.White, fontSize = 24.sp, fontWeight = FontWeight.ExtraBold, style = OverPhoto,
            )
            item.localizedUnitPrice()?.let {
                Spacer(Modifier.width(10.dp))
                Text(it, color = SifteColors.FieldSoft, fontSize = 16.sp, fontWeight = FontWeight.SemiBold, style = OverPhoto, modifier = Modifier.padding(bottom = 3.dp))
            }
        }

        item.village?.takeIf { it.isNotBlank() }?.let { village ->
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Outlined.Place, contentDescription = null, tint = Color.White, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(4.dp))
                Text(village, color = Color.White, fontSize = 16.sp, style = OverPhoto, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }

        if (description.isNotBlank()) {
            val scroll = rememberScrollState()
            Text(
                description,
                color = Color.White.copy(alpha = 0.92f), fontSize = 16.sp, lineHeight = 22.sp, style = OverPhoto,
                maxLines = if (expanded) Int.MAX_VALUE else 2, overflow = TextOverflow.Ellipsis,
                modifier = Modifier
                    .animateContentSize()
                    .then(if (expanded) Modifier.heightIn(max = 220.dp).verticalScroll(scroll) else Modifier)
                    .clickable(role = Role.Button) { expanded = !expanded },
            )
        }

        // On a narrow phone, or with large text, the second button moves to its own line instead of being cut.
        FlowRow(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
            modifier = Modifier.padding(top = 4.dp),
        ) {
            Pill(
                text = stringResource(if (showingTranslation) Res.string.feed_show_original else Res.string.feed_translate),
                icon = Icons.Outlined.Translate,
                loading = translation?.loading == true,
                onClick = actions.onTranslate,
                background = Color.White.copy(alpha = 0.2f),
                content = Color.White,
            )
            Pill(
                text = stringResource(Res.string.feed_more_details),
                icon = Icons.AutoMirrored.Outlined.ArrowForward,
                onClick = actions.onOpen,
                background = Color.White,
                content = SifteColors.Ink,
            )
        }
    }
}

@Composable
private fun PhotoDots(count: Int, current: Int) {
    val label = stringResource(Res.string.feed_photo_n, current + 1, count)
    Row(
        Modifier.padding(bottom = 4.dp).semantics { contentDescription = label },
        horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        repeat(count) { i ->
            Box(
                Modifier.size(if (i == current) 9.dp else 7.dp)
                    .background(if (i == current) Color.White else Color.White.copy(alpha = 0.45f), CircleShape),
            )
        }
    }
}

@Composable
private fun Pill(text: String, icon: ImageVector, onClick: () -> Unit, background: Color, content: Color, loading: Boolean = false) {
    Surface(onClick = onClick, enabled = !loading, shape = RoundedCornerShape(50), color = background, modifier = Modifier.heightIn(min = 48.dp)) {
        Row(Modifier.padding(horizontal = 16.dp, vertical = 12.dp), verticalAlignment = Alignment.CenterVertically) {
            if (loading) {
                CircularProgressIndicator(Modifier.size(18.dp), color = content, strokeWidth = 2.dp)
            } else {
                Icon(icon, contentDescription = null, tint = content, modifier = Modifier.size(20.dp))
            }
            Spacer(Modifier.width(8.dp))
            Text(text, color = content, fontSize = 16.sp, fontWeight = FontWeight.Bold, maxLines = 1)
        }
    }
}

/** Right rail: like, comments, save, share, call or write — same-size icons in 52 dp circles with a count or a word under each. */
@Composable
private fun FeedRail(reactions: Reactions?, contact: RailContact?, calling: Boolean, actions: FeedPageActions) {
    val liked = reactions?.liked == true
    val saved = reactions?.saved == true
    Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        RailButton(
            icon = if (liked) Icons.Filled.Favorite else Icons.Outlined.FavoriteBorder,
            label = reactions?.let { compactCount(it.likes) },
            description = stringResource(if (liked) Res.string.feed_unlike else Res.string.feed_like),
            tint = if (liked) FeedColors.Like else Color.White,
            popOn = liked,
            onClick = actions.onLike,
        )
        RailButton(
            icon = Icons.Outlined.ChatBubbleOutline,
            label = reactions?.let { compactCount(it.comments) },
            description = stringResource(Res.string.feed_comments),
            onClick = actions.onComments,
        )
        RailButton(
            icon = if (saved) Icons.Filled.Bookmark else Icons.Outlined.BookmarkBorder,
            label = reactions?.let { compactCount(it.saves) },
            description = stringResource(if (saved) Res.string.feed_unsave else Res.string.feed_save),
            tint = if (saved) FeedColors.Saved else Color.White,
            popOn = saved,
            onClick = actions.onSave,
        )
        RailButton(
            icon = Icons.Outlined.Share,
            label = stringResource(Res.string.feed_share),
            description = stringResource(Res.string.feed_share),
            onClick = actions.onShare,
        )
        if (contact != null) {
            val call = contact == RailContact.Call
            RailButton(
                icon = if (call) Icons.Filled.Call else Icons.Outlined.Forum,
                label = stringResource(if (call) Res.string.feed_call else Res.string.feed_write),
                description = stringResource(if (call) Res.string.feed_call else Res.string.feed_write_seller),
                background = SifteColors.Field,
                loading = calling,
                onClick = if (call) actions.onCall else actions.onChat,
            )
        }
    }
}

/**
 * One rail button. [popOn] turning true (a like or save) plays a short spring "pop" (1 -> 1.25 -> 1);
 * it plays only after the user's own tap (not on first composition or when reactions load) and not with "Remove animations".
 */
@Composable
private fun RailButton(
    icon: ImageVector,
    label: String?,
    description: String,
    onClick: () -> Unit,
    background: Color = FeedColors.RailCircle,
    tint: Color = Color.White,
    loading: Boolean = false,
    popOn: Boolean = false,
) {
    val spoken = if (label != null && label != description) "$description, $label" else description
    val scale = remember { Animatable(1f) }
    // "Remove animations" turns the pop off.
    val reduceMotion = rememberReduceMotion()
    var previous by remember { mutableStateOf(popOn) }
    // Only the user's own tap pops; reactions arriving from the server (null -> liked) stay still.
    var tapped by remember { mutableStateOf(false) }
    LaunchedEffect(popOn) {
        if (popOn && !previous && tapped && !reduceMotion) {
            scale.animateTo(1.25f, spring(dampingRatio = Spring.DampingRatioNoBouncy, stiffness = Spring.StiffnessHigh))
            scale.animateTo(1f, spring(dampingRatio = Spring.DampingRatioMediumBouncy, stiffness = Spring.StiffnessMedium))
        }
        previous = popOn
        tapped = false
    }
    Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.width(64.dp)) {
        Surface(
            onClick = { tapped = true; onClick() },
            enabled = !loading,
            shape = CircleShape,
            color = background,
            modifier = Modifier
                .size(52.dp)
                .shadow(elevation = 6.dp, shape = CircleShape, ambientColor = Color.Black, spotColor = Color.Black)
                .semantics { contentDescription = spoken },
        ) {
            Box(contentAlignment = Alignment.Center) {
                if (loading) {
                    CircularProgressIndicator(Modifier.size(24.dp), color = tint, strokeWidth = 2.5.dp)
                } else {
                    Icon(icon, contentDescription = null, tint = tint, modifier = Modifier.size(RAIL_ICON).scale(scale.value))
                }
            }
        }
        if (label != null) {
            Text(
                label, color = Color.White, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, style = OverPhoto,
                maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 4.dp),
            )
        }
    }
}

private val RAIL_ICON = 30.dp

/** Round avatar, or a person icon when there is no photo. */
@Composable
internal fun Avatar(url: String?, size: Dp) {
    Box(
        Modifier.size(size).clip(CircleShape).background(SifteColors.FieldSoft),
        contentAlignment = Alignment.Center,
    ) {
        if (url.isNullOrBlank()) {
            Icon(Icons.Outlined.Person, contentDescription = null, tint = SifteColors.FieldDark, modifier = Modifier.size(size * 0.6f))
        } else {
            AsyncImage(model = url, contentDescription = null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize())
        }
    }
}

internal fun FeedMessage.textRes(): StringResource = when (this) {
    FeedMessage.Network -> Res.string.feed_err_network
    FeedMessage.NotFound -> Res.string.feed_err_not_found
    FeedMessage.RateLimited -> Res.string.feed_err_rate_limited
    FeedMessage.ContactRateLimited -> Res.string.feed_err_contact_limit
    FeedMessage.ConversationRateLimited -> Res.string.feed_err_conversation_limit
    FeedMessage.DemoListing -> Res.string.feed_err_demo_listing
    FeedMessage.NoPhone -> Res.string.feed_err_no_phone
    FeedMessage.TranslationUnavailable -> Res.string.feed_err_translation_unavailable
    FeedMessage.SameLanguage -> Res.string.feed_err_same_language
    FeedMessage.Blocked -> Res.string.feed_err_blocked
    FeedMessage.NotActive -> Res.string.feed_err_not_active
    FeedMessage.CommentGone -> Res.string.feed_err_comment_gone
    FeedMessage.Forbidden -> Res.string.feed_err_forbidden
    FeedMessage.Invalid -> Res.string.feed_err_invalid
    FeedMessage.NoDialer -> Res.string.feed_err_no_dialer
    FeedMessage.SignIn -> Res.string.feed_err_sign_in
    FeedMessage.Unknown -> Res.string.feed_err_unknown
}

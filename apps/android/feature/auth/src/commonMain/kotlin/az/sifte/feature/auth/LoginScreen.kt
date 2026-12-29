package az.sifte.feature.auth

import androidx.compose.ui.ExperimentalComposeUiApi
import androidx.compose.ui.backhandler.BackHandler
import az.sifte.core.ui.plainText
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.ChatBubbleOutline
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.ContentPaste
import androidx.compose.material.icons.outlined.ErrorOutline
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material.icons.outlined.Sms
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.autofill.ContentType
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalClipboard
import org.jetbrains.compose.resources.painterResource
import org.jetbrains.compose.resources.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.contentType
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.OffsetMapping
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.text.input.TransformedText
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import az.sifte.core.designsystem.SifteColors
import az.sifte.core.ui.SifteTopBar
import az.sifte.core.ui.PrimaryButton
import az.sifte.core.ui.SecondaryButton
import kotlinx.coroutines.launch
import org.koin.compose.viewmodel.koinViewModel
import az.sifte.feature.auth.res.*

private const val TERMS_URL = "https://sifte.az/qaydalar"
private const val PRIVACY_URL = "https://sifte.az/mexfilik"

/** Azerbaijan flag as an emoji, shown before the fixed +994. */
private const val AZ_FLAG = "🇦🇿"

/** LoginRoute: Google account, or phone number → one-time code where offered; then (first time only) name. */
@OptIn(ExperimentalComposeUiApi::class)
@Composable
internal fun LoginScreen(onClose: () -> Unit, vm: LoginViewModel = koinViewModel()) {
    val state by vm.state.collectAsStateWithLifecycle()
    val googlePicker = rememberGoogleAccountPicker()

    LaunchedEffect(state.done) { if (state.done) onClose() }

    val onBack: () -> Unit = {
        when (state.step) {
            LoginStep.Start -> onClose()
            LoginStep.Code -> vm.changeNumber()
            // The user is already signed in here: going back simply skips the name.
            LoginStep.Name -> vm.skipName()
        }
    }
    BackHandler(enabled = state.step != LoginStep.Start) { onBack() }

    Column(
        Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .imePadding(),
    ) {
        SifteTopBar(title = stringResource(Res.string.auth_title), onBack = onBack)
        Column(
            Modifier
                .weight(1f)
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp)
                .padding(top = 8.dp, bottom = 24.dp)
                .navigationBarsPadding(),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            when (state.step) {
                LoginStep.Start -> StartStep(
                    state = state,
                    onRetry = vm::loadOptions,
                    onGoogle = { vm.signInWithGoogle(googlePicker) },
                    onApple = { appleAccountPicker?.let(vm::signInWithApple) },
                    onPhoneChange = vm::onPhoneChange,
                    onChannelChange = vm::onChannelChange,
                    onSend = vm::sendCode,
                )
                LoginStep.Code -> CodeStep(
                    state = state,
                    onCodeChange = vm::onCodeChange,
                    onChangeNumber = vm::changeNumber,
                    onResend = { vm.resend(it) },
                )
                LoginStep.Name -> NameStep(
                    state = state,
                    onNameChange = vm::onNameChange,
                    onSave = vm::saveName,
                    onSkip = vm::skipName,
                )
            }
        }
    }
}

// ---------------------------------------------------------------- Step 1

@Composable
private fun StartStep(
    state: LoginUiState,
    onRetry: () -> Unit,
    onGoogle: () -> Unit,
    onApple: () -> Unit,
    onPhoneChange: (String) -> Unit,
    onChannelChange: (OtpChannel) -> Unit,
    onSend: () -> Unit,
) {
    val google = state.googleClientId != null
    val account = google || state.appleOffered
    if (account || !state.phoneOffered) {
        StepTitle(stringResource(Res.string.auth_start_title), if (google) stringResource(Res.string.auth_google_subtitle) else null)
    }
    when {
        state.optionsFailed -> {
            ErrorText(stringResource(Res.string.auth_error_options))
            PrimaryButton(stringResource(Res.string.auth_retry), onClick = onRetry)
        }
        state.options == null -> Box(Modifier.fillMaxWidth().padding(vertical = 32.dp), contentAlignment = Alignment.Center) {
            CircularProgressIndicator(color = SifteColors.Field)
        }
        !account && !state.phoneOffered -> ErrorText(stringResource(Res.string.auth_error_login_disabled))
        else -> {
            // Apple asks for its button to be at least as prominent as the others.
            if (state.appleOffered) AppleButton(onApple, enabled = !state.busy, loading = state.appleSigningIn)
            if (google) GoogleButton(onGoogle, enabled = !state.busy, loading = state.googleSigningIn)
            if (account) state.googleError?.let { ErrorText(authErrorMessage(it, state.resendSeconds)) }
            if (account && state.phoneOffered) OrLine()
            if (state.phoneOffered) PhoneForm(state, autoFocus = !account, onPhoneChange, onChannelChange, onSend)
            TermsLine()
        }
    }
}

/** Black with the white apple, as Apple's guidelines require; the same size as the others. */
@Composable
private fun AppleButton(onClick: () -> Unit, enabled: Boolean, loading: Boolean) {
    Button(
        onClick = onClick,
        enabled = enabled,
        modifier = Modifier.fillMaxWidth().heightIn(min = 56.dp),
        shape = RoundedCornerShape(16.dp),
        colors = ButtonDefaults.buttonColors(
            containerColor = Color.Black, contentColor = Color.White,
            disabledContainerColor = Color.Black.copy(alpha = 0.6f), disabledContentColor = Color.White,
        ),
    ) {
        if (loading) {
            CircularProgressIndicator(Modifier.size(22.dp), color = Color.White, strokeWidth = 2.5.dp)
        } else {
            Icon(painterResource(Res.drawable.auth_apple), contentDescription = null, modifier = Modifier.size(22.dp))
            Spacer(Modifier.width(12.dp))
            Text(stringResource(Res.string.auth_apple_button), style = MaterialTheme.typography.labelLarge, fontSize = 17.sp)
        }
    }
}

/** White with the coloured "G", as Google's branding rules require; the same size as [PrimaryButton]. */
@Composable
private fun GoogleButton(onClick: () -> Unit, enabled: Boolean, loading: Boolean) {
    OutlinedButton(
        onClick = onClick,
        enabled = enabled,
        modifier = Modifier.fillMaxWidth().heightIn(min = 56.dp),
        shape = RoundedCornerShape(16.dp),
        border = BorderStroke(1.5.dp, SifteColors.Line),
        colors = ButtonDefaults.outlinedButtonColors(
            containerColor = Color.White, contentColor = SifteColors.Ink,
            disabledContainerColor = Color.White, disabledContentColor = SifteColors.Muted,
        ),
    ) {
        if (loading) {
            CircularProgressIndicator(Modifier.size(22.dp), color = SifteColors.Field, strokeWidth = 2.5.dp)
        } else {
            Image(painterResource(Res.drawable.auth_google), contentDescription = null, modifier = Modifier.size(22.dp))
            Spacer(Modifier.width(12.dp))
            Text(stringResource(Res.string.auth_google_button), style = MaterialTheme.typography.labelLarge, fontSize = 17.sp)
        }
    }
}

@Composable
private fun OrLine() {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        HorizontalDivider(Modifier.weight(1f), color = SifteColors.Line)
        Text(stringResource(Res.string.auth_or), style = MaterialTheme.typography.bodyLarge, color = SifteColors.Muted)
        HorizontalDivider(Modifier.weight(1f), color = SifteColors.Line)
    }
}

@Composable
private fun PhoneForm(
    state: LoginUiState,
    autoFocus: Boolean,
    onPhoneChange: (String) -> Unit,
    onChannelChange: (OtpChannel) -> Unit,
    onSend: () -> Unit,
) {
    val focus = remember { FocusRequester() }
    // Next to the Google button the keyboard would only be in the way.
    LaunchedEffect(Unit) { if (autoFocus) runCatching { focus.requestFocus() } }

    StepTitle(stringResource(Res.string.auth_phone_title), stringResource(Res.string.auth_phone_subtitle))

    PhoneField(
        value = state.phone,
        onValueChange = onPhoneChange,
        isError = state.phoneWrongPrefix || state.error is AuthError.PhoneInvalid,
        onDone = onSend,
        focusRequester = focus,
    )
    when {
        state.error != null -> ErrorText(authErrorMessage(state.error, state.resendSeconds))
        state.phoneWrongPrefix -> ErrorText(stringResource(Res.string.auth_error_phone_prefix))
        else -> Text(
            stringResource(Res.string.auth_phone_hint),
            style = MaterialTheme.typography.bodyLarge,
            color = SifteColors.Muted,
        )
    }

    Text(
        stringResource(Res.string.auth_channel_title),
        style = MaterialTheme.typography.titleMedium,
        color = SifteColors.Ink,
        modifier = Modifier.padding(top = 8.dp),
    )
    Row(
        Modifier.fillMaxWidth().height(IntrinsicSize.Min).selectableGroup(),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        ChannelCard(
            text = stringResource(Res.string.auth_channel_sms),
            icon = Icons.Outlined.Sms,
            selected = state.channel == OtpChannel.Sms,
            onClick = { onChannelChange(OtpChannel.Sms) },
            modifier = Modifier.weight(1f).fillMaxHeight(),
        )
        ChannelCard(
            text = stringResource(Res.string.auth_channel_whatsapp),
            icon = Icons.Outlined.ChatBubbleOutline,
            selected = state.channel == OtpChannel.WhatsApp,
            onClick = { onChannelChange(OtpChannel.WhatsApp) },
            modifier = Modifier.weight(1f).fillMaxHeight(),
        )
    }

    Spacer(Modifier.height(4.dp))
    PrimaryButton(
        text = stringResource(if (state.channel == OtpChannel.Sms) Res.string.auth_send_sms else Res.string.auth_send_whatsapp),
        onClick = onSend,
        enabled = state.phoneValid && !state.busy,
        loading = state.sending,
    )
}

@Composable
private fun PhoneField(
    value: String,
    onValueChange: (String) -> Unit,
    isError: Boolean,
    onDone: () -> Unit,
    focusRequester: FocusRequester,
) {
    val shape = RoundedCornerShape(16.dp)
    val label = stringResource(Res.string.auth_phone_label)
    val textStyle = MaterialTheme.typography.headlineMedium.copy(
        fontSize = 24.sp,
        fontWeight = FontWeight.SemiBold,
        color = SifteColors.Ink,
        letterSpacing = 1.sp,
    )
    Row(
        Modifier
            .fillMaxWidth()
            .heightIn(min = 64.dp)
            .clip(shape)
            .background(MaterialTheme.colorScheme.surface)
            .border(2.dp, if (isError) SifteColors.Danger else SifteColors.Field, shape)
            .padding(horizontal = 16.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(AZ_FLAG, fontSize = 24.sp)
        Spacer(Modifier.width(8.dp))
        Text("+994", style = textStyle.copy(color = SifteColors.Ink2))
        Spacer(Modifier.width(12.dp))
        Box(Modifier.width(1.dp).height(28.dp).background(SifteColors.Line))
        Spacer(Modifier.width(12.dp))
        BasicTextField(
            value = value,
            onValueChange = onValueChange,
            modifier = Modifier
                .weight(1f)
                .padding(vertical = 16.dp)
                .focusRequester(focusRequester)
                .semantics {
                    contentType = ContentType.PhoneNumberNational
                    contentDescription = label
                },
            textStyle = textStyle,
            singleLine = true,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone, imeAction = ImeAction.Done),
            keyboardActions = KeyboardActions(onDone = { onDone() }),
            visualTransformation = AzPhoneVisualTransformation,
            cursorBrush = SolidColor(SifteColors.Field),
            decorationBox = { inner ->
                Box(contentAlignment = Alignment.CenterStart) {
                    if (value.isEmpty()) {
                        Text(stringResource(Res.string.auth_phone_placeholder), style = textStyle.copy(color = SifteColors.Muted))
                    }
                    inner()
                }
            },
        )
    }
}

/** Shows the 9 raw digits as "50 123 45 67" while typing. */
private object AzPhoneVisualTransformation : VisualTransformation {
    override fun filter(text: AnnotatedString): TransformedText {
        val raw = text.text
        val formatted = AzPhone.format(raw)
        return TransformedText(
            AnnotatedString(formatted),
            object : OffsetMapping {
                override fun originalToTransformed(offset: Int): Int =
                    AzPhone.originalToFormatted(offset.coerceIn(0, raw.length)).coerceIn(0, formatted.length)

                override fun transformedToOriginal(offset: Int): Int =
                    AzPhone.formattedToOriginal(offset.coerceIn(0, formatted.length), raw.length)
            },
        )
    }
}

@Composable
private fun ChannelCard(text: String, icon: ImageVector, selected: Boolean, onClick: () -> Unit, modifier: Modifier = Modifier) {
    val shape = RoundedCornerShape(16.dp)
    Box(
        modifier
            .heightIn(min = 104.dp)
            .clip(shape)
            .background(if (selected) SifteColors.FieldSoft else MaterialTheme.colorScheme.surface)
            .border(if (selected) 2.dp else 1.5.dp, if (selected) SifteColors.Field else SifteColors.Line, shape)
            .selectable(selected = selected, role = Role.RadioButton, onClick = onClick)
            .padding(12.dp),
    ) {
        if (selected) {
            Icon(
                Icons.Outlined.CheckCircle,
                contentDescription = null,
                tint = SifteColors.Field,
                modifier = Modifier.align(Alignment.TopEnd).size(20.dp),
            )
        }
        Column(
            Modifier.align(Alignment.Center),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Icon(icon, contentDescription = null, tint = if (selected) SifteColors.Field else SifteColors.Ink2, modifier = Modifier.size(32.dp))
            Text(
                text,
                style = MaterialTheme.typography.titleMedium,
                color = SifteColors.Ink,
                textAlign = TextAlign.Center,
            )
        }
    }
}

@Composable
private fun TermsLine() {
    val terms = stringResource(Res.string.auth_terms_link)
    val privacy = stringResource(Res.string.auth_privacy_link)
    val full = stringResource(Res.string.auth_terms, terms, privacy)
    val style = TextLinkStyles(SpanStyle(color = SifteColors.Field, fontWeight = FontWeight.SemiBold, textDecoration = TextDecoration.Underline))
    val text = buildAnnotatedString {
        append(full)
        listOf(terms to TERMS_URL, privacy to PRIVACY_URL).forEach { (link, url) ->
            val start = full.indexOf(link)
            if (start >= 0) addLink(LinkAnnotation.Url(url, style), start, start + link.length)
        }
    }
    Text(text, style = MaterialTheme.typography.bodyLarge, color = SifteColors.Muted, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())
}

// ---------------------------------------------------------------- Step 2

@Composable
private fun CodeStep(
    state: LoginUiState,
    onCodeChange: (String) -> Unit,
    onChangeNumber: () -> Unit,
    onResend: (OtpChannel) -> Unit,
) {
    val clipboard = LocalClipboard.current
    val scope = rememberCoroutineScope()

    StepTitle(stringResource(Res.string.auth_code_title), null)
    val phone = "+994 " + AzPhone.format(state.phone)
    Text(
        stringResource(if (state.channel == OtpChannel.Sms) Res.string.auth_code_sent_sms else Res.string.auth_code_sent_whatsapp, phone),
        style = MaterialTheme.typography.bodyLarge,
        color = SifteColors.Ink2,
    )
    TextButton(onClick = onChangeNumber, enabled = !state.verifying, modifier = Modifier.heightIn(min = 48.dp)) {
        Text(stringResource(Res.string.auth_change_number), style = MaterialTheme.typography.titleMedium, color = SifteColors.Field)
    }

    CodeBoxes(
        code = state.code,
        onCodeChange = onCodeChange,
        enabled = !state.verifying,
        isError = state.error is AuthError.CodeInvalid,
    )

    if (state.verifying) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            CircularProgressIndicator(Modifier.size(22.dp), color = SifteColors.Field, strokeWidth = 2.5.dp)
            Text(stringResource(Res.string.auth_code_checking), style = MaterialTheme.typography.bodyLarge, color = SifteColors.Ink2)
        }
    }
    state.error?.let { ErrorText(authErrorMessage(it, state.resendSeconds)) }

    TextButton(
        onClick = {
            scope.launch {
                val text = runCatching {
                    clipboard.getClipEntry()?.plainText()
                }.getOrNull()
                if (!text.isNullOrBlank()) onCodeChange(text)
            }
        },
        enabled = !state.verifying,
        modifier = Modifier.heightIn(min = 48.dp),
    ) {
        Icon(Icons.Outlined.ContentPaste, contentDescription = null, tint = SifteColors.Field)
        Spacer(Modifier.width(8.dp))
        Text(stringResource(Res.string.auth_code_paste), style = MaterialTheme.typography.titleMedium, color = SifteColors.Field)
    }

    // The cooldown error already shows the remaining time.
    if (state.resendSeconds > 0 && state.error !is AuthError.Cooldown) {
        Text(
            stringResource(Res.string.auth_resend_in, ResendCountdown.format(state.resendSeconds)),
            style = MaterialTheme.typography.bodyLarge,
            color = SifteColors.Muted,
        )
    }
    SecondaryButton(
        text = stringResource(Res.string.auth_resend),
        onClick = { onResend(state.channel) },
        enabled = state.canResend,
        modifier = Modifier.fillMaxWidth(),
    )
    val other = if (state.channel == OtpChannel.Sms) OtpChannel.WhatsApp else OtpChannel.Sms
    SecondaryButton(
        text = stringResource(if (other == OtpChannel.WhatsApp) Res.string.auth_resend_whatsapp else Res.string.auth_resend_sms),
        onClick = { onResend(other) },
        enabled = state.canResend,
        icon = if (other == OtpChannel.WhatsApp) Icons.Outlined.ChatBubbleOutline else Icons.Outlined.Sms,
        modifier = Modifier.fillMaxWidth(),
    )
    if (state.sending) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            CircularProgressIndicator(Modifier.size(22.dp), color = SifteColors.Field, strokeWidth = 2.5.dp)
            Text(stringResource(Res.string.auth_code_sending), style = MaterialTheme.typography.bodyLarge, color = SifteColors.Ink2)
        }
    }

    Row(
        Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(14.dp))
            .background(SifteColors.FieldSoft)
            .padding(16.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Icon(Icons.Outlined.Lock, contentDescription = null, tint = SifteColors.FieldDark)
        Text(stringResource(Res.string.auth_code_secret), style = MaterialTheme.typography.bodyLarge, color = SifteColors.FieldDark)
    }
}

/**
 * One hidden text field drawn as 4 big boxes. The field keeps the keyboard, SMS autofill (one-time code hint)
 * and paste; the cursor always stays at the end so a tap cannot insert a digit in the middle.
 */
@Composable
private fun CodeBoxes(code: String, onCodeChange: (String) -> Unit, enabled: Boolean, isError: Boolean) {
    val focus = remember { FocusRequester() }
    LaunchedEffect(Unit) { runCatching { focus.requestFocus() } }
    val label = stringResource(Res.string.auth_code_label)
    val shape = RoundedCornerShape(14.dp)

    BasicTextField(
        value = TextFieldValue(code, TextRange(code.length)),
        onValueChange = { onCodeChange(it.text) },
        enabled = enabled,
        singleLine = true,
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword, imeAction = ImeAction.Done),
        modifier = Modifier
            .fillMaxWidth()
            .focusRequester(focus)
            .semantics {
                contentType = ContentType.SmsOtpCode
                contentDescription = label
            },
        decorationBox = { inner ->
            Box {
                Row(
                    Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(12.dp, Alignment.CenterHorizontally),
                ) {
                    repeat(OtpCode.LENGTH) { i ->
                        val digit = code.getOrNull(i)
                        val active = enabled && i == code.length.coerceAtMost(OtpCode.LENGTH - 1)
                        val borderColor = when {
                            isError -> SifteColors.Danger
                            active -> SifteColors.Field
                            digit != null -> SifteColors.Ink2
                            else -> SifteColors.Line
                        }
                        Box(
                            Modifier
                                // Up to 64dp wide, narrower on small phones so all 4 boxes always fit.
                                .weight(1f)
                                .widthIn(max = 64.dp)
                                .height(72.dp)
                                .clip(shape)
                                .background(MaterialTheme.colorScheme.surface)
                                .border(if (active || isError) 2.dp else 1.5.dp, borderColor, shape),
                            contentAlignment = Alignment.Center,
                        ) {
                            Text(
                                digit?.toString().orEmpty(),
                                fontSize = 32.sp,
                                fontWeight = FontWeight.Bold,
                                color = SifteColors.Ink,
                            )
                        }
                    }
                }
                Box(Modifier.matchParentSize().alpha(0f)) { inner() }
            }
        },
    )
}

// ---------------------------------------------------------------- Step 3

@Composable
private fun NameStep(
    state: LoginUiState,
    onNameChange: (String) -> Unit,
    onSave: () -> Unit,
    onSkip: () -> Unit,
) {
    val focus = remember { FocusRequester() }
    LaunchedEffect(Unit) { runCatching { focus.requestFocus() } }

    StepTitle(stringResource(Res.string.auth_name_title), stringResource(Res.string.auth_name_subtitle))
    OutlinedTextField(
        value = state.name,
        onValueChange = onNameChange,
        singleLine = true,
        enabled = !state.savingName,
        isError = state.error is AuthError.NameInvalid,
        textStyle = MaterialTheme.typography.bodyLarge.copy(fontSize = 20.sp),
        placeholder = { Text(stringResource(Res.string.auth_name_placeholder), fontSize = 20.sp) },
        keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Words, imeAction = ImeAction.Done),
        keyboardActions = KeyboardActions(onDone = { onSave() }),
        shape = RoundedCornerShape(16.dp),
        colors = OutlinedTextFieldDefaults.colors(
            focusedBorderColor = SifteColors.Field,
            unfocusedBorderColor = SifteColors.Line,
            errorBorderColor = SifteColors.Danger,
            cursorColor = SifteColors.Field,
        ),
        modifier = Modifier
            .fillMaxWidth()
            .heightIn(min = 64.dp)
            .focusRequester(focus)
            .semantics { contentType = ContentType.PersonFullName },
    )
    state.error?.let { ErrorText(authErrorMessage(it, state.resendSeconds)) }
    Spacer(Modifier.height(4.dp))
    PrimaryButton(
        text = stringResource(Res.string.auth_name_save),
        onClick = onSave,
        enabled = state.nameValid && !state.busy,
        loading = state.savingName,
    )
    TextButton(
        onClick = onSkip,
        enabled = !state.savingName,
        modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
    ) {
        Text(stringResource(Res.string.auth_name_skip), style = MaterialTheme.typography.titleMedium, color = SifteColors.Ink2)
    }
}

// ---------------------------------------------------------------- shared bits

@Composable
private fun StepTitle(title: String, subtitle: String?) {
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(title, style = MaterialTheme.typography.headlineMedium, color = SifteColors.Ink)
        if (subtitle != null) {
            Text(subtitle, style = MaterialTheme.typography.bodyLarge, color = SifteColors.Muted)
        }
    }
}

@Composable
private fun ErrorText(message: String) {
    Row(
        Modifier.fillMaxWidth().semantics { liveRegion = LiveRegionMode.Polite },
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Icon(Icons.Outlined.ErrorOutline, contentDescription = null, tint = SifteColors.Danger, modifier = Modifier.padding(top = 2.dp))
        Text(message, style = MaterialTheme.typography.bodyLarge, color = SifteColors.Danger)
    }
}

/** Plain-words message for every error the sign-in flow can hit. */
@Composable
private fun authErrorMessage(error: AuthError, resendSeconds: Int): String = when (error) {
    AuthError.PhoneInvalid -> stringResource(Res.string.auth_error_phone_invalid)
    is AuthError.Cooldown -> stringResource(Res.string.auth_error_cooldown, ResendCountdown.format(resendSeconds))
    AuthError.RateLimited -> stringResource(Res.string.auth_error_rate_limited)
    is AuthError.CodeInvalid -> when (val left = error.attemptsLeft) {
        null -> stringResource(Res.string.auth_error_code_invalid)
        0 -> stringResource(Res.string.auth_error_code_invalid_last)
        else -> stringResource(Res.string.auth_error_code_invalid_left, left)
    }
    AuthError.CodeExpired -> stringResource(Res.string.auth_error_code_expired)
    AuthError.TooManyAttempts -> stringResource(Res.string.auth_error_too_many_attempts)
    AuthError.Blocked -> stringResource(Res.string.auth_error_blocked)
    AuthError.NameInvalid -> stringResource(Res.string.auth_error_name_invalid)
    AuthError.NameNotAllowed -> stringResource(Res.string.auth_error_name_not_allowed)
    AuthError.GoogleNoAccount -> stringResource(Res.string.auth_error_google_no_account)
    AuthError.GoogleUnavailable -> stringResource(Res.string.auth_error_google_unavailable)
    AuthError.GoogleFailed -> stringResource(Res.string.auth_error_google_failed)
    AuthError.AppleFailed -> stringResource(Res.string.auth_error_apple_failed)
    AuthError.GoogleRateLimited -> stringResource(Res.string.auth_error_google_rate_limited)
    AuthError.LoginDisabled -> stringResource(Res.string.auth_error_login_disabled)
    AuthError.Network -> stringResource(Res.string.auth_error_network)
    AuthError.Unknown -> stringResource(Res.string.auth_error_unknown)
}

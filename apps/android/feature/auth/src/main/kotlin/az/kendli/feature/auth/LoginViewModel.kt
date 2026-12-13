package az.kendli.feature.auth

import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import az.kendli.core.network.SessionManager
import az.kendli.core.network.Tokens
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

enum class LoginStep { Phone, Code, Name }

data class LoginUiState(
    val step: LoginStep = LoginStep.Phone,
    /** The 9 local digits after +994. */
    val phone: String = "",
    val channel: OtpChannel = OtpChannel.Sms,
    val sending: Boolean = false,
    val code: String = "",
    val verifying: Boolean = false,
    /** Seconds until a new code may be requested; 0 = allowed now. */
    val resendSeconds: Int = 0,
    val name: String = "",
    val savingName: Boolean = false,
    val error: AuthError? = null,
    /** Signed in (and name saved or skipped): the screen closes itself. */
    val done: Boolean = false,
) {
    val phoneValid: Boolean get() = AzPhone.isValid(phone)
    val phoneWrongPrefix: Boolean get() = AzPhone.hasWrongPrefix(phone)
    val canResend: Boolean get() = ResendCountdown.canResend(resendSeconds) && !sending && !verifying
    val nameValid: Boolean get() = name.trim().length in 1..NAME_MAX
    val busy: Boolean get() = sending || verifying || savingName

    companion object {
        const val CODE_LENGTH = OtpCode.LENGTH
        const val NAME_MAX = 80
    }
}

/**
 * Phone sign-in: number → one-time code → (new users) name. The state lives here so it survives rotation;
 * the step, number, channel and name are also kept in [saved] so they survive process death.
 */
class LoginViewModel(
    private val api: AuthApi,
    private val session: SessionManager,
    private val saved: SavedStateHandle,
) : ViewModel() {

    private val _state = MutableStateFlow(restore())
    val state: StateFlow<LoginUiState> = _state.asStateFlow()

    private var countdownJob: Job? = null

    init {
        viewModelScope.launch {
            _state.collect { s ->
                saved[KEY_STEP] = s.step.name
                saved[KEY_PHONE] = s.phone
                saved[KEY_CHANNEL] = s.channel.name
                saved[KEY_NAME] = s.name
            }
        }
    }

    private fun restore(): LoginUiState {
        val phone = AzPhone.sanitize(saved.get<String>(KEY_PHONE).orEmpty())
        val step = saved.get<String>(KEY_STEP)?.let { n -> LoginStep.entries.firstOrNull { it.name == n } } ?: LoginStep.Phone
        return LoginUiState(
            // Without a valid number the code step makes no sense.
            step = if (step == LoginStep.Code && !AzPhone.isValid(phone)) LoginStep.Phone else step,
            phone = phone,
            channel = saved.get<String>(KEY_CHANNEL)?.let { n -> OtpChannel.entries.firstOrNull { it.name == n } } ?: OtpChannel.Sms,
            name = saved.get<String>(KEY_NAME).orEmpty(),
        )
    }

    // ---- Step 1: phone ----

    fun onPhoneChange(input: String) {
        if (_state.value.sending) return
        _state.update { it.copy(phone = AzPhone.sanitize(input), error = null) }
    }

    fun onChannelChange(channel: OtpChannel) {
        _state.update { it.copy(channel = channel, error = null) }
    }

    /** Step 1 main button. */
    fun sendCode() {
        val s = _state.value
        if (s.busy) return
        if (!s.phoneValid) { _state.update { it.copy(error = AuthError.PhoneInvalid) }; return }
        requestCode(s.channel)
    }

    // ---- Step 2: code ----

    fun onCodeChange(input: String) {
        val s = _state.value
        if (s.verifying) return
        val code = OtpCode.clean(input)
        _state.update { it.copy(code = code, error = if (code.isEmpty()) it.error else null) }
        if (code.length == LoginUiState.CODE_LENGTH && code != s.code) verify()
    }

    fun verify() {
        val s = _state.value
        val phone = AzPhone.toE164(s.phone) ?: return
        if (s.code.length != LoginUiState.CODE_LENGTH || s.verifying) return
        _state.update { it.copy(verifying = true, error = null) }
        viewModelScope.launch {
            try {
                val result = api.verifyOtp(phone, s.code)
                session.signIn(Tokens(result.accessToken, result.refreshToken))
                countdownJob?.cancel()
                _state.update {
                    if (result.isNewUser) it.copy(verifying = false, step = LoginStep.Name)
                    else it.copy(verifying = false, done = true)
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                val error = authErrorOf(e)
                _state.update { it.copy(verifying = false, code = "", error = error) }
            }
        }
    }

    /** "Kodu yenidən göndər" with the current channel, or the WhatsApp / SMS switch with the other one. */
    fun resend(channel: OtpChannel = _state.value.channel) {
        if (!_state.value.canResend) return
        requestCode(channel)
    }

    /** "Nömrəni dəyiş": back to step 1, keeping the number for editing. */
    fun changeNumber() {
        // While a code is being sent its reply would pull the user straight back to the code step.
        if (_state.value.verifying || _state.value.sending) return
        _state.update { it.copy(step = LoginStep.Phone, code = "", error = null) }
    }

    // ---- Step 3: name ----

    fun onNameChange(input: String) {
        _state.update { it.copy(name = input.take(LoginUiState.NAME_MAX), error = null) }
    }

    fun saveName() {
        val s = _state.value
        if (s.savingName) return
        if (!s.nameValid) { _state.update { it.copy(error = AuthError.NameInvalid) }; return }
        _state.update { it.copy(savingName = true, error = null) }
        viewModelScope.launch {
            try {
                api.updateName(s.name.trim())
                _state.update { it.copy(savingName = false, done = true) }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                val error = (e as? AuthApiException)?.takeIf { it.code == "validation_failed" }?.let { AuthError.NameInvalid } ?: authErrorOf(e)
                _state.update { it.copy(savingName = false, error = error) }
            }
        }
    }

    /** The name is optional: the user is already signed in. */
    fun skipName() {
        if (_state.value.savingName) return
        _state.update { it.copy(done = true, error = null) }
    }

    fun dismissError() {
        _state.update { it.copy(error = null) }
    }

    // ---- internals ----

    private companion object {
        const val KEY_STEP = "login_step"
        const val KEY_PHONE = "login_phone"
        const val KEY_CHANNEL = "login_channel"
        const val KEY_NAME = "login_name"
    }

    private fun requestCode(channel: OtpChannel) {
        val phone = AzPhone.toE164(_state.value.phone) ?: run {
            _state.update { it.copy(error = AuthError.PhoneInvalid) }
            return
        }
        _state.update { it.copy(sending = true, channel = channel, error = null) }
        viewModelScope.launch {
            try {
                val sent = api.requestOtp(phone, channel)
                _state.update { it.copy(sending = false, step = LoginStep.Code, code = "") }
                startCountdown(ResendCountdown.start(sent.resendIn))
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                val error = (e as? AuthApiException)?.takeIf { it.code == "validation_failed" }?.let { AuthError.PhoneInvalid } ?: authErrorOf(e)
                if (error is AuthError.Cooldown) {
                    // A code was sent to this number moments ago and is still valid: let the user type it.
                    _state.update { it.copy(sending = false, step = LoginStep.Code, error = error) }
                    startCountdown(error.seconds)
                } else {
                    _state.update { it.copy(sending = false, error = error) }
                }
            }
        }
    }

    private fun startCountdown(seconds: Int) {
        countdownJob?.cancel()
        _state.update { it.copy(resendSeconds = seconds) }
        countdownJob = viewModelScope.launch {
            while (isActive && _state.value.resendSeconds > 0) {
                delay(1_000)
                _state.update { s ->
                    val left = ResendCountdown.tick(s.resendSeconds)
                    // The cooldown message only makes sense while the timer runs.
                    s.copy(resendSeconds = left, error = if (left == 0 && s.error is AuthError.Cooldown) null else s.error)
                }
            }
        }
    }
}

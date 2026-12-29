package az.sifte.feature.profile

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import az.sifte.core.network.AppPrefs
import az.sifte.core.network.SessionManager
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class SettingsUiState(
    val signedIn: Boolean = false,
    val textSize: TextSize = TextSize.Normal,
    val prefs: Map<String, Boolean>? = null,
    val prefsLoading: Boolean = false,
    val prefsError: ProfileError? = null,
    val signingOut: Boolean = false,
    val deleting: Boolean = false,
    val error: ProfileError? = null,
    /** Set after sign-out or account deletion; the screen closes itself. */
    val leftAccount: Boolean = false,
)

class SettingsViewModel(
    private val api: ProfileApi,
    private val session: SessionManager,
    private val appPrefs: AppPrefs,
) : ViewModel() {
    private val _state = MutableStateFlow(SettingsUiState())
    val state: StateFlow<SettingsUiState> = _state.asStateFlow()

    init {
        viewModelScope.launch {
            appPrefs.fontScale.collect { scale -> _state.update { it.copy(textSize = TextSize.closestTo(scale)) } }
        }
        viewModelScope.launch {
            session.signedIn.collect { signedIn ->
                _state.update { it.copy(signedIn = signedIn == true) }
                if (signedIn == true && _state.value.prefs == null) loadPrefs()
            }
        }
    }

    fun loadPrefs() {
        _state.update { it.copy(prefsLoading = true, prefsError = null) }
        viewModelScope.launch {
            try {
                val prefs = api.notificationPrefs()
                _state.update { it.copy(prefsLoading = false, prefs = prefs) }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                _state.update { it.copy(prefsLoading = false, prefsError = profileErrorOf(e)) }
            }
        }
    }

    fun setTextSize(size: TextSize) {
        _state.update { it.copy(textSize = size) }
        viewModelScope.launch {
            appPrefs.setFontScale(size.scale)
            if (_state.value.signedIn) runCatching { api.updateMe(UpdateMeBody(fontScale = size.scale)) }
        }
    }

    /** The app locale is switched by the screen; this keeps the account's language (for SMS and push texts) in step. */
    fun onLanguageChosen(lang: String) {
        if (!_state.value.signedIn) return
        viewModelScope.launch { runCatching { api.updateMe(UpdateMeBody(lang = lang)) } }
    }

    fun setPref(type: String, enabled: Boolean) {
        val before = _state.value.prefs ?: return
        _state.update { it.copy(prefs = togglePref(before, type, enabled), error = null) }
        viewModelScope.launch {
            try {
                val saved = api.setNotificationPref(type, enabled)
                _state.update { it.copy(prefs = saved) }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                _state.update { s -> s.copy(prefs = s.prefs?.let { togglePref(it, type, !enabled) }, error = profileErrorOf(e)) }
            }
        }
    }

    fun signOut() {
        if (_state.value.signingOut) return
        _state.update { it.copy(signingOut = true) }
        viewModelScope.launch {
            endSession()
            _state.update { it.copy(signingOut = false, leftAccount = true) }
        }
    }

    /** Unlike [signOut] this fails when the server cannot be reached: the other devices would stay signed in. */
    fun signOutEverywhere() {
        if (_state.value.signingOut) return
        _state.update { it.copy(signingOut = true, error = null) }
        viewModelScope.launch {
            try {
                api.logoutAll()
                session.signOut()
                _state.update { it.copy(signingOut = false, leftAccount = true) }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                _state.update { it.copy(signingOut = false, error = profileErrorOf(e)) }
            }
        }
    }

    fun deleteAccount() {
        if (_state.value.deleting) return
        _state.update { it.copy(deleting = true, error = null) }
        viewModelScope.launch {
            try {
                api.deleteMe()
                endSession()
                _state.update { it.copy(deleting = false, leftAccount = true) }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                _state.update { it.copy(deleting = false, error = profileErrorOf(e)) }
            }
        }
    }

    fun errorShown() = _state.update { it.copy(error = null) }

    /** Revokes the refresh token on the server (best effort), then forgets the tokens on this phone. */
    private suspend fun endSession() = session.signOut { api.logout(it) }
}

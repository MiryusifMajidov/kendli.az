package az.kendli.feature.profile

import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

enum class VerifyPhoto { Front, Selfie }

data class VerifyUiState(
    val loading: Boolean = true,
    val loadError: ProfileError? = null,
    val status: VerificationStatus? = null,
    /** content:// URIs of the chosen photos, as strings so the state stays plain data. */
    val frontUri: String? = null,
    val selfieUri: String? = null,
    val submitting: Boolean = false,
    val error: ProfileError? = null,
) {
    val phase: VerifyPhase? get() = status?.let { verifyPhase(it) }
    val eligible: Boolean get() = status?.let { canSubmitVerification(it.eligibility) } == true
    val canSubmit: Boolean get() = eligible && frontUri != null && selfieUri != null && !submitting
}

/** ID check: GET /me/verification, POST /media/verification (front + selfie), POST /me/verification. */
class VerifyViewModel(private val savedState: SavedStateHandle, private val api: ProfileApi) : ViewModel() {
    // The camera app may push this app out of memory; the photos already chosen are kept in savedState.
    private val _state = MutableStateFlow(
        VerifyUiState(frontUri = savedState.get<String>(KEY_FRONT), selfieUri = savedState.get<String>(KEY_SELFIE)),
    )
    val state: StateFlow<VerifyUiState> = _state.asStateFlow()

    init {
        load()
        viewModelScope.launch {
            _state.collect { s ->
                savedState[KEY_FRONT] = s.frontUri
                savedState[KEY_SELFIE] = s.selfieUri
            }
        }
    }

    fun load() {
        _state.update { it.copy(loading = true, loadError = null) }
        viewModelScope.launch {
            try {
                val status = api.verification()
                _state.update { it.copy(loading = false, status = status) }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                _state.update { it.copy(loading = false, loadError = profileErrorOf(e)) }
            }
        }
    }

    fun setPhoto(which: VerifyPhoto, uri: String) = _state.update {
        when (which) {
            VerifyPhoto.Front -> it.copy(frontUri = uri, error = null)
            VerifyPhoto.Selfie -> it.copy(selfieUri = uri, error = null)
        }
    }

    /** [readJpeg] turns a URI into upload-ready JPEG bytes off the main thread. */
    fun submit(readJpeg: suspend (String) -> ByteArray, onUploaded: () -> Unit = {}) {
        val s = _state.value
        val front = s.frontUri ?: return
        val selfie = s.selfieUri ?: return
        if (!s.canSubmit) return
        _state.update { it.copy(submitting = true, error = null) }
        viewModelScope.launch {
            val bytes = try {
                readJpeg(front) to readJpeg(selfie)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                _state.update { it.copy(submitting = false, error = ProfileError.ImageType) }
                return@launch
            }
            try {
                val keys = api.uploadVerification(bytes.first, bytes.second)
                api.submitVerification(keys)
                onUploaded()
                val status = runCatching { api.verification() }.getOrNull()
                    ?: s.status?.copy(latest = VerificationLatest(status = "pending"))
                _state.update { it.copy(submitting = false, status = status, frontUri = null, selfieUri = null) }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                val err = profileErrorOf(e)
                _state.update { it.copy(submitting = false, error = err) }
                if (err == ProfileError.VerificationPending || err == ProfileError.AlreadyVerified) load()
            }
        }
    }
}

private const val KEY_FRONT = "verify_front_uri"
private const val KEY_SELFIE = "verify_selfie_uri"

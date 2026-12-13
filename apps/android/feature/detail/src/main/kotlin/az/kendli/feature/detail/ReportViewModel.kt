package az.kendli.feature.detail

import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.navigation.toRoute
import az.kendli.core.navigation.ReportRoute
import az.kendli.feature.detail.data.DetailApi
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

enum class ReportOutcome { Sent, AlreadyReported }

data class ReportUiState(
    val targetType: String,
    val reasons: List<ReportReason>,
    val reason: ReportReason? = null,
    val note: String = "",
    val sending: Boolean = false,
    val problem: ReportProblem? = null,
    val error: DetailError? = null,
    val outcome: ReportOutcome? = null,
)

class ReportViewModel(private val savedStateHandle: SavedStateHandle, private val api: DetailApi) : ViewModel() {

    private val route = savedStateHandle.toRoute<ReportRoute>()
    private val reasons = reasonsFor(route.targetType)

    // The chosen reason and the note survive process death (the user may leave to sign in or take a call).
    private val _state = MutableStateFlow(
        ReportUiState(
            targetType = route.targetType,
            reasons = reasons,
            reason = savedStateHandle.get<String>(REASON_KEY)?.let { code -> reasons.firstOrNull { it.api == code } },
            note = savedStateHandle[NOTE_KEY] ?: "",
        ),
    )
    val state: StateFlow<ReportUiState> = _state.asStateFlow()

    fun choose(reason: ReportReason) {
        savedStateHandle[REASON_KEY] = reason.api
        _state.update { it.copy(reason = reason, problem = null, error = null) }
    }

    fun onNoteChange(text: String) {
        val note = text.take(REPORT_NOTE_MAX)
        savedStateHandle[NOTE_KEY] = note
        _state.update { it.copy(note = note, problem = if (it.problem == ReportProblem.NoteTooLong) null else it.problem) }
    }

    private companion object {
        const val REASON_KEY = "detail_report_reason"
        const val NOTE_KEY = "detail_report_note"
    }

    fun submit() {
        val s = _state.value
        if (s.sending || s.outcome != null) return
        val problem = validateReport(s.reason, s.note)
        if (problem != null) { _state.update { it.copy(problem = problem) }; return }
        val reason = s.reason ?: return
        viewModelScope.launch {
            _state.update { it.copy(sending = true, error = null) }
            try {
                api.report(route.targetType, route.targetId, reason.api, reportNoteOrNull(s.note))
                _state.update { it.copy(sending = false, outcome = ReportOutcome.Sent) }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Throwable) {
                val error = detailErrorOf(e)
                _state.update {
                    if (error == DetailError.AlreadyReported) it.copy(sending = false, outcome = ReportOutcome.AlreadyReported)
                    else it.copy(sending = false, error = error)
                }
            }
        }
    }
}

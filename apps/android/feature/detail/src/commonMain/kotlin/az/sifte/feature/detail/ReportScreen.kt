package az.sifte.feature.detail

import az.sifte.feature.detail.res.*
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.RadioButton
import androidx.compose.material3.RadioButtonDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import org.jetbrains.compose.resources.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavController
import az.sifte.core.designsystem.SifteColors
import az.sifte.core.ui.SifteTopBar
import az.sifte.core.ui.MessageState
import az.sifte.core.ui.PrimaryButton
import az.sifte.core.ui.RequireSignIn
import org.koin.compose.viewmodel.koinViewModel

/** POST /reports needs a signed-in user, so guests are asked to sign in first. */
@Composable
fun ReportScreen(nav: NavController, vm: ReportViewModel = koinViewModel()) {
    val state by vm.state.collectAsStateWithLifecycle()
    Column(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
        SifteTopBar(title = stringResource(reportTitleRes(state.targetType)), onBack = { nav.popBackStack() })
        RequireSignIn(nav, stringResource(Res.string.detail_report_sign_in)) {
            when (state.outcome) {
                ReportOutcome.Sent -> MessageState(
                    title = stringResource(Res.string.detail_report_done_title),
                    body = stringResource(Res.string.detail_report_done_body),
                    actionText = stringResource(Res.string.detail_go_back),
                    onAction = { nav.popBackStack() },
                    icon = Icons.Outlined.CheckCircle,
                    modifier = Modifier.navigationBarsPadding(),
                )
                ReportOutcome.AlreadyReported -> MessageState(
                    title = stringResource(Res.string.detail_report_dup_title),
                    body = stringResource(Res.string.detail_report_dup_body),
                    actionText = stringResource(Res.string.detail_go_back),
                    onAction = { nav.popBackStack() },
                    icon = Icons.Outlined.Info,
                    modifier = Modifier.navigationBarsPadding(),
                )
                null -> ReportForm(state, vm)
            }
        }
    }
}

@Composable
private fun ReportForm(state: ReportUiState, vm: ReportViewModel) {
    Column(Modifier.fillMaxSize().imePadding()) {
        Column(
            Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(horizontal = 16.dp),
        ) {
            Text(stringResource(Res.string.detail_report_intro), style = MaterialTheme.typography.bodyLarge, fontSize = 17.sp, color = SifteColors.Ink2)
            Spacer(Modifier.height(12.dp))
            Column(Modifier.selectableGroup(), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                state.reasons.forEach { reason ->
                    ReasonCard(reason, selected = state.reason == reason, onClick = { vm.choose(reason) })
                }
            }
            Spacer(Modifier.height(16.dp))
            OutlinedTextField(
                value = state.note,
                onValueChange = vm::onNoteChange,
                modifier = Modifier.fillMaxWidth(),
                label = { Text(stringResource(Res.string.detail_report_note), fontSize = 16.sp) },
                placeholder = { Text(stringResource(Res.string.detail_report_note_hint), fontSize = 16.sp) },
                textStyle = MaterialTheme.typography.bodyLarge,
                minLines = 3,
                maxLines = 6,
                enabled = !state.sending,
                shape = RoundedCornerShape(14.dp),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = SifteColors.Field,
                    unfocusedBorderColor = SifteColors.Line,
                    focusedContainerColor = Color.White,
                    unfocusedContainerColor = Color.White,
                    focusedLabelColor = SifteColors.Field,
                ),
                supportingText = {
                    Text(stringResource(Res.string.detail_comment_counter, state.note.length, REPORT_NOTE_MAX), color = SifteColors.Muted, fontSize = 13.sp)
                },
            )
            Spacer(Modifier.height(16.dp))
        }
        Column(Modifier.fillMaxWidth().navigationBarsPadding().padding(16.dp)) {
            val problem = when {
                state.problem == ReportProblem.NoReason -> stringResource(Res.string.detail_report_no_reason)
                state.problem == ReportProblem.NoteTooLong -> stringResource(Res.string.detail_report_note_long)
                state.error == DetailError.ListingNotFound -> stringResource(Res.string.detail_report_target_gone)
                state.error != null -> stringResource(errorRes(state.error))
                else -> null
            }
            if (problem != null) {
                Text(problem, color = SifteColors.Danger, fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
                Spacer(Modifier.height(8.dp))
            }
            PrimaryButton(
                text = stringResource(Res.string.detail_report_send),
                onClick = vm::submit,
                loading = state.sending,
                color = SifteColors.Danger,
            )
        }
    }
}

/** A big tappable card with a radio button, the reason and a plain-words hint. */
@Composable
private fun ReasonCard(reason: ReportReason, selected: Boolean, onClick: () -> Unit) {
    Surface(
        modifier = Modifier.fillMaxWidth().heightIn(min = 64.dp)
            .selectable(selected = selected, onClick = onClick, role = Role.RadioButton),
        shape = RoundedCornerShape(16.dp),
        color = if (selected) SifteColors.FieldSoft else Color.White,
        border = BorderStroke(if (selected) 2.dp else 1.5.dp, if (selected) SifteColors.Field else SifteColors.Line),
    ) {
        Row(Modifier.padding(horizontal = 12.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
            RadioButton(
                selected = selected,
                onClick = null,
                colors = RadioButtonDefaults.colors(selectedColor = SifteColors.Field, unselectedColor = SifteColors.Muted),
            )
            Spacer(Modifier.width(10.dp))
            Column(Modifier.weight(1f)) {
                Text(stringResource(reasonRes(reason)), fontWeight = FontWeight.Bold, fontSize = 17.sp, color = SifteColors.Ink)
                Text(stringResource(reasonHintRes(reason)), fontSize = 16.sp, color = SifteColors.Muted)
            }
        }
    }
}

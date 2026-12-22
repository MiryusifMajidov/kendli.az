package az.sifte.core.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import org.jetbrains.compose.resources.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import az.sifte.core.designsystem.SifteColors
import az.sifte.core.ui.res.Res
import az.sifte.core.ui.res.ui_error_title
import az.sifte.core.ui.res.ui_error_body
import az.sifte.core.ui.res.ui_retry

/** The one main action on a screen: full width, 56 dp, green. */
@Composable
fun PrimaryButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true, loading: Boolean = false, icon: ImageVector? = null, color: Color = SifteColors.Field) {
    // White is unreadable on the yellow "post a listing" button.
    val content = if (color == SifteColors.Wheat) SifteColors.Ink else Color.White
    Button(
        onClick = onClick,
        enabled = enabled && !loading,
        modifier = modifier.fillMaxWidth().heightIn(min = 56.dp),
        shape = RoundedCornerShape(16.dp),
        colors = ButtonDefaults.buttonColors(containerColor = color, contentColor = content),
    ) {
        if (loading) {
            CircularProgressIndicator(Modifier.size(22.dp), color = content, strokeWidth = 2.5.dp)
        } else {
            if (icon != null) { Icon(icon, contentDescription = null); Spacer(Modifier.size(8.dp)) }
            Text(text, style = MaterialTheme.typography.labelLarge, fontSize = 17.sp)
        }
    }
}

@Composable
fun SecondaryButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true, icon: ImageVector? = null) {
    OutlinedButton(
        onClick = onClick,
        enabled = enabled,
        modifier = modifier.heightIn(min = 52.dp),
        shape = RoundedCornerShape(16.dp),
        border = BorderStroke(1.5.dp, SifteColors.Line),
        colors = ButtonDefaults.outlinedButtonColors(contentColor = SifteColors.Ink),
    ) {
        if (icon != null) { Icon(icon, contentDescription = null); Spacer(Modifier.size(8.dp)) }
        Text(text, style = MaterialTheme.typography.labelLarge)
    }
}

/** A pill the user taps to choose; [selected] chips are green. 44 dp tall. */
@Composable
fun SifteChip(text: String, selected: Boolean, onClick: () -> Unit, modifier: Modifier = Modifier) {
    Surface(
        onClick = onClick,
        modifier = modifier.heightIn(min = 44.dp).semantics { this.selected = selected; role = Role.Tab },
        shape = RoundedCornerShape(50),
        color = if (selected) SifteColors.FieldSoft else Color.White,
        border = BorderStroke(1.5.dp, if (selected) SifteColors.Field else SifteColors.Line),
    ) {
        Box(Modifier.padding(horizontal = 16.dp, vertical = 10.dp), contentAlignment = Alignment.Center) {
            Text(text, color = if (selected) SifteColors.FieldDark else SifteColors.Ink, fontWeight = FontWeight.SemiBold, fontSize = 15.sp)
        }
    }
}

/** A horizontally scrolling single-choice chip row. */
@Composable
fun <T> ChipRow(options: List<Pair<T, String>>, selected: T, onSelect: (T) -> Unit, modifier: Modifier = Modifier, contentPadding: PaddingValues = PaddingValues(horizontal = 16.dp)) {
    LazyRow(modifier = modifier, horizontalArrangement = Arrangement.spacedBy(8.dp), contentPadding = contentPadding) {
        items(options, key = { it.first.toString() }) { (value, label) -> SifteChip(label, value == selected, { onSelect(value) }) }
    }
}

/** Two to four equal segments, e.g. Satış | İcarə or Torpaq | Texnika. */
@Composable
fun <T> Segmented(options: List<Pair<T, String>>, selected: T, onSelect: (T) -> Unit, modifier: Modifier = Modifier) {
    Row(
        modifier.fillMaxWidth().background(Color(0xFFE3E9DF), RoundedCornerShape(16.dp)).padding(4.dp),
        horizontalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        options.forEach { (value, label) ->
            val on = value == selected
            Surface(
                onClick = { onSelect(value) },
                modifier = Modifier.weight(1f).heightIn(min = 44.dp).semantics { this.selected = on; role = Role.RadioButton },
                shape = RoundedCornerShape(12.dp),
                color = if (on) Color.White else Color.Transparent,
                shadowElevation = if (on) 1.dp else 0.dp,
            ) {
                Box(contentAlignment = Alignment.Center) {
                    Text(label, fontWeight = FontWeight.Bold, fontSize = 15.sp, color = if (on) SifteColors.Ink else SifteColors.Ink2)
                }
            }
        }
    }
}

@Composable
fun Badge(text: String, background: Color, content: Color = Color.White, modifier: Modifier = Modifier) {
    Box(modifier.background(background, RoundedCornerShape(6.dp)).padding(horizontal = 8.dp, vertical = 3.dp)) {
        Text(text.uppercase(), color = content, fontSize = 11.sp, fontWeight = FontWeight.ExtraBold)
    }
}

/** Centered message with an optional action — used for empty lists and load errors. */
@Composable
fun MessageState(title: String, body: String? = null, actionText: String? = null, onAction: (() -> Unit)? = null, icon: ImageVector? = null, modifier: Modifier = Modifier) {
    Column(modifier.fillMaxSize().padding(32.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
        if (icon != null) Icon(icon, contentDescription = null, tint = SifteColors.Muted, modifier = Modifier.size(48.dp))
        Spacer(Modifier.size(12.dp))
        Text(title, style = MaterialTheme.typography.titleLarge, textAlign = TextAlign.Center)
        if (body != null) { Spacer(Modifier.size(6.dp)); Text(body, style = MaterialTheme.typography.bodyLarge, color = SifteColors.Muted, textAlign = TextAlign.Center) }
        if (actionText != null && onAction != null) { Spacer(Modifier.size(20.dp)); PrimaryButton(actionText, onAction, Modifier.fillMaxWidth(0.7f)) }
    }
}

@Composable
fun LoadingState(modifier: Modifier = Modifier) {
    Box(modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator(color = SifteColors.Field) }
}

@Composable
fun ErrorState(onRetry: () -> Unit, modifier: Modifier = Modifier) {
    MessageState(stringResource(Res.string.ui_error_title), stringResource(Res.string.ui_error_body), stringResource(Res.string.ui_retry), onRetry, modifier = modifier)
}

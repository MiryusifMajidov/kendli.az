package az.sifte.core.designsystem

import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.material3.AlertDialogDefaults
import androidx.compose.material3.BottomSheetDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MenuDefaults
import androidx.compose.material3.SheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Density
import androidx.compose.ui.window.DialogProperties

/*
 * Dialogs, sheets and menus are windows of their own and start again from the phone's font size, without the in-app
 * one. Screens use these versions of them; the parameters are the ones the app needs.
 */

/** The font scale of the whole app (system × in-app); null while the in-app size is the normal one. */
internal val LocalAppFontScale = staticCompositionLocalOf<Float?> { null }

/** Sets the app's font scale, not a multiple of the current one: on iOS the window has it already. */
@Composable
private fun AppTextSize(content: @Composable () -> Unit) {
    val scale = LocalAppFontScale.current ?: return content()
    CompositionLocalProvider(LocalDensity provides Density(LocalDensity.current.density, scale), content = content)
}

private fun scaled(slot: (@Composable () -> Unit)?): (@Composable () -> Unit)? = slot?.let { { AppTextSize(it) } }

@Composable
fun AlertDialog(
    onDismissRequest: () -> Unit,
    confirmButton: @Composable () -> Unit,
    dismissButton: (@Composable () -> Unit)? = null,
    icon: (@Composable () -> Unit)? = null,
    title: (@Composable () -> Unit)? = null,
    text: (@Composable () -> Unit)? = null,
    shape: Shape = AlertDialogDefaults.shape,
    containerColor: Color = AlertDialogDefaults.containerColor,
    properties: DialogProperties = DialogProperties(),
) = androidx.compose.material3.AlertDialog(
    onDismissRequest = onDismissRequest,
    confirmButton = { AppTextSize(confirmButton) },
    dismissButton = scaled(dismissButton),
    icon = icon,
    title = scaled(title),
    text = scaled(text),
    shape = shape,
    containerColor = containerColor,
    properties = properties,
)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ModalBottomSheet(
    onDismissRequest: () -> Unit,
    sheetState: SheetState,
    containerColor: Color = BottomSheetDefaults.ContainerColor,
    content: @Composable ColumnScope.() -> Unit,
) = androidx.compose.material3.ModalBottomSheet(onDismissRequest = onDismissRequest, sheetState = sheetState, containerColor = containerColor) {
    AppTextSize { content() }
}

@Composable
fun DropdownMenu(
    expanded: Boolean,
    onDismissRequest: () -> Unit,
    containerColor: Color = MenuDefaults.containerColor,
    content: @Composable ColumnScope.() -> Unit,
) = androidx.compose.material3.DropdownMenu(expanded = expanded, onDismissRequest = onDismissRequest, containerColor = containerColor) {
    AppTextSize { content() }
}

@Composable
fun Dialog(onDismissRequest: () -> Unit, properties: DialogProperties = DialogProperties(), content: @Composable () -> Unit) =
    androidx.compose.ui.window.Dialog(onDismissRequest = onDismissRequest, properties = properties) { AppTextSize(content) }

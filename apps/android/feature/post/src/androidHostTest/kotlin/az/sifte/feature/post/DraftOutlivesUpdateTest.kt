package az.sifte.feature.post

import az.sifte.core.network.AppUpdate
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class DraftOutlivesUpdateTest {
    private val blocked = AppUpdate.Required(null, null)
    private val started = PostUiState(draft = PostDraft().withCategory(PostCategory.Market).copy(title = "Pomidor"))

    @Test fun `an unfinished draft waits for the update`() {
        assertTrue(mustOutliveUpdate(blocked, started))
        assertTrue(mustOutliveUpdate(blocked, started.copy(submit = SubmitState.Uploading(1, 3))))
    }

    @Test fun `nothing is kept without a reason`() {
        assertFalse(mustOutliveUpdate(null, started))
        assertFalse(mustOutliveUpdate(AppUpdate.None, started))
        assertFalse(mustOutliveUpdate(AppUpdate.Suggested(3, null), started))
        assertFalse(mustOutliveUpdate(blocked, PostUiState()))
        assertFalse(mustOutliveUpdate(blocked, started.copy(submit = SubmitState.Done("id"))))
    }
}

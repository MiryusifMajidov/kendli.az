package az.kendli.feature.post

import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.geometry.Offset
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class FocusChainTest {
    @Test fun `next follows the screen top to bottom, whatever order fields registered in`() {
        val chain = FocusChain()
        val title = FocusRequester(); val area = FocusRequester(); val price = FocusRequester(); val description = FocusRequester()
        chain.place(price, Offset(0f, 600f))
        chain.place(description, Offset(0f, 900f))
        chain.place(title, Offset(0f, 100f))
        chain.place(area, Offset(0f, 300f))
        assertEquals(area, chain.next(title))
        assertEquals(price, chain.next(area))
        assertEquals(description, chain.next(price))
        assertNull(chain.next(description))
    }
}

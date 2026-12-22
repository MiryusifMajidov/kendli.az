package az.sifte.core.ui

import org.junit.Assert.assertEquals
import org.junit.Test

class PhotoSizeTest {
    @Test fun `scales the longer side down and never up`() {
        assertEquals(2000 to 1500, fitInside(4000, 3000, 2000))
        assertEquals(1125 to 2000, fitInside(2250, 4000, 2000))
        assertEquals(800 to 600, fitInside(800, 600, 2000))
    }

    @Test fun `decodes at a power of two that keeps enough pixels`() {
        assertEquals(2, sampleSize(4000, 3000, 2000))
        assertEquals(4, sampleSize(8000, 6000, 2000))
        assertEquals(1, sampleSize(3000, 2000, 2000))
        assertEquals(1, sampleSize(1000, 800, 2000))
        assertEquals(1, sampleSize(0, 0, 2000))
    }
}

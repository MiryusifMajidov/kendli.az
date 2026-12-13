package az.kendli.feature.detail

import az.kendli.core.ui.LatLng
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class PlotMapTest {

    @Test fun `small plots are shown in sot with a decimal comma`() {
        assertEquals(PlotArea("19,8", hectares = false), plotArea(19.8))
        assertEquals(PlotArea("19,8", hectares = false), plotArea(19.75))
        assertEquals(PlotArea("6,4", hectares = false), plotArea(6.43))
    }

    @Test fun `whole numbers drop the trailing zero`() {
        assertEquals(PlotArea("20", hectares = false), plotArea(20.0))
        assertEquals(PlotArea("20", hectares = false), plotArea(19.96))
    }

    @Test fun `from 100 sot the area is shown in hectares`() {
        assertEquals(PlotArea("1", hectares = true), plotArea(100.0))
        assertEquals(PlotArea("2,8", hectares = true), plotArea(280.0))
        assertEquals(PlotArea("2,8", hectares = true), plotArea(284.9))
        assertEquals(PlotArea("12,3", hectares = true), plotArea(1234.5))
    }

    @Test fun `just under 100 sot that rounds up is shown in hectares`() {
        assertEquals(PlotArea("1", hectares = true), plotArea(99.96))
        assertEquals(PlotArea("99,9", hectares = false), plotArea(99.94))
    }

    @Test fun `a tiny plot is never shown as zero`() {
        assertEquals(PlotArea("0,1", hectares = false), plotArea(0.01))
    }

    @Test fun `no area or a nonsense area shows nothing`() {
        assertNull(plotArea(null))
        assertNull(plotArea(0.0))
        assertNull(plotArea(-3.0))
        assertNull(plotArea(Double.NaN))
    }

    @Test fun `boundary corners come as lng lat pairs`() {
        val points = boundaryPoints(listOf(listOf(47.1, 40.2), listOf(47.2, 40.2), listOf(47.2, 40.3)))
        assertEquals(listOf(LatLng(40.2, 47.1), LatLng(40.2, 47.2), LatLng(40.3, 47.2)), points)
    }

    @Test fun `fewer than three corners is no plot`() {
        assertTrue(boundaryPoints(listOf(listOf(47.1, 40.2), listOf(47.2, 40.2))).isEmpty())
        assertTrue(boundaryPoints(null).isEmpty())
        assertTrue(boundaryPoints(listOf(listOf(47.1), listOf(47.2), listOf(47.3))).isEmpty())
    }

    @Test fun `the map centers on the plot and zooms in closer for smaller plots`() {
        val small = square(40.40, 47.80, 0.001)
        val large = square(40.40, 47.80, 0.02)
        val smallView = plotView(small, 1080, 660)!!
        val largeView = plotView(large, 1080, 660)!!
        assertEquals(40.4005, smallView.center.lat, 1e-9)
        assertEquals(47.8005, smallView.center.lng, 1e-9)
        assertTrue(smallView.zoom > largeView.zoom)
        assertTrue(smallView.zoom in 5.0..19.0)
        assertTrue(largeView.zoom in 5.0..19.0)
    }

    @Test fun `the fitted plot stays inside the map`() {
        // A ~0.02° square (about 1.7 km wide) on a 1080 px wide map.
        val view = plotView(square(40.40, 47.80, 0.02), 1080, 660)!!
        val worldPx = 256.0 * Math.pow(2.0, view.zoom)
        val plotWidthPx = 0.02 / 360.0 * worldPx
        assertTrue(plotWidthPx < 1080)
        assertTrue(plotWidthPx > 1080 / 4.0)
    }

    @Test fun `an empty plot has no view`() {
        assertNull(plotView(emptyList(), 1080, 660))
        assertNull(plotView(square(40.4, 47.8, 0.01), 0, 0))
    }

    private fun square(lat: Double, lng: Double, side: Double) = listOf(
        LatLng(lat, lng), LatLng(lat, lng + side), LatLng(lat + side, lng + side), LatLng(lat + side, lng),
    )
}

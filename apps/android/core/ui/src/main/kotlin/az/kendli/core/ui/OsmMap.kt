package az.kendli.core.ui

import android.content.Context
import android.graphics.Color as AColor
import android.graphics.Paint
import android.graphics.Typeface
import android.graphics.drawable.BitmapDrawable
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.remember
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import org.osmdroid.config.Configuration
import org.osmdroid.events.MapEventsReceiver
import org.osmdroid.events.MapListener
import org.osmdroid.events.ScrollEvent
import org.osmdroid.events.ZoomEvent
import org.osmdroid.tileprovider.tilesource.TileSourceFactory
import org.osmdroid.util.GeoPoint
import org.osmdroid.views.MapView
import org.osmdroid.views.overlay.MapEventsOverlay
import org.osmdroid.views.overlay.Marker
import org.osmdroid.views.overlay.Polygon
import org.osmdroid.views.overlay.CopyrightOverlay
import androidx.compose.runtime.LaunchedEffect
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.RectF

data class MapPin(val id: String, val lat: Double, val lng: Double, val label: String? = null)
data class LatLng(val lat: Double, val lng: Double)

private val AZERBAIJAN = GeoPoint(40.4, 47.8)

/**
 * OpenStreetMap (osmdroid). Shows price pins, or — with [onPick] — lets a seller tap to place one pin.
 * [onBounds] reports west,south,east,north after the user pans or zooms.
 */
@Composable
fun OsmMap(
    modifier: Modifier = Modifier,
    center: LatLng? = null,
    zoom: Double = 8.0,
    pins: List<MapPin> = emptyList(),
    picked: LatLng? = null,
    onPick: ((LatLng) -> Unit)? = null,
    onPinClick: ((MapPin) -> Unit)? = null,
    onBounds: ((west: Double, south: Double, east: Double, north: Double) -> Unit)? = null,
    /** A land plot outline (closed automatically), drawn in green with its corners. */
    polygon: List<LatLng> = emptyList(),
    /** When this changes (e.g. the seller picked a district), the map flies there at [focusZoom]. */
    focus: LatLng? = null,
    focusZoom: Double = 13.0,
) {
    val context = LocalContext.current
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    val pick by rememberUpdatedState(onPick)
    val pinClick by rememberUpdatedState(onPinClick)
    val bounds by rememberUpdatedState(onBounds)
    val map = remember {
        Configuration.getInstance().userAgentValue = context.packageName
        MapView(context).apply {
            setTileSource(TileSourceFactory.MAPNIK)
            setMultiTouchControls(true)
            // OSM tile and data licence requires visible attribution on the map.
            overlays.add(CopyrightOverlay(context).apply { setCopyrightNotice("© OpenStreetMap contributors") })
            controller.setZoom(zoom)
            controller.setCenter(center?.let { GeoPoint(it.lat, it.lng) } ?: picked?.let { GeoPoint(it.lat, it.lng) } ?: AZERBAIJAN)
            overlays.add(MapEventsOverlay(object : MapEventsReceiver {
                override fun singleTapConfirmedHelper(p: GeoPoint): Boolean { pick?.invoke(LatLng(p.latitude, p.longitude)); return pick != null }
                override fun longPressHelper(p: GeoPoint) = false
            }))
            addMapListener(object : MapListener {
                private fun report(): Boolean { val b = boundingBox; bounds?.invoke(b.lonWest, b.latSouth, b.lonEast, b.latNorth); return false }
                override fun onScroll(event: ScrollEvent?) = report()
                override fun onZoom(event: ZoomEvent?) = report()
            })
        }
    }
    DisposableEffect(lifecycle) {
        val obs = LifecycleEventObserver { _, e ->
            when (e) { Lifecycle.Event.ON_RESUME -> map.onResume(); Lifecycle.Event.ON_PAUSE -> map.onPause(); else -> Unit }
        }
        lifecycle.addObserver(obs)
        onDispose { lifecycle.removeObserver(obs); map.onDetach() }
    }
    LaunchedEffect(focus) { focus?.let { map.controller.animateTo(GeoPoint(it.lat, it.lng), focusZoom, 600L) } }
    // clipToBounds: the map view must never paint over the header or buttons around it.
    AndroidView(factory = { map }, modifier = modifier.clipToBounds(), update = { view ->
        view.overlays.removeAll { it is Marker || it is Polygon }
        if (polygon.size >= 2) {
            view.overlays.add(Polygon(view).apply {
                points = polygon.map { GeoPoint(it.lat, it.lng) } + GeoPoint(polygon.first().lat, polygon.first().lng)
                fillPaint.color = AColor.argb(70, 20, 107, 58)
                outlinePaint.color = AColor.rgb(20, 107, 58)
                outlinePaint.strokeWidth = 4 * context.resources.displayMetrics.density
                setOnClickListener { _, _, _ -> false }
            })
        }
        pins.forEach { pin ->
            view.overlays.add(Marker(view).apply {
                position = GeoPoint(pin.lat, pin.lng)
                setAnchor(Marker.ANCHOR_CENTER, Marker.ANCHOR_BOTTOM)
                icon = BitmapDrawable(context.resources, pinBitmap(context, pin.label))
                title = pin.label
                setOnMarkerClickListener { _, _ -> pinClick?.invoke(pin); true }
            })
        }
        picked?.let { p ->
            view.overlays.add(Marker(view).apply {
                position = GeoPoint(p.lat, p.lng)
                setAnchor(Marker.ANCHOR_CENTER, Marker.ANCHOR_BOTTOM)
                icon = BitmapDrawable(context.resources, pinBitmap(context, null))
                isDraggable = true
                setOnMarkerDragListener(object : Marker.OnMarkerDragListener {
                    override fun onMarkerDrag(marker: Marker) = Unit
                    override fun onMarkerDragStart(marker: Marker) = Unit
                    override fun onMarkerDragEnd(marker: Marker) { pick?.invoke(LatLng(marker.position.latitude, marker.position.longitude)) }
                })
            })
        }
        view.invalidate()
    })
}

/** White pill with the price for listing pins; a plain green drop for the seller's own pin. */
private fun pinBitmap(context: Context, label: String?): Bitmap {
    val d = context.resources.displayMetrics.density
    if (label == null) {
        val s = (32 * d).toInt()
        return Bitmap.createBitmap(s, s, Bitmap.Config.ARGB_8888).also { b ->
            val c = Canvas(b); val p = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = AColor.rgb(20, 107, 58) }
            c.drawCircle(s / 2f, s / 2.6f, s / 2.8f, p)
            p.color = AColor.WHITE; c.drawCircle(s / 2f, s / 2.6f, s / 8f, p)
        }
    }
    val text = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = AColor.rgb(22, 26, 22); textSize = 13 * d; typeface = Typeface.DEFAULT_BOLD }
    val w = (text.measureText(label) + 20 * d).toInt(); val h = (28 * d).toInt()
    return Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888).also { b ->
        val c = Canvas(b); val r = RectF(1f, 1f, w - 1f, h - 1f)
        c.drawRoundRect(r, h / 2f, h / 2f, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = AColor.WHITE })
        c.drawRoundRect(r, h / 2f, h / 2f, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = AColor.rgb(20, 107, 58); style = Paint.Style.STROKE; strokeWidth = 2 * d })
        c.drawText(label, 10 * d, h / 2f - (text.descent() + text.ascent()) / 2, text)
    }
}

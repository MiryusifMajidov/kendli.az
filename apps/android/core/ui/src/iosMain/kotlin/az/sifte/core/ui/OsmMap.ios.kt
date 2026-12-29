@file:OptIn(ExperimentalForeignApi::class)

package az.sifte.core.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.viewinterop.UIKitView
import kotlin.math.pow
import kotlinx.cinterop.CValue
import kotlinx.cinterop.ExperimentalForeignApi
import kotlinx.cinterop.ObjCAction
import kotlinx.cinterop.ObjCSignatureOverride
import kotlinx.cinterop.allocArray
import kotlinx.cinterop.get
import kotlinx.cinterop.memScoped
import kotlinx.cinterop.readValue
import kotlinx.cinterop.useContents
import platform.CoreGraphics.CGPointMake
import platform.CoreGraphics.CGRectMake
import platform.CoreGraphics.CGRectZero
import platform.CoreLocation.CLLocationCoordinate2D
import platform.CoreLocation.CLLocationCoordinate2DMake
import platform.Foundation.NSSelectorFromString
import platform.MapKit.MKAnnotationProtocol
import platform.MapKit.MKAnnotationView
import platform.MapKit.MKAnnotationViewDragState
import platform.MapKit.MKAnnotationViewDragStateEnding
import platform.MapKit.MKCoordinateRegionMake
import platform.MapKit.MKCoordinateSpanMake
import platform.MapKit.MKMapView
import platform.MapKit.MKMapViewDelegateProtocol
import platform.MapKit.MKMarkerAnnotationView
import platform.MapKit.MKOverlayProtocol
import platform.MapKit.MKOverlayRenderer
import platform.MapKit.MKPointAnnotation
import platform.MapKit.MKPolygon
import platform.MapKit.MKPolygonRenderer
import platform.MapKit.addOverlay
import platform.MapKit.overlays
import platform.MapKit.removeOverlays
import platform.UIKit.NSTextAlignmentCenter
import platform.UIKit.UIColor
import platform.UIKit.UIFont
import platform.UIKit.UIGestureRecognizer
import platform.UIKit.UIGestureRecognizerDelegateProtocol
import platform.UIKit.UILabel
import platform.UIKit.UIScreen
import platform.UIKit.UITapGestureRecognizer
import platform.UIKit.UITouch
import platform.UIKit.UIView
import platform.UIKit.setAccessibilityLabel
import platform.UIKit.setIsAccessibilityElement
import platform.darwin.NSObject

private val AZERBAIJAN = LatLng(40.4, 47.8)
private val GREEN = UIColor(red = 20 / 255.0, green = 107 / 255.0, blue = 58 / 255.0, alpha = 1.0)

private class PinAnnotation(val pin: MapPin?) : MKPointAnnotation()

@Composable
actual fun OsmMap(
    modifier: Modifier,
    center: LatLng?,
    zoom: Double,
    pins: List<MapPin>,
    picked: LatLng?,
    onPick: ((LatLng) -> Unit)?,
    onPinClick: ((MapPin) -> Unit)?,
    onBounds: ((west: Double, south: Double, east: Double, north: Double) -> Unit)?,
    polygon: List<LatLng>,
    focus: LatLng?,
    focusZoom: Double,
    focusVersion: Int,
) {
    // MKMapView keeps its delegate and gesture target weakly; the composition keeps this one alive.
    val controller = remember { MapController(center ?: picked ?: AZERBAIJAN, zoom) }
    SideEffect {
        controller.onPick = onPick
        controller.onPinClick = onPinClick
        controller.onBounds = onBounds
    }
    LaunchedEffect(focus, focusVersion) { focus?.let { controller.show(it, focusZoom, animated = true) } }
    UIKitView(
        factory = { controller.map },
        modifier = modifier.clipToBounds(),
        update = { controller.draw(pins, picked, polygon) },
        onRelease = { controller.release() },
    )
}

private class MapController(start: LatLng, startZoom: Double) :
    NSObject(), MKMapViewDelegateProtocol, UIGestureRecognizerDelegateProtocol {
    var onPick: ((LatLng) -> Unit)? = null
    var onPinClick: ((MapPin) -> Unit)? = null
    var onBounds: ((Double, Double, Double, Double) -> Unit)? = null

    /** Where to go as soon as the view has a size: a zoom level needs its width. */
    private var waiting: Pair<LatLng, Double>? = start to startZoom
    private var drawnPins: List<MapPin> = emptyList()
    private var drawnPicked: LatLng? = null
    private var drawnPolygon: List<LatLng> = emptyList()

    val map: MKMapView = SizedMapView { onSized() }.also { view ->
        view.delegate = this
        view.rotateEnabled = false
        view.pitchEnabled = false
        val tap = UITapGestureRecognizer(target = this, action = NSSelectorFromString("tapped:"))
        tap.delegate = this
        view.addGestureRecognizer(tap)
    }

    fun release() {
        map.delegate = null
        onPick = null; onPinClick = null; onBounds = null
    }

    private fun onSized() { waiting?.let { (at, zoom) -> show(at, zoom, animated = false) } }

    /** [zoom] is a web-mercator level over 256-pixel tiles, as on Android. */
    fun show(at: LatLng, zoom: Double, animated: Boolean) {
        val points = map.bounds.useContents { size.width }
        if (points <= 0.0) { waiting = at to zoom; return }
        waiting = null
        val span = (360.0 / 2.0.pow(zoom) * points * UIScreen.mainScreen.scale / 256.0).coerceIn(0.0005, 90.0)
        // Zero latitude span: MapKit then fits the longitude span to the width.
        map.setRegion(MKCoordinateRegionMake(CLLocationCoordinate2DMake(at.lat, at.lng), MKCoordinateSpanMake(0.0, span)), animated)
    }

    fun draw(pins: List<MapPin>, picked: LatLng?, polygon: List<LatLng>) {
        if (pins != drawnPins || picked != drawnPicked) {
            drawnPins = pins
            drawnPicked = picked
            map.removeAnnotations(map.annotations)
            pins.forEach { add(PinAnnotation(it), it.lat, it.lng) }
            picked?.let { add(PinAnnotation(null), it.lat, it.lng) }
        }
        if (polygon != drawnPolygon) {
            drawnPolygon = polygon
            map.removeOverlays(map.overlays)
            if (polygon.size >= 2) memScoped {
                val corners = allocArray<CLLocationCoordinate2D>(polygon.size)
                polygon.forEachIndexed { i, p -> corners[i].latitude = p.lat; corners[i].longitude = p.lng }
                map.addOverlay(MKPolygon.polygonWithCoordinates(corners, polygon.size.toULong()))
            }
        }
    }

    private fun add(annotation: PinAnnotation, lat: Double, lng: Double) {
        annotation.setCoordinate(CLLocationCoordinate2DMake(lat, lng))
        map.addAnnotation(annotation)
    }

    @ObjCAction
    fun tapped(gesture: UITapGestureRecognizer) {
        val pick = onPick ?: return
        pick(map.convertPoint(gesture.locationInView(map), toCoordinateFromView = map).toLatLng())
    }

    /** A tap on a pin belongs to the pin, not to the map under it. */
    override fun gestureRecognizer(gestureRecognizer: UIGestureRecognizer, shouldReceiveTouch: UITouch): Boolean {
        var view: UIView? = shouldReceiveTouch.view
        while (view != null) {
            if (view is MKAnnotationView) return false
            view = view.superview
        }
        return true
    }

    @ObjCSignatureOverride
    override fun mapView(mapView: MKMapView, viewForAnnotation: MKAnnotationProtocol): MKAnnotationView? {
        val annotation = viewForAnnotation as? PinAnnotation ?: return null
        val label = annotation.pin?.label
        if (label == null) {
            return MKMarkerAnnotationView(annotation = annotation, reuseIdentifier = null).apply {
                markerTintColor = GREEN
                draggable = annotation.pin == null && onPick != null
                canShowCallout = false
            }
        }
        val pill = pricePill(label)
        return MKAnnotationView(annotation = annotation, reuseIdentifier = null).apply {
            val (w, h) = pill.bounds.useContents { size.width to size.height }
            setFrame(CGRectMake(0.0, 0.0, w, h))
            addSubview(pill)
            centerOffset = CGPointMake(0.0, -h / 2)
            canShowCallout = false
            setIsAccessibilityElement(true)
            setAccessibilityLabel(label)
        }
    }

    @ObjCSignatureOverride
    override fun mapView(mapView: MKMapView, didSelectAnnotationView: MKAnnotationView) {
        val annotation = didSelectAnnotationView.annotation as? PinAnnotation ?: return
        // Deselected at once, so the same pin can be tapped again.
        mapView.deselectAnnotation(annotation, animated = false)
        annotation.pin?.let { onPinClick?.invoke(it) }
    }

    override fun mapView(
        mapView: MKMapView,
        annotationView: MKAnnotationView,
        didChangeDragState: MKAnnotationViewDragState,
        fromOldState: MKAnnotationViewDragState,
    ) {
        if (didChangeDragState != MKAnnotationViewDragStateEnding) return
        annotationView.annotation?.let { onPick?.invoke(it.coordinate.toLatLng()) }
    }

    @ObjCSignatureOverride
    override fun mapView(mapView: MKMapView, rendererForOverlay: MKOverlayProtocol): MKOverlayRenderer =
        if (rendererForOverlay is MKPolygon) {
            MKPolygonRenderer(polygon = rendererForOverlay).apply {
                fillColor = GREEN.colorWithAlphaComponent(0.27)
                strokeColor = GREEN
                lineWidth = 4.0
            }
        } else {
            MKOverlayRenderer(overlay = rendererForOverlay)
        }

    @ObjCSignatureOverride
    override fun mapView(mapView: MKMapView, regionDidChangeAnimated: Boolean) {
        if (waiting != null) return
        mapView.region.useContents {
            val lat = center.latitude; val lng = center.longitude
            val dLat = span.latitudeDelta / 2; val dLng = span.longitudeDelta / 2
            onBounds?.invoke(lng - dLng, lat - dLat, lng + dLng, lat + dLat)
        }
    }
}

/** Tells when it gets its first real size. */
private class SizedMapView(private val onSized: () -> Unit) : MKMapView(CGRectZero.readValue()) {
    override fun layoutSubviews() {
        super.layoutSubviews()
        if (bounds.useContents { size.width } > 0.0) onSized()
    }
}

private fun CValue<CLLocationCoordinate2D>.toLatLng(): LatLng = useContents { LatLng(latitude, longitude) }

/** White pill with the price, as on Android. */
private fun pricePill(text: String): UIView = UILabel().apply {
    this.text = text
    font = UIFont.boldSystemFontOfSize(13.0)
    textColor = UIColor(red = 22 / 255.0, green = 26 / 255.0, blue = 22 / 255.0, alpha = 1.0)
    textAlignment = NSTextAlignmentCenter
    backgroundColor = UIColor.whiteColor
    val width = intrinsicContentSize.useContents { width } + 20.0
    setFrame(CGRectMake(0.0, 0.0, width, 28.0))
    layer.cornerRadius = 14.0
    layer.masksToBounds = true
    layer.borderWidth = 2.0
    layer.borderColor = GREEN.CGColor
}

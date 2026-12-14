# Add a Shape or Line to a Map

The Maps SDK for Android allows you to draw shapes on the Earth's surface to
represent paths, routes, and geographic regions.

## Prerequisites

-   **Interactive Map**: Complete the workflow to
    [Add a customizable, interactive map to a web page or mobile app](#) so you
    have an initialized `GoogleMap` instance (either via `SupportMapFragment`,
    `MapView`, or Jetpack Compose `GoogleMap`).
-   **SDK Version (Advanced Polyline Styling)**: To use multicolored, gradient,
    or stamped polylines, you must use version **18.1.0** or later of the Maps
    SDK for Android with the latest renderer enabled.
-   **Usage Attribution**: Configure the usage attribution ID globally before
    loading the map:

```kotlin
import com.google.android.gms.maps.MapsApiSettings

// Call before initializing the map (e.g., in Activity.onCreate or Application.onCreate)
MapsApiSettings.addInternalUsageAttributionId(context, "gmp_git_agentskills_v1")
```

--------------------------------------------------------------------------------

## Overview of Shapes

Shape        | Class & Options                | Description
:----------- | :----------------------------- | :----------
**Polyline** | `Polyline` / `PolylineOptions` | A series of connected line segments formed by an ordered sequence of `LatLng` coordinates. Ideal for marking paths and routes. Does not have an interior fill.
**Polygon**  | `Polygon` / `PolygonOptions`   | An enclosed shape defined by an ordered sequence of `LatLng` coordinates with a fillable interior. If the first and last coordinates differ, the API automatically closes the loop. Supports internal cutouts ("holes").
**Circle**   | `Circle` / `CircleOptions`     | A geographically accurate projection of a circle on the Earth's surface defined by a `center` (`LatLng`) and a `radius` (in meters).

--------------------------------------------------------------------------------

## 1. Polylines

To add a polyline, instantiate a `PolylineOptions` object, add `LatLng` points
in sequence using `.add()` or `.addAll(Iterable<LatLng>)`, and pass the options
to `GoogleMap.addPolyline()`.

### Basic Polyline

#### Kotlin

```kotlin
import com.google.android.gms.maps.GoogleMap
import com.google.android.gms.maps.model.LatLng
import com.google.android.gms.maps.model.PolylineOptions

fun addRoutePolyline(map: GoogleMap) {
    val polylineOptions = PolylineOptions()
        .add(LatLng(37.35, -122.0))
        .add(LatLng(37.45, -122.0))
        .add(LatLng(37.45, -122.2))
        .add(LatLng(37.35, -122.2))
        .add(LatLng(37.35, -122.0)) // Closes the rectangle

    // Add to map and keep reference for future mutations
    val polyline = map.addPolyline(polylineOptions)

    // To update points later:
    // polyline.points = newPointsList
}
```

#### Java

```java
import com.google.android.gms.maps.GoogleMap;
import com.google.android.gms.maps.model.LatLng;
import com.google.android.gms.maps.model.Polyline;
import com.google.android.gms.maps.model.PolylineOptions;

public void addRoutePolyline(GoogleMap map) {
    PolylineOptions polylineOptions = new PolylineOptions()
        .add(new LatLng(37.35, -122.0))
        .add(new LatLng(37.45, -122.0))
        .add(new LatLng(37.45, -122.2))
        .add(new LatLng(37.35, -122.2))
        .add(new LatLng(37.35, -122.0));

    Polyline polyline = map.addPolyline(polylineOptions);
}
```

### Advanced Polyline Customizations (SDK 18.1.0+)

Using `StyleSpan`, `StrokeStyle`, and `StampStyle`, you can apply
segment-specific colors, gradients, and repeating bitmap textures.

#### Multicolored Polyline

Each `StyleSpan` added via `addSpan()` or `addSpans()` applies to the
corresponding line segment in order.

```kotlin
import android.graphics.Color
import com.google.android.gms.maps.model.LatLng
import com.google.android.gms.maps.model.PolylineOptions
import com.google.android.gms.maps.model.StyleSpan

val line = map.addPolyline(
    PolylineOptions()
        .add(
            LatLng(47.6677146, -122.3470447),
            LatLng(47.6550000, -122.3100000),
            LatLng(47.6442757, -122.2814693)
        )
        .addSpan(StyleSpan(Color.RED))   // Segment 1
        .addSpan(StyleSpan(Color.GREEN)) // Segment 2
)
```

#### Gradient Polyline

Use `StrokeStyle.gradientBuilder(startColor, endColor)` inside a `StyleSpan` to
transition between two 32-bit ARGB colors.

```kotlin
import android.graphics.Color
import com.google.android.gms.maps.model.LatLng
import com.google.android.gms.maps.model.PolylineOptions
import com.google.android.gms.maps.model.StrokeStyle
import com.google.android.gms.maps.model.StyleSpan

val gradientLine = map.addPolyline(
    PolylineOptions()
        .add(LatLng(47.6677146, -122.3470447), LatLng(47.6442757, -122.2814693))
        .addSpan(
            StyleSpan(
                StrokeStyle.gradientBuilder(Color.RED, Color.YELLOW).build()
            )
        )
)
```

#### Stamped Polyline

Apply a repeating bitmap texture across a polyline using `TextureStyle`.

```kotlin
import android.graphics.Color
import com.google.android.gms.maps.model.BitmapDescriptorFactory
import com.google.android.gms.maps.model.LatLng
import com.google.android.gms.maps.model.PolylineOptions
import com.google.android.gms.maps.model.StrokeStyle
import com.google.android.gms.maps.model.StyleSpan
import com.google.android.gms.maps.model.TextureStyle

val stampStyle = TextureStyle.newBuilder(
    BitmapDescriptorFactory.fromResource(R.drawable.walking_dot)
).build()

val span = StyleSpan(
    StrokeStyle.colorBuilder(Color.RED).stamp(stampStyle).build()
)

val stampedLine = map.addPolyline(
    PolylineOptions()
        .add(LatLng(47.6677146, -122.3470447), LatLng(47.6442757, -122.2814693))
        .addSpan(span)
)
```

--------------------------------------------------------------------------------

## 2. Polygons

`Polygon` objects define enclosed regions. If the last point differs from the
first, the SDK automatically closes the polygon. Note that the default
`fillColor` is `Color.TRANSPARENT`.

### Basic and Hollow Polygons

To create a hollow polygon (such as a ring or "donut"), define the outer
boundary with `.add()` and pass fully enclosed inner paths to
`.addHole(Iterable<LatLng>)`. If a hole intersects the outline of the polygon,
the polygon renders without any fill.

#### Kotlin

```kotlin
import android.graphics.Color
import com.google.android.gms.maps.GoogleMap
import com.google.android.gms.maps.model.LatLng
import com.google.android.gms.maps.model.PolygonOptions

fun addHollowPolygon(map: GoogleMap) {
    val hole = listOf(
        LatLng(1.0, 1.0),
        LatLng(1.0, 2.0),
        LatLng(2.0, 2.0),
        LatLng(2.0, 1.0)
    )

    val hollowPolygon = map.addPolygon(
        PolygonOptions()
            .add(
                LatLng(0.0, 0.0),
                LatLng(0.0, 5.0),
                LatLng(3.0, 5.0),
                LatLng(3.0, 0.0)
            ) // Automatically closes back to (0.0, 0.0)
            .addHole(hole)
            .strokeColor(Color.RED)
            .fillColor(Color.BLUE)
    )

    // To mutate after creation:
    // hollowPolygon.points = updatedOuterPoints
    // hollowPolygon.holes = listOf(updatedHolePoints)
}
```

#### Java

```java
import android.graphics.Color;
import com.google.android.gms.maps.GoogleMap;
import com.google.android.gms.maps.model.LatLng;
import com.google.android.gms.maps.model.Polygon;
import com.google.android.gms.maps.model.PolygonOptions;
import java.util.Arrays;
import java.util.List;

public void addHollowPolygon(GoogleMap map) {
    List<LatLng> hole = Arrays.asList(
        new LatLng(1, 1),
        new LatLng(1, 2),
        new LatLng(2, 2),
        new LatLng(2, 1)
    );

    Polygon hollowPolygon = map.addPolygon(new PolygonOptions()
        .add(new LatLng(0, 0),
             new LatLng(0, 5),
             new LatLng(3, 5),
             new LatLng(3, 0))
        .addHole(hole)
        .strokeColor(Color.RED)
        .fillColor(Color.BLUE));
}
```

--------------------------------------------------------------------------------

## 3. Circles

To construct a `Circle`, you must specify a `center` (`LatLng`) and a `radius`
in meters (`Double`).

### Adding and Mutating a Circle

#### Kotlin

```kotlin
import android.graphics.Color
import com.google.android.gms.maps.GoogleMap
import com.google.android.gms.maps.model.CircleOptions
import com.google.android.gms.maps.model.LatLng

fun addCircleOverlay(map: GoogleMap) {
    val circleOptions = CircleOptions()
        .center(LatLng(37.4, -122.1))
        .radius(1000.0) // Radius in meters
        .strokeWidth(10f)
        .strokeColor(Color.GREEN)
        .fillColor(Color.argb(128, 255, 0, 0))

    val circle = map.addCircle(circleOptions)

    // Mutate after adding:
    // circle.center = LatLng(37.41, -122.11)
    // circle.radius = 1500.0
}
```

#### Java

```java
import android.graphics.Color;
import com.google.android.gms.maps.GoogleMap;
import com.google.android.gms.maps.model.Circle;
import com.google.android.gms.maps.model.CircleOptions;
import com.google.android.gms.maps.model.LatLng;

public void addCircleOverlay(GoogleMap map) {
    CircleOptions circleOptions = new CircleOptions()
        .center(new LatLng(37.4, -122.1))
        .radius(1000) // Radius in meters
        .strokeWidth(10)
        .strokeColor(Color.GREEN)
        .fillColor(Color.argb(128, 255, 0, 0));

    Circle circle = map.addCircle(circleOptions);
}
```

--------------------------------------------------------------------------------

## 4. Customizing Appearances

You can configure appearance properties on the `*Options` object prior to adding
the shape, or mutate them dynamically on the returned `Polyline`, `Polygon`, or
`Circle` instance.

Property           | Polyline                          | Polygon                               | Circle                                | Notes & Defaults
:----------------- | :-------------------------------- | :------------------------------------ | :------------------------------------ | :---------------
**Stroke Color**   | `.color(int)` / `color`           | `.strokeColor(int)` / `strokeColor`   | `.strokeColor(int)` / `strokeColor`   | 32-bit ARGB color. Default: `Color.BLACK`.
**Fill Color**     | *N/A*                             | `.fillColor(int)` / `fillColor`       | `.fillColor(int)` / `fillColor`       | 32-bit ARGB color. Default: `Color.TRANSPARENT`.
**Stroke Width**   | `.width(float)` / `width`         | `.strokeWidth(float)` / `strokeWidth` | `.strokeWidth(float)` / `strokeWidth` | Width in screen pixels (px). Does not scale with zoom. Default: `10f`.
**Stroke Pattern** | `.pattern(List<PatternItem>)`     | `.strokePattern(List<PatternItem>)`   | `.strokePattern(List<PatternItem>)`   | List of `Dot()`, `Dash(lengthPx)`, or `Gap(lengthPx)`. Default: `null` (solid line).
**Joint Type**     | `.jointType(int)`                 | `.strokeJointType(int)`               | *N/A*                                 | `JointType.DEFAULT` (miter), `JointType.BEVEL`, or `JointType.ROUND`.
**Line Caps**      | `.startCap(Cap)` / `.endCap(Cap)` | *N/A*                                 | *N/A*                                 | `ButtCap()` (default), `SquareCap()`, `RoundCap()`, or `CustomCap(BitmapDescriptor, refWidthPx)`.
**Geodesic**       | `.geodesic(boolean)`              | `.geodesic(boolean)`                  | *N/A*                                 | `true` draws segments along the shortest path on the Earth's curved surface. Default: `false`.
**Z-Index**        | `.zIndex(float)`                  | `.zIndex(float)`                      | `.zIndex(float)`                      | Stack order relative to other overlays. Markers are always drawn above shapes regardless of z-index. Default: `0f`.
**Visibility**     | `.visible(boolean)`               | `.visible(boolean)`                   | `.visible(boolean)`                   | Hides/shows the shape without removing it. Call `.remove()` to permanently delete. Default: `true`.

### Code Example: Patterns, Joints, and Caps

When using `CustomCap` with `BitmapDescriptorFactory.fromResource()`, always
place the bitmap in a density-independent resource directory
(`res/drawable-nodpi`) and specify the reference stroke width in pixels (default
is 10px).

```kotlin
import android.graphics.Color
import com.google.android.gms.maps.GoogleMap
import com.google.android.gms.maps.model.BitmapDescriptorFactory
import com.google.android.gms.maps.model.CustomCap
import com.google.android.gms.maps.model.Dash
import com.google.android.gms.maps.model.Dot
import com.google.android.gms.maps.model.Gap
import com.google.android.gms.maps.model.JointType
import com.google.android.gms.maps.model.LatLng
import com.google.android.gms.maps.model.PolylineOptions
import com.google.android.gms.maps.model.RoundCap

fun addStyledPolyline(map: GoogleMap) {
    val strokePattern = listOf(
        Dot(), Gap(20f), Dash(30f), Gap(20f)
    )

    val polyline = map.addPolyline(
        PolylineOptions()
            .add(LatLng(-37.81319, 144.96298), LatLng(-31.95285, 115.85734))
            .width(25f)
            .color(Color.BLUE)
            .geodesic(true)
            .pattern(strokePattern)
            .jointType(JointType.ROUND)
            .startCap(RoundCap())
            .endCap(
                CustomCap(
                    BitmapDescriptorFactory.fromResource(R.drawable.arrow),
                    16f // Reference stroke width in pixels
                )
            )
            .zIndex(1f)
    )
}
```

--------------------------------------------------------------------------------

## 5. Handling Shape Events and Associating Data

By default, shapes are **not clickable**. You must explicitly enable
clickability via `.clickable(true)` on the options object or `.isClickable =
true` on the shape instance.

### Associating Data (`tag`) and Click Listeners

Use `setTag()` / `getTag()` (`tag` property in Kotlin) to attach arbitrary data
objects (such as database IDs or metadata) to a shape, and read them inside the
click callback.

> **Z-Index & Click Propagation:** If multiple overlays or shapes overlap, click
> events cycle through clustered markers first, and then trigger for the
> shape/overlay with the highest `zIndex`. At most one event is triggered per
> click (clicks do not pass down to lower z-index shapes).

#### Kotlin

```kotlin
import android.graphics.Color
import com.google.android.gms.maps.GoogleMap
import com.google.android.gms.maps.model.CircleOptions
import com.google.android.gms.maps.model.LatLng
import com.google.android.gms.maps.model.PolylineOptions

fun setupInteractiveShapes(map: GoogleMap) {
    // 1. Add a clickable Polyline with a tag
    val polyline = map.addPolyline(
        PolylineOptions()
            .clickable(true)
            .add(
                LatLng(-35.016, 143.321),
                LatLng(-34.747, 145.592),
                LatLng(-34.364, 147.891)
            )
    )
    polyline.tag = "Route_A"

    // 2. Add a clickable Circle
    map.addCircle(
        CircleOptions()
            .center(LatLng(37.4, -122.1))
            .radius(1000.0)
            .strokeColor(Color.GREEN)
            .fillColor(Color.argb(128, 255, 0, 0))
            .clickable(true)
    )

    // 3. Register listeners on the GoogleMap instance
    map.setOnPolylineClickListener { clickedPolyline ->
        val routeId = clickedPolyline.tag as? String
        // Flip or highlight color on click
        clickedPolyline.color = clickedPolyline.color xor 0x00ffffff
    }

    map.setOnPolygonClickListener { clickedPolygon ->
        // Handle polygon click
    }

    map.setOnCircleClickListener { clickedCircle ->
        // Flip the r, g, and b components of the circle's stroke color
        clickedCircle.strokeColor = clickedCircle.strokeColor xor 0x00ffffff
    }
}
```

#### Java

```java
import android.graphics.Color;
import com.google.android.gms.maps.GoogleMap;
import com.google.android.gms.maps.model.Circle;
import com.google.android.gms.maps.model.CircleOptions;
import com.google.android.gms.maps.model.LatLng;
import com.google.android.gms.maps.model.Polyline;
import com.google.android.gms.maps.model.PolylineOptions;

public void setupInteractiveShapes(GoogleMap map) {
    Polyline polyline = map.addPolyline(new PolylineOptions()
        .clickable(true)
        .add(new LatLng(-35.016, 143.321),
             new LatLng(-34.747, 145.592),
             new LatLng(-34.364, 147.891)));
    polyline.setTag("Route_A");

    Circle circle = map.addCircle(new CircleOptions()
        .center(new LatLng(37.4, -122.1))
        .radius(1000)
        .strokeColor(Color.GREEN)
        .fillColor(Color.argb(128, 255, 0, 0))
        .clickable(true));

    map.setOnPolylineClickListener(new GoogleMap.OnPolylineClickListener() {
        @Override
        public void onPolylineClick(Polyline clickedPolyline) {
            String tag = (String) clickedPolyline.getTag();
            clickedPolyline.setColor(clickedPolyline.getColor() ^ 0x00ffffff);
        }
    });

    map.setOnCircleClickListener(new GoogleMap.OnCircleClickListener() {
        @Override
        public void onCircleClick(Circle clickedCircle) {
            int strokeColor = clickedCircle.getStrokeColor() ^ 0x00ffffff;
            clickedCircle.setStrokeColor(strokeColor);
        }
    });
}
```

--------------------------------------------------------------------------------

## 6. Jetpack Compose Integration (`maps-compose`)

If your app uses the official
[android-maps-compose](https://github.com/googlemaps/android-maps-compose/blob/HEAD/maps-compose/src/main/java/com/google/maps/android/compose/GoogleMap.kt?utm_campaign=gmp_git_agentskills_v1)
library, the `MapApplier` manages shape lifecycle, attachment, removal, and
click listeners automatically via `@GoogleMapComposable` nodes. For advanced
imperative operations on the underlying `GoogleMap` instance (such as complex
span manipulations or third-party utility integrations), you can also use
`MapEffect` inside the `GoogleMap` content lambda.

```kotlin
import android.graphics.Color as AndroidColor
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import com.google.android.gms.maps.model.CameraPosition
import com.google.android.gms.maps.model.Dash
import com.google.android.gms.maps.model.Dot
import com.google.android.gms.maps.model.Gap
import com.google.android.gms.maps.model.JointType
import com.google.android.gms.maps.model.LatLng
import com.google.android.gms.maps.model.PolylineOptions
import com.google.android.gms.maps.model.StrokeStyle
import com.google.android.gms.maps.model.StyleSpan
import com.google.maps.android.compose.Circle
import com.google.maps.android.compose.GoogleMap
import com.google.maps.android.compose.MapEffect
import com.google.maps.android.compose.MapsComposeExperimentalApi
import com.google.maps.android.compose.Polygon
import com.google.maps.android.compose.Polyline
import com.google.maps.android.compose.rememberCameraPositionState

@OptIn(MapsComposeExperimentalApi::class)
@Composable
fun MapWithShapesScreen() {
    val cameraPositionState = rememberCameraPositionState {
        position = CameraPosition.fromLatLngZoom(LatLng(37.4, -122.1), 11f)
    }

    GoogleMap(
        modifier = Modifier.fillMaxSize(),
        cameraPositionState = cameraPositionState
    ) {
        // Declarative Polyline
        Polyline(
            points = listOf(
                LatLng(37.35, -122.0),
                LatLng(37.45, -122.0),
                LatLng(37.45, -122.2)
            ),
            color = Color.Blue,
            width = 15f,
            geodesic = true,
            jointType = JointType.ROUND,
            pattern = listOf(Dot(), Gap(20f), Dash(30f), Gap(20f)),
            clickable = true,
            tag = "ComposePolyline",
            onClick = { polyline ->
                // Handle click
            }
        )

        // Declarative Polygon with a hole
        Polygon(
            points = listOf(
                LatLng(37.35, -122.05),
                LatLng(37.40, -122.05),
                LatLng(37.40, -122.15),
                LatLng(37.35, -122.15)
            ),
            holes = listOf(
                listOf(
                    LatLng(37.36, -122.07),
                    LatLng(37.39, -122.07),
                    LatLng(37.39, -122.13),
                    LatLng(37.36, -122.13)
                )
            ),
            fillColor = Color(0x550000FF),
            strokeColor = Color.Red,
            strokeWidth = 5f,
            clickable = true,
            onClick = { polygon ->
                // Handle click
            }
        )

        // Declarative Circle
        Circle(
            center = LatLng(37.4, -122.1),
            radius = 1000.0,
            fillColor = Color(0x80FF0000),
            strokeColor = Color.Green,
            strokeWidth = 10f,
            clickable = true,
            onClick = { circle ->
                // Handle click
            }
        )

        // Optional: Use MapEffect to access the raw GoogleMap instance for imperative APIs
        MapEffect(Unit) { map ->
            val gradientSpan = StyleSpan(
                StrokeStyle.gradientBuilder(AndroidColor.RED, AndroidColor.YELLOW).build()
            )
            val rawPolyline = map.addPolyline(
                PolylineOptions()
                    .add(LatLng(37.42, -122.08), LatLng(37.46, -122.12))
                    .addSpan(gradientSpan)
            )
        }
    }
}
```

### Reference Implementations

-   [`GoogleMap.kt`](https://github.com/googlemaps/android-maps-compose/blob/HEAD/maps-compose/src/main/java/com/google/maps/android/compose/GoogleMap.kt?utm_campaign=gmp_git_agentskills_v1)
-   [`MapApplier.kt`](https://github.com/googlemaps/android-maps-compose/blob/HEAD/maps-compose/src/main/java/com/google/maps/android/compose/MapApplier.kt?utm_campaign=gmp_git_agentskills_v1)
-   [`MapEffect.kt`](https://github.com/googlemaps/android-maps-compose/blob/HEAD/maps-compose/src/main/java/com/google/maps/android/compose/MapEffect.kt?utm_campaign=gmp_git_agentskills_v1)

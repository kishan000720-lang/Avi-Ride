# Add a Marker to a Map (Maps SDK for Android)

This guide explains how to display a map and place a marker at a specific
geographic location using the Maps SDK for Android, covering both the standard
View-based framework (`SupportMapFragment` / `GoogleMap`) and Jetpack Compose
(`maps-compose`).

## Prerequisites

Before adding a marker to a map, ensure your Android project is configured with:

1.  **Google Cloud Project & API Key**: A project with the **Maps SDK for
    Android** enabled and a valid API key declared in your
    `AndroidManifest.xml`.
2.  **SDK Dependencies**: The Maps SDK for Android dependency
    (`com.google.android.gms:play-services-maps`) added to your module-level
    `build.gradle` or `build.gradle.kts` file.
3.  **Interactive Map Container**: A configured map container
    (`SupportMapFragment`, `MapView`, or the `GoogleMap` composable).

--------------------------------------------------------------------------------

## Core API Classes

-   **`GoogleMap`**: The main entry point for managing map features and data.
    You can only access a `GoogleMap` object after it has been retrieved
    asynchronously from a `SupportMapFragment` or `MapView`.
-   **`SupportMapFragment`**: A Fragment container that manages the underlying
    lifecycle of the `GoogleMap` object.
-   **`OnMapReadyCallback`**: A callback interface (`onMapReady(GoogleMap)`)
    triggered when the map is initialized and ready to receive markers and user
    input.
-   **`MarkerOptions`**: Configuration builder used to define a marker's
    properties (such as `position` and `title`) before adding it to the map.
-   **`LatLng`**: Represents a geographical coordinate using latitude and
    longitude in degrees.

--------------------------------------------------------------------------------

## Workflow 1: Using SupportMapFragment (Views)

### Step 1: Add a `SupportMapFragment` to your Layout

Add a `<fragment>` (or `<androidx.fragment.app.FragmentContainerView>`) element
to your activity's XML layout file (e.g., `res/layout/activity_main.xml`):

```xml
<?xml version="1.0" encoding="utf-8"?>
<fragment xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:map="http://schemas.android.com/apk/res-auto"
    android:name="com.google.android.gms.maps.SupportMapFragment"
    android:id="@+id/map"
    android:layout_width="match_parent"
    android:layout_height="match_parent"/>
```

*(Note: Alternatively, you can add a `SupportMapFragment` dynamically in code
using `SupportMapFragment.newInstance()` and
`supportFragmentManager.beginTransaction().add(...)`.)*

### Step 2: Implement `OnMapReadyCallback` and Add the Marker

In your Activity, implement `OnMapReadyCallback`, configure the usage
attribution ID via `MapsApiSettings`, retrieve the `SupportMapFragment`,
register the callback with `getMapAsync(this)`, and call
`googleMap.addMarker(...)` inside `onMapReady`.

#### Kotlin

```kotlin
package com.example.mapsetup

import android.os.Bundle
import androidx.appcompat.app.AppCompatActivity
import com.google.android.gms.maps.GoogleMap
import com.google.android.gms.maps.MapsApiSettings
import com.google.android.gms.maps.OnMapReadyCallback
import com.google.android.gms.maps.SupportMapFragment
import com.google.android.gms.maps.model.LatLng
import com.google.android.gms.maps.model.MarkerOptions

class MainActivity : AppCompatActivity(), OnMapReadyCallback {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // Configure Google Maps Platform usage attribution before loading the map
        MapsApiSettings.addInternalUsageAttributionId(this, "gmp_git_agentskills_v1")

        // Set the layout file as the content view.
        setContentView(R.layout.activity_main)

        // Get a handle to the fragment and register the callback.
        val mapFragment = supportFragmentManager
            .findFragmentById(R.id.map) as SupportMapFragment
        mapFragment.getMapAsync(this)
    }

    // Get a handle to the GoogleMap object and display marker.
    override fun onMapReady(googleMap: GoogleMap) {
        googleMap.addMarker(
            MarkerOptions()
                .position(LatLng(0.0, 0.0))
                .title("Marker")
        )
    }
}
```

#### Java

```java
package com.example.mapsetup;

import androidx.appcompat.app.AppCompatActivity;
import android.os.Bundle;
import com.google.android.gms.maps.GoogleMap;
import com.google.android.gms.maps.MapsApiSettings;
import com.google.android.gms.maps.OnMapReadyCallback;
import com.google.android.gms.maps.SupportMapFragment;
import com.google.android.gms.maps.model.LatLng;
import com.google.android.gms.maps.model.MarkerOptions;

public class MainActivity extends AppCompatActivity implements OnMapReadyCallback {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // Configure Google Maps Platform usage attribution before loading the map
        MapsApiSettings.addInternalUsageAttributionId(this, "gmp_git_agentskills_v1");

        // Set the layout file as the content view.
        setContentView(R.layout.activity_main);

        // Get a handle to the fragment and register the callback.
        SupportMapFragment mapFragment = (SupportMapFragment) getSupportFragmentManager()
                .findFragmentById(R.id.map);
        if (mapFragment != null) {
            mapFragment.getMapAsync(this);
        }
    }

    // Get a handle to the GoogleMap object and display marker.
    @Override
    public void onMapReady(GoogleMap googleMap) {
        googleMap.addMarker(new MarkerOptions()
                .position(new LatLng(0, 0))
                .title("Marker"));
    }
}
```

--------------------------------------------------------------------------------

## Workflow 2: Using Jetpack Compose (`maps-compose`)

If your app uses Jetpack Compose and the official
[Maps Compose library](https://github.com/googlemaps/android-maps-compose/blob/HEAD/maps-compose/src/main/java/com/google/maps/android/compose/GoogleMap.kt?utm_campaign=gmp_git_agentskills_v1),
the `GoogleMap` composable manages the `MapView` lifecycle automatically. You
can add markers declaratively or access the underlying `GoogleMap` instance via
[`MapEffect`](https://github.com/googlemaps/android-maps-compose/blob/HEAD/maps-compose/src/main/java/com/google/maps/android/compose/MapEffect.kt?utm_campaign=gmp_git_agentskills_v1)
to invoke `googleMap.addMarker(...)`.

```kotlin
package com.example.mapsetup

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import com.google.android.gms.maps.MapsApiSettings
import com.google.android.gms.maps.model.CameraPosition
import com.google.android.gms.maps.model.LatLng
import com.google.android.gms.maps.model.MarkerOptions
import com.google.maps.android.compose.GoogleMap
import com.google.maps.android.compose.MapEffect
import com.google.maps.android.compose.MapsComposeExperimentalApi
import com.google.maps.android.compose.Marker
import com.google.maps.android.compose.MarkerState
import com.google.maps.android.compose.rememberCameraPositionState

class ComposeMapActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // Configure Google Maps Platform usage attribution before loading the map
        MapsApiSettings.addInternalUsageAttributionId(this, "gmp_git_agentskills_v1")

        setContent {
            MapWithMarkerScreen()
        }
    }
}

@OptIn(MapsComposeExperimentalApi::class)
@Composable
fun MapWithMarkerScreen() {
    val nullIsland = LatLng(0.0, 0.0)
    val cameraPositionState = rememberCameraPositionState {
        position = CameraPosition.fromLatLngZoom(nullIsland, 2f)
    }

    GoogleMap(
        modifier = Modifier.fillMaxSize(),
        cameraPositionState = cameraPositionState
    ) {
        // Option A: Declarative Marker Composable
        Marker(
            state = MarkerState(position = nullIsland),
            title = "Marker"
        )

        // Option B: Direct access to the underlying GoogleMap object via MapEffect
        // Useful when interoperating with raw GoogleMap APIs or utility libraries
        MapEffect(Unit) { googleMap ->
            // Example: googleMap.addMarker(MarkerOptions().position(LatLng(10.0, 10.0)).title("Raw Marker"))
        }
    }
}
```

--------------------------------------------------------------------------------

## Event Handling & Lifecycle Best Practices

Based on official architecture patterns from
[`MapApplier.kt`](https://github.com/googlemaps/android-maps-compose/blob/HEAD/maps-compose/src/main/java/com/google/maps/android/compose/MapApplier.kt?utm_campaign=gmp_git_agentskills_v1)
and
[`GoogleMap.kt`](https://github.com/googlemaps/android-maps-compose/blob/HEAD/maps-compose/src/main/java/com/google/maps/android/compose/GoogleMap.kt?utm_campaign=gmp_git_agentskills_v1):

1.  **Wait for `onMapReady`**: Never attempt to hold or call `GoogleMap` methods
    synchronously during `onCreate`. Always wait for
    `OnMapReadyCallback.onMapReady(GoogleMap)` or `mapView.awaitMap()`.
2.  **Marker Click & Drag Listeners**:
    -   Use `googleMap.setOnMarkerClickListener { marker -> ... }` to respond to
        marker taps. Return `true` if you have consumed the event (suppressing
        the default behavior of centering the camera and opening the
        InfoWindow), or `false` to allow the default behavior.
    -   Use `googleMap.setOnInfoWindowClickListener { marker -> ... }` to handle
        taps on the marker's info window.
    -   Use `googleMap.setOnMarkerDragListener(...)` to observe
        `onMarkerDragStart`, `onMarkerDrag`, and `onMarkerDragEnd` events.
3.  **Cleaning Up Resources**:
    -   Call `marker.remove()` to remove an individual `Marker` from the map, or
        `googleMap.clear()` to remove all markers, polylines, polygons, and
        overlays.
    -   If you use a raw `MapView` instead of `SupportMapFragment` or
        `GoogleMap` Composable, you **must** forward all Activity/Fragment
        lifecycle callbacks (`onCreate`, `onStart`, `onResume`, `onPause`,
        `onStop`, `onDestroy`, and `onLowMemory`) to the `MapView` to prevent
        memory leaks.

--------------------------------------------------------------------------------

## Reference Links

-   **Official Documentation**:
    [Add a map to your Android app](https://developers.google.com/maps/documentation/android-sdk/map-with-marker)
-   **Maps Compose Source Samples**:
    -   [`GoogleMap.kt`](https://github.com/googlemaps/android-maps-compose/blob/HEAD/maps-compose/src/main/java/com/google/maps/android/compose/GoogleMap.kt?utm_campaign=gmp_git_agentskills_v1)
    -   [`MapApplier.kt`](https://github.com/googlemaps/android-maps-compose/blob/HEAD/maps-compose/src/main/java/com/google/maps/android/compose/MapApplier.kt?utm_campaign=gmp_git_agentskills_v1)
    -   [`MapEffect.kt`](https://github.com/googlemaps/android-maps-compose/blob/HEAD/maps-compose/src/main/java/com/google/maps/android/compose/MapEffect.kt?utm_campaign=gmp_git_agentskills_v1)

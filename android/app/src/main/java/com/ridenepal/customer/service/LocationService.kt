package com.ridenepal.customer.service

import android.annotation.SuppressLint
import android.content.Context
import android.location.Geocoder
import android.os.Build
import android.os.Looper
import com.google.android.gms.location.LocationCallback
import com.google.android.gms.location.LocationRequest
import com.google.android.gms.location.LocationResult
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import com.google.android.gms.tasks.CancellationTokenSource
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import java.util.Locale

data class CoordinatesResult(
    val latitude: Double,
    val longitude: Double,
    val resolvedAddress: String
)

/**
 * Wraps Android FusedLocationProviderClient to fetch actual GPS coordinates
 * and stream live location updates when location permission is granted.
 * Never invents fake GPS coordinates.
 */
class LocationService(private val context: Context) {

    private val fusedClient = LocationServices.getFusedLocationProviderClient(context)

    @SuppressLint("MissingPermission")
    suspend fun getCurrentGpsLocation(): Result<CoordinatesResult> = withContext(Dispatchers.IO) {
        runCatching {
            val tokenSource = CancellationTokenSource()
            val location = fusedClient
                .getCurrentLocation(Priority.PRIORITY_HIGH_ACCURACY, tokenSource.token)
                .await()
                ?: fusedClient.lastLocation.await()
                ?: error("GPS location unavailable. Please enable location services or tap on the map.")

            val address = reverseGeocode(location.latitude, location.longitude)
            CoordinatesResult(
                latitude = location.latitude,
                longitude = location.longitude,
                resolvedAddress = address
            )
        }
    }

    /**
     * Streams continuous real-time GPS updates for live pickup pin tracking
     * and live customer dot rendering.
     */
    @SuppressLint("MissingPermission")
    fun observeLiveGpsLocation(intervalMs: Long = 5_000L): Flow<CoordinatesResult> = callbackFlow {
        val request = LocationRequest.Builder(Priority.PRIORITY_HIGH_ACCURACY, intervalMs)
            .setMinUpdateIntervalMillis(3_000L)
            .setMinUpdateDistanceMeters(5f)
            .build()

        val callback = object : LocationCallback() {
            override fun onLocationResult(result: LocationResult) {
                val loc = result.lastLocation ?: return
                launch(Dispatchers.IO) {
                    val address = reverseGeocode(loc.latitude, loc.longitude)
                    trySend(
                        CoordinatesResult(
                            latitude = loc.latitude,
                            longitude = loc.longitude,
                            resolvedAddress = address
                        )
                    )
                }
            }
        }

        fusedClient.requestLocationUpdates(request, callback, Looper.getMainLooper())
            .addOnFailureListener { err -> close(err) }

        awaitClose {
            fusedClient.removeLocationUpdates(callback)
        }
    }

    suspend fun reverseGeocode(lat: Double, lng: Double): String = withContext(Dispatchers.IO) {
        runCatching {
            if (!Geocoder.isPresent()) return@runCatching formatLatLng(lat, lng)
            val geocoder = Geocoder(context, Locale.getDefault())
            @Suppress("DEPRECATION")
            val addresses = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                geocoder.getFromLocation(lat, lng, 1)
            } else {
                geocoder.getFromLocation(lat, lng, 1)
            }
            val first = addresses?.firstOrNull()
            listOfNotNull(first?.featureName, first?.subLocality, first?.locality)
                .distinct()
                .joinToString(", ")
                .ifBlank { formatLatLng(lat, lng) }
        }.getOrElse { formatLatLng(lat, lng) }
    }

    private fun formatLatLng(lat: Double, lng: Double): String =
        String.format(Locale.US, "%.5f, %.5f", lat, lng)
}

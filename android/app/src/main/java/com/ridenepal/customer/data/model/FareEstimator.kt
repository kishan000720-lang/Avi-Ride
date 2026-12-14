package com.ridenepal.customer.data.model

import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt

data class FareEstimate(
    val distanceKm: Double,
    val estimatedMinutes: Int,
    val bikeFareNPR: Int,
    val carFareNPR: Int
) {
    fun fareFor(vehicleType: VehicleType): Int =
        if (vehicleType == VehicleType.BIKE) bikeFareNPR else carFareNPR
}

/**
 * Computes location-based fare estimates in NPR from pickup & destination coordinates.
 * Applies a 1.28x road-curvature factor for Nepal streets & hill roads.
 */
object FareEstimator {
    private const val EARTH_RADIUS_KM = 6371.0
    private const val NEPAL_ROAD_FACTOR = 1.28

    fun estimate(
        pickupLat: Double,
        pickupLng: Double,
        destLat: Double,
        destLng: Double
    ): FareEstimate {
        val straightKm = haversineKm(pickupLat, pickupLng, destLat, destLng)
        val roadKm = (straightKm * NEPAL_ROAD_FACTOR).coerceAtLeast(0.5)

        val bikeRaw = 45.0 + (roadKm - 1.5).coerceAtLeast(0.0) * 22.0
        val carRaw = 120.0 + (roadKm - 1.5).coerceAtLeast(0.0) * 48.0

        val bikeRounded = ((bikeRaw / 5.0).roundToInt() * 5).coerceAtLeast(45)
        val carRounded = ((carRaw / 10.0).roundToInt() * 10).coerceAtLeast(120)
        val mins = (roadKm * 3.2).roundToInt().coerceAtLeast(4)

        return FareEstimate(
            distanceKm = (roadKm * 10.0).roundToInt() / 10.0,
            estimatedMinutes = mins,
            bikeFareNPR = bikeRounded,
            carFareNPR = carRounded
        )
    }

    private fun haversineKm(lat1: Double, lon1: Double, lat2: Double, lon2: Double): Double {
        val dLat = Math.toRadians(lat2 - lat1)
        val dLon = Math.toRadians(lon2 - lon1)
        val a = sin(dLat / 2) * sin(dLat / 2) +
            cos(Math.toRadians(lat1)) * cos(Math.toRadians(lat2)) *
            sin(dLon / 2) * sin(dLon / 2)
        val c = 2 * atan2(sqrt(a), sqrt(1 - a))
        return EARTH_RADIUS_KM * c
    }
}

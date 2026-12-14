package com.ridenepal.customer.data.model

import com.google.firebase.Timestamp

/**
 * Enum representing supported vehicle categories in Nepal.
 */
enum class VehicleType(val firestoreValue: String, val displayLabel: String) {
    BIKE("bike", "Bike"),
    CAR("car", "Car");

    companion object {
        fun fromFirestore(value: String?): VehicleType =
            entries.firstOrNull { it.firestoreValue == value } ?: BIKE
    }
}

/**
 * Shared ride lifecycle statuses synced in real time across Customer, Driver, and Admin apps.
 */
enum class RideStatus(val firestoreValue: String, val displayLabel: String) {
    SEARCHING("searching", "Searching for Driver"),
    ACCEPTED("accepted", "Driver Accepted"),
    DRIVER_ARRIVING("driver_arriving", "Driver Arriving"),
    IN_PROGRESS("in_progress", "Ride in Progress"),
    COMPLETED("completed", "Completed"),
    CANCELLED("cancelled", "Cancelled");

    val isActive: Boolean
        get() = this == SEARCHING || this == ACCEPTED || this == DRIVER_ARRIVING || this == IN_PROGRESS

    val canCustomerCancel: Boolean
        get() = this == SEARCHING || this == ACCEPTED

    companion object {
        fun fromFirestore(value: String?): RideStatus =
            entries.firstOrNull { it.firestoreValue == value } ?: SEARCHING
    }
}

/**
 * Shared Firestore contract: users/{uid}
 */
data class UserProfile(
    val uid: String = "",
    val name: String = "",
    val email: String = "",
    val phone: String = "",
    val role: String = "customer",
    val fcmToken: String? = null,
    val e2eePublicKey: String? = null,
    val createdAt: Timestamp? = null,
    val updatedAt: Timestamp? = null,
    val isActive: Boolean = true
)

/**
 * Shared Firestore contract: rides/{rideId}
 */
data class RideRequest(
    val rideId: String = "",
    val customerId: String = "",
    val driverId: String? = null,
    val pickupAddress: String = "",
    val pickupLat: Double = 0.0,
    val pickupLng: Double = 0.0,
    val destinationAddress: String = "",
    val destinationLat: Double = 0.0,
    val destinationLng: Double = 0.0,
    val vehicleType: String = VehicleType.BIKE.firestoreValue,
    val customerOfferNPR: Double = 0.0,
    val agreedFareNPR: Double? = null,
    val status: String = RideStatus.SEARCHING.firestoreValue,
    val customerNote: String = "",
    val encryptedNotePayload: String? = null,
    val createdAt: Timestamp? = null,
    val updatedAt: Timestamp? = null
)

/**
 * Shared Firestore contract: drivers/{uid}
 * Read-only minimum fields required after driver acceptance, including live GPS location.
 */
data class DriverInfo(
    val uid: String = "",
    val name: String = "",
    val phone: String = "",
    val vehicleType: String = VehicleType.BIKE.firestoreValue,
    val vehicleNumber: String = "",
    val rating: Double = 0.0,
    val currentLat: Double? = null,
    val currentLng: Double? = null,
    val e2eePublicKey: String? = null,
    val activeCustomerId: String? = null,
    val isVerified: Boolean = false
)

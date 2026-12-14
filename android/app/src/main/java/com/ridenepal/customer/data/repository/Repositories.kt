package com.ridenepal.customer.data.repository

import com.google.firebase.auth.FirebaseUser
import com.ridenepal.customer.data.model.DriverInfo
import com.ridenepal.customer.data.model.RideRequest
import com.ridenepal.customer.data.model.UserProfile
import com.ridenepal.customer.data.model.VehicleType
import com.ridenepal.customer.data.remote.FirebaseAuthService
import com.ridenepal.customer.data.remote.FirestoreRideService
import kotlinx.coroutines.flow.Flow

class AuthRepository(private val authService: FirebaseAuthService) {
    fun observeAuthUser(): Flow<FirebaseUser?> = authService.observeAuthUser()
    fun currentUser(): FirebaseUser? = authService.currentUser()
    fun observeProfile(uid: String): Flow<UserProfile?> = authService.observeCustomerProfile(uid)

    suspend fun register(name: String, email: String, phone: String, password: String) =
        authService.registerCustomer(name, email, phone, password)

    suspend fun login(email: String, password: String) =
        authService.login(email, password)

    suspend fun signInWithGoogleIdToken(idToken: String) =
        authService.signInWithGoogleIdToken(idToken)

    suspend fun sendPasswordReset(email: String) =
        authService.sendPasswordReset(email)

    suspend fun updateProfile(uid: String, name: String, phone: String) =
        authService.updateProfile(uid, name, phone)

    fun logout() = authService.logout()
}

class RideRepository(private val rideService: FirestoreRideService) {
    suspend fun requestRide(
        customerId: String,
        pickupAddress: String,
        pickupLat: Double,
        pickupLng: Double,
        destinationAddress: String,
        destinationLat: Double,
        destinationLng: Double,
        vehicleType: VehicleType,
        customerOfferNPR: Double,
        customerNote: String
    ): Result<String> = rideService.createRideRequest(
        customerId = customerId,
        pickupAddress = pickupAddress,
        pickupLat = pickupLat,
        pickupLng = pickupLng,
        destinationAddress = destinationAddress,
        destinationLat = destinationLat,
        destinationLng = destinationLng,
        vehicleType = vehicleType,
        customerOfferNPR = customerOfferNPR,
        customerNote = customerNote
    )

    fun observeRide(rideId: String): Flow<RideRequest?> = rideService.observeRide(rideId)
    fun observeDriver(driverId: String): Flow<DriverInfo?> = rideService.observeDriver(driverId)
    fun observeHistory(customerId: String): Flow<List<RideRequest>> =
        rideService.observeCustomerRideHistory(customerId)

    suspend fun cancelRide(rideId: String): Result<Unit> = rideService.cancelRide(rideId)

    suspend fun attachEncryptedNote(rideId: String, encryptedPayloadJson: String): Result<Unit> =
        rideService.attachEncryptedNote(rideId, encryptedPayloadJson)
}

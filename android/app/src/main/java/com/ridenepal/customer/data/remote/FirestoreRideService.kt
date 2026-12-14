package com.ridenepal.customer.data.remote

import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.Query
import com.ridenepal.customer.data.model.DriverInfo
import com.ridenepal.customer.data.model.RideRequest
import com.ridenepal.customer.data.model.RideStatus
import com.ridenepal.customer.data.model.VehicleType
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.tasks.await

/**
 * Real-time Cloud Firestore data layer for rides/{rideId} and drivers/{uid}.
 * Never fabricates driver assignments or ride states.
 */
class FirestoreRideService(
    private val firestore: FirebaseFirestore = FirebaseFirestore.getInstance()
) {
    /**
     * Submits a new ride document with unique Firestore-generated rideId and initial status = "searching".
     */
    suspend fun createRideRequest(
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
    ): Result<String> = runCatching {
        val docRef = firestore.collection("rides").document()
        val rideId = docRef.id

        val payload = hashMapOf<String, Any?>(
            "rideId" to rideId,
            "customerId" to customerId,
            "driverId" to null,
            "pickupAddress" to pickupAddress.trim(),
            "pickupLat" to pickupLat,
            "pickupLng" to pickupLng,
            "destinationAddress" to destinationAddress.trim(),
            "destinationLat" to destinationLat,
            "destinationLng" to destinationLng,
            "vehicleType" to vehicleType.firestoreValue,
            "customerOfferNPR" to customerOfferNPR,
            "agreedFareNPR" to null,
            "status" to RideStatus.SEARCHING.firestoreValue,
            "customerNote" to customerNote.trim(),
            "encryptedNotePayload" to null,
            "createdAt" to FieldValue.serverTimestamp(),
            "updatedAt" to FieldValue.serverTimestamp()
        )

        docRef.set(payload).await()
        rideId
    }

    /**
     * Real-time listener on `rides/{rideId}` for driver matching and status updates.
     */
    fun observeRide(rideId: String): Flow<RideRequest?> = callbackFlow {
        val registration = firestore.collection("rides").document(rideId)
            .addSnapshotListener { snapshot, error ->
                if (error != null) {
                    close(error)
                    return@addSnapshotListener
                }
                trySend(snapshot?.toObject(RideRequest::class.java))
            }
        awaitClose { registration.remove() }
    }

    /**
     * Real-time listener on `drivers/{driverId}` for live driver location & vehicle details
     * only after a driver accepts the ride.
     */
    fun observeDriver(driverId: String): Flow<DriverInfo?> = callbackFlow {
        val registration = firestore.collection("drivers").document(driverId)
            .addSnapshotListener { snapshot, error ->
                if (error != null) {
                    close(error)
                    return@addSnapshotListener
                }
                trySend(snapshot?.toObject(DriverInfo::class.java))
            }
        awaitClose { registration.remove() }
    }

    /**
     * Cancels a ride when status is still searching or accepted (enforced by Firestore rules).
     */
    suspend fun cancelRide(rideId: String): Result<Unit> = runCatching {
        firestore.collection("rides").document(rideId)
            .update(
                mapOf(
                    "status" to RideStatus.CANCELLED.firestoreValue,
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )
            .await()
    }

    /**
     * Attaches an E2EE encrypted note payload after driver acceptance when driver's public key is available.
     */
    suspend fun attachEncryptedNote(rideId: String, encryptedPayloadJson: String): Result<Unit> = runCatching {
        firestore.collection("rides").document(rideId)
            .update(
                mapOf(
                    "encryptedNotePayload" to encryptedPayloadJson,
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )
            .await()
    }

    /**
     * Loads the authenticated customer's ride history ordered newest first.
     */
    fun observeCustomerRideHistory(customerId: String): Flow<List<RideRequest>> = callbackFlow {
        val registration = firestore.collection("rides")
            .whereEqualTo("customerId", customerId)
            .orderBy("createdAt", Query.Direction.DESCENDING)
            .limit(50)
            .addSnapshotListener { snapshot, error ->
                if (error != null) {
                    close(error)
                    return@addSnapshotListener
                }
                val rides = snapshot?.documents
                    ?.mapNotNull { it.toObject(RideRequest::class.java) }
                    .orEmpty()
                trySend(rides)
            }
        awaitClose { registration.remove() }
    }
}

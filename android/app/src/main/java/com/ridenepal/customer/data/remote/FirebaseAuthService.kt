package com.ridenepal.customer.data.remote

import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.auth.GoogleAuthProvider
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.messaging.FirebaseMessaging
import com.ridenepal.customer.data.model.UserProfile
import com.ridenepal.customer.security.RideCryptoManager
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.tasks.await

/**
 * Handles Firebase Authentication (Email/Password) and customer profile sync
 * in the shared `users/{uid}` Firestore collection.
 */
class FirebaseAuthService(
    private val auth: FirebaseAuth = FirebaseAuth.getInstance(),
    private val firestore: FirebaseFirestore = FirebaseFirestore.getInstance(),
    private val cryptoManager: RideCryptoManager
) {
    fun observeAuthUser(): Flow<FirebaseUser?> = callbackFlow {
        val listener = FirebaseAuth.AuthStateListener { firebaseAuth ->
            trySend(firebaseAuth.currentUser)
        }
        auth.addAuthStateListener(listener)
        awaitClose { auth.removeAuthStateListener(listener) }
    }

    fun currentUser(): FirebaseUser? = auth.currentUser

    suspend fun registerCustomer(
        name: String,
        email: String,
        phone: String,
        password: String
    ): Result<UserProfile> = runCatching {
        val credential = auth.createUserWithEmailAndPassword(email.trim(), password).await()
        val uid = credential.user?.uid ?: error("Firebase Auth did not return a user ID.")

        val fcmToken = runCatching { FirebaseMessaging.getInstance().token.await() }.getOrNull()
        val publicKey = cryptoManager.getOrCreatePublicKeyBase64()

        val payload = hashMapOf(
            "uid" to uid,
            "name" to name.trim(),
            "email" to email.trim(),
            "phone" to phone.trim(),
            "role" to "customer",
            "fcmToken" to (fcmToken ?: ""),
            "e2eePublicKey" to publicKey,
            "createdAt" to FieldValue.serverTimestamp(),
            "updatedAt" to FieldValue.serverTimestamp(),
            "isActive" to true
        )

        firestore.collection("users").document(uid).set(payload).await()
        UserProfile(
            uid = uid,
            name = name.trim(),
            email = email.trim(),
            phone = phone.trim(),
            role = "customer",
            fcmToken = fcmToken,
            e2eePublicKey = publicKey,
            isActive = true
        )
    }

    suspend fun login(email: String, password: String): Result<FirebaseUser> = runCatching {
        val result = auth.signInWithEmailAndPassword(email.trim(), password).await()
        val user = result.user ?: error("Authentication failed.")
        syncDeviceSecurityFields(user.uid)
        user
    }

    suspend fun signInWithGoogleIdToken(idToken: String): Result<FirebaseUser> = runCatching {
        val credential = GoogleAuthProvider.getCredential(idToken, null)
        val result = auth.signInWithCredential(credential).await()
        val user = result.user ?: error("Google Sign-In failed.")
        val userDocRef = firestore.collection("users").document(user.uid)
        val snapshot = userDocRef.get().await()
        val fcmToken = runCatching { FirebaseMessaging.getInstance().token.await() }.getOrNull()
        val publicKey = cryptoManager.getOrCreatePublicKeyBase64()
        if (!snapshot.exists()) {
            val payload = hashMapOf(
                "uid" to user.uid,
                "name" to (user.displayName?.takeIf { it.isNotBlank() } ?: "Avi Rider"),
                "email" to (user.email ?: ""),
                "phone" to (user.phoneNumber ?: ""),
                "role" to "customer",
                "fcmToken" to (fcmToken ?: ""),
                "e2eePublicKey" to publicKey,
                "createdAt" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp(),
                "isActive" to true
            )
            userDocRef.set(payload).await()
        } else {
            syncDeviceSecurityFields(user.uid)
        }
        user
    }

    suspend fun sendPasswordReset(email: String): Result<Unit> = runCatching {
        auth.sendPasswordResetEmail(email.trim()).await()
    }

    fun logout() {
        auth.signOut()
    }

    suspend fun syncDeviceSecurityFields(uid: String) {
        val fcmToken = runCatching { FirebaseMessaging.getInstance().token.await() }.getOrNull()
        val publicKey = cryptoManager.getOrCreatePublicKeyBase64()
        val updates = mutableMapOf<String, Any>(
            "e2eePublicKey" to publicKey,
            "updatedAt" to FieldValue.serverTimestamp()
        )
        if (!fcmToken.isNullOrBlank()) {
            updates["fcmToken"] = fcmToken
        }
        runCatching {
            firestore.collection("users").document(uid).update(updates).await()
        }
    }

    fun observeCustomerProfile(uid: String): Flow<UserProfile?> = callbackFlow {
        val registration = firestore.collection("users").document(uid)
            .addSnapshotListener { snapshot, error ->
                if (error != null) {
                    close(error)
                    return@addSnapshotListener
                }
                trySend(snapshot?.toObject(UserProfile::class.java))
            }
        awaitClose { registration.remove() }
    }

    suspend fun updateProfile(uid: String, name: String, phone: String): Result<Unit> = runCatching {
        firestore.collection("users").document(uid)
            .update(
                mapOf(
                    "name" to name.trim(),
                    "phone" to phone.trim(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )
            .await()
    }
}

package com.ridenepal.customer.security

import android.content.Context
import android.util.Base64
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import org.json.JSONObject
import java.security.KeyFactory
import java.security.KeyPairGenerator
import java.security.MessageDigest
import java.security.PrivateKey
import java.security.PublicKey
import java.security.SecureRandom
import java.security.spec.ECGenParameterSpec
import java.security.spec.PKCS8EncodedKeySpec
import java.security.spec.X509EncodedKeySpec
import javax.crypto.Cipher
import javax.crypto.KeyAgreement
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

/**
 * End-to-End Encryption (E2EE) manager using ECDH (secp256r1 / P-256) + AES-256-GCM.
 *
 * Beginner Note:
 * - Each user generates an Elliptic Curve (P-256) key pair stored in EncryptedSharedPreferences.
 * - Only the public key (Base64 X.509) is synced to Firestore `users/{uid}.e2eePublicKey`.
 * - When a driver accepts a ride and exposes `drivers/{driverId}.e2eePublicKey`, both parties
 *   derive the exact same AES-256-GCM key via ECDH + SHA-256 without transmitting the secret.
 */
class RideCryptoManager(context: Context) {

    private val prefs by lazy {
        val masterKey = MasterKey.Builder(context)
            .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
            .build()
        EncryptedSharedPreferences.create(
            context,
            "ride_nepal_e2ee_keystore",
            masterKey,
            EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
            EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
        )
    }

    /**
     * Returns the customer's Base64 X.509 public key, generating a persistent P-256 pair on first run.
     */
    fun getOrCreatePublicKeyBase64(): String {
        val existingPub = prefs.getString(KEY_PUBLIC, null)
        val existingPriv = prefs.getString(KEY_PRIVATE, null)
        if (!existingPub.isNullOrBlank() && !existingPriv.isNullOrBlank()) {
            return existingPub
        }

        val generator = KeyPairGenerator.getInstance("EC")
        generator.initialize(ECGenParameterSpec("secp256r1"))
        val pair = generator.generateKeyPair()

        val pubBase64 = Base64.encodeToString(pair.public.encoded, Base64.NO_WRAP)
        val privBase64 = Base64.encodeToString(pair.private.encoded, Base64.NO_WRAP)

        prefs.edit()
            .putString(KEY_PUBLIC, pubBase64)
            .putString(KEY_PRIVATE, privBase64)
            .apply()

        return pubBase64
    }

    private fun getPrivateKey(): PrivateKey {
        getOrCreatePublicKeyBase64()
        val privBytes = Base64.decode(prefs.getString(KEY_PRIVATE, "")!!, Base64.NO_WRAP)
        return KeyFactory.getInstance("EC").generatePrivate(PKCS8EncodedKeySpec(privBytes))
    }

    private fun decodePublicKey(base64X509: String): PublicKey {
        val bytes = Base64.decode(base64X509, Base64.NO_WRAP)
        return KeyFactory.getInstance("EC").generatePublic(X509EncodedKeySpec(bytes))
    }

    private fun deriveSharedAesKey(peerPublicKeyBase64: String, rideId: String): SecretKeySpec {
        val agreement = KeyAgreement.getInstance("ECDH")
        agreement.init(getPrivateKey())
        agreement.doPhase(decodePublicKey(peerPublicKeyBase64), true)
        val sharedSecret = agreement.generateSecret()

        // Domain-separate per rideId with SHA-256
        val digest = MessageDigest.getInstance("SHA-256")
        digest.update(sharedSecret)
        digest.update(rideId.toByteArray(Charsets.UTF_8))
        return SecretKeySpec(digest.digest(), "AES")
    }

    /**
     * Encrypts a ride note end-to-end for the assigned driver and returns a compact JSON string
     * safe to store in `rides/{rideId}.encryptedNotePayload`.
     */
    fun encryptForPeer(plaintext: String, peerPublicKeyBase64: String, rideId: String): String {
        val aesKey = deriveSharedAesKey(peerPublicKeyBase64, rideId)
        val iv = ByteArray(12).also { SecureRandom().nextBytes(it) }
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, aesKey, GCMParameterSpec(128, iv))
        cipher.updateAAD(rideId.toByteArray(Charsets.UTF_8))
        val ciphertext = cipher.doFinal(plaintext.toByteArray(Charsets.UTF_8))

        return JSONObject().apply {
            put("alg", "ECDH-P256-AES256GCM")
            put("iv", Base64.encodeToString(iv, Base64.NO_WRAP))
            put("ct", Base64.encodeToString(ciphertext, Base64.NO_WRAP))
            put("senderPub", getOrCreatePublicKeyBase64())
        }.toString()
    }

    /**
     * Decrypts an encrypted payload received in `rides/{rideId}.encryptedNotePayload`.
     */
    fun decryptFromPeer(payloadJson: String, peerPublicKeyBase64: String, rideId: String): String {
        val json = JSONObject(payloadJson)
        val iv = Base64.decode(json.getString("iv"), Base64.NO_WRAP)
        val ciphertext = Base64.decode(json.getString("ct"), Base64.NO_WRAP)
        val aesKey = deriveSharedAesKey(peerPublicKeyBase64, rideId)

        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, aesKey, GCMParameterSpec(128, iv))
        cipher.updateAAD(rideId.toByteArray(Charsets.UTF_8))
        return String(cipher.doFinal(ciphertext), Charsets.UTF_8)
    }

    companion object {
        private const val KEY_PUBLIC = "ecdh_pub_b64"
        private const val KEY_PRIVATE = "ecdh_priv_b64"
    }
}

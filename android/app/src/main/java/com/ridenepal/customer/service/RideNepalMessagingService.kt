package com.ridenepal.customer.service

import android.Manifest
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Intent
import android.content.pm.PackageManager
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import com.ridenepal.customer.MainActivity
import com.ridenepal.customer.R
import com.ridenepal.customer.RideNepalApp

/**
 * Handles Firebase Cloud Messaging (FCM) tokens and incoming push notifications
 * when a ride transitions to accepted, driver_arriving, in_progress, completed, or cancelled.
 */
class RideNepalMessagingService : FirebaseMessagingService() {

    override fun onNewToken(token: String) {
        super.onNewToken(token)
        // Persist updated FCM token to users/{uid}.fcmToken when signed in
        val uid = FirebaseAuth.getInstance().currentUser?.uid ?: return
        FirebaseFirestore.getInstance()
            .collection("users")
            .document(uid)
            .update(
                mapOf(
                    "fcmToken" to token,
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )
    }

    override fun onMessageReceived(message: RemoteMessage) {
        super.onMessageReceived(message)

        val rideId = message.data["rideId"]
        val status = message.data["status"]
        val title = message.notification?.title ?: statusTitle(status)
        val body = message.notification?.body ?: statusBody(status)

        showNotification(title = title, body = body, rideId = rideId)
    }

    private fun statusTitle(status: String?): String = when (status) {
        "accepted" -> "Driver Accepted Your Ride"
        "driver_arriving" -> "Your Driver Is Arriving"
        "in_progress" -> "Ride Started"
        "completed" -> "Ride Completed"
        "cancelled" -> "Ride Cancelled"
        else -> "PROJECT RIDE NEPAL Update"
    }

    private fun statusBody(status: String?): String = when (status) {
        "accepted" -> "Open the app to view driver details and live map tracking."
        "driver_arriving" -> "Your driver is approaching your pickup pin."
        "in_progress" -> "Have a safe journey across Nepal."
        "completed" -> "Thank you for riding with PROJECT RIDE NEPAL."
        "cancelled" -> "This ride request was cancelled."
        else -> "Tap to open ride details."
    }

    private fun showNotification(title: String, body: String, rideId: String?) {
        // Respect Android 13+ runtime notification permission
        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) return
        }

        val intent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            if (!rideId.isNullOrBlank()) {
                putExtra("rideId", rideId)
            }
        }

        val pendingIntent = PendingIntent.getActivity(
            this,
            rideId?.hashCode() ?: 1001,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val notification = NotificationCompat.Builder(this, RideNepalApp.CHANNEL_RIDE_UPDATES)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(title)
            .setContentText(body)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(pendingIntent)
            .build()

        val manager = getSystemService(NotificationManager::class.java)
        manager?.notify(rideId?.hashCode() ?: System.currentTimeMillis().toInt(), notification)
    }
}

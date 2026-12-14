package com.ridenepal.customer

import android.app.Application
import android.app.NotificationChannel
import android.app.NotificationManager
import android.os.Build
import com.google.android.gms.maps.MapsApiSettings

/**
 * Application entry point for PROJECT RIDE NEPAL - Customer.
 * Initializes Google Maps usage attribution and FCM Notification Channels.
 */
class RideNepalApp : Application() {

    override fun onCreate() {
        super.onCreate()

        // Required Google Maps Platform internal usage attribution before loading any GoogleMap
        MapsApiSettings.addInternalUsageAttributionId(this, "gmp_mcp_codeassist_v1_aistudio")

        createNotificationChannels()
    }

    private fun createNotificationChannels() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_RIDE_UPDATES,
                getString(R.string.fcm_channel_name),
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = getString(R.string.fcm_channel_desc)
                enableVibration(true)
            }
            val manager = getSystemService(NotificationManager::class.java)
            manager?.createNotificationChannel(channel)
        }
    }

    companion object {
        const val CHANNEL_RIDE_UPDATES = "ride_status_updates"
    }
}

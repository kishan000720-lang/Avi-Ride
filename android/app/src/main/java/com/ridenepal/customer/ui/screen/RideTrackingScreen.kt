package com.ridenepal.customer.ui.screen

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import androidx.core.content.ContextCompat
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.Call
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.google.android.gms.maps.CameraUpdateFactory
import com.google.android.gms.maps.model.BitmapDescriptorFactory
import com.google.android.gms.maps.model.CameraPosition
import com.google.android.gms.maps.model.LatLng
import com.google.maps.android.compose.GoogleMap
import com.google.maps.android.compose.MapProperties
import com.google.maps.android.compose.MapUiSettings
import com.google.maps.android.compose.Marker
import com.google.maps.android.compose.MarkerState
import com.google.maps.android.compose.Polyline
import com.google.maps.android.compose.rememberCameraPositionState
import com.ridenepal.customer.data.model.RideStatus
import com.ridenepal.customer.ui.theme.ForestSuccess
import com.ridenepal.customer.ui.theme.NepalCrimson
import com.ridenepal.customer.ui.theme.formatNpr
import com.ridenepal.customer.ui.viewmodel.RideTrackingViewModel

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun RideTrackingScreen(
    rideId: String,
    viewModel: RideTrackingViewModel,
    onBackHome: () -> Unit
) {
    val context = LocalContext.current
    val uiState by viewModel.uiState.collectAsState()

    LaunchedEffect(rideId) {
        viewModel.bindRide(rideId)
    }

    val hasLocationPermission = ContextCompat.checkSelfPermission(
        context, Manifest.permission.ACCESS_FINE_LOCATION
    ) == PackageManager.PERMISSION_GRANTED

    val hasNotificationPermission = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        ContextCompat.checkSelfPermission(
            context, Manifest.permission.POST_NOTIFICATIONS
        ) == PackageManager.PERMISSION_GRANTED
    } else true

    val isMapsConfigured = remember {
        val appInfo = context.packageManager.getApplicationInfo(
            context.packageName,
            PackageManager.GET_META_DATA
        )
        val key = appInfo.metaData?.getString("com.google.android.geo.API_KEY").orEmpty()
        key.isNotBlank() && !key.contains("YOUR_GOOGLE_MAPS") && !key.contains("\${")
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Ride Details & Live Tracking") },
                navigationIcon = {
                    IconButton(onClick = onBackHome) {
                        Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = "Back")
                    }
                }
            )
        }
    ) { innerPadding ->
        if (uiState.isLoading) {
            Column(
                modifier = Modifier.fillMaxSize().padding(innerPadding),
                verticalArrangement = Arrangement.Center,
                horizontalAlignment = androidx.compose.ui.Alignment.CenterHorizontally
            ) {
                CircularProgressIndicator()
                Spacer(modifier = Modifier.height(10.dp))
                Text("Syncing real-time ride document...")
            }
            return@Scaffold
        }

        val ride = uiState.ride
        if (ride == null) {
            Column(modifier = Modifier.fillMaxSize().padding(innerPadding).padding(24.dp)) {
                Text("Ride record not found.", style = MaterialTheme.typography.titleMedium)
            }
            return@Scaffold
        }

        val status = RideStatus.fromFirestore(ride.status)
        val driver = uiState.driver
        val pickupLatLng = LatLng(ride.pickupLat, ride.pickupLng)
        val destLatLng = LatLng(ride.destinationLat, ride.destinationLng)
        val driverLatLng = if (driver?.currentLat != null && driver.currentLng != null) {
            LatLng(driver.currentLat, driver.currentLng)
        } else null

        val cameraPositionState = rememberCameraPositionState {
            position = CameraPosition.fromLatLngZoom(pickupLatLng, 14f)
        }

        LaunchedEffect(driverLatLng) {
            if (driverLatLng != null && isMapsConfigured) {
                cameraPositionState.animate(CameraUpdateFactory.newLatLngZoom(driverLatLng, 14.5f))
            }
        }

        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
                .verticalScroll(rememberScrollState())
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            // Live Google Map showing Pickup, Destination, Polyline, and Real-Time Driver Marker
            if (isMapsConfigured) {
                Surface(
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier.fillMaxWidth().height(250.dp)
                ) {
                    GoogleMap(
                        modifier = Modifier.fillMaxSize(),
                        cameraPositionState = cameraPositionState,
                        properties = MapProperties(isMyLocationEnabled = hasLocationPermission),
                        uiSettings = MapUiSettings(myLocationButtonEnabled = hasLocationPermission)
                    ) {
                        Marker(
                            state = MarkerState(pickupLatLng),
                            title = "Pickup",
                            snippet = ride.pickupAddress,
                            icon = BitmapDescriptorFactory.defaultMarker(BitmapDescriptorFactory.HUE_GREEN)
                        )
                        Marker(
                            state = MarkerState(destLatLng),
                            title = "Destination",
                            snippet = ride.destinationAddress,
                            icon = BitmapDescriptorFactory.defaultMarker(BitmapDescriptorFactory.HUE_RED)
                        )
                        Polyline(
                            points = listOf(pickupLatLng, destLatLng),
                            color = NepalCrimson,
                            width = 9f,
                            geodesic = true
                        )
                        if (driverLatLng != null) {
                            Marker(
                                state = MarkerState(driverLatLng),
                                title = driver?.name ?: "Assigned Driver",
                                snippet = "${driver?.vehicleType?.uppercase()} · ${driver?.vehicleNumber}",
                                icon = BitmapDescriptorFactory.defaultMarker(BitmapDescriptorFactory.HUE_AZURE)
                            )
                            Polyline(
                                points = listOf(driverLatLng, pickupLatLng),
                                color = Color(0xFF1D4ED8),
                                width = 7f,
                                geodesic = true
                            )
                        }
                    }
                }
            }

            // Real-time Status Card
            Card(
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                shape = RoundedCornerShape(16.dp)
            ) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(status.displayLabel, style = MaterialTheme.typography.headlineMedium, color = NepalCrimson)
                    Text("Ride ID: ${ride.rideId}", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Spacer(modifier = Modifier.height(6.dp))
                    Text("Pickup: ${ride.pickupAddress}", style = MaterialTheme.typography.bodyLarge)
                    Text("Destination: ${ride.destinationAddress}", style = MaterialTheme.typography.bodyLarge)
                    Text("Vehicle: ${ride.vehicleType.uppercase()}", style = MaterialTheme.typography.bodyMedium)
                    Text("Offered Fare: ${formatNpr(ride.customerOfferNPR)}", style = MaterialTheme.typography.bodyMedium)
                    Text(
                        "Agreed Fare: ${formatNpr(ride.agreedFareNPR)}",
                        style = MaterialTheme.typography.titleMedium,
                        color = ForestSuccess
                    )
                }
            }

            // Driver Card (shown strictly after real Firestore driver acceptance)
            if (ride.driverId != null && driver != null) {
                Card(
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                    shape = RoundedCornerShape(16.dp)
                ) {
                    Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("Assigned Driver", style = MaterialTheme.typography.titleMedium)
                        Text("${driver.name} · ★ ${String.format("%.1f", driver.rating)}", style = MaterialTheme.typography.bodyLarge, fontWeight = FontWeight.SemiBold)
                        Text("${driver.vehicleType.uppercase()} · Plate ${driver.vehicleNumber}", style = MaterialTheme.typography.bodyMedium)
                        if (driverLatLng != null) {
                            val distKm = uiState.driverDistanceKm
                            val etaMin = uiState.driverEtaMinutes
                            val etaLabel = if (distKm != null && etaMin != null) {
                                " · $distKm km (~$etaMin min)"
                            } else ""
                            Text(
                                "Live GPS: ${String.format("%.5f, %.5f", driverLatLng.latitude, driverLatLng.longitude)}$etaLabel",
                                style = MaterialTheme.typography.bodyMedium,
                                color = ForestSuccess
                            )
                        }
                        Text(
                            text = if (hasNotificationPermission) {
                                "FCM Push Alerts Active (Accept / Arriving / Started / Completed)"
                            } else {
                                "Enable Notification Permission in Settings for FCM Ride Alerts"
                            },
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        if (driver.phone.isNotBlank()) {
                            OutlinedButton(
                                onClick = {
                                    val dialIntent = Intent(Intent.ACTION_DIAL, Uri.parse("tel:${driver.phone}"))
                                    context.startActivity(dialIntent)
                                },
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Icon(Icons.Rounded.Call, contentDescription = null)
                                Spacer(modifier = Modifier.width(8.dp))
                                Text("Call Driver (${driver.phone})")
                            }
                        }

                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                            OutlinedButton(
                                onClick = {
                                    val shareText = "PROJECT RIDE NEPAL Trip Alert: Riding with ${driver.name} (${driver.vehicleNumber}) from ${ride.pickupAddress} to ${ride.destinationAddress}. Status: ${status.displayLabel}."
                                    val shareIntent = Intent(Intent.ACTION_SEND).apply {
                                        type = "text/plain"
                                        putExtra(Intent.EXTRA_TEXT, shareText)
                                    }
                                    context.startActivity(Intent.createChooser(shareIntent, "Share Live Ride"))
                                },
                                modifier = Modifier.weight(1f)
                            ) {
                                Text("Share Trip")
                            }
                            OutlinedButton(
                                onClick = {
                                    val sosIntent = Intent(Intent.ACTION_DIAL, Uri.parse("tel:100"))
                                    context.startActivity(sosIntent)
                                },
                                modifier = Modifier.weight(1f)
                            ) {
                                Text("SOS (100)", color = MaterialTheme.colorScheme.error)
                            }
                        }
                    }
                }

                // End-to-End Encrypted Note Section (ECDH P-256 + AES-256-GCM)
                if (!driver.e2eePublicKey.isNullOrBlank()) {
                    Card(
                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                        shape = RoundedCornerShape(16.dp)
                    ) {
                        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                Icon(Icons.Rounded.Lock, contentDescription = null, tint = ForestSuccess)
                                Text("End-to-End Encrypted Driver Note", style = MaterialTheme.typography.titleMedium)
                            }
                            if (!uiState.decryptedNotePreview.isNullOrBlank()) {
                                Text(
                                    "Decrypted Note: ${uiState.decryptedNotePreview}",
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = ForestSuccess
                                )
                            }
                            OutlinedTextField(
                                value = uiState.encryptedNoteDraft,
                                onValueChange = viewModel::updateEncryptedNoteDraft,
                                label = { Text("Send private gate/landmark code (E2EE)") },
                                modifier = Modifier.fillMaxWidth()
                            )
                            Button(
                                onClick = viewModel::sendEndToEndEncryptedNote,
                                enabled = !uiState.isSendingEncryptedNote && uiState.encryptedNoteDraft.isNotBlank(),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Text("Encrypt & Send to Driver")
                            }
                        }
                    }
                }
            } else if (status == RideStatus.SEARCHING) {
                Card(
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant),
                    shape = RoundedCornerShape(16.dp)
                ) {
                    Column(modifier = Modifier.padding(16.dp)) {
                        Text("Waiting for a verified driver to accept...", style = MaterialTheme.typography.titleMedium)
                        Spacer(modifier = Modifier.height(4.dp))
                        Text(
                            "Listening in real time to rides/${ride.rideId}. Driver details will appear automatically once accepted by the Driver App.",
                            style = MaterialTheme.typography.bodyMedium
                        )
                    }
                }
            }

            if (!uiState.errorMessage.isNullOrBlank()) {
                Text(uiState.errorMessage!!, color = MaterialTheme.colorScheme.error)
            }

            if (status.canCustomerCancel) {
                Button(
                    onClick = viewModel::cancelRide,
                    enabled = !uiState.isCancelling,
                    colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error),
                    modifier = Modifier.fillMaxWidth().height(50.dp),
                    shape = RoundedCornerShape(14.dp)
                ) {
                    Text(if (uiState.isCancelling) "Cancelling..." else "Cancel Ride")
                }
            }
        }
    }
}

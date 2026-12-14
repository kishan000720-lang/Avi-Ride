package com.ridenepal.customer.ui.screen

import android.Manifest
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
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
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.DirectionsBike
import androidx.compose.material.icons.rounded.DirectionsCar
import androidx.compose.material.icons.rounded.History
import androidx.compose.material.icons.rounded.MyLocation
import androidx.compose.material.icons.rounded.Person
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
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
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import com.google.android.gms.maps.CameraUpdateFactory
import com.google.android.gms.maps.model.BitmapDescriptorFactory
import com.google.android.gms.maps.model.CameraPosition
import com.google.android.gms.maps.model.LatLng
import com.google.android.gms.maps.model.LatLngBounds
import com.google.maps.android.compose.GoogleMap
import com.google.maps.android.compose.MapProperties
import com.google.maps.android.compose.MapUiSettings
import com.google.maps.android.compose.Marker
import com.google.maps.android.compose.MarkerState
import com.google.maps.android.compose.Polyline
import com.google.maps.android.compose.rememberCameraPositionState
import com.ridenepal.customer.R
import com.ridenepal.customer.data.model.RideRequest
import com.ridenepal.customer.data.model.VehicleType
import com.ridenepal.customer.ui.theme.ForestSuccess
import com.ridenepal.customer.ui.theme.NepalCrimson
import com.ridenepal.customer.ui.theme.formatNpr
import com.ridenepal.customer.ui.viewmodel.HomeViewModel
import com.ridenepal.customer.ui.viewmodel.MapPinMode
import com.ridenepal.customer.util.AppLanguage
import com.ridenepal.customer.util.LocaleHelper

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HomeScreen(
    customerId: String,
    recentRides: List<RideRequest>,
    viewModel: HomeViewModel,
    onRideCreated: (String) -> Unit,
    onOpenHistory: () -> Unit,
    onOpenProfile: () -> Unit
) {
    val context = LocalContext.current
    val uiState by viewModel.uiState.collectAsState()

    val isMapsConfigured = remember {
        val appInfo = context.packageManager.getApplicationInfo(
            context.packageName,
            PackageManager.GET_META_DATA
        )
        val key = appInfo.metaData?.getString("com.google.android.geo.API_KEY").orEmpty()
        key.isNotBlank() && !key.contains("YOUR_GOOGLE_MAPS") && !key.contains("\${")
    }

    val locationPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestMultiplePermissions()
    ) { grants ->
        val granted = grants[Manifest.permission.ACCESS_FINE_LOCATION] == true ||
            grants[Manifest.permission.ACCESS_COARSE_LOCATION] == true
        if (granted) {
            viewModel.fetchCurrentGpsForPickup()
        }
    }

    val hasLocationPermission = ContextCompat.checkSelfPermission(
        context, Manifest.permission.ACCESS_FINE_LOCATION
    ) == PackageManager.PERMISSION_GRANTED

    val nepalDefaultCenter = LatLng(27.7172, 85.3240)
    val cameraPositionState = rememberCameraPositionState {
        position = CameraPosition.fromLatLngZoom(nepalDefaultCenter, 13f)
    }

    LaunchedEffect(uiState.pickupLat, uiState.pickupLng, uiState.destinationLat, uiState.destinationLng) {
        val pLat = uiState.pickupLat
        val pLng = uiState.pickupLng
        val dLat = uiState.destinationLat
        val dLng = uiState.destinationLng
        if (!isMapsConfigured) return@LaunchedEffect
        if (pLat != null && pLng != null && dLat != null && dLng != null) {
            val bounds = LatLngBounds.Builder()
                .include(LatLng(pLat, pLng))
                .include(LatLng(dLat, dLng))
                .build()
            cameraPositionState.animate(CameraUpdateFactory.newLatLngBounds(bounds, 120))
        } else if (pLat != null && pLng != null) {
            cameraPositionState.animate(CameraUpdateFactory.newLatLngZoom(LatLng(pLat, pLng), 14.5f))
        }
    }

    Scaffold(
        topBar = {
            val currentLang = remember { LocaleHelper.getSavedLanguage(context) }
            TopAppBar(
                title = { Text("Avi Ride · Nepal", fontWeight = FontWeight.Bold) },
                actions = {
                    FilterChip(
                        selected = currentLang == AppLanguage.NE,
                        onClick = {
                            val next = if (currentLang == AppLanguage.EN) AppLanguage.NE else AppLanguage.EN
                            LocaleHelper.setLanguage(context, next)
                        },
                        label = { Text(if (currentLang == AppLanguage.EN) "नेपाली" else "EN") }
                    )
                    IconButton(onClick = onOpenHistory) {
                        Icon(Icons.Rounded.History, contentDescription = stringResource(R.string.ride_history))
                    }
                    IconButton(onClick = onOpenProfile) {
                        Icon(Icons.Rounded.Person, contentDescription = stringResource(R.string.account))
                    }
                }
            )
        }
    ) { innerPadding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
                .verticalScroll(rememberScrollState())
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            // Interactive Google Map (only shown when MAPS_API_KEY is configured)
            if (isMapsConfigured) {
                Surface(
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier.fillMaxWidth().height(270.dp)
                ) {
                    Box(modifier = Modifier.fillMaxSize()) {
                        val pickupMarkerState = remember {
                            MarkerState(LatLng(27.7172, 85.3240))
                        }
                        val destMarkerState = remember {
                            MarkerState(LatLng(27.7172, 85.3240))
                        }

                        LaunchedEffect(uiState.pickupLat, uiState.pickupLng) {
                            val lat = uiState.pickupLat
                            val lng = uiState.pickupLng
                            if (lat != null && lng != null) {
                                pickupMarkerState.position = LatLng(lat, lng)
                            }
                        }

                        LaunchedEffect(uiState.destinationLat, uiState.destinationLng) {
                            val lat = uiState.destinationLat
                            val lng = uiState.destinationLng
                            if (lat != null && lng != null) {
                                destMarkerState.position = LatLng(lat, lng)
                            }
                        }

                        var pickupDragActive by remember { mutableStateOf(false) }
                        var destDragActive by remember { mutableStateOf(false) }

                        LaunchedEffect(pickupMarkerState.dragState) {
                            when (pickupMarkerState.dragState) {
                                com.google.maps.android.compose.DragState.START,
                                com.google.maps.android.compose.DragState.DRAG -> {
                                    pickupDragActive = true
                                }
                                com.google.maps.android.compose.DragState.END -> {
                                    if (pickupDragActive) {
                                        pickupDragActive = false
                                        val pos = pickupMarkerState.position
                                        viewModel.setPinMode(MapPinMode.PICKUP)
                                        viewModel.selectMapPin(pos.latitude, pos.longitude)
                                    }
                                }
                            }
                        }

                        LaunchedEffect(destMarkerState.dragState) {
                            when (destMarkerState.dragState) {
                                com.google.maps.android.compose.DragState.START,
                                com.google.maps.android.compose.DragState.DRAG -> {
                                    destDragActive = true
                                }
                                com.google.maps.android.compose.DragState.END -> {
                                    if (destDragActive) {
                                        destDragActive = false
                                        val pos = destMarkerState.position
                                        viewModel.setPinMode(MapPinMode.DESTINATION)
                                        viewModel.selectMapPin(pos.latitude, pos.longitude)
                                    }
                                }
                            }
                        }

                        GoogleMap(
                            modifier = Modifier.fillMaxSize(),
                            cameraPositionState = cameraPositionState,
                            properties = MapProperties(isMyLocationEnabled = hasLocationPermission),
                            uiSettings = MapUiSettings(myLocationButtonEnabled = hasLocationPermission),
                            onMapClick = { latLng ->
                                viewModel.selectMapPin(latLng.latitude, latLng.longitude)
                            },
                            onMapLongClick = { latLng ->
                                viewModel.setPinMode(MapPinMode.DESTINATION)
                                viewModel.selectMapPin(latLng.latitude, latLng.longitude)
                            }
                        ) {
                            if (uiState.pickupLat != null && uiState.pickupLng != null) {
                                Marker(
                                    state = pickupMarkerState,
                                    title = "Pickup",
                                    snippet = uiState.pickupAddress,
                                    draggable = true,
                                    icon = BitmapDescriptorFactory.defaultMarker(BitmapDescriptorFactory.HUE_GREEN)
                                )
                            }
                            if (uiState.destinationLat != null && uiState.destinationLng != null) {
                                Marker(
                                    state = destMarkerState,
                                    title = "Destination",
                                    snippet = uiState.destinationAddress,
                                    draggable = true,
                                    icon = BitmapDescriptorFactory.defaultMarker(BitmapDescriptorFactory.HUE_RED)
                                )
                            }
                            if (uiState.pickupLat != null && uiState.pickupLng != null &&
                                uiState.destinationLat != null && uiState.destinationLng != null
                            ) {
                                Polyline(
                                    points = listOf(
                                        LatLng(uiState.pickupLat!!, uiState.pickupLng!!),
                                        LatLng(uiState.destinationLat!!, uiState.destinationLng!!)
                                    ),
                                    color = NepalCrimson,
                                    width = 10f,
                                    geodesic = true
                                )
                            }
                        }

                        Row(
                            modifier = Modifier
                                .align(Alignment.TopStart)
                                .padding(10.dp),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            FilterChip(
                                selected = uiState.activePinMode == MapPinMode.PICKUP,
                                onClick = { viewModel.setPinMode(MapPinMode.PICKUP) },
                                label = { Text("Tap Map: Pickup") }
                            )
                            FilterChip(
                                selected = uiState.activePinMode == MapPinMode.DESTINATION,
                                onClick = { viewModel.setPinMode(MapPinMode.DESTINATION) },
                                label = { Text("Tap Map: Drop") }
                            )
                        }
                    }
                }
            } else {
                Card(
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant),
                    shape = RoundedCornerShape(14.dp)
                ) {
                    Column(modifier = Modifier.padding(14.dp)) {
                        Text("Map Configuration Required", style = MaterialTheme.typography.titleMedium)
                        Spacer(modifier = Modifier.height(4.dp))
                        Text(
                            "Add MAPS_API_KEY in android/local.properties to enable interactive Google Maps pin-dropping and route polylines across Nepal. You can enter pickup and destination coordinates manually or use GPS below.",
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
            }

            // Location Form (supports all streets, roads, chowks & municipalities in Nepal via Places SDK NP)
            Card(
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                shape = RoundedCornerShape(16.dp)
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    OutlinedTextField(
                        value = uiState.pickupAddress,
                        onValueChange = viewModel::updatePickupAddress,
                        label = { Text("Search pickup street, road, chowk, or city") },
                        leadingIcon = { Icon(Icons.Rounded.Search, contentDescription = "Search pickup") },
                        trailingIcon = {
                            if (uiState.pickupAddress.isNotEmpty()) {
                                IconButton(onClick = { viewModel.updatePickupAddress("") }) {
                                    Icon(Icons.Rounded.Close, contentDescription = "Clear pickup")
                                }
                            }
                        },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )

                    Row(
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        OutlinedButton(
                            onClick = {
                                if (hasLocationPermission) {
                                    viewModel.fetchCurrentGpsForPickup()
                                } else {
                                    locationPermissionLauncher.launch(
                                        arrayOf(
                                            Manifest.permission.ACCESS_FINE_LOCATION,
                                            Manifest.permission.ACCESS_COARSE_LOCATION
                                        )
                                    )
                                }
                            },
                            modifier = Modifier.weight(1f)
                        ) {
                            Icon(Icons.Rounded.MyLocation, contentDescription = null)
                            Spacer(modifier = Modifier.width(6.dp))
                            Text(
                                if (uiState.isLocating) "Reading GPS..." else stringResource(R.string.use_current_location)
                            )
                        }

                        FilterChip(
                            selected = uiState.isLiveTrackingPickup,
                            onClick = {
                                if (hasLocationPermission) {
                                    viewModel.toggleLivePickupTracking()
                                } else {
                                    locationPermissionLauncher.launch(
                                        arrayOf(
                                            Manifest.permission.ACCESS_FINE_LOCATION,
                                            Manifest.permission.ACCESS_COARSE_LOCATION
                                        )
                                    )
                                }
                            },
                            label = {
                                Text(if (uiState.isLiveTrackingPickup) "Live GPS: ON" else "Live GPS: OFF")
                            }
                        )
                    }

                    OutlinedTextField(
                        value = uiState.destinationAddress,
                        onValueChange = viewModel::updateDestinationAddress,
                        label = { Text("Search destination street, chowk, or city") },
                        leadingIcon = { Icon(Icons.Rounded.Search, contentDescription = "Search destination") },
                        trailingIcon = {
                            if (uiState.destinationAddress.isNotEmpty()) {
                                IconButton(onClick = { viewModel.updateDestinationAddress("") }) {
                                    Icon(Icons.Rounded.Close, contentDescription = "Clear destination")
                                }
                            }
                        },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )

                    if (uiState.placePredictions.isNotEmpty()) {
                        Card(
                            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant),
                            shape = RoundedCornerShape(12.dp)
                        ) {
                            Column {
                                uiState.placePredictions.take(5).forEachIndexed { idx, pred ->
                                    Column(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .clickable { viewModel.selectNepalPrediction(pred) }
                                            .padding(horizontal = 12.dp, vertical = 10.dp)
                                    ) {
                                        Text(pred.primaryText, style = MaterialTheme.typography.bodyLarge, fontWeight = FontWeight.Medium)
                                        Text(pred.secondaryText, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    }
                                    if (idx < uiState.placePredictions.take(5).lastIndex) HorizontalDivider()
                                }
                            }
                        }
                    }

                    // Coordinate summary / manual entry fallback when Maps isn't configured
                    if (!isMapsConfigured) {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedTextField(
                                value = uiState.pickupLat?.toString() ?: "",
                                onValueChange = { v ->
                                    v.toDoubleOrNull()?.let { lat ->
                                        viewModel.updateManualCoordinates(lat, uiState.pickupLng ?: 0.0, true)
                                    }
                                },
                                label = { Text("Pickup Lat") },
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                                modifier = Modifier.weight(1f)
                            )
                            OutlinedTextField(
                                value = uiState.pickupLng?.toString() ?: "",
                                onValueChange = { v ->
                                    v.toDoubleOrNull()?.let { lng ->
                                        viewModel.updateManualCoordinates(uiState.pickupLat ?: 0.0, lng, true)
                                    }
                                },
                                label = { Text("Pickup Lng") },
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                                modifier = Modifier.weight(1f)
                            )
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedTextField(
                                value = uiState.destinationLat?.toString() ?: "",
                                onValueChange = { v ->
                                    v.toDoubleOrNull()?.let { lat ->
                                        viewModel.updateManualCoordinates(lat, uiState.destinationLng ?: 0.0, false)
                                    }
                                },
                                label = { Text("Dest Lat") },
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                                modifier = Modifier.weight(1f)
                            )
                            OutlinedTextField(
                                value = uiState.destinationLng?.toString() ?: "",
                                onValueChange = { v ->
                                    v.toDoubleOrNull()?.let { lng ->
                                        viewModel.updateManualCoordinates(uiState.destinationLat ?: 0.0, lng, false)
                                    }
                                },
                                label = { Text("Dest Lng") },
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                                modifier = Modifier.weight(1f)
                            )
                        }
                    }
                }
            }

            // Vehicle Category, NPR Fare Offer, & Notes
            Card(
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                shape = RoundedCornerShape(16.dp)
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Text("Vehicle Category", style = MaterialTheme.typography.titleMedium)
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                        FilterChip(
                            selected = uiState.vehicleType == VehicleType.BIKE,
                            onClick = { viewModel.updateVehicleType(VehicleType.BIKE) },
                            leadingIcon = { Icon(Icons.Rounded.DirectionsBike, contentDescription = null) },
                            label = { Text(stringResource(R.string.bike_label)) },
                            modifier = Modifier.weight(1f)
                        )
                        FilterChip(
                            selected = uiState.vehicleType == VehicleType.CAR,
                            onClick = { viewModel.updateVehicleType(VehicleType.CAR) },
                            leadingIcon = { Icon(Icons.Rounded.DirectionsCar, contentDescription = null) },
                            label = { Text(stringResource(R.string.car_label)) },
                            modifier = Modifier.weight(1f)
                        )
                    }

                    val estimate = uiState.fareEstimate
                    if (estimate != null) {
                        val suggestedNpr = estimate.fareFor(uiState.vehicleType)
                        Text(
                            text = "${estimate.distanceKm} km · ~${estimate.estimatedMinutes} min · Suggested ${uiState.vehicleType.firestoreValue.uppercase()}: ${formatNpr(suggestedNpr.toDouble())}",
                            style = MaterialTheme.typography.bodyMedium,
                            color = ForestSuccess,
                            fontWeight = FontWeight.Medium
                        )
                    }

                    OutlinedTextField(
                        value = uiState.fareOfferNPR,
                        onValueChange = viewModel::updateFareOffer,
                        label = { Text("Fare Offer (NPR)") },
                        prefix = { Text("NPR ") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )

                    OutlinedTextField(
                        value = uiState.customerNote,
                        onValueChange = viewModel::updateNote,
                        label = { Text("Landmark or pickup note (optional)") },
                        maxLines = 2,
                        modifier = Modifier.fillMaxWidth()
                    )

                    if (!uiState.errorMessage.isNullOrBlank()) {
                        Text(
                            text = uiState.errorMessage!!,
                            color = MaterialTheme.colorScheme.error,
                            style = MaterialTheme.typography.bodyMedium
                        )
                    }

                    Button(
                        onClick = { viewModel.submitRideRequest(customerId, onRideCreated) },
                        enabled = !uiState.isSubmittingRide,
                        modifier = Modifier.fillMaxWidth().height(54.dp),
                        shape = RoundedCornerShape(14.dp)
                    ) {
                        if (uiState.isSubmittingRide) {
                            CircularProgressIndicator(color = Color.White, strokeWidth = 2.dp)
                        } else {
                            val offerAmt = uiState.fareOfferNPR.toDoubleOrNull()
                            Text("${stringResource(R.string.find_a_ride)} (${formatNpr(offerAmt)})")
                        }
                    }
                }
            }

            // Recent Destinations loaded from Firestore ride history
            if (recentRides.isNotEmpty()) {
                Card(
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                    shape = RoundedCornerShape(16.dp)
                ) {
                    Column(modifier = Modifier.padding(16.dp)) {
                        Text("Recent Destinations", style = MaterialTheme.typography.titleMedium)
                        Spacer(modifier = Modifier.height(8.dp))
                        recentRides
                            .distinctBy { it.destinationAddress }
                            .take(3)
                            .forEach { ride ->
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clickable {
                                            viewModel.applyRecentDestination(
                                                ride.destinationAddress,
                                                ride.destinationLat,
                                                ride.destinationLng
                                            )
                                        }
                                        .padding(vertical = 8.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Text(
                                        ride.destinationAddress,
                                        style = MaterialTheme.typography.bodyMedium,
                                        modifier = Modifier.weight(1f)
                                    )
                                    Text("Use", color = ForestSuccess, style = MaterialTheme.typography.labelLarge)
                                }
                            }
                    }
                }
            }
        }
    }
}

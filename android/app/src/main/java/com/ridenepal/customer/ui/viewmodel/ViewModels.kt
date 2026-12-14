package com.ridenepal.customer.ui.viewmodel

import android.util.Patterns
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.ridenepal.customer.data.model.DriverInfo
import com.ridenepal.customer.data.model.RideRequest
import com.ridenepal.customer.data.model.RideStatus
import com.ridenepal.customer.data.model.UserProfile
import com.ridenepal.customer.data.model.VehicleType
import com.ridenepal.customer.data.repository.AuthRepository
import com.ridenepal.customer.data.repository.RideRepository
import com.ridenepal.customer.security.RideCryptoManager
import com.ridenepal.customer.service.LocationService
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class AuthUiState(
    val isLoading: Boolean = false,
    val errorMessage: String? = null,
    val resetMessage: String? = null
)

class AuthViewModel(private val authRepository: AuthRepository) : ViewModel() {

    val authUser = authRepository.observeAuthUser()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), authRepository.currentUser())

    private val _uiState = MutableStateFlow(AuthUiState())
    val uiState: StateFlow<AuthUiState> = _uiState.asStateFlow()

    fun clearMessages() {
        _uiState.update { it.copy(errorMessage = null, resetMessage = null) }
    }

    fun login(email: String, password: String) {
        if (!Patterns.EMAIL_ADDRESS.matcher(email.trim()).matches()) {
            _uiState.update { it.copy(errorMessage = "Enter a valid email address.") }
            return
        }
        if (password.length < 6) {
            _uiState.update { it.copy(errorMessage = "Password must be at least 6 characters.") }
            return
        }

        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, errorMessage = null) }
            authRepository.login(email, password)
                .onFailure { err ->
                    _uiState.update { it.copy(errorMessage = err.localizedMessage ?: "Login failed.") }
                }
            _uiState.update { it.copy(isLoading = false) }
        }
    }

    fun register(name: String, email: String, phone: String, password: String) {
        if (name.trim().length < 2) {
            _uiState.update { it.copy(errorMessage = "Enter your full name.") }
            return
        }
        if (!Patterns.EMAIL_ADDRESS.matcher(email.trim()).matches()) {
            _uiState.update { it.copy(errorMessage = "Enter a valid email address.") }
            return
        }
        if (phone.trim().length < 7) {
            _uiState.update { it.copy(errorMessage = "Enter a valid Nepal phone number (e.g., +977 98...).") }
            return
        }
        if (password.length < 6) {
            _uiState.update { it.copy(errorMessage = "Password must be at least 6 characters.") }
            return
        }

        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, errorMessage = null) }
            authRepository.register(name, email, phone, password)
                .onFailure { err ->
                    _uiState.update { it.copy(errorMessage = err.localizedMessage ?: "Registration failed.") }
                }
            _uiState.update { it.copy(isLoading = false) }
        }
    }

    fun sendPasswordReset(email: String) {
        if (!Patterns.EMAIL_ADDRESS.matcher(email.trim()).matches()) {
            _uiState.update { it.copy(errorMessage = "Enter the email address for your account.") }
            return
        }

        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, errorMessage = null, resetMessage = null) }
            authRepository.sendPasswordReset(email)
                .onSuccess {
                    _uiState.update {
                        it.copy(resetMessage = "Password reset link sent to ${email.trim()}.")
                    }
                }
                .onFailure { err ->
                    _uiState.update { it.copy(errorMessage = err.localizedMessage ?: "Could not send reset email.") }
                }
            _uiState.update { it.copy(isLoading = false) }
        }
    }

    fun setError(message: String) {
        _uiState.update { it.copy(errorMessage = message) }
    }

    fun signInWithGoogleIdToken(idToken: String) {
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, errorMessage = null) }
            authRepository.signInWithGoogleIdToken(idToken)
                .onFailure { err ->
                    _uiState.update { it.copy(errorMessage = err.localizedMessage ?: "Google Sign-In failed.") }
                }
            _uiState.update { it.copy(isLoading = false) }
        }
    }

    fun logout() {
        authRepository.logout()
    }
}

enum class MapPinMode { PICKUP, DESTINATION }

data class HomeUiState(
    val pickupAddress: String = "",
    val pickupLat: Double? = null,
    val pickupLng: Double? = null,
    val destinationAddress: String = "",
    val destinationLat: Double? = null,
    val destinationLng: Double? = null,
    val activePinMode: MapPinMode = MapPinMode.PICKUP,
    val vehicleType: VehicleType = VehicleType.BIKE,
    val fareOfferNPR: String = "150",
    val fareEstimate: com.ridenepal.customer.data.model.FareEstimate? = null,
    val customerNote: String = "",
    val isLocating: Boolean = false,
    val isLiveTrackingPickup: Boolean = false,
    val isSubmittingRide: Boolean = false,
    val isSearchingPlaces: Boolean = false,
    val placePredictions: List<com.ridenepal.customer.service.NepalPlacePrediction> = emptyList(),
    val errorMessage: String? = null
)

class HomeViewModel(
    private val rideRepository: RideRepository,
    private val locationService: LocationService,
    private val placesService: com.ridenepal.customer.service.NepalPlacesService
) : ViewModel() {

    private val _uiState = MutableStateFlow(HomeUiState())
    val uiState: StateFlow<HomeUiState> = _uiState.asStateFlow()
    private var liveLocationJob: Job? = null

    private fun recomputeFare(state: HomeUiState): HomeUiState {
        val pLat = state.pickupLat
        val pLng = state.pickupLng
        val dLat = state.destinationLat
        val dLng = state.destinationLng
        if (pLat == null || pLng == null || dLat == null || dLng == null) {
            return state.copy(fareEstimate = null)
        }
        val estimate = com.ridenepal.customer.data.model.FareEstimator.estimate(pLat, pLng, dLat, dLng)
        val suggested = estimate.fareFor(state.vehicleType).toString()
        return state.copy(fareEstimate = estimate, fareOfferNPR = suggested)
    }

    fun setPinMode(mode: MapPinMode) {
        _uiState.update { it.copy(activePinMode = mode, placePredictions = emptyList()) }
    }

    fun updatePickupAddress(value: String) {
        _uiState.update { it.copy(pickupAddress = value, activePinMode = MapPinMode.PICKUP, errorMessage = null) }
        searchNepalLocations(value)
    }

    fun updateDestinationAddress(value: String) {
        _uiState.update { it.copy(destinationAddress = value, activePinMode = MapPinMode.DESTINATION, errorMessage = null) }
        searchNepalLocations(value)
    }

    private fun searchNepalLocations(query: String) {
        if (query.trim().length < 2) {
            _uiState.update { it.copy(placePredictions = emptyList(), isSearchingPlaces = false) }
            return
        }
        viewModelScope.launch {
            _uiState.update { it.copy(isSearchingPlaces = true) }
            placesService.searchNepalPlaces(query)
                .onSuccess { list ->
                    _uiState.update { it.copy(placePredictions = list, isSearchingPlaces = false) }
                }
                .onFailure {
                    _uiState.update { it.copy(placePredictions = emptyList(), isSearchingPlaces = false) }
                }
        }
    }

    fun selectNepalPrediction(prediction: com.ridenepal.customer.service.NepalPlacePrediction) {
        val targetMode = _uiState.value.activePinMode
        viewModelScope.launch {
            _uiState.update { it.copy(isSearchingPlaces = true, placePredictions = emptyList()) }
            placesService.fetchPlaceCoordinates(prediction.placeId)
                .onSuccess { resolved ->
                    _uiState.update { state ->
                        val next = if (targetMode == MapPinMode.PICKUP) {
                            state.copy(
                                pickupAddress = resolved.address,
                                pickupLat = resolved.latitude,
                                pickupLng = resolved.longitude,
                                activePinMode = MapPinMode.DESTINATION,
                                isSearchingPlaces = false,
                                errorMessage = null
                            )
                        } else {
                            state.copy(
                                destinationAddress = resolved.address,
                                destinationLat = resolved.latitude,
                                destinationLng = resolved.longitude,
                                isSearchingPlaces = false,
                                errorMessage = null
                            )
                        }
                        recomputeFare(next)
                    }
                }
                .onFailure { err ->
                    _uiState.update {
                        it.copy(
                            isSearchingPlaces = false,
                            errorMessage = err.localizedMessage ?: "Failed to load Nepal place coordinates."
                        )
                    }
                }
        }
    }

    fun updateManualCoordinates(lat: Double, lng: Double, isPickup: Boolean) {
        _uiState.update { state ->
            val next = if (isPickup) state.copy(pickupLat = lat, pickupLng = lng)
            else state.copy(destinationLat = lat, destinationLng = lng)
            recomputeFare(next)
        }
    }

    fun updateVehicleType(type: VehicleType) {
        _uiState.update { state -> recomputeFare(state.copy(vehicleType = type)) }
    }

    fun updateFareOffer(value: String) {
        val filtered = value.filter { it.isDigit() || it == '.' }
        _uiState.update { it.copy(fareOfferNPR = filtered, errorMessage = null) }
    }

    fun updateNote(value: String) {
        _uiState.update { it.copy(customerNote = value.take(500)) }
    }

    fun selectMapPin(lat: Double, lng: Double) {
        viewModelScope.launch {
            val resolved = locationService.reverseGeocode(lat, lng)
            val mode = _uiState.value.activePinMode
            _uiState.update { state ->
                val next = if (mode == MapPinMode.PICKUP) {
                    state.copy(
                        pickupLat = lat,
                        pickupLng = lng,
                        pickupAddress = resolved,
                        activePinMode = MapPinMode.DESTINATION,
                        errorMessage = null
                    )
                } else {
                    state.copy(
                        destinationLat = lat,
                        destinationLng = lng,
                        destinationAddress = resolved,
                        errorMessage = null
                    )
                }
                recomputeFare(next)
            }
        }
    }

    fun applyRecentDestination(label: String, lat: Double, lng: Double) {
        _uiState.update { state ->
            recomputeFare(
                state.copy(
                    destinationAddress = label,
                    destinationLat = lat,
                    destinationLng = lng,
                    errorMessage = null
                )
            )
        }
    }

    fun fetchCurrentGpsForPickup() {
        if (_uiState.value.isLocating) return
        viewModelScope.launch {
            _uiState.update { it.copy(isLocating = true, errorMessage = null) }
            locationService.getCurrentGpsLocation()
                .onSuccess { coords ->
                    _uiState.update { state ->
                        recomputeFare(
                            state.copy(
                                pickupLat = coords.latitude,
                                pickupLng = coords.longitude,
                                pickupAddress = coords.resolvedAddress,
                                isLocating = false
                            )
                        )
                    }
                }
                .onFailure { err ->
                    _uiState.update {
                        it.copy(
                            isLocating = false,
                            errorMessage = err.localizedMessage ?: "Unable to read GPS location."
                        )
                    }
                }
        }
    }

    fun toggleLivePickupTracking() {
        if (_uiState.value.isLiveTrackingPickup) {
            liveLocationJob?.cancel()
            liveLocationJob = null
            _uiState.update { it.copy(isLiveTrackingPickup = false) }
            return
        }

        _uiState.update { it.copy(isLiveTrackingPickup = true, errorMessage = null) }
        liveLocationJob = viewModelScope.launch {
            locationService.observeLiveGpsLocation(intervalMs = 5_000L)
                .catch { err ->
                    _uiState.update {
                        it.copy(
                            isLiveTrackingPickup = false,
                            errorMessage = err.localizedMessage ?: "Live GPS tracking stopped."
                        )
                    }
                }
                .collect { coords ->
                    _uiState.update { state ->
                        recomputeFare(
                            state.copy(
                                pickupLat = coords.latitude,
                                pickupLng = coords.longitude,
                                pickupAddress = coords.resolvedAddress
                            )
                        )
                    }
                }
        }
    }

    override fun onCleared() {
        liveLocationJob?.cancel()
        super.onCleared()
    }

    fun submitRideRequest(customerId: String, onRideCreated: (String) -> Unit) {
        val state = _uiState.value
        if (state.isSubmittingRide) return // Prevent duplicate requests from repeated taps

        val offer = state.fareOfferNPR.toDoubleOrNull()
        when {
            state.pickupAddress.isBlank() || state.pickupLat == null || state.pickupLng == null -> {
                _uiState.update { it.copy(errorMessage = "Select a pickup location using GPS or tap the map.") }
                return
            }
            state.destinationAddress.isBlank() || state.destinationLat == null || state.destinationLng == null -> {
                _uiState.update { it.copy(errorMessage = "Select a destination by dropping a map pin or choosing a landmark.") }
                return
            }
            offer == null || offer <= 0.0 -> {
                _uiState.update { it.copy(errorMessage = "Enter a valid fare offer in NPR.") }
                return
            }
        }

        viewModelScope.launch {
            _uiState.update { it.copy(isSubmittingRide = true, errorMessage = null) }
            rideRepository.requestRide(
                customerId = customerId,
                pickupAddress = state.pickupAddress,
                pickupLat = state.pickupLat!!,
                pickupLng = state.pickupLng!!,
                destinationAddress = state.destinationAddress,
                destinationLat = state.destinationLat!!,
                destinationLng = state.destinationLng!!,
                vehicleType = state.vehicleType,
                customerOfferNPR = offer!!,
                customerNote = state.customerNote
            ).onSuccess { rideId ->
                _uiState.update { it.copy(isSubmittingRide = false) }
                onRideCreated(rideId)
            }.onFailure { err ->
                _uiState.update {
                    it.copy(
                        isSubmittingRide = false,
                        errorMessage = err.localizedMessage ?: "Network error submitting ride request."
                    )
                }
            }
        }
    }
}

data class RideTrackingUiState(
    val ride: RideRequest? = null,
    val driver: DriverInfo? = null,
    val driverDistanceKm: Double? = null,
    val driverEtaMinutes: Int? = null,
    val encryptedNoteDraft: String = "",
    val isLoading: Boolean = true,
    val isCancelling: Boolean = false,
    val isSendingEncryptedNote: Boolean = false,
    val decryptedNotePreview: String? = null,
    val errorMessage: String? = null
)

@OptIn(ExperimentalCoroutinesApi::class)
class RideTrackingViewModel(
    private val rideRepository: RideRepository,
    private val cryptoManager: RideCryptoManager
) : ViewModel() {

    private val activeRideId = MutableStateFlow<String?>(null)
    private val _uiState = MutableStateFlow(RideTrackingUiState())
    val uiState: StateFlow<RideTrackingUiState> = _uiState.asStateFlow()

    init {
        viewModelScope.launch {
            activeRideId.flatMapLatest { id ->
                if (id.isNullOrBlank()) flowOf(null) else rideRepository.observeRide(id)
            }.catch { err ->
                _uiState.update { it.copy(isLoading = false, errorMessage = err.localizedMessage) }
            }.collect { ride ->
                _uiState.update { it.copy(ride = ride, isLoading = false) }
            }
        }

        viewModelScope.launch {
            activeRideId.flatMapLatest { id ->
                if (id.isNullOrBlank()) flowOf(null) else rideRepository.observeRide(id)
            }.flatMapLatest { ride ->
                val driverId = ride?.driverId
                if (driverId.isNullOrBlank()) flowOf(null) else rideRepository.observeDriver(driverId)
            }.catch { err ->
                _uiState.update { it.copy(errorMessage = err.localizedMessage) }
            }.collect { driver ->
                _uiState.update { state ->
                    val ride = state.ride
                    val decrypted = if (
                        ride != null &&
                        !ride.encryptedNotePayload.isNullOrBlank() &&
                        !driver?.e2eePublicKey.isNullOrBlank()
                    ) {
                        runCatching {
                            cryptoManager.decryptFromPeer(
                                payloadJson = ride.encryptedNotePayload,
                                peerPublicKeyBase64 = driver!!.e2eePublicKey!!,
                                rideId = ride.rideId
                            )
                        }.getOrNull()
                    } else null

                    val driverDistAndEta = if (
                        ride != null &&
                        driver?.currentLat != null &&
                        driver.currentLng != null
                    ) {
                        val targetLat = if (ride.status == RideStatus.IN_PROGRESS.firestoreValue) ride.destinationLat else ride.pickupLat
                        val targetLng = if (ride.status == RideStatus.IN_PROGRESS.firestoreValue) ride.destinationLng else ride.pickupLng
                        com.ridenepal.customer.data.model.FareEstimator.estimate(
                            driver.currentLat,
                            driver.currentLng,
                            targetLat,
                            targetLng
                        )
                    } else null

                    state.copy(
                        driver = driver,
                        driverDistanceKm = driverDistAndEta?.distanceKm,
                        driverEtaMinutes = driverDistAndEta?.estimatedMinutes,
                        decryptedNotePreview = decrypted
                    )
                }
            }
        }
    }

    fun bindRide(rideId: String) {
        if (activeRideId.value != rideId) {
            _uiState.update { it.copy(isLoading = true, errorMessage = null) }
            activeRideId.value = rideId
        }
    }

    fun updateEncryptedNoteDraft(text: String) {
        _uiState.update { it.copy(encryptedNoteDraft = text.take(400)) }
    }

    fun sendEndToEndEncryptedNote() {
        val state = _uiState.value
        val ride = state.ride ?: return
        val driverPubKey = state.driver?.e2eePublicKey
        if (driverPubKey.isNullOrBlank()) {
            _uiState.update { it.copy(errorMessage = "Driver E2EE public key is not available yet.") }
            return
        }
        if (state.encryptedNoteDraft.isBlank() || state.isSendingEncryptedNote) return

        viewModelScope.launch {
            _uiState.update { it.copy(isSendingEncryptedNote = true, errorMessage = null) }
            val cipherPayload = cryptoManager.encryptForPeer(
                plaintext = state.encryptedNoteDraft.trim(),
                peerPublicKeyBase64 = driverPubKey,
                rideId = ride.rideId
            )
            rideRepository.attachEncryptedNote(ride.rideId, cipherPayload)
                .onSuccess {
                    _uiState.update { it.copy(encryptedNoteDraft = "", isSendingEncryptedNote = false) }
                }
                .onFailure { err ->
                    _uiState.update {
                        it.copy(
                            isSendingEncryptedNote = false,
                            errorMessage = err.localizedMessage ?: "Failed to send encrypted note."
                        )
                    }
                }
        }
    }

    fun cancelRide() {
        val ride = _uiState.value.ride ?: return
        val status = RideStatus.fromFirestore(ride.status)
        if (!status.canCustomerCancel || _uiState.value.isCancelling) return

        viewModelScope.launch {
            _uiState.update { it.copy(isCancelling = true, errorMessage = null) }
            rideRepository.cancelRide(ride.rideId)
                .onFailure { err ->
                    _uiState.update { it.copy(errorMessage = err.localizedMessage ?: "Could not cancel ride.") }
                }
            _uiState.update { it.copy(isCancelling = false) }
        }
    }
}

class HistoryViewModel(private val rideRepository: RideRepository) : ViewModel() {
    fun observeHistory(customerId: String): Flow<List<RideRequest>> =
        rideRepository.observeHistory(customerId)
}

class ProfileViewModel(private val authRepository: AuthRepository) : ViewModel() {
    fun observeProfile(uid: String): Flow<UserProfile?> = authRepository.observeProfile(uid)

    suspend fun saveProfile(uid: String, name: String, phone: String): Result<Unit> =
        authRepository.updateProfile(uid, name, phone)
}

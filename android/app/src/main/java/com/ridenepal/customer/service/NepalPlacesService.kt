package com.ridenepal.customer.service

import android.content.Context
import android.content.pm.PackageManager
import com.google.android.libraries.places.api.Places
import com.google.android.libraries.places.api.model.AutocompleteSessionToken
import com.google.android.libraries.places.api.model.Place
import com.google.android.libraries.places.api.net.FetchPlaceRequest
import com.google.android.libraries.places.api.net.FindAutocompletePredictionsRequest
import com.google.android.libraries.places.api.net.PlacesClient
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext

data class NepalPlacePrediction(
    val placeId: String,
    val primaryText: String,
    val secondaryText: String,
    val fullText: String
)

data class NepalResolvedPlace(
    val placeId: String,
    val address: String,
    val latitude: Double,
    val longitude: Double
)

/**
 * Searches streets, roads, chowks, toles, wards, and municipalities across all of Nepal
 * using the official Google Places SDK for Android restricted to country code "NP".
 */
class NepalPlacesService(private val context: Context) {

    private var sessionToken: AutocompleteSessionToken = AutocompleteSessionToken.newInstance()

    private fun getPlacesClient(): PlacesClient? {
        val appInfo = context.packageManager.getApplicationInfo(
            context.packageName,
            PackageManager.GET_META_DATA
        )
        val apiKey = appInfo.metaData?.getString("com.google.android.geo.API_KEY").orEmpty()
        if (apiKey.isBlank() || apiKey.contains("YOUR_GOOGLE_MAPS") || apiKey.contains("\${")) {
            return null
        }
        if (!Places.isInitialized()) {
            Places.initializeWithNewPlacesApiEnabled(context.applicationContext, apiKey)
            Places.addInternalUsageAttributionId("gmp_mcp_codeassist_v1_aistudio")
        }
        return Places.createClient(context)
    }

    suspend fun searchNepalPlaces(query: String): Result<List<NepalPlacePrediction>> =
        withContext(Dispatchers.IO) {
            runCatching {
                val trimmed = query.trim()
                if (trimmed.length < 2) return@runCatching emptyList()
                val client = getPlacesClient()
                    ?: error("Google Maps/Places API key not configured in local.properties.")

                val request = FindAutocompletePredictionsRequest.builder()
                    .setCountries(listOf("NP"))
                    .setSessionToken(sessionToken)
                    .setQuery(trimmed)
                    .build()

                val response = client.findAutocompletePredictions(request).await()
                response.autocompletePredictions.map { pred ->
                    NepalPlacePrediction(
                        placeId = pred.placeId,
                        primaryText = pred.getPrimaryText(null).toString(),
                        secondaryText = pred.getSecondaryText(null).toString(),
                        fullText = pred.getFullText(null).toString()
                    )
                }
            }
        }

    suspend fun fetchPlaceCoordinates(placeId: String): Result<NepalResolvedPlace> =
        withContext(Dispatchers.IO) {
            runCatching {
                val client = getPlacesClient()
                    ?: error("Google Maps/Places API key not configured in local.properties.")

                val fields = listOf(
                    Place.Field.ID,
                    Place.Field.DISPLAY_NAME,
                    Place.Field.FORMATTED_ADDRESS,
                    Place.Field.LOCATION
                )
                val request = FetchPlaceRequest.builder(placeId, fields)
                    .setSessionToken(sessionToken)
                    .build()

                val response = client.fetchPlace(request).await()
                val place = response.place
                val loc = place.location ?: error("Coordinates unavailable for selected place.")

                // Rotate session token after completing a Place Details fetch
                sessionToken = AutocompleteSessionToken.newInstance()

                NepalResolvedPlace(
                    placeId = place.id ?: placeId,
                    address = place.formattedAddress ?: place.displayName ?: "Selected Nepal Location",
                    latitude = loc.latitude,
                    longitude = loc.longitude
                )
            }
        }
}

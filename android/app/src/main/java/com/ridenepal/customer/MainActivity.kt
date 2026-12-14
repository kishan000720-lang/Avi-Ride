package com.ridenepal.customer

import android.Manifest
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import com.ridenepal.customer.data.remote.FirebaseAuthService
import com.ridenepal.customer.data.remote.FirestoreRideService
import com.ridenepal.customer.data.repository.AuthRepository
import com.ridenepal.customer.data.repository.RideRepository
import com.ridenepal.customer.security.RideCryptoManager
import com.ridenepal.customer.service.LocationService
import com.ridenepal.customer.service.NepalPlacesService
import com.ridenepal.customer.ui.screen.ForgotPasswordScreen
import com.ridenepal.customer.ui.screen.HomeScreen
import com.ridenepal.customer.ui.screen.LoginScreen
import com.ridenepal.customer.ui.screen.OnboardingScreen
import com.ridenepal.customer.ui.screen.ProfileScreen
import com.ridenepal.customer.ui.screen.RegisterScreen
import com.ridenepal.customer.ui.screen.RideHistoryScreen
import com.ridenepal.customer.ui.screen.RideTrackingScreen
import com.ridenepal.customer.ui.screen.SplashScreen
import com.ridenepal.customer.ui.theme.RideNepalTheme
import com.ridenepal.customer.ui.viewmodel.AuthViewModel
import com.ridenepal.customer.ui.viewmodel.HistoryViewModel
import com.ridenepal.customer.ui.viewmodel.HomeViewModel
import com.ridenepal.customer.ui.viewmodel.ProfileViewModel
import com.ridenepal.customer.ui.viewmodel.RideTrackingViewModel
import com.ridenepal.customer.util.LocaleHelper

class MainActivity : ComponentActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        LocaleHelper.applySavedLocale(this)
        super.onCreate(savedInstanceState)

        val deepLinkRideId = intent?.getStringExtra("rideId")

        setContent {
            RideNepalTheme {
                val navController = rememberNavController()

                // Manual dependency graph (clean and beginner-friendly without Hilt boilerplate)
                val cryptoManager = remember { RideCryptoManager(applicationContext) }
                val authRepository = remember {
                    AuthRepository(FirebaseAuthService(cryptoManager = cryptoManager))
                }
                val rideRepository = remember { RideRepository(FirestoreRideService()) }
                val locationService = remember { LocationService(applicationContext) }
                val placesService = remember { NepalPlacesService(applicationContext) }

                val authViewModel = remember { AuthViewModel(authRepository) }
                val homeViewModel = remember { HomeViewModel(rideRepository, locationService, placesService) }
                val trackingViewModel = remember { RideTrackingViewModel(rideRepository, cryptoManager) }
                val historyViewModel = remember { HistoryViewModel(rideRepository) }
                val profileViewModel = remember { ProfileViewModel(authRepository) }

                val authUser by authViewModel.authUser.collectAsState()

                // Request Android 13+ notification permission so FCM ride status alerts display
                val notificationPermissionLauncher = rememberLauncherForActivityResult(
                    contract = ActivityResultContracts.RequestPermission()
                ) {}

                LaunchedEffect(authUser) {
                    if (authUser != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                        notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                    }
                }

                NavHost(navController = navController, startDestination = "splash") {
                    composable("splash") {
                        SplashScreen(
                            onFinished = {
                                val next = when {
                                    authUser != null && !deepLinkRideId.isNullOrBlank() -> "tracking/$deepLinkRideId"
                                    authUser != null -> "home"
                                    else -> "onboarding"
                                }
                                navController.navigate(next) {
                                    popUpTo("splash") { inclusive = true }
                                }
                            }
                        )
                    }

                    composable("onboarding") {
                        OnboardingScreen(
                            onGetStarted = {
                                navController.navigate("login") {
                                    popUpTo("onboarding") { inclusive = true }
                                }
                            }
                        )
                    }

                    composable("login") {
                        LaunchedEffect(authUser) {
                            if (authUser != null) {
                                navController.navigate("home") {
                                    popUpTo("login") { inclusive = true }
                                }
                            }
                        }
                        LoginScreen(
                            viewModel = authViewModel,
                            onNavigateRegister = { navController.navigate("register") },
                            onNavigateForgot = { navController.navigate("forgot") }
                        )
                    }

                    composable("register") {
                        LaunchedEffect(authUser) {
                            if (authUser != null) {
                                navController.navigate("home") {
                                    popUpTo("login") { inclusive = true }
                                }
                            }
                        }
                        RegisterScreen(
                            viewModel = authViewModel,
                            onBackToLogin = { navController.popBackStack() }
                        )
                    }

                    composable("forgot") {
                        ForgotPasswordScreen(
                            viewModel = authViewModel,
                            onBack = { navController.popBackStack() }
                        )
                    }

                    composable("home") {
                        val user = authUser
                        if (user == null) {
                            LaunchedEffect(Unit) {
                                navController.navigate("login") { popUpTo("home") { inclusive = true } }
                            }
                        } else {
                            val history by historyViewModel.observeHistory(user.uid).collectAsState(initial = emptyList())
                            HomeScreen(
                                customerId = user.uid,
                                recentRides = history,
                                viewModel = homeViewModel,
                                onRideCreated = { rideId -> navController.navigate("tracking/$rideId") },
                                onOpenHistory = { navController.navigate("history") },
                                onOpenProfile = { navController.navigate("profile") }
                            )
                        }
                    }

                    composable(
                        route = "tracking/{rideId}",
                        arguments = listOf(navArgument("rideId") { type = NavType.StringType })
                    ) { backStackEntry ->
                        val rideId = backStackEntry.arguments?.getString("rideId").orEmpty()
                        RideTrackingScreen(
                            rideId = rideId,
                            viewModel = trackingViewModel,
                            onBackHome = { navController.popBackStack() }
                        )
                    }

                    composable("history") {
                        val user = authUser
                        if (user != null) {
                            val history by historyViewModel.observeHistory(user.uid).collectAsState(initial = emptyList())
                            RideHistoryScreen(
                                rides = history,
                                onSelectRide = { rideId -> navController.navigate("tracking/$rideId") },
                                onBack = { navController.popBackStack() }
                            )
                        }
                    }

                    composable("profile") {
                        val user = authUser
                        if (user != null) {
                            ProfileScreen(
                                uid = user.uid,
                                viewModel = profileViewModel,
                                onLogout = {
                                    authViewModel.logout()
                                    navController.navigate("login") {
                                        popUpTo("home") { inclusive = true }
                                    }
                                },
                                onBack = { navController.popBackStack() }
                            )
                        }
                    }
                }
            }
        }
    }
}

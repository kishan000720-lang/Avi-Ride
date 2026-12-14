import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import {
  Bike,
  Car,
  CheckCircle2,
  Clock,
  Compass,
  Lock,
  LogOut,
  MapPin,
  Minus,
  Navigation,
  Phone,
  Plus,
  Radio,
  Search,
  Share2,
  ShieldAlert,
  User,
  X,
} from 'lucide-react';
import {
  MapsProviderWrapper,
  NepalMapCanvas,
  NepalPlacesSearchInput,
  type LatLngPoint,
} from './NepalMapView';
import {
  OperationType,
  clearFirebaseConfig,
  handleFirestoreError,
  saveFirebaseConfig,
  type FirebaseClients,
  type FirebaseRuntimeConfig,
} from '../lib/firebaseClient';
import { estimateNepalFare, formatNPR, type VehicleType } from '../lib/fareEstimator';
import {
  decryptNoteFromPeer,
  encryptNoteForPeer,
  getOrCreateBrowserKeyPair,
  type EncryptedEnvelope,
} from '../lib/crypto';
import { NEPAL_LOCATIONS, type NepalLocationEntry } from '../lib/nepalLocations';
import { getAppStrings, type AppLang } from '../lib/i18n';

export type RiderSubView = 'ride' | 'tracking' | 'trips' | 'profile';
type AuthMode = 'login' | 'register' | 'forgot';

export interface RideDoc {
  rideId: string;
  customerId: string;
  driverId: string | null;
  pickupAddress: string;
  pickupLat: number;
  pickupLng: number;
  destinationAddress: string;
  destinationLat: number;
  destinationLng: number;
  vehicleType: VehicleType;
  customerOfferNPR: number;
  agreedFareNPR: number | null;
  status: 'searching' | 'accepted' | 'driver_arriving' | 'in_progress' | 'completed' | 'cancelled';
  customerNote: string;
  encryptedNotePayload?: string | null;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface DriverDoc {
  uid: string;
  name: string;
  phone: string;
  vehicleType: VehicleType;
  vehicleNumber: string;
  rating: number;
  currentLat?: number | null;
  currentLng?: number | null;
  e2eePublicKey?: string | null;
  isVerified: boolean;
}

export interface CustomerProfileDoc {
  uid: string;
  name: string;
  email: string;
  phone: string;
  role: 'customer';
  e2eePublicKey?: string;
  isActive: boolean;
}

const STATUS_LABELS: Record<RideDoc['status'], string> = {
  searching: 'Offering your fare to nearby drivers...',
  accepted: 'Driver Accepted Your Offer',
  driver_arriving: 'Driver Is Heading to Pickup',
  in_progress: 'On Trip to Destination',
  completed: 'Trip Completed',
  cancelled: 'Trip Cancelled',
};

const POPULAR_NEPAL_PICKS = NEPAL_LOCATIONS.slice(0, 6);

export function FirebaseConfigModal({
  open,
  onClose,
  onConfigured,
}: {
  open: boolean;
  onClose: () => void;
  onConfigured: () => void;
}) {
  const [rawJson, setRawJson] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const parsed = JSON.parse(rawJson) as Partial<FirebaseRuntimeConfig>;
      if (!parsed.apiKey || !parsed.authDomain || !parsed.projectId || !parsed.appId) {
        setError('Config JSON must include apiKey, authDomain, projectId, and appId.');
        return;
      }
      saveFirebaseConfig(parsed as FirebaseRuntimeConfig);
      onConfigured();
      onClose();
    } catch {
      setError('Invalid JSON format. Paste your Firebase Web SDK config object.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white border border-stone-200 shadow-2xl p-6 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-stone-900">Connect Live Ride Backend</h2>
            <p className="text-xs text-stone-600 mt-1">
              Paste your Firebase Web App config JSON to enable real-time rider accounts, live driver matching, and Firestore trip history.
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-stone-400 hover:text-stone-700">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-3">
          <textarea
            rows={7}
            value={rawJson}
            onChange={(e) => setRawJson(e.target.value)}
            placeholder={`{\n  "apiKey": "...",\n  "authDomain": "your-project.firebaseapp.com",\n  "projectId": "your-project",\n  "appId": "..."\n}`}
            className="w-full rounded-xl border border-stone-300 p-3 font-mono text-xs text-stone-900 focus:border-[#C81E32] focus:outline-none"
          />
          {error && <p className="text-xs text-red-700">{error}</p>}
          <div className="flex items-center justify-between gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                clearFirebaseConfig();
                onConfigured();
                onClose();
              }}
              className="text-xs text-stone-600 hover:text-stone-900"
            >
              Reset Config
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-2 text-xs font-medium text-stone-700 hover:bg-stone-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold bg-stone-900 text-white rounded-lg hover:bg-stone-800"
              >
                Save &amp; Connect
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

export function CustomerAppPreview({
  firebaseClients,
  mapsApiKey,
  activeSubView,
  onSubViewChange,
  onOpenFirebaseModal,
  onRideContextChange,
  authModalOpen,
  onCloseAuthModal,
  onOpenAuthModal,
  lang = 'en',
  onLangChange,
}: {
  firebaseClients: FirebaseClients | null;
  mapsApiKey: string;
  activeSubView: RiderSubView;
  onSubViewChange: (view: RiderSubView) => void;
  onOpenFirebaseModal: () => void;
  onRideContextChange?: (context: string) => void;
  authModalOpen: boolean;
  onCloseAuthModal: () => void;
  onOpenAuthModal: () => void;
  lang?: AppLang;
  onLangChange?: (lang: AppLang) => void;
}) {
  const t = getAppStrings(lang);
  const [authUser, setAuthUser] = useState<FirebaseUser | null>(null);
  const [authMode, setAuthMode] = useState<AuthMode>('login');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authInfo, setAuthInfo] = useState<string | null>(null);

  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [regName, setRegName] = useState('');
  const [regPhone, setRegPhone] = useState('+977 ');

  const [profile, setProfile] = useState<CustomerProfileDoc | null>(null);
  const [profileNameDraft, setProfileNameDraft] = useState('');
  const [profilePhoneDraft, setProfilePhoneDraft] = useState('');
  const [profileSavedMsg, setProfileSavedMsg] = useState<string | null>(null);

  // Rider booking state (Pre-filled helpful Kathmandu route placeholder or interactive search)
  const [pickupAddress, setPickupAddress] = useState('');
  const [pickupCoords, setPickupCoords] = useState<LatLngPoint | null>(null);
  const [destinationAddress, setDestinationAddress] = useState('');
  const [destinationCoords, setDestinationCoords] = useState<LatLngPoint | null>(null);
  const [focusedField, setFocusedField] = useState<'pickup' | 'destination' | null>(null);
  const [pinMode, setPinMode] = useState<'pickup' | 'destination'>('pickup');
  const [vehicleType, setVehicleType] = useState<VehicleType>('bike');
  const [routeMetrics, setRouteMetrics] = useState<{ meters: number; seconds: number } | null>(null);
  const [fareOfferNPR, setFareOfferNPR] = useState('150');
  const [customerNote, setCustomerNote] = useState('');
  const [isLocating, setIsLocating] = useState(false);
  const [isLiveGpsOn, setIsLiveGpsOn] = useState(false);
  const [isSubmittingRide, setIsSubmittingRide] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);

  // Real-time ride & driver state
  const [rideHistory, setRideHistory] = useState<RideDoc[]>([]);
  const [activeRideId, setActiveRideId] = useState<string | null>(null);
  const [activeRide, setActiveRide] = useState<RideDoc | null>(null);
  const [activeDriver, setActiveDriver] = useState<DriverDoc | null>(null);
  const [encryptedNoteDraft, setEncryptedNoteDraft] = useState('');
  const [decryptedNote, setDecryptedNote] = useState<string | null>(null);
  const [trackingFeedback, setTrackingFeedback] = useState<string | null>(null);

  const watchIdRef = useRef<number | null>(null);

  const fareEstimate = useMemo(() => {
    if (!pickupCoords || !destinationCoords) return null;
    return estimateNepalFare(
      pickupCoords,
      destinationCoords,
      routeMetrics?.meters,
      routeMetrics?.seconds
    );
  }, [pickupCoords, destinationCoords, routeMetrics]);

  // Also preview baseline estimate before destination is dropped so Moto/Go cards look informative
  const previewBikeFare = fareEstimate ? fareEstimate.bikeFareNPR : 65;
  const previewCarFare = fareEstimate ? fareEstimate.carFareNPR : 160;

  useEffect(() => {
    if (!fareEstimate) return;
    const suggested = vehicleType === 'bike' ? fareEstimate.bikeFareNPR : fareEstimate.carFareNPR;
    setFareOfferNPR(String(suggested));
  }, [fareEstimate, vehicleType]);

  useEffect(() => {
    if (!onRideContextChange) return;
    if (activeRide) {
      onRideContextChange(
        `Active ride ${activeRide.rideId} (${activeRide.status}) from ${activeRide.pickupAddress} to ${activeRide.destinationAddress}, vehicle ${activeRide.vehicleType}, offer NPR ${activeRide.customerOfferNPR}.`
      );
    } else if (pickupAddress || destinationAddress) {
      onRideContextChange(
        `Planning ride from "${pickupAddress || 'unset'}" to "${destinationAddress || 'unset'}", vehicle ${vehicleType}${
          fareEstimate
            ? `, distance ${fareEstimate.distanceKm} km, suggested Bike NPR ${fareEstimate.bikeFareNPR} / Car NPR ${fareEstimate.carFareNPR}`
            : ''
        }.`
      );
    } else {
      onRideContextChange('');
    }
  }, [activeRide, pickupAddress, destinationAddress, vehicleType, fareEstimate, onRideContextChange]);

  useEffect(() => {
    return () => {
      if (watchIdRef.current != null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!firebaseClients) {
      setAuthUser(null);
      return;
    }
    const unsub = onAuthStateChanged(firebaseClients.auth, (user) => {
      setAuthUser(user);
      if (user) {
        onCloseAuthModal();
        void getOrCreateBrowserKeyPair().then((kp) => {
          void updateDoc(doc(firebaseClients.db, 'users', user.uid), {
            e2eePublicKey: kp.publicKeyBase64,
            updatedAt: serverTimestamp(),
          }).catch(() => undefined);
        });
      }
    });
    return () => unsub();
  }, [firebaseClients, onCloseAuthModal]);

  useEffect(() => {
    if (!firebaseClients || !authUser) {
      setProfile(null);
      return;
    }
    const unsub = onSnapshot(
      doc(firebaseClients.db, 'users', authUser.uid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as CustomerProfileDoc;
          setProfile(data);
          setProfileNameDraft(data.name || '');
          setProfilePhoneDraft(data.phone || '');
        }
      },
      (err) => console.error(err)
    );
    return () => unsub();
  }, [firebaseClients, authUser]);

  // Ride history listener with automatic fallback if composite index is missing
  useEffect(() => {
    if (!firebaseClients || !authUser) {
      setRideHistory([]);
      return;
    }
    let activeUnsub: (() => void) | null = null;
    let fallbackUnsub: (() => void) | null = null;

    const indexedQuery = query(
      collection(firebaseClients.db, 'rides'),
      where('customerId', '==', authUser.uid),
      orderBy('createdAt', 'desc'),
      limit(50)
    );

    activeUnsub = onSnapshot(
      indexedQuery,
      (snap) => {
        setRideHistory(snap.docs.map((d) => d.data() as RideDoc));
      },
      (err) => {
        console.warn('Indexed ride history query unavailable, falling back:', err.message);
        const simpleQuery = query(
          collection(firebaseClients.db, 'rides'),
          where('customerId', '==', authUser.uid),
          limit(50)
        );
        fallbackUnsub = onSnapshot(
          simpleQuery,
          (snap) => {
            const list = snap.docs.map((d) => d.data() as RideDoc);
            list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
            setRideHistory(list);
          },
          (fallbackErr) => console.error('Ride history error:', fallbackErr)
        );
      }
    );

    return () => {
      activeUnsub?.();
      fallbackUnsub?.();
    };
  }, [firebaseClients, authUser]);

  useEffect(() => {
    if (!firebaseClients || !activeRideId) {
      setActiveRide(null);
      return;
    }
    const unsub = onSnapshot(
      doc(firebaseClients.db, 'rides', activeRideId),
      (snap) => {
        setActiveRide(snap.exists() ? (snap.data() as RideDoc) : null);
      },
      (err) => setTrackingFeedback(err.message)
    );
    return () => unsub();
  }, [firebaseClients, activeRideId]);

  useEffect(() => {
    if (!firebaseClients || !activeRide?.driverId) {
      setActiveDriver(null);
      return;
    }
    const unsub = onSnapshot(
      doc(firebaseClients.db, 'drivers', activeRide.driverId),
      (snap) => {
        const drv = snap.exists() ? (snap.data() as DriverDoc) : null;
        setActiveDriver(drv);
        if (drv?.e2eePublicKey && activeRide.encryptedNotePayload) {
          void getOrCreateBrowserKeyPair().then((kp) => {
            try {
              const envelope = JSON.parse(activeRide.encryptedNotePayload!) as EncryptedEnvelope;
              return decryptNoteFromPeer(
                envelope,
                kp.keyPair.privateKey,
                drv.e2eePublicKey!,
                activeRide.rideId
              )
                .then((text) => setDecryptedNote(text))
                .catch(() => setDecryptedNote(null));
            } catch {
              setDecryptedNote(null);
              return undefined;
            }
          });
        }
      },
      (err) => console.error('Driver live listener error:', err)
    );
    return () => unsub();
  }, [firebaseClients, activeRide?.driverId, activeRide?.encryptedNotePayload, activeRide?.rideId]);

  const filterNepalSuggestions = (queryText: string): NepalLocationEntry[] => {
    const q = queryText.trim().toLowerCase();
    if (!q) return POPULAR_NEPAL_PICKS;
    return NEPAL_LOCATIONS.filter(
      (loc) =>
        loc.name.toLowerCase().includes(q) ||
        loc.district.toLowerCase().includes(q) ||
        loc.province.toLowerCase().includes(q) ||
        loc.type.toLowerCase().includes(q)
    ).slice(0, 7);
  };

  const pickupMatches = useMemo(() => filterNepalSuggestions(pickupAddress), [pickupAddress]);
  const destMatches = useMemo(() => filterNepalSuggestions(destinationAddress), [destinationAddress]);

  const selectNepalPlace = (entry: NepalLocationEntry, target: 'pickup' | 'destination') => {
    const coords = { lat: entry.lat, lng: entry.lng };
    if (target === 'pickup') {
      setPickupAddress(`${entry.name}, ${entry.district}`);
      setPickupCoords(coords);
      setPinMode('destination');
    } else {
      setDestinationAddress(`${entry.name}, ${entry.district}`);
      setDestinationCoords(coords);
    }
    setFocusedField(null);
    setRouteMetrics(null);
    setBookingError(null);
  };

  const handleUseCurrentGps = () => {
    if (!('geolocation' in navigator)) {
      setBookingError('Browser geolocation is unavailable.');
      return;
    }
    setIsLocating(true);
    setBookingError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const pt = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setPickupCoords(pt);
        setPickupAddress(`Current GPS (${pt.lat.toFixed(5)}, ${pt.lng.toFixed(5)})`);
        setRouteMetrics(null);
        setIsLocating(false);
        setFocusedField(null);
      },
      (err) => {
        setIsLocating(false);
        setBookingError(err.message || 'Location permission denied.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleToggleLiveGps = () => {
    if (!('geolocation' in navigator)) {
      setBookingError('Browser geolocation is unavailable.');
      return;
    }
    if (isLiveGpsOn) {
      if (watchIdRef.current != null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      setIsLiveGpsOn(false);
      return;
    }
    setBookingError(null);
    setIsLiveGpsOn(true);
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const pt = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setPickupCoords(pt);
        setPickupAddress(`Live GPS (${pt.lat.toFixed(5)}, ${pt.lng.toFixed(5)})`);
        setRouteMetrics(null);
      },
      (err) => {
        setIsLiveGpsOn(false);
        setBookingError(err.message || 'Live GPS tracking interrupted.');
      },
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 10000 }
    );
  };

  const handleMapClickPin = (coords: LatLngPoint) => {
    const label = `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`;
    if (pinMode === 'pickup') {
      setPickupCoords(coords);
      setPickupAddress(label);
      setPinMode('destination');
    } else {
      setDestinationCoords(coords);
      setDestinationAddress(label);
    }
    setRouteMetrics(null);
    setBookingError(null);
  };

  const adjustFareOffer = (delta: number) => {
    const current = Number(fareOfferNPR) || 0;
    const next = Math.max(35, current + delta);
    setFareOfferNPR(String(next));
  };

  const handleRequestRide = async () => {
    if (isSubmittingRide) return;
    if (!pickupCoords || !pickupAddress.trim()) {
      setBookingError('Choose a pickup street, chowk, or tap the map.');
      return;
    }
    if (!destinationCoords || !destinationAddress.trim()) {
      setBookingError('Choose a destination across Nepal.');
      return;
    }
    const offer = Number(fareOfferNPR);
    if (!Number.isFinite(offer) || offer <= 0) {
      setBookingError('Enter a valid fare offer in NPR.');
      return;
    }

    if (!firebaseClients) {
      onOpenFirebaseModal();
      return;
    }
    if (!authUser) {
      onOpenAuthModal();
      return;
    }

    setIsSubmittingRide(true);
    setBookingError(null);
    const rideRef = doc(collection(firebaseClients.db, 'rides'));
    const path = `rides/${rideRef.id}`;
    try {
      await setDoc(rideRef, {
        rideId: rideRef.id,
        customerId: authUser.uid,
        driverId: null,
        pickupAddress: pickupAddress.trim(),
        pickupLat: pickupCoords.lat,
        pickupLng: pickupCoords.lng,
        destinationAddress: destinationAddress.trim(),
        destinationLat: destinationCoords.lat,
        destinationLng: destinationCoords.lng,
        vehicleType,
        customerOfferNPR: offer,
        agreedFareNPR: null,
        status: 'searching',
        customerNote: customerNote.trim(),
        encryptedNotePayload: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setActiveRideId(rideRef.id);
      onSubViewChange('tracking');
    } catch (err) {
      setBookingError(err instanceof Error ? err.message : 'Unable to submit ride request.');
      handleFirestoreError(firebaseClients.auth, err, OperationType.CREATE, path);
    } finally {
      setIsSubmittingRide(false);
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseClients || authLoading) return;
    setAuthError(null);
    setAuthInfo(null);
    setAuthLoading(true);
    try {
      if (authMode === 'login') {
        await signInWithEmailAndPassword(firebaseClients.auth, loginEmail.trim(), loginPassword);
      } else if (authMode === 'register') {
        if (regName.trim().length < 2) throw new Error('Enter your full name.');
        const cred = await createUserWithEmailAndPassword(
          firebaseClients.auth,
          loginEmail.trim(),
          loginPassword
        );
        const kp = await getOrCreateBrowserKeyPair();
        const path = `users/${cred.user.uid}`;
        try {
          await setDoc(doc(firebaseClients.db, 'users', cred.user.uid), {
            uid: cred.user.uid,
            name: regName.trim(),
            email: loginEmail.trim(),
            phone: regPhone.trim(),
            role: 'customer',
            e2eePublicKey: kp.publicKeyBase64,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
            isActive: true,
          });
        } catch (err) {
          handleFirestoreError(firebaseClients.auth, err, OperationType.CREATE, path);
        }
      } else {
        await sendPasswordResetEmail(firebaseClients.auth, loginEmail.trim());
        setAuthInfo(`Password reset link sent to ${loginEmail.trim()}.`);
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    if (!firebaseClients || authLoading) return;
    setAuthError(null);
    setAuthInfo(null);
    setAuthLoading(true);
    try {
      const provider = new GoogleAuthProvider();
      const cred = await signInWithPopup(firebaseClients.auth, provider);
      const userRef = doc(firebaseClients.db, 'users', cred.user.uid);
      const existingSnap = await getDoc(userRef);
      const kp = await getOrCreateBrowserKeyPair();
      if (!existingSnap.exists()) {
        try {
          await setDoc(userRef, {
            uid: cred.user.uid,
            name: (cred.user.displayName || 'Avi Rider').trim(),
            email: (cred.user.email || '').trim(),
            phone: (cred.user.phoneNumber || '').trim(),
            role: 'customer',
            e2eePublicKey: kp.publicKeyBase64,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
            isActive: true,
          });
        } catch (err) {
          handleFirestoreError(firebaseClients.auth, err, OperationType.CREATE, `users/${cred.user.uid}`);
        }
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleCancelRide = async () => {
    if (!firebaseClients || !activeRide) return;
    if (activeRide.status !== 'searching' && activeRide.status !== 'accepted') return;
    const path = `rides/${activeRide.rideId}`;
    try {
      await updateDoc(doc(firebaseClients.db, 'rides', activeRide.rideId), {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(firebaseClients.auth, err, OperationType.UPDATE, path);
    }
  };

  const handleSendEncryptedNote = async () => {
    if (!firebaseClients || !activeRide || !activeDriver?.e2eePublicKey || !encryptedNoteDraft.trim()) {
      return;
    }
    const kp = await getOrCreateBrowserKeyPair();
    const envelope = await encryptNoteForPeer(
      encryptedNoteDraft.trim(),
      kp,
      activeDriver.e2eePublicKey,
      activeRide.rideId
    );
    const path = `rides/${activeRide.rideId}`;
    try {
      await updateDoc(doc(firebaseClients.db, 'rides', activeRide.rideId), {
        encryptedNotePayload: JSON.stringify(envelope),
        updatedAt: serverTimestamp(),
      });
      setEncryptedNoteDraft('');
      setTrackingFeedback('Encrypted note delivered cleanly via ECDH P-256 + AES-256-GCM.');
    } catch (err) {
      handleFirestoreError(firebaseClients.auth, err, OperationType.UPDATE, path);
    }
  };

  const handleShareTrip = async () => {
    if (!activeRide) return;
    const summary = `Avi Ride Live Trip: ${activeRide.pickupAddress} -> ${activeRide.destinationAddress}. Status: ${STATUS_LABELS[activeRide.status]}${
      activeDriver ? `. Driver: ${activeDriver.name} (${activeDriver.vehicleNumber})` : ''
    }.`;
    if (navigator.share) {
      await navigator.share({ title: 'Avi Ride Live Trip', text: summary }).catch(() => undefined);
    } else if (navigator.clipboard) {
      await navigator.clipboard.writeText(summary);
      setTrackingFeedback('Trip safety details copied to clipboard.');
    }
  };

  const driverEta = useMemo(() => {
    if (!activeRide || activeDriver?.currentLat == null || activeDriver?.currentLng == null) {
      return null;
    }
    const target =
      activeRide.status === 'in_progress'
        ? { lat: activeRide.destinationLat, lng: activeRide.destinationLng }
        : { lat: activeRide.pickupLat, lng: activeRide.pickupLng };
    return estimateNepalFare(
      { lat: activeDriver.currentLat, lng: activeDriver.currentLng },
      target
    );
  }, [activeRide, activeDriver]);

  return (
    <MapsProviderWrapper apiKey={mapsApiKey} lang={lang}>
      {/* Main Uber / inDrive Split Ride Experience */}
      {(activeSubView === 'ride' || activeSubView === 'tracking') && (
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 py-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* LEFT PANEL: inDrive / Uber Ride Booking or Active Tracking Card */}
            <div className="lg:col-span-5 xl:col-span-4 rounded-2xl border border-stone-200 bg-white shadow-sm p-5 space-y-4">
              {activeSubView === 'tracking' && activeRide ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between border-b border-stone-100 pb-3">
                    <div>
                      <p className="text-[11px] font-mono text-stone-500">TRIP {activeRide.rideId}</p>
                      <h2 className="text-lg font-bold text-stone-900">
                        {STATUS_LABELS[activeRide.status]}
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSubViewChange('ride')}
                      className="text-xs font-semibold text-stone-600 hover:text-stone-900"
                    >
                      {t.booking.newRide}
                    </button>
                  </div>

                  <div className="rounded-xl bg-stone-50 border border-stone-200 p-3.5 space-y-2 text-xs">
                    <div className="flex items-start gap-2">
                      <span className="mt-1 h-2.5 w-2.5 rounded-full bg-emerald-600 shrink-0" />
                      <span className="text-stone-900 font-medium">{activeRide.pickupAddress}</span>
                    </div>
                    <div className="flex items-start gap-2">
                      <span className="mt-1 h-2.5 w-2.5 rounded-sm bg-[#C81E32] shrink-0" />
                      <span className="text-stone-900 font-medium">{activeRide.destinationAddress}</span>
                    </div>
                    <div className="pt-2 border-t border-stone-200 flex items-center justify-between text-stone-700">
                      <span>{activeRide.vehicleType.toUpperCase()}</span>
                      <span className="font-mono font-semibold">
                        Offer {formatNPR(activeRide.customerOfferNPR)} · Agreed{' '}
                        {formatNPR(activeRide.agreedFareNPR)}
                      </span>
                    </div>
                  </div>

                  {activeRide.driverId && activeDriver ? (
                    <div className="rounded-xl border border-stone-200 p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-base font-bold text-stone-900">{activeDriver.name}</p>
                          <p className="text-xs text-stone-600">
                            {activeDriver.vehicleType.toUpperCase()} · {activeDriver.vehicleNumber} · ★{' '}
                            {activeDriver.rating.toFixed(1)}
                          </p>
                        </div>
                        {driverEta && (
                          <div className="text-right">
                            <p className="text-sm font-bold text-emerald-700">~{driverEta.estimatedMinutes} min</p>
                            <p className="text-[11px] font-mono text-stone-500">{driverEta.distanceKm} km</p>
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        {activeDriver.phone && (
                          <a
                            href={`tel:${activeDriver.phone}`}
                            className="inline-flex items-center justify-center gap-1 rounded-lg border border-stone-300 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-50"
                          >
                            <Phone className="w-3.5 h-3.5" />
                            {t.booking.call}
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleShareTrip()}
                          className="inline-flex items-center justify-center gap-1 rounded-lg border border-stone-300 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-50"
                        >
                          <Share2 className="w-3.5 h-3.5" />
                          {t.booking.share}
                        </button>
                        <a
                          href="tel:100"
                          className="inline-flex items-center justify-center gap-1 rounded-lg border border-red-200 bg-red-50 py-2 text-xs font-semibold text-red-800"
                        >
                          <ShieldAlert className="w-3.5 h-3.5" />
                          {t.booking.sos}
                        </a>
                      </div>

                      {activeDriver.e2eePublicKey && (
                        <div className="pt-2 border-t border-stone-100 space-y-2">
                          <p className="text-xs font-semibold text-emerald-800 flex items-center gap-1">
                            <Lock className="w-3.5 h-3.5" />
                            {t.booking.e2eeNoteTitle}
                          </p>
                          {decryptedNote && (
                            <p className="text-xs bg-emerald-50 border border-emerald-200 rounded-lg p-2 text-emerald-950">
                              Decrypted: {decryptedNote}
                            </p>
                          )}
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={encryptedNoteDraft}
                              onChange={(e) => setEncryptedNoteDraft(e.target.value)}
                              placeholder={t.booking.e2eeNotePlaceholder}
                              className="flex-1 rounded-lg border border-stone-300 px-3 py-1.5 text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => void handleSendEncryptedNote()}
                              className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white"
                            >
                              {t.booking.send}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-stone-200 bg-stone-50 p-4 text-xs text-stone-700 space-y-1">
                      <p className="font-semibold text-stone-900">{t.booking.listeningPrefix}</p>
                      <p>{t.booking.listeningHint}</p>
                    </div>
                  )}

                  {trackingFeedback && <p className="text-xs text-emerald-700">{trackingFeedback}</p>}

                  {(activeRide.status === 'searching' || activeRide.status === 'accepted') && (
                    <button
                      type="button"
                      onClick={() => void handleCancelRide()}
                      className="w-full rounded-xl border border-red-200 bg-red-50 py-2.5 text-xs font-semibold text-red-800 hover:bg-red-100"
                    >
                      {t.booking.cancelRide}
                    </button>
                  )}
                </div>
              ) : (
                <>
                  {/* Booking Header */}
                  <div className="flex items-center justify-between gap-2">
                    <h1 className="text-xl font-bold text-stone-900">{t.booking.title}</h1>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleUseCurrentGps}
                        disabled={isLocating}
                        className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-[11px] font-semibold text-stone-700 hover:bg-stone-100"
                        title="Use current GPS location"
                      >
                        <Compass className="w-3.5 h-3.5 text-emerald-700" />
                        {isLocating ? t.booking.gpsLoading : t.booking.myGps}
                      </button>
                      <button
                        type="button"
                        onClick={handleToggleLiveGps}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap ${
                          isLiveGpsOn
                            ? 'bg-emerald-700 border-emerald-700 text-white'
                            : 'bg-stone-50 border-stone-200 text-stone-700 hover:bg-stone-100'
                        }`}
                      >
                        <Radio className="w-3 h-3" />
                        {isLiveGpsOn ? t.booking.liveOn : t.booking.liveGps}
                      </button>
                    </div>
                  </div>

                  {/* Uber/inDrive Search Bars for Pickup Location & Destination */}
                  <div className="relative space-y-2.5">
                    {mapsApiKey ? (
                      <>
                        <NepalPlacesSearchInput
                          label={t.booking.pickupLabel}
                          value={pickupAddress}
                          placeholder={t.booking.pickupPlaceholder}
                          onChange={setPickupAddress}
                          onPlaceResolved={(addr, pt) => {
                            setPickupAddress(addr);
                            setPickupCoords(pt);
                            setRouteMetrics(null);
                          }}
                        />
                        <NepalPlacesSearchInput
                          label={t.booking.destLabel}
                          value={destinationAddress}
                          placeholder={t.booking.destPlaceholder}
                          onChange={setDestinationAddress}
                          onPlaceResolved={(addr, pt) => {
                            setDestinationAddress(addr);
                            setDestinationCoords(pt);
                            setRouteMetrics(null);
                          }}
                        />
                      </>
                    ) : (
                      <>
                        {/* Search Pickup Location Bar */}
                        <div className="relative">
                          <label className="block text-[11px] font-semibold text-stone-500 mb-1">
                            {t.booking.pickupLabel}
                          </label>
                          <div className="flex items-center rounded-xl border border-stone-300 bg-stone-50 px-3 py-2.5 focus-within:bg-white focus-within:border-stone-900">
                            <Search className="w-4 h-4 text-emerald-700 shrink-0 mr-2.5" />
                            <input
                              type="text"
                              value={pickupAddress}
                              onFocus={() => {
                                setFocusedField('pickup');
                                setPinMode('pickup');
                              }}
                              onChange={(e) => {
                                setPickupAddress(e.target.value);
                                setFocusedField('pickup');
                              }}
                              placeholder={t.booking.pickupPlaceholder}
                              className="w-full bg-transparent text-sm text-stone-900 placeholder:text-stone-500 focus:outline-none"
                            />
                            {pickupAddress && (
                              <button
                                type="button"
                                onClick={() => {
                                  setPickupAddress('');
                                  setPickupCoords(null);
                                }}
                                className="text-stone-400 hover:text-stone-700 ml-1"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            )}
                          </div>

                          {focusedField === 'pickup' && (
                            <div className="absolute z-30 mt-1 w-full rounded-xl border border-stone-200 bg-white shadow-xl max-h-56 overflow-y-auto divide-y divide-stone-100">
                              <div className="px-3 py-1.5 text-[10px] font-mono text-stone-500 bg-stone-50 flex items-center justify-between">
                                <span>{t.booking.dropdownPickupHeader}</span>
                                <button
                                  type="button"
                                  onClick={() => setFocusedField(null)}
                                  className="text-stone-500 hover:text-stone-900"
                                >
                                  {t.booking.close}
                                </button>
                              </div>
                              {pickupMatches.map((loc) => (
                                <button
                                  key={loc.id}
                                  type="button"
                                  onClick={() => selectNepalPlace(loc, 'pickup')}
                                  className="w-full text-left px-3.5 py-2 hover:bg-stone-50 flex items-center justify-between gap-2"
                                >
                                  <div>
                                    <p className="text-xs font-medium text-stone-900">{loc.name}</p>
                                    <p className="text-[11px] text-stone-500">
                                      {loc.type} · {loc.district} ({loc.province})
                                    </p>
                                  </div>
                                  <MapPin className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                                </button>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Search Destination Bar */}
                        <div className="relative">
                          <label className="block text-[11px] font-semibold text-stone-500 mb-1">
                            {t.booking.destLabel}
                          </label>
                          <div className="flex items-center rounded-xl border border-stone-300 bg-stone-50 px-3 py-2.5 focus-within:bg-white focus-within:border-stone-900">
                            <Search className="w-4 h-4 text-[#C81E32] shrink-0 mr-2.5" />
                            <input
                              type="text"
                              value={destinationAddress}
                              onFocus={() => {
                                setFocusedField('destination');
                                setPinMode('destination');
                              }}
                              onChange={(e) => {
                                setDestinationAddress(e.target.value);
                                setFocusedField('destination');
                              }}
                              placeholder={t.booking.destPlaceholder}
                              className="w-full bg-transparent text-sm text-stone-900 placeholder:text-stone-500 focus:outline-none"
                            />
                            {destinationAddress && (
                              <button
                                type="button"
                                onClick={() => {
                                  setDestinationAddress('');
                                  setDestinationCoords(null);
                                }}
                                className="text-stone-400 hover:text-stone-700 ml-1"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            )}
                          </div>

                          {focusedField === 'destination' && (
                            <div className="absolute z-30 mt-1 w-full rounded-xl border border-stone-200 bg-white shadow-xl max-h-56 overflow-y-auto divide-y divide-stone-100">
                              <div className="px-3 py-1.5 text-[10px] font-mono text-stone-500 bg-stone-50 flex items-center justify-between">
                                <span>{t.booking.dropdownDestHeader}</span>
                                <button
                                  type="button"
                                  onClick={() => setFocusedField(null)}
                                  className="text-stone-500 hover:text-stone-900"
                                >
                                  {t.booking.close}
                                </button>
                              </div>
                              {destMatches.map((loc) => (
                                <button
                                  key={loc.id}
                                  type="button"
                                  onClick={() => selectNepalPlace(loc, 'destination')}
                                  className="w-full text-left px-3.5 py-2 hover:bg-stone-50 flex items-center justify-between gap-2"
                                >
                                  <div>
                                    <p className="text-xs font-medium text-stone-900">{loc.name}</p>
                                    <p className="text-[11px] text-stone-500">
                                      {loc.type} · {loc.district} ({loc.province})
                                    </p>
                                  </div>
                                  <Search className="w-3.5 h-3.5 text-[#C81E32] shrink-0" />
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </>
                    )}
                  </div>

                  {/* Uber/inDrive Style Ride Category Cards */}
                  <div className="space-y-2 pt-1">
                    <p className="text-xs font-semibold text-stone-500 uppercase tracking-wide">
                      {t.booking.chooseRide}
                    </p>

                    <button
                      type="button"
                      onClick={() => setVehicleType('bike')}
                      className={`w-full flex items-center justify-between rounded-xl border-2 p-3 text-left transition-all ${
                        vehicleType === 'bike'
                          ? 'border-stone-900 bg-stone-50'
                          : 'border-stone-200 hover:border-stone-300 bg-white'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-xl bg-rose-50 text-[#C81E32] flex items-center justify-center shrink-0">
                          <Bike className="w-5 h-5" />
                        </div>
                        <div>
                          <p className="text-sm font-bold text-stone-900">{t.booking.bikeTitle}</p>
                          <p className="text-xs text-stone-500">
                            {fareEstimate
                              ? `~${fareEstimate.estimatedMinutes} min · ${fareEstimate.distanceKm} km`
                              : t.booking.bikeSubDefault}
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-bold font-mono text-stone-900">
                          {formatNPR(previewBikeFare)}
                        </p>
                        <p className="text-[11px] text-emerald-700 font-medium">{t.booking.bikeBadge}</p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setVehicleType('car')}
                      className={`w-full flex items-center justify-between rounded-xl border-2 p-3 text-left transition-all ${
                        vehicleType === 'car'
                          ? 'border-stone-900 bg-stone-50'
                          : 'border-stone-200 hover:border-stone-300 bg-white'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-xl bg-stone-100 text-stone-900 flex items-center justify-center shrink-0">
                          <Car className="w-5 h-5" />
                        </div>
                        <div>
                          <p className="text-sm font-bold text-stone-900">{t.booking.carTitle}</p>
                          <p className="text-xs text-stone-500">
                            {fareEstimate
                              ? `~${fareEstimate.estimatedMinutes} min · ${fareEstimate.distanceKm} km`
                              : t.booking.carSubDefault}
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-bold font-mono text-stone-900">
                          {formatNPR(previewCarFare)}
                        </p>
                        <p className="text-[11px] text-stone-500 font-medium">{t.booking.carBadge}</p>
                      </div>
                    </button>
                  </div>

                  {/* inDrive Style Fare Offer Bidding */}
                  <div className="rounded-xl bg-stone-50 border border-stone-200 p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-stone-800">{t.booking.offerTitle}</span>
                      <span className="font-mono text-stone-500">
                        {fareEstimate
                          ? `${t.booking.estPrefix} ${formatNPR(
                              vehicleType === 'bike'
                                ? fareEstimate.bikeFareNPR
                                : fareEstimate.carFareNPR
                            )}`
                          : t.booking.cashOrQr}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => adjustFareOffer(-10)}
                        className="h-10 w-10 rounded-lg border border-stone-300 bg-white flex items-center justify-center text-stone-800 hover:bg-stone-100 shrink-0"
                        aria-label="Decrease offer by 10 NPR"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <div className="relative flex-1">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono font-semibold text-stone-500">
                          NPR
                        </span>
                        <input
                          type="number"
                          min={35}
                          value={fareOfferNPR}
                          onChange={(e) => setFareOfferNPR(e.target.value)}
                          className="w-full h-10 rounded-lg border border-stone-300 bg-white pl-11 pr-3 text-center text-base font-bold font-mono text-stone-900 focus:border-stone-900 focus:outline-none"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => adjustFareOffer(10)}
                        className="h-10 w-10 rounded-lg border border-stone-300 bg-white flex items-center justify-center text-stone-800 hover:bg-stone-100 shrink-0"
                        aria-label="Increase offer by 10 NPR"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => adjustFareOffer(25)}
                        className="h-10 px-2.5 rounded-lg border border-stone-300 bg-white text-xs font-mono font-semibold text-stone-800 hover:bg-stone-100 shrink-0"
                      >
                        +25
                      </button>
                    </div>
                  </div>

                  <input
                    type="text"
                    value={customerNote}
                    onChange={(e) => setCustomerNote(e.target.value)}
                    placeholder={t.booking.notePlaceholder}
                    className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2 text-xs text-stone-900 focus:bg-white focus:border-stone-900 focus:outline-none"
                  />

                  {bookingError && <p className="text-xs text-red-700 font-medium">{bookingError}</p>}

                  <button
                    type="button"
                    onClick={() => void handleRequestRide()}
                    disabled={isSubmittingRide}
                    className="w-full rounded-xl bg-stone-900 py-3.5 text-sm font-bold text-white hover:bg-[#C81E32] transition-colors disabled:opacity-50"
                  >
                    {isSubmittingRide
                      ? t.booking.submittingRide
                      : `${t.booking.findDrivers} · ${formatNPR(Number(fareOfferNPR))}`}
                  </button>

                  {rideHistory.length > 0 && (
                    <div className="pt-2 border-t border-stone-100 space-y-1.5">
                      <p className="text-[11px] font-semibold text-stone-500">{t.booking.recentDestinations}</p>
                      {rideHistory.slice(0, 2).map((r) => (
                        <button
                          key={r.rideId}
                          type="button"
                          onClick={() => {
                            setDestinationAddress(r.destinationAddress);
                            setDestinationCoords({ lat: r.destinationLat, lng: r.destinationLng });
                            setRouteMetrics(null);
                          }}
                          className="w-full flex items-center justify-between text-left text-xs py-1 text-stone-700 hover:text-[#C81E32]"
                        >
                          <span className="truncate flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                            {r.destinationAddress}
                          </span>
                          <span className="font-semibold text-stone-900 ml-2 shrink-0">{t.booking.select}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* RIGHT PANEL: Full-Height Interactive Map */}
            <div className="lg:col-span-7 xl:col-span-8 relative">
              <NepalMapCanvas
                apiKey={mapsApiKey}
                pickup={
                  activeSubView === 'tracking' && activeRide
                    ? { lat: activeRide.pickupLat, lng: activeRide.pickupLng }
                    : pickupCoords
                }
                destination={
                  activeSubView === 'tracking' && activeRide
                    ? { lat: activeRide.destinationLat, lng: activeRide.destinationLng }
                    : destinationCoords
                }
                driverLocation={
                  activeSubView === 'tracking' &&
                  activeDriver?.currentLat != null &&
                  activeDriver?.currentLng != null
                    ? { lat: activeDriver.currentLat, lng: activeDriver.currentLng }
                    : null
                }
                pinMode={pinMode}
                onPinModeChange={setPinMode}
                onMapClickPin={handleMapClickPin}
                onSelectNamedLocation={(addr, pt, target) => {
                  if (target === 'pickup') {
                    setPickupAddress(addr);
                    setPickupCoords(pt);
                    setPinMode('destination');
                  } else {
                    setDestinationAddress(addr);
                    setDestinationCoords(pt);
                  }
                  setRouteMetrics(null);
                }}
                onRouteComputed={(meters, seconds) => setRouteMetrics({ meters, seconds })}
                heightClass="h-[440px] lg:h-[640px]"
                lang={lang}
              />

              {fareEstimate && activeSubView === 'ride' && (
                <div className="absolute bottom-3 left-3 z-10 rounded-xl bg-white/95 backdrop-blur border border-stone-200 px-4 py-2.5 shadow-md flex items-center gap-4 text-xs">
                  <div>
                    <span className="text-stone-500 block text-[10px]">{t.booking.distance}</span>
                    <span className="font-bold font-mono text-stone-900">{fareEstimate.distanceKm} km</span>
                  </div>
                  <div className="h-6 w-px bg-stone-200" />
                  <div>
                    <span className="text-stone-500 block text-[10px]">{t.booking.estTime}</span>
                    <span className="font-bold font-mono text-stone-900">~{fareEstimate.estimatedMinutes} min</span>
                  </div>
                  <div className="h-6 w-px bg-stone-200" />
                  <div>
                    <span className="text-stone-500 block text-[10px]">{t.booking.suggested}</span>
                    <span className="font-bold font-mono text-emerald-700">
                      {formatNPR(
                        vehicleType === 'bike'
                          ? fareEstimate.bikeFareNPR
                          : fareEstimate.carFareNPR
                      )}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MY TRIPS VIEW */}
      {activeSubView === 'trips' && (
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8">
          <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-stone-900">{t.trips.title}</h2>
              <button
                type="button"
                onClick={() => onSubViewChange('ride')}
                className="rounded-lg bg-stone-900 px-3.5 py-2 text-xs font-semibold text-white"
              >
                {t.trips.bookRide}
              </button>
            </div>
            {!firebaseClients ? (
              <div className="rounded-xl bg-stone-50 border border-stone-200 p-5 text-sm text-stone-600 flex items-center justify-between gap-4">
                <span>{t.trips.connectFirebase}</span>
                <button
                  type="button"
                  onClick={onOpenFirebaseModal}
                  className="rounded-lg bg-[#C81E32] px-3.5 py-2 text-xs font-semibold text-white shrink-0"
                >
                  {t.trips.connectBtn}
                </button>
              </div>
            ) : !authUser ? (
              <div className="rounded-xl bg-stone-50 border border-stone-200 p-5 text-sm text-stone-600 flex items-center justify-between gap-4">
                <span>{t.trips.signInPrompt}</span>
                <button
                  type="button"
                  onClick={onOpenAuthModal}
                  className="rounded-lg bg-stone-900 px-3.5 py-2 text-xs font-semibold text-white shrink-0"
                >
                  {t.nav.signIn}
                </button>
              </div>
            ) : rideHistory.length === 0 ? (
              <p className="text-sm text-stone-500">{t.trips.empty}</p>
            ) : (
              <ul className="divide-y divide-stone-100">
                {rideHistory.map((r) => (
                  <li key={r.rideId} className="py-3.5 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-semibold text-stone-900">
                        {r.pickupAddress} → {r.destinationAddress}
                      </p>
                      <p className="text-xs text-stone-500 mt-0.5">
                        {r.vehicleType.toUpperCase()} · {STATUS_LABELS[r.status]} ·{' '}
                        {formatNPR(r.agreedFareNPR ?? r.customerOfferNPR)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveRideId(r.rideId);
                        onSubViewChange('tracking');
                      }}
                      className="rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-semibold text-stone-800 hover:bg-stone-50 shrink-0"
                    >
                      {t.trips.trackDetails}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* RIDER ACCOUNT VIEW */}
      {activeSubView === 'profile' && (
        <div className="max-w-lg mx-auto px-4 py-8">
          <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-5">
            <div>
              <h2 className="text-xl font-bold text-stone-900 flex items-center gap-2">
                <User className="w-5 h-5 text-[#C81E32]" />
                {t.account.title}
              </h2>
              <p className="text-xs text-stone-500 mt-1">{t.account.subtitle}</p>
            </div>

            {/* App Language Option (English / नेपाली) */}
            {onLangChange && (
              <div className="rounded-xl bg-stone-50 border border-stone-200 p-4 space-y-2">
                <p className="text-xs font-semibold text-stone-700">{t.account.languageTitle}</p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onLangChange('en')}
                    className={`rounded-lg py-2 text-xs font-semibold border transition-colors ${
                      lang === 'en'
                        ? 'bg-stone-900 text-white border-stone-900'
                        : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-100'
                    }`}
                  >
                    {t.account.englishBtn}
                  </button>
                  <button
                    type="button"
                    onClick={() => onLangChange('ne')}
                    className={`rounded-lg py-2 text-xs font-semibold border transition-colors ${
                      lang === 'ne'
                        ? 'bg-[#C81E32] text-white border-[#C81E32]'
                        : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-100'
                    }`}
                  >
                    {t.account.nepaliBtn}
                  </button>
                </div>
              </div>
            )}

            {!firebaseClients ? (
              <div className="space-y-3 text-sm text-stone-600 rounded-xl border border-stone-200 p-4 bg-stone-50">
                <p>{t.account.connectPrompt}</p>
                <button
                  type="button"
                  onClick={onOpenFirebaseModal}
                  className="w-full rounded-xl bg-[#C81E32] px-4 py-2.5 text-xs font-semibold text-white"
                >
                  {t.account.connectBtn}
                </button>
              </div>
            ) : !authUser ? (
              <div className="space-y-3 text-sm text-stone-600 rounded-xl border border-stone-200 p-4 bg-stone-50">
                <p>{t.account.signedOutPrompt}</p>
                <button
                  type="button"
                  onClick={() => void handleGoogleSignIn()}
                  disabled={authLoading}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white py-2.5 text-xs font-semibold text-stone-900 hover:bg-stone-50"
                >
                  {t.auth.continueGoogle}
                </button>
                <button
                  type="button"
                  onClick={onOpenAuthModal}
                  className="w-full rounded-xl bg-stone-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#C81E32]"
                >
                  {t.account.openAuthBtn}
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">{t.account.email}</label>
                  <input
                    type="text"
                    readOnly
                    value={authUser.email ?? profile?.email ?? ''}
                    className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2 text-sm text-stone-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">{t.account.fullName}</label>
                  <input
                    type="text"
                    value={profileNameDraft}
                    onChange={(e) => setProfileNameDraft(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">{t.account.phone}</label>
                  <input
                    type="text"
                    value={profilePhoneDraft}
                    onChange={(e) => setProfilePhoneDraft(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm"
                  />
                </div>
                <p className="text-xs text-stone-500 font-mono">
                  <CheckCircle2 className="w-3.5 h-3.5 inline mr-1 text-emerald-700" />
                  {t.account.e2eeKey}: {profile?.e2eePublicKey ? `${profile.e2eePublicKey.slice(0, 26)}...` : t.account.e2eeActive}
                </p>
                {profileSavedMsg && <p className="text-xs text-emerald-700">{profileSavedMsg}</p>}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      void updateDoc(doc(firebaseClients.db, 'users', authUser.uid), {
                        name: profileNameDraft.trim(),
                        phone: profilePhoneDraft.trim(),
                        updatedAt: serverTimestamp(),
                      }).then(() => setProfileSavedMsg(t.account.savedMsg));
                    }}
                    className="rounded-xl bg-stone-900 px-4 py-2.5 text-xs font-semibold text-white"
                  >
                    {t.account.saveChanges}
                  </button>
                  <button
                    type="button"
                    onClick={() => onSubViewChange('trips')}
                    className="rounded-xl border border-stone-300 px-3.5 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-50"
                  >
                    {t.account.viewTrips}
                  </button>
                  <button
                    type="button"
                    onClick={() => void signOut(firebaseClients.auth)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 px-3.5 py-2 text-xs font-semibold text-red-700"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    {t.account.logOut}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Rider Sign-In / Registration Modal */}
      {authModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-stone-200 shadow-2xl p-6 space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[11px] font-mono text-[#C81E32]">{t.auth.eyebrow}</p>
                <h2 className="text-xl font-bold text-stone-900 mt-0.5">
                  {authMode === 'login'
                    ? t.auth.loginTitle
                    : authMode === 'register'
                    ? t.auth.registerTitle
                    : t.auth.forgotTitle}
                </h2>
              </div>
              <button type="button" onClick={onCloseAuthModal} className="p-1 text-stone-400 hover:text-stone-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            {!firebaseClients ? (
              <div className="space-y-3 text-sm text-stone-600">
                <p>{t.auth.connectPrompt}</p>
                <button
                  type="button"
                  onClick={() => {
                    onCloseAuthModal();
                    onOpenFirebaseModal();
                  }}
                  className="w-full rounded-xl bg-[#C81E32] py-2.5 text-xs font-semibold text-white"
                >
                  {t.account.connectBtn}
                </button>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => void handleGoogleSignIn()}
                  disabled={authLoading}
                  className="w-full inline-flex items-center justify-center gap-2.5 rounded-xl border border-stone-300 bg-white py-2.5 text-sm font-semibold text-stone-900 hover:bg-stone-50 disabled:opacity-50"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.09.73-2.49 1.16-4.22 1.16-3.24 0-5.99-2.19-6.97-5.13H1.03v3.14C3.04 21.15 7.21 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.03 14.02c-.25-.73-.39-1.51-.39-2.32s.14-1.59.39-2.32V6.24H1.03C.37 7.56 0 9.04 0 11.7s.37 4.14 1.03 5.46l4-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.65c1.79 0 3.4.62 4.67 1.83l3.5-3.5C18.07 1.09 15.3 0 12 0 7.21 0 3.04 2.85 1.03 7.04l4 3.14c.98-2.94 3.73-5.53 6.97-5.53Z"
                    />
                  </svg>
                  {t.auth.continueGoogle}
                </button>

                <div className="flex items-center gap-3 text-[11px] font-mono text-stone-400">
                  <div className="h-px flex-1 bg-stone-200" />
                  <span>{t.auth.orEmail}</span>
                  <div className="h-px flex-1 bg-stone-200" />
                </div>

                <form onSubmit={(e) => void handleAuthSubmit(e)} className="space-y-3">
                  {authMode === 'register' && (
                    <>
                      <input
                        type="text"
                        required
                        value={regName}
                        onChange={(e) => setRegName(e.target.value)}
                        placeholder={t.auth.fullNamePlaceholder}
                        className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
                      />
                      <input
                        type="tel"
                        required
                        value={regPhone}
                        onChange={(e) => setRegPhone(e.target.value)}
                        placeholder={t.auth.phonePlaceholder}
                        className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
                      />
                    </>
                  )}
                  <input
                    type="email"
                    required
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder={t.auth.emailPlaceholder}
                    className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
                  />
                  {authMode !== 'forgot' && (
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder={t.auth.passwordPlaceholder}
                      className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
                    />
                  )}
                  {authError && <p className="text-xs text-red-700">{authError}</p>}
                  {authInfo && <p className="text-xs text-emerald-700">{authInfo}</p>}
                  <button
                    type="submit"
                    disabled={authLoading}
                    className="w-full rounded-xl bg-stone-900 py-3 text-sm font-bold text-white hover:bg-[#C81E32] disabled:opacity-50"
                  >
                    {authLoading
                      ? t.auth.pleaseWait
                      : authMode === 'login'
                      ? t.auth.signInEmail
                      : authMode === 'register'
                      ? t.auth.signUpEmail
                      : t.auth.sendReset}
                  </button>
                </form>

                <div className="flex items-center justify-between text-xs text-stone-600 pt-2 border-t border-stone-100">
                  <button
                    type="button"
                    onClick={() => setAuthMode(authMode === 'login' ? 'register' : 'login')}
                    className="hover:text-stone-900 font-medium"
                  >
                    {authMode === 'login' ? t.auth.switchToRegister : t.auth.switchToLogin}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuthMode('forgot')}
                    className="hover:text-stone-900"
                  >
                    {t.auth.forgotLink}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </MapsProviderWrapper>
  );
}

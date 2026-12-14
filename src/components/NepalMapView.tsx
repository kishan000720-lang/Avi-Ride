import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  Map as GoogleMap,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { MapPin, Navigation, Search, X } from 'lucide-react';
import { NEPAL_LOCATIONS } from '../lib/nepalLocations';
import { getAppStrings, type AppLang } from '../lib/i18n';

export interface LatLngPoint {
  lat: number;
  lng: number;
}

interface NepalMapViewProps {
  apiKey: string;
  pickup: LatLngPoint | null;
  destination: LatLngPoint | null;
  driverLocation?: LatLngPoint | null;
  pinMode: 'pickup' | 'destination';
  onPinModeChange: (mode: 'pickup' | 'destination') => void;
  onMapClickPin: (coords: LatLngPoint) => void;
  onSelectNamedLocation?: (address: string, coords: LatLngPoint, target: 'pickup' | 'destination') => void;
  onRouteComputed?: (distanceMeters: number, durationSeconds: number) => void;
  heightClass?: string;
  lang?: AppLang;
}

interface MapPolylineInstance {
  setOptions(opts: { strokeColor?: string; strokeWeight?: number }): void;
  setMap(map: unknown): void;
}

interface ComputedRouteInstance {
  createPolylines(): MapPolylineInstance[];
  viewport?: unknown;
  distanceMeters?: number;
  durationMillis?: number;
}

interface RoutesLibraryLike {
  Route: {
    computeRoutes(req: Record<string, unknown>): Promise<{ routes?: ComputedRouteInstance[] }>;
  };
}

interface PlacePredictionLike {
  placeId: string;
  text: { text: string };
  toPlace(): {
    fetchFields(opts: { fields: string[] }): Promise<void>;
    formattedAddress?: string;
    displayName?: string;
    location?: { lat(): number; lng(): number } | null;
  };
}

interface PlacesLibraryLike {
  AutocompleteSessionToken: new () => object;
  AutocompleteSuggestion: {
    fetchAutocompleteSuggestions(req: Record<string, unknown>): Promise<{
      suggestions: Array<{ placePrediction?: PlacePredictionLike }>;
    }>;
  };
}

function RoutePolylineLayer({
  pickup,
  destination,
  driverLocation,
  onRouteComputed,
}: {
  pickup: LatLngPoint | null;
  destination: LatLngPoint | null;
  driverLocation?: LatLngPoint | null;
  onRouteComputed?: (distanceMeters: number, durationSeconds: number) => void;
}) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes') as unknown as RoutesLibraryLike | null;
  const polylinesRef = useRef<MapPolylineInstance[]>([]);
  const driverPolylineRef = useRef<MapPolylineInstance[]>([]);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const onRouteRef = useRef(onRouteComputed);

  useEffect(() => {
    onRouteRef.current = onRouteComputed;
  });

  const pickupKey = pickup ? `${pickup.lat.toFixed(5)},${pickup.lng.toFixed(5)}` : '';
  const destKey = destination ? `${destination.lat.toFixed(5)},${destination.lng.toFixed(5)}` : '';
  const driverKey = driverLocation
    ? `${driverLocation.lat.toFixed(5)},${driverLocation.lng.toFixed(5)}`
    : '';

  useEffect(() => {
    if (!pickupKey || !destKey || !routesLib || !map) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;
      return;
    }

    const requestKey = `${pickupKey}->${destKey}`;
    if (lastFetchedKeyRef.current === requestKey) return;
    lastFetchedKeyRef.current = requestKey;

    let cancelled = false;

    const pCoords = pickupKey.split(',').map(Number);
    const dCoords = destKey.split(',').map(Number);

    routesLib.Route.computeRoutes({
      origin: { lat: pCoords[0], lng: pCoords[1] },
      destination: { lat: dCoords[0], lng: dCoords[1] },
      travelMode: 'DRIVING',
      fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
    })
      .then(({ routes }) => {
        if (cancelled) return;
        polylinesRef.current.forEach((p) => p.setMap(null));
        polylinesRef.current = [];

        if (!routes || routes.length === 0) return;
        const primary = routes[0];
        const lines = primary.createPolylines();
        lines.forEach((line) => {
          line.setOptions({ strokeColor: '#C81E32', strokeWeight: 5 });
          line.setMap(map);
        });
        polylinesRef.current = lines;

        if (primary.viewport) {
          (map as unknown as { fitBounds?: (vp: unknown) => void }).fitBounds?.(primary.viewport);
        }

        if (primary.distanceMeters && primary.durationMillis) {
          onRouteRef.current?.(primary.distanceMeters, Math.round(primary.durationMillis / 1000));
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          console.error('Routes computation error:', err);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [routesLib, map, pickupKey, destKey]);

  useEffect(() => {
    driverPolylineRef.current.forEach((p) => p.setMap(null));
    driverPolylineRef.current = [];

    if (!driverKey || !pickupKey || !routesLib || !map) return;
    let cancelled = false;

    const drCoords = driverKey.split(',').map(Number);
    const pCoords = pickupKey.split(',').map(Number);

    routesLib.Route.computeRoutes({
      origin: { lat: drCoords[0], lng: drCoords[1] },
      destination: { lat: pCoords[0], lng: pCoords[1] },
      travelMode: 'DRIVING',
      fields: ['path'],
    })
      .then(({ routes }) => {
        if (cancelled || !routes?.[0]) return;
        const lines = routes[0].createPolylines();
        lines.forEach((line) => {
          line.setOptions({ strokeColor: '#1D4ED8', strokeWeight: 4 });
          line.setMap(map);
        });
        driverPolylineRef.current = lines;
      })
      .catch((err: unknown) => console.error('Driver approach route error:', err));

    return () => {
      cancelled = true;
    };
  }, [routesLib, map, driverKey, pickupKey]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      driverPolylineRef.current.forEach((p) => p.setMap(null));
    };
  }, []);

  return null;
}

export interface NepalSuggestion {
  placeId: string;
  text: string;
  prediction: PlacePredictionLike;
}

export function NepalPlacesSearchInput({
  label,
  value,
  placeholder,
  onChange,
  onPlaceResolved,
}: {
  label: string;
  value: string;
  placeholder: string;
  onChange: (val: string) => void;
  onPlaceResolved: (address: string, coords: LatLngPoint) => void;
}) {
  const placesLib = useMapsLibrary('places') as unknown as PlacesLibraryLike | null;
  const [suggestions, setSuggestions] = useState<NepalSuggestion[]>([]);
  const [error, setError] = useState<string | null>(null);
  const sessionTokenRef = useRef<object | null>(null);
  const lastFetchedRef = useRef<string | null>(null);

  useEffect(() => {
    if (!placesLib) return;
    const trimmed = value.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      setError(null);
      return;
    }
    if (lastFetchedRef.current === trimmed) return;

    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      lastFetchedRef.current = trimmed;
      if (!sessionTokenRef.current) {
        sessionTokenRef.current = new placesLib.AutocompleteSessionToken();
      }
      placesLib.AutocompleteSuggestion.fetchAutocompleteSuggestions({
        input: trimmed,
        includedRegionCodes: ['NP'],
        sessionToken: sessionTokenRef.current,
      })
        .then((res) => {
          if (cancelled) return;
          const items: NepalSuggestion[] = res.suggestions
            .filter((s) => Boolean(s.placePrediction))
            .slice(0, 5)
            .map((s) => ({
              placeId: s.placePrediction!.placeId,
              text: s.placePrediction!.text.text,
              prediction: s.placePrediction!,
            }));
          setSuggestions(items);
          setError(null);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          setSuggestions([]);
          setError(err instanceof Error ? err.message : 'Unable to fetch Nepal places.');
        });
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [placesLib, value]);

  const handleSelect = async (item: NepalSuggestion) => {
    try {
      const place = item.prediction.toPlace();
      await place.fetchFields({ fields: ['formattedAddress', 'displayName', 'location'] });
      const loc = place.location;
      if (loc) {
        const address = place.formattedAddress || place.displayName || item.text;
        lastFetchedRef.current = address;
        setSuggestions([]);
        sessionTokenRef.current = null;
        onPlaceResolved(address, { lat: loc.lat(), lng: loc.lng() });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch place coordinates.');
    }
  };

  return (
    <div className="relative">
      <label className="block text-xs font-medium text-stone-600 mb-1">{label}</label>
      <div className="relative flex items-center">
        <Search className="w-4 h-4 text-stone-400 absolute left-3 pointer-events-none" />
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="w-full rounded-xl border border-stone-300 bg-stone-50 pl-9 pr-8 py-2.5 text-sm text-stone-900 focus:bg-white focus:border-[#C81E32] focus:outline-none"
        />
        {value && (
          <button
            type="button"
            onClick={() => {
              onChange('');
              setSuggestions([]);
            }}
            className="absolute right-2.5 text-stone-400 hover:text-stone-700"
            aria-label="Clear search"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
      {error && <p className="mt-1 text-xs text-red-700">{error}</p>}
      {suggestions.length > 0 && (
        <ul className="absolute z-30 mt-1 w-full rounded-xl border border-stone-200 bg-white shadow-xl divide-y divide-stone-100">
          {suggestions.map((s) => (
            <li key={s.placeId}>
              <button
                type="button"
                onClick={() => void handleSelect(s)}
                className="w-full text-left px-3.5 py-2.5 text-xs text-stone-800 hover:bg-stone-50"
              >
                {s.text}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function MapSearchOverlay({
  pinMode,
  lang,
  onSelectLocation,
}: {
  pinMode: 'pickup' | 'destination';
  lang: AppLang;
  onSelectLocation: (address: string, coords: LatLngPoint, target: 'pickup' | 'destination') => void;
}) {
  const t = getAppStrings(lang);
  const [queryText, setQueryText] = useState('');
  const [open, setOpen] = useState(false);

  const matches = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    if (!q) return NEPAL_LOCATIONS.slice(0, 6);
    return NEPAL_LOCATIONS.filter(
      (loc) =>
        loc.name.toLowerCase().includes(q) ||
        loc.district.toLowerCase().includes(q) ||
        loc.province.toLowerCase().includes(q)
    ).slice(0, 6);
  }, [queryText]);

  return (
    <div className="relative w-full sm:w-72">
      <div className="flex items-center rounded-xl border border-stone-200 bg-white/95 backdrop-blur px-3 py-1.5 shadow-sm">
        <Search className="w-3.5 h-3.5 text-stone-500 shrink-0 mr-2" />
        <input
          type="text"
          value={queryText}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQueryText(e.target.value);
            setOpen(true);
          }}
          placeholder={t.map.searchPlaceholder}
          className="w-full bg-transparent text-xs text-stone-900 placeholder:text-stone-500 focus:outline-none"
        />
        {queryText && (
          <button
            type="button"
            onClick={() => setQueryText('')}
            className="text-stone-400 hover:text-stone-700 ml-1"
            aria-label="Clear map search"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {open && (
        <div className="absolute right-0 mt-1 w-full rounded-xl border border-stone-200 bg-white shadow-xl max-h-56 overflow-y-auto divide-y divide-stone-100 z-30">
          <div className="px-3 py-1.5 bg-stone-50 text-[10px] font-mono text-stone-500 flex items-center justify-between">
            <span>{pinMode === 'pickup' ? t.map.settingPickup : t.map.settingDest}</span>
            <button type="button" onClick={() => setOpen(false)} className="hover:text-stone-900">
              {t.booking.close}
            </button>
          </div>
          {matches.map((loc) => (
            <button
              key={loc.id}
              type="button"
              onClick={() => {
                onSelectLocation(
                  `${loc.name}, ${loc.district}`,
                  { lat: loc.lat, lng: loc.lng },
                  pinMode
                );
                setQueryText(`${loc.name}, ${loc.district}`);
                setOpen(false);
              }}
              className="w-full text-left px-3 py-2 hover:bg-stone-50 flex items-center justify-between gap-2"
            >
              <div>
                <p className="text-xs font-medium text-stone-900">{loc.name}</p>
                <p className="text-[10px] text-stone-500">
                  {loc.district} · {loc.province}
                </p>
              </div>
              <MapPin className="w-3.5 h-3.5 text-[#C81E32] shrink-0" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Interactive Nepal SVG Coordinate Map used when VITE_GOOGLE_MAPS_API_KEY is not configured.
 * Projects true Nepal latitude/longitude bounds (26.25..30.35 N, 80.0..88.3 E) or dynamically
 * zooms onto active pickup/destination coordinates so users can drop pins and visualize routes.
 */
function InteractiveNepalVectorMap({
  pickup,
  destination,
  driverLocation,
  pinMode,
  onPinModeChange,
  onMapClickPin,
  onSelectNamedLocation,
  heightClass = 'h-[440px] lg:h-[580px]',
  lang = 'en',
}: {
  pickup: LatLngPoint | null;
  destination: LatLngPoint | null;
  driverLocation?: LatLngPoint | null;
  pinMode: 'pickup' | 'destination';
  onPinModeChange: (mode: 'pickup' | 'destination') => void;
  onMapClickPin: (coords: LatLngPoint) => void;
  onSelectNamedLocation?: (address: string, coords: LatLngPoint, target: 'pickup' | 'destination') => void;
  heightClass?: string;
  lang?: AppLang;
}) {
  const t = getAppStrings(lang);
  const bounds = useMemo(() => {
    const pts = [pickup, destination, driverLocation].filter((p): p is LatLngPoint => Boolean(p));
    if (pts.length === 0) {
      // Kathmandu Valley & Central Nepal default view so streets/chowks are easy to tap
      return { minLat: 27.58, maxLat: 27.78, minLng: 85.22, maxLng: 85.46, isDefaultValley: true };
    }
    const lats = pts.map((p) => p.lat);
    const lngs = pts.map((p) => p.lng);
    const spanLat = Math.max(0.06, Math.max(...lats) - Math.min(...lats));
    const spanLng = Math.max(0.08, Math.max(...lngs) - Math.min(...lngs));
    const padLat = spanLat * 0.45;
    const padLng = spanLng * 0.45;
    return {
      minLat: Math.min(...lats) - padLat,
      maxLat: Math.max(...lats) + padLat,
      minLng: Math.min(...lngs) - padLng,
      maxLng: Math.max(...lngs) + padLng,
      isDefaultValley: false,
    };
  }, [pickup, destination, driverLocation]);

  const toXY = (pt: LatLngPoint) => {
    const x = ((pt.lng - bounds.minLng) / (bounds.maxLng - bounds.minLng)) * 1000;
    const y = (1 - (pt.lat - bounds.minLat) / (bounds.maxLat - bounds.minLat)) * 640;
    return { x, y };
  };

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const normX = (e.clientX - rect.left) / rect.width;
    const normY = (e.clientY - rect.top) / rect.height;
    const lng = bounds.minLng + normX * (bounds.maxLng - bounds.minLng);
    const lat = bounds.maxLat - normY * (bounds.maxLat - bounds.minLat);
    onMapClickPin({ lat, lng });
  };

  const visibleHubs = useMemo(
    () =>
      NEPAL_LOCATIONS.filter(
        (loc) =>
          loc.lat >= bounds.minLat &&
          loc.lat <= bounds.maxLat &&
          loc.lng >= bounds.minLng &&
          loc.lng <= bounds.maxLng
      ).slice(0, 18),
    [bounds]
  );

  const pickupXY = pickup ? toXY(pickup) : null;
  const destXY = destination ? toXY(destination) : null;
  const driverXY = driverLocation ? toXY(driverLocation) : null;

  return (
    <div className={`relative w-full ${heightClass} rounded-2xl overflow-hidden border border-stone-200 bg-[#EEF2EE] select-none`}>
      {/* Floating Pin Mode Switcher & Map Location Search Bar */}
      <div className="absolute top-3 left-3 right-3 z-10 flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1 p-1 bg-white/95 backdrop-blur rounded-xl border border-stone-200 shadow-sm">
          <button
            type="button"
            onClick={() => onPinModeChange('pickup')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              pinMode === 'pickup' ? 'bg-emerald-700 text-white' : 'text-stone-700 hover:bg-stone-100'
            }`}
          >
            <MapPin className="w-3.5 h-3.5 inline mr-1" />
            {t.map.dropPickup}
          </button>
          <button
            type="button"
            onClick={() => onPinModeChange('destination')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              pinMode === 'destination' ? 'bg-[#C81E32] text-white' : 'text-stone-700 hover:bg-stone-100'
            }`}
          >
            <Navigation className="w-3.5 h-3.5 inline mr-1" />
            {t.map.dropDest}
          </button>
        </div>

        {onSelectNamedLocation && (
          <MapSearchOverlay
            pinMode={pinMode}
            lang={lang}
            onSelectLocation={onSelectNamedLocation}
          />
        )}
      </div>

      {/* Interactive SVG Nepal Map Canvas */}
      <svg
        viewBox="0 0 1000 640"
        preserveAspectRatio="xMidYMid slice"
        onClick={handleSvgClick}
        className="w-full h-full cursor-crosshair"
        role="img"
        aria-label="Interactive Nepal Coordinate Route Map"
      >
        <defs>
          <pattern id="roadGrid" width="80" height="80" patternUnits="userSpaceOnUse">
            <path d="M 80 0 L 0 0 0 80" fill="none" stroke="#DDE3DD" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width="1000" height="640" fill="#EDF1EC" />
        <rect width="1000" height="640" fill="url(#roadGrid)" />

        {/* Subtle Bagmati / Valley Road Arteries */}
        <path
          d="M 80 510 Q 320 410, 500 320 T 920 140"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="12"
          strokeLinecap="round"
        />
        <path
          d="M 120 180 Q 430 290, 560 360 T 880 500"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="10"
          strokeLinecap="round"
        />
        <ellipse cx="500" cy="320" rx="235" ry="155" fill="none" stroke="#FFFFFF" strokeWidth="10" />

        {/* Visible Nepal Chowk / Municipality Landmarks */}
        {visibleHubs.map((hub) => {
          const { x, y } = toXY({ lat: hub.lat, lng: hub.lng });
          return (
            <g
              key={hub.id}
              onClick={(e) => {
                e.stopPropagation();
                onMapClickPin({ lat: hub.lat, lng: hub.lng });
              }}
              className="cursor-pointer"
            >
              <circle cx={x} cy={y} r="5" fill="#64748B" opacity="0.65" />
              <text
                x={x + 8}
                y={y + 4}
                fontSize="11"
                fontFamily="Plus Jakarta Sans, sans-serif"
                fill="#334155"
                fontWeight="600"
              >
                {hub.name.split(',')[0]}
              </text>
            </g>
          );
        })}

        {/* Pickup -> Destination Route Curve */}
        {pickupXY && destXY && (
          <path
            d={`M ${pickupXY.x} ${pickupXY.y} Q ${(pickupXY.x + destXY.x) / 2} ${
              Math.min(pickupXY.y, destXY.y) - 48
            } ${destXY.x} ${destXY.y}`}
            fill="none"
            stroke="#C81E32"
            strokeWidth="5"
            strokeLinecap="round"
          />
        )}

        {/* Driver -> Pickup Approach Line */}
        {driverXY && pickupXY && (
          <line
            x1={driverXY.x}
            y1={driverXY.y}
            x2={pickupXY.x}
            y2={pickupXY.y}
            stroke="#1D4ED8"
            strokeWidth="4"
            strokeDasharray="8 6"
          />
        )}

        {/* Pickup Pin */}
        {pickupXY && (
          <g transform={`translate(${pickupXY.x}, ${pickupXY.y})`}>
            <circle r="14" fill="#0F766E" opacity="0.2" />
            <circle r="8" fill="#0F766E" stroke="#FFFFFF" strokeWidth="3" />
            <text y="-14" textAnchor="middle" fontSize="11" fontWeight="700" fill="#065F46">
              PICKUP
            </text>
          </g>
        )}

        {/* Destination Pin */}
        {destXY && (
          <g transform={`translate(${destXY.x}, ${destXY.y})`}>
            <circle r="14" fill="#C81E32" opacity="0.2" />
            <rect x="-7" y="-7" width="14" height="14" rx="3" fill="#C81E32" stroke="#FFFFFF" strokeWidth="3" />
            <text y="-14" textAnchor="middle" fontSize="11" fontWeight="700" fill="#9F1239">
              DROP-OFF
            </text>
          </g>
        )}

        {/* Live Driver Marker */}
        {driverXY && (
          <g transform={`translate(${driverXY.x}, ${driverXY.y})`}>
            <circle r="16" fill="#1D4ED8" opacity="0.22" />
            <circle r="9" fill="#1D4ED8" stroke="#FFFFFF" strokeWidth="3" />
            <text y="-15" textAnchor="middle" fontSize="11" fontWeight="700" fill="#1E3A8A">
              DRIVER
            </text>
          </g>
        )}
      </svg>

      {/* Bottom Corner Attribution / Key Hint */}
      <div className="hidden sm:block absolute bottom-3 right-3 z-10 rounded-lg bg-white/90 backdrop-blur border border-stone-200 px-3 py-1.5 text-[11px] text-stone-600 shadow-sm">
        {t.map.hint}
      </div>
    </div>
  );
}

export function NepalMapCanvas({
  apiKey,
  pickup,
  destination,
  driverLocation,
  pinMode,
  onPinModeChange,
  onMapClickPin,
  onSelectNamedLocation,
  onRouteComputed,
  heightClass = 'h-[440px] lg:h-[580px]',
  lang = 'en',
}: NepalMapViewProps) {
  const t = getAppStrings(lang);

  const handleMapClick = useCallback(
    (ev: { detail: { latLng?: { lat: number; lng: number } | null } }) => {
      const pt = ev.detail.latLng;
      if (pt) {
        onMapClickPin({ lat: pt.lat, lng: pt.lng });
      }
    },
    [onMapClickPin]
  );

  if (!apiKey) {
    return (
      <InteractiveNepalVectorMap
        pickup={pickup}
        destination={destination}
        driverLocation={driverLocation}
        pinMode={pinMode}
        onPinModeChange={onPinModeChange}
        onMapClickPin={onMapClickPin}
        onSelectNamedLocation={onSelectNamedLocation}
        heightClass={heightClass}
        lang={lang}
      />
    );
  }

  return (
    <div className={`relative w-full ${heightClass} rounded-2xl overflow-hidden border border-stone-200`}>
      <div className="absolute top-3 left-3 right-3 z-10 flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1 p-1 bg-white/95 backdrop-blur rounded-xl border border-stone-200 shadow-sm">
          <button
            type="button"
            onClick={() => onPinModeChange('pickup')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              pinMode === 'pickup' ? 'bg-emerald-700 text-white' : 'text-stone-700 hover:bg-stone-100'
            }`}
          >
            <MapPin className="w-3.5 h-3.5 inline mr-1" />
            {t.map.dropPickup}
          </button>
          <button
            type="button"
            onClick={() => onPinModeChange('destination')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              pinMode === 'destination' ? 'bg-[#C81E32] text-white' : 'text-stone-700 hover:bg-stone-100'
            }`}
          >
            <Navigation className="w-3.5 h-3.5 inline mr-1" />
            {t.map.dropDest}
          </button>
        </div>

        {onSelectNamedLocation && (
          <MapSearchOverlay
            pinMode={pinMode}
            lang={lang}
            onSelectLocation={onSelectNamedLocation}
          />
        )}
      </div>

      <GoogleMap
        mapId="DEMO_MAP_ID"
        defaultCenter={pickup ?? { lat: 27.7172, lng: 85.324 }}
        defaultZoom={13}
        gestureHandling="greedy"
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        onClick={handleMapClick}
        style={{ width: '100%', height: '100%' }}
      >
        {pickup && (
          <AdvancedMarker position={pickup} title="Pickup Location">
            <Pin background="#0F766E" borderColor="#065F46" glyphColor="#FFFFFF" glyphText="P" />
          </AdvancedMarker>
        )}
        {destination && (
          <AdvancedMarker position={destination} title="Destination">
            <Pin background="#C81E32" borderColor="#9F1239" glyphColor="#FFFFFF" glyphText="D" />
          </AdvancedMarker>
        )}
        {driverLocation && (
          <AdvancedMarker position={driverLocation} title="Assigned Driver Live GPS">
            <Pin background="#1D4ED8" borderColor="#1E3A8A" glyphColor="#FFFFFF" glyphText="R" />
          </AdvancedMarker>
        )}
        <RoutePolylineLayer
          pickup={pickup}
          destination={destination}
          driverLocation={driverLocation}
          onRouteComputed={onRouteComputed}
        />
      </GoogleMap>
    </div>
  );
}

export function MapsProviderWrapper({
  apiKey,
  lang = 'en',
  children,
}: {
  apiKey: string;
  lang?: AppLang;
  children: React.ReactNode;
}) {
  if (!apiKey) return <>{children}</>;
  return (
    <APIProvider apiKey={apiKey} language={lang} region="NP">
      {children}
    </APIProvider>
  );
}

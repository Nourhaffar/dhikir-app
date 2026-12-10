import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import * as Location from 'expo-location';
import {
  Check,
  Crosshair,
  MagnifyingGlass,
  MapPin,
  Minus,
  Plus,
  X,
} from 'phosphor-react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { useSettings } from '../store/useSettings';
import type { ThemeColors } from '../theme/colors';
import { useTheme } from '../theme/ThemeProvider';
import { fontFamilies } from '../theme/typography';
import { toArabicDigits } from '../utils/arabicDigits';

export interface AddressFormValues {
  address_id?: number;
  name: string;
  latitude: number;
  longitude: number;
  radius: number;
}

export interface AddressMapFormModalProps {
  visible: boolean;
  initialAddress?: AddressFormValues | null;
  onClose: () => void;
  onSave: (values: AddressFormValues) => Promise<void> | void;
}

interface NominatimResult {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
}

const DEFAULT_COORDS = {
  latitude: 21.4225,
  longitude: 39.8262,
};

const DEFAULT_RADIUS = 200;
const MIN_RADIUS = 0;
const MAX_SLIDER_RADIUS = 2000;
const MAX_MAP_RADIUS = 5000;
const RADIUS_STEP = 50;

const RADIUS_PRESETS: ReadonlyArray<{ value: number; label: string }> = [
  { value: 0, label: '٠ م' },
  { value: 100, label: '١٠٠ م' },
  { value: 200, label: '٢٠٠ م' },
  { value: 500, label: '٥٠٠ م' },
  { value: 1000, label: '١ كم' },
  { value: 2000, label: '٢ كم' },
];

const PALETTE_PRIMARY_CONTAINER = '#E6F0EA';
const PALETTE_SURFACE_MUTED = '#F4F0E8';

function formatRadiusLabel(meters: number): string {
  if (meters >= 1000) {
    const km = meters / 1000;
    const formatted = Number.isInteger(km) ? String(km) : km.toFixed(1);
    return `${toArabicDigits(formatted)} كم`;
  }
  return `${toArabicDigits(meters)} متر`;
}

function clampRadius(value: number, max = MAX_MAP_RADIUS): number {
  const clamped = Math.min(max, Math.max(MIN_RADIUS, value));
  return Math.round(clamped / 10) * 10;
}

function buildLeafletHtml(
  initialLat: number,
  initialLng: number,
  initialRadius: number,
  isDark: boolean
): string {
  const tileUrl = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
  const strokeColor = isDark ? '#289A60' : '#0F5132';
  const fillColor = isDark ? '#289A60' : '#0F5132';
  const bgColor = isDark ? '#0B1410' : '#F8F4EC';
  const darkMapCss = isDark
    ? `
    .leaflet-tile-pane {
      filter: invert(100%) hue-rotate(180deg) brightness(95%) contrast(90%);
    }
    .leaflet-control-attribution {
      background: rgba(11, 20, 16, 0.8) !important;
      color: #B7C9BF !important;
    }
    .leaflet-control-attribution a {
      color: #52C48A !important;
    }
    .leaflet-bar a {
      background-color: #13221B !important;
      color: #EAF3EE !important;
      border-color: #243C31 !important;
    }`
    : '';

  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <style>
    * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
    html, body, #map, .leaflet-container {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      background: ${bgColor} !important;
      overflow: hidden;
      font-family: system-ui, -apple-system, sans-serif;
    }
    .leaflet-control-attribution {
      font-size: 9px !important;
      opacity: 0.7;
    }${darkMapCss}
    .dhikr-pin {
      width: 34px;
      height: 34px;
      display: flex;
      align-items: center;
      justify-content: center;
      filter: drop-shadow(0 3px 6px rgba(0, 0, 0, 0.35));
    }
    .radius-handle {
      width: 24px;
      height: 24px;
      border-radius: 12px;
      background: #FFFFFF;
      border: 3px solid ${strokeColor};
      box-shadow: 0 2px 6px rgba(0, 0, 0, 0.32);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 11px;
      font-weight: 700;
      color: ${strokeColor};
      line-height: 1;
    }
  </style>
</head>
<body>
  <div id="map"></div>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" onerror="window.__leafletLoadError = true;"></script>
  <script>
    (function () {
      var currentLat = ${initialLat};
      var currentLng = ${initialLng};
      var currentRadius = ${initialRadius};
      var minRadius = ${MIN_RADIUS};
      var maxRadius = ${MAX_MAP_RADIUS};
      var isDraggingHandle = false;

      function postToRN(payload) {
        if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
          window.ReactNativeWebView.postMessage(JSON.stringify(payload));
        }
      }

      if (window.__leafletLoadError || typeof L === 'undefined') {
        postToRN({ type: 'error', message: 'Leaflet failed to load' });
        return;
      }

      var map = L.map('map', {
        center: [currentLat, currentLng],
        zoom: 16,
        zoomControl: true,
        attributionControl: true
      });

      L.tileLayer('${tileUrl}', {
        maxZoom: 19,
        subdomains: 'abc',
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
      }).on('tileerror', function () {
        // Fallback silently if a tile fails
      }).addTo(map);

      var pinIcon = L.divIcon({
        className: 'dhikr-pin',
        html: '<svg width="34" height="34" viewBox="0 0 34 34" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M17 2C10.9249 2 6 6.92487 6 13C6 21.25 17 32 17 32C17 32 28 21.25 28 13C28 6.92487 23.0751 2 17 2Z" fill="${strokeColor}" stroke="#FFFFFF" stroke-width="2.5"/><circle cx="17" cy="13" r="4.5" fill="#C9A227"/></svg>',
        iconSize: [34, 34],
        iconAnchor: [17, 32]
      });

      var handleIcon = L.divIcon({
        className: 'radius-handle',
        html: '&#8596;',
        iconSize: [24, 24],
        iconAnchor: [12, 12]
      });

      function eastEdgeLatLng(lat, lng, radiusMeters) {
        var earthRadius = 6378137;
        var cosLat = Math.max(0.01, Math.cos((lat * Math.PI) / 180));
        var dLng = ((radiusMeters / (earthRadius * cosLat)) * 180) / Math.PI;
        return L.latLng(lat, lng + dLng);
      }

      var marker = L.marker([currentLat, currentLng], {
        icon: pinIcon,
        draggable: true,
        zIndexOffset: 500
      }).addTo(map);

      var circle = L.circle([currentLat, currentLng], {
        radius: currentRadius,
        color: '${strokeColor}',
        fillColor: '${fillColor}',
        fillOpacity: 0.18,
        weight: 2.5
      }).addTo(map);

      var handleMarker = L.marker(
        eastEdgeLatLng(currentLat, currentLng, currentRadius),
        {
          icon: handleIcon,
          draggable: true,
          zIndexOffset: 600
        }
      ).addTo(map);

      function syncHandlePosition() {
        if (!isDraggingHandle) {
          handleMarker.setLatLng(eastEdgeLatLng(currentLat, currentLng, currentRadius));
        }
      }

      function updateLocation(lat, lng, shouldPan) {
        currentLat = lat;
        currentLng = lng;
        marker.setLatLng([lat, lng]);
        circle.setLatLng([lat, lng]);
        syncHandlePosition();
        if (shouldPan) {
          map.panTo([lat, lng], { animate: true });
        }
      }

      map.on('click', function (e) {
        updateLocation(e.latlng.lat, e.latlng.lng, true);
        postToRN({
          type: 'locationChanged',
          latitude: e.latlng.lat,
          longitude: e.latlng.lng
        });
      });

      marker.on('drag', function (e) {
        var pos = e.target.getLatLng();
        currentLat = pos.lat;
        currentLng = pos.lng;
        circle.setLatLng(pos);
        syncHandlePosition();
      });

      marker.on('dragend', function (e) {
        var pos = e.target.getLatLng();
        updateLocation(pos.lat, pos.lng, false);
        postToRN({
          type: 'locationChanged',
          latitude: pos.lat,
          longitude: pos.lng
        });
      });

      handleMarker.on('dragstart', function () {
        isDraggingHandle = true;
      });

      handleMarker.on('drag', function (e) {
        var center = L.latLng(currentLat, currentLng);
        var dist = center.distanceTo(e.target.getLatLng());
        var snapped = Math.round(Math.min(maxRadius, Math.max(minRadius, dist)) / 10) * 10;
        currentRadius = snapped;
        circle.setRadius(snapped);
        postToRN({ type: 'radiusChanged', radius: snapped });
      });

      handleMarker.on('dragend', function (e) {
        isDraggingHandle = false;
        var center = L.latLng(currentLat, currentLng);
        var dist = center.distanceTo(e.target.getLatLng());
        var snapped = Math.round(Math.min(maxRadius, Math.max(minRadius, dist)) / 10) * 10;
        currentRadius = snapped;
        circle.setRadius(snapped);
        syncHandlePosition();
        postToRN({ type: 'radiusChanged', radius: snapped });
      });

      window.updateFromRN = function (payload) {
        if (!payload) return;
        var moved = false;
        if (
          typeof payload.latitude === 'number' &&
          typeof payload.longitude === 'number'
        ) {
          currentLat = payload.latitude;
          currentLng = payload.longitude;
          marker.setLatLng([currentLat, currentLng]);
          circle.setLatLng([currentLat, currentLng]);
          moved = true;
        }
        if (typeof payload.radius === 'number') {
          currentRadius = payload.radius;
          circle.setRadius(currentRadius);
        }
        syncHandlePosition();
        if (payload.fitCircle) {
          map.fitBounds(circle.getBounds(), {
            padding: [42, 42],
            maxZoom: 17,
            animate: true
          });
        } else if (moved && payload.pan) {
          map.setView([currentLat, currentLng], Math.max(map.getZoom(), 15), {
            animate: true
          });
        }
      };

      setTimeout(function () {
        map.fitBounds(circle.getBounds(), {
          padding: [42, 42],
          maxZoom: 16,
          animate: false
        });
        postToRN({ type: 'ready' });
      }, 150);
    })();
  </script>
</body>
</html>`;
}

export function AddressMapFormModal({
  visible,
  initialAddress,
  onClose,
  onSave,
}: AddressMapFormModalProps) {
  const { colors, mode } = useTheme();
  const isDark = mode === 'dark';
  const colorStyles = useMemo(
    () => makeColorStyles(colors, isDark),
    [colors, isDark]
  );

  const vibrationEnabled = useSettings((state) => state.haptics === 'true');
  const savedLatStr = useSettings((state) => state.locationLatitude);
  const savedLngStr = useSettings((state) => state.locationLongitude);

  const webViewRef = useRef<WebView<object>>(null);
  const userTouchedMapRef = useRef<boolean>(false);
  const trackWidthRef = useRef<number>(1);

  const fallbackCoords = useMemo(() => {
    const parsedLat = Number(savedLatStr);
    const parsedLng = Number(savedLngStr);
    if (
      Number.isFinite(parsedLat) &&
      Number.isFinite(parsedLng) &&
      parsedLat !== 0 &&
      parsedLng !== 0
    ) {
      return { latitude: parsedLat, longitude: parsedLng };
    }
    return DEFAULT_COORDS;
  }, [savedLatStr, savedLngStr]);

  const [name, setName] = useState<string>('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [latitude, setLatitude] = useState<number>(fallbackCoords.latitude);
  const [longitude, setLongitude] = useState<number>(fallbackCoords.longitude);
  const [radius, setRadius] = useState<number>(DEFAULT_RADIUS);
  const [mapHtmlKey, setMapHtmlKey] = useState<number>(0);
  const [mapReady, setMapReady] = useState<boolean>(false);
  const [mapError, setMapError] = useState<boolean>(false);
  const [locating, setLocating] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searching, setSearching] = useState<boolean>(false);
  const [searchResults, setSearchResults] = useState<NominatimResult[]>([]);

  // Store initial map seed coordinates only when opening the modal so HTML doesn't reload on every tap
  const [initialMapSeed, setInitialMapSeed] = useState<{
    latitude: number;
    longitude: number;
    radius: number;
  }>({
    latitude: fallbackCoords.latitude,
    longitude: fallbackCoords.longitude,
    radius: DEFAULT_RADIUS,
  });

  const triggerHaptic = useCallback(() => {
    if (vibrationEnabled) {
      void Haptics.selectionAsync();
    }
  }, [vibrationEnabled]);

  const pushToWebView = useCallback(
    (payload: {
      latitude?: number;
      longitude?: number;
      radius?: number;
      pan?: boolean;
      fitCircle?: boolean;
    }) => {
      if (Platform.OS === 'web' || !webViewRef.current) {
        return;
      }
      const serialized = JSON.stringify(payload);
      webViewRef.current.injectJavaScript(
        `window.updateFromRN && window.updateFromRN(${serialized}); true;`
      );
    },
    []
  );

  // Reset form state each time the modal opens
  useEffect(() => {
    if (!visible) {
      return;
    }

    userTouchedMapRef.current = false;
    setNameError(null);
    setSearchQuery('');
    setSearchResults([]);
    setMapReady(false);
    setMapError(false);

    if (initialAddress) {
      setName(initialAddress.name);
      setLatitude(initialAddress.latitude);
      setLongitude(initialAddress.longitude);
      setRadius(clampRadius(initialAddress.radius));
      setInitialMapSeed({
        latitude: initialAddress.latitude,
        longitude: initialAddress.longitude,
        radius: clampRadius(initialAddress.radius),
      });
      setMapHtmlKey((prev) => prev + 1);
      return;
    }

    setName('');
    setLatitude(fallbackCoords.latitude);
    setLongitude(fallbackCoords.longitude);
    setRadius(DEFAULT_RADIUS);
    setInitialMapSeed({
      latitude: fallbackCoords.latitude,
      longitude: fallbackCoords.longitude,
      radius: DEFAULT_RADIUS,
    });
    setMapHtmlKey((prev) => prev + 1);

    if (Platform.OS === 'web') {
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        const perm = await Location.getForegroundPermissionsAsync();
        if (perm.status !== Location.PermissionStatus.GRANTED) {
          const req = await Location.requestForegroundPermissionsAsync();
          if (req.status !== Location.PermissionStatus.GRANTED) {
            return;
          }
        }

        const lastKnown = await Location.getLastKnownPositionAsync();
        if (
          !cancelled &&
          lastKnown &&
          !userTouchedMapRef.current
        ) {
          const { latitude: lat, longitude: lng } = lastKnown.coords;
          setLatitude(lat);
          setLongitude(lng);
          pushToWebView({ latitude: lat, longitude: lng, pan: true, fitCircle: true });
        }

        const current = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        if (!cancelled && !userTouchedMapRef.current) {
          const { latitude: lat, longitude: lng } = current.coords;
          setLatitude(lat);
          setLongitude(lng);
          pushToWebView({ latitude: lat, longitude: lng, pan: true, fitCircle: true });
        }
      } catch {
        // Keep fallback coordinates if GPS lookup fails
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [fallbackCoords.latitude, fallbackCoords.longitude, initialAddress, pushToWebView, visible]);

  // Fail fast into offline mode if Leaflet CDN does not respond in time
  useEffect(() => {
    if (!visible || Platform.OS === 'web' || mapReady || mapError) {
      return;
    }
    const timer = setTimeout(() => {
      setMapError(true);
    }, 8000);
    return () => clearTimeout(timer);
  }, [mapError, mapHtmlKey, mapReady, visible]);

  const mapHtml = useMemo(
    () =>
      buildLeafletHtml(
        initialMapSeed.latitude,
        initialMapSeed.longitude,
        initialMapSeed.radius,
        isDark
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mapHtmlKey, isDark]
  );

  const handleWebViewMessage = useCallback((event: WebViewMessageEvent) => {
    try {
      const parsed = JSON.parse(event.nativeEvent.data) as {
        type?: string;
        latitude?: number;
        longitude?: number;
        radius?: number;
      };

      if (parsed.type === 'ready') {
        setMapReady(true);
        setMapError(false);
        return;
      }

      if (parsed.type === 'error') {
        setMapError(true);
        return;
      }

      if (
        parsed.type === 'locationChanged' &&
        typeof parsed.latitude === 'number' &&
        typeof parsed.longitude === 'number'
      ) {
        userTouchedMapRef.current = true;
        setLatitude(parsed.latitude);
        setLongitude(parsed.longitude);
        return;
      }

      if (
        parsed.type === 'radiusChanged' &&
        typeof parsed.radius === 'number'
      ) {
        setRadius(clampRadius(parsed.radius));
      }
    } catch {
      // Ignore malformed messages from WebView
    }
  }, []);

  const updateRadiusFromControl = useCallback(
    (nextRadius: number, fitCircle = false) => {
      const clamped = clampRadius(nextRadius);
      setRadius(clamped);
      pushToWebView({ radius: clamped, fitCircle });
    },
    [pushToWebView]
  );

  const handleLocateMe = useCallback(async () => {
    if (locating) {
      return;
    }

    triggerHaptic();
    if (Platform.OS === 'web') {
      Alert.alert('غير مدعوم', 'تحديد الموقع غير مدعوم على المتصفح.');
      return;
    }

    setLocating(true);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== Location.PermissionStatus.GRANTED) {
        Alert.alert(
          'إذن الموقع مطلوب',
          'يرجى السماح بالوصول إلى الموقع لتحديد موقعك الحالي على الخريطة.'
        );
        return;
      }

      let resolvedCoords: { latitude: number; longitude: number } | null = null;
      try {
        const position = await Promise.race([
          Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.Balanced,
          }),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('Location timeout')), 8000)
          ),
        ]);
        resolvedCoords = position.coords;
      } catch {
        // Offline fallback: use cached device location if live GPS fix is unavailable
        const lastKnown = await Location.getLastKnownPositionAsync();
        if (lastKnown) {
          resolvedCoords = lastKnown.coords;
        }
      }

      if (!resolvedCoords) {
        Alert.alert(
          'تعذر تحديد الموقع',
          'تأكد من تفعيل خدمة الموقع (GPS) ثم حاول مرة أخرى.'
        );
        return;
      }

      const { latitude: lat, longitude: lng } = resolvedCoords;
      userTouchedMapRef.current = true;
      setLatitude(lat);
      setLongitude(lng);
      pushToWebView({ latitude: lat, longitude: lng, pan: true, fitCircle: true });
    } catch {
      Alert.alert(
        'تعذر تحديد الموقع',
        'تعذر الحصول على موقعك الحالي الآن. يمكنك تحديد الموقع يدوياً بالضغط على الخريطة.'
      );
    } finally {
      setLocating(false);
    }
  }, [locating, pushToWebView, triggerHaptic]);

  const handleSearchPlaces = useCallback(async () => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setSearchResults([]);
      return;
    }

    Keyboard.dismiss();
    setSearching(true);
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&limit=5&accept-language=ar&q=${encodeURIComponent(
        trimmed
      )}`;
      const response = await fetch(url, {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'DhikrApp/1.0',
        },
      });
      if (!response.ok) {
        throw new Error('Search request failed');
      }
      const data = (await response.json()) as NominatimResult[];
      setSearchResults(Array.isArray(data) ? data : []);
      if (!Array.isArray(data) || data.length === 0) {
        Alert.alert('لا توجد نتائج', 'لم يتم العثور على مواقع مطابقة لبحثك.');
      }
    } catch {
      Alert.alert(
        'تعذر البحث',
        'يرجى التحقق من الاتصال بالإنترنت أو تحديد الموقع مباشرة على الخريطة.'
      );
    } finally {
      setSearching(false);
    }
  }, [searchQuery]);

  const handleSelectSearchResult = useCallback(
    (result: NominatimResult) => {
      const lat = Number.parseFloat(result.lat);
      const lng = Number.parseFloat(result.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        return;
      }

      triggerHaptic();
      userTouchedMapRef.current = true;
      setLatitude(lat);
      setLongitude(lng);
      setSearchResults([]);
      pushToWebView({ latitude: lat, longitude: lng, pan: true, fitCircle: true });

      if (name.trim().length === 0) {
        const shortName = result.display_name.split('،')[0]?.split(',')[0]?.trim();
        if (shortName) {
          setName(shortName);
          setNameError(null);
        }
      }
    },
    [name, pushToWebView, triggerHaptic]
  );

  // Custom RTL-safe PanResponder slider for 50m .. 2000m
  const handleSliderTouch = useCallback(
    (locationX: number) => {
      const width = trackWidthRef.current;
      if (width <= 0) {
        return;
      }
      const ratio = Math.min(1, Math.max(0, locationX / width));
      const raw = MIN_RADIUS + ratio * (MAX_SLIDER_RADIUS - MIN_RADIUS);
      const stepped = Math.round(raw / RADIUS_STEP) * RADIUS_STEP;
      updateRadiusFromControl(stepped, false);
    },
    [updateRadiusFromControl]
  );

  const sliderPanResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (evt) => {
          handleSliderTouch(evt.nativeEvent.locationX);
        },
        onPanResponderMove: (evt) => {
          handleSliderTouch(evt.nativeEvent.locationX);
        },
        onPanResponderRelease: () => {
          triggerHaptic();
          pushToWebView({ radius, fitCircle: true });
        },
      }),
    [handleSliderTouch, pushToWebView, radius, triggerHaptic]
  );

  const sliderProgressPercent = useMemo(() => {
    const clampedForTrack = Math.min(
      MAX_SLIDER_RADIUS,
      Math.max(MIN_RADIUS, radius)
    );
    return (
      ((clampedForTrack - MIN_RADIUS) / (MAX_SLIDER_RADIUS - MIN_RADIUS)) * 100
    );
  }, [radius]);

  const handleSubmit = useCallback(async () => {
    if (saving) {
      return;
    }

    const trimmedName = name.trim();
    if (trimmedName.length === 0) {
      setNameError('يرجى إدخال اسم العنوان (مثل: المسجد، المنزل، العمل)');
      return;
    }

    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      Alert.alert('تنبيه', 'يرجى تحديد موقع صحيح على الخريطة.');
      return;
    }

    triggerHaptic();
    setSaving(true);
    try {
      await onSave({
        ...(initialAddress?.address_id
          ? { address_id: initialAddress.address_id }
          : {}),
        name: trimmedName,
        latitude,
        longitude,
        radius,
      });
    } finally {
      setSaving(false);
    }
  }, [
    initialAddress?.address_id,
    latitude,
    longitude,
    name,
    onSave,
    radius,
    saving,
    triggerHaptic,
  ]);

  const isEditing = Boolean(initialAddress?.address_id);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
    >
      <SafeAreaView
        edges={['top', 'bottom']}
        style={[styles.container, colorStyles.container]}
      >
        {/* Top Header */}
        <View style={[styles.header, colorStyles.header]}>
          <TouchableOpacity
            onPress={onClose}
            style={[styles.closeBtn, colorStyles.closeBtn]}
            accessibilityRole="button"
            accessibilityLabel="إغلاق"
          >
            <X size={20} weight="bold" color={colors.text} />
          </TouchableOpacity>

          <View style={styles.headerTextGroup}>
            <Text style={[styles.headerTitle, colorStyles.text]}>
              {isEditing ? 'تعديل العنوان على الخريطة' : 'إضافة عنوان جديد'}
            </Text>
            <Text
              style={[styles.headerSubtitle, colorStyles.muted]}
              numberOfLines={1}
            >
              اضغط على الخريطة لتحديد الموقع واسحب الدائرة لاختيار النطاق
            </Text>
          </View>
        </View>

        {/* Search Bar */}
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
        <View style={styles.searchWrapper}>
          <View style={[styles.searchRow, colorStyles.searchBox]}>
            <MagnifyingGlass
              size={18}
              weight="regular"
              color={colors.textMuted}
            />
            <TextInput
              value={searchQuery}
              onChangeText={(text) => {
                setSearchQuery(text);
                if (text.trim().length === 0) {
                  setSearchResults([]);
                }
              }}
              placeholder="ابحث عن مسجد، حي، أو عنوان..."
              placeholderTextColor={colors.textMuted}
              style={[styles.searchInput, colorStyles.text]}
              textAlign="right"
              returnKeyType="search"
              onSubmitEditing={() => void handleSearchPlaces()}
              accessibilityLabel="البحث عن موقع"
            />
            {searchQuery.length > 0 ? (
              <TouchableOpacity
                onPress={() => {
                  setSearchQuery('');
                  setSearchResults([]);
                }}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="مسح البحث"
              >
                <X size={16} weight="bold" color={colors.textMuted} />
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity
              onPress={() => void handleSearchPlaces()}
              disabled={searching || searchQuery.trim().length < 2}
              style={[
                styles.searchSubmitBtn,
                colorStyles.primaryBtn,
                (searching || searchQuery.trim().length < 2) &&
                  styles.btnDisabled,
              ]}
              accessibilityRole="button"
              accessibilityLabel="بحث"
            >
              {searching ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.searchSubmitText}>بحث</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>

        {/* Interactive Map Container */}
        <View style={[styles.mapContainer, colorStyles.mapContainer]}>
          {Platform.OS === 'web' ? (
            <View style={styles.webFallbackBox}>
              <MapPin size={32} weight="duotone" color={colors.primary} />
              <Text style={[styles.webFallbackText, colorStyles.muted]}>
                الخريطة التفاعلية متاحة على تطبيق الهاتف (iOS / Android).
              </Text>
              <View style={styles.webCoordsRow}>
                <TextInput
                  value={String(latitude)}
                  onChangeText={(val) => {
                    const num = Number.parseFloat(val);
                    if (Number.isFinite(num)) setLatitude(num);
                  }}
                  keyboardType="numeric"
                  placeholder="Latitude"
                  style={[styles.webCoordInput, colorStyles.input]}
                />
                <TextInput
                  value={String(longitude)}
                  onChangeText={(val) => {
                    const num = Number.parseFloat(val);
                    if (Number.isFinite(num)) setLongitude(num);
                  }}
                  keyboardType="numeric"
                  placeholder="Longitude"
                  style={[styles.webCoordInput, colorStyles.input]}
                />
              </View>
            </View>
          ) : (
            <>
              <WebView<object>
                ref={webViewRef}
                key={mapHtmlKey}
                originWhitelist={['*']}
                source={{ html: mapHtml, baseUrl: 'https://dhikr.app/' }}
                onMessage={handleWebViewMessage}
                onError={() => setMapError(true)}
                javaScriptEnabled
                domStorageEnabled
                style={styles.webview}
              />

              {!mapReady && !mapError ? (
                <View style={[styles.mapOverlayLoading, colorStyles.loadingBg]}>
                  <ActivityIndicator size="large" color={colors.primary} />
                  <Text style={[styles.loadingText, colorStyles.muted]}>
                    جاري تحميل الخريطة التفاعلية...
                  </Text>
                </View>
              ) : null}

              {mapError ? (
                <View style={[styles.mapOverlayLoading, colorStyles.loadingBg]}>
                  <Text style={[styles.loadingText, colorStyles.muted]}>
                    الخريطة غير متاحة بدون إنترنت. يمكنك تحديد موقعك الحالي وحفظ العنوان مباشرة.
                  </Text>
                  <View style={styles.offlineActionsRow}>
                    <TouchableOpacity
                      onPress={() => void handleLocateMe()}
                      disabled={locating}
                      style={[styles.retryBtn, colorStyles.primaryBtn]}
                      accessibilityRole="button"
                      accessibilityLabel="تحديد موقعي الحالي"
                    >
                      {locating ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <Text style={styles.retryBtnText}>تحديد موقعي الحالي</Text>
                      )}
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => {
                        setMapError(false);
                        setMapReady(false);
                        setMapHtmlKey((prev) => prev + 1);
                      }}
                      style={[styles.retryBtn, styles.retrySecondaryBtn, colorStyles.mutedBtn]}
                      accessibilityRole="button"
                    >
                      <Text style={[styles.retrySecondaryText, colorStyles.text]}>
                        إعادة المحاولة
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ) : null}
            </>
          )}

          {/* Search Results Dropdown Overlay */}
          {searchResults.length > 0 ? (
            <View style={[styles.searchResultsCard, colorStyles.card]}>
              <ScrollView
                style={styles.searchResultsScroll}
                keyboardShouldPersistTaps="handled"
              >
                {searchResults.map((item, idx) => (
                  <React.Fragment key={item.place_id}>
                    {idx > 0 ? (
                      <View style={[styles.divider, colorStyles.divider]} />
                    ) : null}
                    <TouchableOpacity
                      onPress={() => handleSelectSearchResult(item)}
                      style={styles.searchResultRow}
                      accessibilityRole="button"
                    >
                      <MapPin
                        size={16}
                        weight="duotone"
                        color={colors.primary}
                      />
                      <Text
                        style={[styles.searchResultText, colorStyles.text]}
                        numberOfLines={2}
                      >
                        {item.display_name}
                      </Text>
                    </TouchableOpacity>
                  </React.Fragment>
                ))}
              </ScrollView>
            </View>
          ) : null}

          {/* Floating Locate Me Button */}
          {Platform.OS !== 'web' ? (
            <TouchableOpacity
              onPress={() => void handleLocateMe()}
              disabled={locating}
              activeOpacity={0.85}
              style={[styles.locateBtn, colorStyles.floatingCard]}
              accessibilityRole="button"
              accessibilityLabel="موقعي الحالي"
            >
              {locating ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <>
                  <Crosshair
                    size={18}
                    weight="bold"
                    color={isDark ? colors.primaryLight : colors.primary}
                  />
                  <Text style={[styles.locateBtnText, colorStyles.primaryText]}>
                    موقعي الحالي
                  </Text>
                </>
              )}
            </TouchableOpacity>
          ) : null}

          {/* Floating Coordinates Badge */}
          <View style={[styles.coordsPill, colorStyles.floatingCard]}>
            <Text style={[styles.coordsText, colorStyles.text]} numberOfLines={1}>
              {`${latitude.toFixed(5)} , ${longitude.toFixed(5)}`}
            </Text>
          </View>
        </View>

        {/* Bottom Form Controls */}
        <ScrollView
          style={[styles.formPanel, colorStyles.formPanel]}
          contentContainerStyle={styles.formPanelContent}
          keyboardShouldPersistTaps="handled"
          bounces={false}
        >
          {/* Radius Selector */}
          <View style={styles.sectionBlock}>
            <View style={styles.radiusHeaderRow}>
              <Text style={[styles.fieldLabel, colorStyles.text]}>
                نطاق الدائرة (نصف القطر)
              </Text>
              <View style={[styles.radiusBadge, colorStyles.primaryContainer]}>
                <Text style={[styles.radiusBadgeText, colorStyles.primaryText]}>
                  {formatRadiusLabel(radius)}
                </Text>
              </View>
            </View>

            {/* Stepper + Custom Slider */}
            <View style={styles.sliderRow}>
              <TouchableOpacity
                onPress={() => {
                  triggerHaptic();
                  updateRadiusFromControl(radius - RADIUS_STEP, true);
                }}
                disabled={radius <= MIN_RADIUS}
                style={[
                  styles.stepBtn,
                  colorStyles.mutedBtn,
                  radius <= MIN_RADIUS && styles.btnDisabled,
                ]}
                accessibilityRole="button"
                accessibilityLabel="تقليل النطاق ٥٠ متر"
              >
                <Minus size={16} weight="bold" color={colors.text} />
              </TouchableOpacity>

              <View
                style={styles.sliderTrackWrapper}
                onLayout={(e) => {
                  trackWidthRef.current = e.nativeEvent.layout.width;
                }}
                {...sliderPanResponder.panHandlers}
              >
                <View style={[styles.sliderTrackBg, colorStyles.sliderTrack]}>
                  <View
                    style={[
                      styles.sliderTrackFill,
                      colorStyles.primaryBtn,
                      { width: `${sliderProgressPercent}%` },
                    ]}
                  />
                </View>
                <View
                  pointerEvents="none"
                  style={[
                    styles.sliderThumb,
                    colorStyles.sliderThumb,
                    { left: `${sliderProgressPercent}%` },
                  ]}
                />
              </View>

              <TouchableOpacity
                onPress={() => {
                  triggerHaptic();
                  updateRadiusFromControl(radius + RADIUS_STEP, true);
                }}
                disabled={radius >= MAX_MAP_RADIUS}
                style={[
                  styles.stepBtn,
                  colorStyles.mutedBtn,
                  radius >= MAX_MAP_RADIUS && styles.btnDisabled,
                ]}
                accessibilityRole="button"
                accessibilityLabel="زيادة النطاق ٥٠ متر"
              >
                <Plus size={16} weight="bold" color={colors.text} />
              </TouchableOpacity>
            </View>

            {/* Quick Radius Presets */}
            <View style={styles.presetsRow}>
              {RADIUS_PRESETS.map((preset) => {
                const isSelected = radius === preset.value;
                return (
                  <TouchableOpacity
                    key={preset.value}
                    onPress={() => {
                      triggerHaptic();
                      updateRadiusFromControl(preset.value, true);
                    }}
                    style={[
                      styles.presetChip,
                      isSelected
                        ? colorStyles.presetChipActive
                        : colorStyles.presetChipIdle,
                    ]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                  >
                    <Text
                      style={[
                        styles.presetChipText,
                        isSelected
                          ? colorStyles.primaryText
                          : colorStyles.muted,
                      ]}
                    >
                      {preset.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Address Name Input */}
          <View style={styles.sectionBlock}>
            <Text style={[styles.fieldLabel, colorStyles.text]}>
              اسم العنوان
            </Text>
            <TextInput
              value={name}
              onChangeText={(val) => {
                setName(val);
                if (nameError && val.trim().length > 0) {
                  setNameError(null);
                }
              }}
              placeholder="مثال: المسجد القريب، المنزل، العمل"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.nameInput,
                colorStyles.input,
                nameError ? colorStyles.inputError : null,
              ]}
              textAlign="right"
              returnKeyType="done"
              onSubmitEditing={() => void handleSubmit()}
              accessibilityLabel="اسم العنوان"
            />
            {nameError ? (
              <Text style={[styles.errorText, colorStyles.errorText]}>
                {nameError}
              </Text>
            ) : null}
          </View>

          {/* Action Buttons */}
          <View style={styles.actionsRow}>
            <TouchableOpacity
              onPress={onClose}
              disabled={saving}
              style={[styles.cancelBtn, colorStyles.mutedBtn]}
              accessibilityRole="button"
            >
              <Text style={[styles.cancelBtnText, colorStyles.text]}>إلغاء</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => void handleSubmit()}
              disabled={saving}
              activeOpacity={0.85}
              style={[
                styles.saveBtn,
                colorStyles.primaryBtn,
                saving && styles.btnDisabled,
              ]}
              accessibilityRole="button"
              accessibilityLabel={isEditing ? 'حفظ التعديلات' : 'حفظ العنوان'}
            >
              {saving ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Check size={18} weight="bold" color="#FFFFFF" />
                  <Text style={styles.saveBtnText}>
                    {isEditing ? 'حفظ التعديلات' : 'حفظ العنوان'}
                  </Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

export default AddressMapFormModal;

function makeColorStyles(colors: ThemeColors, isDark: boolean) {
  const surfaceMuted = isDark ? '#1A2B23' : PALETTE_SURFACE_MUTED;
  const primaryContainer = isDark ? '#172C22' : PALETTE_PRIMARY_CONTAINER;
  const accentPrimary = isDark ? colors.primaryLight : colors.primary;

  return StyleSheet.create({
    container: {
      backgroundColor: colors.background,
    },
    header: {
      backgroundColor: colors.background,
      borderBottomColor: colors.border,
    },
    closeBtn: {
      backgroundColor: colors.card,
      borderColor: colors.border,
    },
    text: {
      color: colors.text,
    },
    muted: {
      color: colors.textMuted,
    },
    primaryText: {
      color: accentPrimary,
    },
    primaryBtn: {
      backgroundColor: colors.primary,
    },
    primaryContainer: {
      backgroundColor: primaryContainer,
      borderColor: colors.primary,
    },
    searchBox: {
      backgroundColor: colors.card,
      borderColor: colors.border,
    },
    mapContainer: {
      backgroundColor: surfaceMuted,
      borderColor: colors.border,
    },
    loadingBg: {
      backgroundColor: isDark
        ? 'rgba(11, 20, 16, 0.85)'
        : 'rgba(248, 244, 236, 0.88)',
    },
    card: {
      backgroundColor: colors.card,
      borderColor: colors.border,
    },
    floatingCard: {
      backgroundColor: colors.card,
      borderColor: colors.border,
      shadowColor: '#000',
    },
    divider: {
      backgroundColor: colors.border,
    },
    formPanel: {
      backgroundColor: colors.card,
      borderTopColor: colors.border,
    },
    mutedBtn: {
      backgroundColor: surfaceMuted,
      borderColor: colors.border,
    },
    sliderTrack: {
      backgroundColor: surfaceMuted,
    },
    sliderThumb: {
      backgroundColor: '#FFFFFF',
      borderColor: colors.primary,
    },
    presetChipActive: {
      backgroundColor: primaryContainer,
      borderColor: colors.primary,
    },
    presetChipIdle: {
      backgroundColor: surfaceMuted,
      borderColor: colors.border,
    },
    input: {
      backgroundColor: surfaceMuted,
      borderColor: colors.border,
      color: colors.text,
    },
    inputError: {
      borderColor: colors.danger,
    },
    errorText: {
      color: colors.danger,
    },
  });
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  header: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  closeBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  headerTextGroup: {
    flex: 1,
    gap: 2,
  },
  headerTitle: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 18,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  headerSubtitle: {
    fontFamily: fontFamilies.tajawalRegular,
    fontSize: 12,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  searchWrapper: {
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  searchRow: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingStart: 12,
    paddingEnd: 6,
    height: 44,
  },
  searchInput: {
    flex: 1,
    fontFamily: fontFamilies.tajawalRegular,
    fontSize: 14,
    writingDirection: 'rtl',
  },
  searchSubmitBtn: {
    borderRadius: 9,
    paddingHorizontal: 12,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchSubmitText: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 13,
    color: '#FFFFFF',
    writingDirection: 'rtl',
  },
  mapContainer: {
    flex: 1,
    minHeight: 110,
    position: 'relative',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  webview: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  mapOverlayLoading: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    padding: 20,
  },
  loadingText: {
    fontFamily: fontFamilies.tajawalRegular,
    fontSize: 14,
    textAlign: 'center',
    writingDirection: 'rtl',
  },
  retryBtn: {
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 8,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryBtnText: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 13,
    color: '#FFFFFF',
    writingDirection: 'rtl',
  },
  offlineActionsRow: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  retrySecondaryBtn: {
    borderWidth: 1,
  },
  retrySecondaryText: {
    fontFamily: fontFamilies.cairoSemiBold,
    fontSize: 13,
    writingDirection: 'rtl',
  },
  searchResultsCard: {
    position: 'absolute',
    top: 10,
    left: 12,
    right: 12,
    maxHeight: 190,
    borderRadius: 14,
    borderWidth: 1,
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.14,
    shadowRadius: 8,
    overflow: 'hidden',
  },
  searchResultsScroll: {
    maxHeight: 190,
  },
  searchResultRow: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  searchResultText: {
    flex: 1,
    fontFamily: fontFamilies.tajawalRegular,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
  },
  locateBtn: {
    position: 'absolute',
    bottom: 12,
    right: 12,
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 4,
  },
  locateBtnText: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 12,
    writingDirection: 'rtl',
  },
  coordsPill: {
    position: 'absolute',
    bottom: 12,
    left: 12,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 4,
    elevation: 3,
  },
  coordsText: {
    fontFamily: fontFamilies.cairoSemiBold,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  webFallbackBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    gap: 10,
  },
  webFallbackText: {
    fontFamily: fontFamilies.tajawalRegular,
    fontSize: 14,
    textAlign: 'center',
    writingDirection: 'rtl',
  },
  webCoordsRow: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
    maxWidth: 320,
  },
  webCoordInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
  },
  formPanel: {
    maxHeight: 330,
    flexGrow: 0,
    borderTopWidth: 1,
  },
  formPanelContent: {
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 16,
    gap: 14,
  },
  sectionBlock: {
    gap: 8,
  },
  radiusHeaderRow: {
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  fieldLabel: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 14,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  radiusBadge: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  radiusBadgeText: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 13,
    fontVariant: ['tabular-nums'],
    writingDirection: 'rtl',
  },
  sliderRow: {
    direction: 'ltr',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  stepBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sliderTrackWrapper: {
    flex: 1,
    height: 34,
    justifyContent: 'center',
    position: 'relative',
  },
  sliderTrackBg: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
  },
  sliderTrackFill: {
    height: '100%',
    borderRadius: 4,
  },
  sliderThumb: {
    position: 'absolute',
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 3,
    marginLeft: -11,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.22,
    shadowRadius: 3,
    elevation: 3,
  },
  presetsRow: {
    direction: 'rtl',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  presetChip: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  presetChipText: {
    fontFamily: fontFamilies.cairoSemiBold,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
    writingDirection: 'rtl',
  },
  nameInput: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontFamily: fontFamilies.tajawalRegular,
    fontSize: 15,
    writingDirection: 'rtl',
  },
  errorText: {
    fontFamily: fontFamilies.cairoMedium,
    fontSize: 12,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  actionsRow: {
    direction: 'rtl',
    flexDirection: 'row',
    gap: 10,
    marginTop: 2,
  },
  cancelBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontFamily: fontFamilies.cairoSemiBold,
    fontSize: 15,
    writingDirection: 'rtl',
  },
  saveBtn: {
    flex: 2,
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 12,
    paddingVertical: 12,
  },
  saveBtnText: {
    fontFamily: fontFamilies.cairoBold,
    fontSize: 15,
    color: '#FFFFFF',
    writingDirection: 'rtl',
  },
  btnDisabled: {
    opacity: 0.55,
  },
});

import * as Location from 'expo-location';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { getApi } from '../../lib/apiInstance';

/** blocked: denied and the system will not ask again — only the device settings can change it. */
export type LocationStatus = 'off' | 'sharing' | 'denied' | 'blocked' | 'unavailable';

/** At most this often: the customer's map refreshes every 15 s anyway. */
export const LOCATION_INTERVAL_MS = 15_000;
export const LOCATION_DISTANCE_M = 50;

/**
 * While the courier carries a parcel (active), watch the foreground position and send it for
 * live tracking (PRD KUR-5). A denied permission or a device without location never blocks the
 * tasks; a failed upload is dropped silently, the next position is tried anyway.
 */
export function useLocationReporting(active: boolean): { status: LocationStatus; requestPermission: () => Promise<void> } {
  const [status, setStatus] = useState<LocationStatus>('off');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!active) {
      setStatus('off');
      return;
    }
    let subscription: Location.LocationSubscription | null = null;
    let alive = true;
    (async () => {
      try {
        const permission = await Location.requestForegroundPermissionsAsync();
        if (!alive) return;
        if (!permission.granted) {
          setStatus(permission.canAskAgain === false ? 'blocked' : 'denied');
          return;
        }
        const sub = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.Balanced, timeInterval: LOCATION_INTERVAL_MS, distanceInterval: LOCATION_DISTANCE_M },
          (position) => {
            const { latitude, longitude, accuracy } = position.coords;
            getApi()
              .courierUpdateLocation(latitude, longitude, accuracy ?? undefined)
              .catch(() => {});
          },
        );
        if (!alive) {
          sub.remove();
          return;
        }
        subscription = sub;
        setStatus('sharing');
      } catch {
        if (alive) setStatus('unavailable');
      }
    })();
    return () => {
      alive = false;
      subscription?.remove();
    };
  }, [active, attempt]);

  const requestPermission = useCallback(async () => setAttempt((n) => n + 1), []);
  return { status, requestPermission };
}

export const LocationReportingContext = createContext<{ status: LocationStatus; requestPermission: () => Promise<void> }>({
  status: 'off',
  requestPermission: async () => {},
});

export const useLocationStatus = () => useContext(LocationReportingContext);

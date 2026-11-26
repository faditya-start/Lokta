import type { LatLng } from '@lokta/shared';
import * as Location from 'expo-location';
import { useEffect, useState } from 'react';
import { DEFAULT_LOCATION } from './location';

export type UserLocation = { location: LatLng; status: 'pending' | 'granted' | 'denied' };

/** Asks for foreground location once; falls back to Jakarta Selatan when refused or unavailable. */
export function useUserLocation(): UserLocation {
  const [state, setState] = useState<UserLocation>({ location: DEFAULT_LOCATION, status: 'pending' });

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const permission = await Location.requestForegroundPermissionsAsync();
        if (!permission.granted) {
          if (alive) setState({ location: DEFAULT_LOCATION, status: 'denied' });
          return;
        }
        const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        if (alive) setState({ location: { lat: position.coords.latitude, lng: position.coords.longitude }, status: 'granted' });
      } catch {
        if (alive) setState({ location: DEFAULT_LOCATION, status: 'denied' });
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  return state;
}

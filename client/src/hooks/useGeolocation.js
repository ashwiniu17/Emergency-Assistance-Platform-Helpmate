import { useCallback, useState } from 'react';

/** Explicit, user-triggered geolocation. Never requests permission until request() is called. */
export function useGeolocation() {
  const [state, setState] = useState({ status: 'idle', coords: null, message: '' });
  const request = useCallback(() => new Promise((resolve) => {
    if (!('geolocation' in navigator)) {
      setState({ status: 'unavailable', coords: null, message: 'Your browser does not support location.' });
      return resolve(null);
    }
    setState((s) => ({ ...s, status: 'requesting', message: '' }));
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = { latitude: pos.coords.latitude, longitude: pos.coords.longitude, accuracy: pos.coords.accuracy };
        setState({ status: 'granted', coords, message: '' });
        resolve(coords);
      },
      (err) => {
        const message = err.code === 1 ? 'Location permission was denied. You can allow it in your browser’s site settings.'
          : err.code === 3 ? 'Finding your location timed out. Try again outdoors or with better signal.'
          : 'Your location could not be determined.';
        setState({ status: err.code === 1 ? 'denied' : 'error', coords: null, message });
        resolve(null);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 },
    );
  }), []);
  const clear = useCallback(() => setState({ status: 'idle', coords: null, message: '' }), []);
  return { ...state, request, clear };
}

export const captureCurrentLocation = () => new Promise((resolve, reject) => {
  if (!navigator.geolocation) {
    reject(new Error('GEOLOCATION_UNAVAILABLE'));
    return;
  }

  navigator.geolocation.getCurrentPosition(
    ({ coords }) => resolve({
      latitude: coords.latitude,
      longitude: coords.longitude,
      accuracy: Number.isFinite(coords.accuracy) ? coords.accuracy : null,
    }),
    (error) => reject(error),
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
  );
});


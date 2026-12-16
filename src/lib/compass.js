// A relative alpha starts at an arbitrary angle and cannot give a compass direction.
export function deviceHeading(event, screenAngle = 0) {
  let heading;
  if (Number.isFinite(event.webkitCompassHeading) && event.webkitCompassAccuracy !== -1) {
    heading = event.webkitCompassHeading;
  } else if (event.absolute && Number.isFinite(event.alpha)) {
    heading = 360 - event.alpha;
  } else return null;
  return (heading + screenAngle + 360) % 360;
}

// Call from a tap so Safari can ask for device orientation access.
export function watchCompass(onPosition, onHeading, onError) {
  const gps = navigator.geolocation;
  if (!gps?.watchPosition) {
    onError();
    return;
  }
  let stopped = false;
  function orient(event) {
    const heading = deviceHeading(event, window.screen.orientation?.angle ?? window.orientation ?? 0);
    if (heading !== null) onHeading(heading);
  }
  async function listen() {
    try {
      const sensor = window.DeviceOrientationEvent;
      if (sensor?.requestPermission && await sensor.requestPermission(true) !== 'granted') return;
      if (stopped) return;
      window.addEventListener('deviceorientationabsolute', orient);
      window.addEventListener('deviceorientation', orient);
    } catch {
      // The GPS bearing still works north-up if the compass is unavailable.
    }
  }
  let id;
  try {
    id = gps.watchPosition(({ coords }) => {
      if (!stopped) onPosition({ lat: coords.latitude, lon: coords.longitude, accuracy: coords.accuracy });
    }, () => {
      if (!stopped) onError();
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 2000 });
  } catch {
    onError();
    return;
  }
  listen();

  return () => {
    stopped = true;
    gps.clearWatch(id);
    window.removeEventListener('deviceorientationabsolute', orient);
    window.removeEventListener('deviceorientation', orient);
  };
}

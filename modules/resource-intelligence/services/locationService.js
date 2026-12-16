const DEFAULT_RADIUS_KM = Number(process.env.RESOURCE_DISCOVERY_RADIUS_KM) || 20;

function toRadians(deg) {
  return (deg * Math.PI) / 180;
}

/**
 * Computes Haversine distance in kilometers between two lat/lng pairs.
 */
function calculateDistanceKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Filters resources by optional coordinates (only if locationConsent is true)
 * or manual city/state selection. Never exposes user coordinates.
 */
function filterNearbyResources(resources, { lat, lng, city, state, radiusKm = DEFAULT_RADIUS_KM, locationConsent = false }) {
  const hasCoords = locationConsent && Number.isFinite(lat) && Number.isFinite(lng);

  return resources
    .map((resource) => {
      const resLat = resource.location?.coordinates?.lat;
      const resLng = resource.location?.coordinates?.lng;
      let distanceKm = null;

      if (hasCoords && Number.isFinite(resLat) && Number.isFinite(resLng)) {
        distanceKm = Number(calculateDistanceKm(lat, lng, resLat, resLng).toFixed(2));
        if (distanceKm > radiusKm) return null;
      } else if (city || state) {
        const resCity = (resource.location?.city || '').toLowerCase();
        const resState = (resource.location?.state || '').toLowerCase();
        const cityMatch = city ? resCity === city.toLowerCase() : true;
        const stateMatch = state ? resState === state.toLowerCase() : true;
        if (!cityMatch || !stateMatch) return null;
      }

      return {
        ...resource,
        ...(distanceKm !== null ? { distanceKm } : {}),
      };
    })
    .filter(Boolean);
}

module.exports = {
  DEFAULT_RADIUS_KM,
  calculateDistanceKm,
  filterNearbyResources,
};

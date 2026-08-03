/* parcel-boundary.js — Interactive GIS Parcel Boundary Selection & Bounding Mask for AVA V.4
 * Enables parcel property line selection, polygon boundary masking, and area takeoff.
 * Exposes: window.PARCEL_BOUNDARY
 */

window.PARCEL_BOUNDARY = (() => {
  let _activeParcel = null;
  let _activePolygon = null;

  /* ── 1. Select Parcel Boundary ── */
  function selectParcel(parcelData) {
    _activeParcel = parcelData;
    console.log('[Parcel Boundary] Selected parcel:', parcelData);

    if (parcelData.parcelRing) {
      _activePolygon = parcelData.parcelRing;
    }

    if (typeof showToast === 'function') {
      const name = parcelData.address || parcelData.id || 'Selected Parcel';
      const acres = parcelData.acres ? ` (${(+parcelData.acres).toFixed(2)} ac)` : '';
      showToast(`📍 Parcel Boundary Selected: ${name}${acres}`, 'info');
    }

    // Render boundary overlay if SVG viewport active
    if (window.renderParcelOverlay && parcelData.imageBounds) {
      renderParcelOverlay(parcelData);
    }

    // Update active site config boundary
    if (window.SITE_CONFIGS && window.state?.activeSite) {
      const config = window.SITE_CONFIGS[window.state.activeSite];
      if (config) {
        config.parcelData = parcelData;
        if (parcelData.parcelRing) config.parcelRing = parcelData.parcelRing;
      }
    }
  }

  /* ── 2. Get Active Boundary Polygon ── */
  function getActivePolygon() {
    return _activePolygon;
  }

  /* ── 3. Check if GPS Point is Inside Parcel Polygon (Ray-casting) ── */
  function containsPoint(lat, lng) {
    if (!_activePolygon || _activePolygon.length < 3) return true;
    let inside = false;
    for (let i = 0, j = _activePolygon.length - 1; i < _activePolygon.length; j = i++) {
      const xi = _activePolygon[i].lng, yi = _activePolygon[i].lat;
      const xj = _activePolygon[j].lng, yj = _activePolygon[j].lat;
      const intersect = ((yi > lat) !== (yj > lat)) &&
        (lng < (xj - xi) * (lat - yi) / (yj - yi) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }

  /* ── 4. Calculate Polygon Area in Square Feet and Acres ── */
  function calculateArea(ring) {
    const polygon = ring || _activePolygon;
    if (!polygon || polygon.length < 3) return null;

    let areaM2 = 0;
    const R = 6378137; // Earth radius in meters

    for (let i = 0; i < polygon.length; i++) {
      const p1 = polygon[i];
      const p2 = polygon[(i + 1) % polygon.length];
      const lat1 = p1.lat * Math.PI / 180;
      const lat2 = p2.lat * Math.PI / 180;
      const lng1 = p1.lng * Math.PI / 180;
      const lng2 = p2.lng * Math.PI / 180;
      areaM2 += (lng2 - lng1) * (2 + Math.sin(lat1) + Math.sin(lat2));
    }

    areaM2 = Math.abs(areaM2 * R * R / 2);
    const areaSF = Math.round(areaM2 * 10.7639);
    const acres = +(areaSF / 43560).toFixed(2);

    return { areaM2: Math.round(areaM2), areaSF, acres };
  }

  return {
    selectParcel,
    getActivePolygon,
    containsPoint,
    calculateArea
  };
})();

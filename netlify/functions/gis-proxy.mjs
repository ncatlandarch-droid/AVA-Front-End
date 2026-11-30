// Netlify Function: GIS data proxy — routes parcel, contour, soils, zoning requests
// Adds CORS headers and caches responses for 5 minutes
// NOTE: uses process.env (universally available in Netlify functions) instead of
// Netlify.env.get() which requires an explicit @netlify/functions import.
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Cache-Control': 'public, max-age=300'
};

const MAX_BBOX_DEG = 0.12;

export default async (request) => {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS });
  }
  if (request.method !== 'GET') {
    return json({ error: 'Method not allowed' }, 405);
  }

  const url = new URL(request.url);
  const service = url.searchParams.get('service');
  const bbox = url.searchParams.get('bbox'); // W,S,E,N

  if (!service || !bbox) return json({ error: 'Missing service or bbox' }, 400);

  const parts = bbox.split(',').map(Number);
  if (parts.length !== 4 || parts.some(isNaN)) return json({ error: 'Invalid bbox' }, 400);
  const [west, south, east, north] = parts;

  if ((east - west) > MAX_BBOX_DEG || (north - south) > MAX_BBOX_DEG) {
    return json({ error: 'bbox_too_large', message: 'Zoom in to load GIS data' }, 400);
  }

  try {
    switch (service) {
      case 'parcels':  return await fetchParcels(west, south, east, north);
      case 'contours': return await fetchContours(west, south, east, north);
      case 'soils':      return await fetchSoils(west, south, east, north);
      case 'zoning':     return await fetchZoning(west, south, east, north);
      case 'hydrology':  return await fetchHydrology(west, south, east, north);
      case 'floodplain': return await fetchFloodplain(west, south, east, north);
      case 'wetlands':   return await fetchWetlands(west, south, east, north);
      case 'overlay':    return await fetchOverlayDistricts(west, south, east, north);
      case 'historic':   return await fetchHistoricDistricts(west, south, east, north);
      case 'futurelu':   return await fetchFutureLandUse(west, south, east, north);
      case 'buildings':  return await fetchBuildings(west, south, east, north);
      default:           return json({ error: `Unknown service: ${service}` }, 400);
    }
  } catch (err) {
    console.error('[gis-proxy] FATAL', service, err.message, err.stack?.split('\n')[1] || '');
    return json({ error: err.message, service }, 502);
  }
};

// ---------------------------------------------------------------------------
// Shared ArcGIS query helper — tries each URL in order, returns first success
// ---------------------------------------------------------------------------
async function arcgisQuery(urls, params) {
  let lastErr;
  for (const base of urls) {
    try {
      console.log('[gis-proxy] Trying:', base);
      const resp = await fetch(`${base}?${params}`, { signal: AbortSignal.timeout(10000) });
      if (!resp.ok) {
        const msg = `HTTP ${resp.status} from ${base}`;
        console.warn('[gis-proxy] Skip:', msg);
        lastErr = new Error(msg);
        continue;
      }
      const data = await resp.json();
      // ArcGIS error object (service exists but query failed)
      if (data?.error) {
        const msg = data.error.message || JSON.stringify(data.error);
        console.warn('[gis-proxy] ArcGIS error from', base, ':', msg);
        lastErr = new Error(msg);
        continue;
      }
      const count = data?.features?.length ?? (data?.geometries?.length ?? '?');
      console.log(`[gis-proxy] OK from ${base} — ${count} features`);
      return data;
    } catch (e) {
      console.warn('[gis-proxy] Fetch error from', base, ':', e.message);
      lastErr = e;
    }
  }
  throw lastErr || new Error('All endpoints failed');
}

// ---------------------------------------------------------------------------
// Parcels — NC OneMap FeatureServer/1 (polygons, free, all NC counties)
//           → Regrid API (nationwide, normalized fields, paid key optional)
// ---------------------------------------------------------------------------

/**
 * Normalize NC OneMap field names to match geo-layers.js _prop() aliases.
 * _prop() is case-sensitive, so lowercase NC OneMap fields need renaming.
 */
function _normalizeNCOneMap(fc) {
  if (!fc?.features) return fc;
  fc.features.forEach(f => {
    const p = f.properties;
    if (!p) return;
    // Map NC OneMap names → parcel card aliases used by _prop()
    if (p.parno      != null) p.parcelnumb = p.parno;       // id
    if (p.ownname    != null) p.owner      = p.ownname;     // owner
    if (p.ownname2   != null) p.OWNER1     = p.ownname2;    // second owner
    if (p.siteadd    != null) p.mailadd    = p.siteadd;     // address
    if (p.gisacres   != null) p.GISACRES   = p.gisacres;    // acres
    if (p.parusedesc != null) p.usedesc    = p.parusedesc;  // land use
    if (p.parusecode != null) p.usecode    = p.parusecode;  // land use code
    // Guilford County GC_Cadastral_Current & Virginia VGIN Statewide Parcels aliases
    if (p.PIN        != null && !p.parcelnumb) p.parcelnumb = p.PIN;
    if (p.PARCELID   != null && !p.parcelnumb) p.parcelnumb = p.PARCELID;
    if (p.OWN1       != null && !p.owner)      p.owner      = p.OWN1;
    if (p.SITE_ADDR  != null && !p.mailadd)    p.mailadd    = p.SITE_ADDR;
    if (p.DEEDED_ACRES != null && !p.GISACRES) p.GISACRES   = p.DEEDED_ACRES;
    if (p.ACRES      != null && !p.GISACRES)   p.GISACRES   = p.ACRES;
    if (p.LOCALITY   != null && !p.cntyname)   p.cntyname   = p.LOCALITY;
    if (p.TOTAL_LAND_VALUE_ASSESSED != null || p.TOTAL_BLDG_VALUE_ASSESSED != null) {
      const lv = Number(p.TOTAL_LAND_VALUE_ASSESSED || 0);
      const bv = Number(p.TOTAL_BLDG_VALUE_ASSESSED || 0);
      p.parval = Math.max(Number(p.TOTAL_PROP_VALUE || 0), lv + bv);
    }
    // parval, cntyname, subdivisio, structyear kept as-is for future use
  });
  return fc;
}

async function fetchParcels(w, s, e, n) {

  // Broad bbox params — works for any county/state ArcGIS parcel service.
  // outFields=* so we get whatever the source provides; _normalizeNCOneMap()
  // then aliases NC-specific names, and _prop() in geo-layers.js tries all variants.
  const bboxParams = new URLSearchParams({
    where:          '1=1',
    geometry:       `${w},${s},${e},${n}`,
    geometryType:   'esriGeometryEnvelope',
    inSR:           '4326',
    spatialRel:     'esriSpatialRelIntersects',
    outFields:      '*',
    returnGeometry: 'true',
    outSR:          '4326',
    f:              'geojson',
    resultRecordCount: '500',
  });

  // ── PRIMARY: Guilford County GIS (fastest for local projects) ──
  // ── SECONDARY: NC OneMap statewide (free, all NC counties)     ──
  // arcgisQuery() tries each URL and returns the first success.
  try {
    // Pick regional parcel priority cleanly (Virginia VGIN for VA sites like ReThinking The Leaf; Guilford/NC OneMap for NC)
    const isVirginia = ((s + n) / 2) > 36.52 && ((w + e) / 2) > -79.2;
    const parcelUrls = isVirginia ? [
      'https://vginmaps.vdem.virginia.gov/arcgis/rest/services/VA_Base_Layers/VA_Parcels/FeatureServer/0/query',
      'https://services.nconemap.gov/secure/rest/services/NC1Map_Parcels/FeatureServer/1/query',
    ] : [
      'https://gcgis.guilfordcountync.gov/arcgis/rest/services/GC_Cadastral_Current/Parcels_Ownership/MapServer/0/query',
      'https://services.nconemap.gov/secure/rest/services/NC1Map_Parcels/FeatureServer/1/query',
      'https://maps.guilfordcountync.gov/arcgis/rest/services/BaseLayers/Parcels/MapServer/0/query',
      'https://vginmaps.vdem.virginia.gov/arcgis/rest/services/VA_Base_Layers/VA_Parcels/FeatureServer/0/query',
    ];
    const data = await arcgisQuery(parcelUrls, bboxParams);

    if (data?.features?.length) {
      console.log(`[gis-proxy] Parcels OK — ${data.features.length} polygons`);
      return geojsonResp(_normalizeNCOneMap(data));
    }
    console.warn('[gis-proxy] All ArcGIS parcel endpoints returned 0 features for this bbox');
  } catch (e) {
    console.warn('[gis-proxy] All ArcGIS parcel endpoints failed:', e.message);
  }

  // ── TERTIARY: Regrid API (nationwide, paid plan — polygon geometry if subscribed) ──
  const REGRID_KEY = process.env.REGRID_API_KEY;
  if (REGRID_KEY) {
    try {
      const bboxPolygon = JSON.stringify({
        type: 'Polygon',
        coordinates: [[[w,s],[e,s],[e,n],[w,n],[w,s]]]
      });
      const regridUrl = new URL('https://app.regrid.com/api/v2/us/parcels/query');
      regridUrl.searchParams.set('token', REGRID_KEY);
      regridUrl.searchParams.set('geojson', bboxPolygon);
      regridUrl.searchParams.set('per_page', '500');
      regridUrl.searchParams.set('return_custom', 'false');

      console.log('[gis-proxy] Regrid v2 fallback query');
      const resp = await fetch(regridUrl.toString(), { signal: AbortSignal.timeout(12000) });
      if (resp.ok) {
        const data = await resp.json();
        const fc = data?.parcels ?? data;
        if (fc?.features?.length) {
          fc.features.forEach(f => {
            if (f.properties?.fields) {
              Object.assign(f.properties, f.properties.fields);
              delete f.properties.fields;
            }
          });
          console.log(`[gis-proxy] Regrid OK — ${fc.features.length} parcels`);
          return geojsonResp(fc);
        }
      } else {
        console.warn('[gis-proxy] Regrid HTTP', resp.status);
      }
    } catch (e) {
      console.warn('[gis-proxy] Regrid exception:', e.message);
    }
  }

  // ── LAST RESORT: empty FeatureCollection ──
  console.warn('[gis-proxy] All parcel sources exhausted — returning empty FeatureCollection');
  return geojsonResp({ type: 'FeatureCollection', features: [] });
}

// ---------------------------------------------------------------------------
// Contours — USGS National Map pre-computed LiDAR contours
//   Layer 25: Normal Index Contours      (every 5th line, heavier)
//   Layer 26: Normal Intermediate Contours (standard spacing)
//   Layer 33: Depression Index Contours  (closed depressions)
//   Layer 34: Depression Intermediate Contours
// Elevation field: contourelevation (feet), derived from 3DEP LiDAR
// ---------------------------------------------------------------------------
async function fetchContours(w, s, e, n) {
  const BASE = 'https://carto.nationalmap.gov/arcgis/rest/services/contours/MapServer';
  const params = new URLSearchParams({
    where:           '1=1',
    geometry:        `${w},${s},${e},${n}`,
    geometryType:    'esriGeometryEnvelope',
    inSR:            '4326',
    spatialRel:      'esriSpatialRelIntersects',
    outFields:       'contourelevation,contourinterval,fcode',
    outSR:           '4326',
    f:               'geojson',
    resultRecordCount: '2000',
  });

  const [idxRes, intRes, dIdxRes, dIntRes] = await Promise.allSettled([
    arcgisQuery([`${BASE}/25/query`], params),  // Normal Index
    arcgisQuery([`${BASE}/26/query`], params),  // Normal Intermediate
    arcgisQuery([`${BASE}/33/query`], params),  // Depression Index
    arcgisQuery([`${BASE}/34/query`], params),  // Depression Intermediate
  ]);

  const features = [];
  const tag = (res, isIndex) => {
    if (res.status !== 'fulfilled' || !res.value?.features) return;
    res.value.features.forEach(f => {
      f.properties.isIndex   = isIndex;
      f.properties.elevation = Math.round(f.properties.contourelevation ?? 0);
      features.push(f);
    });
  };
  tag(idxRes,  true);
  tag(intRes,  false);
  tag(dIdxRes, true);
  tag(dIntRes, false);

  console.log(`[gis-proxy] contours: ${features.length} LiDAR features from USGS National Map`);
  return geojsonResp({ type: 'FeatureCollection', features });
}

// ---------------------------------------------------------------------------
// Soils — USDA Soil Data Access (SDA) WFS + post.rest SQL attribute join
//
// Primary: SDMWGS84Geographic.wfs  → GML2 MapunitPoly (geometry + musym/mukey)
// Enrich:  post.rest SQL            → muname, drclassdcd, hydgrpdcd by mukey
//
// GML note: EPSG:4326 in GML2 uses (lat, lon) axis order — must swap to [lon,lat]
// ---------------------------------------------------------------------------

/**
 * Lightweight GML2 → GeoJSON converter for USDA SDA MapunitPoly features.
 * Parses <gml:featureMember> blocks, extracts MultiPolygon/Polygon geometry,
 * and attaches soil attribute properties.
 */
function _gml2ToGeojson(gmlText) {
  const features = [];
  const memberRe = /<gml:featureMember>([\s\S]*?)<\/gml:featureMember>/g;
  let m;
  while ((m = memberRe.exec(gmlText)) !== null) {
    const block = m[1];
    const prop = (tag) => {
      const r = new RegExp(`<ms:${tag}>(.*?)<\\/ms:${tag}>`);
      return (block.match(r) || [])[1]?.trim() ?? null;
    };
    const musym     = prop('musym');
    const mukey     = prop('mukey');
    const muareaacres = parseFloat(prop('muareaacres') || '0');
    const areasymbol  = prop('areasymbol');

    // Collect all gml:Polygon rings inside the featureMember
    const polygons = [];
    const polyRe   = /<gml:Polygon>([\s\S]*?)<\/gml:Polygon>/g;
    let pm;
    while ((pm = polyRe.exec(block)) !== null) {
      const rings = [];
      const parseRing = (ringXml) => {
        const cm = ringXml.match(/<gml:coordinates[^>]*>([\s\S]*?)<\/gml:coordinates>/);
        if (!cm) return null;
        // GML2 coords are space-separated "lat,lon" pairs → swap to [lon,lat]
        const tokens = cm[1].trim().split(/\s+/);
        return tokens.map(t => {
          const [lat, lon] = t.split(',').map(Number);
          return [lon, lat]; // GeoJSON uses [lon, lat]
        }).filter(c => !c.some(isNaN));
      };
      const outerM = pm[1].match(/<gml:outerBoundaryIs>([\s\S]*?)<\/gml:outerBoundaryIs>/);
      if (outerM) { const r = parseRing(outerM[1]); if (r?.length > 2) rings.push(r); }
      const innerRe = /<gml:innerBoundaryIs>([\s\S]*?)<\/gml:innerBoundaryIs>/g;
      let im;
      while ((im = innerRe.exec(pm[1])) !== null) {
        const r = parseRing(im[1]); if (r?.length > 2) rings.push(r);
      }
      if (rings.length) polygons.push(rings);
    }
    if (!polygons.length) continue;

    features.push({
      type: 'Feature',
      geometry: polygons.length === 1
        ? { type: 'Polygon',      coordinates: polygons[0] }
        : { type: 'MultiPolygon', coordinates: polygons },
      properties: { musym, mukey, muareaacres, areasymbol,
                    muname: null, drclassdcd: null, hydgrpdcd: null },
    });
  }
  return { type: 'FeatureCollection', features };
}

/**
 * Enrich GeoJSON features with muname, drclassdcd, hydgrpdcd from SDA SQL.
 * POSTs a SELECT to post.rest and joins by mukey.
 */
async function _enrichSoilAttrs(fc) {
  const mukeys = [...new Set(fc.features.map(f => f.properties.mukey).filter(Boolean))];
  if (!mukeys.length) return fc;
  const sql = `SELECT mu.mukey, mu.muname, ma.drclassdcd, ma.hydgrpdcd
               FROM mapunit mu
               LEFT JOIN muaggatt ma ON mu.mukey = ma.mukey
               WHERE mu.mukey IN (${mukeys.map(k => `'${k}'`).join(',')})`;
  try {
    const resp = await fetch('https://SDMDataAccess.sc.egov.usda.gov/Tabular/post.rest', {
      method:  'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body:    `FORMAT=JSON&QUERY=${encodeURIComponent(sql)}`,
      signal:  AbortSignal.timeout(8000),
    });
    if (!resp.ok) return fc;
    const json = await resp.json();
    // SDA post.rest returns { Table: [[mukey, muname, drclassdcd, hydgrpdcd], ...] }
    const rows = Array.isArray(json) ? json : (json?.Table || []);
    const byKey = {};
    for (const [mukey, muname, drclassdcd, hydgrpdcd] of rows) {
      byKey[mukey] = { muname, drclassdcd, hydgrpdcd };
    }
    fc.features.forEach(f => {
      const attrs = byKey[f.properties.mukey];
      if (attrs) Object.assign(f.properties, attrs);
    });
  } catch (e) {
    console.warn('[gis-proxy] SDA post.rest attr join failed:', e.message);
  }
  return fc;
}

async function fetchSoils(w, s, e, n) {
  // ── PRIMARY: USDA SDA WFS — authoritative SSURGO, free, no auth ──
  try {
    console.log('[gis-proxy] USDA SDA WFS soils query for bbox', w, s, e, n);
    const filter = `<Filter><BBOX><PropertyName>Geometry</PropertyName>` +
                   `<Box srsName='EPSG:4326'><coordinates>${w},${s} ${e},${n}</coordinates></Box></BBOX></Filter>`;
    const wfsUrl = `https://SDMDataAccess.sc.egov.usda.gov/Spatial/SDMWGS84Geographic.wfs` +
                   `?SERVICE=WFS&VERSION=1.1.0&REQUEST=GetFeature&TYPENAME=MapunitPoly` +
                   `&FILTER=${encodeURIComponent(filter)}&SRSNAME=EPSG:4326&OUTPUTFORMAT=GML2&MAXFEATURES=200`;

    const resp = await fetch(wfsUrl, { signal: AbortSignal.timeout(14000) });
    if (!resp.ok) throw new Error(`SDA WFS HTTP ${resp.status}`);
    const gml  = await resp.text();
    if (!gml.includes('<gml:featureMember>')) throw new Error('No features in GML response');

    let fc = _gml2ToGeojson(gml);
    console.log(`[gis-proxy] SDA WFS OK — ${fc.features.length} soil map units`);

    // Enrich with muname, drainage class, hydrologic group from SDA SQL
    fc = await _enrichSoilAttrs(fc);
    return geojsonResp(fc);
  } catch (e) {
    console.warn('[gis-proxy] SDA WFS exception:', e.message);
  }

  // ── FALLBACK: empty FeatureCollection (ArcGIS soil services require auth) ──
  console.warn('[gis-proxy] Soils: all sources failed — returning empty');
  return geojsonResp({ type: 'FeatureCollection', features: [] });
}

// ---------------------------------------------------------------------------
// Zoning — Guilford County / City of Greensboro / High Point
// ---------------------------------------------------------------------------
async function fetchZoning(w, s, e, n) {
  const params = new URLSearchParams({
    where: '1=1',
    geometry: `${w},${s},${e},${n}`,
    geometryType: 'esriGeometryEnvelope',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields: '*',
    outSR: '4326',
    f: 'geojson',
    resultRecordCount: 500
  });

  const data = await arcgisQuery([
    // Greensboro City GIS — verified working 2026-05-15
    'https://gis.greensboro-nc.gov/arcgis/rest/services/Planning/Zoning_MS/MapServer/7/query',
    // Overlay zoning districts (additional Greensboro layer)
    'https://gis.greensboro-nc.gov/arcgis/rest/services/Planning/Zoning_MS/MapServer/1/query',
  ], params);

  // Normalize Greensboro field names to common aliases
  if (data?.features) {
    data.features.forEach(f => {
      const p = f.properties;
      if (!p) return;
      if (p.ZONINGDISTRICT     != null) p.zoning             = p.ZONINGDISTRICT;
      if (p.ZONINGDISTRICTTITLE != null) p.zoning_description = p.ZONINGDISTRICTTITLE;
      if (p.CATEGORY           != null) p.zoning_category    = p.CATEGORY;
    });
  }

  return geojsonResp(data);
}

// ---------------------------------------------------------------------------
// Hydrology — USGS National Hydrography Dataset (NHD Plus HR)
//   Layer 9:  NHDWaterbody         — lakes, ponds, reservoirs (polygons)
//   Layer 8:  NHDArea              — open-water stream surfaces (polygons)
//   Layer 3:  NetworkNHDFlowline   — named/connected rivers & streams (lines)
//   Layer 4:  NonNetworkNHDFlowline— small creeks, ditches, headwaters (lines)
// Fallback: standard NHD flowline service for any streams missed by Plus HR
// ---------------------------------------------------------------------------
async function fetchHydrology(w, s, e, n) {
  const base = new URLSearchParams({
    where: '1=1',
    geometry: `${w},${s},${e},${n}`,
    geometryType: 'esriGeometryEnvelope',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields: '*',
    outSR: '4326',
    f: 'geojson',
    resultRecordCount: 1000,
  });

  // Separate params for flowlines — no record cap so we get all small streams
  const lineParams = new URLSearchParams(base);
  lineParams.set('resultRecordCount', '2000');

  const NHD    = 'https://hydro.nationalmap.gov/arcgis/rest/services/NHDPlus_HR/MapServer';
  const NHD_STD = 'https://hydro.nationalmap.gov/arcgis/rest/services/nhd/MapServer';

  const [wb, area, netFl, nonNetFl, stdFl] = await Promise.allSettled([
    arcgisQuery([`${NHD}/9/query`],     base),      // NHDWaterbody
    arcgisQuery([`${NHD}/8/query`],     base),      // NHDArea
    arcgisQuery([`${NHD}/3/query`],     lineParams), // NetworkNHDFlowline (major streams)
    arcgisQuery([`${NHD}/4/query`],     lineParams), // NonNetworkNHDFlowline (small creeks)
    arcgisQuery([`${NHD_STD}/2/query`], lineParams), // Standard NHD all flowlines (fallback)
  ]);

  // Deduplicate flowlines by PERMANENT_IDENTIFIER so NHD+HR and standard NHD
  // don't double-render the same stream reach
  const seen = new Set();
  const dedup = (feats) => (feats || []).filter(f => {
    const id = f.properties?.PERMANENT_IDENTIFIER || f.properties?.GNIS_NAME || Math.random();
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });

  const features = [
    ...dedup(wb.status      === 'fulfilled' ? wb.value?.features      : []),
    ...dedup(area.status    === 'fulfilled' ? area.value?.features    : []),
    ...dedup(netFl.status   === 'fulfilled' ? netFl.value?.features   : []),
    ...dedup(nonNetFl.status === 'fulfilled' ? nonNetFl.value?.features : []),
    ...dedup(stdFl.status   === 'fulfilled' ? stdFl.value?.features   : []),
  ];

  console.log(`[gis-proxy] hydrology: ${features.length} total features`);
  return geojsonResp({ type: 'FeatureCollection', features });
}

// ---------------------------------------------------------------------------
// Floodplain — FEMA National Flood Hazard Layer (NFHL)
// ---------------------------------------------------------------------------
async function fetchFloodplain(w, s, e, n) {
  const params = new URLSearchParams({
    where: '1=1',
    geometry: `${w},${s},${e},${n}`,
    geometryType: 'esriGeometryEnvelope',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields: 'FLD_ZONE,ZONE_SUBTY,SFHA_TF,STATIC_BFE',
    outSR: '4326',
    f: 'geojson',
    resultRecordCount: 500
  });

  const data = await arcgisQuery([
    // FEMA Living Atlas (AGOL) — verified working 2026-05-16
    'https://services.arcgis.com/P3ePLMYs2RVChkJx/arcgis/rest/services/USA_Flood_Hazard_Reduced_Set_gdb/FeatureServer/0/query',
  ], params);

  return geojsonResp(data);
}

// ---------------------------------------------------------------------------
// Wetlands — USFWS National Wetlands Inventory (NWI) via USGS WIM MapServer
//   Note: where=1=1 causes timeout on WIM; geometry-only query works fine.
//   Note: ESRI Living Atlas P3ePLMYs2RVChkJx requires AGOL auth (400 anon).
// ---------------------------------------------------------------------------
async function fetchWetlands(w, s, e, n) {
  const params = new URLSearchParams({
    where: '1=1',
    geometry: `${w},${s},${e},${n}`,
    geometryType: 'esriGeometryEnvelope',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields: '*',
    outSR: '4326',
    f: 'geojson',
    resultRecordCount: '500',
  });

  const data = await arcgisQuery([
    // USGS WIM — public NWI MapServer (geometry query only, no where clause)
    'https://fwspublicservices.wim.usgs.gov/wetlandsmapservice/rest/services/Wetlands/MapServer/0/query',
  ], params);

  return geojsonResp(data);
}

// ---------------------------------------------------------------------------
// Future Land Use — Greensboro Comprehensive Plan 2040, Layer 1
//   DISTRICT field: Residential, Commercial, Downtown, Industrial,
//   Major Campus, Airport, Reserve, + 9 Neighborhood Plans
// ---------------------------------------------------------------------------
async function fetchFutureLandUse(w, s, e, n) {
  const params = new URLSearchParams({
    where:           '1=1',
    geometry:        `${w},${s},${e},${n}`,
    geometryType:    'esriGeometryEnvelope',
    inSR:            '4326',
    spatialRel:      'esriSpatialRelIntersects',
    outFields:       'DISTRICT,Acres',
    outSR:           '4326',
    f:               'geojson',
    resultRecordCount: '500',
  });
  const data = await arcgisQuery([
    'https://gis.greensboro-nc.gov/arcgis/rest/services/Planning/CompPlan2040_MS/MapServer/1/query',
  ], params);
  return geojsonResp(data);
}

// ---------------------------------------------------------------------------
// Overlay Districts — Greensboro Zoning_MS Layer 1
//   Includes Pedestrian Scale, Visual Corridor, Central Business overlays
// ---------------------------------------------------------------------------
async function fetchOverlayDistricts(w, s, e, n) {
  const params = new URLSearchParams({
    where:           '1=1',
    geometry:        `${w},${s},${e},${n}`,
    geometryType:    'esriGeometryEnvelope',
    inSR:            '4326',
    spatialRel:      'esriSpatialRelIntersects',
    outFields:       'NAME,TYPE,ACRES',
    outSR:           '4326',
    f:               'geojson',
    resultRecordCount: '200',
  });
  const data = await arcgisQuery([
    'https://gis.greensboro-nc.gov/arcgis/rest/services/Planning/Zoning_MS/MapServer/1/query',
  ], params);
  return geojsonResp(data);
}

// ---------------------------------------------------------------------------
// Historic Districts — Greensboro Zoning_MS Layer 6
//   Local Historic Districts triggering design review requirements
// ---------------------------------------------------------------------------
async function fetchHistoricDistricts(w, s, e, n) {
  const params = new URLSearchParams({
    where:           '1=1',
    geometry:        `${w},${s},${e},${n}`,
    geometryType:    'esriGeometryEnvelope',
    inSR:            '4326',
    spatialRel:      'esriSpatialRelIntersects',
    outFields:       'NAME',
    outSR:           '4326',
    f:               'geojson',
    resultRecordCount: '100',
  });
  const data = await arcgisQuery([
    'https://gis.greensboro-nc.gov/arcgis/rest/services/Planning/Zoning_MS/MapServer/6/query',
  ], params);
  return geojsonResp(data);
}


// ---------------------------------------------------------------------------
// Semantic Building Footprints — Official Guilford County NC + Virginia VGIN
//   (blazing-fast <1s ArcGIS REST) with OpenStreetMap Overpass fallback
// ---------------------------------------------------------------------------
async function fetchBuildings(w, s, e, n) {
  const isVirginia = ((s + n) / 2) > 36.52 && ((w + e) / 2) > -79.2;
  const bboxParams = new URLSearchParams({
    where:             '1=1',
    geometry:          `${w},${s},${e},${n}`,
    geometryType:      'esriGeometryEnvelope',
    inSR:              '4326',
    spatialRel:        'esriSpatialRelIntersects',
    outFields:         '*',
    returnGeometry:    'true',
    outSR:             '4326',
    f:                 'geojson',
    resultRecordCount: '400',
  });

  const endpoints = isVirginia ? [
    'https://vginmaps.vdem.virginia.gov/arcgis/rest/services/VA_Base_Layers/VA_Building_Footprints/FeatureServer/0/query',
    'https://gcgis.guilfordcountync.gov/arcgis/rest/services/GISDV/Base_Map/MapServer/2/query',
  ] : [
    'https://gcgis.guilfordcountync.gov/arcgis/rest/services/GISDV/Base_Map/MapServer/2/query',
    'https://vginmaps.vdem.virginia.gov/arcgis/rest/services/VA_Base_Layers/VA_Building_Footprints/FeatureServer/0/query',
  ];

  try {
    const data = await arcgisQuery(endpoints, bboxParams);
    if (data?.features?.length) {
      const midLatRad = ((s + n) / 2) * Math.PI / 180;
      const mPerDegLat = 111320;
      const mPerDegLng = 111320 * Math.cos(midLatRad);

      data.features.forEach((f, idx) => {
        const p = f.properties || (f.properties = {});
        // Guilford County Shape.STArea() is in NC State Plane sq ft; VGIN Shape__Area is Web Mercator m²
        let areaSF = 0;
        if (typeof p['Shape.STArea()'] === 'number' && p['Shape.STArea()'] > 10) {
          areaSF = Math.round(p['Shape.STArea()']);
        } else if (f.geometry?.type === 'Polygon' && f.geometry.coordinates?.[0]?.length >= 4) {
          const ring = f.geometry.coordinates[0];
          let areaM2 = 0;
          for (let i = 0; i < ring.length - 1; i++) {
            const x1 = ring[i][0] * mPerDegLng, y1 = ring[i][1] * mPerDegLat;
            const x2 = ring[i + 1][0] * mPerDegLng, y2 = ring[i + 1][1] * mPerDegLat;
            areaM2 += (x1 * y2 - x2 * y1);
          }
          areaSF = Math.round(Math.abs(areaM2 / 2) * 10.7639);
        }
        const stories = Number(p.NUMSTORIES) || (areaSF > 15000 ? 3 : areaSF > 4500 ? 2 : 1);
        const hFt = Number(p.BLDGHEIGHT) || (stories * 13);
        p.areaSF = areaSF;
        p.levels = stories;
        p.heightM = Number((hFt * 0.3048).toFixed(1));
        if (!p.name) {
          p.name = p.MUNICIPALITY
            ? `${p.MUNICIPALITY} Structure #${p.OBJECTID || (idx + 1)}`
            : (p.REID ? `Building Footprint (REID ${p.REID})` : `Building #${p.OBJECTID || (idx + 1)}`);
        }
        p.source = p.MUNICIPALITY ? 'Virginia VGIN Building Footprints' : 'Guilford County GIS Building Footprints';
      });
      return geojsonResp(data);
    }
  } catch (err) {
    console.warn('[gis-proxy] Official building footprint endpoints failed, trying OSM:', err.message);
  }

  // Fallback: OpenStreetMap Overpass API
  try {
    const q = `[out:json][timeout:8];way["building"](${s},${w},${n},${e});out body geom;`;
    const resp = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'data=' + encodeURIComponent(q),
      signal: AbortSignal.timeout(8000)
    });
    if (resp.ok) {
      const osmData = await resp.json();
      const features = [];
      const midLatRad = ((s + n) / 2) * Math.PI / 180;
      const mPerDegLat = 111320;
      const mPerDegLng = 111320 * Math.cos(midLatRad);
      for (const el of (osmData.elements || []).slice(0, 300)) {
        if (el.type !== 'way' || !Array.isArray(el.geometry) || el.geometry.length < 4) continue;
        const ring = el.geometry.map(pt => [Number(pt.lon.toFixed(7)), Number(pt.lat.toFixed(7))]);
        if (ring[0][0] !== ring[ring.length - 1][0] || ring[0][1] !== ring[ring.length - 1][1]) ring.push(ring[0]);
        let areaM2 = 0;
        for (let i = 0; i < ring.length - 1; i++) {
          areaM2 += (ring[i][0] * mPerDegLng * ring[i + 1][1] * mPerDegLat) - (ring[i + 1][0] * mPerDegLng * ring[i][1] * mPerDegLat);
        }
        const tags = el.tags || {};
        const levels = Number(tags['building:levels']) || 2;
        features.push({
          type: 'Feature',
          id: `osm_bldg_${el.id}`,
          properties: {
            name: tags.name || 'Building Footprint',
            levels,
            heightM: Number((levels * 3.8).toFixed(1)),
            areaSF: Math.round(Math.abs(areaM2 / 2) * 10.7639),
            source: 'OpenStreetMap Footprints'
          },
          geometry: { type: 'Polygon', coordinates: [ring] }
        });
      }
      return geojsonResp({ type: 'FeatureCollection', features });
    }
  } catch (err) {
    console.warn('[gis-proxy] Overpass fallback error:', err.message);
  }

  return geojsonResp({ type: 'FeatureCollection', features: [] });
}

// ---------------------------------------------------------------------------
function geojsonResp(data) {
  return new Response(JSON.stringify(data), {
    status: 200,
    headers: { 'Content-Type': 'application/geo+json', ...CORS }
  });
}

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status, headers: { 'Content-Type': 'application/json', ...CORS }
  });
}

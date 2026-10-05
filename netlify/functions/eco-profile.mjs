// Netlify Function: eco-profile.mjs
// Returns ecological profile (soil + solar + climate) for a GPS point
// Used by AVA's Ecological Fit Score engine to validate plant selections
//
// Data sources:
//   USDA Soil Data Access (SSURGO) — no API key, free
//   NASA POWER climatology API    — no API key, free
//   NOAA Climate Data Online       — free token (NOAA_CDO_TOKEN env var)

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Cache-Control': 'public, max-age=86400'   // soil data changes rarely — 24hr cache
};

// Greensboro, NC GHCND station for NOAA precipitation normals
const NOAA_STATION = 'GHCND:USC00314968';

export default async (request) => {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS });
  }

  const url = new URL(request.url);
  const lat = parseFloat(url.searchParams.get('lat'));
  const lng = parseFloat(url.searchParams.get('lng'));

  if (isNaN(lat) || isNaN(lng)) {
    return json({ error: 'Missing or invalid lat/lng params' }, 400);
  }

  try {
    // Fire all three data sources in parallel
    const [soilResult, solarResult, climateResult] = await Promise.allSettled([
      fetchSoil(lat, lng),
      fetchSolar(lat, lng),
      fetchClimate()
    ]);

    const profile = {
      soil:    soilResult.status    === 'fulfilled' ? soilResult.value    : _soilFallback(),
      solar:   solarResult.status   === 'fulfilled' ? solarResult.value   : _solarFallback(),
      climate: climateResult.status === 'fulfilled' ? climateResult.value : _climateFallback(),
      fetchedAt: new Date().toISOString(),
      coords: { lat, lng }
    };

    return json(profile, 200);
  } catch (err) {
    console.error('[eco-profile] Unexpected error:', err.message);
    return json({ error: 'Internal error', detail: err.message }, 500);
  }
};

// ── USDA SSURGO — Soil Data Access ─────────────────────────────────────────
async function fetchSoil(lat, lng) {
  // T-SQL query against the SSURGO Soil Data Access REST API
  // Returns drainage class, texture, pH, and available water capacity
  // for the dominant component at the surface horizon (hzdept_r = 0)
  const query = `
    SELECT TOP 1
      mu.mukey,
      c.drainagecl,
      c.taxorder,
      t.texdesc,
      ROUND(ch.ph1to1h2o_l, 1) AS ph_low,
      ROUND(ch.ph1to1h2o_h, 1) AS ph_high,
      ROUND(ch.awc_r, 2)       AS awc
    FROM
      SDA_Get_Mukey_from_intersection_with_WktWgs84(
        'point(${lng} ${lat})'
      ) AS k
      INNER JOIN mapunit   mu ON mu.mukey  = k.mukey
      INNER JOIN component  c ON c.mukey   = mu.mukey AND c.majcompflag = 'Yes'
      LEFT  JOIN chorizon  ch ON ch.cokey  = c.cokey  AND ch.hzdept_r  = 0
      LEFT  JOIN chtexturegrp tg ON tg.chkey = ch.chkey AND tg.rvindicator = 'Yes'
      LEFT  JOIN chtexture   t  ON t.chtgkey = tg.chtgkey
  `.trim();

  const resp = await fetch('https://SDMDataAccess.sc.egov.usda.gov/Tabular/post.rest', {
    method:  'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body:    `query=${encodeURIComponent(query)}&format=json&prettyprint=false`
  });

  if (!resp.ok) throw new Error(`SSURGO HTTP ${resp.status}`);
  const data = await resp.json();

  // SSURGO returns { Table: [[row values...]] }
  const rows = data?.Table;
  if (!rows || rows.length === 0) return _soilFallback();

  const [mukey, drainagecl, taxorder, texdesc, ph_low, ph_high, awc] = rows[0];

  return {
    mukey:         mukey    || null,
    drainageClass: drainagecl || 'Unknown',
    taxOrder:      taxorder  || null,
    texture:       texdesc   || 'Unknown',
    phLow:         ph_low != null ? parseFloat(ph_low) : null,
    phHigh:        ph_high != null ? parseFloat(ph_high) : null,
    awc:           awc != null ? parseFloat(awc) : null,
    source:        'USDA SSURGO SDA'
  };
}

// ── NASA POWER — Solar Radiation ─────────────────────────────────────────────
async function fetchSolar(lat, lng) {
  // Requests 22-year climatology averages for:
  //   ALLSKY_SFC_SW_DWN — Global Horizontal Irradiance (kWh/m²/day)
  //   ALLSKY_SFC_PAR_TOT — Photosynthetically Active Radiation (mol/m²/day)
  const params = new URLSearchParams({
    parameters: 'ALLSKY_SFC_SW_DWN,ALLSKY_SFC_PAR_TOT',
    community:  'AG',
    latitude:   lat,
    longitude:  lng,
    format:     'JSON'
  });

  const resp = await fetch(
    `https://power.larc.nasa.gov/api/temporal/climatology/point?${params}`
  );
  if (!resp.ok) throw new Error(`NASA POWER HTTP ${resp.status}`);
  const data = await resp.json();

  const ghi = data?.properties?.parameter?.ALLSKY_SFC_SW_DWN;
  const par = data?.properties?.parameter?.ALLSKY_SFC_PAR_TOT;

  if (!ghi) return _solarFallback();

  // Monthly keys: 'JAN','FEB'...'DEC','ANN'
  const summerGHI  = avg([ghi.JUN, ghi.JUL, ghi.AUG]);
  const winterGHI  = avg([ghi.DEC, ghi.JAN, ghi.FEB]);
  const annualPAR  = par?.ANN ?? null;

  return {
    annualGHI:  ghi.ANN ?? null,    // kWh/m²/day
    summerAvg:  summerGHI,
    winterAvg:  winterGHI,
    annualPAR:  annualPAR,          // mol/m²/day
    source:     'NASA POWER Climatology'
  };
}

// ── NOAA CDO — Climate Normals ────────────────────────────────────────────────
async function fetchClimate() {
  const token = process.env.NOAA_CDO_TOKEN;
  if (!token) {
    console.warn('[eco-profile] NOAA_CDO_TOKEN not set — using fallback climate data');
    return _climateFallback();
  }

  const params = new URLSearchParams({
    datasetid:  'NORMAL_ANN',
    stationid:  NOAA_STATION,
    datatypeid: 'ANN-PRCP-NORMAL,ANN-TAVG-NORMAL',
    limit:      '10'
  });

  const resp = await fetch(
    `https://www.ncei.noaa.gov/cdo-web/api/v2/data?${params}`,
    { headers: { token } }
  );
  if (!resp.ok) throw new Error(`NOAA CDO HTTP ${resp.status}`);
  const data = await resp.json();

  const results = data?.results || [];
  const precip  = results.find(r => r.datatype === 'ANN-PRCP-NORMAL');
  const tavg    = results.find(r => r.datatype === 'ANN-TAVG-NORMAL');

  // Precip in NOAA normals is in hundredths of inches — divide by 100
  const precipIn = precip?.value != null ? precip.value / 100 : 44.2;

  // USDA hardiness zone — NC Piedmont is consistently 7b
  const zone = _hardinessZone(tavg?.value != null ? tavg.value / 10 : 58);

  return {
    annualPrecipIn:  Math.round(precipIn * 10) / 10,
    hardinessZone:   zone,
    droughtFreq:     precipIn > 40 ? 'Low' : precipIn > 30 ? 'Moderate' : 'High',
    source:          'NOAA Climate Data Online Normals'
  };
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function avg(vals) {
  const clean = vals.filter(v => v != null && !isNaN(v));
  return clean.length ? Math.round((clean.reduce((s, v) => s + v, 0) / clean.length) * 100) / 100 : null;
}

function _hardinessZone(avgTempF) {
  if (avgTempF < 50) return '6b';
  if (avgTempF < 55) return '7a';
  if (avgTempF < 60) return '7b';
  if (avgTempF < 65) return '8a';
  return '8b';
}

// Fallbacks use known NC A&T Piedmont defaults (from SSURGO surveys + NOAA 30yr normals)
function _soilFallback() {
  return {
    drainageClass: 'Somewhat poorly drained',
    texture:       'Clay loam',
    phLow:         5.6, phHigh: 6.2,
    awc:           0.18,
    mukey:         null,
    source:        'Fallback (NC Piedmont typical)'
  };
}
function _solarFallback() {
  return {
    annualGHI:  4.82,
    summerAvg:  5.91,
    winterAvg:  2.84,
    annualPAR:  22.4,
    source:     'Fallback (Greensboro, NC typical)'
  };
}
function _climateFallback() {
  return {
    annualPrecipIn: 44.2,
    hardinessZone:  '7b',
    droughtFreq:    'Low',
    source:         'Fallback (Greensboro, NC 30yr normal)'
  };
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' }
  });
}

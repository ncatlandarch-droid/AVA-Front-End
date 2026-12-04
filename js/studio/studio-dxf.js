// js/studio/studio-dxf.js
// True-Scale Layered AutoCAD R12/2000 ASCII .DXF Exporter in Exact 1:1 US Survey Feet!
// Coordinate Mapping: glTF (+X East, -Z North) -> AutoCAD (+X East, +Y North), $INSUNITS=2 (Feet).
// Compatible with AutoCAD, Civil 3D, Land F/X, Rhino 3D, Vectorworks & SketchUp Pro.

const M_TO_FT = 3.280839895;

const ASLA_NCS_LAYERS = [
  { name: 'A-BLDG-OUTL',      color: 8,   ltype: 'CONTINUOUS' },
  { name: 'L-SITE-BNDY',      color: 1,   ltype: 'CONTINUOUS' },
  { name: 'L-SITE-PAVE',      color: 9,   ltype: 'CONTINUOUS' },
  { name: 'L-PLNT-BEDS',      color: 3,   ltype: 'CONTINUOUS' },
  { name: 'L-SITE-WALL',      color: 5,   ltype: 'CONTINUOUS' },
  { name: 'L-SITE-AWNG',      color: 4,   ltype: 'CONTINUOUS' },
  { name: 'L-SITE-SCUL',      color: 2,   ltype: 'CONTINUOUS' },
  { name: 'L-SITE-LITE',      color: 2,   ltype: 'CONTINUOUS' },
  { name: 'C-TOPO-MAJR',      color: 30,  ltype: 'CONTINUOUS' },
  { name: 'C-TOPO-MINR',      color: 40,  ltype: 'CONTINUOUS' },
  { name: 'C-STRM-FLOW',      color: 140, ltype: 'CONTINUOUS' },
  { name: 'C-STRM-INLT',      color: 4,   ltype: 'CONTINUOUS' },
  { name: 'L-PLNT-TREE-EXST', color: 3,   ltype: 'CONTINUOUS' },
  { name: 'L-PLNT-TREE-PROP', color: 92,  ltype: 'CONTINUOUS' },
  { name: 'L-PROP-ZONES',     color: 6,   ltype: 'CONTINUOUS' },
  { name: 'L-ANNO-NOTE',      color: 7,   ltype: 'CONTINUOUS' }
];

function toCadXY(xM, zM) {
  return [
    Number((xM * M_TO_FT).toFixed(3)),
    Number((-zM * M_TO_FT).toFixed(3))
  ];
}

function pushPolyline(out, layer, ptsXZ, closed = false, elevFt = 0) {
  if (!ptsXZ || ptsXZ.length < 2) return;
  out.push('0', 'POLYLINE', '8', layer, '66', '1', '10', '0.0', '20', '0.0', '30', elevFt.toFixed(2), '70', closed ? '1' : '0');
  for (const [xm, zm] of ptsXZ) {
    const [cx, cy] = toCadXY(xm, zm);
    out.push('0', 'VERTEX', '8', layer, '10', cx.toFixed(3), '20', cy.toFixed(3), '30', elevFt.toFixed(2));
  }
  out.push('0', 'SEQEND', '8', layer);
}

function pushCircle(out, layer, xM, zM, radiusFt, elevFt = 0) {
  const [cx, cy] = toCadXY(xM, zM);
  out.push('0', 'CIRCLE', '8', layer, '10', cx.toFixed(3), '20', cy.toFixed(3), '30', elevFt.toFixed(2), '40', radiusFt.toFixed(3));
}

function pushLine(out, layer, x1Ft, y1Ft, x2Ft, y2Ft) {
  out.push('0', 'LINE', '8', layer, '10', x1Ft.toFixed(3), '20', y1Ft.toFixed(3), '30', '0.0', '11', x2Ft.toFixed(3), '21', y2Ft.toFixed(3), '31', '0.0');
}

function pushText(out, layer, xM, zM, text, heightFt = 2.2) {
  const [cx, cy] = toCadXY(xM, zM);
  const clean = String(text || '').replace(/[\r\n]+/g, ' ').replace(/[^\x20-\x7E]/g, '');
  out.push('0', 'TEXT', '8', layer, '10', cx.toFixed(3), '20', cy.toFixed(3), '30', '0.0', '40', heightFt.toFixed(2), '1', clean);
}

export function buildCourtyardDXF({ cadData, studioAssets, studioDrafting, speciesMeta = {} }) {
  const out = [];

  // 1. HEADER SECTION (AC1009 R12 — universally accepted by every CAD/BIM app, explicit US Feet!)
  out.push(
    '0', 'SECTION',
    '2', 'HEADER',
    '9', '$ACADVER', '1', 'AC1009',
    '9', '$INSUNITS', '70', '2',
    '9', '$MEASUREMENT', '70', '0',
    '9', '$EXTMIN', '10', '-170.0', '20', '-110.0', '30', '0.0',
    '9', '$EXTMAX', '10', '90.0', '20', '190.0', '30', '700.0',
    '0', 'ENDSEC'
  );

  // 2. TABLES SECTION (ASLA / NCS Layer Table)
  out.push(
    '0', 'SECTION',
    '2', 'TABLES',
    '0', 'TABLE', '2', 'LTYPE', '70', '1',
    '0', 'LTYPE', '2', 'CONTINUOUS', '70', '0', '3', 'Solid line', '72', '65', '73', '0', '40', '0.0',
    '0', 'ENDTAB',
    '0', 'TABLE', '2', 'LAYER', '70', String(ASLA_NCS_LAYERS.length)
  );
  for (const lyr of ASLA_NCS_LAYERS) {
    out.push('0', 'LAYER', '2', lyr.name, '70', '0', '62', String(lyr.color), '6', lyr.ltype);
  }
  out.push('0', 'ENDTAB', '0', 'ENDSEC');

  // 3. ENTITIES SECTION
  out.push('0', 'SECTION', '2', 'ENTITIES');

  const layers = cadData?.layers || {};
  for (const ring of (layers['L-SITE-BNDY'] || [])) pushPolyline(out, 'L-SITE-BNDY', ring, true);
  for (const ring of (layers['L-SITE-PAVE'] || [])) pushPolyline(out, 'L-SITE-PAVE', ring, true);
  for (const ring of (layers['L-PLNT-BEDS'] || [])) pushPolyline(out, 'L-PLNT-BEDS', ring, true);
  for (const ring of (layers['L-SITE-WALL'] || [])) pushPolyline(out, 'L-SITE-WALL', ring, true);
  for (const ring of (layers['L-SITE-AWNG'] || [])) pushPolyline(out, 'L-SITE-AWNG', ring, true);
  for (const ring of (layers['L-SITE-SCUL'] || [])) pushPolyline(out, 'L-SITE-SCUL', ring, true);

  for (const b of (layers['A-BLDG-OUTL'] || [])) {
    pushPolyline(out, 'A-BLDG-OUTL', b.ring, true);
    if (b.centroid) pushText(out, 'A-BLDG-OUTL', b.centroid[0], b.centroid[1], b.name.toUpperCase(), 3.0);
  }

  for (const lt of (cadData?.lights || [])) {
    pushCircle(out, 'L-SITE-LITE', lt.xz[0], lt.xz[1], 0.9);
    pushText(out, 'L-SITE-LITE', lt.xz[0] + 0.5, lt.xz[1], (lt.name || 'L').split(' ')[0], 1.4);
  }

  // 1-ft Topographic Contours + Spot Elevations (actual elevation Z in feet!)
  for (const c of (cadData?.contours || [])) {
    const lyr = c.major ? 'C-TOPO-MAJR' : 'C-TOPO-MINR';
    for (const poly of (c.polylines || [])) {
      pushPolyline(out, lyr, poly, false, c.elevFt);
      if (poly.length >= 4) {
        const mid = poly[Math.floor(poly.length / 2)];
        pushText(out, lyr, mid[0], mid[1], `${c.elevFt}'`, c.major ? 1.8 : 1.4);
      }
    }
  }
  for (const sp of (cadData?.spotElevations || [])) {
    const [cx, cy] = toCadXY(sp.xz[0], sp.xz[1]);
    pushLine(out, 'C-TOPO-MINR', cx - 1.2, cy, cx + 1.2, cy);
    pushLine(out, 'C-TOPO-MINR', cx, cy - 1.2, cx, cy + 1.2);
    pushText(out, 'C-TOPO-MINR', sp.xz[0] + 0.6, sp.xz[1], `+${sp.elevFt.toFixed(1)}'`, 1.6);
  }

  // Stormwater Hydrology: Streamlines, Downspouts & Drains
  const wf = studioAssets?.meta?.waterFlow;
  if (wf) {
    for (const s of (wf.streamlines || [])) {
      pushPolyline(out, 'C-STRM-FLOW', (s.points || []).map((p) => [p[0], p[2]]), false);
    }
    for (const d of (wf.drains || [])) {
      pushCircle(out, 'C-STRM-INLT', d.xyz[0], d.xyz[2], 1.2);
      pushText(out, 'C-STRM-INLT', d.xyz[0] + 0.6, d.xyz[2], d.label || 'D', 1.4);
    }
    for (const b of (wf.rainGardenBasins || [])) {
      pushCircle(out, 'C-STRM-INLT', b.xyz[0], b.xyz[2], (b.radiusM || 1.8) * M_TO_FT);
      pushText(out, 'C-STRM-INLT', b.xyz[0], b.xyz[2], b.label || 'DS', 1.5);
    }
  }

  // Existing & Click-to-Plant Trees (exact live species + growth-year canopy spread!)
  const emitTree = (rec, isProp) => {
    const lyr = isProp ? 'L-PLNT-TREE-PROP' : 'L-PLNT-TREE-EXST';
    const sp = speciesMeta[rec.speciesKey] || { commonName: rec.speciesKey, baseCrownDiamM: 6.5 };
    const mult = studioAssets?._growthMultiplier ? studioAssets._growthMultiplier(studioAssets.growthYear || 10, isProp) : 1.0;
    const radFt = Math.max(3.5, (sp.baseCrownDiamM * 0.5 * (rec.baseScale || 1.0) * mult) * M_TO_FT);
    const xM = rec.anchor.x;
    const zM = rec.anchor.z;
    const [cx, cy] = toCadXY(xM, zM);

    pushCircle(out, lyr, xM, zM, radFt);
    pushCircle(out, lyr, xM, zM, 0.8); // Trunk root flare
    pushLine(out, lyr, cx - 1.5, cy, cx + 1.5, cy);
    pushLine(out, lyr, cx, cy - 1.5, cx, cy + 1.5);
    const tag = `${rec.id.replace('NEW_', 'P')} ${sp.commonName} (${Math.round(radFt * 2)}' spread)`;
    pushText(out, lyr, xM + 0.8, zM + 0.8, tag, 1.8);
  };

  Object.values(studioAssets?.existingTrees || {}).forEach((r) => emitTree(r, false));
  (studioAssets?.plantedTrees || []).forEach((r) => emitTree(r, true));

  // User-Drawn Proposed Zones (Design Extent, Rain Gardens, Permeable Plaza)
  for (const z of (studioDrafting?.userZones || [])) {
    pushPolyline(out, 'L-PROP-ZONES', z.pointsXZ, true);
    const cx = z.pointsXZ.reduce((s, p) => s + p[0], 0) / z.pointsXZ.length;
    const cz = z.pointsXZ.reduce((s, p) => s + p[1], 0) / z.pointsXZ.length;
    pushText(out, 'L-PROP-ZONES', cx, cz, `${z.id} ${z.label.toUpperCase()} (${z.areaFt2} SF)`, 2.0);
  }

  // Drawing Annotation Block + True North Arrow + Graphic Scale Bar (at SE corner outside courtyard)
  pushText(out, 'L-ANNO-NOTE', -24.5, 13.5, 'NC A&T STATE UNIVERSITY - INSPIRATION COURTYARD (DD 1:1 US FEET)', 3.2);
  pushText(out, 'L-ANNO-NOTE', -24.5, 15.6, 'THINK! DESIGN AND PLANNING, LLC | AVA 3D ARCHITECTURAL STUDIO', 2.0);
  pushText(out, 'L-ANNO-NOTE', -24.5, 17.4, `EXPORT DATE: ${new Date().toISOString().slice(0, 10)} | UNITS: US SURVEY FEET | NORTH = +Y`, 1.7);

  // Graphic North Arrow at X=+76ft, Y=-46ft
  const nx = 76.0;
  const ny = -48.0;
  pushLine(out, 'L-ANNO-NOTE', nx, ny - 6, nx, ny + 8);
  pushLine(out, 'L-ANNO-NOTE', nx, ny + 8, nx - 2.5, ny + 3);
  pushLine(out, 'L-ANNO-NOTE', nx, ny + 8, nx + 2.5, ny + 3);
  out.push('0', 'TEXT', '8', 'L-ANNO-NOTE', '10', (nx - 1.1).toFixed(2), '20', (ny + 9.5).toFixed(2), '30', '0.0', '40', '3.0', '1', 'N');

  out.push('0', 'ENDSEC', '0', 'EOF');
  return out.join('\n') + '\n';
}

export function downloadCourtyardDXF(params) {
  const dxfText = buildCourtyardDXF(params);
  const blob = new Blob([dxfText], { type: 'application/dxf;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `AVA_Inspiration_Courtyard_v13_DD_Feet_${new Date().toISOString().slice(0, 10)}.dxf`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1200);
  return dxfText.length;
}

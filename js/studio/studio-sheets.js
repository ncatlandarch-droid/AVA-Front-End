// js/studio/studio-sheets.js
// Phase B True-Scale 24"x36" ARCH D Multi-Sheet DD/CD Architectural Drawing Set Engine.
// Generates crisp vector SVG sheets (L-101 Grading/Hydrology, L-201 Planting Plan, L-301 Cost & SITES v2),
// live Sheet Preview Modal, 3-Page Vector ARCH D PDF print export, 300-DPI PNG sheet export, and Plant Schedule CSV.

const M_TO_FT = 3.280839895;

function escXml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}

function money(n) {
  return '$' + Math.round(n || 0).toLocaleString('en-US');
}

export class StudioSheets {
  constructor(studioAssets, studioDrafting, speciesMeta = {}, showToast = () => {}) {
    this.assets = studioAssets;
    this.drafting = studioDrafting;
    this.speciesMeta = speciesMeta;
    this.showToast = showToast;
    this.activeSheetId = 'L-101';
    this._svgCache = {};
  }

  _collectLiveData() {
    const cad = this.drafting?.cadData || {};
    const man = this.assets?.manifest || {};
    const cats = man.summary?.categories || [];
    const totalSF = man.summary?.totalSurfaceSF || 14901.9;
    const canopy = this.assets?.getCanopyStats ? this.assets.getCanopyStats() : { treeCount: 2, canopyPct: 9.7, nativeCount: 1, addedTreeCost: 0, understoryActive: true };
    const zones = this.drafting?.userZones || [];
    const zoneSum = this.drafting?.getProposedZonesSummary ? this.drafting.getProposedZonesSummary() : { addedCost: 0, rainGardenSF: 0, permeableSF: 0, sitesBonus: 0 };

    const lawnCat = cats.find((c) => c.category === 'lawn');
    const lawnSF = lawnCat ? lawnCat.area_ft2 : 7459.1;
    const perviousPct = Math.round(((lawnSF + zoneSum.rainGardenSF + zoneSum.permeableSF) / totalSF) * 100);
    const hardscapePct = Math.max(0, 100 - Math.min(95, perviousPct));

    const baseCost = cats.reduce((acc, c) => acc + (c.estCost || 0), 0);
    const understoryCost = canopy.understoryActive ? Math.round(lawnSF * 3.8) : 0;
    const subtotalCost = baseCost + canopy.addedTreeCost + understoryCost + zoneSum.addedCost;
    const contingency = Math.round(subtotalCost * 0.15);
    const grandTotal = subtotalCost + contingency;

    let sitesEst = 63 + Math.min(18, Math.round(canopy.canopyPct * 0.65)) + (canopy.understoryActive ? 14 : 0) + Math.min(12, canopy.nativeCount * 3) + (zoneSum.sitesBonus || 0);
    sitesEst = Math.min(190, sitesEst);
    const tier = sitesEst >= 135 ? 'Platinum' : sitesEst >= 100 ? 'Gold' : sitesEst >= 85 ? 'Silver' : sitesEst >= 70 ? 'Certified' : 'Baseline';

    const allTrees = [
      ...Object.values(this.assets?.existingTrees || {}).map((r) => ({ ...r, isProp: false })),
      ...(this.assets?.plantedTrees || []).map((r) => ({ ...r, isProp: true }))
    ];

    return {
      cad, cats, totalSF, lawnSF, perviousPct: Math.min(95, perviousPct), hardscapePct,
      canopy, zones, zoneSum, baseCost, understoryCost, subtotalCost, contingency, grandTotal,
      sitesEst, tier, allTrees, dateStr: new Date().toISOString().slice(0, 10)
    };
  }

  _makePlanTransform() {
    // True-scale isotropic North-Up map projection into left plan viewport (x: 56..1076, y: 62..1128)
    const minX = -32.0, maxX = 22.5;
    const minZ = -35.5, maxZ = 16.5;
    const boxX = 56, boxY = 64, boxW = 1018, boxH = 1068;
    const pxPerM = Math.min(boxW / (maxX - minX), boxH / (maxZ - minZ));
    const drawW = (maxX - minX) * pxPerM;
    const drawH = (maxZ - minZ) * pxPerM;
    const offX = boxX + (boxW - drawW) * 0.5;
    const offY = boxY + (boxH - drawH) * 0.5;

    const pt = (xM, zM) => [
      Number((offX + (xM - minX) * pxPerM).toFixed(1)),
      Number((offY + (zM - minZ) * pxPerM).toFixed(1))
    ];
    const polyStr = (ring) => ring.map(([x, z]) => pt(x, z).join(',')).join(' ');
    return { pt, polyStr, pxPerM, boxX, boxY, boxW, boxH };
  }

  _renderTitleBlock(sheetNo, sheetTitle, sheetSubtitle, pageIdx, data, pxPerM) {
    const scale30FtPx = Math.round((30 / M_TO_FT) * pxPerM);
    const segPx = Math.round(scale30FtPx / 3);
    const barW = segPx * 3;
    return `
      <!-- Outer & Inner ARCH D Sheet Borders -->
      <rect x="0" y="0" width="1800" height="1200" fill="#ffffff" />
      <rect x="18" y="18" width="1764" height="1164" fill="none" stroke="#0f172a" stroke-width="3.2" />
      <rect x="26" y="26" width="1748" height="1148" fill="none" stroke="#0f172a" stroke-width="1.1" />

      <!-- Right Architectural Title Block (x=1526..1774) -->
      <line x1="1526" y1="26" x2="1526" y2="1174" stroke="#0f172a" stroke-width="2.2" />
      <rect x="1527" y="27" width="246" height="132" fill="#004684" />
      <rect x="1527" y="153" width="246" height="6" fill="#FDB927" />
      <text x="1650" y="68" text-anchor="middle" fill="#FDB927" font-family="Outfit,Inter,sans-serif" font-size="18" font-weight="800" letter-spacing="1.2">THINK! DESIGN</text>
      <text x="1650" y="92" text-anchor="middle" fill="#ffffff" font-family="Outfit,Inter,sans-serif" font-size="14" font-weight="700" letter-spacing="0.8">&amp; PLANNING, LLC</text>
      <text x="1650" y="118" text-anchor="middle" fill="#bae6fd" font-family="Inter,sans-serif" font-size="9.5" font-weight="600">LANDSCAPE ARCHITECTURE</text>
      <text x="1650" y="134" text-anchor="middle" fill="#bae6fd" font-family="Inter,sans-serif" font-size="9.5" font-weight="600">AVA 3D ARCHITECTURAL STUDIO</text>

      <!-- Project Identity -->
      <line x1="1526" y1="305" x2="1774" y2="305" stroke="#0f172a" stroke-width="1.2" />
      <text x="1542" y="186" fill="#64748b" font-family="Inter,sans-serif" font-size="9.5" font-weight="700">PROJECT</text>
      <text x="1542" y="208" fill="#0f172a" font-family="Outfit,Inter,sans-serif" font-size="15.5" font-weight="800">INSPIRATION COURTYARD</text>
      <text x="1542" y="228" fill="#334155" font-family="Inter,sans-serif" font-size="11" font-weight="600">NC A&amp;T State University</text>
      <text x="1542" y="245" fill="#475569" font-family="Inter,sans-serif" font-size="10.5">College of Engineering · Monroe</text>
      <text x="1542" y="261" fill="#475569" font-family="Inter,sans-serif" font-size="10.5">&amp; McNair Hall · Greensboro, NC</text>
      <rect x="1542" y="274" width="212" height="20" rx="3" fill="#fef3c7" stroke="#f59e0b" stroke-width="0.9" />
      <text x="1648" y="288" text-anchor="middle" fill="#92400e" font-family="Inter,sans-serif" font-size="9.5" font-weight="700">60% DESIGN DEVELOPMENT</text>

      <!-- Principal, Datum & Issue Metadata -->
      <line x1="1526" y1="490" x2="1774" y2="490" stroke="#0f172a" stroke-width="1.2" />
      <text x="1542" y="328" fill="#64748b" font-family="Inter,sans-serif" font-size="9" font-weight="700">PRINCIPAL-IN-CHARGE</text>
      <text x="1542" y="346" fill="#0f172a" font-family="Inter,sans-serif" font-size="11.5" font-weight="700">William "Chris" Harrison</text>
      <text x="1542" y="362" fill="#475569" font-family="Inter,sans-serif" font-size="10">Owner · Think! Design &amp; Planning</text>
      <text x="1542" y="390" fill="#64748b" font-family="Inter,sans-serif" font-size="9" font-weight="700">HORIZONTAL / VERTICAL DATUM</text>
      <text x="1542" y="407" fill="#0f172a" font-family="Inter,sans-serif" font-size="10.5" font-weight="600">Pix4D ENU · NAVD88 (674'-678')</text>
      <text x="1542" y="434" fill="#64748b" font-family="Inter,sans-serif" font-size="9" font-weight="700">ISSUE DATE &amp; SOURCE</text>
      <text x="1542" y="451" fill="#0f172a" font-family="Inter,sans-serif" font-size="10.5" font-weight="600">${escXml(data.dateStr)} · v13 Digital Twin</text>
      <text x="1542" y="472" fill="#0f172a" font-family="Inter,sans-serif" font-size="10" font-weight="600">ARCH D (24" x 36" LANDSCAPE)</text>

      <!-- True North Arrow & Graphic Scale Bar -->
      <line x1="1526" y1="710" x2="1774" y2="710" stroke="#0f172a" stroke-width="1.2" />
      <g transform="translate(1650,558)">
        <circle cx="0" cy="0" r="34" fill="#f8fafc" stroke="#0f172a" stroke-width="1.6" />
        <polygon points="0,-28 11,10 0,2 -11,10" fill="#004684" />
        <polygon points="0,-28 11,10 0,2" fill="#FDB927" />
        <text x="0" y="-39" text-anchor="middle" fill="#0f172a" font-family="Outfit,Inter,sans-serif" font-size="14" font-weight="800">N</text>
      </g>
      <text x="1650" y="618" text-anchor="middle" fill="#475569" font-family="Inter,sans-serif" font-size="9.5" font-weight="700">TRUE NORTH · GRAPHIC SCALE</text>
      <g transform="translate(${1650 - Math.round(barW / 2)}, 634)">
        <rect x="0" y="0" width="${segPx}" height="10" fill="#0f172a" stroke="#0f172a" stroke-width="1" />
        <rect x="${segPx}" y="0" width="${segPx}" height="10" fill="#ffffff" stroke="#0f172a" stroke-width="1" />
        <rect x="${segPx * 2}" y="0" width="${segPx}" height="10" fill="#0f172a" stroke="#0f172a" stroke-width="1" />
        <text x="0" y="25" text-anchor="middle" fill="#0f172a" font-family="Inter,sans-serif" font-size="10" font-weight="700">0'</text>
        <text x="${segPx}" y="25" text-anchor="middle" fill="#0f172a" font-family="Inter,sans-serif" font-size="10" font-weight="700">10'</text>
        <text x="${segPx * 2}" y="25" text-anchor="middle" fill="#0f172a" font-family="Inter,sans-serif" font-size="10" font-weight="700">20'</text>
        <text x="${barW}" y="25" text-anchor="middle" fill="#0f172a" font-family="Inter,sans-serif" font-size="10" font-weight="700">30'</text>
      </g>
      <text x="1650" y="692" text-anchor="middle" fill="#64748b" font-family="Inter,sans-serif" font-size="9.5">1:1 TRUE ORTHOGRAPHIC FEET</text>

      <!-- Sheet Title -->
      <line x1="1526" y1="985" x2="1774" y2="985" stroke="#0f172a" stroke-width="1.2" />
      <text x="1542" y="738" fill="#64748b" font-family="Inter,sans-serif" font-size="9.5" font-weight="700">SHEET TITLE</text>
      <text x="1542" y="768" fill="#004684" font-family="Outfit,Inter,sans-serif" font-size="17" font-weight="800">${escXml(sheetTitle)}</text>
      <text x="1542" y="792" fill="#334155" font-family="Inter,sans-serif" font-size="11.5" font-weight="600">${escXml(sheetSubtitle)}</text>
      <text x="1542" y="840" fill="#64748b" font-family="Inter,sans-serif" font-size="9.5" font-weight="700">GENERAL NOTES</text>
      <text x="1542" y="858" fill="#475569" font-family="Inter,sans-serif" font-size="9.5">1. Verify all existing utilities prior</text>
      <text x="1542" y="872" fill="#475569" font-family="Inter,sans-serif" font-size="9.5">   to excavation (NC 811).</text>
      <text x="1542" y="890" fill="#475569" font-family="Inter,sans-serif" font-size="9.5">2. Protect existing Monroe &amp;</text>
      <text x="1542" y="904" fill="#475569" font-family="Inter,sans-serif" font-size="9.5">   McNair foundations &amp; tree CRZs.</text>
      <text x="1542" y="922" fill="#475569" font-family="Inter,sans-serif" font-size="9.5">3. All costs RS Means 2026 basis;</text>
      <text x="1542" y="936" fill="#475569" font-family="Inter,sans-serif" font-size="9.5">   preliminary opinion of cost.</text>

      <!-- Sheet Number Box -->
      <rect x="1527" y="986" width="246" height="187" fill="#f8fafc" />
      <text x="1650" y="1024" text-anchor="middle" fill="#64748b" font-family="Inter,sans-serif" font-size="10.5" font-weight="700" letter-spacing="1">SHEET NUMBER</text>
      <text x="1650" y="1102" text-anchor="middle" fill="#004684" font-family="Outfit,Inter,sans-serif" font-size="68" font-weight="800">${escXml(sheetNo)}</text>
      <text x="1650" y="1146" text-anchor="middle" fill="#475569" font-family="Inter,sans-serif" font-size="11" font-weight="700">SHEET ${pageIdx} OF 3</text>
    `;
  }

  _renderArchitecturalBase(tf, cad, mode = 'grading') {
    const layers = cad.layers || {};
    const paveFill = mode === 'materials' ? '#cbd5e1' : '#f1f5f9';
    const bedFill = mode === 'materials' ? '#bbf7d0' : (mode === 'planting' ? '#dcfce7' : '#ecfdf5');
    const wallFill = mode === 'materials' ? '#93c5fd' : '#cbd5e1';

    let out = `<g clip-path="url(#planClip)">`;
    out += `<rect x="${tf.boxX}" y="${tf.boxY}" width="${tf.boxW}" height="${tf.boxH}" fill="#fafafa" />`;

    // Subtle 20-ft architectural survey grid
    const stepPx = (20 / M_TO_FT) * tf.pxPerM;
    for (let gx = tf.boxX; gx < tf.boxX + tf.boxW; gx += stepPx) {
      out += `<line x1="${gx.toFixed(1)}" y1="${tf.boxY}" x2="${gx.toFixed(1)}" y2="${tf.boxY + tf.boxH}" stroke="#e2e8f0" stroke-width="0.6" />`;
    }
    for (let gy = tf.boxY; gy < tf.boxY + tf.boxH; gy += stepPx) {
      out += `<line x1="${tf.boxX}" y1="${gy.toFixed(1)}" x2="${tf.boxX + tf.boxW}" y2="${gy.toFixed(1)}" stroke="#e2e8f0" stroke-width="0.6" />`;
    }

    // Courtyard core boundary
    for (const r of (layers['L-SITE-BNDY'] || [])) {
      out += `<polygon points="${tf.polyStr(r)}" fill="#ffffff" stroke="#ef4444" stroke-width="1.4" stroke-dasharray="9 5" />`;
    }
    // Paving & Walks
    for (const r of (layers['L-SITE-PAVE'] || [])) {
      out += `<polygon points="${tf.polyStr(r)}" fill="${paveFill}" stroke="#64748b" stroke-width="1.1" />`;
    }
    // Planting Beds & Lawn
    for (const r of (layers['L-PLNT-BEDS'] || [])) {
      out += `<polygon points="${tf.polyStr(r)}" fill="${bedFill}" stroke="#15803d" stroke-width="1.1" />`;
    }
    // Concrete Seat Walls & Stairs
    for (const r of (layers['L-SITE-WALL'] || [])) {
      out += `<polygon points="${tf.polyStr(r)}" fill="${wallFill}" stroke="#1e3a8a" stroke-width="1.4" />`;
    }
    // Awnings
    for (const r of (layers['L-SITE-AWNG'] || [])) {
      out += `<polygon points="${tf.polyStr(r)}" fill="rgba(29,78,216,0.18)" stroke="#1d4ed8" stroke-width="1.3" stroke-dasharray="4 3" />`;
    }
    // Sculpture
    for (const r of (layers['L-SITE-SCUL'] || [])) {
      out += `<polygon points="${tf.polyStr(r)}" fill="#fde047" stroke="#a16207" stroke-width="1.5" />`;
    }
    // Surrounding Campus Buildings (Monroe Hall, McNair Hall, West Wing)
    for (const b of (layers['A-BLDG-OUTL'] || [])) {
      out += `<polygon points="${tf.polyStr(b.ring)}" fill="url(#bldgHatch)" stroke="#0f172a" stroke-width="2.2" />`;
      if (b.centroid && (b.id === 'bldg_00' || b.id === 'bldg_05' || b.id === 'bldg_02' || b.id === 'bldg_08')) {
        const [lx, ly] = tf.pt(b.centroid[0], Math.max(-33.0, Math.min(14.5, b.centroid[1])));
        const shortName = b.id === 'bldg_00' ? 'MONROE HALL' : b.id === 'bldg_05' ? 'MCNAIR HALL' : b.id === 'bldg_02' ? 'WEST LINK' : 'MCNAIR TOWER';
        out += `<rect x="${lx - 58}" y="${ly - 11}" width="116" height="20" rx="3" fill="rgba(255,255,255,0.9)" />`;
        out += `<text x="${lx}" y="${ly + 3}" text-anchor="middle" fill="#0f172a" font-family="Outfit,Inter,sans-serif" font-size="11.5" font-weight="800" letter-spacing="0.7">${shortName}</text>`;
      }
    }
    return out;
  }

  _renderUserZones(tf, zones) {
    let out = '';
    for (const z of zones) {
      const dash = z.type === 'extent' ? ' stroke-dasharray="10 5"' : '';
      const fillOp = z.type === 'extent' ? '0.07' : '0.32';
      out += `<polygon points="${tf.polyStr(z.pointsXZ)}" fill="${z.cssColor}" fill-opacity="${fillOp}" stroke="${z.cssColor}" stroke-width="2.6"${dash} />`;
      const cx = z.pointsXZ.reduce((s, p) => s + p[0], 0) / z.pointsXZ.length;
      const cz = z.pointsXZ.reduce((s, p) => s + p[1], 0) / z.pointsXZ.length;
      const [lx, ly] = tf.pt(cx, cz);
      out += `<rect x="${lx - 56}" y="${ly - 12}" width="112" height="22" rx="4" fill="#0f172a" fill-opacity="0.88" />`;
      out += `<text x="${lx}" y="${ly + 3}" text-anchor="middle" fill="#ffffff" font-family="Inter,sans-serif" font-size="10.5" font-weight="700">${escXml(z.id)} · ${z.areaFt2.toLocaleString()} ft²</text>`;
    }
    return out;
  }

  _buildSheetL101(data) {
    const tf = this._makePlanTransform();
    const cad = data.cad;
    const wf = this.assets?.meta?.waterFlow || {};
    let plan = this._renderArchitecturalBase(tf, cad, 'grading');

    // 1-ft Topographic Contours
    for (const c of (cad.contours || [])) {
      const col = c.major ? '#b45309' : '#d97706';
      const sw = c.major ? '2.1' : '1.05';
      const dash = c.major ? '' : ' stroke-dasharray="5 3"';
      for (const poly of (c.polylines || [])) {
        const pts = poly.map(([x, z]) => tf.pt(x, z).join(',')).join(' ');
        plan += `<polyline points="${pts}" fill="none" stroke="${col}" stroke-width="${sw}"${dash} />`;
        if (poly.length >= 5) {
          const mid = poly[Math.floor(poly.length / 2)];
          const [mx, my] = tf.pt(mid[0], mid[1]);
          plan += `<rect x="${mx - 16}" y="${my - 8}" width="32" height="15" rx="2" fill="#ffffff" fill-opacity="0.92" />`;
          plan += `<text x="${mx}" y="${my + 3}" text-anchor="middle" fill="${col}" font-family="Inter,sans-serif" font-size="10" font-weight="700">${c.elevFt}'</text>`;
        }
      }
    }

    // Topographic Stormwater Flow Streamlines + Drains + Rain-Garden Basins
    for (const b of (wf.rainGardenBasins || [])) {
      const [bx, by] = tf.pt(b.xyz[0], b.xyz[2]);
      const rPx = (b.radiusM || 1.8) * tf.pxPerM;
      plan += `<circle cx="${bx}" cy="${by}" r="${rPx.toFixed(1)}" fill="#10b981" fill-opacity="0.22" stroke="#059669" stroke-width="1.6" stroke-dasharray="5 3" />`;
    }
    for (const s of (wf.streamlines || [])) {
      const pts = (s.points || []).map((p) => tf.pt(p[0], p[2]).join(',')).join(' ');
      const isDS = s.kind === 'downspout';
      plan += `<polyline points="${pts}" fill="none" stroke="${isDS ? '#0284c7' : '#38bdf8'}" stroke-width="${isDS ? '2.5' : '1.6'}" marker-end="url(#flowArrow)" />`;
    }
    for (const d of (wf.drains || [])) {
      const [dx, dy] = tf.pt(d.xyz[0], d.xyz[2]);
      plan += `<circle cx="${dx}" cy="${dy}" r="6.5" fill="#cffafe" stroke="#0e7490" stroke-width="2" />`;
      plan += `<text x="${dx + 9}" y="${dy + 3}" fill="#0e7490" font-family="Inter,sans-serif" font-size="9.5" font-weight="700">${escXml(d.label || 'D')}</text>`;
    }

    // Spot Elevations
    for (const sp of (cad.spotElevations || [])) {
      const [sx, sy] = tf.pt(sp.xz[0], sp.xz[1]);
      plan += `<line x1="${sx - 5}" y1="${sy}" x2="${sx + 5}" y2="${sy}" stroke="#004684" stroke-width="1.6" />`;
      plan += `<line x1="${sx}" y1="${sy - 5}" x2="${sx}" y2="${sy + 5}" stroke="#004684" stroke-width="1.6" />`;
      plan += `<text x="${sx + 7}" y="${sy - 4}" fill="#004684" font-family="Inter,sans-serif" font-size="10" font-weight="700">+${sp.elevFt.toFixed(1)}'</text>`;
    }

    plan += this._renderUserZones(tf, data.zones);
    plan += `</g><rect x="${tf.boxX}" y="${tf.boxY}" width="${tf.boxW}" height="${tf.boxH}" fill="none" stroke="#0f172a" stroke-width="1.5" />`;

    // Right Schedule Column (x: 1094..1504)
    const sched = `
      <rect x="1094" y="64" width="412" height="1068" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.2" />
      <rect x="1094" y="64" width="412" height="36" fill="#004684" />
      <text x="1110" y="87" fill="#ffffff" font-family="Outfit,Inter,sans-serif" font-size="13.5" font-weight="700">EXISTING CONDITIONS &amp; HYDROLOGY SUMMARY</text>

      <text x="1110" y="128" fill="#0f172a" font-family="Inter,sans-serif" font-size="11.5" font-weight="700">SITE TOPOGRAPHY (NAVD88 / PIX4D DSM)</text>
      <text x="1110" y="150" fill="#334155" font-family="Inter,sans-serif" font-size="11">Courtyard Core Area: <tspan font-weight="700">${Math.round(data.totalSF).toLocaleString()} ft² (0.34 ac)</tspan></text>
      <text x="1110" y="170" fill="#334155" font-family="Inter,sans-serif" font-size="11">High Point (East Entry Curb): <tspan font-weight="700">678.1 ft</tspan></text>
      <text x="1110" y="190" fill="#334155" font-family="Inter,sans-serif" font-size="11">Low Point (NW Monroe Entry): <tspan font-weight="700">674.4 ft</tspan></text>
      <text x="1110" y="210" fill="#334155" font-family="Inter,sans-serif" font-size="11">Total East-to-West Relief: <tspan font-weight="700">3.7 ft (~2.6% avg grade)</tspan></text>
      <text x="1110" y="230" fill="#334155" font-family="Inter,sans-serif" font-size="11">Existing Hardscape / Pervious: <tspan font-weight="700">${data.hardscapePct}% / ${data.perviousPct}%</tspan></text>

      <line x1="1110" y1="252" x2="1490" y2="252" stroke="#cbd5e1" stroke-width="1" />
      <text x="1110" y="278" fill="#0f172a" font-family="Inter,sans-serif" font-size="11.5" font-weight="700">STORMWATER INFRASTRUCTURE &amp; RUNOFF</text>
      <text x="1110" y="300" fill="#334155" font-family="Inter,sans-serif" font-size="10.8">• Roof Downspouts (DS2-DS4): Discharge directly</text>
      <text x="1110" y="317" fill="#334155" font-family="Inter,sans-serif" font-size="10.8">  into Monroe Hall north foundation planting bed.</text>
      <text x="1110" y="339" fill="#334155" font-family="Inter,sans-serif" font-size="10.8">• Storm Drain Inlets (D1-D7): 7 verified courtyard</text>
      <text x="1110" y="356" fill="#334155" font-family="Inter,sans-serif" font-size="10.8">  catch basins capturing sheet flow off east plaza.</text>
      <text x="1110" y="378" fill="#334155" font-family="Inter,sans-serif" font-size="10.8">• Rain-Garden Opportunity: 3 bioretention basins</text>
      <text x="1110" y="395" fill="#334155" font-family="Inter,sans-serif" font-size="10.8">  intercepting Monroe roof runoff (SITES S3.3).</text>

      <line x1="1110" y1="422" x2="1490" y2="422" stroke="#cbd5e1" stroke-width="1" />
      <text x="1110" y="448" fill="#0f172a" font-family="Inter,sans-serif" font-size="11.5" font-weight="700">GRAPHIC SYMBOL LEGEND</text>
      <line x1="1112" y1="474" x2="1164" y2="474" stroke="#b45309" stroke-width="2.4" />
      <text x="1178" y="478" fill="#334155" font-family="Inter,sans-serif" font-size="11">Major 2-ft Index Contour (674', 676', 678')</text>
      <line x1="1112" y1="502" x2="1164" y2="502" stroke="#d97706" stroke-width="1.2" stroke-dasharray="5 3" />
      <text x="1178" y="506" fill="#334155" font-family="Inter,sans-serif" font-size="11">Minor 1-ft Contour (675', 677')</text>
      <line x1="1112" y1="530" x2="1164" y2="530" stroke="#0284c7" stroke-width="2.4" marker-end="url(#flowArrow)" />
      <text x="1178" y="534" fill="#334155" font-family="Inter,sans-serif" font-size="11">Steepest-Descent Stormwater Flow Path</text>
      <circle cx="1138" cy="560" r="6.5" fill="#cffafe" stroke="#0e7490" stroke-width="2" />
      <text x="1178" y="564" fill="#334155" font-family="Inter,sans-serif" font-size="11">Existing Storm Drain Inlet (D1-D7)</text>
      <circle cx="1138" cy="590" r="8" fill="#10b981" fill-opacity="0.25" stroke="#059669" stroke-width="1.5" stroke-dasharray="4 2" />
      <text x="1178" y="594" fill="#334155" font-family="Inter,sans-serif" font-size="11">Proposed Bioretention / Rain-Garden Zone</text>
      <line x1="1112" y1="620" x2="1164" y2="620" stroke="#ef4444" stroke-width="1.6" stroke-dasharray="8 4" />
      <text x="1178" y="624" fill="#334155" font-family="Inter,sans-serif" font-size="11">Project Core Limit of Work Boundary</text>

      <line x1="1110" y1="654" x2="1490" y2="654" stroke="#cbd5e1" stroke-width="1" />
      <text x="1110" y="680" fill="#0f172a" font-family="Inter,sans-serif" font-size="11.5" font-weight="700">BENCHMARK SPOT ELEVATIONS</text>
      ${(cad.spotElevations || []).map((s, idx) => `
        <text x="1110" y="${706 + idx * 24}" fill="#334155" font-family="Inter,sans-serif" font-size="10.8">${escXml(s.label)}</text>
        <text x="1488" y="${706 + idx * 24}" text-anchor="end" fill="#004684" font-family="Inter,sans-serif" font-size="10.8" font-weight="700">+${s.elevFt.toFixed(1)} ft</text>
      `).join('')}
    `;

    return this._wrapSvg('L-101', 'EXISTING CONDITIONS', '1-FT GRADING & STORMWATER', 1, data, tf.pxPerM, plan + sched);
  }

  _buildSheetL201(data) {
    const tf = this._makePlanTransform();
    let plan = this._renderArchitecturalBase(tf, data.cad, 'planting');
    plan += this._renderUserZones(tf, data.zones.filter((z) => z.type !== 'permeable_plaza'));

    // Architectural Tree Canopy Symbols (Distinct Deciduous vs. Evergreen graphics!)
    const rowsBySpecies = new Map();
    for (const rec of data.allTrees) {
      const sp = this.speciesMeta[rec.speciesKey] || { commonName: rec.speciesKey, scientificName: '', habit: 'deciduous', nativeNC: true, baseCrownDiamM: 6.5, unitCost: 750 };
      const mult = this.assets?._growthMultiplier ? this.assets._growthMultiplier(this.assets.growthYear || 10, rec.isProp) : 1.0;
      const radM = sp.baseCrownDiamM * 0.5 * (rec.baseScale || 1.0) * mult;
      const radPx = Math.max(18, radM * tf.pxPerM);
      const [cx, cy] = tf.pt(rec.anchor.x, rec.anchor.z);
      const isEver = sp.habit === 'evergreen';
      const strokeCol = rec.isProp ? '#15803d' : '#004684';
      const fillCol = isEver ? '#16a34a' : (rec.isProp ? '#4ade80' : '#86efac');

      // Outer architectural canopy crown
      plan += `<circle cx="${cx}" cy="${cy}" r="${radPx.toFixed(1)}" fill="${fillCol}" fill-opacity="0.34" stroke="${strokeCol}" stroke-width="${rec.isProp ? '2.4' : '2.0'}"${isEver ? ' stroke-dasharray="6 3"' : ''} />`;
      plan += `<circle cx="${cx}" cy="${cy}" r="${(radPx * 0.72).toFixed(1)}" fill="none" stroke="${strokeCol}" stroke-width="0.9" stroke-opacity="0.5" />`;
      plan += `<circle cx="${cx}" cy="${cy}" r="3.5" fill="${strokeCol}" />`;
      const tag = rec.id.replace('NEW_', 'P');
      plan += `<rect x="${cx - 16}" y="${cy - 22}" width="32" height="16" rx="3" fill="${strokeCol}" />`;
      plan += `<text x="${cx}" y="${cy - 10.5}" text-anchor="middle" fill="#ffffff" font-family="Inter,sans-serif" font-size="10" font-weight="800">${escXml(tag)}</text>`;

      const key = `${rec.isProp ? 'PROP' : 'EXST'}|${rec.speciesKey}`;
      if (!rowsBySpecies.has(key)) {
        rowsBySpecies.set(key, { status: rec.isProp ? 'Proposed' : 'Existing', sp, qty: 0, spreadFt: Math.round(radM * 2 * M_TO_FT) });
      }
      rowsBySpecies.get(key).qty++;
    }

    plan += `</g><rect x="${tf.boxX}" y="${tf.boxY}" width="${tf.boxW}" height="${tf.boxH}" fill="none" stroke="#0f172a" stroke-width="1.5" />`;

    const schedRows = Array.from(rowsBySpecies.values());
    const sched = `
      <rect x="1094" y="64" width="412" height="1068" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.2" />
      <rect x="1094" y="64" width="412" height="36" fill="#15803d" />
      <text x="1110" y="87" fill="#ffffff" font-family="Outfit,Inter,sans-serif" font-size="13.5" font-weight="700">ASLA BOTANICAL PLANT SCHEDULE (YR ${this.assets?.growthYear || 10})</text>

      <text x="1110" y="124" fill="#0f172a" font-family="Inter,sans-serif" font-size="11" font-weight="700">CANOPY TREES (${data.canopy.treeCount} TOTAL · ${data.canopy.canopyPct}% COVERAGE)</text>
      <rect x="1106" y="136" width="388" height="22" fill="#e2e8f0" />
      <text x="1112" y="151" fill="#0f172a" font-family="Inter,sans-serif" font-size="9.5" font-weight="700">QTY</text>
      <text x="1144" y="151" fill="#0f172a" font-family="Inter,sans-serif" font-size="9.5" font-weight="700">SPECIES (COMMON / BOTANICAL)</text>
      <text x="1488" y="151" text-anchor="end" fill="#0f172a" font-family="Inter,sans-serif" font-size="9.5" font-weight="700">SPREAD</text>

      ${schedRows.map((r, idx) => {
        const y = 178 + idx * 46;
        return `
          <line x1="1106" y1="${y + 24}" x2="1494" y2="${y + 24}" stroke="#e2e8f0" stroke-width="1" />
          <text x="1116" y="${y}" fill="#004684" font-family="Inter,sans-serif" font-size="11.5" font-weight="800">${r.qty}</text>
          <text x="1144" y="${y}" fill="#0f172a" font-family="Inter,sans-serif" font-size="11" font-weight="700">${escXml(r.sp.commonName)} (${r.status})</text>
          <text x="1144" y="${y + 15}" fill="#475569" font-family="Inter,sans-serif" font-size="9.5" font-style="italic">${escXml(r.sp.scientificName)} · ${r.sp.habit} ${r.sp.nativeNC ? '· NC Native' : ''}</text>
          <text x="1488" y="${y}" text-anchor="end" fill="#15803d" font-family="Inter,sans-serif" font-size="10.5" font-weight="700">${r.spreadFt} ft</text>
        `;
      }).join('')}

      <line x1="1106" y1="680" x2="1494" y2="680" stroke="#94a3b8" stroke-width="1.2" />
      <text x="1110" y="706" fill="#0f172a" font-family="Inter,sans-serif" font-size="11" font-weight="700">FOUNDATION &amp; BIORETENTION UNDERSTORY</text>
      <text x="1110" y="732" fill="#334155" font-family="Inter,sans-serif" font-size="10.5"><tspan font-weight="700">Ilex glabra 'Shamrock'</tspan> (Inkberry Holly · Evergreen)</text>
      <text x="1110" y="749" fill="#64748b" font-family="Inter,sans-serif" font-size="9.5">Monroe Hall north foundation bed · 36" O.C. · #3 Cont.</text>
      <text x="1110" y="775" fill="#334155" font-family="Inter,sans-serif" font-size="10.5"><tspan font-weight="700">Carex stricta / Juncus effusus</tspan> (Tussock Sedge)</text>
      <text x="1110" y="792" fill="#64748b" font-family="Inter,sans-serif" font-size="9.5">Downspout rain-garden pockets DS2-DS4 · 18" O.C. · #1</text>
      <text x="1110" y="818" fill="#334155" font-family="Inter,sans-serif" font-size="10.5"><tspan font-weight="700">Muhlenbergia capillaris</tspan> (NC Pink Muhly Grass)</text>
      <text x="1110" y="835" fill="#64748b" font-family="Inter,sans-serif" font-size="9.5">Seat-wall perimeter pockets · 24" O.C. · #1 Cont.</text>
      <text x="1110" y="861" fill="#334155" font-family="Inter,sans-serif" font-size="10.5"><tspan font-weight="700">Rudbeckia fulgida</tspan> (Black-Eyed Susan · Pollinator)</text>
      <text x="1110" y="878" fill="#64748b" font-family="Inter,sans-serif" font-size="9.5">Sun border accents · 18" O.C. · #1 Cont.</text>

      <rect x="1108" y="924" width="384" height="184" rx="6" fill="#ecfdf5" stroke="#10b981" stroke-width="1.2" />
      <text x="1124" y="950" fill="#065f46" font-family="Outfit,Inter,sans-serif" font-size="12" font-weight="800">PLANTING SPECIFICATION NOTES</text>
      <text x="1124" y="974" fill="#064e3b" font-family="Inter,sans-serif" font-size="10">• All woody stock ANSI Z60.1 nursery grown, Zone 7b.</text>
      <text x="1124" y="994" fill="#064e3b" font-family="Inter,sans-serif" font-size="10">• Excavate tree pits 2.5x rootball width; set root flare</text>
      <text x="1124" y="1010" fill="#064e3b" font-family="Inter,sans-serif" font-size="10">  1"-2" proud of finished grade; 3" pine bark mulch.</text>
      <text x="1124" y="1030" fill="#064e3b" font-family="Inter,sans-serif" font-size="10">• Bioretention soil mix: 85% sand, 10% fines, 5% compost.</text>
      <text x="1124" y="1050" fill="#064e3b" font-family="Inter,sans-serif" font-size="10">• Native NC Species Count: ${data.canopy.nativeCount} of ${data.canopy.treeCount} canopy trees.</text>
      <text x="1124" y="1070" fill="#064e3b" font-family="Inter,sans-serif" font-size="10">• Evergreen Winter Structure: ${data.canopy.evergreenCount || 0} evergreen trees.</text>
    `;

    return this._wrapSvg('L-201', 'PLANTING PLAN', 'CANOPY & BOTANICAL SCHEDULE', 2, data, tf.pxPerM, plan + sched);
  }

  _buildSheetL301(data) {
    const tf = this._makePlanTransform();
    let plan = this._renderArchitecturalBase(tf, data.cad, 'materials');
    plan += this._renderUserZones(tf, data.zones);
    plan += `</g><rect x="${tf.boxX}" y="${tf.boxY}" width="${tf.boxW}" height="${tf.boxH}" fill="none" stroke="#0f172a" stroke-width="1.5" />`;

    const costRows = [
      ...data.cats.filter((c) => (c.estCost || 0) > 0).map((c) => ({ name: `${c.label} (${Math.round(c.area_ft2).toLocaleString()} ft²)`, cost: c.estCost })),
      ...(data.understoryCost > 0 ? [{ name: `Native Foundation & Bed Understory`, cost: data.understoryCost }] : []),
      ...(data.canopy.addedTreeCost > 0 ? [{ name: `Proposed Canopy Trees (${data.canopy.plantedCount} ea)`, cost: data.canopy.addedTreeCost }] : []),
      ...data.zones.filter((z) => z.estCost > 0).map((z) => ({ name: `${z.id} ${z.label} (${z.areaFt2.toLocaleString()} ft²)`, cost: z.estCost }))
    ];

    const sched = `
      <rect x="1094" y="64" width="412" height="1068" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.2" />
      <rect x="1094" y="64" width="412" height="36" fill="#0f172a" />
      <text x="1110" y="87" fill="#FDB927" font-family="Outfit,Inter,sans-serif" font-size="13.5" font-weight="700">RS MEANS COST ESTIMATE &amp; SITES v2</text>

      <rect x="1106" y="114" width="388" height="22" fill="#e2e8f0" />
      <text x="1112" y="129" fill="#0f172a" font-family="Inter,sans-serif" font-size="9.5" font-weight="700">WORK ITEM / QUANTITY</text>
      <text x="1488" y="129" text-anchor="end" fill="#0f172a" font-family="Inter,sans-serif" font-size="9.5" font-weight="700">EST. COST (USD)</text>

      ${costRows.slice(0, 14).map((row, idx) => {
        const y = 156 + idx * 28;
        return `
          <line x1="1106" y1="${y + 9}" x2="1494" y2="${y + 9}" stroke="#e2e8f0" stroke-width="0.9" />
          <text x="1112" y="${y}" fill="#334155" font-family="Inter,sans-serif" font-size="10.2">${escXml(row.name.slice(0, 42))}</text>
          <text x="1488" y="${y}" text-anchor="end" fill="#0f172a" font-family="Inter,sans-serif" font-size="10.5" font-weight="700">${money(row.cost)}</text>
        `;
      }).join('')}

      <line x1="1106" y1="576" x2="1494" y2="576" stroke="#0f172a" stroke-width="1.4" />
      <text x="1112" y="598" fill="#334155" font-family="Inter,sans-serif" font-size="11" font-weight="700">Direct Construction Subtotal</text>
      <text x="1488" y="598" text-anchor="end" fill="#0f172a" font-family="Inter,sans-serif" font-size="11.5" font-weight="700">${money(data.subtotalCost)}</text>
      <text x="1112" y="622" fill="#475569" font-family="Inter,sans-serif" font-size="10.8">Design Development Contingency (15%)</text>
      <text x="1488" y="622" text-anchor="end" fill="#475569" font-family="Inter,sans-serif" font-size="11" font-weight="600">${money(data.contingency)}</text>

      <rect x="1106" y="638" width="388" height="40" rx="5" fill="#004684" />
      <text x="1120" y="663" fill="#FDB927" font-family="Outfit,Inter,sans-serif" font-size="13" font-weight="800">OPINION OF PROBABLE COST</text>
      <text x="1482" y="664" text-anchor="end" fill="#ffffff" font-family="Outfit,Inter,sans-serif" font-size="16" font-weight="800">${money(data.grandTotal)}</text>

      <!-- SITES v2 Scorecard Box -->
      <rect x="1106" y="704" width="388" height="236" rx="6" fill="#ffffff" stroke="#004684" stroke-width="1.5" />
      <rect x="1106" y="704" width="388" height="32" rx="5" fill="#15803d" />
      <text x="1120" y="725" fill="#ffffff" font-family="Outfit,Inter,sans-serif" font-size="12.5" font-weight="800">SITES v2 SUSTAINABILITY SCORECARD</text>

      <text x="1122" y="768" fill="#64748b" font-family="Inter,sans-serif" font-size="10" font-weight="700">ESTIMATED SCORE &amp; CERTIFICATION TIER</text>
      <text x="1122" y="802" fill="#15803d" font-family="Outfit,Inter,sans-serif" font-size="28" font-weight="800">${data.sitesEst} / 200 · ${escXml(data.tier.toUpperCase())}</text>
      <text x="1122" y="834" fill="#334155" font-family="Inter,sans-serif" font-size="11">• Pervious Landscape Cover: <tspan font-weight="700">${data.perviousPct}%</tspan></text>
      <text x="1122" y="856" fill="#334155" font-family="Inter,sans-serif" font-size="11">• Tree Canopy Coverage (Yr ${this.assets?.growthYear || 10}): <tspan font-weight="700">${data.canopy.canopyPct}% (${data.canopy.treeCount} trees)</tspan></text>
      <text x="1122" y="878" fill="#334155" font-family="Inter,sans-serif" font-size="11">• Proposed Rain Gardens: <tspan font-weight="700">${data.zoneSum.rainGardenSF.toLocaleString()} ft²</tspan></text>
      <text x="1122" y="900" fill="#334155" font-family="Inter,sans-serif" font-size="11">• Proposed Permeable Paving: <tspan font-weight="700">${data.zoneSum.permeableSF.toLocaleString()} ft²</tspan></text>
      <text x="1122" y="922" fill="#334155" font-family="Inter,sans-serif" font-size="11">• Native Piedmont Tree Ratio: <tspan font-weight="700">${data.canopy.nativeCount} / ${data.canopy.treeCount} native</tspan></text>

      <!-- Material Legend -->
      <text x="1110" y="974" fill="#0f172a" font-family="Inter,sans-serif" font-size="11" font-weight="700">MATERIALS PLAN KEY</text>
      <rect x="1110" y="988" width="18" height="12" fill="#cbd5e1" stroke="#64748b" />
      <text x="1136" y="998" fill="#334155" font-family="Inter,sans-serif" font-size="10.5">Broom-Finished Concrete Walks &amp; Plaza</text>
      <rect x="1110" y="1010" width="18" height="12" fill="#bbf7d0" stroke="#15803d" />
      <text x="1136" y="1020" fill="#334155" font-family="Inter,sans-serif" font-size="10.5">Piedmont Fescue Lawn &amp; Native Beds</text>
      <rect x="1110" y="1032" width="18" height="12" fill="#93c5fd" stroke="#1e3a8a" />
      <text x="1136" y="1042" fill="#334155" font-family="Inter,sans-serif" font-size="10.5">Precast Limestone Seat Walls &amp; Stairs</text>
      <rect x="1110" y="1054" width="18" height="12" fill="#10b981" fill-opacity="0.38" stroke="#10b981" />
      <text x="1136" y="1064" fill="#334155" font-family="Inter,sans-serif" font-size="10.5">User-Drawn Proposed Bioretention Zone</text>
      <rect x="1110" y="1076" width="18" height="12" fill="#0ea5e9" fill-opacity="0.38" stroke="#0ea5e9" />
      <text x="1136" y="1086" fill="#334155" font-family="Inter,sans-serif" font-size="10.5">User-Drawn Permeable Unit Pavers</text>
    `;

    return this._wrapSvg('L-301', 'MATERIALS & COST', 'RS MEANS ESTIMATE & SITES v2', 3, data, tf.pxPerM, plan + sched);
  }

  _wrapSvg(sheetNo, title, subtitle, pageIdx, data, pxPerM, innerContent) {
    return `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1800 1200" width="100%" height="100%" role="img" aria-label="Sheet ${escXml(sheetNo)} ${escXml(title)}">
        <defs>
          <clipPath id="planClip"><rect x="56" y="64" width="1018" height="1068" /></clipPath>
          <pattern id="bldgHatch" width="10" height="10" patternTransform="rotate(45)" patternUnits="userSpaceOnUse">
            <rect width="10" height="10" fill="#e2e8f0" />
            <line x1="0" y1="0" x2="0" y2="10" stroke="#94a3b8" stroke-width="1.3" />
          </pattern>
          <marker id="flowArrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#0284c7" />
          </marker>
        </defs>
        ${this._renderTitleBlock(sheetNo, title, subtitle, pageIdx, data, pxPerM)}
        <text x="56" y="52" fill="#004684" font-family="Outfit,Inter,sans-serif" font-size="15" font-weight="800" letter-spacing="0.6">${escXml(sheetNo)} · ${escXml(title)} — ${escXml(subtitle)}</text>
        ${innerContent}
      </svg>
    `.trim();
  }

  generateAllSheets() {
    const data = this._collectLiveData();
    this._svgCache = {
      'L-101': this._buildSheetL101(data),
      'L-201': this._buildSheetL201(data),
      'L-301': this._buildSheetL301(data)
    };
    return this._svgCache;
  }

  openSheetPreviewModal(initialSheet = 'L-101') {
    this.generateAllSheets();
    this.activeSheetId = this._svgCache[initialSheet] ? initialSheet : 'L-101';
    const modal = document.getElementById('sheetModal');
    if (!modal) return;
    modal.classList.remove('hidden');
    this.renderSheetIntoModal(this.activeSheetId);
  }

  closeSheetPreviewModal() {
    document.getElementById('sheetModal')?.classList.add('hidden');
  }

  renderSheetIntoModal(sheetId) {
    if (!this._svgCache[sheetId]) this.generateAllSheets();
    this.activeSheetId = sheetId;
    const stage = document.getElementById('sheetPreviewStage');
    if (stage) stage.innerHTML = this._svgCache[sheetId];
    document.querySelectorAll('.sheet-tab-btn').forEach((b) => {
      const on = b.dataset.sheet === sheetId;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', String(on));
    });
  }

  printAllSheetsArchDPDF() {
    const sheets = this.generateAllSheets();
    const win = window.open('', '_blank', 'width=1280,height=860');
    if (!win) {
      this.showToast('Allow popups to open ARCH D 3-Sheet Print/PDF preview');
      return;
    }
    win.document.write(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Inspiration Courtyard — 3-Sheet ARCH D DD Set (L-101, L-201, L-301)</title>
  <style>
    @page { size: 36in 24in landscape; margin: 0; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { background: #1e293b; font-family: Inter, system-ui, sans-serif; }
    .sheet-page { width: 36in; height: 24in; page-break-after: always; background: #fff; overflow: hidden; }
    .sheet-page:last-child { page-break-after: auto; }
    .sheet-page svg { width: 100%; height: 100%; display: block; }
    @media screen {
      body { padding: 20px; display: flex; flex-direction: column; align-items: center; gap: 24px; }
      .sheet-page { width: min(96vw, 1380px); height: auto; aspect-ratio: 3 / 2; box-shadow: 0 20px 50px rgba(0,0,0,0.5); }
    }
  </style>
</head>
<body>
  <div class="sheet-page">${sheets['L-101']}</div>
  <div class="sheet-page">${sheets['L-201']}</div>
  <div class="sheet-page">${sheets['L-301']}</div>
  <script>setTimeout(() => window.print(), 350);</script>
</body>
</html>`);
    win.document.close();
    this.showToast('Opened 3-Sheet ARCH D (24"x36") Print / Save as PDF window');
  }

  downloadActiveSheetPNG() {
    const svgStr = this._svgCache[this.activeSheetId] || this.generateAllSheets()[this.activeSheetId];
    const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 3600;
      canvas.height = 2400;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      const a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = `AVA_Inspiration_Courtyard_${this.activeSheetId}_ARCH-D_${new Date().toISOString().slice(0, 10)}.png`;
      a.click();
      this.showToast(`Downloaded Sheet ${this.activeSheetId} (3600x2400 ARCH D PNG)`);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      this.showToast('Sheet PNG rasterization failed');
    };
    img.src = url;
  }

  exportPlantScheduleCSV() {
    const data = this._collectLiveData();
    const headers = ['Tag', 'Status', 'Common_Name', 'Botanical_Name', 'Habit', 'NC_Native', 'Spread_Ft_Yr' + (this.assets?.growthYear || 10), 'Est_Unit_Cost_USD', 'CAD_X_Ft', 'CAD_Y_Ft'];
    const lines = [headers.join(',')];
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    for (const rec of data.allTrees) {
      const sp = this.speciesMeta[rec.speciesKey] || { commonName: rec.speciesKey, scientificName: '', habit: 'deciduous', nativeNC: true, baseCrownDiamM: 6.5, unitCost: 750 };
      const mult = this.assets?._growthMultiplier ? this.assets._growthMultiplier(this.assets.growthYear || 10, rec.isProp) : 1.0;
      const spreadFt = Math.round(sp.baseCrownDiamM * (rec.baseScale || 1.0) * mult * M_TO_FT);
      lines.push([
        esc(rec.id.replace('NEW_', 'P')),
        esc(rec.isProp ? 'Proposed' : 'Existing'),
        esc(sp.commonName),
        esc(sp.scientificName),
        esc(sp.habit),
        sp.nativeNC ? 'Yes' : 'No',
        spreadFt,
        rec.isProp ? sp.unitCost : 0,
        (rec.anchor.x * M_TO_FT).toFixed(2),
        (-rec.anchor.z * M_TO_FT).toFixed(2)
      ].join(','));
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `AVA_Inspiration_Courtyard_Plant_Schedule_${data.dateStr}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    this.showToast(`Exported Plant Schedule CSV (${data.allTrees.length} canopy trees)`);
  }
}

// js/studio/studio-drafting.js
// Phase B Interactive 2D Ortho Drafting, 1-ft Topographic Contours (C-TOPO),
// Custom Design Extent / Rain Garden / Permeable Plaza Polygons & US Feet Tape Measure.

import * as THREE from 'three';

const M_TO_FT = 3.280839895;
const M2_TO_FT2 = M_TO_FT * M_TO_FT;

export const ZONE_TYPES = {
  extent: {
    key: 'extent',
    label: 'Design Extent',
    prefix: 'EXT',
    colorHex: 0xef4444,
    cssColor: '#ef4444',
    fillOpacity: 0.08,
    unitCostSF: 0,
    sitesBonus: 0,
    sitesCredit: 'Project Limit of Work Boundary'
  },
  rain_garden: {
    key: 'rain_garden',
    label: 'Rain Garden / Bioretention',
    prefix: 'RG',
    colorHex: 0x10b981,
    cssColor: '#10b981',
    fillOpacity: 0.34,
    unitCostSF: 14.5,
    sitesBonus: 5,
    sitesCredit: 'SITES S3.3 Manage Precipitation on Site'
  },
  permeable_plaza: {
    key: 'permeable_plaza',
    label: 'Permeable Unit Pavers',
    prefix: 'PP',
    colorHex: 0x0ea5e9,
    cssColor: '#0ea5e9',
    fillOpacity: 0.30,
    unitCostSF: 22.0,
    sitesBonus: 4,
    sitesCredit: 'SITES S3.3 / S5.4 Pervious Hardscape'
  }
};

function makeLabelSprite(text, bgColor = 'rgba(10,18,34,0.88)', textColor = '#fde68a', borderColor = '#f59e0b', scaleM = 2.6) {
  const c = document.createElement('canvas');
  c.width = 320;
  c.height = 76;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height);

  ctx.fillStyle = bgColor;
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 4;
  const r = 16;
  ctx.beginPath();
  ctx.roundRect(6, 8, c.width - 12, c.height - 16, r);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = textColor;
  ctx.font = '700 28px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, c.width / 2, c.height / 2 + 1);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(scaleM, scaleM * (c.height / c.width), 1);
  sp.renderOrder = 25;
  return sp;
}

function polygonAreaAndPerimeterM(ptsXZ) {
  let area2 = 0;
  let perim = 0;
  const n = ptsXZ.length;
  for (let i = 0; i < n; i++) {
    const [x1, z1] = ptsXZ[i];
    const [x2, z2] = ptsXZ[(i + 1) % n];
    area2 += x1 * z2 - x2 * z1;
    perim += Math.hypot(x2 - x1, z2 - z1);
  }
  return { areaM2: Math.abs(area2) * 0.5, perimM: perim };
}

export class StudioDrafting {
  constructor(studioScene, studioAssets, showToast = () => {}) {
    this.studio = studioScene;
    this.assets = studioAssets;
    this.scene = studioScene.scene;
    this.showToast = showToast;

    this.cadData = null;
    this.contoursVisible = false;
    this.activeTool = null; // null | 'extent' | 'rain_garden' | 'permeable_plaza' | 'measure'
    this.userZones = [];    // Finalized polygons: { id, type, label, pointsXZ, areaFt2, perimFt, estCost, group }
    this.measurements = []; // Finalized tape measures: { pointsXZ, totalFt, group }
    this._draftPts = [];    // Current in-progress vertices [{x, y, z}]
    this._cursorPt = null;
    this._pointerDownXY = [0, 0];
    this._lastClickTime = 0;
    this._raycaster = new THREE.Raycaster();
    this._pointer = new THREE.Vector2();
    this._fallbackPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.78);

    this.contoursGroup = new THREE.Group();
    this.zonesGroup = new THREE.Group();
    this.draftPreviewGroup = new THREE.Group();
    this.measureGroup = new THREE.Group();

    this.contoursGroup.visible = false;
    this.scene.add(this.contoursGroup, this.zonesGroup, this.measureGroup, this.draftPreviewGroup);

    // Exclude thin CAD overlays & sprites from GTAO pass so zero dark shadows ghost around lines
    [this.contoursGroup, this.zonesGroup, this.measureGroup, this.draftPreviewGroup]
      .forEach((g) => this.studio.excludeFromAmbientOcclusion?.(g));

    this.onChanged = null;
    this.onToolChanged = null;
    this._bindCanvasEvents();
  }

  async loadCadVectors() {
    try {
      const res = await fetch('data/models/studio/ic-cad-vectors.json?v=22');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      this.cadData = await res.json();
      this._buildContoursGeometry();
    } catch (err) {
      console.warn('[StudioDrafting] Failed to load ic-cad-vectors.json:', err.message);
    }
  }

  isActive() {
    return this.activeTool !== null;
  }

  _buildContoursGeometry() {
    this.contoursGroup.clear();
    if (!this.cadData?.contours) return;

    for (const level of this.cadData.contours) {
      const isMajor = !!level.major;
      const col = isMajor ? 0xf59e0b : 0xfde68a;
      const radius = isMajor ? 0.048 : 0.028;
      const mat = new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: isMajor ? 0.94 : 0.78,
        depthWrite: false
      });

      for (const poly of (level.polylines || [])) {
        if (poly.length < 2) continue;
        const pts3 = poly.map(([x, z]) => {
          // Raycast strictly bare landform (lawn + walks + covered) — NEVER climbs seat walls, stairs, or awnings!
          const rawY = this.assets._sampleLandformY(x, z, level.elevLocalM);
          const safeY = Math.abs(rawY - level.elevLocalM) > 0.75 ? level.elevLocalM : rawY;
          return new THREE.Vector3(x, safeY + 0.06, z);
        });
        const curve = new THREE.CatmullRomCurve3(pts3, false);
        const segs = Math.max(8, Math.min(90, pts3.length * 3));
        const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, segs, radius, 5, false), mat);
        tube.renderOrder = 10;
        this.contoursGroup.add(tube);

        if (pts3.length >= 5) {
          const mid = pts3[Math.floor(pts3.length * 0.5)];
          const sp = makeLabelSprite(
            `${level.elevFt}'`,
            isMajor ? 'rgba(120,53,15,0.92)' : 'rgba(15,23,42,0.82)',
            isMajor ? '#fef08a' : '#e2e8f0',
            isMajor ? '#f59e0b' : '#94a3b8',
            isMajor ? 2.0 : 1.65
          );
          sp.position.set(mid.x, mid.y + 0.42, mid.z);
          this.contoursGroup.add(sp);
        }
      }
    }

    // Spot elevation markers (+) across key courtyard benchmarks (strictly on landform grade)
    const crossMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const barGeo = new THREE.BoxGeometry(0.42, 0.04, 0.07);
    for (const s of (this.cadData.spotElevations || [])) {
      const [sx, sz] = s.xz;
      const rawY = this.assets._sampleLandformY(sx, sz, s.elevLocalM);
      const safeY = Math.abs(rawY - s.elevLocalM) > 0.75 ? s.elevLocalM : rawY;
      const sy = safeY + 0.06;
      const b1 = new THREE.Mesh(barGeo, crossMat);
      const b2 = new THREE.Mesh(barGeo, crossMat);
      b2.rotation.y = Math.PI / 2;
      b1.position.set(sx, sy, sz);
      b2.position.set(sx, sy, sz);
      const sp = makeLabelSprite(`+${s.elevFt.toFixed(1)}'`, 'rgba(0,46,93,0.90)', '#bae6fd', '#38bdf8', 2.35);
      sp.position.set(sx, sy + 0.52, sz);
      this.contoursGroup.add(b1, b2, sp);
    }
  }

  rebuildContoursFromDynamicData(newContours) {
    if (!this.cadData || !Array.isArray(newContours)) return;
    this.cadData.contours = newContours;
    this._buildContoursGeometry();
  }

  setContoursVisible(visible) {
    this.contoursVisible = !!visible;
    this.contoursGroup.visible = this.contoursVisible;
  }

  setTool(toolKey) {
    const next = this.activeTool === toolKey ? null : toolKey;
    this._draftPts = [];
    this._cursorPt = null;
    this._rebuildDraftPreview();
    this.activeTool = next;
    if (this.activeTool) {
      if (this.studio.mode !== 'ortho') {
        this.studio.setProjectionMode('ortho');
      }
      const toolLabel = this.activeTool === 'measure'
        ? 'Tape Measure (ft) — Click points, double-click or Finish to lock'
        : `Drawing ${ZONE_TYPES[this.activeTool]?.label} — Click corners, double-click or Finish Shape`;
      this.showToast(toolLabel);
    }
    this.onToolChanged?.(this.activeTool);
  }

  cancelDraft() {
    this._draftPts = [];
    this._cursorPt = null;
    this._rebuildDraftPreview();
    this.activeTool = null;
    this.onToolChanged?.(null);
  }

  _bindCanvasEvents() {
    const canvas = this.studio.canvas;

    canvas.addEventListener('pointerdown', (e) => {
      this._pointerDownXY = [e.clientX, e.clientY];
    });

    canvas.addEventListener('pointermove', (e) => {
      if (!this.activeTool || this._draftPts.length === 0) return;
      const pt = this._pickGroundPoint(e);
      if (pt) {
        this._cursorPt = pt;
        this._rebuildDraftPreview();
      }
    });

    canvas.addEventListener('pointerup', (e) => {
      if (!this.activeTool || e.button !== 0) return;
      const moved = Math.hypot(e.clientX - this._pointerDownXY[0], e.clientY - this._pointerDownXY[1]);
      if (moved > 5) return;

      const now = performance.now();
      const isDoubleClick = (now - this._lastClickTime) < 340;
      this._lastClickTime = now;

      const pt = this._pickGroundPoint(e);
      if (!pt) return;

      // Snap-close if clicking near first vertex of polygon with >= 3 points
      if (this.activeTool !== 'measure' && this._draftPts.length >= 3) {
        const first = this._draftPts[0];
        if (Math.hypot(pt.x - first.x, pt.z - first.z) < 1.15) {
          this.finishCurrentShape();
          return;
        }
      }

      if (isDoubleClick) {
        if (this.activeTool === 'measure' && this._draftPts.length >= 2) {
          this.finishCurrentShape();
          return;
        }
        if (this.activeTool !== 'measure' && this._draftPts.length >= 3) {
          this.finishCurrentShape();
          return;
        }
      }

      this._draftPts.push(pt);
      this._cursorPt = pt;
      this._rebuildDraftPreview();
      this.onChanged?.();
    });
  }

  _pickGroundPoint(e) {
    const rect = this.studio.canvas.getBoundingClientRect();
    this._pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this._pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this._raycaster.setFromCamera(this._pointer, this.studio.activeCamera);

    const hits = this._raycaster.intersectObjects(this.assets.partMeshes, false);
    if (hits.length > 0) {
      const p = hits[0].point;
      return new THREE.Vector3(p.x, p.y + 0.16, p.z);
    }
    const out = new THREE.Vector3();
    if (this._raycaster.ray.intersectPlane(this._fallbackPlane, out)) {
      out.y += 0.16;
      return out;
    }
    return null;
  }

  _rebuildDraftPreview() {
    this.draftPreviewGroup.clear();
    if (this._draftPts.length === 0) return;

    const isMeasure = this.activeTool === 'measure';
    const colHex = isMeasure ? 0xfdb927 : (ZONE_TYPES[this.activeTool]?.colorHex ?? 0xfdb927);
    const pts = [...this._draftPts];
    if (this._cursorPt) pts.push(this._cursorPt);

    // Vertex nodes
    const pinGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.12, 16);
    const pinMat = new THREE.MeshBasicMaterial({ color: colHex });
    for (const v of this._draftPts) {
      const m = new THREE.Mesh(pinGeo, pinMat);
      m.position.set(v.x, v.y + 0.08, v.z);
      this.draftPreviewGroup.add(m);
    }

    // Live polyline border
    if (pts.length >= 2) {
      const linePts = pts.map((p) => new THREE.Vector3(p.x, p.y + 0.12, p.z));
      if (!isMeasure && pts.length >= 3) linePts.push(linePts[0].clone());
      const geo = new THREE.BufferGeometry().setFromPoints(linePts);
      const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: colHex }));
      line.renderOrder = 20;
      this.draftPreviewGroup.add(line);

      // Live readout tag at last cursor point
      let totalM = 0;
      for (let i = 1; i < pts.length; i++) {
        totalM += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
      }
      const last = pts[pts.length - 1];
      let tagText = `${(totalM * M_TO_FT).toFixed(1)} ft`;
      if (!isMeasure && pts.length >= 3) {
        const { areaM2 } = polygonAreaAndPerimeterM(pts.map((p) => [p.x, p.z]));
        tagText = `${Math.round(areaM2 * M2_TO_FT2).toLocaleString()} ft²`;
      }
      const sp = makeLabelSprite(tagText, 'rgba(9,17,32,0.92)', '#ffffff', isMeasure ? '#fdb927' : ZONE_TYPES[this.activeTool]?.cssColor || '#fdb927', 3.4);
      sp.position.set(last.x, last.y + 1.2, last.z);
      this.draftPreviewGroup.add(sp);
    }
  }

  finishCurrentShape() {
    if (!this.activeTool) return false;
    const pts = this._draftPts.slice();
    if (this.activeTool === 'measure') {
      if (pts.length < 2) {
        this.showToast('Click at least 2 points to measure distance');
        return false;
      }
      this._commitMeasurement(pts);
    } else {
      if (pts.length < 3) {
        this.showToast('Click at least 3 corners to close a polygon');
        return false;
      }
      this._commitZonePolygon(this.activeTool, pts);
    }
    this._draftPts = [];
    this._cursorPt = null;
    this._rebuildDraftPreview();
    this.activeTool = null;
    this.onToolChanged?.(null);
    this.onChanged?.();
    return true;
  }

  _commitMeasurement(pts) {
    const grp = new THREE.Group();
    const ptsXZ = pts.map((p) => [Number(p.x.toFixed(3)), Number(p.z.toFixed(3))]);
    let totalM = 0;
    const elevY = Math.max(...pts.map((p) => p.y)) + 0.25;
    const pathPts = pts.map((p) => new THREE.Vector3(p.x, elevY, p.z));
    for (let i = 1; i < pts.length; i++) {
      totalM += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
    }
    const curve = new THREE.CatmullRomCurve3(pathPts, false);
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(curve, Math.max(8, pts.length * 6), 0.085, 6, false),
      new THREE.MeshBasicMaterial({ color: 0xfdb927 })
    );
    grp.add(tube);

    const totalFt = Number((totalM * M_TO_FT).toFixed(1));
    const mid = pathPts[Math.floor(pathPts.length / 2)];
    const sp = makeLabelSprite(`${totalFt} ft`, 'rgba(12,20,38,0.94)', '#fde68a', '#fdb927', 3.4);
    sp.position.set(mid.x, elevY + 1.0, mid.z);
    grp.add(sp);
    this.measureGroup.add(grp);
    this.measurements.push({ pointsXZ: ptsXZ, totalFt, group: grp });
    this.showToast(`Measured distance: ${totalFt} ft`);
  }

  _commitZonePolygon(typeKey, pts) {
    const cfg = ZONE_TYPES[typeKey] || ZONE_TYPES.rain_garden;
    const ptsXZ = pts.map((p) => [Number(p.x.toFixed(3)), Number(p.z.toFixed(3))]);
    const { areaM2, perimM } = polygonAreaAndPerimeterM(ptsXZ);
    const areaFt2 = Math.round(areaM2 * M2_TO_FT2);
    const perimFt = Math.round(perimM * M_TO_FT);
    const estCost = Math.round(areaFt2 * cfg.unitCostSF);
    const seq = this.userZones.filter((z) => z.type === typeKey).length + 1;
    const id = `${cfg.prefix}-${seq}`;

    const grp = new THREE.Group();
    const yLift = Math.max(...pts.map((p) => p.y)) + 0.20;

    // 2D filled shape projected horizontally on XZ plane (Three.js Shape uses X, -Z then rotateX(-PI/2)!)
    const shape = new THREE.Shape();
    shape.moveTo(ptsXZ[0][0], -ptsXZ[0][1]);
    for (let i = 1; i < ptsXZ.length; i++) shape.lineTo(ptsXZ[i][0], -ptsXZ[i][1]);
    shape.closePath();

    const fillGeo = new THREE.ShapeGeometry(shape);
    fillGeo.rotateX(-Math.PI / 2);
    const fillMat = new THREE.MeshBasicMaterial({
      color: cfg.colorHex,
      transparent: true,
      opacity: cfg.fillOpacity,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const fillMesh = new THREE.Mesh(fillGeo, fillMat);
    fillMesh.position.y = yLift;
    grp.add(fillMesh);

    // Crisp thick perimeter ribbon
    const ringPts = [...ptsXZ, ptsXZ[0]].map(([x, z]) => new THREE.Vector3(x, yLift + 0.06, z));
    const curve = new THREE.CatmullRomCurve3(ringPts, false);
    const border = new THREE.Mesh(
      new THREE.TubeGeometry(curve, Math.max(24, ringPts.length * 6), typeKey === 'extent' ? 0.11 : 0.085, 6, false),
      new THREE.MeshBasicMaterial({ color: cfg.colorHex })
    );
    grp.add(border);

    // Centroid label sprite
    const cx = ptsXZ.reduce((s, p) => s + p[0], 0) / ptsXZ.length;
    const cz = ptsXZ.reduce((s, p) => s + p[1], 0) / ptsXZ.length;
    const sp = makeLabelSprite(`${id} · ${areaFt2.toLocaleString()} ft²`, 'rgba(10,18,34,0.92)', '#ffffff', cfg.cssColor, 3.8);
    sp.position.set(cx, yLift + 1.1, cz);
    grp.add(sp);

    this.zonesGroup.add(grp);
    this.userZones.push({
      id,
      type: typeKey,
      label: cfg.label,
      cssColor: cfg.cssColor,
      pointsXZ: ptsXZ,
      areaFt2,
      perimFt,
      unitCostSF: cfg.unitCostSF,
      estCost,
      sitesBonus: cfg.sitesBonus,
      sitesCredit: cfg.sitesCredit,
      group: grp
    });
    this.showToast(`Added ${id} (${cfg.label}): ${areaFt2.toLocaleString()} ft²${estCost ? ` · $${estCost.toLocaleString()}` : ''}`);
  }

  undoLast() {
    if (this._draftPts.length > 0) {
      this._draftPts.pop();
      this._rebuildDraftPreview();
      this.onChanged?.();
      return true;
    }
    if (this.measurements.length > 0 && this.activeTool === 'measure') {
      const m = this.measurements.pop();
      this.measureGroup.remove(m.group);
      this.onChanged?.();
      return true;
    }
    if (this.userZones.length > 0) {
      const z = this.userZones.pop();
      this.zonesGroup.remove(z.group);
      this.onChanged?.();
      return true;
    }
    if (this.measurements.length > 0) {
      const m = this.measurements.pop();
      this.measureGroup.remove(m.group);
      this.onChanged?.();
      return true;
    }
    return false;
  }

  clearAll() {
    this._draftPts = [];
    this._cursorPt = null;
    this._rebuildDraftPreview();
    this.userZones = [];
    this.measurements = [];
    this.zonesGroup.clear();
    this.measureGroup.clear();
    this.onChanged?.();
  }

  getProposedZonesSummary() {
    let addedCost = 0;
    let rainGardenSF = 0;
    let permeableSF = 0;
    let sitesBonus = 0;
    for (const z of this.userZones) {
      addedCost += z.estCost || 0;
      if (z.type === 'rain_garden') rainGardenSF += z.areaFt2;
      if (z.type === 'permeable_plaza') permeableSF += z.areaFt2;
      sitesBonus += z.sitesBonus || 0;
    }
    return {
      count: this.userZones.length,
      addedCost,
      rainGardenSF,
      permeableSF,
      sitesBonus: Math.min(14, sitesBonus)
    };
  }
}

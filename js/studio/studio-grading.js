// js/studio/studio-grading.js
// Wave 1 Interactive 3D Terrain Sculpting, Live Civil Grading, Dynamic 1-ft Contours,
// Real-Time Steepest-Descent Stormwater Re-Routing, Cut/Fill Earthwork Ledger & ADA Slope Heatmap.
// Think! Design and Planning, LLC — AVA V.4 Architectural 3D Design Studio.

import * as THREE from 'three';

const M_TO_FT = 3.280839895;
const M3_TO_CY = 1.30795062; // 1 cubic meter = 1.30795 cubic yards
const DATUM_Z_M = 205.0;
const CELL = 0.40;
const XMIN = -25.6;
const XMAX = 20.4;
const ZMIN = -26.0;
const ZMAX = 9.2;
const NX = Math.round((XMAX - XMIN) / CELL) + 1; // 116
const NZ = Math.round((ZMAX - ZMIN) / CELL) + 1; // 89

function pointInRing(x, z, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], zi = ring[i][1];
    const xj = ring[j][0], zj = ring[j][1];
    const intersect = ((zi > z) !== (zj > z)) &&
      (x < ((xj - xi) * (z - zi)) / ((zj - zi) || 1e-9) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointNearRing(x, z, ring, pad) {
  if (pointInRing(x, z, ring)) return true;
  const pad2 = pad * pad;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const ax = ring[j][0], az = ring[j][1];
    const bx = ring[i][0], bz = ring[i][1];
    const dx = bx - ax, dz = bz - az;
    const l2 = dx * dx + dz * dz || 1e-9;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
    const px = ax + t * dx, pz = az + t * dz;
    const d2 = (x - px) * (x - px) + (z - pz) * (z - pz);
    if (d2 <= pad2) return true;
  }
  return false;
}

function slopePctToColor(pct, outCol) {
  // Real civil/ADA grading bands:
  // <= 2% Teal (flat/ponding watch), 2-5% Emerald (ADA walkable),
  // 5-8.33% Gold (ADA ramp), 8.33-15% Orange (steep lawn), >15% Crimson (unmowable/erosion)
  if (pct < 2.0) return outCol.setRGB(0.05, 0.58, 0.54);
  if (pct < 5.0) return outCol.setRGB(0.14, 0.77, 0.37);
  if (pct < 8.33) return outCol.setRGB(0.96, 0.65, 0.08);
  if (pct < 15.0) return outCol.setRGB(0.97, 0.43, 0.09);
  return outCol.setRGB(0.92, 0.22, 0.25);
}

export class StudioGrading {
  constructor(studioScene, studioAssets, studioDrafting, studioLiving, showToast = () => {}) {
    this.studio = studioScene;
    this.assets = studioAssets;
    this.drafting = studioDrafting;
    this.living = studioLiving;
    this.scene = studioScene.scene;
    this.showToast = showToast;

    this.activeTool = null; // null | 'raise' | 'dig' | 'level' | 'smooth'
    this.brushRadiusM = 2.8;
    this.brushStrength = 0.55; // 0.15..1.0
    this.slopeHeatmapVisible = false;

    this._baseH = new Float32Array(NX * NZ);
    this._deltaH = new Float32Array(NX * NZ);
    this._validMask = new Uint8Array(NX * NZ);
    this._lawnMask = new Uint8Array(NX * NZ);
    this._obstacleMask = new Uint8Array(NX * NZ);
    this._pinWeight = new Float32Array(NX * NZ);
    this._undoStack = [];
    this._lawnVertexCache = [];
    this._origContours = null;

    this._isSculpting = false;
    this._levelTargetH = 0.6;
    this._lastStrokePos = null;
    this._lastLiveUpdate = 0;
    this._raycaster = new THREE.Raycaster();
    this._pointer = new THREE.Vector2();

    this.metrics = {
      cutCY: 0,
      fillCY: 0,
      netCY: 0,
      earthworkCost: 0,
      maxSlopePct: 4.2,
      steepAreaFt2: 0,
      capturedDownspouts: 0,
      totalDownspouts: 3,
      runoffCapturedPct: 0,
      sitesStormBonus: 0,
      sculptedBasins: []
    };

    this.overlayGroup = new THREE.Group();
    this.overlayGroup.name = 'StudioGradingOverlays';
    this.scene.add(this.overlayGroup);
    this.studio.excludeFromAmbientOcclusion?.(this.overlayGroup);

    this._brushRing = this._createBrushRing();
    this._brushRing.visible = false;
    this.overlayGroup.add(this._brushRing);

    this._slopeMesh = null;
    this.onChanged = null;
    this.onToolChanged = null;
    this._initialized = false;
  }

  init() {
    if (this._initialized) return;
    this._initialized = true;
    this._origContours = this.drafting?.cadData?.contours
      ? JSON.parse(JSON.stringify(this.drafting.cadData.contours))
      : null;

    this._buildTerrainGridAndCache();
    this._buildSlopeHeatmapMesh();
    this._bindCanvasEvents();
    this._recomputeEarthworkAndSlope();
    this.onChanged?.(this.metrics);
  }

  isActive() {
    return this.activeTool !== null;
  }

  _idx(r, c) {
    return r * NX + c;
  }

  _gridToX(c) {
    return XMIN + c * CELL;
  }

  _gridToZ(r) {
    return ZMIN + r * CELL;
  }

  _sampleGridBilinear(arr, x, z) {
    const fc = (x - XMIN) / CELL;
    const fr = (z - ZMIN) / CELL;
    const c0 = Math.max(0, Math.min(NX - 2, Math.floor(fc)));
    const r0 = Math.max(0, Math.min(NZ - 2, Math.floor(fr)));
    const tx = Math.max(0, Math.min(1, fc - c0));
    const tz = Math.max(0, Math.min(1, fr - r0));
    const v00 = arr[r0 * NX + c0];
    const v10 = arr[r0 * NX + c0 + 1];
    const v01 = arr[(r0 + 1) * NX + c0];
    const v11 = arr[(r0 + 1) * NX + c0 + 1];
    return (v00 * (1 - tx) + v10 * tx) * (1 - tz) + (v01 * (1 - tx) + v11 * tx) * tz;
  }

  getDynamicHeightAt(x, z, fallbackY = 0.5) {
    const c = Math.round((x - XMIN) / CELL);
    const r = Math.round((z - ZMIN) / CELL);
    if (c < 0 || c >= NX || r < 0 || r >= NZ || !this._validMask[r * NX + c]) {
      return fallbackY;
    }
    return this._sampleGridBilinear(this._baseH, x, z) + this._sampleGridBilinear(this._deltaH, x, z);
  }

  _buildTerrainGridAndCache() {
    const maxH = new Float32Array(NX * NZ).fill(-1e6);
    const walkMask = new Uint8Array(NX * NZ);

    const vA = new THREE.Vector3();
    const vB = new THREE.Vector3();
    const vC = new THREE.Vector3();
    const ab = new THREE.Vector3();
    const ac = new THREE.Vector3();
    const cr = new THREE.Vector3();

    // 1. Exact 2D barycentric triangle rasterization strictly on UPWARD-FACING TOP surfaces (cr.y > 0)
    //    keeping the highest top elevation per cell (rejects downward slab undersides so the Slope/ADA
    //    Heatmap sits cleanly ON TOP of the lawn & walks and baseline grade reads true civil %!).
    const meshes = this.assets.landformMeshes?.length ? this.assets.landformMeshes : this.assets.partMeshes;
    for (const mesh of meshes) {
      const cat = mesh.userData.partInfo?.category;
      if (!['lawn', 'walks', 'covered'].includes(cat)) continue;
      mesh.updateMatrixWorld(true);
      const geo = mesh.geometry;
      const pos = geo.attributes.position;
      if (!pos) continue;
      const idx = geo.index;
      const count = idx ? idx.count : pos.count;
      const isLawn = cat === 'lawn';
      const mw = mesh.matrixWorld;

      for (let i = 0; i < count; i += 3) {
        const i0 = idx ? idx.getX(i) : i;
        const i1 = idx ? idx.getX(i + 1) : i + 1;
        const i2 = idx ? idx.getX(i + 2) : i + 2;
        vA.fromBufferAttribute(pos, i0).applyMatrix4(mw);
        vB.fromBufferAttribute(pos, i1).applyMatrix4(mw);
        vC.fromBufferAttribute(pos, i2).applyMatrix4(mw);

        ab.subVectors(vB, vA);
        ac.subVectors(vC, vA);
        cr.crossVectors(ab, ac);
        const area2 = cr.length();
        if (area2 < 1e-4) continue;
        // Strictly upward-facing top surfaces only (ignore slab bottom faces & vertical curb skirts!)
        if ((cr.y / area2) < 0.55) continue;

        const minX = Math.min(vA.x, vB.x, vC.x);
        const maxX = Math.max(vA.x, vB.x, vC.x);
        const minZ = Math.min(vA.z, vB.z, vC.z);
        const maxZ = Math.max(vA.z, vB.z, vC.z);

        const c0 = Math.max(0, Math.floor((minX - XMIN) / CELL));
        const c1 = Math.min(NX - 1, Math.ceil((maxX - XMIN) / CELL));
        const r0 = Math.max(0, Math.floor((minZ - ZMIN) / CELL));
        const r1 = Math.min(NZ - 1, Math.ceil((maxZ - ZMIN) / CELL));

        const denom = (vB.z - vC.z) * (vA.x - vC.x) + (vC.x - vB.x) * (vA.z - vC.z);
        if (Math.abs(denom) < 1e-7) continue;
        const invDenom = 1.0 / denom;

        for (let r = r0; r <= r1; r++) {
          const pz = ZMIN + r * CELL;
          for (let c = c0; c <= c1; c++) {
            const px = XMIN + c * CELL;
            const w1 = ((vB.z - vC.z) * (px - vC.x) + (vC.x - vB.x) * (pz - vC.z)) * invDenom;
            if (w1 < -0.02) continue;
            const w2 = ((vC.z - vA.z) * (px - vC.x) + (vA.x - vC.x) * (pz - vC.z)) * invDenom;
            if (w2 < -0.02) continue;
            const w3 = 1.0 - w1 - w2;
            if (w3 < -0.02) continue;

            const py = w1 * vA.y + w2 * vB.y + w3 * vC.y;
            const k = r * NX + c;
            if (py > maxH[k]) maxH[k] = py;
            if (isLawn) this._lawnMask[k] = 1;
            else walkMask[k] = 1;
          }
        }
      }
    }

    for (let k = 0; k < NX * NZ; k++) {
      if (maxH[k] > -1e5) {
        this._baseH[k] = maxH[k];
        this._validMask[k] = 1;
      }
    }

    // Fill isolated 1-cell micro-holes smoothly across the courtyard landform
    for (let pass = 0; pass < 3; pass++) {
      const nextValid = new Uint8Array(this._validMask);
      const nextH = new Float32Array(this._baseH);
      for (let r = 1; r < NZ - 1; r++) {
        for (let c = 1; c < NX - 1; c++) {
          const k = r * NX + c;
          if (this._validMask[k]) continue;
          let s = 0, n = 0;
          const nbrs = [k - 1, k + 1, k - NX, k + NX];
          for (const nk of nbrs) {
            if (this._validMask[nk]) { s += this._baseH[nk]; n++; }
          }
          if (n >= 2) {
            nextH[k] = s / n;
            nextValid[k] = 1;
          }
        }
      }
      this._baseH.set(nextH);
      this._validMask.set(nextValid);
    }

    // 2. Mark architectural obstacle mask (seat walls, stairs, sculpture, buildings) for clean contour clipping!
    const layers = this.drafting?.cadData?.layers || {};
    const wallRings = [...(layers['L-SITE-WALL'] || []), ...(layers['L-SITE-SCUL'] || [])];
    const bldgRings = (layers['A-BLDG-OUTL'] || []).map((b) => b.ring).filter(Boolean);
    const allObs = [
      ...wallRings.map((ring) => ({ ring, pad: 0.30 })),
      ...bldgRings.map((ring) => ({ ring, pad: 0.32 }))
    ];
    // Precompute bounding boxes per obstacle for ultra-fast grid scan
    const obsBoxes = allObs.map(({ ring, pad }) => {
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const [x, z] of ring) {
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
      }
      return { ring, pad, minX: minX - pad, maxX: maxX + pad, minZ: minZ - pad, maxZ: maxZ + pad };
    });

    for (let r = 0; r < NZ; r++) {
      const z = this._gridToZ(r);
      for (let c = 0; c < NX; c++) {
        const x = this._gridToX(c);
        const k = r * NX + c;
        for (const o of obsBoxes) {
          if (x < o.minX || x > o.maxX || z < o.minZ || z > o.maxZ) continue;
          if (pointNearRing(x, z, o.ring, o.pad)) {
            this._obstacleMask[k] = 1;
            break;
          }
        }
      }
    }

    // 3. Compute smooth curb-pinning & existing-tree root-flare protection weights [0..1]
    //    So sculpting NEVER detaches lawn from concrete curbs or buries preserved trees T1 / T2!
    const treeZones = (this.assets.meta?.trees || []).map((t) => ({
      x: t.gltfXYZ[0],
      z: t.gltfXYZ[2]
    }));

    const distEdge = new Float32Array(NX * NZ);
    for (let r = 0; r < NZ; r++) {
      for (let c = 0; c < NX; c++) {
        const k = r * NX + c;
        if (!this._lawnMask[k] || walkMask[k] || this._obstacleMask[k]) {
          distEdge[k] = 0;
          continue;
        }
        let minD = 3.5;
        for (let dr = -3; dr <= 3; dr++) {
          const rr = r + dr;
          if (rr < 0 || rr >= NZ) { minD = Math.min(minD, Math.abs(dr)); continue; }
          for (let dc = -3; dc <= 3; dc++) {
            const cc = c + dc;
            if (cc < 0 || cc >= NX) { minD = Math.min(minD, Math.hypot(dr, dc)); continue; }
            const nk = rr * NX + cc;
            if (!this._lawnMask[nk] || walkMask[nk] || this._obstacleMask[nk]) {
              const d = Math.hypot(dr, dc);
              if (d < minD) minD = d;
            }
          }
        }
        let w = THREE.MathUtils.smoothstep(minD * CELL, 0.20, 0.85);
        const gx = this._gridToX(c), gz = this._gridToZ(r);
        for (const tz of treeZones) {
          const td = Math.hypot(gx - tz.x, gz - tz.z);
          if (td < 1.35) {
            w *= THREE.MathUtils.smoothstep(td, 0.65, 1.35);
          }
        }
        this._pinWeight[k] = w;
      }
    }

    // 4. Cache original lawn mesh positions & world XZ so sculpted updates run in < 3 ms!
    const vTmp = new THREE.Vector3();
    for (const mesh of (this.assets.lawnMeshes || [])) {
      mesh.updateMatrixWorld(true);
      const pos = mesh.geometry.attributes.position;
      const norm = mesh.geometry.attributes.normal;
      if (!pos) continue;
      const count = pos.count;
      const basePos = new Float32Array(pos.array);
      const baseNorm = norm ? new Float32Array(norm.array) : new Float32Array(count * 3);
      const worldXZ = new Float32Array(count * 2);
      const invMat = mesh.matrixWorld.clone().invert();
      const upLocal = new THREE.Vector3(0, 1, 0).transformDirection(invMat);

      for (let i = 0; i < count; i++) {
        vTmp.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
        worldXZ[i * 2] = vTmp.x;
        worldXZ[i * 2 + 1] = vTmp.z;
      }
      this._lawnVertexCache.push({ mesh, count, basePos, baseNorm, worldXZ, upLocal });
    }
  }

  _createBrushRing() {
    const grp = new THREE.Group();
    const makeLoop = (r, col, opacity) => {
      const pts = [];
      const segs = 48;
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r));
      }
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      return new THREE.Line(geo, new THREE.LineBasicMaterial({ color: col, transparent: true, opacity, depthTest: false }));
    };
    this._brushOuter = makeLoop(1.0, 0xfdb927, 0.95);
    this._brushInner = makeLoop(0.32, 0xffffff, 0.72);
    this._brushOuter.renderOrder = 30;
    this._brushInner.renderOrder = 30;
    grp.add(this._brushOuter, this._brushInner);
    return grp;
  }

  _buildSlopeHeatmapMesh() {
    const positions = new Float32Array(NX * NZ * 3);
    const colors = new Float32Array(NX * NZ * 3);
    const indices = [];

    for (let r = 0; r < NZ; r++) {
      const z = this._gridToZ(r);
      for (let c = 0; c < NX; c++) {
        const k = r * NX + c;
        const x = this._gridToX(c);
        const y = this._validMask[k] ? (this._baseH[k] + 0.045) : -5.0;
        positions[k * 3] = x;
        positions[k * 3 + 1] = y;
        positions[k * 3 + 2] = z;
      }
    }

    for (let r = 0; r < NZ - 1; r++) {
      for (let c = 0; c < NX - 1; c++) {
        const k00 = r * NX + c;
        const k10 = k00 + 1;
        const k01 = k00 + NX;
        const k11 = k01 + 1;
        if (!(this._validMask[k00] && this._validMask[k10] && this._validMask[k01] && this._validMask[k11])) continue;
        if (this._obstacleMask[k00] || this._obstacleMask[k10] || this._obstacleMask[k01] || this._obstacleMask[k11]) continue;
        indices.push(k00, k01, k10, k10, k01, k11);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setIndex(indices);

    const mat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });
    this._slopeMesh = new THREE.Mesh(geo, mat);
    this._slopeMesh.visible = false;
    this._slopeMesh.renderOrder = 8;
    this.overlayGroup.add(this._slopeMesh);
  }

  setTool(toolKey) {
    const next = this.activeTool === toolKey ? null : toolKey;
    this.activeTool = next;
    this._isSculpting = false;
    this._brushRing.visible = false;

    const toolColors = {
      raise: 0xfdb927,
      dig: 0x10b981,
      level: 0x38bdf8,
      smooth: 0xa78bfa
    };
    if (this.activeTool && this._brushOuter?.material) {
      this._brushOuter.material.color.setHex(toolColors[this.activeTool] || 0xfdb927);
      this._brushRing.scale.setScalar(this.brushRadiusM);
      // Automatically show 1-ft contours while sculpting so students watch grade lines bend live!
      if (this.drafting && !this.drafting.contoursVisible) {
        this.onAutoEnableContours?.();
      }
      const labels = {
        raise: 'Raise Berm Brush ON — Drag on any lawn to sculpt earthwork (+)',
        dig: 'Dig Rain Garden / Swale Brush ON — Drag on lawn to excavate basins (-)',
        level: 'Level Terrace Brush ON — Click & drag to flatten to target elevation',
        smooth: 'Smooth Slope Brush ON — Drag across berms/swales to soften grades'
      };
      this.showToast(labels[this.activeTool] || 'Terrain sculpt tool active');
    } else {
      this.studio.controls.enabled = this.studio.mode === 'perspective';
    }
    this.onToolChanged?.(this.activeTool);
  }

  setBrushRadius(radiusM) {
    this.brushRadiusM = Math.max(1.2, Math.min(6.5, Number(radiusM) || 2.8));
    this._brushRing.scale.setScalar(this.brushRadiusM);
  }

  setBrushStrength(val01) {
    this.brushStrength = Math.max(0.15, Math.min(1.0, Number(val01) || 0.55));
  }

  setSlopeHeatmapVisible(visible) {
    this.slopeHeatmapVisible = !!visible;
    if (this._slopeMesh) {
      this._slopeMesh.visible = this.slopeHeatmapVisible;
      if (this.slopeHeatmapVisible) this._recomputeEarthworkAndSlope();
    }
  }

  _bindCanvasEvents() {
    const canvas = this.studio.canvas;

    const pickLawn = (e) => {
      const rect = canvas.getBoundingClientRect();
      this._pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this._pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this._raycaster.setFromCamera(this._pointer, this.studio.activeCamera);
      const hits = this._raycaster.intersectObjects(this.assets.lawnMeshes, false);
      return hits.length > 0 ? hits[0].point : null;
    };

    canvas.addEventListener('pointermove', (e) => {
      if (!this.activeTool) return;
      const pt = pickLawn(e);
      if (pt) {
        this._brushRing.visible = true;
        this._brushRing.position.set(pt.x, pt.y + 0.08, pt.z);
        this._brushRing.scale.setScalar(this.brushRadiusM);
        if (this._isSculpting) {
          this._applyBrushAt(pt.x, pt.z, 0.35);
        }
      } else {
        this._brushRing.visible = false;
      }
    });

    canvas.addEventListener('pointerdown', (e) => {
      if (!this.activeTool || e.button !== 0) return;
      const pt = pickLawn(e);
      if (!pt) return;
      e.stopImmediatePropagation();
      this._pushUndoSnapshot();
      this._isSculpting = true;
      this._levelTargetH = this.getDynamicHeightAt(pt.x, pt.z, pt.y);
      this.studio.controls.enabled = false;
      this.studio.orthoControls.enabled = false;
      this._applyBrushAt(pt.x, pt.z, 0.65);
    }, true);

    const endStroke = () => {
      if (!this._isSculpting) return;
      this._isSculpting = false;
      this.studio.controls.enabled = this.studio.mode === 'perspective';
      this.studio.orthoControls.enabled = this.studio.mode === 'ortho';
      this._commitLiveEngineeringRecalc();
    };
    window.addEventListener('pointerup', endStroke);
    canvas.addEventListener('pointerleave', () => {
      if (!this._isSculpting) this._brushRing.visible = false;
    });
  }

  _pushUndoSnapshot() {
    this._undoStack.push(new Float32Array(this._deltaH));
    if (this._undoStack.length > 20) this._undoStack.shift();
  }

  canUndo() {
    return this._undoStack.length > 0;
  }

  undo() {
    const prev = this._undoStack.pop();
    if (!prev) return false;
    this._deltaH.set(prev);
    this._syncLawnGeometryFromDelta();
    this._commitLiveEngineeringRecalc();
    this.showToast('Undid last grading stroke');
    return true;
  }

  resetGrade() {
    let anyChanged = false;
    for (let i = 0; i < this._deltaH.length; i++) {
      if (Math.abs(this._deltaH[i]) > 1e-4) { anyChanged = true; break; }
    }
    if (!anyChanged) return false;
    this._pushUndoSnapshot();
    this._deltaH.fill(0);
    this._syncLawnGeometryFromDelta();
    this._commitLiveEngineeringRecalc(true);
    this.showToast('Restored original Inspiration Courtyard v13 topography');
    return true;
  }

  // 1-Click Architectural Demo Sculpt: Excavate 3 Monroe Downspout Bioretention Basins (DS2-DS4) + Sculpted SE Lawn Berm!
  applyMonroeRainGardenPreset() {
    this._pushUndoSnapshot();
    const basins = [
      { x: 0.91,  z: -22.8, r: 2.35, depth: -0.46 }, // DS2 Bioretention Basin
      { x: 7.91,  z: -22.7, r: 2.35, depth: -0.48 }, // DS3 Bioretention Basin
      { x: 12.81, z: -22.5, r: 2.35, depth: -0.48 }  // DS4 Bioretention Basin
    ];
    const berm = { x: 10.6, z: 2.4, r: 3.6, height: +0.58 }; // Gentle SE Viewing Berm

    for (let r = 0; r < NZ; r++) {
      const z = this._gridToZ(r);
      for (let c = 0; c < NX; c++) {
        const k = r * NX + c;
        const pin = this._pinWeight[k];
        if (pin <= 0.001) continue;
        const x = this._gridToX(c);

        for (const b of basins) {
          const d = Math.hypot(x - b.x, z - b.z);
          if (d < b.r) {
            const w = 0.5 * (1 + Math.cos(Math.PI * d / b.r));
            this._deltaH[k] = Math.max(-1.15, Math.min(this._deltaH[k], b.depth * w * pin));
          }
        }
        const db = Math.hypot(x - berm.x, z - berm.z);
        if (db < berm.r) {
          const w = 0.5 * (1 + Math.cos(Math.PI * db / berm.r));
          this._deltaH[k] = Math.min(1.85, this._deltaH[k] + berm.height * w * pin);
        }
      }
    }

    this._syncLawnGeometryFromDelta();
    this._commitLiveEngineeringRecalc();
    this.showToast('Sculpted Monroe DS2–DS4 Bioretention Rain Gardens + SE Berm — contours & water re-routed live!');
  }

  _applyBrushAt(cx, cz, stepScale = 0.45) {
    const R = this.brushRadiusM;
    const cMin = Math.max(0, Math.floor((cx - R - XMIN) / CELL));
    const cMax = Math.min(NX - 1, Math.ceil((cx + R - XMIN) / CELL));
    const rMin = Math.max(0, Math.floor((cz - R - ZMIN) / CELL));
    const rMax = Math.min(NZ - 1, Math.ceil((cz + R - ZMIN) / CELL));

    const amp = 0.22 * this.brushStrength * stepScale;
    const isSmooth = this.activeTool === 'smooth';
    const srcCopy = isSmooth ? new Float32Array(this._deltaH) : null;

    for (let r = rMin; r <= rMax; r++) {
      const z = this._gridToZ(r);
      for (let c = cMin; c <= cMax; c++) {
        const k = r * NX + c;
        const pin = this._pinWeight[k];
        if (pin <= 0.001) continue;
        const x = this._gridToX(c);
        const d = Math.hypot(x - cx, z - cz);
        if (d >= R) continue;
        const w = 0.5 * (1.0 + Math.cos((Math.PI * d) / R)) * pin;

        if (this.activeTool === 'raise') {
          this._deltaH[k] = Math.min(1.85, this._deltaH[k] + amp * w);
        } else if (this.activeTool === 'dig') {
          this._deltaH[k] = Math.max(-1.15, this._deltaH[k] - amp * w);
        } else if (this.activeTool === 'level') {
          const curH = this._baseH[k] + this._deltaH[k];
          const targetDelta = this._levelTargetH - this._baseH[k];
          const nextDelta = THREE.MathUtils.lerp(this._deltaH[k], targetDelta, Math.min(0.65, w * this.brushStrength * 0.6));
          this._deltaH[k] = Math.max(-1.15, Math.min(1.85, nextDelta));
          void curH;
        } else if (isSmooth && r > 0 && r < NZ - 1 && c > 0 && c < NX - 1) {
          const avg = (srcCopy[k] * 2 + srcCopy[k - 1] + srcCopy[k + 1] + srcCopy[k - NX] + srcCopy[k + NX]) / 6.0;
          this._deltaH[k] = THREE.MathUtils.lerp(srcCopy[k], avg, Math.min(0.85, w * 0.75));
        }
      }
    }

    this._syncLawnGeometryFromDelta();
    const now = performance.now();
    if (now - this._lastLiveUpdate > 110) {
      this._lastLiveUpdate = now;
      this._recomputeEarthworkAndSlope();
      this.onChanged?.(this.metrics);
    }
  }

  _syncLawnGeometryFromDelta() {
    const eps = CELL;
    const inv2Eps = 1.0 / (2.0 * eps);
    for (const entry of this._lawnVertexCache) {
      const { mesh, count, basePos, baseNorm, worldXZ } = entry;
      const posArr = mesh.geometry.attributes.position.array;
      const normAttr = mesh.geometry.attributes.normal;
      const normArr = normAttr ? normAttr.array : null;

      for (let i = 0; i < count; i++) {
        const wx = worldXZ[i * 2];
        const wz = worldXZ[i * 2 + 1];
        const dy = this._sampleGridBilinear(this._deltaH, wx, wz);
        posArr[i * 3 + 1] = basePos[i * 3 + 1] + dy;

        if (normArr) {
          if (Math.abs(dy) > 0.002) {
            const dx = (this._sampleGridBilinear(this._deltaH, wx + eps, wz) - this._sampleGridBilinear(this._deltaH, wx - eps, wz)) * inv2Eps;
            const dz = (this._sampleGridBilinear(this._deltaH, wx, wz + eps) - this._sampleGridBilinear(this._deltaH, wx, wz - eps)) * inv2Eps;
            const nx = baseNorm[i * 3] - dx;
            const ny = baseNorm[i * 3 + 1];
            const nz = baseNorm[i * 3 + 2] - dz;
            const invL = 1.0 / (Math.hypot(nx, ny, nz) || 1.0);
            normArr[i * 3] = nx * invL;
            normArr[i * 3 + 1] = ny * invL;
            normArr[i * 3 + 2] = nz * invL;
          } else {
            normArr[i * 3] = baseNorm[i * 3];
            normArr[i * 3 + 1] = baseNorm[i * 3 + 1];
            normArr[i * 3 + 2] = baseNorm[i * 3 + 2];
          }
        }
      }
      mesh.geometry.attributes.position.needsUpdate = true;
      if (normAttr) normAttr.needsUpdate = true;
      mesh.geometry.computeBoundingSphere();
    }

    // Re-seat any user-planted trees cleanly onto newly sculpted ground!
    for (const rec of (this.assets.plantedTrees || [])) {
      if (!rec.group || !rec.anchor) continue;
      const newY = this.getDynamicHeightAt(rec.anchor.x, rec.anchor.z, rec.anchor.y + 0.10);
      rec.anchor.y = newY - 0.10;
      rec.group.position.y = rec.anchor.y;
    }
  }

  _recomputeEarthworkAndSlope() {
    const cellAreaM2 = CELL * CELL;
    let cutM3 = 0;
    let fillM3 = 0;
    let maxSlope = 0;
    let steepCells = 0;

    const posAttr = this._slopeMesh?.geometry?.attributes?.position;
    const colAttr = this._slopeMesh?.geometry?.attributes?.color;
    const tmpCol = new THREE.Color();

    // Compute smooth lightly-filtered total heightfield so curb-edge micro-steps don't skew civil grade readouts
    const smoothH = new Float32Array(NX * NZ);
    for (let r = 0; r < NZ; r++) {
      for (let c = 0; c < NX; c++) {
        const k = r * NX + c;
        if (!this._validMask[k]) continue;
        let s = (this._baseH[k] + this._deltaH[k]) * 4.0, w = 4.0;
        if (c > 0 && this._validMask[k - 1]) { s += this._baseH[k - 1] + this._deltaH[k - 1]; w++; }
        if (c < NX - 1 && this._validMask[k + 1]) { s += this._baseH[k + 1] + this._deltaH[k + 1]; w++; }
        if (r > 0 && this._validMask[k - NX]) { s += this._baseH[k - NX] + this._deltaH[k - NX]; w++; }
        if (r < NZ - 1 && this._validMask[k + NX]) { s += this._baseH[k + NX] + this._deltaH[k + NX]; w++; }
        smoothH[k] = s / w;
      }
    }

    for (let r = 0; r < NZ; r++) {
      for (let c = 0; c < NX; c++) {
        const k = r * NX + c;
        if (!this._validMask[k]) continue;
        const dh = this._deltaH[k];
        if (dh < -0.004) cutM3 += (-dh) * cellAreaM2;
        else if (dh > 0.004) fillM3 += dh * cellAreaM2;

        const hC = smoothH[k];
        const hL = (c > 0 && this._validMask[k - 1]) ? smoothH[k - 1] : hC;
        const hR = (c < NX - 1 && this._validMask[k + 1]) ? smoothH[k + 1] : hC;
        const hU = (r > 0 && this._validMask[k - NX]) ? smoothH[k - NX] : hC;
        const hD = (r < NZ - 1 && this._validMask[k + NX]) ? smoothH[k + NX] : hC;

        const gx = (hR - hL) / (2 * CELL);
        const gz = (hD - hU) / (2 * CELL);
        const slopePct = Math.hypot(gx, gz) * 100.0;
        // Report true interior lawn grade (away from vertical concrete curb steps)
        if (!this._obstacleMask[k] && this._lawnMask[k] && this._pinWeight[k] > 0.45) {
          if (slopePct > maxSlope) maxSlope = slopePct;
          if (slopePct > 15.0) steepCells++;
        }

        if (posAttr && colAttr) {
          posAttr.array[k * 3 + 1] = this._baseH[k] + dh + 0.085;
          slopePctToColor(slopePct, tmpCol);
          colAttr.array[k * 3] = tmpCol.r;
          colAttr.array[k * 3 + 1] = tmpCol.g;
          colAttr.array[k * 3 + 2] = tmpCol.b;
        }
      }
    }

    if (posAttr && colAttr) {
      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
      this._slopeMesh?.geometry?.computeBoundingSphere();
    }

    const cutCY = Number((cutM3 * M3_TO_CY).toFixed(1));
    const fillCY = Number((fillM3 * M3_TO_CY).toFixed(1));
    const netCY = Number((fillCY - cutCY).toFixed(1));
    // RS Means site grading unit allowance: $28/CY excavation + $34/CY imported/compacted fill
    const earthworkCost = Math.round(cutCY * 28 + fillCY * 34);

    this.metrics.cutCY = cutCY;
    this.metrics.fillCY = fillCY;
    this.metrics.netCY = netCY;
    this.metrics.earthworkCost = earthworkCost;
    this.metrics.maxSlopePct = Number(Math.min(60, maxSlope).toFixed(1));
    this.metrics.steepAreaFt2 = Math.round(steepCells * cellAreaM2 * M_TO_FT * M_TO_FT);
  }

  _recomputeDynamicContours() {
    // Fast 1-ft Marching Squares over smooth (H_base + H_delta) skipping architectural obstacles!
    const smoothH = new Float32Array(NX * NZ);
    for (let r = 0; r < NZ; r++) {
      for (let c = 0; c < NX; c++) {
        const k = r * NX + c;
        if (!this._validMask[k]) continue;
        let s = (this._baseH[k] + this._deltaH[k]) * 4.0;
        let w = 4.0;
        const nbrs = [
          [r, c - 1], [r, c + 1], [r - 1, c], [r + 1, c],
          [r - 1, c - 1], [r - 1, c + 1], [r + 1, c - 1], [r + 1, c + 1]
        ];
        for (const [nr, nc] of nbrs) {
          if (nr < 0 || nr >= NZ || nc < 0 || nc >= NX) continue;
          const nk = nr * NX + nc;
          if (this._validMask[nk]) {
            s += (this._baseH[nk] + this._deltaH[nk]);
            w += 1.0;
          }
        }
        smoothH[k] = (DATUM_Z_M + (s / w)) * M_TO_FT;
      }
    }

    let minFt = Infinity, maxFt = -Infinity;
    for (let k = 0; k < NX * NZ; k++) {
      if (!this._validMask[k] || this._obstacleMask[k]) continue;
      if (smoothH[k] < minFt) minFt = smoothH[k];
      if (smoothH[k] > maxFt) maxFt = smoothH[k];
    }
    const lo = Math.ceil(minFt);
    const hi = Math.floor(maxFt);
    const contours = [];

    const qKey = (p) => `${Math.round(p[0] * 100)},${Math.round(p[1] * 100)}`;

    for (let lvl = lo; lvl <= hi; lvl++) {
      const segs = [];
      for (let r = 0; r < NZ - 1; r++) {
        for (let c = 0; c < NX - 1; c++) {
          const k0 = r * NX + c;
          const k1 = k0 + 1;
          const k2 = k0 + NX + 1;
          const k3 = k0 + NX;
          if (!(this._validMask[k0] && this._validMask[k1] && this._validMask[k2] && this._validMask[k3])) continue;
          if (this._obstacleMask[k0] || this._obstacleMask[k1] || this._obstacleMask[k2] || this._obstacleMask[k3]) continue;

          const v0 = smoothH[k0], v1 = smoothH[k1], v2 = smoothH[k2], v3 = smoothH[k3];
          const mask = (v0 >= lvl ? 1 : 0) | (v1 >= lvl ? 2 : 0) | (v2 >= lvl ? 4 : 0) | (v3 >= lvl ? 8 : 0);
          if (mask === 0 || mask === 15) continue;

          const x0 = this._gridToX(c), x1 = x0 + CELL;
          const z0 = this._gridToZ(r), z1 = z0 + CELL;
          const lerpPt = (ax, az, va, bx, bz, vb) => {
            const t = Math.max(0, Math.min(1, (lvl - va) / ((vb - va) || 1e-9)));
            return [ax + t * (bx - ax), az + t * (bz - az)];
          };

          const e = [];
          if ((mask & 1) !== ((mask >> 1) & 1)) e.push(lerpPt(x0, z0, v0, x1, z0, v1));
          if (((mask >> 1) & 1) !== ((mask >> 2) & 1)) e.push(lerpPt(x1, z0, v1, x1, z1, v2));
          if (((mask >> 2) & 1) !== ((mask >> 3) & 1)) e.push(lerpPt(x1, z1, v2, x0, z1, v3));
          if (((mask >> 3) & 1) !== (mask & 1)) e.push(lerpPt(x0, z1, v3, x0, z0, v0));

          if (e.length === 2) segs.push([e[0], e[1]]);
          else if (e.length === 4) { segs.push([e[0], e[1]]); segs.push([e[2], e[3]]); }
        }
      }

      if (!segs.length) continue;
      const adj = new Map();
      segs.forEach(([a, b], idx) => {
        const ka = qKey(a), kb = qKey(b);
        if (!adj.has(ka)) adj.set(ka, []);
        if (!adj.has(kb)) adj.set(kb, []);
        adj.get(ka).push({ idx, pt: b });
        adj.get(kb).push({ idx, pt: a });
      });

      const used = new Uint8Array(segs.length);
      const polylines = [];
      for (let i = 0; i < segs.length; i++) {
        if (used[i]) continue;
        used[i] = 1;
        const chain = [segs[i][0], segs[i][1]];
        while (true) {
          const list = adj.get(qKey(chain[chain.length - 1])) || [];
          let found = null;
          for (const item of list) {
            if (!used[item.idx]) { used[item.idx] = 1; found = item.pt; break; }
          }
          if (!found) break;
          chain.push(found);
        }
        while (true) {
          const list = adj.get(qKey(chain[0])) || [];
          let found = null;
          for (const item of list) {
            if (!used[item.idx]) { used[item.idx] = 1; found = item.pt; break; }
          }
          if (!found) break;
          chain.unshift(found);
        }

        if (chain.length < 4) continue;
        // Compute length and lightly smooth interior vertices
        let len = 0;
        for (let p = 1; p < chain.length; p++) {
          len += Math.hypot(chain[p][0] - chain[p - 1][0], chain[p][1] - chain[p - 1][1]);
        }
        if (len < 1.1) continue;
        const out = [];
        for (let p = 0; p < chain.length; p++) {
          if (p === 0 || p === chain.length - 1 || p % 2 === 0) {
            const pt = (p > 0 && p < chain.length - 1)
              ? [
                  0.25 * chain[p - 1][0] + 0.5 * chain[p][0] + 0.25 * chain[p + 1][0],
                  0.25 * chain[p - 1][1] + 0.5 * chain[p][1] + 0.25 * chain[p + 1][1]
                ]
              : chain[p];
            out.push([Number(pt[0].toFixed(3)), Number(pt[1].toFixed(3))]);
          }
        }
        if (out.length >= 3) polylines.push(out);
      }

      if (polylines.length) {
        contours.push({
          elevFt: lvl,
          elevLocalM: Number(((lvl / M_TO_FT) - DATUM_Z_M).toFixed(3)),
          major: (lvl % 2 === 0),
          polylines
        });
      }
    }
    return contours;
  }

  _recomputeDynamicStormwater() {
    const wf = this.assets.meta?.waterFlow;
    if (!wf?.streamlines) return { streamlines: [], sculptedBasins: [] };

    // Build a smooth hydro-flow heightfield (3-pass filter on H_base + H_delta) so tiny scan jitter never stalls sheet flow!
    let flowH = new Float32Array(NX * NZ);
    for (let k = 0; k < NX * NZ; k++) flowH[k] = this._baseH[k] + this._deltaH[k];
    for (let pass = 0; pass < 3; pass++) {
      const nxt = new Float32Array(flowH);
      for (let r = 1; r < NZ - 1; r++) {
        for (let c = 1; c < NX - 1; c++) {
          const k = r * NX + c;
          if (!this._validMask[k]) continue;
          let s = flowH[k] * 4.0, w = 4.0;
          const nbrs = [k - 1, k + 1, k - NX, k + NX];
          for (const nk of nbrs) { if (this._validMask[nk]) { s += flowH[nk]; w++; } }
          nxt[k] = s / w;
        }
      }
      flowH = nxt;
    }

    const drains = (wf.drains || []).map((d) => ({ x: d.xyz[0], z: d.xyz[2] }));
    const downspouts = wf.downspouts || [];
    const newStreamlines = [];
    const sculptedBasins = [];
    let capturedOverland = 0;
    let dsCaptured = 0;
    const dsTotal = downspouts.length || 3;

    const addBasinIfNew = (bx, by, bz) => {
      for (const b of sculptedBasins) {
        if (Math.hypot(b.xyz[0] - bx, b.xyz[2] - bz) < 2.1) return;
      }
      sculptedBasins.push({ xyz: [bx, by, bz], radiusM: 1.65 });
    };

    const tracePath = (startX, startZ, fallbackY, isDS, label) => {
      let x = startX, z = startZ;
      const pts = [[x, this.getDynamicHeightAt(x, z, fallbackY), z]];
      let capturedInBasin = false;
      let vx = 0, vz = isDS ? 0.35 : 0; // Give Monroe downspouts slight initial southward discharge momentum

      for (let step = 0; step < 56; step++) {
        const hL = this._sampleGridBilinear(flowH, x - CELL, z);
        const hR = this._sampleGridBilinear(flowH, x + CELL, z);
        const hU = this._sampleGridBilinear(flowH, x, z - CELL);
        const hD = this._sampleGridBilinear(flowH, x, z + CELL);
        const gx = (hR - hL) / (2 * CELL);
        const gz = (hD - hU) / (2 * CELL);
        const gMag = Math.hypot(gx, gz);

        const curDelta = this._sampleGridBilinear(this._deltaH, x, z);
        const curFlowH = this._sampleGridBilinear(flowH, x, z);
        const minNbr = Math.min(hL, hR, hU, hD);

        // Captured cleanly inside an excavated rain-garden basin (depth >= 12 cm below original grade)!
        if (curDelta <= -0.12 && (minNbr >= curFlowH - 0.018 || curDelta <= -0.24)) {
          capturedInBasin = true;
          addBasinIfNew(x, this.getDynamicHeightAt(x, z, curFlowH), z);
          break;
        }

        if (gMag > 0.002) {
          vx = vx * 0.35 - (gx / gMag) * 0.65;
          vz = vz * 0.35 - (gz / gMag) * 0.65;
        }
        const vMag = Math.hypot(vx, vz);
        if (vMag < 0.05) break;

        const stepM = 0.55;
        const nx = x + (vx / vMag) * stepM;
        const nz = z + (vz / vMag) * stepM;
        if (nx < XMIN + 0.5 || nx > XMAX - 0.5 || nz < ZMIN + 0.5 || nz > ZMAX - 0.5) break;
        const nextFlowH = this._sampleGridBilinear(flowH, nx, nz);
        if (nextFlowH > curFlowH + 0.045) {
          if (curDelta <= -0.10) {
            capturedInBasin = true;
            addBasinIfNew(x, this.getDynamicHeightAt(x, z, curFlowH), z);
          }
          break;
        }

        x = nx;
        z = nz;
        const visY = this.getDynamicHeightAt(x, z, nextFlowH);
        pts.push([Number(x.toFixed(3)), Number(visY.toFixed(3)), Number(z.toFixed(3))]);

        let hitDrain = false;
        for (const dr of drains) {
          if (Math.hypot(x - dr.x, z - dr.z) < 0.85) { hitDrain = true; break; }
        }
        if (hitDrain) break;
      }

      if (pts.length >= 3) {
        newStreamlines.push({ kind: isDS ? 'downspout' : 'overland', label, points: pts, captured: capturedInBasin });
      }
      return capturedInBasin;
    };

    // 1. Trace Monroe Hall Roof Leader Downspouts (DS2, DS3, DS4) starting just off the north facade
    for (const ds of downspouts) {
      const cap = tracePath(ds.xyz[0], ds.xyz[2] + 0.85, ds.xyz[1], true, `${ds.name} Roof Runoff`);
      if (cap) dsCaptured++;
    }

    // 2. Trace all 32 overland courtyard sheet-flow streamlines across the live sculpted grade
    for (const orig of wf.streamlines) {
      if (!orig.points || orig.points.length < 2) continue;
      const cap = tracePath(orig.points[0][0], orig.points[0][2], orig.points[0][1], false, orig.label || 'Overland Runoff');
      if (cap) capturedOverland++;
    }

    const totalOverland = Math.max(1, wf.streamlines.length);
    const dsScore = (dsCaptured / dsTotal) * 72;
    const sheetScore = Math.min(28, (capturedOverland / totalOverland) * 65);
    this.metrics.capturedDownspouts = dsCaptured;
    this.metrics.totalDownspouts = dsTotal;
    this.metrics.runoffCapturedPct = Math.min(100, Math.round(dsScore + sheetScore));
    this.metrics.sitesStormBonus = Math.min(12, dsCaptured * 3 + Math.min(3, Math.floor(capturedOverland / 2)));
    this.metrics.sculptedBasins = sculptedBasins;

    return { streamlines: newStreamlines, sculptedBasins };
  }

  _commitLiveEngineeringRecalc(isReset = false) {
    this._recomputeEarthworkAndSlope();

    // 1. Update live 1-ft 3D contours + DXF / ARCH D grading data!
    if (this.drafting) {
      if (isReset && this._origContours) {
        this.drafting.rebuildContoursFromDynamicData?.(JSON.parse(JSON.stringify(this._origContours)));
      } else {
        const dynContours = this._recomputeDynamicContours();
        this.drafting.rebuildContoursFromDynamicData?.(dynContours);
      }
    }

    // 2. Re-route live 32-path stormwater runoff + emerald sculpted basins!
    if (this.living) {
      if (isReset) {
        this.metrics.capturedDownspouts = 0;
        this.metrics.totalDownspouts = (this.assets.meta?.waterFlow?.downspouts || []).length || 3;
        this.metrics.runoffCapturedPct = 0;
        this.metrics.sitesStormBonus = 0;
        this.metrics.sculptedBasins = [];
        this.living.rebuildDynamicStormwater?.(null, []);
      } else {
        const { streamlines, sculptedBasins } = this._recomputeDynamicStormwater();
        this.living.rebuildDynamicStormwater?.(streamlines, sculptedBasins);
      }
    }

    this.onChanged?.(this.metrics);
  }

  getEarthworkSummary() {
    return { ...this.metrics };
  }

  // Serialization hooks for Wave 4 Option A / Option B scenario compare
  exportState() {
    return Array.from(this._deltaH, (v) => Math.round(v * 1000) / 1000);
  }

  importState(arr) {
    if (!Array.isArray(arr) || arr.length !== this._deltaH.length) return false;
    this._pushUndoSnapshot();
    for (let i = 0; i < arr.length; i++) this._deltaH[i] = Number(arr[i]) || 0;
    this._syncLawnGeometryFromDelta();
    this._commitLiveEngineeringRecalc();
    return true;
  }
}

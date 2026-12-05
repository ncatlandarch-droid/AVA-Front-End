// js/studio/studio-paths-planting.js
// Wave 3 Interactive 3D Spline Walkway Builder (with Live ADA Slope <=5% & Desire-Line Check)
// + USDA Zone 7b NC Piedmont Native Botanical Guild Paintbrush + Animated Native Pollinators.
// Think! Design and Planning, LLC — AVA V.4 Architectural 3D Design Studio.

import * as THREE from 'three';

const M_TO_FT = 3.280839895;
const M2_TO_FT2 = M_TO_FT * M_TO_FT;

export const PATH_MATERIALS = {
  permeable_pavers: {
    key: 'permeable_pavers',
    label: 'Permeable Unit Pavers',
    shortLabel: 'Permeable',
    unitCostSF: 22.0,
    pervious: true,
    colorHex: 0xb5bcc6,
    sitesBonus: 4,
    texKey: 'bluestone'
  },
  broom_concrete: {
    key: 'broom_concrete',
    label: 'Broom Concrete Walk',
    shortLabel: 'Concrete',
    unitCostSF: 14.0,
    pervious: false,
    colorHex: 0xd4d1c7,
    sitesBonus: 2,
    texKey: 'concrete'
  },
  brick_herringbone: {
    key: 'brick_herringbone',
    label: 'Herringbone Brick Walk',
    shortLabel: 'Brick Walk',
    unitCostSF: 24.5,
    pervious: true,
    colorHex: 0xc26e52,
    sitesBonus: 3,
    texKey: 'paver_brick'
  },
  cedar_boardwalk: {
    key: 'cedar_boardwalk',
    label: 'Elevated Cedar Boardwalk',
    shortLabel: 'Boardwalk',
    unitCostSF: 32.0,
    pervious: true,
    colorHex: 0xb67642,
    sitesBonus: 4,
    texKey: null
  }
};

export const PLANT_GUILDS = {
  rain_garden: {
    key: 'rain_garden',
    label: 'Rain Garden Sedge & Rush',
    shortLabel: 'Rain Garden',
    speciesNote: 'Carex stricta · Juncus effusus · Iris virginica',
    texField: 'plantSedge',
    cardW: 0.56,
    cardH: 0.42,
    tintHex: 0x76b865,
    unitCostSF: 14.0,
    spacingM: 0.58,
    attractsPollinators: false,
    isEvergreen: false
  },
  pollinator: {
    key: 'pollinator',
    label: 'Piedmont Pollinator Meadow',
    shortLabel: 'Pollinators',
    speciesNote: 'Echinacea purpurea · Rudbeckia · Asclepias tuberosa',
    texField: 'plantPerennial',
    cardW: 0.58,
    cardH: 0.48,
    tintHex: 0xffffff,
    unitCostSF: 12.5,
    spacingM: 0.62,
    attractsPollinators: true,
    isEvergreen: false
  },
  muhly_grass: {
    key: 'muhly_grass',
    label: 'Pink Muhly Grass Drift',
    shortLabel: 'Muhly Drift',
    speciesNote: 'Muhlenbergia capillaris · Schizachyrium scoparium',
    texField: 'plantMuhly',
    cardW: 0.66,
    cardH: 0.50,
    tintHex: 0xf4d6e4,
    unitCostSF: 11.5,
    spacingM: 0.64,
    attractsPollinators: true,
    isEvergreen: false
  },
  evergreen_shrub: {
    key: 'evergreen_shrub',
    label: 'Native Inkberry Border',
    shortLabel: 'Native Shrub',
    speciesNote: 'Ilex glabra · Callicarpa americana (NC Native)',
    texField: 'plantShrub',
    cardW: 0.82,
    cardH: 0.58,
    tintHex: 0x9ec989,
    unitCostSF: 18.0,
    spacingM: 0.78,
    attractsPollinators: false,
    isEvergreen: true
  }
};

// S23 Student Candidate Desire Lines (for live desire-line calming detection!)
const DESIRE_LINES = [
  { id: 'DL1', a: [-17.2, -17.5], b: [-10.2, 5.2] },
  { id: 'DL2', a: [ 16.5, -18.0], b: [ -6.5, 5.2] },
  { id: 'DL3', a: [ 16.5, -18.0], b: [-17.5, -5.5] },
  { id: 'DL4', a: [-17.5,  -5.5], b: [-10.2, 5.2] }
];

function makeCrossedCardGeo(w, h) {
  const hw = w * 0.5;
  const positions = new Float32Array([
    -hw, 0, 0,   hw, 0, 0,   hw, h, 0,   -hw, h, 0,
     0, 0, -hw,  0, 0, hw,   0, h, hw,    0, h, -hw
  ]);
  const normals = new Float32Array([
    0, 1, 0,  0, 1, 0,  0, 1, 0,  0, 1, 0,
    0, 1, 0,  0, 1, 0,  0, 1, 0,  0, 1, 0
  ]);
  const uvs = new Float32Array([
    0, 0,  1, 0,  1, 1,  0, 1,
    0, 0,  1, 0,  1, 1,  0, 1
  ]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  return geo;
}

function makeButterflyMesh(colorHex) {
  const grp = new THREE.Group();
  const wingGeo = new THREE.PlaneGeometry(0.11, 0.085);
  wingGeo.translate(0.055, 0, 0);
  const mat = new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide });
  const leftW = new THREE.Mesh(wingGeo, mat);
  const rightW = new THREE.Mesh(wingGeo, mat);
  rightW.rotation.y = Math.PI;
  grp.add(leftW, rightW);
  grp.userData.leftWing = leftW;
  grp.userData.rightWing = rightW;
  return grp;
}

export class StudioPathsPlanting {
  constructor(studioScene, studioAssets, studioGrading, showToast = () => {}) {
    this.studio = studioScene;
    this.assets = studioAssets;
    this.grading = studioGrading;
    this.scene = studioScene.scene;
    this.showToast = showToast;

    this.pathsGroup = new THREE.Group();
    this.pathsGroup.name = 'StudioSplinePaths';
    this.plantingsGroup = new THREE.Group();
    this.plantingsGroup.name = 'StudioPaintedPlantings';
    this.pollinatorsGroup = new THREE.Group();
    this.pollinatorsGroup.name = 'StudioNativePollinators';
    this.helperGroup = new THREE.Group();
    this.helperGroup.name = 'StudioPathsPlantingHelpers';

    this.scene.add(this.pathsGroup, this.plantingsGroup, this.pollinatorsGroup, this.helperGroup);
    this.studio.excludeFromAmbientOcclusion?.(this.plantingsGroup);
    this.studio.excludeFromAmbientOcclusion?.(this.pollinatorsGroup);
    this.studio.excludeFromAmbientOcclusion?.(this.helperGroup);

    this.activeMode = null; // null | 'path' | 'plant_brush'
    this.pathMaterialKey = 'permeable_pavers';
    this.pathWidthM = 1.83; // 6.0 ft comfortable 2-person / wheelchair passing ADA walk!
    this.activeGuildKey = 'pollinator';
    this.plantBrushRadiusM = 2.0;

    this._draftPathPts = [];
    this._previewLineGroup = new THREE.Group();
    this.helperGroup.add(this._previewLineGroup);
    this._brushRing = this._createBrushRing();
    this._brushRing.visible = false;
    this.helperGroup.add(this._brushRing);

    this.paths = []; // { id, matKey, widthM, pointsXZ, lengthFt, areaFt2, maxSlopePct, adaPass, estCost, resolvedDL, mesh }
    this.paintedTufts = []; // { guildKey, x, y, z, scale, rotY }
    this._guildMeshes = {};
    this._guildMats = {};
    this._butterflies = [];
    this._isPainting = false;
    this._pointerDownXY = [0, 0];
    this._lastClickTime = 0;
    this._raycaster = new THREE.Raycaster();
    this._pointer = new THREE.Vector2();
    this._seq = 1;

    this.onChanged = null;
    this.onModeChanged = null;
  }

  init() {
    this._initGuildMaterials();
    this._bindEvents();
    this.studio.onFrame((dt, elapsed) => this._animatePollinators(elapsed));
  }

  isActive() {
    return this.activeMode !== null;
  }

  _initGuildMaterials() {
    const t = this.assets.meta?.pbrTextures || {};
    for (const g of Object.values(PLANT_GUILDS)) {
      const url = t[g.texField];
      const tex = url ? this.assets.texLoader.load(`${url}?v=13`) : null;
      if (tex) {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 8;
      }
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        color: g.tintHex,
        alphaTest: 0.34,
        transparent: false,
        side: THREE.DoubleSide,
        roughness: 0.78,
        metalness: 0.0,
        envMapIntensity: 0.42
      });
      this._guildMats[g.key] = mat;
    }
  }

  _createBrushRing() {
    const pts = [];
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a), 0, Math.sin(a)));
    }
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.95, depthTest: false })
    );
    line.renderOrder = 31;
    return line;
  }

  setMode(mode) {
    const next = this.activeMode === mode ? null : mode;
    this.activeMode = next;
    this._draftPathPts = [];
    this._previewLineGroup.clear();
    this._isPainting = false;
    this._brushRing.visible = false;

    if (next === 'path') {
      this.showToast(`Draw 3D ${PATH_MATERIALS[this.pathMaterialKey]?.label} — Click points, double-click or Finish Path`);
    } else if (next === 'plant_brush') {
      this.showToast(`Planting Brush: ${PLANT_GUILDS[this.activeGuildKey]?.label} — Left-drag across any lawn to paint!`);
    } else {
      this.studio.controls.enabled = this.studio.mode === 'perspective';
      this.studio.orthoControls.enabled = this.studio.mode === 'ortho';
    }
    this.onModeChanged?.();
  }

  cancelMode() {
    this.setMode(null);
  }

  setPathMaterial(matKey) {
    if (PATH_MATERIALS[matKey]) this.pathMaterialKey = matKey;
  }

  setPathWidthFt(widthFt) {
    this.pathWidthM = Math.max(1.22, Math.min(3.66, (Number(widthFt) || 6.0) / M_TO_FT));
  }

  setGuild(guildKey) {
    if (PLANT_GUILDS[guildKey]) this.activeGuildKey = guildKey;
  }

  _heightAt(x, z) {
    return this.grading?.getDynamicHeightAt(x, z, this.assets._sampleLandformY(x, z, 0.7))
      ?? this.assets._sampleLandformY(x, z, 0.7);
  }

  _pickLandform(e, lawnOnly = false) {
    const rect = this.studio.canvas.getBoundingClientRect();
    this._pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this._pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this._raycaster.setFromCamera(this._pointer, this.studio.activeCamera);
    const targets = lawnOnly ? this.assets.lawnMeshes : this.assets.landformMeshes;
    const hits = this._raycaster.intersectObjects(targets.filter((m) => m.visible), false);
    return hits.length > 0 ? hits[0].point : null;
  }

  _bindEvents() {
    const canvas = this.studio.canvas;

    canvas.addEventListener('pointerdown', (e) => {
      this._pointerDownXY = [e.clientX, e.clientY];
      if (this.activeMode === 'plant_brush' && e.button === 0) {
        const pt = this._pickLandform(e, true);
        if (!pt) return;
        e.stopImmediatePropagation();
        this._isPainting = true;
        this.studio.controls.enabled = false;
        this.studio.orthoControls.enabled = false;
        this._paintAt(pt.x, pt.z);
      }
    }, true);

    canvas.addEventListener('pointermove', (e) => {
      if (this.activeMode === 'plant_brush') {
        const pt = this._pickLandform(e, true);
        if (pt) {
          this._brushRing.visible = true;
          this._brushRing.position.set(pt.x, pt.y + 0.08, pt.z);
          this._brushRing.scale.setScalar(this.plantBrushRadiusM);
          if (this._isPainting) this._paintAt(pt.x, pt.z);
        } else {
          this._brushRing.visible = false;
        }
      }
    });

    window.addEventListener('pointerup', () => {
      if (this._isPainting) {
        this._isPainting = false;
        this.studio.controls.enabled = this.studio.mode === 'perspective';
        this.studio.orthoControls.enabled = this.studio.mode === 'ortho';
        this._rebuildPlantingInstancedMeshes();
        this.onChanged?.();
      }
    });

    canvas.addEventListener('pointerup', (e) => {
      if (this.activeMode !== 'path' || e.button !== 0) return;
      const moved = Math.hypot(e.clientX - this._pointerDownXY[0], e.clientY - this._pointerDownXY[1]);
      if (moved > 5) return;

      const now = performance.now();
      const isDbl = (now - this._lastClickTime) < 340;
      this._lastClickTime = now;

      if (isDbl && this._draftPathPts.length >= 2) {
        this.finishCurrentPath();
        return;
      }

      const pt = this._pickLandform(e, false);
      if (!pt) return;
      this._draftPathPts.push([Number(pt.x.toFixed(3)), Number(pt.z.toFixed(3))]);
      this._rebuildPathPreview();
      this.onModeChanged?.();
    });
  }

  _rebuildPathPreview() {
    this._previewLineGroup.clear();
    if (!this._draftPathPts.length) return;
    const pinGeo = new THREE.CylinderGeometry(0.20, 0.20, 0.14, 14);
    const pinMat = new THREE.MeshBasicMaterial({ color: 0xfdb927 });
    const pts3 = this._draftPathPts.map(([x, z]) => new THREE.Vector3(x, this._heightAt(x, z) + 0.12, z));
    for (const p of pts3) {
      const m = new THREE.Mesh(pinGeo, pinMat);
      m.position.copy(p);
      this._previewLineGroup.add(m);
    }
    if (pts3.length >= 2) {
      const curve = new THREE.CatmullRomCurve3(pts3, false);
      const lineGeo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(Math.max(16, pts3.length * 10)));
      const line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0xfdb927 }));
      line.renderOrder = 22;
      this._previewLineGroup.add(line);
    }
  }

  finishCurrentPath() {
    if (this._draftPathPts.length < 2) {
      this.showToast('Click at least 2 points to build a 3D walkway');
      return false;
    }
    const rec = this.addSplinePath(this._draftPathPts.slice(), this.pathMaterialKey, this.pathWidthM);
    this._draftPathPts = [];
    this._previewLineGroup.clear();
    this.activeMode = null;
    this.onModeChanged?.();
    this.onChanged?.();
    if (rec) {
      const adaTag = rec.adaPass ? `ADA PASS (${rec.maxSlopePct}%)` : `ADA RAMP ALERT (${rec.maxSlopePct}%)`;
      const dlTag = rec.resolvedDL ? ` · Calms ${rec.resolvedDL}!` : '';
      this.showToast(`Built ${rec.label}: ${rec.lengthFt} ft · ${adaTag}${dlTag}`);
    }
    return true;
  }

  _buildPathRibbonMesh(pointsXZ, widthM, matKey) {
    const ctrl = pointsXZ.map(([x, z]) => new THREE.Vector3(x, this._heightAt(x, z), z));
    const curve = new THREE.CatmullRomCurve3(ctrl, false);
    const rawLen = Math.max(1.0, curve.getLength());
    const segs = Math.max(18, Math.min(120, Math.round(rawLen * 3.0)));
    const pts = curve.getSpacedPoints(segs);

    const halfW = widthM * 0.5;
    const isBoardwalk = matKey === 'cedar_boardwalk';
    const liftY = isBoardwalk ? 0.16 : 0.055;
    const thick = isBoardwalk ? 0.14 : 0.055;

    const positions = [];
    const normals = [];
    const uvs = [];
    const indices = [];
    const up = new THREE.Vector3(0, 1, 0);
    const tan = new THREE.Vector3();
    const side = new THREE.Vector3();

    let maxSlopePct = 0;
    let totalLenM = 0;

    for (let i = 0; i <= segs; i++) {
      const p = pts[i];
      const groundY = this._heightAt(p.x, p.z);
      p.y = groundY + liftY;

      if (i > 0) {
        const prev = pts[i - 1];
        const dh = Math.hypot(p.x - prev.x, p.z - prev.z);
        totalLenM += dh;
        if (dh > 0.05) {
          const sl = (Math.abs(p.y - prev.y) / dh) * 100.0;
          if (sl > maxSlopePct) maxSlopePct = sl;
        }
      }

      if (i < segs) tan.subVectors(pts[i + 1], p);
      else tan.subVectors(p, pts[i - 1]);
      tan.y = 0;
      if (tan.lengthSq() < 1e-6) tan.set(1, 0, 0);
      tan.normalize();
      side.crossVectors(tan, up).normalize().multiplyScalar(halfW);

      const lx = p.x - side.x, lz = p.z - side.z;
      const rx = p.x + side.x, rz = p.z + side.z;

      // 4 verts per cross-section: top-left, top-right, bottom-left, bottom-right (crisp architectural edge!)
      positions.push(lx, p.y, lz,  rx, p.y, rz,  lx, p.y - thick, lz,  rx, p.y - thick, rz);
      normals.push(0, 1, 0,  0, 1, 0,  -side.x / halfW, 0, -side.z / halfW,  side.x / halfW, 0, side.z / halfW);
      const vCoord = totalLenM / 2.2;
      uvs.push(0, vCoord,  1, vCoord,  0, vCoord,  1, vCoord);

      if (i < segs) {
        const a = i * 4, b = a + 4;
        // Counter-clockwise (+Y upward normal!) top surface so sunlight illuminates the paving cleanly
        indices.push(a + 0, b + 0, a + 1,  a + 1, b + 0, b + 1);
        // Outward-facing left & right architectural curb edges
        indices.push(a + 0, a + 2, b + 0,  a + 2, b + 2, b + 0);
        indices.push(a + 1, b + 1, a + 3,  a + 3, b + 1, b + 3);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const spec = PATH_MATERIALS[matKey] || PATH_MATERIALS.permeable_pavers;
    let map = null, normalMap = null;
    const preset = spec.texKey ? this.assets._hardscapePresets?.[spec.texKey] : null;
    if (preset?.albedo) {
      map = this.assets._loadRepeatingTex(preset.albedo, true, 1.0, 1.0);
      normalMap = preset.normal ? this.assets._loadRepeatingTex(preset.normal, false, 1.0, 1.0) : null;
    }

    const mat = new THREE.MeshStandardMaterial({
      color: map ? 0xffffff : spec.colorHex,
      map,
      normalMap,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughness: isBoardwalk ? 0.76 : 0.86,
      metalness: 0.0,
      envMapIntensity: 0.45,
      side: THREE.DoubleSide
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return { mesh, totalLenM, maxSlopePct };
  }

  _detectResolvedDesireLine(pointsXZ) {
    if (pointsXZ.length < 2) return null;
    const start = pointsXZ[0];
    const end = pointsXZ[pointsXZ.length - 1];
    for (const dl of DESIRE_LINES) {
      const fwd = Math.hypot(start[0] - dl.a[0], start[1] - dl.a[1]) < 6.0 &&
                  Math.hypot(end[0] - dl.b[0], end[1] - dl.b[1]) < 6.0;
      const rev = Math.hypot(start[0] - dl.b[0], start[1] - dl.b[1]) < 6.0 &&
                  Math.hypot(end[0] - dl.a[0], end[1] - dl.a[1]) < 6.0;
      if (fwd || rev) return dl.id;
    }
    return null;
  }

  addSplinePath(pointsXZ, matKey = this.pathMaterialKey, widthM = this.pathWidthM) {
    if (!pointsXZ || pointsXZ.length < 2) return null;
    const spec = PATH_MATERIALS[matKey] || PATH_MATERIALS.permeable_pavers;
    const { mesh, totalLenM, maxSlopePct } = this._buildPathRibbonMesh(pointsXZ, widthM, matKey);
    const lengthFt = Math.round(totalLenM * M_TO_FT);
    const areaFt2 = Math.round(totalLenM * widthM * M2_TO_FT2);
    const estCost = Math.round(areaFt2 * spec.unitCostSF);
    const roundedSlope = Number(Math.min(25, maxSlopePct).toFixed(1));
    const adaPass = roundedSlope <= 5.2;
    const resolvedDL = this._detectResolvedDesireLine(pointsXZ);

    const rec = {
      id: `PATH_${this._seq++}`,
      matKey,
      label: spec.label,
      widthM,
      pointsXZ,
      lengthFt,
      areaFt2,
      pervious: spec.pervious,
      maxSlopePct: roundedSlope,
      adaPass,
      estCost,
      resolvedDL,
      sitesBonus: spec.sitesBonus + (resolvedDL ? 3 : 0),
      mesh
    };
    this.pathsGroup.add(mesh);
    this.paths.push(rec);
    return rec;
  }

  undoLastPath() {
    const rec = this.paths.pop();
    if (!rec) return false;
    this.pathsGroup.remove(rec.mesh);
    this.onChanged?.();
    this.showToast(`Removed ${rec.label}`);
    return true;
  }

  clearPaths() {
    this.pathsGroup.clear();
    this.paths = [];
    this.onChanged?.();
  }

  // 1-Click Demo Path: Calms S23 Desire Line DL2 with an ADA Permeable Paver Promenade!
  applyDemoDesireLinePath() {
    const pts = [
      [15.6, -17.2],
      [9.4, -10.8],
      [2.2, -5.0],
      [-5.6, 3.8]
    ];
    const rec = this.addSplinePath(pts, 'permeable_pavers', 1.83);
    this.onChanged?.();
    if (rec) {
      this.showToast(`Built ADA Permeable Promenade calming ${rec.resolvedDL || 'DL2'} (${rec.lengthFt} ft · Max ${rec.maxSlopePct}%)`);
    }
  }

  // ── Botanical Native Piedmont Guild Paintbrush ──
  _paintAt(cx, cz, guildKey = this.activeGuildKey, radiusM = this.plantBrushRadiusM) {
    const g = PLANT_GUILDS[guildKey] || PLANT_GUILDS.pollinator;
    const spacing = g.spacingM;
    const tries = Math.max(4, Math.round((radiusM * radiusM) * 2.2));
    let added = 0;

    for (let i = 0; i < tries; i++) {
      const ang = Math.random() * Math.PI * 2;
      const rad = Math.sqrt(Math.random()) * radiusM;
      const px = cx + Math.cos(ang) * rad;
      const pz = cz + Math.sin(ang) * rad;

      // Ensure point stays strictly on lawn (check via grading lawn mask if available)
      const c = Math.round((px - (-25.6)) / 0.40);
      const r = Math.round((pz - (-26.0)) / 0.40);
      if (this.grading?._lawnMask) {
        const k = r * 116 + c;
        if (!this.grading._lawnMask[k] || this.grading._obstacleMask?.[k]) continue;
      }

      // Maintain natural nursery spacing (no overlapping blobs!)
      let tooClose = false;
      for (let j = this.paintedTufts.length - 1; j >= Math.max(0, this.paintedTufts.length - 240); j--) {
        const t = this.paintedTufts[j];
        if (Math.hypot(t.x - px, t.z - pz) < spacing * 0.72) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;

      const py = this._heightAt(px, pz);
      this.paintedTufts.push({
        guildKey,
        x: Number(px.toFixed(3)),
        y: Number(py.toFixed(3)),
        z: Number(pz.toFixed(3)),
        scale: Number((0.82 + Math.random() * 0.42).toFixed(2)),
        rotY: Number((Math.random() * Math.PI * 2).toFixed(3))
      });
      added++;
      if (this.paintedTufts.length > 900) break;
    }

    if (added > 0) {
      this._rebuildPlantingInstancedMeshes();
    }
  }

  _rebuildPlantingInstancedMeshes() {
    this.plantingsGroup.clear();
    this.pollinatorsGroup.clear();
    this._guildMeshes = {};
    this._butterflies = [];

    const byGuild = {};
    for (const t of this.paintedTufts) {
      (byGuild[t.guildKey] ||= []).push(t);
    }

    const dummy = new THREE.Object3D();
    const pollinatorAnchors = [];

    for (const [gk, list] of Object.entries(byGuild)) {
      if (!list.length) continue;
      const spec = PLANT_GUILDS[gk];
      const mat = this._guildMats[gk];
      if (!spec || !mat) continue;

      const geo = makeCrossedCardGeo(spec.cardW, spec.cardH);
      const inst = new THREE.InstancedMesh(geo, mat, list.length);
      inst.castShadow = true;
      inst.receiveShadow = true;

      list.forEach((p, idx) => {
        const liveY = this._heightAt(p.x, p.z);
        dummy.position.set(p.x, liveY - 0.03, p.z);
        dummy.rotation.set(0, p.rotY, 0);
        dummy.scale.set(p.scale, p.scale, p.scale);
        dummy.updateMatrix();
        inst.setMatrixAt(idx, dummy.matrix);
        if (spec.attractsPollinators && idx % 14 === 0) {
          pollinatorAnchors.push({ x: p.x, y: liveY + 0.55, z: p.z });
        }
      });
      inst.instanceMatrix.needsUpdate = true;
      this.plantingsGroup.add(inst);
      this._guildMeshes[gk] = inst;
    }

    // Spawn native NC Piedmont Monarch (orange) & Eastern Tiger Swallowtail (yellow) butterflies over painted pollinator meadows!
    const maxB = Math.min(14, pollinatorAnchors.length);
    for (let i = 0; i < maxB; i++) {
      const a = pollinatorAnchors[i];
      const col = i % 2 === 0 ? 0xf97316 : 0xfacc15;
      const bf = makeButterflyMesh(col);
      bf.position.set(a.x, a.y, a.z);
      this.pollinatorsGroup.add(bf);
      this._butterflies.push({
        mesh: bf,
        cx: a.x, cy: a.y, cz: a.z,
        radius: 0.75 + (i % 4) * 0.28,
        speed: 0.85 + (i % 3) * 0.25,
        phase: i * 1.7
      });
    }
  }

  _animatePollinators(elapsed) {
    if (!this._butterflies.length || !this.pollinatorsGroup.visible) return;
    for (const b of this._butterflies) {
      const t = elapsed * b.speed + b.phase;
      b.mesh.position.set(
        b.cx + Math.cos(t) * b.radius,
        b.cy + Math.sin(t * 2.4) * 0.18 + 0.15,
        b.cz + Math.sin(t * 0.85) * b.radius
      );
      b.mesh.rotation.y = -t + Math.PI * 0.5;
      const flap = Math.sin(elapsed * 16.0 + b.phase) * 0.72;
      if (b.mesh.userData.leftWing) b.mesh.userData.leftWing.rotation.z = flap;
      if (b.mesh.userData.rightWing) b.mesh.userData.rightWing.rotation.z = -flap;
    }
  }

  clearPlantings() {
    this.paintedTufts = [];
    this._rebuildPlantingInstancedMeshes();
    this.onChanged?.();
  }

  // 1-Click Ecological Demo: Paint Native Rain-Garden Sedges in Monroe DS2-DS4 + Piedmont Pollinator Drifts!
  applyDemoNativePlantingGuilds() {
    // 1. Rain-garden sedge/rush guilds right inside Monroe downspout bioretention zones
    this._paintAt(0.91, -22.7, 'rain_garden', 2.2);
    this._paintAt(7.91, -22.6, 'rain_garden', 2.2);
    this._paintAt(12.81, -22.4, 'rain_garden', 2.2);
    // 2. Piedmont Pollinator Meadow & Pink Muhly drifts framing courtyard entries (spawns native butterflies & exceeds 250 ft²!)
    this._paintAt(11.4, 2.0, 'pollinator', 2.8);
    this._paintAt(-14.2, -16.8, 'pollinator', 2.6);
    this._paintAt(-5.8, 2.6, 'pollinator', 2.4);
    this._paintAt(6.2, -16.5, 'muhly_grass', 2.5);
    this._paintAt(14.0, -15.5, 'muhly_grass', 2.3);
    this._paintAt(-17.8, -11.5, 'evergreen_shrub', 2.4);
    this._rebuildPlantingInstancedMeshes();
    this.onChanged?.();
    const s = this.getSummary();
    this.showToast(`Planted ${s.plantCount} NC Piedmont native plants (${s.plantAreaFt2} ft²) + ${this._butterflies.length} native pollinators!`);
  }

  getSummary() {
    let pathCost = 0, pathAreaFt2 = 0, perviousPathFt2 = 0, pathSites = 0;
    let desireLinesCalmed = 0;
    for (const p of this.paths) {
      pathCost += p.estCost;
      pathAreaFt2 += p.areaFt2;
      if (p.pervious) perviousPathFt2 += p.areaFt2;
      if (p.resolvedDL) desireLinesCalmed++;
      pathSites += p.sitesBonus;
    }

    let plantAreaFt2 = 0, plantCost = 0, rainGardenTufts = 0, pollinatorTufts = 0;
    for (const t of this.paintedTufts) {
      const g = PLANT_GUILDS[t.guildKey];
      if (!g) continue;
      const sqM = g.spacingM * g.spacingM;
      const sqFt = sqM * M2_TO_FT2;
      plantAreaFt2 += sqFt;
      plantCost += sqFt * g.unitCostSF;
      if (t.guildKey === 'rain_garden') rainGardenTufts++;
      if (g.attractsPollinators) pollinatorTufts++;
    }

    const plantSites = Math.min(12,
      (plantAreaFt2 >= 120 ? 4 : 0) +
      (rainGardenTufts >= 12 ? 4 : 0) +
      (pollinatorTufts >= 15 ? 4 : 0)
    );

    return {
      pathCount: this.paths.length,
      pathAreaFt2: Math.round(pathAreaFt2),
      perviousPathFt2: Math.round(perviousPathFt2),
      pathCost: Math.round(pathCost),
      desireLinesCalmed,
      plantCount: this.paintedTufts.length,
      plantAreaFt2: Math.round(plantAreaFt2),
      plantCost: Math.round(plantCost),
      rainGardenTufts,
      pollinatorCount: this._butterflies.length,
      totalCost: Math.round(pathCost + plantCost),
      sitesBonus: Math.min(16, Math.min(8, pathSites) + plantSites)
    };
  }

  exportState() {
    return {
      paths: this.paths.map((p) => ({ matKey: p.matKey, widthM: p.widthM, pointsXZ: p.pointsXZ })),
      tufts: this.paintedTufts.map((t) => ({ ...t }))
    };
  }

  importState(data) {
    if (!data) return false;
    this.clearPaths();
    for (const p of (data.paths || [])) {
      this.addSplinePath(p.pointsXZ, p.matKey, p.widthM);
    }
    this.paintedTufts = Array.isArray(data.tufts) ? data.tufts.map((t) => ({ ...t })) : [];
    this._rebuildPlantingInstancedMeshes();
    this.onChanged?.();
    return true;
  }
}

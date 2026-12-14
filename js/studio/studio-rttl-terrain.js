// js/studio/studio-rttl-terrain.js
// Builds the true-scale 66.1-acre ReThinking The Leaf (Parcel 84-33, 240 Halifax Rd)
// contoured 3D Piedmont terrain mesh, co-registered GIS drapes, parcel boundary outline,
// 3D contours, animated NHD drainage flow, constraint overlays, existing homestead/barn,
// and exact point-in-polygon GIS suitability validation.

import * as THREE from 'three';

const FT_TO_M = 0.3048;

// Ray-casting point-in-ring test in board-feet coordinates
function pointInRing(x, y, ring) {
  if (!Array.isArray(ring) || ring.length < 3) return false;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1];
    const xj = ring[j][0], yj = ring[j][1];
    const intersect = ((yi > y) !== (yj > y)) && (x < ((xj - xi) * (y - yi)) / ((yj - yi) || 1e-9) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

// Flatten arbitrary nested polygon containers into an array of outer rings [[x,y],...]
function extractRings(node, out = []) {
  if (!Array.isArray(node) || !node.length) return out;
  if (Array.isArray(node[0]) && typeof node[0][0] === 'number' && node[0].length === 2) {
    out.push(node);
    return out;
  }
  for (const child of node) extractRings(child, out);
  return out;
}

export class RttlTerrainSystem {
  constructor(scene) {
    this.scene = scene;
    this.data = null;
    this.reliefExag = 1.8; // Readable 3D Virginia Piedmont landform exaggeration (1.0 = true scale)

    this.rootGroup = new THREE.Group();
    this.rootGroup.name = 'rttl_estate_root';
    this.scene.add(this.rootGroup);

    this.terrainMesh = null;
    this.terrainGeom = null;
    this.terrainMat = null;
    this.textures = {};
    this.activeDrape = 'composite';

    // Toggleable layer groups
    this.layers = {
      parcel: new THREE.Group(),
      contours: new THREE.Group(),
      drainage: new THREE.Group(),
      constraints: new THREE.Group(),
      suitability: new THREE.Group(),
      existing: new THREE.Group(),
      forest: new THREE.Group()
    };
    Object.entries(this.layers).forEach(([k, g]) => {
      g.name = `rttl_layer_${k}`;
      this.rootGroup.add(g);
    });

    // Animated runoff droplets along NHD streams
    this._flowTracks = [];
    this._flowMesh = null;
    this._flowClock = 0;

    // Parsed rings for instant GIS validation
    this._rings = {
      parcel: [],
      wetSoil: [],
      steep: [],
      drainBuffer: [],
      septicBuffer: [],
      setbacks: [],
      pines: [],
      treeZone: []
    };
  }

  async load(onProgress) {
    onProgress?.(18, 'Streaming 66.1-acre Brunswick County GIS & USGS contours...');
    const resp = await fetch('data/rttl/rttl_site_data.json');
    if (!resp.ok) throw new Error(`Failed to load RTTL site data (${resp.status})`);
    this.data = await resp.json();

    this._indexValidationRings();

    onProgress?.(42, 'Building contoured 3D Piedmont terrain mesh (54 ft relief)...');
    this._buildTerrainMesh();

    onProgress?.(60, 'Draping 66.1-acre composite satellite & GIS plates...');
    await this._loadDrapeTexture('composite');

    onProgress?.(76, 'Constructing parcel outline, 3D contours, NHD streams & constraints...');
    this._buildParcelOutline();
    this._buildContourRibbons();
    this._buildDrainageStreams();
    this._buildConstraintOverlays();
    this._buildSuitabilityZones();
    this._buildExistingContext();
    this._buildPiedmontForest();

    // Clean architectural default visibility: Parcel + Existing + Forest + Drainage ON; heavy GIS carpets OFF until toggled
    this.setLayerVisible('parcel', true);
    this.setLayerVisible('contours', false);
    this.setLayerVisible('drainage', true);
    this.setLayerVisible('constraints', false);
    this.setLayerVisible('suitability', false);
    this.setLayerVisible('existing', true);
    this.setLayerVisible('forest', true);

    onProgress?.(94, 'Finalizing 66.1-acre ReThinking The Leaf digital twin...');
    return this.data;
  }

  _indexValidationRings() {
    const d = this.data;
    this._rings.parcel = extractRings(d.parcel);
    this._rings.wetSoil = extractRings(d.analysis?.wetSoil);
    this._rings.steep = extractRings(d.analysis?.steep);
    this._rings.drainBuffer = extractRings(d.analysis?.drainBuffer);
    this._rings.septicBuffer = extractRings(d.analysis?.septicBuffer);
    this._rings.setbacks = extractRings(d.analysis?.setbacks);
    this._rings.pines = extractRings(d.pines);
    this._rings.treeZone = extractRings(d.analysis?.treeZone);
  }

  // Convert board feet (origin top-left, y down) -> centered Three.js meters (East=+X, South=+Z)
  ftToWorld(xFt, yFt) {
    const c = this.data.cropFt;
    const wx = (xFt - c.centerXFt) * FT_TO_M;
    const wz = (yFt - c.centerYFt) * FT_TO_M;
    return { x: wx, z: wz };
  }

  worldToFt(wx, wz) {
    const c = this.data.cropFt;
    return {
      xFt: (wx / FT_TO_M) + c.centerXFt,
      yFt: (wz / FT_TO_M) + c.centerYFt
    };
  }

  // Bilinear elevation sample in feet at any board-foot point
  sampleElevationFt(xFt, yFt) {
    const t = this.data.terrain;
    const c = this.data.cropFt;
    const u = Math.max(0, Math.min(1, (xFt - c.x0) / c.widthFt));
    const v = Math.max(0, Math.min(1, (yFt - c.y0) / c.heightFt));
    const fx = u * (t.nx - 1);
    const fy = v * (t.ny - 1);
    const ix = Math.min(t.nx - 2, Math.floor(fx));
    const iy = Math.min(t.ny - 2, Math.floor(fy));
    const tx = fx - ix;
    const ty = fy - iy;
    const g = t.grid;
    const z00 = g[iy][ix];
    const z10 = g[iy][ix + 1];
    const z01 = g[iy + 1][ix];
    const z11 = g[iy + 1][ix + 1];
    const q = (z00 * (1 - tx) + z10 * tx) * (1 - ty) + (z01 * (1 - tx) + z11 * tx) * ty;
    return t.zMinFt + (q / t.scaleDiv);
  }

  // World Y (meters above zMin) at Three.js world (wx, wz)
  sampleWorldY(wx, wz) {
    const { xFt, yFt } = this.worldToFt(wx, wz);
    const elevFt = this.sampleElevationFt(xFt, yFt);
    return (elevFt - this.data.terrain.zMinFt) * FT_TO_M * this.reliefExag;
  }

  getWorldDimensions() {
    const c = this.data.cropFt;
    return {
      widthM: c.widthFt * FT_TO_M,
      depthM: c.heightFt * FT_TO_M,
      reliefM: (this.data.terrain.zMaxFt - this.data.terrain.zMinFt) * FT_TO_M * this.reliefExag
    };
  }

  _buildTerrainMesh() {
    const t = this.data.terrain;
    const { widthM, depthM } = this.getWorldDimensions();

    const geom = new THREE.PlaneGeometry(widthM, depthM, t.nx - 1, t.ny - 1);
    geom.rotateX(-Math.PI / 2);

    this.terrainGeom = geom;
    this._applyElevationToTerrainMesh();

    this.terrainMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.92,
      metalness: 0.02
    });
    this.terrainMesh = new THREE.Mesh(geom, this.terrainMat);
    this.terrainMesh.name = 'rttl_terrain_mesh';
    this.terrainMesh.receiveShadow = true;
    this.rootGroup.add(this.terrainMesh);

    // Subtle dark architectural plinth skirt around the 66-acre terrain block
    const skirtMat = new THREE.MeshStandardMaterial({ color: 0x16221b, roughness: 0.95 });
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(widthM + 12, 16, depthM + 12), skirtMat);
    skirt.position.set(0, -8.5, 0);
    skirt.name = 'rttl_terrain_plinth';
    this.rootGroup.add(skirt);
  }

  _applyElevationToTerrainMesh() {
    if (!this.terrainGeom) return;
    const t = this.data.terrain;
    const pos = this.terrainGeom.attributes.position;
    let k = 0;
    for (let iy = 0; iy < t.ny; iy++) {
      for (let ix = 0; ix < t.nx; ix++) {
        const yM = (t.grid[iy][ix] / t.scaleDiv) * FT_TO_M * this.reliefExag;
        pos.setY(k, yM);
        k++;
      }
    }
    pos.needsUpdate = true;
    this.terrainGeom.computeVertexNormals();
  }

  setReliefExaggeration(factor) {
    this.reliefExag = Math.max(1.0, Math.min(3.5, Number(factor) || 1.8));
    this._applyElevationToTerrainMesh();
    // Rebuild draped overlays so everything hugs the updated relief seamlessly
    this._clearGroup(this.layers.parcel);
    this._clearGroup(this.layers.contours);
    this._clearGroup(this.layers.drainage);
    this._clearGroup(this.layers.constraints);
    this._clearGroup(this.layers.suitability);
    this._clearGroup(this.layers.existing);
    this._clearGroup(this.layers.forest);
    this._buildParcelOutline();
    this._buildContourRibbons();
    this._buildDrainageStreams();
    this._buildConstraintOverlays();
    this._buildSuitabilityZones();
    this._buildExistingContext();
    this._buildPiedmontForest();
  }

  _clearGroup(group) {
    while (group.children.length) {
      const ch = group.children.pop();
      ch.geometry?.dispose?.();
      if (Array.isArray(ch.material)) ch.material.forEach(m => m.dispose?.());
      else ch.material?.dispose?.();
    }
  }

  async _loadDrapeTexture(key) {
    const url = this.data?.drapes?.[key];
    if (!url) return;
    if (this.textures[key]) {
      this.terrainMat.map = this.textures[key];
      this.terrainMat.needsUpdate = true;
      this.activeDrape = key;
      return;
    }
    const loader = new THREE.TextureLoader();
    const tex = await new Promise((res, rej) => loader.load(url, res, undefined, rej));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    tex.needsUpdate = true;
    this.textures[key] = tex;
    this.terrainMat.map = tex;
    this.terrainMat.needsUpdate = true;
    this.activeDrape = key;
  }

  async setDrapeMode(key) {
    await this._loadDrapeTexture(key);
  }

  // Helper: convert board-ft polyline to terrain-hugging Vector3 array
  _lineTo3D(pts, liftM = 0.6, maxSegFt = 32) {
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const p0 = pts[i];
      const w0 = this.ftToWorld(p0[0], p0[1]);
      out.push(new THREE.Vector3(w0.x, this.sampleWorldY(w0.x, w0.z) + liftM, w0.z));
      if (i < pts.length - 1) {
        const p1 = pts[i + 1];
        const dist = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
        const steps = Math.floor(dist / maxSegFt);
        for (let s = 1; s <= steps; s++) {
          const frac = s / (steps + 1);
          const mx = p0[0] + (p1[0] - p0[0]) * frac;
          const my = p0[1] + (p1[1] - p0[1]) * frac;
          const wm = this.ftToWorld(mx, my);
          out.push(new THREE.Vector3(wm.x, this.sampleWorldY(wm.x, wm.z) + liftM, wm.z));
        }
      }
    }
    return out;
  }

  _buildParcelOutline() {
    const ring = this._rings.parcel[0];
    if (!ring || ring.length < 3) return;
    const closed = [...ring, ring[0]];
    const pts3 = this._lineTo3D(closed, 1.0, 26);

    // 1. Bold glowing crimson-gold parcel perimeter tube draped on terrain
    const curve = new THREE.CatmullRomCurve3(pts3, false, 'centripetal', 0.1);
    const tubeGeom = new THREE.TubeGeometry(curve, Math.min(520, pts3.length * 2), 1.35, 6, false);
    const tubeMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });
    const tube = new THREE.Mesh(tubeGeom, tubeMat);
    tube.name = 'rttl_parcel_tube';
    this.layers.parcel.add(tube);

    // 2. Subtle translucent vertical boundary curtain (10m tall) so the 66.1-acre extent reads from any 3D orbit angle
    const curtainPositions = [];
    const curtainH = 10.5;
    for (let i = 0; i < pts3.length - 1; i++) {
      const a = pts3[i], b = pts3[i + 1];
      curtainPositions.push(
        a.x, a.y - 0.8, a.z,
        b.x, b.y - 0.8, b.z,
        b.x, b.y + curtainH, b.z,
        a.x, a.y - 0.8, a.z,
        b.x, b.y + curtainH, b.z,
        a.x, a.y + curtainH, a.z
      );
    }
    const cGeom = new THREE.BufferGeometry();
    cGeom.setAttribute('position', new THREE.Float32BufferAttribute(curtainPositions, 3));
    const cMat = new THREE.MeshBasicMaterial({
      color: 0xfdb927,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const curtain = new THREE.Mesh(cGeom, cMat);
    curtain.name = 'rttl_parcel_curtain';
    this.layers.parcel.add(curtain);

    // 3. Crisp top gold line along the upper edge of the boundary curtain
    const topPts = pts3.map(p => new THREE.Vector3(p.x, p.y + curtainH, p.z));
    const topLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(topPts),
      new THREE.LineBasicMaterial({ color: 0xfdb927, transparent: true, opacity: 0.78 })
    );
    this.layers.parcel.add(topLine);
  }

  _buildContourRibbons() {
    const contours = this.data.contours || [];
    const idxMat = new THREE.LineBasicMaterial({ color: 0xfdb927, transparent: true, opacity: 0.88 });
    const minorMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45 });

    for (const c of contours) {
      const lines = extractRings(c.line);
      for (const ln of lines) {
        if (ln.length < 2) continue;
        const pts3 = this._lineTo3D(ln, 0.55, 40);
        const geom = new THREE.BufferGeometry().setFromPoints(pts3);
        this.layers.contours.add(new THREE.Line(geom, c.index ? idxMat : minorMat));
      }
    }
  }

  _buildDrainageStreams() {
    this._flowTracks = [];
    const streamMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85 });

    for (const d of (this.data.drainage || [])) {
      const lines = extractRings(d);
      for (const ln of lines) {
        if (ln.length < 2) continue;
        const pts3 = this._lineTo3D(ln, 0.7, 24);
        if (pts3.length < 2) continue;
        // Ensure track runs downhill (high Y -> low Y) so animated water flows naturally downhill!
        if (pts3[0].y < pts3[pts3.length - 1].y) pts3.reverse();
        const curve = new THREE.CatmullRomCurve3(pts3, false, 'centripetal', 0.2);
        const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.min(120, pts3.length * 2), 1.1, 5, false), streamMat);
        this.layers.drainage.add(tube);
        this._flowTracks.push(curve);
      }
    }

    // Animated water droplets streaming along all NHD drainage channels
    if (this._flowTracks.length > 0) {
      const perTrack = 14;
      const total = this._flowTracks.length * perTrack;
      const dropGeom = new THREE.SphereGeometry(1.45, 7, 7);
      const dropMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc });
      this._flowMesh = new THREE.InstancedMesh(dropGeom, dropMat, total);
      this._flowMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.layers.drainage.add(this._flowMesh);
    }
  }

  // Helper: build draped filled polygon mesh on top of 3D terrain using triangulated ShapeGeometry
  _buildDrapedPolygons(rings, colorHex, opacity, liftM, targetGroup) {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const edgeMat = new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity: Math.min(1, opacity + 0.35) });

    for (const ring of rings) {
      if (!ring || ring.length < 3) continue;
      // Outline
      const closed = [...ring, ring[0]];
      const linePts = this._lineTo3D(closed, liftM + 0.2, 45);
      targetGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(linePts), edgeMat));

      // Filled surface using world X/Z shape
      const shape = new THREE.Shape();
      ring.forEach((pt, idx) => {
        const w = this.ftToWorld(pt[0], pt[1]);
        if (idx === 0) shape.moveTo(w.x, -w.z);
        else shape.lineTo(w.x, -w.z);
      });
      try {
        const sg = new THREE.ShapeGeometry(shape);
        sg.rotateX(-Math.PI / 2);
        const pos = sg.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const wx = pos.getX(i);
          const wz = pos.getZ(i);
          pos.setY(i, this.sampleWorldY(wx, wz) + liftM);
        }
        pos.needsUpdate = true;
        targetGroup.add(new THREE.Mesh(sg, mat));
      } catch (_) { /* skip degenerate sliver */ }
    }
  }

  _buildConstraintOverlays() {
    this._buildDrapedPolygons(this._rings.wetSoil, 0x06b6d4, 0.32, 0.8, this.layers.constraints);
    this._buildDrapedPolygons(this._rings.steep, 0xf97316, 0.28, 0.9, this.layers.constraints);
    this._buildDrapedPolygons(this._rings.drainBuffer, 0x3b82f6, 0.22, 0.75, this.layers.constraints);
    this._buildDrapedPolygons(this._rings.septicBuffer, 0xeab308, 0.28, 0.95, this.layers.constraints);
  }

  _buildSuitabilityZones() {
    const zoneStyles = {
      habitable:      { color: 0x22c55e, opacity: 0.22 },
      crop_field:     { color: 0xa855f7, opacity: 0.24 },
      farm_structure: { color: 0xf59e0b, opacity: 0.22 },
      wetland_edu:    { color: 0x0ea5e9, opacity: 0.26 },
      parking_drive:  { color: 0x94a3b8, opacity: 0.20 }
    };
    const zones = this.data.zones || {};
    for (const [key, style] of Object.entries(zoneStyles)) {
      const zObj = zones[key];
      if (!zObj?.polys) continue;
      const rings = extractRings(zObj.polys);
      this._buildDrapedPolygons(rings, style.color, style.opacity, 0.7, this.layers.suitability);
    }
  }

  _extrudeStructureFootprint(ring, wallHeightM, wallColor, roofColor, label) {
    if (!ring || ring.length < 3) return;
    // Compute oriented bounding box centroid & primary edge angle from survey polygon
    const pts = ring.slice(0, ring.length > 3 && ring[0][0] === ring[ring.length - 1][0] ? -1 : ring.length);
    const wPts = pts.map(p => this.ftToWorld(p[0], p[1]));
    const cx = wPts.reduce((s, p) => s + p.x, 0) / wPts.length;
    const cz = wPts.reduce((s, p) => s + p.z, 0) / wPts.length;
    const baseY = this.sampleWorldY(cx, cz);

    // Primary edge vector for orientation
    let maxLen = 0, ang = 0;
    for (let i = 0; i < wPts.length; i++) {
      const a = wPts[i], b = wPts[(i + 1) % wPts.length];
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      if (len > maxLen) { maxLen = len; ang = Math.atan2(b.z - a.z, b.x - a.x); }
    }
    // Project onto local axes to get exact width & length
    const cos = Math.cos(-ang), sin = Math.sin(-ang);
    let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
    for (const p of wPts) {
      const dx = p.x - cx, dz = p.z - cz;
      const u = dx * cos - dz * sin;
      const v = dx * sin + dz * cos;
      if (u < minU) minU = u; if (u > maxU) maxU = u;
      if (v < minV) minV = v; if (v > maxV) maxV = v;
    }
    const lenM = Math.max(4, maxU - minU);
    const widM = Math.max(3, maxV - minV);

    const g = new THREE.Group();
    g.name = label;
    g.position.set(cx, baseY, cz);
    g.rotation.y = -ang;

    const wall = new THREE.Mesh(
      new THREE.BoxGeometry(lenM, wallHeightM, widM),
      new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.85 })
    );
    wall.position.y = wallHeightM * 0.5 - 0.5;
    wall.castShadow = true;
    wall.receiveShadow = true;
    g.add(wall);

    // Gable pitched roof
    const roofH = Math.min(3.4, widM * 0.28);
    const roofShape = new THREE.Shape();
    roofShape.moveTo(-widM * 0.54, 0);
    roofShape.lineTo(0, roofH);
    roofShape.lineTo(widM * 0.54, 0);
    roofShape.closePath();
    const roofGeom = new THREE.ExtrudeGeometry(roofShape, { depth: lenM + 0.8, bevelEnabled: false });
    roofGeom.center();
    roofGeom.rotateY(Math.PI / 2);
    const roof = new THREE.Mesh(
      roofGeom,
      new THREE.MeshStandardMaterial({ color: roofColor, roughness: 0.65, metalness: 0.2 })
    );
    roof.position.y = wallHeightM + roofH * 0.5 - 0.5;
    roof.castShadow = true;
    g.add(roof);

    this.layers.existing.add(g);
  }

  _buildExistingContext() {
    const hs = this.data.homestead || {};
    extractRings(hs.home).forEach((r, i) => this._extrudeStructureFootprint(r, 4.2, 0xd6cfc2, 0x475569, `existing_home_${i}`));
    // Existing weathered red-roof agricultural barn ("tunnel" footprint in survey)
    extractRings(hs.tunnel).forEach((r, i) => this._extrudeStructureFootprint(r, 4.8, 0x8a6d52, 0x8b3a2b, `existing_barn_${i}`));
    extractRings(hs.sheds).forEach((r, i) => this._extrudeStructureFootprint(r, 3.0, 0x7c7063, 0x64748b, `existing_shed_${i}`));

    // Halifax Rd & existing gravel drive lines
    const roadMat = new THREE.MeshBasicMaterial({ color: 0xd4c8ae, transparent: true, opacity: 0.72 });
    for (const r of (this.data.roads || [])) {
      const lines = extractRings(r);
      for (const ln of lines) {
        if (ln.length < 2) continue;
        const pts3 = this._lineTo3D(ln, 0.45, 35);
        if (pts3.length < 2) continue;
        const curve = new THREE.CatmullRomCurve3(pts3);
        const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.min(90, pts3.length * 2), 2.2, 5, false), roadMat);
        this.layers.existing.add(tube);
      }
    }
  }

  _buildPiedmontForest() {
    // Scatter realistic instanced Virginia Piedmont pines & hardwoods ONLY inside retained tree & pine stands
    // (leaves the post-2017 harvested cutover clearing & barn yard wide open for designing!)
    const forestRings = [...extractRings(this.data.vegetation?.trees), ...this._rings.pines];
    if (!forestRings.length) return;

    const c = this.data.cropFt;
    const spots = [];
    // Deterministic seeded PRNG for consistent clean canopy layout
    let seed = 8433;
    const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

    const stepFt = 54;
    for (let yFt = c.y0 + 25; yFt < c.y1 - 25; yFt += stepFt) {
      for (let xFt = c.x0 + 25; xFt < c.x1 - 25; xFt += stepFt) {
        const jx = xFt + (rand() - 0.5) * 34;
        const jy = yFt + (rand() - 0.5) * 34;
        const inForest = forestRings.some(r => pointInRing(jx, jy, r));
        if (!inForest) continue;
        const w = this.ftToWorld(jx, jy);
        const y = this.sampleWorldY(w.x, w.z);
        const isPine = this._rings.pines.some(r => pointInRing(jx, jy, r));
        spots.push({ x: w.x, y, z: w.z, scale: 0.78 + rand() * 0.55, isPine, tint: rand() });
      }
    }
    if (!spots.length) return;

    const trunkGeom = new THREE.CylinderGeometry(0.45, 0.75, 7.5, 6);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x543c2c, roughness: 0.95 });
    const trunkMesh = new THREE.InstancedMesh(trunkGeom, trunkMat, spots.length);

    const pineSpots = spots.filter(s => s.isPine);
    const hwSpots = spots.filter(s => !s.isPine);

    const dummy = new THREE.Object3D();
    spots.forEach((s, idx) => {
      dummy.position.set(s.x, s.y + 3.4 * s.scale, s.z);
      dummy.scale.set(s.scale, s.scale, s.scale);
      dummy.rotation.set(0, s.tint * Math.PI * 2, 0);
      dummy.updateMatrix();
      trunkMesh.setMatrixAt(idx, dummy.matrix);
    });
    trunkMesh.castShadow = true;
    this.layers.forest.add(trunkMesh);

    if (pineSpots.length) {
      const pGeom = new THREE.ConeGeometry(4.4, 14.5, 7);
      const pMat = new THREE.MeshStandardMaterial({ color: 0x264d32, roughness: 0.88 });
      const pMesh = new THREE.InstancedMesh(pGeom, pMat, pineSpots.length);
      const col = new THREE.Color();
      pineSpots.forEach((s, i) => {
        dummy.position.set(s.x, s.y + 10.5 * s.scale, s.z);
        dummy.scale.set(s.scale, s.scale * 1.1, s.scale);
        dummy.rotation.set(0, s.tint * 6.28, 0);
        dummy.updateMatrix();
        pMesh.setMatrixAt(i, dummy.matrix);
        col.setHSL(0.37 + (s.tint - 0.5) * 0.04, 0.38, 0.21 + s.tint * 0.06);
        pMesh.setColorAt(i, col);
      });
      pMesh.castShadow = true;
      pMesh.receiveShadow = true;
      this.layers.forest.add(pMesh);
    }

    if (hwSpots.length) {
      const hGeom = new THREE.IcosahedronGeometry(5.2, 1);
      const hMat = new THREE.MeshStandardMaterial({ color: 0x3f6b36, roughness: 0.86 });
      const hMesh = new THREE.InstancedMesh(hGeom, hMat, hwSpots.length);
      const col = new THREE.Color();
      hwSpots.forEach((s, i) => {
        dummy.position.set(s.x, s.y + 9.2 * s.scale, s.z);
        dummy.scale.set(s.scale * 1.05, s.scale * 0.82, s.scale * 1.05);
        dummy.rotation.set(0, s.tint * 6.28, 0);
        dummy.updateMatrix();
        hMesh.setMatrixAt(i, dummy.matrix);
        col.setHSL(0.28 + (s.tint - 0.5) * 0.06, 0.40, 0.27 + s.tint * 0.09);
        hMesh.setColorAt(i, col);
      });
      hMesh.castShadow = true;
      hMesh.receiveShadow = true;
      this.layers.forest.add(hMesh);
    }
  }

  setLayerVisible(name, visible) {
    if (this.layers[name]) this.layers[name].visible = Boolean(visible);
  }

  // Validate any 3D world placement (wx, wz) against the 66.1-acre parcel & real GIS constraints
  validatePlacement(wx, wz, ruleKey = 'farm_structure') {
    const { xFt, yFt } = this.worldToFt(wx, wz);
    const elevFt = Math.round(this.sampleElevationFt(xFt, yFt));
    const insideParcel = this._rings.parcel.some(r => pointInRing(xFt, yFt, r));
    const warnings = [];

    if (!insideParcel) warnings.push('Outside 66.1-acre property line');

    const inWet = this._rings.wetSoil.some(r => pointInRing(xFt, yFt, r));
    const inSteep = this._rings.steep.some(r => pointInRing(xFt, yFt, r));
    const inDrain = this._rings.drainBuffer.some(r => pointInRing(xFt, yFt, r));
    const inSeptic = this._rings.septicBuffer.some(r => pointInRing(xFt, yFt, r));
    const inSetback = this._rings.setbacks.some(r => pointInRing(xFt, yFt, r));

    if (ruleKey === 'wetland_edu') {
      if (!inWet && !inDrain && elevFt > 286) warnings.push('Best sited near lower wetland / drainage corridor');
    } else {
      if (inWet) warnings.push('Overlaps wet/hydric bottomland soil');
      if (inSteep && (ruleKey === 'habitable' || ruleKey === 'farm_structure')) warnings.push('Slope >15% — heavy grading needed');
      if (inDrain && ruleKey !== 'open_space') warnings.push('Inside NHD stream/drainage buffer');
      if (inSeptic && (ruleKey === 'habitable' || ruleKey === 'crop_field')) warnings.push('Overlaps septic/well protection buffer');
      if (inSetback && (ruleKey === 'habitable' || ruleKey === 'farm_structure')) warnings.push('Inside perimeter property setback');
    }

    return {
      insideParcel,
      elevFt,
      xFt: Math.round(xFt),
      yFt: Math.round(yFt),
      warnings,
      status: !insideParcel ? 'error' : warnings.length ? 'warn' : 'ok'
    };
  }

  // Return focal 3D world centers of key estate landmarks
  getLandmarks() {
    const barnRings = extractRings(this.data.homestead?.tunnel);
    const homeRings = extractRings(this.data.homestead?.home);
    const centerOf = (rings, fallbackFt) => {
      const r = rings[0];
      if (!r || !r.length) return this.ftToWorld(fallbackFt[0], fallbackFt[1]);
      const fx = r.reduce((s, p) => s + p[0], 0) / r.length;
      const fy = r.reduce((s, p) => s + p[1], 0) / r.length;
      return this.ftToWorld(fx, fy);
    };
    const barn = centerOf(barnRings, [1635, 2098]);
    const home = centerOf(homeRings, [1558, 1948]);
    const northRidge = this.ftToWorld(1080, 1080);
    const halifaxEntry = this.ftToWorld(1820, 1460);
    const southWetland = this.ftToWorld(1420, 3150);
    const estateCenter = this.ftToWorld(1260, 1850);
    return {
      estateCenter: new THREE.Vector3(estateCenter.x, this.sampleWorldY(estateCenter.x, estateCenter.z), estateCenter.z),
      barn: new THREE.Vector3(barn.x, this.sampleWorldY(barn.x, barn.z), barn.z),
      home: new THREE.Vector3(home.x, this.sampleWorldY(home.x, home.z), home.z),
      northRidge: new THREE.Vector3(northRidge.x, this.sampleWorldY(northRidge.x, northRidge.z), northRidge.z),
      halifaxEntry: new THREE.Vector3(halifaxEntry.x, this.sampleWorldY(halifaxEntry.x, halifaxEntry.z), halifaxEntry.z),
      southWetland: new THREE.Vector3(southWetland.x, this.sampleWorldY(southWetland.x, southWetland.z), southWetland.z)
    };
  }

  update(dt) {
    if (!this._flowMesh || !this.layers.drainage.visible || !this._flowTracks.length) return;
    this._flowClock = (this._flowClock + dt * 0.14) % 1;
    const perTrack = 14;
    const dummy = new THREE.Object3D();
    let idx = 0;
    for (const curve of this._flowTracks) {
      for (let i = 0; i < perTrack; i++) {
        const t = (this._flowClock + i / perTrack) % 1;
        const p = curve.getPointAt(t);
        dummy.position.set(p.x, p.y + 0.85, p.z);
        const s = 0.7 + 0.4 * Math.sin(t * Math.PI);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        this._flowMesh.setMatrixAt(idx++, dummy.matrix);
      }
    }
    this._flowMesh.instanceMatrix.needsUpdate = true;
  }
}

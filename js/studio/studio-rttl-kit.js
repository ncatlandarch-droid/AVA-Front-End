// js/studio/studio-rttl-kit.js
// Full-scale 3D Estate Program Kit for ReThinking The Leaf (66.1 acres)
// Click-to-place 3D high tunnels, contoured lavender blocks, FSC timber A-frame cabins,
// barn farm store pavilion, agroforestry orchards, elevated wetland boardwalks,
// rainwater cisterns, solar microgrid, pollinator meadows, and gathering amphitheater
// with live parcel/GIS suitability checks, RS Means costing, and 1-click 66-acre presets.

import * as THREE from 'three';

const FT_TO_M = 0.3048;

export const RTTL_CATALOG = [
  {
    id: 'high-tunnel',
    label: 'High Tunnel (30x72 ft)',
    shortLabel: 'High Tunnel',
    rule: 'farm_structure',
    cost: 30240,
    sitesPts: 5,
    footprintSF: 2160,
    desc: 'NRCS EQIP gothic-arch galvanized bow greenhouse with UV poly cover'
  },
  {
    id: 'lavender-field',
    label: 'Lavender Block (80x120 ft)',
    shortLabel: 'Lavender Field',
    rule: 'crop_field',
    cost: 33600,
    sitesPts: 8,
    footprintSF: 9600,
    desc: 'Contoured rows of fragrant purple lavender with drip irrigation'
  },
  {
    id: 'a-frame-cabin',
    label: 'A-Frame Cabin (24x32 ft)',
    shortLabel: 'A-Frame Cabin',
    rule: 'habitable',
    cost: 42000,
    sitesPts: 6,
    footprintSF: 768,
    desc: 'Elevated FSC timber agrotherapy cabin on helical piers with cedar deck'
  },
  {
    id: 'farm-store',
    label: 'Farm Store & Pavilion',
    shortLabel: 'Farm Store',
    rule: 'farm_structure',
    cost: 85000,
    sitesPts: 9,
    footprintSF: 2700,
    desc: 'Adaptive timber market pavilion & community farm store hub'
  },
  {
    id: 'orchard-grove',
    label: 'Food Forest / Orchard',
    shortLabel: 'Orchard Grove',
    rule: 'crop_field',
    cost: 12400,
    sitesPts: 8,
    footprintSF: 9900,
    desc: 'Native pecan, pawpaw, persimmon & pollinator guild rows'
  },
  {
    id: 'wetland-boardwalk',
    label: 'Wetland Boardwalk (120 ft)',
    shortLabel: 'Boardwalk',
    rule: 'wetland_edu',
    cost: 54000,
    sitesPts: 10,
    footprintSF: 1200,
    desc: 'Elevated FSC cedar education boardwalk over bottomland wetlands'
  },
  {
    id: 'pollinator-meadow',
    label: 'Pollinator Meadow (90x90 ft)',
    shortLabel: 'Pollinator Meadow',
    rule: 'open_space',
    cost: 18000,
    sitesPts: 7,
    footprintSF: 8100,
    desc: 'Native Piedmont wildflower, milkweed & monarch habitat drift'
  },
  {
    id: 'cistern-pad',
    label: 'Rainwater Cistern Battery',
    shortLabel: 'Rain Cisterns',
    rule: 'farm_structure',
    cost: 8500,
    sitesPts: 6,
    footprintSF: 400,
    desc: 'Agricultural roof-catchment galvanized rainwater harvesting tanks'
  },
  {
    id: 'solar-array',
    label: 'Agrivoltaic Solar Canopy',
    shortLabel: 'Solar Microgrid',
    rule: 'farm_structure',
    cost: 48000,
    sitesPts: 8,
    footprintSF: 2400,
    desc: 'Elevated photovoltaic shade structure powering cold storage & drip pumps'
  },
  {
    id: 'amphitheater',
    label: 'Hillside Amphitheater',
    shortLabel: 'Amphitheater',
    rule: 'open_space',
    cost: 65000,
    sitesPts: 8,
    footprintSF: 3600,
    desc: 'Stone-and-timber outdoor classroom & community gathering bowl'
  }
];

function buildKitMesh(typeId) {
  const g = new THREE.Group();

  if (typeId === 'high-tunnel') {
    const w = 30 * FT_TO_M;  // 9.14 m
    const l = 72 * FT_TO_M;  // 21.95 m
    const h = 4.2;
    // Gravel pad
    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(w + 1.6, 0.3, l + 1.6),
      new THREE.MeshStandardMaterial({ color: 0xc2bcb0, roughness: 0.95 })
    );
    pad.position.y = 0.15;
    g.add(pad);
    // Translucent gothic polycarbonate arch
    const archGeom = new THREE.CylinderGeometry(w * 0.5, w * 0.5, l, 18, 1, false, 0, Math.PI);
    archGeom.rotateZ(Math.PI / 2);
    archGeom.rotateY(Math.PI / 2);
    const archMat = new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.32,
      metalness: 0.08,
      transparent: true,
      opacity: 0.86
    });
    const arch = new THREE.Mesh(archGeom, archMat);
    arch.scale.set(1, h / (w * 0.5), 1);
    arch.position.y = 0.35;
    arch.castShadow = true;
    arch.receiveShadow = true;
    g.add(arch);
    // Galvanized steel bow ribs
    const ribMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.6, roughness: 0.35 });
    for (let z = -l * 0.45; z <= l * 0.46; z += l / 6) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(w * 0.505, 0.09, 6, 18, Math.PI), ribMat);
      rib.scale.set(1, h / (w * 0.5), 1);
      rib.position.set(0, 0.35, z);
      g.add(rib);
    }
  } else if (typeId === 'lavender-field') {
    const w = 80 * FT_TO_M;  // 24.4 m
    const l = 120 * FT_TO_M; // 36.6 m
    const soil = new THREE.Mesh(
      new THREE.BoxGeometry(w, 0.25, l),
      new THREE.MeshStandardMaterial({ color: 0x6b533b, roughness: 0.96 })
    );
    soil.position.y = 0.12;
    soil.receiveShadow = true;
    g.add(soil);
    const rowMat = new THREE.MeshStandardMaterial({ color: 0x7e4eb8, roughness: 0.85 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x5c7a56, roughness: 0.9 });
    const rows = 9;
    for (let i = 0; i < rows; i++) {
      const x = -w * 0.44 + (i / (rows - 1)) * (w * 0.88);
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.65, l * 0.92), leafMat);
      base.position.set(x, 0.55, 0);
      g.add(base);
      const bloom = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.45, l * 0.9), rowMat);
      bloom.position.set(x, 1.0, 0);
      bloom.castShadow = true;
      g.add(bloom);
    }
  } else if (typeId === 'a-frame-cabin') {
    const w = 24 * FT_TO_M; // 7.3 m
    const l = 32 * FT_TO_M; // 9.75 m
    // Elevated cedar deck on piers
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(w + 2.2, 0.4, l + 3.0),
      new THREE.MeshStandardMaterial({ color: 0x9c6b43, roughness: 0.82 })
    );
    deck.position.y = 1.1;
    deck.castShadow = true;
    g.add(deck);
    // Steep A-frame roof prism
    const sh = new THREE.Shape();
    sh.moveTo(-w * 0.52, 0);
    sh.lineTo(0, 6.8);
    sh.lineTo(w * 0.52, 0);
    sh.closePath();
    const aGeom = new THREE.ExtrudeGeometry(sh, { depth: l, bevelEnabled: false });
    aGeom.center();
    const roof = new THREE.Mesh(
      aGeom,
      new THREE.MeshStandardMaterial({ color: 0x3b342e, roughness: 0.72, metalness: 0.15 })
    );
    roof.position.set(0, 4.6, -0.5);
    roof.castShadow = true;
    g.add(roof);
    // Warm glazed front gable window
    const win = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.55, 4.2, 0.2),
      new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 0.28, roughness: 0.2 })
    );
    win.position.set(0, 3.4, l * 0.5 - 0.35);
    g.add(win);
  } else if (typeId === 'farm-store') {
    const w = 45 * FT_TO_M;
    const l = 60 * FT_TO_M;
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(w + 4.5, 0.45, l + 4.5),
      new THREE.MeshStandardMaterial({ color: 0x8f6742, roughness: 0.85 })
    );
    deck.position.y = 0.25;
    g.add(deck);
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(w, 4.8, l * 0.72),
      new THREE.MeshStandardMaterial({ color: 0xa16207, roughness: 0.82 })
    );
    body.position.set(0, 2.7, -l * 0.12);
    body.castShadow = true;
    g.add(body);
    // Standing-seam gabled roof
    const rsh = new THREE.Shape();
    rsh.moveTo(-w * 0.58, 0);
    rsh.lineTo(0, 3.6);
    rsh.lineTo(w * 0.58, 0);
    rsh.closePath();
    const rGeom = new THREE.ExtrudeGeometry(rsh, { depth: l + 2.5, bevelEnabled: false });
    rGeom.center();
    const roof = new THREE.Mesh(
      rGeom,
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.48, metalness: 0.38 })
    );
    roof.position.set(0, 6.8, 0);
    roof.castShadow = true;
    g.add(roof);
  } else if (typeId === 'orchard-grove') {
    const w = 90 * FT_TO_M;
    const l = 110 * FT_TO_M;
    const turf = new THREE.Mesh(
      new THREE.BoxGeometry(w, 0.2, l),
      new THREE.MeshStandardMaterial({ color: 0x5c803b, roughness: 0.94 })
    );
    turf.position.y = 0.1;
    g.add(turf);
    const trMat = new THREE.MeshStandardMaterial({ color: 0x5c4028, roughness: 0.92 });
    const crMat = new THREE.MeshStandardMaterial({ color: 0x4d8a3c, roughness: 0.82 });
    for (let ix = -1; ix <= 1; ix++) {
      for (let iz = -1.5; iz <= 1.5; iz += 1) {
        const tx = ix * (w * 0.31);
        const tz = iz * (l * 0.24);
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 3.2, 6), trMat);
        trunk.position.set(tx, 1.6, tz);
        g.add(trunk);
        const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(3.3, 1), crMat);
        crown.position.set(tx, 4.6, tz);
        crown.scale.set(1.05, 0.85, 1.05);
        crown.castShadow = true;
        g.add(crown);
      }
    }
  } else if (typeId === 'wetland-boardwalk') {
    const w = 10 * FT_TO_M;  // 3.05 m
    const l = 120 * FT_TO_M; // 36.6 m
    const wood = new THREE.MeshStandardMaterial({ color: 0xb07d4f, roughness: 0.82 });
    const postMat = new THREE.MeshStandardMaterial({ color: 0x6b4c30, roughness: 0.9 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(w, 0.35, l), wood);
    deck.position.y = 1.65;
    deck.castShadow = true;
    g.add(deck);
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, l), wood);
      rail.position.set(side * (w * 0.46), 2.75, 0);
      g.add(rail);
    }
    for (let z = -l * 0.46; z <= l * 0.47; z += 5.2) {
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 3.6, 6), postMat);
        post.position.set(side * (w * 0.45), 1.0, z);
        g.add(post);
      }
    }
  } else if (typeId === 'pollinator-meadow') {
    const w = 90 * FT_TO_M;
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(w * 0.5, w * 0.52, 0.45, 24),
      new THREE.MeshStandardMaterial({ color: 0x6f9642, roughness: 0.94 })
    );
    base.position.y = 0.22;
    g.add(base);
    const colors = [0xfacc15, 0xe879f9, 0xf97316, 0xffffff];
    for (let i = 0; i < 26; i++) {
      const a = (i * 2.39996);
      const r = Math.sqrt(i / 26) * (w * 0.44);
      const tuft = new THREE.Mesh(
        new THREE.DodecahedronGeometry(1.15, 0),
        new THREE.MeshStandardMaterial({ color: colors[i % colors.length], roughness: 0.85 })
      );
      tuft.position.set(Math.cos(a) * r, 0.8, Math.sin(a) * r);
      tuft.scale.set(1.3, 0.6, 1.3);
      g.add(tuft);
    }
  } else if (typeId === 'cistern-pad') {
    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(10.5, 0.35, 5.2),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.9 })
    );
    pad.position.y = 0.18;
    g.add(pad);
    const tankMat = new THREE.MeshStandardMaterial({ color: 0x2f6b57, roughness: 0.45, metalness: 0.35 });
    for (const x of [-3.1, 0, 3.1]) {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.35, 3.4, 14), tankMat);
      tank.position.set(x, 2.0, 0);
      tank.castShadow = true;
      g.add(tank);
    }
  } else if (typeId === 'solar-array') {
    const w = 40 * FT_TO_M;
    const l = 60 * FT_TO_M;
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(w, 0.25, l),
      new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.25, metalness: 0.65 })
    );
    panel.position.y = 4.2;
    panel.rotation.x = 0.22;
    panel.castShadow = true;
    g.add(panel);
    const colMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.55, roughness: 0.4 });
    for (const sx of [-w * 0.36, w * 0.36]) {
      for (const sz of [-l * 0.35, 0, l * 0.35]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 4.4, 8), colMat);
        col.position.set(sx, 2.1, sz);
        g.add(col);
      }
    }
  } else if (typeId === 'amphitheater') {
    const stone = new THREE.MeshStandardMaterial({ color: 0x9c9588, roughness: 0.88 });
    const stage = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 5.8, 0.7, 20), new THREE.MeshStandardMaterial({ color: 0x8f6742, roughness: 0.85 }));
    stage.position.y = 0.35;
    g.add(stage);
    for (let ring = 0; ring < 3; ring++) {
      const r = 8.2 + ring * 2.8;
      const tier = new THREE.Mesh(
        new THREE.TorusGeometry(r, 0.75, 6, 20, Math.PI * 1.1),
        stone
      );
      tier.rotation.x = Math.PI / 2;
      tier.rotation.z = -Math.PI * 0.05;
      tier.position.y = 0.65 + ring * 0.7;
      tier.castShadow = true;
      g.add(tier);
    }
  }

  return g;
}

export class RttlEstateKit {
  constructor(scene, terrainSystem, onChange) {
    this.scene = scene;
    this.terrain = terrainSystem;
    this.onChange = onChange;

    this.group = new THREE.Group();
    this.group.name = 'rttl_placed_kit';
    this.scene.add(this.group);

    this.placed = []; // { uid, typeId, spec, mesh, x, z, rotY, validation }
    this.selectedUid = null;
    this._seq = 1;
    this._ringMesh = null;
  }

  getSpec(typeId) {
    return RTTL_CATALOG.find(c => c.id === typeId) || null;
  }

  placeAtWorld(typeId, wx, wz, rotY = 0) {
    const spec = this.getSpec(typeId);
    if (!spec) return null;
    const mesh = buildKitMesh(typeId);
    const y = this.terrain.sampleWorldY(wx, wz);
    const uid = `rttl_item_${this._seq++}`;
    mesh.position.set(wx, y, wz);
    mesh.rotation.y = rotY;
    mesh.userData = { uid, typeId, label: spec.label };
    mesh.traverse(obj => { obj.userData.rttlUid = uid; });

    const validation = this.terrain.validatePlacement(wx, wz, spec.rule);
    this.group.add(mesh);

    const rec = { uid, typeId, spec, mesh, x: wx, z: wz, rotY, validation };
    this.placed.push(rec);
    this.select(uid);
    this.onChange?.(rec, 'place');
    return rec;
  }

  placeAtFt(typeId, xFt, yFt, rotDeg = 0) {
    const w = this.terrain.ftToWorld(xFt, yFt);
    return this.placeAtWorld(typeId, w.x, w.z, (rotDeg * Math.PI) / 180);
  }

  select(uid) {
    this.selectedUid = uid;
    if (this._ringMesh) {
      this.scene.remove(this._ringMesh);
      this._ringMesh.geometry?.dispose?.();
      this._ringMesh.material?.dispose?.();
      this._ringMesh = null;
    }
    const rec = this.placed.find(p => p.uid === uid);
    if (!rec) return null;
    const radius = Math.max(8, Math.sqrt(rec.spec.footprintSF * FT_TO_M * FT_TO_M) * 0.68);
    const ringColor = rec.validation.status === 'error' ? 0xef4444
      : rec.validation.status === 'warn' ? 0xf59e0b
      : 0x22c55e;
    this._ringMesh = new THREE.Mesh(
      new THREE.RingGeometry(radius * 0.92, radius, 36),
      new THREE.MeshBasicMaterial({ color: ringColor, side: THREE.DoubleSide, transparent: true, opacity: 0.88 })
    );
    this._ringMesh.rotation.x = -Math.PI / 2;
    this._ringMesh.position.set(rec.x, this.terrain.sampleWorldY(rec.x, rec.z) + 1.1, rec.z);
    this.scene.add(this._ringMesh);
    return rec;
  }

  rotateSelected(deltaDeg) {
    const rec = this.placed.find(p => p.uid === this.selectedUid);
    if (!rec) return;
    rec.rotY += (deltaDeg * Math.PI) / 180;
    rec.mesh.rotation.y = rec.rotY;
    this.onChange?.(rec, 'rotate');
  }

  deleteSelected() {
    if (!this.selectedUid) return false;
    const idx = this.placed.findIndex(p => p.uid === this.selectedUid);
    if (idx < 0) return false;
    const [rec] = this.placed.splice(idx, 1);
    this.group.remove(rec.mesh);
    this.select(null);
    this.onChange?.(rec, 'delete');
    return true;
  }

  clearAll() {
    this.placed.forEach(rec => this.group.remove(rec.mesh));
    this.placed = [];
    this.select(null);
    this.onChange?.(null, 'clear');
  }

  regroundAll() {
    for (const rec of this.placed) {
      rec.mesh.position.y = this.terrain.sampleWorldY(rec.x, rec.z);
    }
    if (this.selectedUid) this.select(this.selectedUid);
  }

  loadPreset(presetKey) {
    this.clearAll();
    if (presetKey === 'working-farm') {
      // Phase 1 Working Farm + Upland Lavender Ridge (inside exact Parcel 84-33!)
      this.placeAtFt('farm-store', 1550, 2115, 12);
      this.placeAtFt('high-tunnel', 1420, 2060, 12);
      this.placeAtFt('high-tunnel', 1420, 2135, 12);
      this.placeAtFt('high-tunnel', 1420, 2210, 12);
      this.placeAtFt('high-tunnel', 1420, 2285, 12);
      this.placeAtFt('cistern-pad', 1645, 2045, 12);
      this.placeAtFt('lavender-field', 1050, 1080, -18);
      this.placeAtFt('lavender-field', 1175, 1140, -18);
      this.placeAtFt('lavender-field', 960, 1260, -18);
      this.placeAtFt('orchard-grove', 1310, 1680, 0);
      this.placeAtFt('pollinator-meadow', 1190, 2410, 0);
    } else if (presetKey === 'agrotherapy') {
      // Agrotherapy Retreat, Restored Barn Store, Cabins & Southern Wetland Boardwalk
      this.placeAtFt('farm-store', 1560, 2110, 12);
      this.placeAtFt('amphitheater', 1400, 2240, -35);
      this.placeAtFt('a-frame-cabin', 1190, 2560, 20);
      this.placeAtFt('a-frame-cabin', 1295, 2650, 10);
      this.placeAtFt('a-frame-cabin', 1420, 2720, -15);
      this.placeAtFt('a-frame-cabin', 1560, 2680, -35);
      this.placeAtFt('wetland-boardwalk', 1350, 3140, 68);
      this.placeAtFt('wetland-boardwalk', 1495, 3180, 52);
      this.placeAtFt('pollinator-meadow', 1150, 1220, 0);
      this.placeAtFt('lavender-field', 1030, 1100, -18);
      this.placeAtFt('orchard-grove', 1310, 1740, 0);
    } else if (presetKey === 'full-masterplan') {
      // Complete 66.1-Acre 10-Zone Master Plan spanning North Halifax Ridge -> Barn Hub -> South Wetland Creek
      this.placeAtFt('lavender-field', 1030, 1060, -18);
      this.placeAtFt('lavender-field', 1155, 1125, -18);
      this.placeAtFt('pollinator-meadow', 920, 1340, 0);
      this.placeAtFt('orchard-grove', 1260, 1590, 0);
      this.placeAtFt('solar-array', 1620, 1750, 15);
      this.placeAtFt('farm-store', 1560, 2115, 12);
      this.placeAtFt('cistern-pad', 1650, 2045, 12);
      this.placeAtFt('high-tunnel', 1410, 2070, 12);
      this.placeAtFt('high-tunnel', 1410, 2150, 12);
      this.placeAtFt('amphitheater', 1370, 2320, -25);
      this.placeAtFt('a-frame-cabin', 1195, 2570, 22);
      this.placeAtFt('a-frame-cabin', 1310, 2670, 8);
      this.placeAtFt('a-frame-cabin', 1440, 2740, -18);
      this.placeAtFt('wetland-boardwalk', 1365, 3145, 65);
      this.placeAtFt('wetland-boardwalk', 1510, 3180, 50);
    }
    this.select(null);
  }

  getMetrics() {
    const counts = {};
    let directCost = 0;
    let totalSF = 0;
    let sitesBonus = 0;
    let warningsCount = 0;
    const seenTypes = new Set();

    for (const p of this.placed) {
      counts[p.typeId] = (counts[p.typeId] || 0) + 1;
      directCost += p.spec.cost;
      totalSF += p.spec.footprintSF;
      if (p.validation.status !== 'ok') warningsCount++;
      // Diminishing SITES v2 credit per duplicate item type
      const firstHit = !seenTypes.has(p.typeId);
      seenTypes.add(p.typeId);
      sitesBonus += firstHit ? p.spec.sitesPts : Math.ceil(p.spec.sitesPts * 0.25);
    }

    // Add 10% mobilization + 25% soft costs when items are placed
    const grandTotal = directCost > 0 ? Math.round(directCost * 1.10 * 1.25) : 0;
    const sitesScore = Math.min(188, 84 + sitesBonus - (warningsCount * 4));
    const tier = sitesScore >= 135 ? 'Platinum'
      : sitesScore >= 100 ? 'Gold'
      : sitesScore >= 85 ? 'Silver'
      : 'Certified';

    return {
      count: this.placed.length,
      counts,
      activeAcres: (totalSF / 43560).toFixed(2),
      grandTotal,
      sitesScore: Math.max(40, sitesScore),
      tier,
      warningsCount
    };
  }

  getSceneSummary() {
    if (!this.placed.length) return 'Existing 66.1-acre estate terrain, weathered red-roof barn, homestead, gravel drive, and mature Piedmont pine/hardwood forest.';
    const m = this.getMetrics();
    const parts = Object.entries(m.counts).map(([id, n]) => {
      const s = this.getSpec(id);
      return `${n}x ${s?.shortLabel || id}`;
    });
    return `66.1-acre ReThinking The Leaf estate (Parcel 84-33, 240 Halifax Rd, Lawrenceville, VA) with modeled program: ${parts.join(', ')}. Active developed area: ${m.activeAcres} acres, SITES v2 ${m.sitesScore}/200 (${m.tier}).`;
  }
}

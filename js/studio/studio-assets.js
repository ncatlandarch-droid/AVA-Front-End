// js/studio/studio-assets.js
// Loads unified Inspiration Courtyard v13 PBR core, Monroe & McNair Hall facades,
// georeferenced May 30 2026 Pix4D campus orthophoto apron, photorealistic alpha-cutout 3D trees,
// instanced wind-swaying native ornamental understory, 4D canopy growth & seasonal foliage shifts.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const TREE_SPECIES_META = {
  trident_maple: {
    key: 'trident_maple',
    commonName: 'Trident Maple',
    scientificName: 'Acer buergerianum',
    nativeNC: false,
    url: 'data/models/trees/trident_maple.glb',
    baseHeightM: 11.5,
    baseCrownDiamM: 8.4,
    unitCost: 850
  },
  linden: {
    key: 'linden',
    commonName: 'American Linden',
    scientificName: 'Tilia americana',
    nativeNC: true,
    url: 'data/models/trees/linden.glb',
    baseHeightM: 10.8,
    baseCrownDiamM: 9.2,
    unitCost: 920
  },
  eastern_redbud: {
    key: 'eastern_redbud',
    commonName: 'Eastern Redbud (NC Native)',
    scientificName: 'Cercis canadensis',
    nativeNC: true,
    url: 'data/models/trees/eastern_redbud.glb',
    baseHeightM: 7.4,
    baseCrownDiamM: 6.8,
    unitCost: 640
  },
  willow_oak: {
    key: 'willow_oak',
    commonName: 'Willow Oak (NC Native)',
    scientificName: 'Quercus phellos',
    nativeNC: true,
    url: 'data/models/trees/willow_oak.glb',
    baseHeightM: 14.2,
    baseCrownDiamM: 10.4,
    unitCost: 1150
  }
};

const SEASON_TINTS = {
  spring: new THREE.Color(0xdef7cc),
  summer: new THREE.Color(0xffffff),
  autumn: new THREE.Color(0xf4b668),
  winter: new THREE.Color(0x9ca49a)
};

export const CATEGORY_COLORS = {
  lawn: 0x3da35d,
  walks: 0xcbd5e1,
  covered: 0x94a3b8,
  seating: 0x3b82f6,
  stairs: 0x60a5fa,
  awnings: 0x1d4ed8,
  sculpture: 0xf59e0b,
  drains: 0x06b6d4,
  lights: 0xfde047,
  downspouts: 0x38bdf8,
  equipment: 0x64748b,
  other: 0x9ca3af
};

export class StudioAssets {
  constructor(studioScene) {
    this.studio = studioScene;
    this.scene = studioScene.scene;
    this.loader = new GLTFLoader();
    this.texLoader = new THREE.TextureLoader();

    this.meta = null;
    this.manifest = null;
    this.courtyardGroup = new THREE.Group();
    this.contextGroup = new THREE.Group();
    this.apronGroup = new THREE.Group();
    this.treesGroup = new THREE.Group();
    this.understoryGroup = new THREE.Group();
    this.planRingsGroup = new THREE.Group();

    this.scene.add(this.apronGroup);
    this.scene.add(this.courtyardGroup);
    this.scene.add(this.contextGroup);
    this.scene.add(this.understoryGroup);
    this.scene.add(this.treesGroup);
    this.scene.add(this.planRingsGroup);
    this.planRingsGroup.visible = false;

    this.partMeshes = [];         // All clickable courtyard meshes (with userData.partInfo)
    this.lawnMeshes = [];         // Subset for Click-to-Plant raycasting
    this.contextMeshes = [];      // Clickable surrounding buildings
    this.treeTemplates = {};      // Cached GLB scene templates by speciesKey
    this.existingTrees = {};      // { T1: { group, speciesKey, anchor, meta }, T2: ... }
    this.plantedTrees = [];       // User-planted tree records
    this.growthYear = 10;
    this.season = 'summer';
    this.planOverlayActive = false;
    this._savedCourtyardMats = new Map();
    this._grassInst = null;
    this._bloomInst = null;
    this._grassBaseMatrices = [];
    this._bloomBaseMatrices = [];
    this._raycaster = new THREE.Raycaster();
  }

  async loadAll(onProgress = () => {}) {
    onProgress(10, 'Loading v13 site manifest & studio metadata...');
    const [metaRes, manRes] = await Promise.all([
      fetch('data/models/studio/ic-studio-meta.json'),
      fetch('data/models/ic-v13-manifest.json')
    ]);
    this.meta = await metaRes.json();
    this.manifest = await manRes.json();
    const partLookup = new Map();
    for (const p of (this.manifest.parts || [])) {
      partLookup.set(p.nodeId, p);
    }

    onProgress(24, 'Building georeferenced Pix4D campus ground apron...');
    this._buildCampusHorizonAndApron();

    onProgress(36, 'Loading v13 PBR Inspiration Courtyard (70 semantic parts)...');
    const [courtyardGltf, contextGltf] = await Promise.all([
      this.loader.loadAsync(this.meta.courtyardGlbUrl),
      this.loader.loadAsync(this.meta.contextGlbUrl)
    ]);

    this._mountCourtyard(courtyardGltf.scene, partLookup);
    onProgress(68, 'Mounting Monroe Hall & McNair Hall architectural facades...');
    this._mountContextBuildings(contextGltf.scene);

    onProgress(80, 'Loading photorealistic alpha-cutout 3D botanical trees...');
    await this._preloadAllTreeTemplates();
    this._mountExistingTrees();

    onProgress(92, 'Scattering 242 swaying Piedmont native understory clusters...');
    this._buildNativeUnderstory();

    // Register subtle living wind sway animation for grasses + trees
    this.studio.onFrame((dt, elapsed) => this._animateFoliage(elapsed));
    onProgress(100, 'Architectural Studio ready.');
  }

  _buildCampusHorizonAndApron() {
    const apronY = this.meta.apronY ?? 0.05;

    // 1. Seamless infinite architectural campus plane beneath everything (eliminates dark horizon edges)
    const horizonGeo = new THREE.CircleGeometry(460, 64);
    horizonGeo.rotateX(-Math.PI / 2);
    const horizonMat = new THREE.MeshStandardMaterial({
      color: 0x5c645a,
      roughness: 0.96,
      metalness: 0.0
    });
    const horizonMesh = new THREE.Mesh(horizonGeo, horizonMat);
    horizonMesh.position.set(-3, apronY - 0.14, -9);
    horizonMesh.receiveShadow = true;
    this.apronGroup.add(horizonMesh);

    // 2. Exact UTM17N-aligned May 30 2026 Pix4D 2-cm orthomosaic ground surround with feathered alpha edge
    const o = this.meta.orthoApron;
    if (!o) return;
    const colorTex = this.texLoader.load(o.jpgUrl);
    colorTex.colorSpace = THREE.SRGBColorSpace;
    colorTex.anisotropy = 8;
    const alphaTex = this.texLoader.load(o.alphaUrl);

    const orthoGeo = new THREE.PlaneGeometry(o.widthM, o.heightM);
    orthoGeo.rotateX(-Math.PI / 2);
    const orthoMat = new THREE.MeshStandardMaterial({
      map: colorTex,
      alphaMap: alphaTex,
      transparent: true,
      roughness: 0.92,
      metalness: 0.0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: 2,
      polygonOffsetUnits: 2
    });
    const orthoMesh = new THREE.Mesh(orthoGeo, orthoMat);
    orthoMesh.position.set(o.centerGltfXZ[0], apronY, o.centerGltfXZ[1]);
    orthoMesh.rotation.y = o.rotationYRad;
    orthoMesh.receiveShadow = true;
    orthoMesh.name = 'pix4d_campus_ortho_apron';
    this.apronGroup.add(orthoMesh);
  }

  _mountCourtyard(root, partLookup) {
    root.traverse((obj) => {
      if (!obj.isMesh) return;
      if (!obj.geometry.attributes.normal) {
        obj.geometry.computeVertexNormals();
      }
      obj.castShadow = true;
      obj.receiveShadow = true;

      // Match semantic nodeId (handles icv13_walks_008 and icv13_walks_008_m1 suffixes)
      const rawName = obj.name || obj.parent?.name || '';
      const baseId = rawName.replace(/_m\d+$/, '');
      const partInfo = partLookup.get(baseId) || null;
      if (partInfo) {
        obj.userData.partInfo = partInfo;
        this.partMeshes.push(obj);
        if (partInfo.category === 'lawn') {
          this.lawnMeshes.push(obj);
        }
      }

      // Polish PBR material response under ACES Filmic lighting
      const mat = obj.material;
      if (mat && mat.isMeshStandardMaterial) {
        mat.envMapIntensity = partInfo?.category === 'awnings' || partInfo?.category === 'sculpture' ? 1.1 : 0.35;
        if (mat.map) mat.map.anisotropy = 8;
        mat.needsUpdate = true;
      }
    });
    this.courtyardGroup.add(root);
  }

  _mountContextBuildings(root) {
    const bldgLookup = new Map();
    for (const b of (this.meta.buildings || [])) {
      bldgLookup.set(b.id, b);
    }

    root.traverse((obj) => {
      if (!obj.isMesh) return;
      obj.castShadow = true;
      obj.receiveShadow = true;

      const rawName = obj.name || obj.parent?.name || '';
      const m = rawName.match(/^(bldg_\d+)/);
      const bldgInfo = m ? bldgLookup.get(m[1]) : null;
      if (bldgInfo) {
        obj.userData.buildingInfo = bldgInfo;
        this.contextMeshes.push(obj);
      }

      const mat = obj.material;
      if (mat && mat.isMeshStandardMaterial) {
        const mn = (mat.name || '').toLowerCase();
        if (mn.includes('glazing') || mn.includes('glass')) {
          // Real sky-reflecting architectural curtain-wall & window glass!
          mat.roughness = 0.08;
          mat.metalness = 0.74;
          mat.envMapIntensity = 1.65;
        } else if (mn.includes('frame') || mn.includes('metal')) {
          mat.roughness = 0.30;
          mat.metalness = 0.78;
          mat.envMapIntensity = 1.15;
        } else {
          mat.envMapIntensity = 0.45;
          if (mat.map) mat.map.anisotropy = 8;
        }
        mat.needsUpdate = true;
      }
    });
    this.contextGroup.add(root);
  }

  async _preloadAllTreeTemplates() {
    const entries = Object.values(TREE_SPECIES_META);
    await Promise.all(entries.map(async (sp) => {
      const gltf = await this.loader.loadAsync(sp.url);
      this._polishTreeTemplate(gltf.scene);
      this.treeTemplates[sp.key] = gltf.scene;
    }));
  }

  _polishTreeTemplate(treeScene) {
    treeScene.traverse((obj) => {
      if (!obj.isMesh) return;
      obj.castShadow = true;
      obj.receiveShadow = true;
      const mat = obj.material;
      if (mat && mat.isMeshStandardMaterial) {
        const mn = (mat.name || '').toLowerCase();
        const isFoliage = mn.includes('foliage') || mn.includes('leaf') || mn.includes('canopy') || mat.alphaMode === 'MASK' || mat.transparent;
        if (isFoliage) {
          mat.alphaTest = 0.42;
          mat.transparent = false; // Crisp cutout sorting + clean PCF dappled leaf shadows!
          mat.side = THREE.DoubleSide;
          mat.roughness = 0.78;
          mat.metalness = 0.0;
          mat.envMapIntensity = 0.42;
          if (mat.map) mat.map.anisotropy = 4;
          obj.userData.isFoliage = true;
          obj.userData.origColorHex = mat.color.getHex();
        } else {
          mat.roughness = 0.92;
          mat.metalness = 0.0;
          mat.envMapIntensity = 0.25;
        }
        mat.needsUpdate = true;
      }
    });
  }

  _sampleGroundY(x, z, fallbackY = 0.2) {
    this._raycaster.set(new THREE.Vector3(x, 40, z), new THREE.Vector3(0, -1, 0));
    const hits = this._raycaster.intersectObjects(this.partMeshes, false);
    if (hits.length > 0) {
      return hits[0].point.y;
    }
    return fallbackY;
  }

  _cloneTreeModel(speciesKey) {
    const tpl = this.treeTemplates[speciesKey] || this.treeTemplates.trident_maple;
    const clone = tpl.clone(true);
    // Clone materials independently so seasonal tinting never corrupts cached templates
    clone.traverse((obj) => {
      if (obj.isMesh && obj.material) {
        obj.material = obj.material.clone();
      }
    });
    return clone;
  }

  _createPlanCanopyRing(radiusM, colorHex) {
    const ringGeo = new THREE.RingGeometry(Math.max(0.4, radiusM - 0.14), radiusM, 40);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    const fillGeo = new THREE.CircleGeometry(radiusM, 40);
    fillGeo.rotateX(-Math.PI / 2);
    const fillMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.18,
      depthWrite: false
    });
    const grp = new THREE.Group();
    grp.add(new THREE.Mesh(fillGeo, fillMat));
    grp.add(ring);
    return grp;
  }

  _mountExistingTrees() {
    for (const t of (this.meta.trees || [])) {
      const [tx, tyFallback, tz] = t.gltfXYZ;
      const groundY = this._sampleGroundY(tx, tz, tyFallback);
      const record = {
        id: t.id,
        speciesKey: t.speciesKey,
        anchor: new THREE.Vector3(tx, groundY - 0.12, tz),
        baseScale: t.id === 'T1' ? 1.02 : 0.98,
        meta: t,
        group: null,
        ring: null
      };
      this.existingTrees[t.id] = record;
      this._rebuildTreeRecord(record);
    }
    this.setGrowthYear(this.growthYear);
  }

  _rebuildTreeRecord(record) {
    if (record.group) {
      this.treesGroup.remove(record.group);
    }
    if (record.ring) {
      this.planRingsGroup.remove(record.ring);
    }
    const model = this._cloneTreeModel(record.speciesKey);
    const holder = new THREE.Group();
    holder.position.copy(record.anchor);
    holder.rotation.y = record.rotY ?? ((record.id === 'T1' ? 0.6 : 2.1));
    holder.userData.swayPhase = record.swayPhase ?? Math.random() * Math.PI * 2;
    holder.add(model);
    this.treesGroup.add(holder);
    record.group = holder;

    const sp = TREE_SPECIES_META[record.speciesKey] || TREE_SPECIES_META.trident_maple;
    const ring = this._createPlanCanopyRing((sp.baseCrownDiamM * 0.5) * record.baseScale, sp.nativeNC ? 0x16a34a : 0x0284c7);
    ring.position.set(record.anchor.x, record.anchor.y + 14.5, record.anchor.z);
    this.planRingsGroup.add(ring);
    record.ring = ring;

    this._applyGrowthAndSeasonToTree(record);
  }

  swapExistingTree(treeId, newSpeciesKey) {
    const rec = this.existingTrees[treeId];
    if (!rec || !TREE_SPECIES_META[newSpeciesKey]) return false;
    rec.speciesKey = newSpeciesKey;
    this._rebuildTreeRecord(rec);
    return true;
  }

  plantTreeAt(point, speciesKey) {
    if (!TREE_SPECIES_META[speciesKey]) return null;
    const groundY = this._sampleGroundY(point.x, point.z, point.y);
    const rec = {
      id: `NEW_${this.plantedTrees.length + 1}`,
      speciesKey,
      anchor: new THREE.Vector3(point.x, groundY - 0.10, point.z),
      baseScale: 0.86,
      rotY: Math.random() * Math.PI * 2,
      swayPhase: Math.random() * Math.PI * 2,
      group: null,
      ring: null
    };
    this._rebuildTreeRecord(rec);
    this.plantedTrees.push(rec);
    return rec;
  }

  undoLastPlantedTree() {
    const rec = this.plantedTrees.pop();
    if (!rec) return false;
    if (rec.group) this.treesGroup.remove(rec.group);
    if (rec.ring) this.planRingsGroup.remove(rec.ring);
    return true;
  }

  clearPlantedTrees() {
    while (this.plantedTrees.length > 0) {
      this.undoLastPlantedTree();
    }
  }

  _growthMultiplier(yr, isPlanted = false) {
    // Yr 1 = 0.48x newly installed; Yr 10 = 1.00x existing; Yr 25 = 1.34x mature shade
    if (yr <= 10) {
      return isPlanted ? (0.42 + (yr - 1) * 0.055) : (0.58 + (yr - 1) * (0.42 / 9));
    }
    return 1.0 + ((yr - 10) / 15) * 0.34;
  }

  _applyGrowthAndSeasonToTree(rec) {
    const isPlanted = rec.id.startsWith('NEW_');
    const mult = this._growthMultiplier(this.growthYear, isPlanted);
    const s = rec.baseScale * mult;
    if (rec.group) rec.group.scale.setScalar(s);
    if (rec.ring) rec.ring.scale.setScalar(mult);

    const tint = SEASON_TINTS[this.season] || SEASON_TINTS.summer;
    const sp = rec.speciesKey;
    if (!rec.group) return;
    rec.group.traverse((obj) => {
      if (!obj.isMesh || !obj.userData.isFoliage || typeof obj.userData.origColorHex !== 'number') return;
      const c = new THREE.Color(obj.userData.origColorHex);
      if (this.season === 'spring' && sp === 'eastern_redbud') {
        c.lerp(new THREE.Color(0xd9468f), 0.38); // Iconic Piedmont spring magenta redbud bloom!
      } else if (this.season === 'autumn' && sp === 'trident_maple') {
        c.lerp(new THREE.Color(0xd95f18), 0.52); // Fiery orange-red Trident Maple autumn color!
      } else if (this.season === 'autumn' && sp === 'linden') {
        c.lerp(new THREE.Color(0xe5b82e), 0.48); // Golden yellow Linden autumn foliage!
      } else if (this.season === 'winter') {
        c.multiply(tint);
      } else {
        c.multiply(tint);
      }
      obj.material.color.copy(c);
      obj.material.opacity = this.season === 'winter' ? 0.45 : 1.0;
    });
  }

  setGrowthYear(year) {
    this.growthYear = year;
    Object.values(this.existingTrees).forEach((r) => this._applyGrowthAndSeasonToTree(r));
    this.plantedTrees.forEach((r) => this._applyGrowthAndSeasonToTree(r));
  }

  setSeason(season) {
    this.season = season;
    Object.values(this.existingTrees).forEach((r) => this._applyGrowthAndSeasonToTree(r));
    this.plantedTrees.forEach((r) => this._applyGrowthAndSeasonToTree(r));
    if (this._grassInst) {
      const grassCol = season === 'autumn' ? 0xc29b4d : season === 'winter' ? 0x9b8e73 : season === 'spring' ? 0x4f9a45 : 0x3f843a;
      this._grassInst.material.color.setHex(grassCol);
    }
    if (this._bloomInst) {
      this._bloomInst.visible = (season !== 'winter') && this.understoryGroup.visible;
    }
  }

  _buildNativeUnderstory() {
    const pts = this.meta.plantingBedPoints || [];
    if (!pts.length) return;

    // Multi-blade crossed ornamental grass geometry (Piedmont Switchgrass / Pink Muhly Grass)
    const blades = [];
    for (let i = 0; i < 7; i++) {
      const ang = (i / 7) * Math.PI * 2;
      const lean = 0.24 + (i % 3) * 0.12;
      const h = 0.52 + (i % 3) * 0.14;
      const g = new THREE.ConeGeometry(0.055, h, 3, 1);
      g.translate(0, h * 0.5, 0);
      g.rotateZ(lean);
      g.rotateY(ang);
      blades.push(g);
    }
    // Merge blade geometries cleanly without external BufferGeometryUtils dependency
    const mergedGrass = this._mergeSimpleGeometries(blades);
    const grassMat = new THREE.MeshStandardMaterial({
      color: 0x3f843a,
      roughness: 0.86,
      metalness: 0.0,
      side: THREE.DoubleSide
    });

    const count = pts.length;
    this._grassInst = new THREE.InstancedMesh(mergedGrass, grassMat, count);
    this._grassInst.castShadow = true;
    this._grassInst.receiveShadow = true;

    // Pollinator blooms (Coneflower / Black-eyed Susan accents on ~35% of clusters)
    const bloomPts = pts.filter((_, idx) => idx % 3 === 0);
    const bloomGeo = new THREE.DodecahedronGeometry(0.11, 0);
    const bloomMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.72,
      metalness: 0.0
    });
    this._bloomInst = new THREE.InstancedMesh(bloomGeo, bloomMat, bloomPts.length);
    const bloomPalette = [new THREE.Color(0xfbbf24), new THREE.Color(0xc084fc), new THREE.Color(0xf472b6), new THREE.Color(0xf97316)];

    const dummy = new THREE.Object3D();
    const tmpCol = new THREE.Color();

    pts.forEach((p, i) => {
      const sc = 0.75 + ((i * 37) % 100) / 100 * 0.65;
      dummy.position.set(p[0], p[1] - 0.03, p[2]);
      dummy.rotation.set(0, ((i * 73) % 360) * Math.PI / 180, 0);
      dummy.scale.set(sc, sc * (0.85 + ((i * 17) % 40) / 100), sc);
      dummy.updateMatrix();
      this._grassInst.setMatrixAt(i, dummy.matrix);
      this._grassBaseMatrices.push({ pos: dummy.position.clone(), rotY: dummy.rotation.y, scale: dummy.scale.clone() });

      // Subtle natural green variation per clump
      const v = 0.84 + ((i * 29) % 32) / 100;
      tmpCol.setRGB(v * 0.92, v * 1.06, v * 0.86);
      this._grassInst.setColorAt(i, tmpCol);
    });
    this._grassInst.instanceMatrix.needsUpdate = true;
    if (this._grassInst.instanceColor) this._grassInst.instanceColor.needsUpdate = true;

    bloomPts.forEach((p, i) => {
      dummy.position.set(p[0], p[1] + 0.44, p[2]);
      dummy.rotation.set(0, i, 0);
      dummy.scale.setScalar(0.8 + ((i * 19) % 50) / 100);
      dummy.updateMatrix();
      this._bloomInst.setMatrixAt(i, dummy.matrix);
      this._bloomInst.setColorAt(i, bloomPalette[i % bloomPalette.length]);
      this._bloomBaseMatrices.push({ pos: dummy.position.clone(), scale: dummy.scale.clone() });
    });
    this._bloomInst.instanceMatrix.needsUpdate = true;
    if (this._bloomInst.instanceColor) this._bloomInst.instanceColor.needsUpdate = true;

    this.understoryGroup.add(this._grassInst);
    this.understoryGroup.add(this._bloomInst);
  }

  _mergeSimpleGeometries(geoms) {
    let totalVerts = 0;
    let totalIdx = 0;
    const converted = geoms.map((g) => (g.index ? g.toNonIndexed() : g));
    converted.forEach((g) => { totalVerts += g.attributes.position.count; });
    const positions = new Float32Array(totalVerts * 3);
    const normals = new Float32Array(totalVerts * 3);
    let offset = 0;
    converted.forEach((g) => {
      const p = g.attributes.position.array;
      const n = g.attributes.normal.array;
      positions.set(p, offset * 3);
      normals.set(n, offset * 3);
      offset += g.attributes.position.count;
      g.dispose();
    });
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    return out;
  }

  _animateFoliage(elapsed) {
    // Gentle architectural breeze on trees
    const allTrees = [...Object.values(this.existingTrees), ...this.plantedTrees];
    for (const rec of allTrees) {
      if (!rec.group) continue;
      const ph = rec.group.userData.swayPhase || 0;
      rec.group.rotation.z = Math.sin(elapsed * 0.9 + ph) * 0.011;
      rec.group.rotation.x = Math.cos(elapsed * 0.7 + ph * 1.3) * 0.008;
    }

    // Living wind wave across native ornamental grass understory
    if (this._grassInst && this.understoryGroup.visible) {
      const dummy = new THREE.Object3D();
      for (let i = 0; i < this._grassBaseMatrices.length; i++) {
        const b = this._grassBaseMatrices[i];
        const gust = Math.sin(elapsed * 1.85 + b.pos.x * 0.35 + b.pos.z * 0.25) * 0.075;
        dummy.position.copy(b.pos);
        dummy.rotation.set(gust * 0.6, b.rotY, gust);
        dummy.scale.copy(b.scale);
        dummy.updateMatrix();
        this._grassInst.setMatrixAt(i, dummy.matrix);
      }
      this._grassInst.instanceMatrix.needsUpdate = true;
    }
  }

  setPlanLandcoverOverlay(enabled) {
    this.planOverlayActive = !!enabled;
    this.planRingsGroup.visible = !!enabled;
    if (!this._savedContextMats) this._savedContextMats = new Map();

    // Crisp architectural CAD zoning wash for courtyard parts (never dark/black!)
    for (const mesh of this.partMeshes) {
      const cat = mesh.userData.partInfo?.category || 'other';
      if (enabled) {
        if (!this._savedCourtyardMats.has(mesh)) {
          this._savedCourtyardMats.set(mesh, mesh.material);
        }
        const col = CATEGORY_COLORS[cat] ?? 0x94a3b8;
        mesh.material = new THREE.MeshLambertMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: 0.32,
          flatShading: true,
          side: THREE.DoubleSide
        });
      } else if (this._savedCourtyardMats.has(mesh)) {
        mesh.material.dispose();
        mesh.material = this._savedCourtyardMats.get(mesh);
      }
    }

    // Soften surrounding buildings to clean architectural figure-ground white/slate massing in CAD mode
    for (const mesh of this.contextMeshes) {
      if (enabled) {
        if (!this._savedContextMats.has(mesh)) {
          this._savedContextMats.set(mesh, mesh.material);
        }
        mesh.material = new THREE.MeshLambertMaterial({
          color: 0xdbe2ea,
          emissive: 0x334155,
          emissiveIntensity: 0.16,
          flatShading: true,
          side: THREE.DoubleSide
        });
      } else if (this._savedContextMats.has(mesh)) {
        mesh.material.dispose();
        mesh.material = this._savedContextMats.get(mesh);
      }
    }
  }

  setContextVisible(visible) {
    this.contextGroup.visible = !!visible;
  }

  setOrthoApronVisible(visible) {
    this.apronGroup.visible = !!visible;
  }

  setUnderstoryVisible(visible) {
    this.understoryGroup.visible = !!visible;
    if (this._bloomInst) {
      this._bloomInst.visible = !!visible && this.season !== 'winter';
    }
  }

  getCanopyStats() {
    const siteTotalSF = this.manifest?.summary?.totalSurfaceSF || 14901.9;
    let totalCanopySF = 0;
    let nativeCount = 0;
    let addedTreeCost = 0;
    const all = [...Object.values(this.existingTrees), ...this.plantedTrees];
    for (const rec of all) {
      const sp = TREE_SPECIES_META[rec.speciesKey] || TREE_SPECIES_META.trident_maple;
      const isPlanted = rec.id.startsWith('NEW_');
      const mult = this._growthMultiplier(this.growthYear, isPlanted);
      const diamM = sp.baseCrownDiamM * rec.baseScale * mult;
      const areaSF = Math.PI * Math.pow(diamM * 0.5, 2) * 10.7639;
      totalCanopySF += areaSF;
      if (sp.nativeNC) nativeCount++;
      if (isPlanted) addedTreeCost += sp.unitCost;
    }
    const canopyPct = Math.min(85, (totalCanopySF / siteTotalSF) * 100);
    return {
      treeCount: all.length,
      plantedCount: this.plantedTrees.length,
      nativeCount,
      totalCanopySF: Math.round(totalCanopySF),
      canopyPct: Number(canopyPct.toFixed(1)),
      addedTreeCost,
      understoryActive: this.understoryGroup.visible
    };
  }
}

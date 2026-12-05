// js/studio/studio-kit.js
// Wave 2 Interactive 3D Landscape Kit-of-Parts, Selective Demolition & TransformControls Gizmo.
// Enables true 3D architectural design: place, move, rotate, duplicate & delete real-scale
// landscape furniture/structures (Pergola, Cedar Wall Bench Toppers, Timber Benches, ADA Solar
// Study Tables, Dark-Sky Bollards, Amphitheater Steps, Bike Racks, SITES Interpretive Totems)
// PLUS click-to-demolish existing courtyard elements (with live RS Means demo cost & ADA pinch tracking).

import * as THREE from 'three';
import { TransformControls } from 'three/addons/controls/TransformControls.js';

export const KIT_CATALOG = {
  pergola: {
    key: 'pergola',
    label: 'Steel & Cedar Pergola',
    shortLabel: 'Pergola',
    dimsFt: "16' × 12' × 10'",
    unitCost: 28500,
    seats: 0,
    shadeSF: 186,
    sitesBonus: 4,
    snapWall: false,
    sitesCredit: 'SITES H6.4 Shaded Outdoor Gathering'
  },
  wall_topper: {
    key: 'wall_topper',
    label: 'Cedar Seat-Wall Topper',
    shortLabel: 'Wall Topper',
    dimsFt: "8' × 22\" Deck",
    unitCost: 1850,
    seats: 4,
    shadeSF: 0,
    sitesBonus: 1,
    snapWall: true,
    sitesCredit: 'SITES H6.4 / M5.6 Timber Retrofit'
  },
  bench_timber: {
    key: 'bench_timber',
    label: 'Cedar & Steel Bench',
    shortLabel: 'Timber Bench',
    dimsFt: "6' Slatted Bench",
    unitCost: 2400,
    seats: 3,
    shadeSF: 0,
    sitesBonus: 1,
    snapWall: false,
    sitesCredit: 'SITES H6.4 Restorative Seating'
  },
  study_table: {
    key: 'study_table',
    label: 'ADA Solar Study Table',
    shortLabel: 'Study Table',
    dimsFt: "6' ADA + Canopy",
    unitCost: 4800,
    seats: 4,
    shadeSF: 45,
    sitesBonus: 2,
    snapWall: false,
    sitesCredit: 'SITES H6.4 / E9.2 Outdoor Classroom'
  },
  amphitheater: {
    key: 'amphitheater',
    label: '3-Tier Step Module',
    shortLabel: 'Class Steps',
    dimsFt: "10.5' × 6.4' Tier",
    unitCost: 9600,
    seats: 12,
    shadeSF: 0,
    sitesBonus: 3,
    snapWall: false,
    sitesCredit: 'SITES H6.4 / E9.2 Outdoor Amphitheater'
  },
  bollard: {
    key: 'bollard',
    label: 'Dark-Sky LED Bollard',
    shortLabel: 'LED Bollard',
    dimsFt: "36\" BUG-0 LED",
    unitCost: 1150,
    seats: 0,
    shadeSF: 0,
    sitesBonus: 1,
    snapWall: false,
    sitesCredit: 'SITES H6.7 Dark-Sky Safe Lighting'
  },
  bike_rack: {
    key: 'bike_rack',
    label: 'Aggie Gold Bike Rack',
    shortLabel: 'Bike Rack',
    dimsFt: "4-Bike Hoop Rail",
    unitCost: 1450,
    seats: 0,
    shadeSF: 0,
    sitesBonus: 1,
    snapWall: false,
    sitesCredit: 'SITES H6.5 Active Commuting'
  },
  sign_totem: {
    key: 'sign_totem',
    label: 'SITES Story Totem',
    shortLabel: 'Story Totem',
    dimsFt: "7' HBCU Wayfinding",
    unitCost: 3200,
    seats: 0,
    shadeSF: 0,
    sitesBonus: 2,
    snapWall: false,
    sitesCredit: 'SITES E9.1 Interpretive Education'
  }
};

function makeSharedKitMaterials() {
  const cedar = new THREE.MeshStandardMaterial({
    color: 0xb67642,
    roughness: 0.72,
    metalness: 0.02,
    envMapIntensity: 0.45
  });
  const cedarDark = new THREE.MeshStandardMaterial({
    color: 0x8f572b,
    roughness: 0.76,
    metalness: 0.02,
    envMapIntensity: 0.42
  });
  const steel = new THREE.MeshStandardMaterial({
    color: 0x263140,
    roughness: 0.36,
    metalness: 0.72,
    envMapIntensity: 0.95
  });
  const stone = new THREE.MeshStandardMaterial({
    color: 0xd8d3c8,
    roughness: 0.84,
    metalness: 0.02,
    envMapIntensity: 0.38
  });
  const aggieBlue = new THREE.MeshStandardMaterial({
    color: 0x004684,
    roughness: 0.56,
    metalness: 0.08,
    envMapIntensity: 0.50,
    side: THREE.DoubleSide
  });
  const aggieGold = new THREE.MeshStandardMaterial({
    color: 0xeab308,
    roughness: 0.30,
    metalness: 0.65,
    envMapIntensity: 1.15
  });
  const ledGlow = new THREE.MeshStandardMaterial({
    color: 0xfff3c4,
    emissive: 0xfbbf24,
    emissiveIntensity: 1.65,
    roughness: 0.25,
    metalness: 0.0
  });

  // Crisp procedural canvas graphic for NC A&T SITES Interpretive Totem
  const c = document.createElement('canvas');
  c.width = 256; c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#002e5d';
  ctx.fillRect(0, 0, 256, 512);
  ctx.fillStyle = '#fdb927';
  ctx.fillRect(0, 0, 256, 26);
  ctx.fillRect(18, 96, 220, 4);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 26px Outfit, Inter, sans-serif';
  ctx.fillText('NC A&T', 20, 68);
  ctx.fillStyle = '#fde68a';
  ctx.font = '600 16px Inter, sans-serif';
  ctx.fillText('INSPIRATION COURTYARD', 20, 128);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '500 13px Inter, sans-serif';
  ctx.fillText('SITES v2 LIVING LAB', 20, 152);
  ctx.fillStyle = '#10b981';
  ctx.fillRect(20, 184, 216, 118);
  ctx.fillStyle = '#064e3b';
  ctx.beginPath();
  ctx.arc(128, 243, 38, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#a7f3d0';
  ctx.font = '700 18px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('STORMWATER', 128, 248);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#94a3b8';
  for (let i = 0; i < 6; i++) ctx.fillRect(20, 326 + i * 22, i % 2 === 0 ? 210 : 172, 9);
  const totemTex = new THREE.CanvasTexture(c);
  totemTex.colorSpace = THREE.SRGBColorSpace;
  const totemFace = new THREE.MeshStandardMaterial({ map: totemTex, roughness: 0.42, metalness: 0.12 });

  return { cedar, cedarDark, steel, stone, aggieBlue, aggieGold, ledGlow, totemFace };
}

function buildPrefabMesh(kind, mats) {
  const grp = new THREE.Group();
  const addBox = (w, h, d, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = true;
    m.receiveShadow = true;
    grp.add(m);
    return m;
  };
  const addCyl = (rt, rb, h, mat, x, y, z, segs = 14) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, segs), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    grp.add(m);
    return m;
  };

  if (kind === 'bench_timber') {
    // 6-ft architectural western red cedar & charcoal steel bench
    for (const sx of [-0.74, 0.74]) {
      addBox(0.06, 0.44, 0.48, mats.steel, sx, 0.22, 0.0);
      addBox(0.05, 0.40, 0.05, mats.steel, sx, 0.62, -0.22, -0.18, 0, 0);
    }
    for (let i = 0; i < 4; i++) {
      addBox(1.85, 0.045, 0.095, i % 2 === 0 ? mats.cedar : mats.cedarDark, 0, 0.46, -0.17 + i * 0.115);
    }
    for (let i = 0; i < 3; i++) {
      addBox(1.85, 0.09, 0.04, mats.cedar, 0, 0.58 + i * 0.11, -0.23 - i * 0.02, -0.18, 0, 0);
    }
  } else if (kind === 'wall_topper') {
    // 8-ft slatted cedar bench topper with steel reveal standoffs — sits flush atop concrete seat walls!
    for (const sx of [-0.95, 0.0, 0.95]) {
      addBox(0.08, 0.035, 0.46, mats.steel, sx, 0.018, 0);
    }
    for (let i = 0; i < 5; i++) {
      addBox(2.40, 0.048, 0.092, i % 2 === 0 ? mats.cedar : mats.cedarDark, 0, 0.062, -0.21 + i * 0.105);
    }
  } else if (kind === 'pergola') {
    // 16' x 12' modern architectural powder-coated steel & louvered western red cedar shade pavilion
    const hw = 2.35, hd = 1.75, H = 3.05;
    for (const sx of [-hw, hw]) {
      for (const sz of [-hd, hd]) {
        addBox(0.28, 0.06, 0.28, mats.steel, sx, 0.03, sz); // Base plate
        addBox(0.16, H, 0.16, mats.steel, sx, H * 0.5, sz); // Column
      }
    }
    // Perimeter structural steel fascia beams
    addBox(hw * 2 + 0.32, 0.22, 0.14, mats.steel, 0, H - 0.05, -hd);
    addBox(hw * 2 + 0.32, 0.22, 0.14, mats.steel, 0, H - 0.05,  hd);
    addBox(0.14, 0.22, hd * 2 + 0.32, mats.steel, -hw, H - 0.05, 0);
    addBox(0.14, 0.22, hd * 2 + 0.32, mats.steel,  hw, H - 0.05, 0);
    // 12 warm angled cedar shade louvers casting crisp sunlit stripes!
    const nLouvers = 12;
    for (let i = 0; i < nLouvers; i++) {
      const lx = -hw + 0.22 + (i / (nLouvers - 1)) * (hw * 2 - 0.44);
      addBox(0.055, 0.18, hd * 2 + 0.18, i % 2 === 0 ? mats.cedar : mats.cedarDark, lx, H + 0.02, 0, 0, 0, 0.22);
    }
  } else if (kind === 'study_table') {
    // Wheelchair-accessible ADA study table + Aggie Blue octagonal shade umbrella
    addBox(0.10, 0.72, 0.10, mats.steel, -0.58, 0.36, 0);
    addBox(0.10, 0.72, 0.10, mats.steel,  0.58, 0.36, 0);
    addBox(1.85, 0.06, 0.88, mats.cedar, 0, 0.75, 0); // Cantilevered ADA tabletop
    // Two side benches (leaving ends open for ADA wheelchair roll-up!)
    for (const sz of [-0.72, 0.72]) {
      addBox(0.07, 0.42, 0.08, mats.steel, -0.55, 0.21, sz);
      addBox(0.07, 0.42, 0.08, mats.steel,  0.55, 0.21, sz);
      addBox(1.50, 0.045, 0.34, mats.cedarDark, 0, 0.45, sz);
    }
    // Central umbrella pole & Aggie Blue canopy
    addCyl(0.032, 0.036, 2.55, mats.steel, 0, 1.28, 0, 12);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(1.42, 0.42, 8), mats.aggieBlue);
    cone.position.set(0, 2.48, 0);
    cone.castShadow = true;
    cone.receiveShadow = true;
    grp.add(cone);
    addCyl(0.04, 0.06, 0.12, mats.aggieGold, 0, 2.71, 0, 10);
  } else if (kind === 'amphitheater') {
    // 3-tier architectural precast limestone & warm cedar outdoor classroom step block
    for (let tier = 0; tier < 3; tier++) {
      const h = (tier + 1) * 0.42;
      const d = 0.64;
      const z = -0.64 + tier * 0.64;
      addBox(3.20, h - 0.05, d, mats.stone, 0, (h - 0.05) * 0.5, z);
      addBox(3.16, 0.055, d - 0.04, mats.cedar, 0, h - 0.02, z);
    }
  } else if (kind === 'bollard') {
    // Architectural dark-sky LED path bollard
    addCyl(0.095, 0.105, 0.72, mats.steel, 0, 0.36, 0, 16);
    addCyl(0.082, 0.082, 0.11, mats.ledGlow, 0, 0.77, 0, 16);
    addCyl(0.11, 0.105, 0.08, mats.steel, 0, 0.86, 0, 16);
  } else if (kind === 'bike_rack') {
    // Aggie Gold 4-bike architectural inverted-U hoop rack
    addBox(2.20, 0.035, 0.24, mats.steel, 0, 0.018, 0);
    for (let i = 0; i < 4; i++) {
      const bx = -0.82 + i * 0.55;
      addCyl(0.024, 0.024, 0.60, mats.aggieGold, bx, 0.32, -0.22, 10);
      addCyl(0.024, 0.024, 0.60, mats.aggieGold, bx, 0.32,  0.22, 10);
      const arch = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.024, 10, 18, Math.PI), mats.aggieGold);
      arch.position.set(bx, 0.62, 0);
      arch.rotation.y = Math.PI / 2;
      arch.castShadow = true;
      grp.add(arch);
    }
  } else if (kind === 'sign_totem') {
    // NC A&T SITES v2 Educational Interpretive Wayfinding Totem
    addBox(0.84, 0.18, 0.26, mats.steel, 0, 0.09, 0);
    addBox(0.76, 1.88, 0.14, mats.steel, 0, 1.12, 0);
    addBox(0.70, 1.66, 0.02, mats.totemFace, 0, 1.14, 0.075);
    addBox(0.70, 1.66, 0.02, mats.totemFace, 0, 1.14, -0.075, 0, Math.PI, 0);
    addBox(0.78, 0.06, 0.16, mats.aggieGold, 0, 2.08, 0);
  }

  return grp;
}

export class StudioKit {
  constructor(studioScene, studioAssets, studioGrading, showToast = () => {}) {
    this.studio = studioScene;
    this.assets = studioAssets;
    this.grading = studioGrading;
    this.scene = studioScene.scene;
    this.showToast = showToast;

    this.itemsGroup = new THREE.Group();
    this.itemsGroup.name = 'StudioKitItems';
    this.scene.add(this.itemsGroup);

    this.helperGroup = new THREE.Group();
    this.helperGroup.name = 'StudioKitHelpers';
    this.scene.add(this.helperGroup);
    this.studio.excludeFromAmbientOcclusion?.(this.helperGroup);

    this._mats = makeSharedKitMaterials();
    this._raycaster = new THREE.Raycaster();
    this._pointer = new THREE.Vector2();
    this._pointerDownXY = [0, 0];

    this.activePlaceKind = null; // null | key in KIT_CATALOG
    this.demolishMode = false;
    this.transformMode = 'translate'; // 'translate' | 'rotate'
    this._ghostYaw = 0;
    this._ghost = null;

    this.placedItems = []; // { id, kind, label, group, unitCost, seats, shadeSF, sitesBonus }
    this.selectedItem = null;
    this.demolishedParts = new Map(); // mesh -> { nodeId, name, label, areaFt2, demoCost, isPinchWall }

    this._gizmo = null;
    this._gizmoHelper = null;
    this._isDraggingGizmo = false;
    this._seq = 1;

    this.onChanged = null;
    this.onModeChanged = null;
  }

  init() {
    this._initTransformGizmo();
    this._bindEvents();
  }

  _initTransformGizmo() {
    this._gizmo = new TransformControls(this.studio.activeCamera, this.studio.canvas);
    this._gizmo.setMode('translate');
    this._gizmo.setSize(0.85);
    this._gizmo.addEventListener('dragging-changed', (ev) => {
      this._isDraggingGizmo = !!ev.value;
      this.studio.controls.enabled = !ev.value && this.studio.mode === 'perspective';
      this.studio.orthoControls.enabled = !ev.value && this.studio.mode === 'ortho';
    });
    this._gizmo.addEventListener('objectChange', () => {
      if (this.selectedItem && this._gizmo.mode === 'translate') {
        const g = this.selectedItem.group;
        g.position.y = Math.max(0.0, g.position.y);
      }
    });
    this._gizmoHelper = this._gizmo.getHelper();
    this.helperGroup.add(this._gizmoHelper);

    // Keep TransformControls camera synced when switching 3D <-> 2D Ortho!
    this.studio.onFrame(() => {
      if (this._gizmo && this._gizmo.camera !== this.studio.activeCamera) {
        this._gizmo.camera = this.studio.activeCamera;
      }
    });
  }

  isActive() {
    return this.activePlaceKind !== null || this.demolishMode || this._isDraggingGizmo;
  }

  setPlaceKind(kind) {
    const next = this.activePlaceKind === kind ? null : kind;
    this.activePlaceKind = next;
    if (next) {
      this.demolishMode = false;
      this.selectItem(null);
      this._rebuildGhost(next);
      const meta = KIT_CATALOG[next];
      this.showToast(`Place ${meta?.label} — Click courtyard to drop · Press R to rotate 15° · Esc to exit`);
    } else {
      this._clearGhost();
    }
    this.onModeChanged?.();
  }

  setDemolishMode(enabled) {
    this.demolishMode = !!enabled;
    if (this.demolishMode) {
      this.activePlaceKind = null;
      this._clearGhost();
      this.selectItem(null);
      this.showToast('Selective Demo Mode ON — Click any existing seat wall, walk, awning or light to remove/restore');
    }
    this.onModeChanged?.();
  }

  cancelModes() {
    this.activePlaceKind = null;
    this.demolishMode = false;
    this._clearGhost();
    this.selectItem(null);
    this.onModeChanged?.();
  }

  setTransformMode(mode) {
    if (!['translate', 'rotate'].includes(mode)) return;
    this.transformMode = mode;
    if (this._gizmo) {
      this._gizmo.setMode(mode);
      if (mode === 'rotate') {
        this._gizmo.showX = false;
        this._gizmo.showZ = false;
        this._gizmo.showY = true;
      } else {
        this._gizmo.showX = true;
        this._gizmo.showY = true;
        this._gizmo.showZ = true;
      }
    }
    this.onModeChanged?.();
  }

  rotateGhostOrSelected(deltaDeg = 15) {
    const rad = THREE.MathUtils.degToRad(deltaDeg);
    if (this._ghost) {
      this._ghostYaw += rad;
      this._ghost.rotation.y = this._ghostYaw;
    } else if (this.selectedItem) {
      this.selectedItem.group.rotation.y += rad;
    }
  }

  _clearGhost() {
    if (this._ghost) {
      this.helperGroup.remove(this._ghost);
      this._ghost = null;
    }
  }

  _rebuildGhost(kind) {
    this._clearGhost();
    const g = buildPrefabMesh(kind, this._mats);
    g.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = false;
      o.receiveShadow = false;
      const m = o.material.clone();
      m.transparent = true;
      m.opacity = 0.58;
      m.depthWrite = false;
      o.material = m;
    });
    g.rotation.y = this._ghostYaw;
    g.visible = false;
    this._ghost = g;
    this.helperGroup.add(g);
  }

  selectItem(item) {
    this.selectedItem = item || null;
    if (this._gizmo) {
      if (this.selectedItem) {
        this._gizmo.attach(this.selectedItem.group);
        this.setTransformMode(this.transformMode);
      } else {
        this._gizmo.detach();
      }
    }
    this.onModeChanged?.();
  }

  placeItemAt(kind, x, y, z, yawRad = 0) {
    const meta = KIT_CATALOG[kind];
    if (!meta) return null;
    const grp = buildPrefabMesh(kind, this._mats);
    grp.position.set(x, y, z);
    grp.rotation.y = yawRad;
    const id = `${kind.toUpperCase()}_${this._seq++}`;
    grp.userData.kitItemId = id;
    grp.traverse((o) => { o.userData.kitItemId = id; });

    const rec = {
      id,
      kind,
      label: meta.label,
      shortLabel: meta.shortLabel,
      group: grp,
      unitCost: meta.unitCost,
      seats: meta.seats,
      shadeSF: meta.shadeSF,
      sitesBonus: meta.sitesBonus
    };
    this.itemsGroup.add(grp);
    this.placedItems.push(rec);
    this.onChanged?.();
    return rec;
  }

  duplicateSelected() {
    if (!this.selectedItem) return null;
    const s = this.selectedItem;
    const p = s.group.position;
    const dup = this.placeItemAt(s.kind, p.x + 1.4, p.y, p.z + 1.0, s.group.rotation.y);
    if (dup) {
      this.selectItem(dup);
      this.showToast(`Duplicated ${dup.label}`);
    }
    return dup;
  }

  deleteSelected() {
    if (!this.selectedItem) return false;
    const target = this.selectedItem;
    this.selectItem(null);
    this.itemsGroup.remove(target.group);
    this.placedItems = this.placedItems.filter((it) => it !== target);
    this.onChanged?.();
    this.showToast(`Removed ${target.label}`);
    return true;
  }

  clearPlacedItems() {
    this.selectItem(null);
    this.itemsGroup.clear();
    this.placedItems = [];
    this.onChanged?.();
    this.showToast('Cleared all placed 3D kit elements');
  }

  toggleDemolishMesh(mesh) {
    if (!mesh || !mesh.userData?.partInfo) return false;
    const p = mesh.userData.partInfo;
    if (p.category === 'lawn') {
      this.showToast('Use Terrain Sculpt brushes to re-grade lawn areas');
      return false;
    }

    if (this.demolishedParts.has(mesh)) {
      mesh.visible = true;
      this.demolishedParts.delete(mesh);
      this.onChanged?.();
      this.showToast(`Restored ${p.name}`);
      return true;
    }

    mesh.visible = false;
    const areaFt2 = Math.round(p.area_ft2 || 60);
    const demoCost = Math.max(450, Math.round(areaFt2 * 8.5));
    // Detect if a cramped seat-wall near ADA pinch point P1 (-2.4,-5.8) or P2 (-8.2,4.4) was removed!
    const box = new THREE.Box3().setFromObject(mesh);
    const c = box.getCenter(new THREE.Vector3());
    const nearP1 = Math.hypot(c.x - (-2.4), c.z - (-5.8)) < 5.5;
    const nearP2 = Math.hypot(c.x - (-8.2), c.z - (4.4)) < 5.5;
    const isPinchWall = (p.category === 'seating' || p.category === 'stairs') && (nearP1 || nearP2);

    this.demolishedParts.set(mesh, {
      nodeId: p.nodeId,
      name: p.name,
      label: p.label || p.category,
      areaFt2,
      demoCost,
      isPinchWall
    });
    this.onChanged?.();
    this.showToast(isPinchWall
      ? `Demolished ${p.name} — ADA Pinch Corridor Widened! (+$ ${demoCost.toLocaleString()} demo)`
      : `Demolished ${p.name} (+$${demoCost.toLocaleString()} selective demo)`);
    return true;
  }

  restoreAllDemolished() {
    if (this.demolishedParts.size === 0) return false;
    for (const mesh of this.demolishedParts.keys()) {
      mesh.visible = true;
    }
    this.demolishedParts.clear();
    this.onChanged?.();
    this.showToast('Restored all existing courtyard elements');
    return true;
  }

  // 1-Click Architectural Furnish Demo: Places a balanced NC A&T Outdoor Living Lab composition!
  applyOutdoorLivingLabPreset() {
    this.selectItem(null);
    const gy = (x, z) => this.grading?.getDynamicHeightAt(x, z, this.assets._sampleLandformY(x, z, 0.7)) ?? this.assets._sampleLandformY(x, z, 0.7);
    const anchors = this.assets.meta?.seatingAnchors || [];
    const a1 = anchors[0] || { xyz: [1.8, 1.15, -9.8], yawRad: 0.02 };
    const a2 = anchors[2] || anchors[1] || { xyz: [-11.4, 1.15, -1.8], yawRad: Math.PI * 0.5 };

    const specs = [
      // Modern Steel & Cedar Shade Pergola framing the north-central plaza
      { kind: 'pergola', x: -5.2, z: -15.2, y: gy(-5.2, -15.2), yaw: 0.02 },
      // Two warm cedar bench toppers snapped DEAD-FLUSH onto exact limestone seat-wall anchors!
      { kind: 'wall_topper', x: a1.xyz[0], z: a1.xyz[2], y: a1.xyz[1] + 0.01, yaw: a1.yawRad },
      { kind: 'wall_topper', x: a2.xyz[0], z: a2.xyz[2], y: a2.xyz[1] + 0.01, yaw: a2.yawRad },
      // Two ADA Solar Umbrella Study Tables in the central gathering courtyard
      { kind: 'study_table', x: -5.4, z: -15.0, y: gy(-5.4, -15.0), yaw: 0.0 },
      { kind: 'study_table', x: 7.4, z: -11.6, y: gy(7.4, -11.6), yaw: 0.35 },
      // Cedar & Steel Bench welcoming students near East Entry walk
      { kind: 'bench_timber', x: 13.8, z: -6.5, y: gy(13.8, -6.5), yaw: -Math.PI * 0.5 },
      // NC A&T SITES Living Lab Interpretive Totem at East Entry Plaza
      { kind: 'sign_totem', x: 15.8, z: -2.2, y: gy(15.8, -2.2), yaw: Math.PI * 0.42 },
      // Aggie Gold 4-Bike Rack near East Parking Entry
      { kind: 'bike_rack', x: 16.2, z: -13.4, y: gy(16.2, -13.4), yaw: Math.PI * 0.5 },
      // Four Dark-Sky LED Path Bollards along the primary courtyard promenade
      { kind: 'bollard', x: 14.5, z: -3.8, y: gy(14.5, -3.8), yaw: 0 },
      { kind: 'bollard', x: 7.2, z: -5.2, y: gy(7.2, -5.2), yaw: 0 },
      { kind: 'bollard', x: -1.5, z: -11.5, y: gy(-1.5, -11.5), yaw: 0 },
      { kind: 'bollard', x: -10.8, z: -14.2, y: gy(-10.8, -14.2), yaw: 0 }
    ];

    for (const s of specs) {
      this.placeItemAt(s.kind, s.x, s.y, s.z, s.yaw);
    }
    this.showToast(`Furnished ${specs.length} 3D Living Lab elements — click any item to move or rotate!`);
  }

  _pickSurfaceForPlacement(e, snapWall = false) {
    const rect = this.studio.canvas.getBoundingClientRect();
    this._pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this._pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this._raycaster.setFromCamera(this._pointer, this.studio.activeCamera);

    const targets = snapWall
      ? this.assets.partMeshes.filter((m) => m.visible && ['seating', 'walks', 'covered', 'lawn'].includes(m.userData.partInfo?.category))
      : this.assets.landformMeshes.filter((m) => m.visible);
    const hits = this._raycaster.intersectObjects(targets, false);
    return hits.length > 0 ? hits[0].point : null;
  }

  _bindEvents() {
    const canvas = this.studio.canvas;

    canvas.addEventListener('pointerdown', (e) => {
      this._pointerDownXY = [e.clientX, e.clientY];
    });

    canvas.addEventListener('pointermove', (e) => {
      if (!this.activePlaceKind || !this._ghost) return;
      const meta = KIT_CATALOG[this.activePlaceKind];
      const pt = this._pickSurfaceForPlacement(e, !!meta?.snapWall);
      if (pt) {
        this._ghost.visible = true;
        this._ghost.position.copy(pt);
        this._ghost.rotation.y = this._ghostYaw;
      } else {
        this._ghost.visible = false;
      }
    });

    canvas.addEventListener('pointerup', (e) => {
      if (e.button !== 0 || this._isDraggingGizmo) return;
      const moved = Math.hypot(e.clientX - this._pointerDownXY[0], e.clientY - this._pointerDownXY[1]);
      if (moved > 5) return;

      const rect = canvas.getBoundingClientRect();
      this._pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this._pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this._raycaster.setFromCamera(this._pointer, this.studio.activeCamera);

      // 1. Place Mode
      if (this.activePlaceKind) {
        const meta = KIT_CATALOG[this.activePlaceKind];
        const pt = this._pickSurfaceForPlacement(e, !!meta?.snapWall);
        if (pt) {
          const placed = this.placeItemAt(this.activePlaceKind, pt.x, pt.y, pt.z, this._ghostYaw);
          if (placed) this.showToast(`Placed ${placed.label} ($${placed.unitCost.toLocaleString()})`);
        }
        return;
      }

      // 2. Selective Demolish Mode
      if (this.demolishMode) {
        const hits = this._raycaster.intersectObjects(this.assets.partMeshes.filter((m) => m.visible), false);
        if (hits.length > 0) {
          this.toggleDemolishMesh(hits[0].object);
        }
        return;
      }

      // 3. Normal Click: Check if user clicked an already-placed 3D Kit Item to attach TransformControls!
      if (this.placedItems.length > 0 && !this.isExternalToolActive?.()) {
        const hits = this._raycaster.intersectObjects(this.itemsGroup.children, true);
        if (hits.length > 0) {
          const hitId = hits[0].object.userData?.kitItemId;
          const found = this.placedItems.find((it) => it.id === hitId);
          if (found) {
            this.selectItem(found);
            this.showToast(`Selected ${found.label} — Drag arrows to move · R to rotate · Del to remove`);
            return;
          }
        } else if (this.selectedItem) {
          this.selectItem(null);
        }
      }
    });

    window.addEventListener('keydown', (e) => {
      if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      if (e.key === 'r' || e.key === 'R') {
        if (this.activePlaceKind) this.rotateGhostOrSelected(15);
        else if (this.selectedItem) this.setTransformMode(this.transformMode === 'rotate' ? 'translate' : 'rotate');
      } else if ((e.key === 'g' || e.key === 'G') && this.selectedItem) {
        this.setTransformMode('translate');
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && this.selectedItem) {
        this.deleteSelected();
      }
    });
  }

  getKitSummary() {
    let kitCost = 0;
    let totalSeats = 0;
    let shadeSF = 0;
    let sitesBonus = 0;
    const seenKinds = new Set();

    for (const it of this.placedItems) {
      kitCost += it.unitCost;
      totalSeats += it.seats;
      shadeSF += it.shadeSF;
      if (!seenKinds.has(it.kind)) {
        seenKinds.add(it.kind);
        sitesBonus += it.sitesBonus;
      }
    }

    let demoCost = 0;
    let pinchResolved = false;
    for (const d of this.demolishedParts.values()) {
      demoCost += d.demoCost;
      if (d.isPinchWall) pinchResolved = true;
    }
    if (pinchResolved) sitesBonus += 3;

    return {
      placedCount: this.placedItems.length,
      kitCost,
      demoCount: this.demolishedParts.size,
      demoCost,
      totalCost: kitCost + demoCost,
      totalSeats,
      shadeSF,
      pinchResolved,
      sitesBonus: Math.min(16, sitesBonus)
    };
  }

  // Serialization hooks for Wave 4 Option A / Option B scenario compare
  exportState() {
    return {
      placed: this.placedItems.map((it) => ({
        kind: it.kind,
        pos: [
          Number(it.group.position.x.toFixed(3)),
          Number(it.group.position.y.toFixed(3)),
          Number(it.group.position.z.toFixed(3))
        ],
        yaw: Number(it.group.rotation.y.toFixed(4))
      })),
      demolishedIds: Array.from(this.demolishedParts.values()).map((d) => d.nodeId)
    };
  }

  importState(data) {
    if (!data) return false;
    this.clearPlacedItems();
    this.restoreAllDemolished();
    for (const p of (data.placed || [])) {
      if (p.kind && Array.isArray(p.pos)) {
        this.placeItemAt(p.kind, p.pos[0], p.pos[1], p.pos[2], p.yaw || 0);
      }
    }
    const idSet = new Set(data.demolishedIds || []);
    if (idSet.size > 0) {
      for (const mesh of this.assets.partMeshes) {
        if (idSet.has(mesh.userData.partInfo?.nodeId) && mesh.visible) {
          this.toggleDemolishMesh(mesh);
        }
      }
    }
    this.onChanged?.();
    return true;
  }
}

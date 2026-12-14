// js/studio/studio-field-scans.js
// Tuesday Field Capture Bridge for AVA / Aggie Vision 3D Studio (Evans-Allen Year 3)
//   1. Emlid RTK GNSS Flow (.csv / .geojson) Importer -> local ENU coordinates (+X=East, -Z=North)
//      with 1-Click Dec 22 Leaf-Off Inspiration Courtyard Pilot preview (14 shots, ±1.3 cm RMS)
//   2. Custom .GLB / .GLTF Mesh Drop-In (Maria's CloudCompare tree-free meshes & Dr. Leila Hashemi Beni's Revit scans)
//   3. 1-Click Export Courtyard Design as .GLB for Maria's Unity / Meta Quest VR workflow!

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

const DRACO_PATH = 'https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/libs/draco/gltf/';
const M_PER_DEG_LAT = 110959.0;

export class StudioFieldScans {
  constructor(studioScene, studioAssets, showToast = () => {}) {
    this.studio = studioScene;
    this.assets = studioAssets;
    this.scene = studioScene.scene;
    this.showToast = showToast;

    this.emlidGroup = new THREE.Group();
    this.emlidGroup.name = 'Emlid_RTK_Field_Shots';
    this.scene.add(this.emlidGroup);

    this.customMeshGroup = new THREE.Group();
    this.customMeshGroup.name = 'Custom_GLB_Field_Scan';
    this.scene.add(this.customMeshGroup);

    this.loader = new GLTFLoader();
    const draco = new DRACOLoader();
    draco.setDecoderPath(DRACO_PATH);
    this.loader.setDRACOLoader(draco);

    this.emlidSummary = null;
    this.loadedMeshName = null;
    this.meshOffsetY = 0;
  }

  _getOrigin() {
    const o = this.assets?.meta?.origin || {};
    const lat = Number(o.lat) || 36.0722884;
    const lng = Number(o.lng) || -79.7756451;
    const mPerDegLng = 111320.0 * Math.cos((lat * Math.PI) / 180);
    return { lat, lng, mPerDegLng };
  }

  lngLatToLocalXZ(lng, lat) {
    const o = this._getOrigin();
    const x = (lng - o.lng) * o.mPerDegLng;
    const z = -(lat - o.lat) * M_PER_DEG_LAT;
    return [x, z];
  }

  _sampleGroundY(x, z) {
    const ray = new THREE.Raycaster(new THREE.Vector3(x, 25, z), new THREE.Vector3(0, -1, 0));
    const targets = [];
    if (this.assets?.siteGroup) targets.push(this.assets.siteGroup);
    if (targets.length) {
      const hits = ray.intersectObjects(targets, true);
      if (hits.length) return hits[0].point.y;
    }
    return 0.45;
  }

  clearEmlid() {
    while (this.emlidGroup.children.length) {
      const ch = this.emlidGroup.children.pop();
      ch.traverse?.((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); });
    }
    this.emlidSummary = null;
  }

  parseEmlidCSV(csvText) {
    const lines = csvText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines.length < 2) throw new Error('CSV needs a header row plus surveyed points.');
    const headers = lines[0].split(',').map((h) => h.replace(/"/g, '').trim().toLowerCase());
    const find = (pats) => headers.findIndex((h) => pats.some((p) => h.includes(p)));
    const iName = find(['name', 'id', 'point']);
    const iLat = find(['lat']);
    const iLng = find(['lon', 'lng']);
    const iCode = find(['code', 'desc', 'type']);
    const iHrms = find(['lateral rms', 'hrms', 'rms']);
    if (iLat < 0 || iLng < 0) throw new Error('Export Emlid Flow CSV with WGS84 Latitude/Longitude columns (or GeoJSON).');

    const pts = [];
    for (let r = 1; r < lines.length; r++) {
      const cols = lines[r].split(',').map((c) => c.replace(/"/g, '').trim());
      const lat = parseFloat(cols[iLat]);
      const lng = parseFloat(cols[iLng]);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      const [x, z] = this.lngLatToLocalXZ(lng, lat);
      pts.push({
        name: iName >= 0 ? (cols[iName] || `RTK-${r}`) : `RTK-${r}`,
        x, z,
        code: (iCode >= 0 ? (cols[iCode] || 'GCP') : 'GCP').toUpperCase(),
        hrmsCm: iHrms >= 0 && Number.isFinite(parseFloat(cols[iHrms])) ? parseFloat(cols[iHrms]) : 1.3,
      });
    }
    return pts;
  }

  parseGeoJSON(jsonText) {
    const gj = JSON.parse(jsonText);
    const pts = [];
    for (let i = 0; i < (gj.features || []).length; i++) {
      const f = gj.features[i];
      if (f.geometry?.type !== 'Point') continue;
      const [lng, lat] = f.geometry.coordinates;
      const [x, z] = this.lngLatToLocalXZ(lng, lat);
      const p = f.properties || {};
      pts.push({
        name: p.Name || p.name || `RTK-${i + 1}`,
        x, z,
        code: String(p.Code || p.code || p.Type || 'GCP').toUpperCase(),
        hrmsCm: Number(p.lateral_rms_cm || p.hrms_cm || 1.3),
      });
    }
    return pts;
  }

  renderEmlidPoints(points, label = 'Emlid RTK Field Capture') {
    this.clearEmlid();
    const gcpGold = new THREE.MeshStandardMaterial({ color: 0xfdb927, roughness: 0.4, metalness: 0.25 });
    const gcpDark = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.55 });
    const cyanRing = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85, side: THREE.DoubleSide });
    const treeRing = new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.85, side: THREE.DoubleSide });
    const wallPin = new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.5 });
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.72 });
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff3c4 });
    const inletMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.35, metalness: 0.65 });

    const counts = { GCP: 0, TREE: 0, WALL: 0, POLE: 0, INLET: 0, OTHER: 0 };
    let rmsSum = 0;

    for (const pt of points) {
      const y = this._sampleGroundY(pt.x, pt.z);
      rmsSum += pt.hrmsCm || 1.3;
      const code = pt.code || 'GCP';

      if (code.includes('GCP') || code.includes('CTRL')) {
        counts.GCP++;
        const g = new THREE.Group();
        g.position.set(pt.x, y + 0.08, pt.z);
        g.add(new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.06, 0.85), gcpGold));
        const sqA = new THREE.Mesh(new THREE.BoxGeometry(0.41, 0.08, 0.41), gcpDark);
        sqA.position.set(-0.21, 0.01, -0.21);
        const sqB = sqA.clone();
        sqB.position.set(0.21, 0.01, 0.21);
        const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.5, 8), gcpGold);
        pin.position.y = 0.75;
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.58, 0.76, 24), cyanRing);
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.05;
        g.add(sqA, sqB, pin, ring);
        this.emlidGroup.add(g);
      } else if (code.includes('TREE')) {
        counts.TREE++;
        const g = new THREE.Group();
        g.position.set(pt.x, y + 0.08, pt.z);
        const crz = new THREE.Mesh(new THREE.RingGeometry(2.1, 2.35, 32), treeRing);
        crz.rotation.x = -Math.PI / 2;
        const collar = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.08, 8, 20), treeRing);
        collar.rotation.x = Math.PI / 2;
        collar.position.y = 0.22;
        g.add(crz, collar);
        this.emlidGroup.add(g);
      } else if (code.includes('POLE') || code.includes('LIGHT')) {
        counts.POLE++;
        const g = new THREE.Group();
        g.position.set(pt.x, y, pt.z);
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.085, 3.8, 8), poleMat);
        shaft.position.y = 1.9;
        shaft.castShadow = true;
        const head = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.18, 0.22, 10), lampMat);
        head.position.y = 3.88;
        g.add(shaft, head);
        this.emlidGroup.add(g);
      } else if (code.includes('WALL') || code.includes('CURB')) {
        counts.WALL++;
        const stake = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.95, 6), wallPin);
        stake.position.set(pt.x, y + 0.52, pt.z);
        this.emlidGroup.add(stake);
      } else if (code.includes('INLET') || code.includes('STORM')) {
        counts.INLET++;
        const grate = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.09, 0.72), inletMat);
        grate.position.set(pt.x, y + 0.08, pt.z);
        this.emlidGroup.add(grate);
      } else {
        counts.OTHER++;
        const s = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10), gcpGold);
        s.position.set(pt.x, y + 0.3, pt.z);
        this.emlidGroup.add(s);
      }
    }

    this.emlidSummary = {
      label,
      total: points.length,
      counts,
      meanHrmsCm: points.length ? (rmsSum / points.length).toFixed(1) : '0.0',
    };
    return this.emlidSummary;
  }

  // 1-Click Preview of Next Tuesday's (Dec 22) Leaf-Off Inspiration Courtyard Emlid Reach RS3 Capture!
  loadTuesdayPilotPreview() {
    const samplePts = [
      { name: 'GCP-01-NW', x: -16.5, z: -22.0, code: 'GCP', hrmsCm: 1.2 },
      { name: 'GCP-02-NE', x: 14.0, z: -21.5, code: 'GCP', hrmsCm: 1.3 },
      { name: 'GCP-03-SW', x: -15.5, z: 6.5, code: 'GCP', hrmsCm: 1.2 },
      { name: 'GCP-04-SE', x: 13.5, z: 7.0, code: 'GCP', hrmsCm: 1.4 },
      { name: 'TR-01-OakSkeleton', x: -1.8, z: -7.5, code: 'TREE', hrmsCm: 1.5 },
      { name: 'TR-02-MapleSkeleton', x: -11.5, z: -12.0, code: 'TREE', hrmsCm: 1.4 },
      { name: 'WALL-01', x: -7.5, z: -14.5, code: 'WALL', hrmsCm: 1.1 },
      { name: 'WALL-02', x: 4.5, z: -14.0, code: 'WALL', hrmsCm: 1.1 },
      { name: 'WALL-03', x: -6.0, z: -1.5, code: 'WALL', hrmsCm: 1.2 },
      { name: 'POLE-01', x: 9.2, z: -17.5, code: 'POLE', hrmsCm: 1.3 },
      { name: 'POLE-02', x: 9.8, z: 1.5, code: 'POLE', hrmsCm: 1.3 },
      { name: 'POLE-03', x: -13.0, z: -3.5, code: 'POLE', hrmsCm: 1.4 },
      { name: 'INLET-01', x: 2.8, z: -19.5, code: 'INLET', hrmsCm: 1.5 },
      { name: 'INLET-02', x: -4.2, z: 2.2, code: 'INLET', hrmsCm: 1.4 },
    ];
    return this.renderEmlidPoints(samplePts, 'Dec 22 Leaf-Off Emlid Pilot (Inspiration Courtyard)');
  }

  // Load Maria's CloudCompare tree-free .glb mesh OR Dr. Leila Hashemi Beni's Revit building scan!
  async loadCustomGLBFile(file) {
    this.clearCustomMesh();
    const url = URL.createObjectURL(file);
    try {
      const gltf = await new Promise((resolve, reject) => {
        this.loader.load(url, resolve, undefined, reject);
      });
      const root = gltf.scene;
      root.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
        }
      });
      // Auto-center giant/offset meshes gently onto courtyard origin if > 150m away
      const box = new THREE.Box3().setFromObject(root);
      const center = box.getCenter(new THREE.Vector3());
      if (Math.hypot(center.x, center.z) > 150) {
        root.position.set(-center.x, -box.min.y + 0.35, -center.z);
      }
      this.customMeshGroup.add(root);
      this.customMeshGroup.position.y = this.meshOffsetY;
      this.loadedMeshName = file.name;
      this.showToast(`Loaded 3D scan "${file.name}" into Inspiration Courtyard studio`);
      return { name: file.name, triangles: this._countTris(root) };
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  _countTris(obj) {
    let tris = 0;
    obj.traverse((o) => {
      if (o.isMesh && o.geometry) {
        const g = o.geometry;
        tris += g.index ? g.index.count / 3 : (g.attributes.position?.count || 0) / 3;
      }
    });
    return Math.round(tris);
  }

  setCustomMeshOffsetY(yM) {
    this.meshOffsetY = Number(yM) || 0;
    this.customMeshGroup.position.y = this.meshOffsetY;
  }

  setCustomMeshVisible(visible) {
    this.customMeshGroup.visible = Boolean(visible);
  }

  clearCustomMesh() {
    while (this.customMeshGroup.children.length) {
      const ch = this.customMeshGroup.children.pop();
      ch.traverse?.((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); });
    }
    this.loadedMeshName = null;
  }

  // 1-Click Export Courtyard Design as .GLB for Maria's Unity / Meta Quest VR pipeline!
  exportCourtyardGLB() {
    const exporter = new GLTFExporter();
    const target = this.assets?.siteGroup || this.scene;
    this.showToast('Packing sculpted courtyard .GLB for Unity / Meta Quest VR...');
    exporter.parse(
      target,
      (binary) => {
        const blob = new Blob([binary], { type: 'model/gltf-binary' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `NCAT-InspirationCourtyard-AggieVision-${new Date().toISOString().slice(0, 10)}.glb`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
        this.showToast('Exported .GLB ready for Unity / Blender / Meta Quest VR!');
      },
      (err) => {
        this.showToast(`GLB export note: ${err?.message || 'Unable to pack textures'}`);
      },
      { binary: true }
    );
  }
}

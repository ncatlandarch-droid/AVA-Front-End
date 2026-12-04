// js/studio/studio-living.js
// Living Campus Engine for AVA Three.js Architectural Studio (Pass 2):
//  1. Architectural Scale People (walking real sidewalk splines + seated on concrete seat walls)
//  2. Live Weather Engine (Clear / Mist / Light Rain / Piedmont Storm + wet reflective paving)
//  3. True Topographic Stormwater Flow Visualizer (animated steepest-descent streamlines from
//     Monroe Hall downspouts DS2-DS4 & high east walks downslope to storm drains D1-D7)

import * as THREE from 'three';

const PEOPLE_STYLES = {
  photoreal: { mode: 'photo' },
  frosted:   { mode: 'mesh', body: 0xf1f5f9, accent: 0xcbd5e1, opacity: 0.88, transparent: true, rough: 0.35 },
  slate:     { mode: 'mesh', body: 0x1e293b, accent: 0x475569, opacity: 0.90, transparent: true, rough: 0.55 }
};

function makeSoftShadowTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  g.addColorStop(0, 'rgba(10, 14, 22, 0.42)');
  g.addColorStop(0.55, 'rgba(10, 14, 22, 0.18)');
  g.addColorStop(1, 'rgba(10, 14, 22, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

export class StudioLiving {
  constructor(studioScene, studioAssets) {
    this.studio = studioScene;
    this.assets = studioAssets;
    this.scene = studioScene.scene;

    this.peopleGroup = new THREE.Group();
    this.weatherGroup = new THREE.Group();
    this.waterFlowGroup = new THREE.Group();
    this.scene.add(this.peopleGroup);
    this.scene.add(this.weatherGroup);
    this.scene.add(this.waterFlowGroup);

    // Exclude particles, flow ribbons & alpha-cutout photo people from GTAO depth pass so they stay halo-free!
    this.studio.excludeFromAmbientOcclusion?.(this.peopleGroup);
    this.studio.excludeFromAmbientOcclusion?.(this.weatherGroup);
    this.studio.excludeFromAmbientOcclusion?.(this.waterFlowGroup);

    this.peopleDensity = 12;
    this.peopleStyle = 'photoreal';
    this.weatherMode = 'clear'; // 'clear' | 'mist' | 'rain' | 'storm'
    this.waterFlowVisible = false;
    this._texLoader = new THREE.TextureLoader();
    this._shadowTex = makeSoftShadowTexture();
    this._photoWalkTex = [];
    this._photoSitTex = [];

    this._walkers = [];
    this._sitters = [];
    this._rainLines = null;
    this._rainPositions = null;
    this._rainSpeeds = null;
    this._rippleRingPool = [];
    this._flowPulses = [];
    this._drainRings = [];
    this._wetSavedMats = new WeakMap();

    this.waterFlowGroup.visible = false;
    this.weatherGroup.visible = false;
  }

  init() {
    this._buildPeople();
    this._buildRainSystem();
    this._buildStormwaterFlow();
    this.setPeopleDensity(this.peopleDensity);
    this.studio.onFrame((dt, elapsed) => this._update(dt, elapsed));
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 1. ARCHITECTURAL SCALE PEOPLE (WALKERS ON REAL WALKS + SITTERS ON SEAT WALLS)
  // ═══════════════════════════════════════════════════════════════════════════
  _loadPeopleTextures() {
    const sp = this.assets.meta?.peopleSprites || {};
    const loadList = (urls) => (urls || []).map((u) => {
      const tex = this._texLoader.load(`${u}?v=13`);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8;
      return tex;
    });
    this._photoWalkTex = loadList(sp.walk);
    this._photoSitTex = loadList(sp.sit);
  }

  _createArchitecturalFigure(isSeated, seedIdx) {
    const st = PEOPLE_STYLES.frosted;
    const bodyMat = new THREE.MeshStandardMaterial({
      color: st.body,
      roughness: st.rough,
      metalness: 0.05,
      transparent: st.transparent,
      opacity: st.opacity,
      envMapIntensity: 0.6
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: st.accent,
      roughness: st.rough + 0.1,
      metalness: 0.05,
      transparent: st.transparent,
      opacity: st.opacity
    });

    const fig = new THREE.Group();
    const hScale = 0.95 + ((seedIdx * 31) % 12) * 0.01; // Natural 5'5" to 6'1" height variation
    fig.scale.setScalar(hScale);
    fig.userData.bodyMat = bodyMat;
    fig.userData.accentMat = accentMat;

    // 1. Photorealistic Architectural Entourage Cutout Plane (with soft ground contact shadow!)
    const photoGroup = new THREE.Group();
    const texPool = isSeated ? this._photoSitTex : this._photoWalkTex;
    if (texPool.length > 0) {
      const tex = texPool[seedIdx % texPool.length];
      const hM = isSeated ? 1.24 : 1.72;
      const wM = isSeated ? (hM * (384 / 576)) : (hM * (384 / 768));
      const pGeo = new THREE.PlaneGeometry(wM, hM);
      // Anchor feet at Y=0 for walkers; anchor seated hips slightly above Y=0 so calves hang over seat wall front!
      pGeo.translate(0, isSeated ? (hM * 0.5 - 0.36) : (hM * 0.5), 0);
      const pMat = new THREE.MeshStandardMaterial({
        map: tex,
        alphaTest: 0.35,
        transparent: false,
        side: THREE.DoubleSide,
        roughness: 0.86,
        metalness: 0.0,
        envMapIntensity: 0.32
      });
      const card = new THREE.Mesh(pGeo, pMat);
      card.castShadow = true;
      card.receiveShadow = false;
      photoGroup.add(card);
      fig.userData.photoCard = card;

      // Ground contact shadow ellipse directly beneath shoes
      const shGeo = new THREE.PlaneGeometry(isSeated ? 0.68 : 0.78, isSeated ? 0.68 : 0.78);
      shGeo.rotateX(-Math.PI / 2);
      const shMesh = new THREE.Mesh(shGeo, new THREE.MeshBasicMaterial({
        map: this._shadowTex,
        transparent: true,
        depthWrite: false
      }));
      shMesh.position.y = isSeated ? -0.35 : 0.025;
      photoGroup.add(shMesh);
    }
    fig.add(photoGroup);
    fig.userData.photoGroup = photoGroup;

    // 2. Sculptural 3D Silhouette fallback (shown when user picks Frosted or Dark Slate)
    const meshGroup = new THREE.Group();
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 12), bodyMat);
    head.castShadow = true;
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.145, 0.34, 6, 12), bodyMat);
    torso.scale.set(1.12, 1.0, 0.72);
    torso.castShadow = true;
    const armGeo = new THREE.CapsuleGeometry(0.048, 0.38, 4, 8);
    const legGeo = new THREE.CapsuleGeometry(0.062, 0.56, 4, 8);
    const leftArm = new THREE.Mesh(armGeo, accentMat);
    const rightArm = new THREE.Mesh(armGeo, accentMat);
    const leftLeg = new THREE.Mesh(legGeo, accentMat);
    const rightLeg = new THREE.Mesh(legGeo, accentMat);
    [leftArm, rightArm, leftLeg, rightLeg].forEach((m) => { m.castShadow = true; });

    if (isSeated) {
      torso.position.set(0, 0.34, -0.02);
      head.position.set(0, 0.74, 0.0);
      leftArm.position.set(-0.20, 0.32, 0.07);
      leftArm.rotation.x = -0.55;
      rightArm.position.set(0.20, 0.32, 0.07);
      rightArm.rotation.x = -0.55;
      const thighGeo = new THREE.CapsuleGeometry(0.062, 0.28, 4, 8);
      const calfGeo = new THREE.CapsuleGeometry(0.052, 0.32, 4, 8);
      for (const side of [-1, 1]) {
        const thigh = new THREE.Mesh(thighGeo, accentMat);
        thigh.rotation.x = Math.PI * 0.48;
        thigh.position.set(side * 0.095, 0.07, 0.16);
        thigh.castShadow = true;
        const calf = new THREE.Mesh(calfGeo, accentMat);
        calf.position.set(side * 0.095, -0.17, 0.31);
        calf.castShadow = true;
        meshGroup.add(thigh, calf);
      }
      meshGroup.add(torso, head, leftArm, rightArm);
    } else {
      leftLeg.position.set(-0.088, 0.42, 0);
      rightLeg.position.set(0.088, 0.42, 0);
      torso.position.set(0, 1.08, 0);
      head.position.set(0, 1.54, 0);
      leftArm.position.set(-0.21, 1.06, 0);
      rightArm.position.set(0.21, 1.06, 0);
      meshGroup.add(torso, head, leftArm, rightArm, leftLeg, rightLeg);
      fig.userData.limbs = { leftLeg, rightLeg, leftArm, rightArm, torso };
    }
    meshGroup.visible = this.peopleStyle !== 'photoreal';
    photoGroup.visible = this.peopleStyle === 'photoreal';
    fig.add(meshGroup);
    fig.userData.meshGroup = meshGroup;
    return fig;
  }

  _buildPeople() {
    this._loadPeopleTextures();
    const walkPaths = this.assets.meta?.walkPaths || [];
    const seatAnchors = this.assets.meta?.seatingAnchors || [];

    // Build 12 smooth walking silhouettes distributed across all 5 real sidewalk routes
    const curves = walkPaths.map((p) => {
      const pts = p.points.map((v) => new THREE.Vector3(v[0], v[1], v[2]));
      return new THREE.CatmullRomCurve3(pts, false);
    });

    for (let i = 0; i < 12 && curves.length > 0; i++) {
      const curve = curves[i % curves.length];
      const len = Math.max(4, curve.getLength());
      const fig = this._createArchitecturalFigure(false, i + 1);
      this.peopleGroup.add(fig);
      this._walkers.push({
        fig,
        curve,
        len,
        u: ((i * 0.27) % 0.92) + 0.04,
        dir: i % 2 === 0 ? 1 : -1,
        speed: 0.95 + (i % 5) * 0.11, // Natural 0.95..1.4 m/s campus strolling speed
        phase: i * 1.4
      });
    }

    // Build 12 seated architectural silhouettes anchored flush on real concrete seat-wall ledges
    for (let i = 0; i < Math.min(12, seatAnchors.length); i++) {
      const s = seatAnchors[i];
      const fig = this._createArchitecturalFigure(true, i + 20);
      fig.position.set(s.xyz[0], s.xyz[1] + 0.01, s.xyz[2]);
      fig.rotation.y = s.yawRad;
      this.peopleGroup.add(fig);
      this._sitters.push({ fig, baseYaw: s.yawRad, phase: i * 0.9 });
    }
  }

  setPeopleDensity(count) {
    this.peopleDensity = Math.max(0, Math.min(24, Number(count) || 0));
    const nWalk = Math.ceil(this.peopleDensity * 0.52);
    const nSit = Math.floor(this.peopleDensity * 0.48);
    this._walkers.forEach((w, idx) => { w.fig.visible = idx < nWalk; });
    this._sitters.forEach((s, idx) => { s.fig.visible = idx < nSit; });
  }

  setPeopleStyle(styleKey) {
    if (!PEOPLE_STYLES[styleKey]) return;
    this.peopleStyle = styleKey;
    const st = PEOPLE_STYLES[styleKey];
    const isPhoto = st.mode === 'photo';
    const apply = (fig) => {
      if (fig.userData.photoGroup) fig.userData.photoGroup.visible = isPhoto;
      if (fig.userData.meshGroup) fig.userData.meshGroup.visible = !isPhoto;
      if (!isPhoto) {
        const bm = fig.userData.bodyMat;
        const am = fig.userData.accentMat;
        if (bm) {
          bm.color.setHex(st.body);
          bm.roughness = st.rough;
          bm.transparent = st.transparent;
          bm.opacity = st.opacity;
          bm.needsUpdate = true;
        }
        if (am) {
          am.color.setHex(st.accent);
          am.roughness = st.rough + 0.1;
          am.transparent = st.transparent;
          am.opacity = st.opacity;
          am.needsUpdate = true;
        }
      }
    };
    this._walkers.forEach((w) => apply(w.fig));
    this._sitters.forEach((s) => apply(s.fig));
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 2. LIVE WEATHER ENGINE (FALLING RAIN STREAKS + WET REFLECTIVE PAVING)
  // ═══════════════════════════════════════════════════════════════════════════
  _buildRainSystem() {
    const N = 1500;
    const positions = new Float32Array(N * 6); // 2 vertices per rain streak
    const speeds = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const x = -32 + Math.random() * 62;
      const y = Math.random() * 24;
      const z = -34 + Math.random() * 52;
      const len = 0.55 + Math.random() * 0.45;
      speeds[i] = 14 + Math.random() * 6;
      const b = i * 6;
      positions[b] = x; positions[b + 1] = y; positions[b + 2] = z;
      positions[b + 3] = x - 0.14; positions[b + 4] = y - len; positions[b + 5] = z + 0.08;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.LineBasicMaterial({
      color: 0xdbeafe,
      transparent: true,
      opacity: 0.42,
      depthWrite: false
    });
    this._rainLines = new THREE.LineSegments(geo, mat);
    this._rainPositions = positions;
    this._rainSpeeds = speeds;
    this.weatherGroup.add(this._rainLines);

    // Subtle rain splash ripples on courtyard paving
    const ringGeo = new THREE.RingGeometry(0.06, 0.11, 16);
    ringGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 24; i++) {
      const rm = new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false });
      const mesh = new THREE.Mesh(ringGeo, rm);
      mesh.position.set(-18 + Math.random() * 34, 0.65, -20 + Math.random() * 24);
      this.weatherGroup.add(mesh);
      this._rippleRingPool.push({ mesh, age: Math.random() });
    }
  }

  _applyWetPaving(wetness) {
    // Lowers concrete/seating/stair roughness & boosts environment reflections so walkways glisten in rain!
    for (const mesh of this.assets.partMeshes) {
      const cat = mesh.userData.partInfo?.category;
      if (!['walks', 'covered', 'seating', 'stairs'].includes(cat)) continue;
      const mat = mesh.material;
      if (!mat || !mat.isMeshStandardMaterial) continue;
      if (!this._wetSavedMats.has(mat)) {
        this._wetSavedMats.set(mat, {
          roughness: mat.roughness,
          envMapIntensity: mat.envMapIntensity ?? 0.35,
          colorHex: mat.color.getHex()
        });
      }
      const orig = this._wetSavedMats.get(mat);
      if (wetness > 0.01) {
        mat.roughness = THREE.MathUtils.lerp(orig.roughness, 0.14, wetness);
        mat.envMapIntensity = THREE.MathUtils.lerp(orig.envMapIntensity, 1.65, wetness);
        mat.color.setHex(orig.colorHex).lerp(new THREE.Color(0x94a3b8), wetness * 0.28);
      } else {
        mat.roughness = orig.roughness;
        mat.envMapIntensity = orig.envMapIntensity;
        mat.color.setHex(orig.colorHex);
      }
      mat.needsUpdate = true;
    }
  }

  setWeather(mode) {
    this.weatherMode = mode;
    const isRain = mode === 'rain' || mode === 'storm';
    const isStorm = mode === 'storm';
    const isMist = mode === 'mist';

    this.weatherGroup.visible = isRain;
    if (this._rainLines) {
      this._rainLines.material.opacity = isStorm ? 0.58 : 0.34;
    }

    // Coordinate sky atmosphere, fog, cloud thickness & wet paving reflections!
    if (isRain || isMist) {
      this.studio.setSkyAndSun(this.studio.solarHour, this.studio.dayOfYear, 'overcast');
      this.studio.setCloudWeather?.(mode);
      if (isStorm) {
        this.studio.sunLight.intensity = 0.72;
        this.studio.hemiLight.intensity = 0.75;
        this.studio.scene.fog.color.setHex(0x8fa1b5);
        this.studio.scene.fog.density = 0.0052;
      } else if (isRain) {
        this.studio.sunLight.intensity = 0.95;
        this.studio.scene.fog.color.setHex(0xb4c4d4);
        this.studio.scene.fog.density = 0.0038;
      } else {
        this.studio.scene.fog.color.setHex(0xcbd7e3);
        this.studio.scene.fog.density = 0.0044;
      }
    } else {
      this.studio.setSkyAndSun(this.studio.solarHour, this.studio.dayOfYear, this.studio.skyPreset === 'overcast' ? 'clear' : this.studio.skyPreset);
      this.studio.setCloudWeather?.('clear');
    }

    this._applyWetPaving(isStorm ? 1.0 : isRain ? 0.72 : 0.0);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 3. TRUE TOPOGRAPHIC STORMWATER RUNOFF VISUALIZER (DOWNSPOUTS -> DRAINS!)
  // ═══════════════════════════════════════════════════════════════════════════
  _buildStormwaterFlow() {
    const wf = this.assets.meta?.waterFlow;
    if (!wf) return;

    // A. Ground-hugging steepest-descent flow tubes + animated directional droplets
    const dropletGeo = new THREE.ConeGeometry(0.14, 0.42, 8);
    dropletGeo.rotateX(Math.PI * 0.5); // Tip points +Z for lookAt()!

    for (const s of (wf.streamlines || [])) {
      if (!s.points || s.points.length < 3) continue;
      const pts = s.points.map((p) => new THREE.Vector3(p[0], p[1] + 0.04, p[2]));
      const curve = new THREE.CatmullRomCurve3(pts, false);
      const isDS = s.kind === 'downspout';

      const tubeGeo = new THREE.TubeGeometry(curve, Math.max(18, pts.length * 3), isDS ? 0.095 : 0.065, 6, false);
      const tubeMat = new THREE.MeshBasicMaterial({
        color: isDS ? 0x38bdf8 : 0x0ea5e9,
        transparent: true,
        opacity: isDS ? 0.85 : 0.62,
        depthWrite: false
      });
      this.waterFlowGroup.add(new THREE.Mesh(tubeGeo, tubeMat));

      // 3 animated directional flow chevron arrows gliding smoothly downslope along every streamline!
      const nArrows = isDS ? 3 : 2;
      for (let k = 0; k < nArrows; k++) {
        const aMat = new THREE.MeshBasicMaterial({ color: isDS ? 0x7dd3fc : 0xe0f2fe });
        const arrow = new THREE.Mesh(dropletGeo, aMat);
        this.waterFlowGroup.add(arrow);
        this._flowPulses.push({
          mesh: arrow,
          curve,
          t: k / nArrows,
          speed: isDS ? 0.34 : 0.24
        });
      }
    }

    // B. Pulsing Storm Drain Inlet Rings at every real v13 drain cover (D1-D7)
    const ringGeo = new THREE.RingGeometry(0.32, 0.48, 24);
    ringGeo.rotateX(-Math.PI / 2);
    for (const d of (wf.drains || [])) {
      const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0x06b6d4, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
      m.position.set(d.xyz[0], d.xyz[1] + 0.08, d.xyz[2]);
      this.waterFlowGroup.add(m);
      this._drainRings.push(m);
    }

    // C. Translucent Rain-Garden Opportunity Basins right at Monroe Downspout discharge points!
    for (const b of (wf.rainGardenBasins || [])) {
      const r = b.radiusM || 1.8;
      const diskGeo = new THREE.CircleGeometry(r, 32);
      diskGeo.rotateX(-Math.PI / 2);
      const disk = new THREE.Mesh(diskGeo, new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.28, depthWrite: false }));
      disk.position.set(b.xyz[0], b.xyz[1] + 0.05, b.xyz[2]);
      const rimGeo = new THREE.RingGeometry(r - 0.12, r, 32);
      rimGeo.rotateX(-Math.PI / 2);
      const rim = new THREE.Mesh(rimGeo, new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.88, side: THREE.DoubleSide, depthWrite: false }));
      rim.position.set(b.xyz[0], b.xyz[1] + 0.06, b.xyz[2]);
      this.waterFlowGroup.add(disk, rim);
    }
  }

  setWaterFlowVisible(visible) {
    this.waterFlowVisible = !!visible;
    this.waterFlowGroup.visible = this.waterFlowVisible;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // PER-FRAME ANIMATION LOOP
  // ═══════════════════════════════════════════════════════════════════════════
  _update(dt, elapsed) {
    // 1. Animate walking & seated campus people (photoreal cylindrical billboard OR articulated 3D silhouettes)
    const tmpPos = new THREE.Vector3();
    const tmpTan = new THREE.Vector3();
    const camPos = this.studio.activeCamera.position;
    const isPhoto = this.peopleStyle === 'photoreal';

    for (const w of this._walkers) {
      if (!w.fig.visible) continue;
      w.u += (w.speed / w.len) * dt * w.dir;
      if (w.u >= 0.99) { w.u = 0.99; w.dir = -1; }
      if (w.u <= 0.01) { w.u = 0.01; w.dir = 1; }
      w.curve.getPointAt(w.u, tmpPos);
      w.curve.getTangentAt(w.u, tmpTan);
      if (w.dir < 0) tmpTan.negate();
      w.fig.position.copy(tmpPos);

      const stride = Math.sin(elapsed * 5.2 * w.speed + w.phase);
      if (isPhoto) {
        // Cylindrical Y-axis billboard facing camera smoothly + natural walking bounce & stride flip!
        const toCamX = camPos.x - tmpPos.x;
        const toCamZ = camPos.z - tmpPos.z;
        w.fig.rotation.y = Math.atan2(toCamX, toCamZ);
        const card = w.fig.userData.photoCard;
        if (card) {
          card.position.y = Math.abs(stride) * 0.032;
          card.rotation.z = stride * 0.018;
          // Flip card horizontally based on whether walker moves left or right across camera view
          const crossY = toCamZ * tmpTan.x - toCamX * tmpTan.z;
          card.scale.x = crossY >= 0 ? 1 : -1;
        }
      } else {
        w.fig.rotation.y = Math.atan2(tmpTan.x, tmpTan.z);
        const limbs = w.fig.userData.limbs;
        if (limbs) {
          limbs.leftLeg.rotation.x = stride * 0.42;
          limbs.rightLeg.rotation.x = -stride * 0.42;
          limbs.leftArm.rotation.x = -stride * 0.30;
          limbs.rightArm.rotation.x = stride * 0.30;
          limbs.torso.position.y = 1.08 + Math.abs(stride) * 0.025;
        }
      }
    }

    // Seated campus people on real concrete seat walls
    for (const s of this._sitters) {
      if (!s.fig.visible) continue;
      if (isPhoto) {
        s.fig.rotation.y = Math.atan2(camPos.x - s.fig.position.x, camPos.z - s.fig.position.z);
      } else {
        s.fig.rotation.y = s.baseYaw + Math.sin(elapsed * 0.55 + s.phase) * 0.08;
      }
    }

    // 2. Animate falling rain streaks & plaza puddle ripples
    if (this.weatherGroup.visible && this._rainLines) {
      const pos = this._rainPositions;
      const spd = this._rainSpeeds;
      const windX = this.weatherMode === 'storm' ? -2.8 : -0.9;
      const mult = this.weatherMode === 'storm' ? 1.45 : 0.95;
      for (let i = 0; i < spd.length; i++) {
        const b = i * 6;
        const dy = spd[i] * mult * dt;
        const dx = windX * dt;
        pos[b] += dx; pos[b + 1] -= dy;
        pos[b + 3] += dx; pos[b + 4] -= dy;
        if (pos[b + 1] < 0.2) {
          const nx = -32 + Math.random() * 62;
          const ny = 18 + Math.random() * 8;
          const nz = -34 + Math.random() * 52;
          const len = this.weatherMode === 'storm' ? 0.95 : 0.60;
          pos[b] = nx; pos[b + 1] = ny; pos[b + 2] = nz;
          pos[b + 3] = nx + windX * 0.07; pos[b + 4] = ny - len; pos[b + 5] = nz + 0.08;
        }
      }
      this._rainLines.geometry.attributes.position.needsUpdate = true;

      for (const r of this._rippleRingPool) {
        r.age += dt * (this.weatherMode === 'storm' ? 2.2 : 1.4);
        if (r.age > 1.0) {
          r.age = 0;
          const rx = -18 + Math.random() * 34;
          const rz = -20 + Math.random() * 24;
          const ry = this.assets._sampleGroundY(rx, rz, 0.5) + 0.04;
          r.mesh.position.set(rx, ry, rz);
        }
        r.mesh.scale.setScalar(0.5 + r.age * 2.8);
        r.mesh.material.opacity = (1.0 - r.age) * 0.42;
      }
    }

    // 3. Animate glowing stormwater runoff directional arrows downslope
    if (this.waterFlowVisible) {
      const p0 = new THREE.Vector3();
      const p1 = new THREE.Vector3();
      const flowSpeedMult = this.weatherMode === 'storm' ? 1.85 : this.weatherMode === 'rain' ? 1.35 : 1.0;
      for (const f of this._flowPulses) {
        f.t = (f.t + f.speed * flowSpeedMult * dt) % 1.0;
        f.curve.getPointAt(f.t, p0);
        f.curve.getPointAt(Math.min(0.999, f.t + 0.03), p1);
        f.mesh.position.copy(p0);
        f.mesh.lookAt(p1);
      }
      const pulse = 0.88 + Math.sin(elapsed * 3.4) * 0.16;
      for (const dr of this._drainRings) dr.scale.setScalar(pulse);
    }
  }
}

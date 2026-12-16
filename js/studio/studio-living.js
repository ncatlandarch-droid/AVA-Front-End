// js/studio/studio-living.js
// Living Campus Engine for AVA Three.js Architectural Studio:
//  1. True Skeletally Animated 3D Humans (MIT Mixamo walk/idle AnimationMixer on rigged 3D dressed models —
//     REAL stepping legs, bending knees, swinging arms, seated 3D bench posture — ZERO face-me gliding!)
//  2. Live Weather Engine (Clear / Mist / Light Rain / Piedmont Storm + glistening wet reflective paving)
//  3. True Topographic Stormwater Flow Visualizer (Monroe Hall downspouts DS2-DS4 to storm drains D1-D7)

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

// Authentic North Carolina A&T State University campus community personas
// (predominantly Black / African American students, faculty & staff in Aggie Blue, Gold, & academic attire)
const NCAT_PERSONAS = {
  avaturn: {
    role: 'Engineering Student',
    skinHex: 0x5c3823, hairHex: 0x16110e,
    topHex: 0x004684, bottomHex: 0x1f2937, shoeHex: 0xe5e7eb // NC A&T Aggie Blue top, charcoal jeans
  },
  brunette: {
    role: 'Landscape Arch Student',
    skinHex: 0x6e442b, hairHex: 0x18120e,
    topHex: 0xd99b1e, bottomHex: 0x17253a, shoeHex: 0x1e242c // Aggie Gold sweater, navy trousers
  },
  avatarsdk: {
    role: 'Campus Staff / Advisor',
    skinHex: 0x4f301e, hairHex: 0x14100d,
    topHex: 0x0c3466, bottomHex: 0x8a7d68, shoeHex: 0x22262e // Aggie Navy polo, stone khakis
  },
  rpm2: {
    role: 'Student Studying (Plaza)',
    skinHex: 0x653d26, hairHex: 0x17120f,
    topHex: 0x004684, bottomHex: 0x303846, shoeHex: 0xe2e4e8 // Aggie Blue shirt, slate pants
  },
  male: {
    role: 'Faculty Professor (Shaded)',
    skinHex: 0x5a3621, hairHex: 0x181310,
    topHex: 0x263244, bottomHex: 0x1e2530, shoeHex: 0x1c1e22 // Crisp Charcoal Faculty Blazer & slacks
  },
  female: {
    role: 'Student (Braids)',
    skinHex: 0x7d5840, hairHex: 0x16110e,
    tintHex: 0x8ea2ba // Muted Aggie Slate-Gold athletic student set
  }
};

function normBoneKey(name) {
  return String(name || '').replace(/^mixamorig:?/i, '').toLowerCase();
}

function captureTPoseRig(root, armLiftDeg = 0) {
  root.updateMatrixWorld(true);
  const bones = [];
  const byKey = new Map();
  root.traverse((o) => {
    if (!o.isBone) return;
    bones.push(o);
    const k = normBoneKey(o.name);
    if (!byKey.has(k)) byKey.set(k, o);
  });

  // Normalize A-pose models (e.g. ReadyPlayerMe 60deg, Pablo 72deg) up into true T-pose
  // so world-space deltas from T-pose Mixamo source clips map 1:1 with zero rib clipping!
  if (armLiftDeg > 0) {
    const rad = THREE.MathUtils.degToRad(armLiftDeg);
    const axisZ = new THREE.Vector3(0, 0, 1);
    const applyLift = (key, sign) => {
      const b = byKey.get(key);
      if (!b || !b.parent) return;
      const pW = b.parent.getWorldQuaternion(new THREE.Quaternion());
      const cW = b.getWorldQuaternion(new THREE.Quaternion());
      const tW = new THREE.Quaternion().setFromAxisAngle(axisZ, sign * rad).multiply(cW);
      b.quaternion.copy(pW.clone().invert().multiply(tW));
      root.updateMatrixWorld(true);
    };
    applyLift('leftarm', +1);
    applyLift('rightarm', -1);
  }

  const restWorldQ = new Map();
  const restLocalQ = new Map();
  const nonBoneParentWorldQ = new Map();
  for (const b of bones) {
    const k = normBoneKey(b.name);
    if (!restWorldQ.has(k)) restWorldQ.set(k, b.getWorldQuaternion(new THREE.Quaternion()));
    restLocalQ.set(b, b.quaternion.clone());
    if (b.parent && !b.parent.isBone) {
      nonBoneParentWorldQ.set(b, b.parent.getWorldQuaternion(new THREE.Quaternion()));
    }
  }
  return { bones, byKey, restWorldQ, restLocalQ, nonBoneParentWorldQ };
}

// Rest-pose world-space delta retargeter:
// Q_target(b, t) = [Q_src(b, t) * Q_src0(b)^-1] * Q_target0(b)
// Works cleanly across mismatched bind axes (xbot identity vs Mixamo/RPM 180deg Z legs vs Armature 90deg X)!
function bakeWorldDeltaClip(sourceScene, sourceClip, targetScene, armLiftDeg = 0, label = 'clip') {
  if (!sourceScene || !sourceClip || !targetScene) return null;

  const srcClone = SkeletonUtils.clone(sourceScene);
  const srcRig = captureTPoseRig(srcClone, 0);

  const tgtClone = SkeletonUtils.clone(targetScene);
  const tgtRig = captureTPoseRig(tgtClone, armLiftDeg);

  // Sample clip at 24 fps across its full loop duration
  const dur = Math.max(0.25, sourceClip.duration);
  const nFrames = Math.max(16, Math.min(48, Math.round(dur * 24) + 1));
  const times = new Float32Array(nFrames);
  const valuesByBone = new Map();
  const prevQByBone = new Map();
  for (const b of tgtRig.bones) {
    valuesByBone.set(b, new Float32Array(nFrames * 4));
  }

  const srcMixer = new THREE.AnimationMixer(srcClone);
  const srcAct = srcMixer.clipAction(sourceClip);
  srcAct.play();

  const tmpParentW = new THREE.Quaternion();
  const tmpQS = new THREE.Quaternion();
  const tmpDelta = new THREE.Quaternion();
  const tmpQT = new THREE.Quaternion();
  const tmpLocal = new THREE.Quaternion();

  for (let f = 0; f < nFrames; f++) {
    const t = (f / (nFrames - 1)) * dur;
    times[f] = t;
    srcMixer.setTime(t === dur ? dur - 0.0001 : t);
    srcClone.updateMatrixWorld(true);

    const frameWorldQ = new Map();
    for (const b of tgtRig.bones) {
      if (frameWorldQ.has(b.parent)) {
        tmpParentW.copy(frameWorldQ.get(b.parent));
      } else if (b.parent) {
        b.parent.getWorldQuaternion(tmpParentW);
      } else {
        tmpParentW.identity();
      }

      const key = normBoneKey(b.name);
      const srcBone = srcRig.byKey.get(key);
      const srcRest = srcRig.restWorldQ.get(key);
      const tgtRest = tgtRig.restWorldQ.get(key);

      if (srcBone && srcRest && tgtRest) {
        srcBone.getWorldQuaternion(tmpQS);
        tmpDelta.copy(tmpQS).multiply(srcRest.clone().invert());
        tmpQT.copy(tmpDelta).multiply(tgtRest);
      } else {
        tmpQT.copy(tmpParentW).multiply(tgtRig.restLocalQ.get(b));
      }

      frameWorldQ.set(b, tmpQT.clone());
      tmpLocal.copy(tmpParentW).invert().multiply(tmpQT).normalize();

      // Keep quaternion hemisphere continuous across consecutive frames to prevent SLERP 360deg flips
      const prev = prevQByBone.get(b);
      if (prev && prev.dot(tmpLocal) < 0) {
        tmpLocal.set(-tmpLocal.x, -tmpLocal.y, -tmpLocal.z, -tmpLocal.w);
      }
      prevQByBone.set(b, tmpLocal.clone());

      const arr = valuesByBone.get(b);
      const off = f * 4;
      arr[off] = tmpLocal.x;
      arr[off + 1] = tmpLocal.y;
      arr[off + 2] = tmpLocal.z;
      arr[off + 3] = tmpLocal.w;
    }
  }

  srcMixer.uncacheClip(sourceClip);
  const tracks = [];
  for (const b of tgtRig.bones) {
    tracks.push(new THREE.QuaternionKeyframeTrack(`${b.name}.quaternion`, times, valuesByBone.get(b)));
  }
  return new THREE.AnimationClip(label, dur, tracks);
}

// Apply world-space delta Euler poses (character facing +Z, +Y up, +X left) cleanly from T-pose reference
function applyWorldDeltaPose(rig, worldDeltas) {
  const frameWorldQ = new Map();
  const tmpParentW = new THREE.Quaternion();
  const tmpQT = new THREE.Quaternion();
  const tmpLocal = new THREE.Quaternion();

  for (const b of rig.bones) {
    if (frameWorldQ.has(b.parent)) {
      tmpParentW.copy(frameWorldQ.get(b.parent));
    } else if (rig.nonBoneParentWorldQ?.has(b)) {
      tmpParentW.copy(rig.nonBoneParentWorldQ.get(b));
    } else {
      tmpParentW.identity();
    }

    const key = normBoneKey(b.name);
    const deltaQ = worldDeltas[key];
    const tgtRest = rig.restWorldQ.get(key);
    if (deltaQ && tgtRest) {
      tmpQT.copy(deltaQ).multiply(tgtRest);
    } else {
      tmpQT.copy(tmpParentW).multiply(rig.restLocalQ.get(b));
    }

    frameWorldQ.set(b, tmpQT.clone());
    tmpLocal.copy(tmpParentW).invert().multiply(tmpQT).normalize();
    b.quaternion.copy(tmpLocal);
  }
}

export class StudioLiving {
  constructor(studioScene, studioAssets) {
    this.studio = studioScene;
    this.assets = studioAssets;
    this.scene = studioScene.scene;
    this.loader = new GLTFLoader();

    this.peopleGroup = new THREE.Group();
    this.weatherGroup = new THREE.Group();
    this.snowGroup = new THREE.Group();
    this.snowBlanketGroup = new THREE.Group();
    this.waterFlowGroup = new THREE.Group();
    this.circulationGroup = new THREE.Group();
    this.scene.add(this.peopleGroup);
    this.scene.add(this.weatherGroup);
    this.scene.add(this.snowGroup);
    this.scene.add(this.snowBlanketGroup);
    this.scene.add(this.waterFlowGroup);
    this.scene.add(this.circulationGroup);

    // Exclude thin particles & flow ribbons from GTAO; real 3D skeletal people KEEP real contact AO shadows!
    this.studio.excludeFromAmbientOcclusion?.(this.weatherGroup);
    this.studio.excludeFromAmbientOcclusion?.(this.snowGroup);
    this.studio.excludeFromAmbientOcclusion?.(this.waterFlowGroup);
    this.studio.excludeFromAmbientOcclusion?.(this.circulationGroup);

    this.peopleDensity = 6;
    this.peopleStyle = 'dressed'; // 'dressed' | 'alabaster' | 'bronze'
    this.weatherMode = 'clear';   // 'clear' | 'mist' | 'rain' | 'storm' | 'snow'
    this.snowDepthIn = 0.0;       // 0.0 .. 6.0 inches snow accumulation
    this.snowAutoAccum = true;
    this.waterFlowVisible = false;
    this.circulationVisible = false;

    this._walkers = [];
    this._sitters = [];
    this._mixers = [];
    this._actorTemplates = {};
    this._walkClipRaw = null;
    this._idleClipRaw = null;
    this._rainLines = null;
    this._rainPositions = null;
    this._rainSpeeds = null;
    this._snowPoints = null;
    this._snowPositions = null;
    this._snowMeta = null;
    this._snowLawnOverlays = [];
    this._snowSavedMats = new WeakMap();
    this._rippleRingPool = [];
    this._flowPulses = [];
    this._drainRings = [];
    this._waterUniforms = {
      uTime: { value: 0 },
      uIntensity: { value: 1.0 }
    };
    this._wetSavedMats = new WeakMap();

    this.waterFlowGroup.visible = false;
    this.weatherGroup.visible = false;
    this.snowGroup.visible = false;
    this.snowBlanketGroup.visible = false;
    this.circulationGroup.visible = false;
    this._pinchRings = [];
    this.onSnowDepthChanged = null;
  }

  init() {
    this._buildRainSystem();
    this._buildSnowSystem();
    this._buildStormwaterFlow();
    this._buildCirculationOverlay();
    this._loadAndBuildRiggedPeople().catch((err) => {
      console.warn('[StudioLiving] 3D actors load warning:', err.message);
    });
    this.studio.onFrame((dt, elapsed) => this._update(dt, elapsed));
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 1. REAL SKELETALLY ANIMATED 3D WALKING & SITTING HUMANS (ZERO FACE-ME!)
  // ═══════════════════════════════════════════════════════════════════════════
  async _loadAndBuildRiggedPeople() {
    const actors = this.assets.meta?.actors3D;
    if (!actors) return;

    const [animGltf, avaturnGltf, brunetteGltf, avatarsdkGltf, rpm2Gltf, femaleGltf, maleGltf] = await Promise.all([
      this.loader.loadAsync(`${actors.anims}?v=17`),
      this.loader.loadAsync(`${actors.avaturn}?v=17`),
      this.loader.loadAsync(`${actors.brunette}?v=17`),
      this.loader.loadAsync(`${actors.avatarsdk}?v=17`),
      this.loader.loadAsync(`${actors.rpm2}?v=17`),
      this.loader.loadAsync(`${actors.female}?v=17`),
      this.loader.loadAsync(`${actors.male}?v=17`)
    ]);

    const anims = animGltf.animations || [];
    this._walkClipRaw = anims.find((a) => a.name.toLowerCase() === 'walk') || anims[0] || null;
    this._idleClipRaw = anims.find((a) => a.name.toLowerCase() === 'idle') || null;

    // 6 genuinely distinct, photorealistically dressed 3D individuals (ZERO clones or duplicates!)
    this._actorTemplates = {
      avaturn: {
        scene: avaturnGltf.scene,
        targetH: 1.76,
        armLiftDeg: 0,
        keepOriginalLook: true,
        walkClip: bakeWorldDeltaClip(animGltf.scene, this._walkClipRaw, avaturnGltf.scene, 0, 'walk_avaturn')
      },
      brunette: {
        scene: brunetteGltf.scene,
        targetH: 1.68,
        armLiftDeg: 0,
        keepOriginalLook: true,
        walkClip: bakeWorldDeltaClip(animGltf.scene, this._walkClipRaw, brunetteGltf.scene, 0, 'walk_brunette')
      },
      avatarsdk: {
        scene: avatarsdkGltf.scene,
        targetH: 1.78,
        armLiftDeg: 0,
        keepOriginalLook: true,
        walkClip: bakeWorldDeltaClip(animGltf.scene, this._walkClipRaw, avatarsdkGltf.scene, 0, 'walk_avatarsdk')
      },
      rpm2: {
        scene: rpm2Gltf.scene,
        targetH: 1.77,
        armLiftDeg: 45,
        keepOriginalLook: true,
        walkClip: bakeWorldDeltaClip(animGltf.scene, this._walkClipRaw, rpm2Gltf.scene, 45, 'walk_rpm2')
      },
      female: {
        scene: femaleGltf.scene,
        targetH: 1.66,
        armLiftDeg: 0,
        keepOriginalLook: false,
        walkClip: bakeWorldDeltaClip(animGltf.scene, this._walkClipRaw, femaleGltf.scene, 0, 'walk_female')
      },
      male: {
        scene: maleGltf.scene,
        targetH: 1.80,
        armLiftDeg: 45,
        keepOriginalLook: false,
        walkClip: bakeWorldDeltaClip(animGltf.scene, this._walkClipRaw, maleGltf.scene, 45, 'walk_male')
      }
    };

    this._buildPeople();
    this.setPeopleDensity(this.peopleDensity);
    this.setPeopleStyle(this.peopleStyle);
  }

  _spawnRiggedActor(kind, seedIdx, isSeated) {
    const tpl = this._actorTemplates[kind] || this._actorTemplates.brunette;
    const model = SkeletonUtils.clone(tpl.scene);
    const dressedMats = new Map();

    // Normalize rendered character height cleanly to real-world human meters with feet flush at Y=0
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    const rawH = Math.max(0.01, box.max.y - box.min.y);
    const normScale = tpl.targetH / rawH;

    const pivot = new THREE.Group();
    model.scale.multiplyScalar(normScale);
    model.position.y = -box.min.y * normScale;
    pivot.add(model);

    // Style each unique rigged individual as an authentic NC A&T State University student, faculty, or staff member
    // (predominantly Black / African American campus community wearing Aggie Blue, Gold, & crisp academic attire)
    const persona = NCAT_PERSONAS[kind] || NCAT_PERSONAS.brunette;
    model.traverse((obj) => {
      if (!obj.isMesh) return;
      const objName = (obj.name || '').toLowerCase();
      if (kind === 'male' && objName.includes('headwear')) {
        obj.visible = false;
        return;
      }
      obj.castShadow = true;
      obj.receiveShadow = true;
      obj.frustumCulled = false; // Essential for SkinnedMesh animation stability!
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      const cloned = mats.map((m) => {
        const cm = m.clone();
        const mName = (cm.name || '').toLowerCase();
        const fullKey = `${objName} ${mName}`;
        if (kind === 'female') {
          if (cm.color) cm.color.setHex(persona.tintHex);
          cm.roughness = Math.max(0.62, cm.roughness ?? 0.74);
          cm.metalness = 0.0;
        } else if (fullKey.includes('eye') || fullKey.includes('teeth') || fullKey.includes('tongue') || fullKey.includes('glass')) {
          cm.roughness = Math.max(0.25, cm.roughness ?? 0.35);
        } else if (fullKey.includes('hair') || fullKey.includes('beard') || fullKey.includes('lash')) {
          cm.color.setHex(persona.hairHex);
          cm.roughness = 0.86;
          cm.metalness = 0.0;
        } else if (fullKey.includes('skin') || fullKey.includes('head') || fullKey.includes('body')) {
          // Rich natural melanin skin-tone calibration preserving facial features & daylight shading
          cm.color.setHex(persona.skinHex).lerp(new THREE.Color(0xffffff), 0.14);
          cm.roughness = 0.66;
          cm.metalness = 0.0;
        } else if (fullKey.includes('top') || fullKey.includes('look_0')) {
          cm.map = null;
          cm.emissiveMap = null;
          cm.color.setHex(persona.topHex);
          cm.roughness = 0.82;
          cm.metalness = 0.0;
        } else if (fullKey.includes('bottom')) {
          cm.map = null;
          cm.emissiveMap = null;
          cm.color.setHex(persona.bottomHex);
          cm.roughness = 0.86;
          cm.metalness = 0.0;
        } else if (fullKey.includes('foot') || fullKey.includes('shoe')) {
          cm.map = null;
          cm.color.setHex(persona.shoeHex);
          cm.roughness = 0.65;
          cm.metalness = 0.0;
        }
        cm.envMapIntensity = 0.42;
        cm.needsUpdate = true;
        return cm;
      });
      obj.material = Array.isArray(obj.material) ? cloned : cloned[0];
      dressedMats.set(obj, obj.material);
    });

    const holder = new THREE.Group();
    holder.add(pivot);
    holder.userData.modelRoot = model;
    holder.userData.pivot = pivot;
    holder.userData.dressedMats = dressedMats;

    if (!isSeated && tpl.walkClip) {
      const mixer = new THREE.AnimationMixer(model);
      this._mixers.push(mixer);
      const action = mixer.clipAction(tpl.walkClip);
      action.play();
      action.time = (seedIdx * 0.37) % Math.max(0.5, tpl.walkClip.duration);
      holder.userData.mixer = mixer;
      holder.userData.walkAction = action;
    } else if (isSeated) {
      // Capture T-pose reference BEFORE holder is rotated into scene so world-space seated deltas are exact!
      const sitRig = captureTPoseRig(model, tpl.armLiftDeg);
      holder.userData.sitRig = sitRig;
      pivot.updateMatrixWorld(true);
      const hipsBone = sitRig.byKey.get('hips');
      const hipsY = hipsBone ? hipsBone.getWorldPosition(new THREE.Vector3()).y : tpl.targetH * 0.52;
      // Drop pivot so bent seated thighs rest flush on top of the concrete seat wall front lip
      // and calves/shoes dangle cleanly out in front of the limestone edge without clipping!
      pivot.position.y = -(hipsY - 0.06);
      pivot.position.z = 0.22;
      this._applySeatedBonePose(holder, 0, seedIdx);
    }

    return holder;
  }

  _buildPeople() {
    const walkPaths = this.assets.meta?.walkPaths || [];
    const seatAnchors = this.assets.meta?.seatingAnchors || [];

    const curves = walkPaths.map((p) => {
      const pts = p.points.map((v) => new THREE.Vector3(v[0], v[1], v[2]));
      return new THREE.CatmullRomCurve3(pts, false);
    });

    // Strictly ONE instance per unique human model — ZERO duplicate clones!
    const walkerRoster = [
      { kind: 'avaturn',   pathIdx: 1, u: 0.34, dir: 1,  speed: 1.12 },
      { kind: 'brunette',  pathIdx: 2, u: 0.46, dir: -1, speed: 1.06 },
      { kind: 'avatarsdk', pathIdx: 0, u: 0.40, dir: 1,  speed: 1.15 },
      { kind: 'female',    pathIdx: 4, u: 0.52, dir: -1, speed: 1.04 }
    ];

    walkerRoster.forEach((spec, i) => {
      if (!curves.length) return;
      const curve = curves[spec.pathIdx % curves.length];
      const len = Math.max(4, curve.getLength());
      const fig = this._spawnRiggedActor(spec.kind, i + 1, false);
      this.peopleGroup.add(fig);
      if (fig.userData.walkAction) {
        fig.userData.walkAction.timeScale = spec.speed / 1.18;
      }
      this._walkers.push({
        fig,
        curve,
        len,
        u: spec.u,
        dir: spec.dir,
        speed: spec.speed,
        phase: i * 1.4
      });
    });

    // 2 unique seated individuals on prime foreground limestone seat walls (East middle tier & East upper wall)
    const sitterRoster = [
      { kind: 'rpm2', anchorIdx: 3 },
      { kind: 'male', anchorIdx: 1 }
    ];
    sitterRoster.forEach((spec, i) => {
      const s = seatAnchors[spec.anchorIdx] || seatAnchors[i];
      if (!s) return;
      const fig = this._spawnRiggedActor(spec.kind, i + 10, true);
      fig.position.set(s.xyz[0], s.xyz[1] + 0.02, s.xyz[2]);
      fig.rotation.y = s.yawRad;
      this.peopleGroup.add(fig);
      this._sitters.push({ fig, baseYaw: s.yawRad, phase: i * 1.3 });
    });
  }

  setPeopleDensity(count) {
    this.peopleDensity = Math.max(0, Math.min(6, Number(count) || 0));
    // Interleave unique walkers and unique sitters cleanly from 0..6 (ZERO duplicates!)
    const nSit = this.peopleDensity >= 4 ? 2 : this.peopleDensity >= 2 ? 1 : 0;
    const nWalk = Math.max(0, this.peopleDensity - nSit);
    this._walkers.forEach((w, idx) => { w.fig.visible = idx < nWalk; });
    this._sitters.forEach((s, idx) => { s.fig.visible = idx < nSit; });
  }

  setPeopleStyle(styleKey) {
    if (!['dressed', 'alabaster', 'bronze'].includes(styleKey)) return;
    this.peopleStyle = styleKey;
    const alabMat = styleKey === 'alabaster'
      ? new THREE.MeshStandardMaterial({ color: 0xeef2f6, roughness: 0.48, metalness: 0.02, envMapIntensity: 0.55 })
      : null;
    const bronzeMat = styleKey === 'bronze'
      ? new THREE.MeshStandardMaterial({ color: 0x5c4a38, roughness: 0.42, metalness: 0.45, envMapIntensity: 0.85 })
      : null;

    const apply = (fig) => {
      const dressed = fig.userData.dressedMats;
      if (!dressed) return;
      for (const [mesh, origMat] of dressed.entries()) {
        mesh.material = styleKey === 'dressed' ? origMat : (alabMat || bronzeMat);
      }
    };
    this._walkers.forEach((w) => apply(w.fig));
    this._sitters.forEach((s) => apply(s.fig));
  }

  _applySeatedBonePose(fig, elapsed, phase) {
    const rig = fig.userData.sitRig;
    if (!rig) return;
    const breath = Math.sin(elapsed * 1.15 + phase) * 0.018;
    const headYaw = Math.sin(elapsed * 0.42 + phase) * 0.22;
    const q = (rx, ry, rz) => new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ'));

    // World-space delta rotations from T-pose (+Z forward, +Y up, +X character-left):
    // Thighs lifted horizontally forward (-1.45 rad around X), shins hanging vertically (+0.08 rad),
    // arms dropped naturally beside ribs and forearms resting comfortably over thighs!
    const deltas = {
      hips: q(-0.04, 0, 0),
      spine: q(0.06 + breath, 0, 0),
      spine1: q(0.04 + breath * 0.5, 0, 0),
      spine2: q(0.02, 0, 0),
      neck: q(-0.03, headYaw * 0.35, 0),
      head: q(-0.02, headYaw, 0),
      leftupleg: q(-1.45, 0.11, 0),
      rightupleg: q(-1.43, -0.11, 0),
      leftleg: q(0.06, 0.06, 0),
      rightleg: q(0.14, -0.06, 0),
      leftfoot: q(0.05, 0.06, 0),
      rightfoot: q(0.10, -0.06, 0),
      leftarm: q(-0.28, 0.06, -1.28),
      rightarm: q(-0.28, -0.06, 1.28),
      leftforearm: q(-1.05, -0.35, -1.16),
      rightforearm: q(-1.05, 0.35, 1.16)
    };
    applyWorldDeltaPose(rig, deltas);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 2. LIVE WEATHER ENGINE (FALLING RAIN STREAKS + WET REFLECTIVE PAVING)
  // ═══════════════════════════════════════════════════════════════════════════
  _buildRainSystem() {
    const N = 1500;
    const positions = new Float32Array(N * 6);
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
    const mat = new THREE.LineBasicMaterial({ color: 0xdbeafe, transparent: true, opacity: 0.42, depthWrite: false });
    this._rainLines = new THREE.LineSegments(geo, mat);
    this._rainPositions = positions;
    this._rainSpeeds = speeds;
    this.weatherGroup.add(this._rainLines);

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

  _createSnowflakeTexture() {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
    g.addColorStop(0.35, 'rgba(244, 250, 255, 0.92)');
    g.addColorStop(0.72, 'rgba(218, 236, 255, 0.38)');
    g.addColorStop(1.0, 'rgba(200, 226, 255, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _buildSnowSystem() {
    // 1. 2,800 soft bokeh swirling 3D snowflakes across Inspiration Courtyard, Monroe & McNair
    const N = 2800;
    const positions = new Float32Array(N * 3);
    const meta = new Float32Array(N * 4); // [fallSpeed, swayAmp, swayFreq, phase]
    for (let i = 0; i < N; i++) {
      positions[i * 3]     = -38 + Math.random() * 76;
      positions[i * 3 + 1] = 0.4 + Math.random() * 27.6;
      positions[i * 3 + 2] = -44 + Math.random() * 78;
      meta[i * 4]     = 1.15 + Math.random() * 1.35; // gentle terminal velocity (m/s)
      meta[i * 4 + 1] = 0.25 + Math.random() * 0.55; // horizontal wind flutter amplitude
      meta[i * 4 + 2] = 0.55 + Math.random() * 0.95; // flutter frequency
      meta[i * 4 + 3] = Math.random() * Math.PI * 2; // phase offset
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const snowTex = this._createSnowflakeTexture();
    const mat = new THREE.PointsMaterial({
      map: snowTex,
      color: 0xffffff,
      size: 0.21,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.90,
      depthWrite: false
    });
    this._snowPoints = new THREE.Points(geo, mat);
    this._snowPoints.frustumCulled = false;
    this._snowPositions = positions;
    this._snowMeta = meta;
    this.snowGroup.add(this._snowPoints);

    // 2. Volumetric Snow Blanket Overlay on courtyard lawns (conforms to terrain + Wave 1 sculpting!)
    this._snowBlanketMat = new THREE.MeshStandardMaterial({
      color: 0xf1f6fc,
      roughness: 0.80,
      metalness: 0.02,
      envMapIntensity: 0.62,
      transparent: true,
      opacity: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      side: THREE.DoubleSide
    });
    for (const lawnMesh of (this.assets.lawnMeshes || [])) {
      const overlay = new THREE.Mesh(lawnMesh.geometry, this._snowBlanketMat);
      overlay.position.copy(lawnMesh.position);
      overlay.rotation.copy(lawnMesh.rotation);
      overlay.scale.copy(lawnMesh.scale);
      overlay.receiveShadow = true;
      overlay.castShadow = false;
      this.snowBlanketGroup.add(overlay);
      this._snowLawnOverlays.push({ overlay, src: lawnMesh });
    }
  }

  _applySnowAccumulation(depthIn) {
    const dIn = THREE.MathUtils.clamp(Number(depthIn) || 0, 0, 6.0);
    this.snowDepthIn = dIn;
    const norm = Math.min(1, dIn / 4.0); // 4 in = full lush white blanket

    // Update volumetric lawn snow blanket (rises physically with depth in meters!)
    const hasSnow = dIn > 0.05;
    this.snowBlanketGroup.visible = hasSnow;
    if (this._snowBlanketMat) {
      this._snowBlanketMat.opacity = hasSnow ? THREE.MathUtils.clamp(0.28 + norm * 0.72, 0, 0.98) : 0.0;
      this._snowBlanketMat.needsUpdate = true;
    }
    const liftM = hasSnow ? (0.025 + Math.min(0.11, dIn * 0.017)) : 0;
    for (const item of this._snowLawnOverlays) {
      item.overlay.position.y = item.src.position.y + liftM;
    }

    // Frost walks, seat walls, stairs, awnings & building roofs — keeping 'covered' paving under awnings DRY!
    const frostColor = new THREE.Color(0xdce8f6);
    const applyFrost = (mesh, factor) => {
      const mat = mesh.material;
      if (!mat || !mat.isMeshStandardMaterial) return;
      if (!this._snowSavedMats.has(mat)) {
        this._snowSavedMats.set(mat, {
          colorHex: mat.color.getHex(),
          emissiveHex: mat.emissive ? mat.emissive.getHex() : 0x000000,
          emissiveIntensity: mat.emissiveIntensity ?? 1.0,
          roughness: mat.roughness
        });
      }
      const orig = this._snowSavedMats.get(mat);
      const amt = norm * factor;
      if (amt > 0.01) {
        mat.color.setHex(orig.colorHex).lerp(new THREE.Color(0xf6faff), amt * 0.85);
        if (mat.emissive) {
          mat.emissive.setHex(orig.emissiveHex).lerp(frostColor, amt * 0.42);
          mat.emissiveIntensity = THREE.MathUtils.lerp(orig.emissiveIntensity, 0.48, amt);
        }
        mat.roughness = THREE.MathUtils.lerp(orig.roughness, 0.82, amt);
      } else {
        mat.color.setHex(orig.colorHex);
        if (mat.emissive) {
          mat.emissive.setHex(orig.emissiveHex);
          mat.emissiveIntensity = orig.emissiveIntensity;
        }
        mat.roughness = orig.roughness;
      }
      mat.needsUpdate = true;
    };

    for (const mesh of (this.assets.partMeshes || [])) {
      const cat = mesh.userData.partInfo?.category;
      if (cat === 'covered') continue; // Sheltered beneath blue awnings -> stays dry & snow-free!
      if (cat === 'walks') applyFrost(mesh, 0.58);
      else if (cat === 'seating' || cat === 'stairs') applyFrost(mesh, 0.72);
      else if (cat === 'awnings') applyFrost(mesh, 0.52);
    }

    // Lightly frost building rooftops (Monroe & McNair roofs) while keeping brick facades crisp!
    for (const mesh of (this.assets.contextMeshes || [])) {
      if ((mesh.name || '').toLowerCase().includes('roof')) {
        applyFrost(mesh, 0.92);
      }
    }

    // Update surrounding terrain apron snow cover smoothly
    this.assets.setApronSnowCover?.(norm);
  }

  setSnowDepth(depthIn, { userManual = false } = {}) {
    if (userManual) this.snowAutoAccum = false;
    this._applySnowAccumulation(depthIn);
    this.onSnowDepthChanged?.(this.snowDepthIn);
  }

  _applyWetPaving(wetness) {
    // Drive GPU world-space Fresnel rain puddles smoothly across concrete/brick/bluestone paving!
    this.assets.setPavingWetness?.(wetness);
    for (const mesh of this.assets.partMeshes) {
      const cat = mesh.userData.partInfo?.category;
      if (!['walks', 'covered', 'seating', 'stairs'].includes(cat)) continue;
      const mat = mesh.material;
      if (!mat || !mat.isMeshStandardMaterial) continue;
      if (!this._wetSavedMats.has(mat)) {
        this._wetSavedMats.set(mat, {
          roughness: mat.roughness,
          envMapIntensity: mat.envMapIntensity ?? 0.42,
          colorHex: mat.color.getHex()
        });
      }
      const orig = this._wetSavedMats.get(mat);
      if (wetness > 0.01) {
        // Keep base roughness satin so GPU mirror puddles (0.04) pop dramatically against damp paving!
        mat.roughness = THREE.MathUtils.lerp(orig.roughness, cat === 'walks' ? 0.42 : 0.24, wetness);
        mat.envMapIntensity = THREE.MathUtils.lerp(orig.envMapIntensity, 1.95, wetness);
        mat.color.setHex(orig.colorHex).lerp(new THREE.Color(0x94a3b8), wetness * 0.18);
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
    const isSnow = mode === 'snow';

    this.weatherGroup.visible = isRain;
    this.snowGroup.visible = isSnow;
    if (this._rainLines) this._rainLines.material.opacity = isStorm ? 0.58 : 0.34;

    if (isRain || isMist || isSnow) {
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
      } else if (isSnow) {
        this.studio.sunLight.intensity = 1.15;
        this.studio.sunLight.color.setHex(0xe8f2ff);
        this.studio.hemiLight.intensity = 1.05;
        this.studio.hemiLight.color.setHex(0xe2eef8);
        this.studio.hemiLight.groundColor.setHex(0x9fb0c2);
        this.studio.scene.fog.color.setHex(0xd6e3f0);
        this.studio.scene.fog.density = 0.0042;
      } else {
        this.studio.scene.fog.color.setHex(0xcbd7e3);
        this.studio.scene.fog.density = 0.0044;
      }
    } else {
      this.studio.setSkyAndSun(this.studio.solarHour, this.studio.dayOfYear, this.studio.skyPreset === 'overcast' ? 'clear' : this.studio.skyPreset);
      this.studio.setCloudWeather?.('clear');
    }

    this._applyWetPaving(isStorm ? 1.0 : isRain ? 0.72 : 0.0);

    if (isSnow) {
      this.snowAutoAccum = true;
      const startDepth = this.snowDepthIn >= 1.5 ? this.snowDepthIn : 2.5;
      this._applySnowAccumulation(startDepth);
    } else {
      this.snowAutoAccum = false;
      this._applySnowAccumulation(0.0);
    }
    this.onSnowDepthChanged?.(this.snowDepthIn);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 3. STUDIO-GRADE HYDROLOGIC STORMWATER FLOW ENGINE (GLSL RIBBONS + VORTICES)
  // ═══════════════════════════════════════════════════════════════════════════
  _buildTerrainRibbonGeometry(curve, halfWidth, segments = 48) {
    const pts = curve.getSpacedPoints(segments);
    const positions = new Float32Array((segments + 1) * 2 * 3);
    const uvs = new Float32Array((segments + 1) * 2 * 2);
    const indices = [];
    const up = new THREE.Vector3(0, 1, 0);
    const tan = new THREE.Vector3();
    const side = new THREE.Vector3();
    let accumLen = 0;

    for (let i = 0; i <= segments; i++) {
      const p = pts[i];
      if (i > 0) accumLen += p.distanceTo(pts[i - 1]);
      if (i < segments) tan.subVectors(pts[i + 1], p);
      else tan.subVectors(p, pts[i - 1]);
      tan.y = 0;
      if (tan.lengthSq() < 1e-6) tan.set(1, 0, 0);
      tan.normalize();
      side.crossVectors(tan, up).normalize().multiplyScalar(halfWidth);

      const v0 = i * 2;
      const v1 = v0 + 1;
      positions[v0 * 3]     = p.x - side.x;
      positions[v0 * 3 + 1] = p.y;
      positions[v0 * 3 + 2] = p.z - side.z;
      positions[v1 * 3]     = p.x + side.x;
      positions[v1 * 3 + 1] = p.y;
      positions[v1 * 3 + 2] = p.z + side.z;

      // U = cross-ribbon [0..1], V = real-world meters along flow path for consistent chevron spacing!
      uvs[v0 * 2]     = 0.0;
      uvs[v0 * 2 + 1] = accumLen;
      uvs[v1 * 2]     = 1.0;
      uvs[v1 * 2 + 1] = accumLen;

      if (i < segments) {
        const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
        indices.push(a, b, c, b, d, c);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    return { geo, totalLen: Math.max(1, accumLen) };
  }

  _buildStormwaterFlow(customStreamlines = null, sculptedBasins = []) {
    const wf = this.assets.meta?.waterFlow;
    if (!wf) return;
    this.waterFlowGroup.clear();
    this._flowPulses = [];
    this._drainRings = [];

    const u = this._waterUniforms;

    // 1. Custom GLSL Flowing Water Ribbons with crisp downslope directional chevrons & caustic shimmer
    const makeRibbonMat = (isDS, totalLen, isCaptured = false) => new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
      uniforms: {
        uTime: u.uTime,
        uIntensity: u.uIntensity,
        uLen: { value: totalLen },
        uColorCore: { value: new THREE.Color(isCaptured ? 0x10b981 : (isDS ? 0x0284c7 : 0x0ea5e9)) },
        uColorFoam: { value: new THREE.Color(isCaptured ? 0xd1fae5 : (isDS ? 0xe0f2fe : 0xbae6fd)) },
        uSpeed: { value: isDS ? 2.15 : 1.45 },
        uAlpha: { value: isDS ? 0.90 : 0.72 }
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uIntensity;
        uniform float uLen;
        uniform vec3 uColorCore;
        uniform vec3 uColorFoam;
        uniform float uSpeed;
        uniform float uAlpha;
        varying vec2 vUv;
        void main() {
          float edgeDist = abs(vUv.x - 0.5) * 2.0; // 0 at center, 1 at edges
          float edgeMask = 1.0 - smoothstep(0.55, 1.0, edgeDist);
          // Taper start and end of flow ribbon smoothly
          float endFade = smoothstep(0.0, 0.35, vUv.y) * smoothstep(0.0, 0.45, uLen - vUv.y);

          // Crisp downslope directional flow chevrons (pointing toward increasing vUv.y!)
          float flowCoord = vUv.y * 1.15 - uTime * uSpeed * uIntensity;
          float chevWave = fract(flowCoord + edgeDist * 0.42);
          float chevron = smoothstep(0.76, 0.88, chevWave) * (1.0 - smoothstep(0.92, 0.99, chevWave));

          // Secondary shimmering caustic wave
          float caustic = 0.5 + 0.5 * sin(vUv.y * 4.5 - uTime * (uSpeed * 2.4) * uIntensity + sin(vUv.x * 9.0));
          float coreGlow = (1.0 - edgeDist * 0.55) * (0.72 + caustic * 0.28);

          vec3 col = mix(uColorCore, uColorFoam, clamp(chevron * 0.92 + caustic * 0.24, 0.0, 1.0));
          float alpha = edgeMask * endFade * uAlpha * clamp(0.42 + coreGlow * 0.45 + chevron * 0.55, 0.0, 1.0);
          if (alpha < 0.02) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `
    });

    // Glowing droplet tracer pearls gliding cleanly down each flow centerline
    const pearlGeo = new THREE.SphereGeometry(0.095, 10, 8);
    pearlGeo.scale(0.85, 0.55, 2.2); // Hydrodynamic teardrop streak oriented along velocity!

    const lines = Array.isArray(customStreamlines) ? customStreamlines : (wf.streamlines || []);
    for (const s of lines) {
      if (!s.points || s.points.length < 3) continue;
      const isDS = s.kind === 'downspout';
      const isCaptured = !!s.captured;
      // Hug sculpted landform cleanly (+0.09 m / +0.07 m)
      const pts = s.points.map((p) => new THREE.Vector3(p[0], p[1] + (isDS ? 0.10 : 0.08), p[2]));
      const curve = new THREE.CatmullRomCurve3(pts, false);
      const { geo, totalLen } = this._buildTerrainRibbonGeometry(curve, isDS ? 0.25 : 0.15, Math.max(20, pts.length * 3));
      const ribbon = new THREE.Mesh(geo, makeRibbonMat(isDS, totalLen, isCaptured));
      ribbon.renderOrder = 3;
      this.waterFlowGroup.add(ribbon);

      const nDroplets = isDS ? 4 : 2;
      for (let k = 0; k < nDroplets; k++) {
        const dMat = new THREE.MeshBasicMaterial({
          color: isCaptured ? 0xa7f3d0 : (isDS ? 0xf0f9ff : 0xbae6fd),
          transparent: true,
          opacity: 0.92
        });
        const drop = new THREE.Mesh(pearlGeo, dMat);
        this.waterFlowGroup.add(drop);
        this._flowPulses.push({ mesh: drop, curve, t: k / nDroplets, speed: isDS ? 0.30 : 0.20 });
      }
    }

    // 2. Animated Storm Drain Intake Swirl Vortices (D1 - D7)
    const vortexGeo = new THREE.PlaneGeometry(1.35, 1.35);
    vortexGeo.rotateX(-Math.PI / 2);
    const vortexMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { uTime: u.uTime, uIntensity: u.uIntensity },
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform float uTime;
        uniform float uIntensity;
        varying vec2 vUv;
        void main() {
          vec2 p = (vUv - 0.5) * 2.0;
          float r = length(p);
          if (r > 1.0) discard;
          float ang = atan(p.y, p.x);
          // Inward-contracting concentric intake ripples + swirling arms
          float ripple = smoothstep(0.65, 0.95, sin(r * 14.0 + uTime * 3.8 * uIntensity));
          float spiral = 0.5 + 0.5 * sin(ang * 3.0 + r * 7.5 + uTime * 3.2 * uIntensity);
          float outerRing = smoothstep(0.76, 0.88, r) * (1.0 - smoothstep(0.90, 1.0, r));
          float centerDot = 1.0 - smoothstep(0.14, 0.28, r);
          float alpha = clamp((ripple * spiral * (1.0 - r) * 0.75 + outerRing * 0.92 + centerDot * 0.85), 0.0, 0.95);
          vec3 col = mix(vec3(0.02, 0.72, 0.85), vec3(0.88, 0.98, 1.0), clamp(outerRing + centerDot * 0.8 + ripple * 0.3, 0.0, 1.0));
          gl_FragColor = vec4(col, alpha);
        }
      `
    });
    for (const d of (wf.drains || [])) {
      const m = new THREE.Mesh(vortexGeo, vortexMat);
      m.position.set(d.xyz[0], d.xyz[1] + 0.13, d.xyz[2]);
      m.renderOrder = 4;
      this.waterFlowGroup.add(m);
      this._drainRings.push(m);
    }

    // 3. Animated Rain-Garden Retention Pools + Vertical Monroe Downspout Discharge Plumes (DS2-DS4)
    const basinMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { uTime: u.uTime, uIntensity: u.uIntensity },
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform float uTime;
        uniform float uIntensity;
        varying vec2 vUv;
        void main() {
          vec2 p = (vUv - 0.5) * 2.0;
          float r = length(p);
          if (r > 1.0) discard;
          // Outward expanding splash ripples from roof-leader discharge center
          float wave = smoothstep(0.72, 0.96, sin(r * 16.0 - uTime * 3.4 * uIntensity));
          float rim = smoothstep(0.86, 0.93, r) * (1.0 - smoothstep(0.95, 1.0, r));
          float pool = (1.0 - smoothstep(0.15, 0.96, r)) * 0.38;
          vec3 col = mix(vec3(0.05, 0.68, 0.58), vec3(0.68, 0.98, 0.92), clamp(wave * 0.7 + rim, 0.0, 1.0));
          float alpha = clamp(pool + wave * (1.0 - r * 0.7) * 0.48 + rim * 0.90, 0.0, 0.92);
          gl_FragColor = vec4(col, alpha);
        }
      `
    });

    const plumeGeo = new THREE.CylinderGeometry(0.09, 0.22, 4.4, 12, 1, true);
    const plumeMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { uTime: u.uTime, uIntensity: u.uIntensity },
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform float uTime;
        uniform float uIntensity;
        varying vec2 vUv;
        void main() {
          // Downward-rushing sparkling water streaks falling from Monroe Hall roof leader
          float streaks = 0.5 + 0.5 * sin(vUv.x * 37.7 + sin(vUv.y * 8.0));
          float fall = fract(vUv.y * 2.8 + uTime * 2.6 * uIntensity);
          float pulse = smoothstep(0.35, 0.75, fall) * (1.0 - smoothstep(0.82, 0.98, fall));
          float vFade = smoothstep(0.0, 0.12, vUv.y) * smoothstep(1.0, 0.75, vUv.y);
          float alpha = vFade * (0.28 + streaks * pulse * 0.62);
          vec3 col = mix(vec3(0.18, 0.74, 0.96), vec3(0.92, 0.99, 1.0), pulse * streaks);
          gl_FragColor = vec4(col, alpha);
        }
      `
    });

    for (const b of (wf.rainGardenBasins || [])) {
      const r = b.radiusM || 1.85;
      const diskGeo = new THREE.PlaneGeometry(r * 2.0, r * 2.0);
      diskGeo.rotateX(-Math.PI / 2);
      const disk = new THREE.Mesh(diskGeo, basinMat);
      disk.position.set(b.xyz[0], b.xyz[1] + 0.11, b.xyz[2]);
      disk.renderOrder = 3;

      const plume = new THREE.Mesh(plumeGeo, plumeMat);
      plume.position.set(b.xyz[0], b.xyz[1] + 2.25, b.xyz[2] - 0.15);
      plume.renderOrder = 4;

      this.waterFlowGroup.add(disk, plume);
    }

    // 4. Live Sculpted Bioretention Basins (glowing emerald infiltration pools where dug basins capture runoff!)
    for (const sb of (sculptedBasins || [])) {
      const r = sb.radiusM || 1.55;
      const diskGeo = new THREE.PlaneGeometry(r * 2.0, r * 2.0);
      diskGeo.rotateX(-Math.PI / 2);
      const disk = new THREE.Mesh(diskGeo, basinMat);
      disk.position.set(sb.xyz[0], sb.xyz[1] + 0.08, sb.xyz[2]);
      disk.renderOrder = 4;
      this.waterFlowGroup.add(disk);
    }
  }

  rebuildDynamicStormwater(customStreamlines, sculptedBasins = []) {
    const wasVisible = this.waterFlowGroup.visible;
    this._buildStormwaterFlow(customStreamlines, sculptedBasins);
    this.waterFlowGroup.visible = wasVisible;
  }

  setWaterFlowVisible(visible) {
    this.waterFlowVisible = !!visible;
    this.waterFlowGroup.visible = this.waterFlowVisible;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 4. EVIDENCE-BASED S23 PEDESTRIAN CIRCULATION, DESIRE LINES (DL1-DL4) & ADA PINCHES
  //    Source: LDAR 447 Inspiration Courtyard Field Tally (S23: 10 Entry / 7 Cut-Through / 2 Plaza / 1 Shade)
  // ═══════════════════════════════════════════════════════════════════════════
  _buildCirculationOverlay() {
    const walkPaths = this.assets.meta?.walkPaths || [];
    // 1. Busy Perimeter Corridors (85% of S23 field tally: 10 building-entry + 7 outer-edge cut-through)
    const perimMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.44,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    walkPaths.forEach((p, idx) => {
      if (!p.points || p.points.length < 3) return;
      const pts = p.points.map((v) => new THREE.Vector3(v[0], v[1] + 0.14, v[2]));
      const curve = new THREE.CatmullRomCurve3(pts, false);
      const halfW = idx <= 2 ? 0.52 : 0.36; // Heavier weight on Monroe & East/West perimeter loops
      const { geo } = this._buildTerrainRibbonGeometry(curve, halfW, Math.max(20, pts.length * 2));
      const m = new THREE.Mesh(geo, perimMat);
      m.renderOrder = 5;
      this.circulationGroup.add(m);
    });

    // 2. Candidate Desire Lines (DL1 - DL4) from Studio Boards (tables.json AS10 / S15)
    const desireLines = [
      { id: 'DL1', a: [-17.2, -17.5], b: [-10.2, 5.2] }, // NW passage -> South wall (37m, 23% off paving)
      { id: 'DL2', a: [ 16.5, -18.0], b: [ -6.5, 5.2] }, // NE corner -> South wall (40m, 68% off paving past T1)
      { id: 'DL3', a: [ 16.5, -18.0], b: [-17.5, -5.5] }, // NE corner -> West entrance (49m, Graham-to-parking ask)
      { id: 'DL4', a: [-17.5,  -5.5], b: [-10.2, 5.2] }  // West entrance -> South wall (24m, 13% off paving)
    ];
    const dashGeo = new THREE.BoxGeometry(0.18, 0.05, 0.65);
    const dashMat = new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.92 });
    for (const dl of desireLines) {
      const dx = dl.b[0] - dl.a[0];
      const dz = dl.b[1] - dl.a[1];
      const len = Math.hypot(dx, dz);
      const yaw = Math.atan2(dx, dz);
      const steps = Math.max(8, Math.floor(len / 1.35));
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const x = dl.a[0] + dx * t;
        const z = dl.a[1] + dz * t;
        const y = this.assets._sampleLandformY(x, z, 0.8) + 0.09;
        const seg = new THREE.Mesh(dashGeo, dashMat);
        seg.position.set(x, y, z);
        seg.rotation.y = yaw;
        seg.renderOrder = 6;
        this.circulationGroup.add(seg);
      }
    }

    // 3. Modeled ADA Pinch Points (<1.5m two-wheelchair passing width: P1=1.2m, P2=1.4m)
    const pinches = [
      { id: 'P1 (1.2m)', xz: [-2.4, -5.8] },
      { id: 'P2 (1.4m)', xz: [-8.2,  4.4] }
    ];
    const pinchGeo = new THREE.RingGeometry(0.42, 0.66, 24);
    pinchGeo.rotateX(-Math.PI / 2);
    const pinchMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false });
    for (const p of pinches) {
      const y = this.assets._sampleLandformY(p.xz[0], p.xz[1], 0.8) + 0.10;
      const ring = new THREE.Mesh(pinchGeo, pinchMat);
      ring.position.set(p.xz[0], y, p.xz[1]);
      ring.renderOrder = 7;
      this.circulationGroup.add(ring);
      this._pinchRings.push(ring);
    }
  }

  setCirculationVisible(visible) {
    this.circulationVisible = !!visible;
    this.circulationGroup.visible = this.circulationVisible;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // PER-FRAME ANIMATION LOOP
  // ═══════════════════════════════════════════════════════════════════════════
  _update(dt, elapsed) {
    // 1. Advance real skeletal AnimationMixers (real bending knees & swinging arms!)
    for (const m of this._mixers) m.update(dt);

    const tmpPos = new THREE.Vector3();
    const tmpTan = new THREE.Vector3();
    for (const w of this._walkers) {
      if (!w.fig.visible) continue;
      w.u += (w.speed / w.len) * dt * w.dir;
      if (w.u >= 0.99) { w.u = 0.99; w.dir = -1; }
      if (w.u <= 0.01) { w.u = 0.01; w.dir = 1; }
      w.curve.getPointAt(w.u, tmpPos);
      w.curve.getTangentAt(w.u, tmpTan);
      if (w.dir < 0) tmpTan.negate();
      w.fig.position.copy(tmpPos);
      w.fig.rotation.y = Math.atan2(tmpTan.x, tmpTan.z);
    }

    for (const s of this._sitters) {
      if (!s.fig.visible) continue;
      this._applySeatedBonePose(s.fig, elapsed, s.phase);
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
          const ry = this.assets._sampleLandformY(rx, rz, 0.5) + 0.04;
          r.mesh.position.set(rx, ry, rz);
        }
        r.mesh.scale.setScalar(0.5 + r.age * 2.8);
        r.mesh.material.opacity = (1.0 - r.age) * 0.42;
      }
    }

    // 2B. Animate swirling 3D winter snowflakes + gentle real-time accumulation build-up
    if (this.snowGroup.visible && this._snowPoints && this._snowPositions && this._snowMeta) {
      const sp = this._snowPositions;
      const sm = this._snowMeta;
      const n = sm.length / 4;
      for (let i = 0; i < n; i++) {
        const b3 = i * 3;
        const b4 = i * 4;
        const fallSpd = sm[b4];
        const amp = sm[b4 + 1];
        const freq = sm[b4 + 2];
        const ph = sm[b4 + 3];

        sp[b3]     += (-0.42 + Math.sin(elapsed * freq + ph) * amp) * dt;
        sp[b3 + 1] -= fallSpd * dt;
        sp[b3 + 2] += (0.18 + Math.cos(elapsed * freq * 0.8 + ph) * amp * 0.75) * dt;

        if (sp[b3 + 1] < 0.25) {
          sp[b3]     = -38 + Math.random() * 76;
          sp[b3 + 1] = 22 + Math.random() * 6;
          sp[b3 + 2] = -44 + Math.random() * 78;
        }
      }
      this._snowPoints.geometry.attributes.position.needsUpdate = true;

      // Gently accumulate snow from 2.5 -> 4.5 in over ~40s unless user manually scrubbed slider
      if (this.snowAutoAccum && this.snowDepthIn < 4.5) {
        const nextD = Math.min(4.5, this.snowDepthIn + dt * 0.05);
        if (Math.floor(nextD * 10) !== Math.floor(this.snowDepthIn * 10)) {
          this._applySnowAccumulation(nextD);
          this.onSnowDepthChanged?.(this.snowDepthIn);
        } else {
          this.snowDepthIn = nextD;
        }
      }
    }

    // 3. Animate GLSL stormwater flow ribbons, downspout plumes, drain vortices & droplet tracers
    if (this.waterFlowVisible) {
      const p0 = new THREE.Vector3();
      const p1 = new THREE.Vector3();
      const flowSpeedMult = this.weatherMode === 'storm' ? 2.15 : this.weatherMode === 'rain' ? 1.45 : 1.0;
      this._waterUniforms.uTime.value = elapsed;
      this._waterUniforms.uIntensity.value = flowSpeedMult;
      for (const f of this._flowPulses) {
        f.t = (f.t + f.speed * flowSpeedMult * dt) % 1.0;
        f.curve.getPointAt(f.t, p0);
        f.curve.getPointAt(Math.min(0.999, f.t + 0.03), p1);
        f.mesh.position.copy(p0);
        f.mesh.lookAt(p1);
      }
    }

    // 4. Subtle pulse on ADA pinch-point markers when S23 Circulation Overlay is active
    if (this.circulationVisible && this._pinchRings.length) {
      const sc = 0.92 + Math.sin(elapsed * 3.8) * 0.14;
      for (const r of this._pinchRings) r.scale.setScalar(sc);
    }
  }
}

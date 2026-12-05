// js/studio/studio-living.js
// Living Campus Engine for AVA Three.js Architectural Studio:
//  1. True Skeletally Animated 3D Humans (MIT Mixamo walk/idle AnimationMixer on rigged 3D dressed models —
//     REAL stepping legs, bending knees, swinging arms, seated 3D bench posture — ZERO face-me gliding!)
//  2. Live Weather Engine (Clear / Mist / Light Rain / Piedmont Storm + glistening wet reflective paving)
//  3. True Topographic Stormwater Flow Visualizer (Monroe Hall downspouts DS2-DS4 to storm drains D1-D7)

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const FEMALE_WARDROBE_TINTS = [
  0x9baec4, 0xb8a99a, 0x8ea38c, 0xb8969a, 0x8d9db3, 0xc2b59b
];

const MALE_OUTFITS = [
  { top: 0x1b365d, bottom: 0x263142, shoes: 0xd6d3ce, skinTint: 0x6b442b }, // Aggie Navy jacket, dark denim, deep brown skin
  { top: 0x3b4d3e, bottom: 0x8c7d68, shoes: 0x272c35, skinTint: 0x8d5b3c }, // Forest olive, khaki chinos, warm brown skin
  { top: 0x2f3746, bottom: 0x1e293b, shoes: 0xcbc7c0, skinTint: 0x5c3a24 }, // Charcoal hoodie, indigo jeans, rich brown skin
  { top: 0x6b2d3c, bottom: 0x2d343e, shoes: 0x22262d, skinTint: 0xc79572 }, // Burgundy pullover, charcoal slacks, medium tan
  { top: 0x455a70, bottom: 0x7a6c59, shoes: 0xd4d0c8, skinTint: 0x7a4e32 }, // Slate denim overshirt, warm stone pants
  { top: 0xb6862c, bottom: 0x1f2a3c, shoes: 0x262b33, skinTint: 0xdab090 }  // Aggie Gold-ochre sweater, navy trousers
];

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
    this.waterFlowGroup = new THREE.Group();
    this.scene.add(this.peopleGroup);
    this.scene.add(this.weatherGroup);
    this.scene.add(this.waterFlowGroup);

    // Exclude thin particles & flow ribbons from GTAO; real 3D skeletal people KEEP real contact AO shadows!
    this.studio.excludeFromAmbientOcclusion?.(this.weatherGroup);
    this.studio.excludeFromAmbientOcclusion?.(this.waterFlowGroup);

    this.peopleDensity = 6;
    this.peopleStyle = 'dressed'; // 'dressed' | 'alabaster' | 'bronze'
    this.weatherMode = 'clear';   // 'clear' | 'mist' | 'rain' | 'storm'
    this.waterFlowVisible = false;

    this._walkers = [];
    this._sitters = [];
    this._mixers = [];
    this._actorTemplates = {};
    this._walkClipRaw = null;
    this._idleClipRaw = null;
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
    this._buildRainSystem();
    this._buildStormwaterFlow();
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

    // Preserve photorealistic baked clothing/hair/skin on unique scanned models;
    // refine rpm.glb (hide cartoon top-hat + Aggie Navy attire) and softly mute Michelle's neon yellow.
    const femaleTint = FEMALE_WARDROBE_TINTS[seedIdx % FEMALE_WARDROBE_TINTS.length];
    const maleOutfit = MALE_OUTFITS[0]; // Crisp Aggie Navy jacket, dark denim, sneakers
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
        if (tpl.keepOriginalLook) {
          // Keep genuine scanned hair, clothing & skin textures with natural daylight roughness
          cm.roughness = Math.max(0.58, cm.roughness ?? 0.72);
          cm.envMapIntensity = 0.44;
          cm.needsUpdate = true;
        } else if (kind === 'male') {
          if (mName.includes('outfit_top')) {
            cm.map = null;
            cm.emissiveMap = null;
            cm.color.setHex(maleOutfit.top);
            cm.roughness = 0.82;
            cm.metalness = 0.0;
          } else if (mName.includes('outfit_bottom')) {
            cm.map = null;
            cm.emissiveMap = null;
            cm.color.setHex(maleOutfit.bottom);
            cm.roughness = 0.86;
            cm.metalness = 0.0;
          } else if (mName.includes('footwear')) {
            cm.map = null;
            cm.color.setHex(maleOutfit.shoes);
            cm.roughness = 0.65;
            cm.metalness = 0.0;
          } else if (mName.includes('skin') || mName.includes('body')) {
            cm.color.lerp(new THREE.Color(maleOutfit.skinTint), 0.55);
            cm.roughness = 0.68;
          } else if (mName.includes('beard')) {
            cm.color.setHex(0x231b16);
            cm.roughness = 0.85;
          }
          cm.envMapIntensity = 0.42;
          cm.needsUpdate = true;
        } else {
          if (cm.color) cm.color.setHex(femaleTint);
          cm.roughness = Math.max(0.62, cm.roughness ?? 0.74);
          cm.metalness = 0.0;
          cm.envMapIntensity = 0.42;
          cm.needsUpdate = true;
        }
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

  _applyWetPaving(wetness) {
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
    if (this._rainLines) this._rainLines.material.opacity = isStorm ? 0.58 : 0.34;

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
  // 3. TRUE TOPOGRAPHIC STORMWATER RUNOFF VISUALIZER (DOWNSPOUTS -> DRAINS)
  // ═══════════════════════════════════════════════════════════════════════════
  _buildStormwaterFlow() {
    const wf = this.assets.meta?.waterFlow;
    if (!wf) return;

    const dropletGeo = new THREE.ConeGeometry(0.14, 0.42, 8);
    dropletGeo.rotateX(Math.PI * 0.5);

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

      const nArrows = isDS ? 3 : 2;
      for (let k = 0; k < nArrows; k++) {
        const aMat = new THREE.MeshBasicMaterial({ color: isDS ? 0x7dd3fc : 0xe0f2fe });
        const arrow = new THREE.Mesh(dropletGeo, aMat);
        this.waterFlowGroup.add(arrow);
        this._flowPulses.push({ mesh: arrow, curve, t: k / nArrows, speed: isDS ? 0.34 : 0.24 });
      }
    }

    const ringGeo = new THREE.RingGeometry(0.32, 0.48, 24);
    ringGeo.rotateX(-Math.PI / 2);
    for (const d of (wf.drains || [])) {
      const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0x06b6d4, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
      m.position.set(d.xyz[0], d.xyz[1] + 0.08, d.xyz[2]);
      this.waterFlowGroup.add(m);
      this._drainRings.push(m);
    }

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

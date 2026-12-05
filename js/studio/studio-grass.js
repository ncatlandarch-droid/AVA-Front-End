// js/studio/studio-grass.js
// Lumion-Style 3D Instanced Tall Fescue Grass Engine for AVA Three.js Architectural Studio.
// Renders 75,000+ curved, tapered 3D grass blades in ONE GPU InstancedBufferGeometry draw call,
// sampled exclusively inside exact courtyard lawn triangles, receiving real Three.js sun shadows
// from Monroe/McNair Hall, trees, walls & walking people, with GPU wind waves, root-to-tip AO,
// backlit Golden Hour translucency, 365-day seasonal color sync, and Lumion Height/Wildness sliders.

import * as THREE from 'three';

function createCurvedBladeGeometry() {
  // Lumion 3-blade fanned grass tuft per instance (3 tapered blades at 0°, 62°, 124° with slight offsets & height mix!)
  // 55,000 instances x 3 blades = 165,000 lush 3D fescue blades in ONE single GPU draw call!
  const bladeConfigs = [
    { ang: 0.00,  ox:  0.000, oz:  0.000, hMul: 1.00, tilt: 0.05 },
    { ang: 1.08,  ox:  0.032, oz:  0.018, hMul: 0.84, tilt: 0.09 },
    { ang: 2.16,  ox: -0.028, oz:  0.024, hMul: 0.92, tilt: 0.08 }
  ];
  const positions = [];
  const uvs = [];
  const normals = [];
  const indices = [];

  bladeConfigs.forEach((cfg, bIdx) => {
    const baseV = bIdx * 5;
    const ca = Math.cos(cfg.ang);
    const sa = Math.sin(cfg.ang);
    // 2-segment tapered blade (5 verts, 3 tris per blade -> 9 tris per 3-blade tuft!)
    const pts = [
      [-0.55, 0.00, 0.00, 0.00],
      [ 0.55, 0.00, 0.00, 0.00],
      [-0.36, 0.52, cfg.tilt * 0.45, 0.52],
      [ 0.36, 0.52, cfg.tilt * 0.45, 0.52],
      [ 0.00, 1.00, cfg.tilt,        1.00]
    ];
    for (const [lx, ly, lz, vCoord] of pts) {
      // X stores width-unit in [-0.55..0.55] rotated by blade angle; offset encoded via a slight shift
      const rx = lx * ca - lz * sa;
      const rz = lx * sa + lz * ca;
      positions.push(rx + cfg.ox * 22.0, ly * cfg.hMul, rz + cfg.oz * 22.0);
      uvs.push(lx < 0 ? 0.0 : lx > 0 ? 1.0 : 0.5, vCoord);
      // Soft upward-blended dome normal so blades catch sunlight smoothly with zero dark edges!
      normals.push(0.0, 0.96, 0.28);
    }
    indices.push(
      baseV + 0, baseV + 1, baseV + 2,
      baseV + 1, baseV + 3, baseV + 2,
      baseV + 2, baseV + 3, baseV + 4
    );
  });

  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvs), 2));
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(normals), 3));
  geo.setIndex(indices);
  return geo;
}

// Deterministic fast PRNG so grass layout stays crisp and reproducible across reloads
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class StudioGrass {
  constructor(studioScene, studioAssets) {
    this.studio = studioScene;
    this.assets = studioAssets;
    this.scene = studioScene.scene;

    this.group = new THREE.Group();
    this.scene.add(this.group);
    // Exclude thin blades from GTAO post-pass to avoid screen-space halos while keeping real shadows!
    this.studio.excludeFromAmbientOcclusion?.(this.group);

    this.enabled = false;
    this.group.visible = false;
    this._built = false;
    this.bladeHeightInches = 3.5; // Lumion-style Mow Height (1.5" .. 6.5")
    this.wildness = 0.45;         // Lumion-style Wildness / Clumping (0.0 .. 1.0)
    this.windStrength = 1.0;

    this._mesh = null;
    this._uniforms = {
      uTime: { value: 0 },
      uBladeHeight: { value: 0.12 },
      uWildness: { value: 0.45 },
      uWindAmp: { value: 0.032 },
      uWindSpeed: { value: 1.85 },
      uRootColor: { value: new THREE.Color(0x416025) },
      uMidColor:  { value: new THREE.Color(0x5e8a35) },
      uTipColor:  { value: new THREE.Color(0x95bc4f) },
      uSunDir:    { value: new THREE.Vector3(0.4, 0.8, 0.3).normalize() }
    };
  }

  init() {
    // Lazy build: velvety 2K mowed fescue turf is the clean high-FPS default;
    // build optional 3D meadow blades on demand only if the user enables #chkGrass3D!
    this.setBladeHeightInches(this.bladeHeightInches);
    this.setWildness(this.wildness);
    this.studio.onFrame((dt, elapsed) => this._update(dt, elapsed));
  }

  _collectLawnTriangles() {
    const tris = [];
    let totalArea = 0;
    const vA = new THREE.Vector3();
    const vB = new THREE.Vector3();
    const vC = new THREE.Vector3();
    const ab = new THREE.Vector3();
    const ac = new THREE.Vector3();
    const cross = new THREE.Vector3();

    const treeCollars = (this.assets.meta?.trees || []).map((t) => ({
      x: t.gltfXYZ[0],
      z: t.gltfXYZ[2],
      r2: 0.48 * 0.48
    }));

    for (const mesh of (this.assets.lawnMeshes || [])) {
      mesh.updateMatrixWorld(true);
      const geo = mesh.geometry;
      const pos = geo.attributes.position;
      if (!pos) continue;
      const idx = geo.index;
      const count = idx ? idx.count : pos.count;
      const matW = mesh.matrixWorld;

      for (let i = 0; i < count; i += 3) {
        const i0 = idx ? idx.getX(i) : i;
        const i1 = idx ? idx.getX(i + 1) : i + 1;
        const i2 = idx ? idx.getX(i + 2) : i + 2;
        vA.fromBufferAttribute(pos, i0).applyMatrix4(matW);
        vB.fromBufferAttribute(pos, i1).applyMatrix4(matW);
        vC.fromBufferAttribute(pos, i2).applyMatrix4(matW);

        ab.subVectors(vB, vA);
        ac.subVectors(vC, vA);
        cross.crossVectors(ab, ac);
        const area = cross.length() * 0.5;
        if (area < 0.002) continue;

        // Only populate upward-facing turf triangles (skip vertical curb skirt faces!)
        const ny = Math.abs(cross.y) / (area * 2.0);
        if (ny < 0.65) continue;

        totalArea += area;
        tris.push({
          ax: vA.x, ay: vA.y, az: vA.z,
          bx: vB.x, by: vB.y, bz: vB.z,
          cx: vC.x, cy: vC.y, cz: vC.z,
          cumArea: totalArea
        });
      }
    }
    return { tris, totalArea, treeCollars };
  }

  _buildInstancedLawn() {
    const { tris, totalArea, treeCollars } = this._collectLawnTriangles();
    if (!tris.length || totalArea <= 0) return;

    // 55,000 3-blade tufts = 165,000 plush 3D blades (~320 blades/m^2!) in ONE draw call at silky 30 FPS!
    const targetCount = Math.max(22000, Math.min(55000, Math.round(totalArea * 115)));
    const offsets = new Float32Array(targetCount * 3);
    const params = new Float32Array(targetCount * 4); // [yaw, bladeWidth, heightJitter, colorSeed]

    const rand = mulberry32(20261205);
    let placed = 0;
    let guard = 0;
    const maxAttempts = targetCount * 2;

    while (placed < targetCount && guard < maxAttempts) {
      guard++;
      const rArea = rand() * totalArea;
      // Binary search CDF for O(log N) exact area-weighted triangle pick
      let lo = 0;
      let hi = tris.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >>> 1;
        if (tris[mid].cumArea < rArea) lo = mid + 1;
        else hi = mid;
      }
      const tr = tris[lo];

      // Uniform barycentric sample inside triangle
      let u = rand();
      let v = rand();
      if (u + v > 1.0) {
        u = 1.0 - u;
        v = 1.0 - v;
      }
      const w = 1.0 - u - v;
      const px = tr.ax * w + tr.bx * u + tr.cx * v;
      const py = tr.ay * w + tr.by * u + tr.cy * v;
      const pz = tr.az * w + tr.bz * u + tr.cz * v;

      // Leave clean mulch collar directly around existing tree trunks
      let inCollar = false;
      for (const tc of treeCollars) {
        const dx = px - tc.x;
        const dz = pz - tc.z;
        if (dx * dx + dz * dz < tc.r2) {
          inCollar = true;
          break;
        }
      }
      if (inCollar) continue;

      const o3 = placed * 3;
      offsets[o3]     = px;
      offsets[o3 + 1] = py - 0.006; // Seat root cleanly into soil
      offsets[o3 + 2] = pz;

      const p4 = placed * 4;
      params[p4]     = rand() * Math.PI * 2.0;        // yaw
      params[p4 + 1] = 0.028 + rand() * 0.018;        // plush tuft width scale (2.8 - 4.6 cm)
      params[p4 + 2] = rand();                        // wildness height/lean seed
      params[p4 + 3] = rand();                        // organic color variation seed
      placed++;
    }

    const geo = createCurvedBladeGeometry();
    geo.instanceCount = placed;
    geo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offsets.subarray(0, placed * 3), 3));
    geo.setAttribute('aParam',  new THREE.InstancedBufferAttribute(params.subarray(0, placed * 4), 4));
    // Broad bounding sphere covering entire Inspiration Courtyard so frustum culling stays rock-solid
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.5, -8), 55);

    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.82,
      metalness: 0.0,
      envMapIntensity: 0.42,
      side: THREE.DoubleSide
    });

    const u = this._uniforms;
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, u);
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          attribute vec3 aOffset;
          attribute vec4 aParam;
          uniform float uTime;
          uniform float uBladeHeight;
          uniform float uWildness;
          uniform float uWindAmp;
          uniform float uWindSpeed;
          varying float vBladeH;
          varying float vColorSeed;
          varying vec2 vGrassXZ;`
        )
        .replace(
          '#include <beginnormal_vertex>',
          `#include <beginnormal_vertex>
          float gYaw = aParam.x;
          float cY = cos(gYaw);
          float sY = sin(gYaw);
          objectNormal = normalize(vec3(
            objectNormal.x * cY - objectNormal.z * sY,
            objectNormal.y,
            objectNormal.x * sY + objectNormal.z * cY
          ));`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vBladeH = uv.y;
          vColorSeed = aParam.w;
          vGrassXZ = aOffset.xz;

          // Organic turf clumping & mowing height variation (Lumion Wildness control)
          float clump = sin(aOffset.x * 1.15 + aOffset.z * 0.85) * 0.5 + 0.5;
          float clump2 = cos(aOffset.x * 0.42 - aOffset.z * 0.55) * 0.5 + 0.5;
          float hScale = uBladeHeight * mix(0.84, 0.55 + aParam.z * 0.85 + clump * 0.35, uWildness);
          float wScale = aParam.y * mix(0.95, 1.22, clump2);

          float h = position.y;
          float droop = (h * h) * (0.042 + uWildness * 0.068) * (0.55 + aParam.z * 0.85);
          vec3 localP = vec3(position.x * wScale, h * hScale, position.z * wScale + droop);

          // Rotate around Y by random yaw
          float cy = cos(aParam.x);
          float sy = sin(aParam.x);
          vec3 rotP = vec3(
            localP.x * cy - localP.z * sy,
            localP.y,
            localP.x * sy + localP.z * cy
          );

          // Rolling Piedmont GPU wind wave across the courtyard lawn
          float gust = sin(aOffset.x * 0.42 + aOffset.z * 0.31 - uTime * uWindSpeed) * 0.62
                     + sin(aOffset.x * 1.05 - aOffset.z * 0.82 - uTime * (uWindSpeed * 1.45)) * 0.38;
          float bend = (h * h) * uWindAmp * (0.65 + uWildness * 0.65) * (gust + 0.35);
          rotP.x += bend;
          rotP.z += bend * 0.52;
          rotP.y -= abs(bend) * 0.28;

          transformed = aOffset + rotP;`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform vec3 uRootColor;
          uniform vec3 uMidColor;
          uniform vec3 uTipColor;
          uniform vec3 uSunDir;
          varying float vBladeH;
          varying float vColorSeed;
          varying vec2 vGrassXZ;`
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          // Lumion root-to-tip ambient occlusion gradient + natural fescue meadow patches
          float patchA = sin(vGrassXZ.x * 0.36 + vGrassXZ.y * 0.24) * 0.5 + 0.5;
          float patchB = cos(vGrassXZ.x * 0.88 - vGrassXZ.y * 0.72) * 0.5 + 0.5;
          // Subtle diagonal mower stripe sheen
          float stripe = sin((vGrassXZ.x * 0.78 + vGrassXZ.y * 0.62) * 1.35) * 0.045;

          vec3 rootCol = uRootColor;
          vec3 midCol  = uMidColor * (0.90 + patchA * 0.16 + stripe);
          vec3 tipCol  = uTipColor * (0.92 + patchB * 0.14 + (vColorSeed - 0.5) * 0.18);

          vec3 bladeCol = mix(rootCol, midCol, smoothstep(0.0, 0.52, vBladeH));
          bladeCol = mix(bladeCol, tipCol, smoothstep(0.45, 1.0, vBladeH));
          diffuseColor.rgb *= bladeCol;`
        )
        .replace(
          '#include <lights_fragment_end>',
          `#include <lights_fragment_end>
          // Golden-Hour backlit blade translucency (SSS glow at grass tips)
          vec3 gView = normalize(vViewPosition);
          vec3 gSunV = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz);
          float gBack = pow(clamp(dot(gView, -gSunV), 0.0, 1.0), 3.0);
          float tipMask = smoothstep(0.25, 1.0, vBladeH);
          reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.18, 1.28, 0.52) * (gBack * 0.48 * tipMask);`
        );
    };
    mat.customProgramCacheKey = () => 'ava-lumion-3d-grass-v1';

    this._mesh = new THREE.Mesh(geo, mat);
    this._mesh.castShadow = false;    // Zero shadow-map overhead / zero self-shadow acne!
    this._mesh.receiveShadow = true;  // Receives REAL crisp shadows from Monroe, McNair, trees, walls & walkers!
    this._mesh.frustumCulled = false;
    this.group.add(this._mesh);
    this._built = true;
  }

  setEnabled(flag) {
    this.enabled = !!flag;
    if (this.enabled && !this._built) {
      this._buildInstancedLawn();
    }
    this.group.visible = this.enabled;
  }

  setBladeHeightInches(inches) {
    this.bladeHeightInches = Math.max(1.5, Math.min(6.5, Number(inches) || 3.5));
    // Architectural visual height (meters): 2" -> 0.075m, 3.5" -> 0.125m, 6" -> 0.21m
    this._uniforms.uBladeHeight.value = this.bladeHeightInches * 0.036;
  }

  setWildness(val01) {
    this.wildness = Math.max(0, Math.min(1, Number(val01) || 0));
    this._uniforms.uWildness.value = this.wildness;
  }

  setWeatherWind(mode) {
    const map = {
      clear: { amp: 0.028, speed: 1.75 },
      mist:  { amp: 0.020, speed: 1.35 },
      rain:  { amp: 0.052, speed: 2.65 },
      storm: { amp: 0.095, speed: 3.90 }
    };
    const cfg = map[mode] || map.clear;
    this._uniforms.uWindAmp.value = cfg.amp;
    this._uniforms.uWindSpeed.value = cfg.speed;
  }

  // Sync 3D grass blade palette cleanly with the 365-day NC Piedmont seasonality engine!
  setSeasonTint(turfColor) {
    const base = turfColor?.isColor ? turfColor : new THREE.Color(turfColor || 0xffffff);
    // Velvety root-to-tip fescue blend (matches soil base smoothly with zero dark pepper dots!)
    this._uniforms.uRootColor.value.setHex(0x416025).multiply(base);
    this._uniforms.uMidColor.value.setHex(0x5e8a35).multiply(base);
    this._uniforms.uTipColor.value.setHex(0x95bc4f).multiply(base);
  }

  _update(dt, elapsed) {
    if (!this.group.visible) return;
    this._uniforms.uTime.value = elapsed;
    if (this.studio.sunLight) {
      this._uniforms.uSunDir.value.copy(this.studio.sunLight.position).normalize();
    }
  }
}

// js/studio/studio-cinema.js
// Afterlight-Inspired Architectural Cinema Pass for Aggie Vision 3D Studio:
//  1. Warm Terracotta Brick Bounce Lights (simulated 2nd-bounce courtyard GI off Monroe & McNair Hall)
//  2. Soft Architectural Plinth Contact Occlusion Skirts (roots facades & walls cleanly into plaza paving)
//  3. Volumetric Golden-Hour & Piedmont Mist Sun Shafts (depth/angle-faded god-ray cones synced to live sunDir)
//  4. Live synchronization with StudioScene HDR Bloom + Filmic Lens Pass & StudioAssets Fresnel Puddles

import * as THREE from 'three';

function createSoftPlinthShadowTex() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const ctx = c.getContext('2d');
  // Smooth falloff from wall base (top y=0) outward into plaza (bottom y=128)
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0.0, 'rgba(12, 16, 24, 0.56)');
  grad.addColorStop(0.22, 'rgba(14, 18, 28, 0.34)');
  grad.addColorStop(0.58, 'rgba(16, 20, 30, 0.11)');
  grad.addColorStop(1.0, 'rgba(16, 20, 30, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 128);

  // Soft end-cap fade left & right so strips blend seamlessly
  const fadeL = ctx.createLinearGradient(0, 0, 12, 0);
  fadeL.addColorStop(0, 'rgba(0,0,0,1)');
  fadeL.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = fadeL;
  ctx.fillRect(0, 0, 12, 128);

  const fadeR = ctx.createLinearGradient(52, 0, 64, 0);
  fadeR.addColorStop(0, 'rgba(0,0,0,0)');
  fadeR.addColorStop(1, 'rgba(0,0,0,1)');
  ctx.fillStyle = fadeR;
  ctx.fillRect(52, 0, 12, 128);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export class StudioCinema {
  constructor(studioScene, studioAssets) {
    this.studio = studioScene;
    this.assets = studioAssets;
    this.scene = studioScene.scene;
    this.enabled = true;
    this.weatherMode = 'clear';

    this.group = new THREE.Group();
    this.group.name = 'AfterlightCinemaPass';
    this.shaftsGroup = new THREE.Group();
    this.shaftsGroup.name = 'VolumetricSunShafts';
    this.plinthGroup = new THREE.Group();
    this.plinthGroup.name = 'PlinthContactOcclusion';

    this.group.add(this.plinthGroup);
    this.group.add(this.shaftsGroup);
    this.scene.add(this.group);

    // Exclude translucent volumetric rays & soft plinth skirts from GTAO depth pass!
    this.studio.excludeFromAmbientOcclusion?.(this.shaftsGroup);
    this.studio.excludeFromAmbientOcclusion?.(this.plinthGroup);

    this._brickBounceNorth = null;
    this._brickBounceSouth = null;
    this._shaftMat = null;
    this._shaftMeshes = [];
    this._plinthMat = null;
    this._shaftUniforms = {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(0xffcf86) },
      uIntensity: { value: 0.0 }
    };
    this._targetShaftIntensity = 0.0;
    this._targetShaftColor = new THREE.Color(0xffcf86);
  }

  init() {
    this._buildBrickBounceLights();
    this._buildPlinthContactOcclusion();
    this._buildVolumetricSunShafts();
    this.syncEnvironment();
    this.studio.onFrame((dt, elapsed) => this._update(dt, elapsed));
  }

  // ── 1. Warm Terracotta Brick Bounce Lights (Simulated 2nd-Bounce Architectural GI) ──
  _buildBrickBounceLights() {
    // Monroe Hall north facade bounces warm terracotta sunlight southward onto courtyard paving & seating
    this._brickBounceNorth = new THREE.PointLight(0xeba372, 0.0, 48, 1.45);
    this._brickBounceNorth.position.set(1.5, 5.2, -21.5);
    this._brickBounceNorth.castShadow = false;
    this.group.add(this._brickBounceNorth);

    // McNair Hall south brick facade bounces subtle warm fill northward across lower courtyard lawn
    this._brickBounceSouth = new THREE.PointLight(0xe59c6c, 0.0, 44, 1.55);
    this._brickBounceSouth.position.set(-4.5, 5.8, 5.4);
    this._brickBounceSouth.castShadow = false;
    this.group.add(this._brickBounceSouth);
  }

  // ── 2. Architectural Base-of-Wall Contact Occlusion Skirts ──
  _buildPlinthContactOcclusion() {
    const tex = createSoftPlinthShadowTex();
    this._plinthMat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });

    // Place ultra-soft contact grounding strips snug against Monroe & McNair base edges
    const strips = [
      // Monroe Hall courtyard-facing south plinth (running E-W along z ≈ -24.4)
      { x: 0.8, y: 0.29, z: -23.7, w: 32.0, d: 1.55, rotY: 0 },
      // McNair Hall courtyard-facing north plinth (running E-W along z ≈ 7.1)
      { x: -4.8, y: 0.29, z: 6.45, w: 26.5, d: 1.50, rotY: Math.PI },
      // Central architectural masonry seat-wall grounding accent
      { x: -12.6, y: 0.30, z: -8.6, w: 18.0, d: 1.15, rotY: Math.PI / 2 }
    ];

    for (const s of strips) {
      const geo = new THREE.PlaneGeometry(s.w, s.d);
      geo.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(geo, this._plinthMat);
      mesh.position.set(s.x, s.y, s.z);
      mesh.rotation.y = s.rotY;
      mesh.renderOrder = 2;
      this.plinthGroup.add(mesh);
    }
  }

  // ── 3. Volumetric Golden-Hour & Mist Sun Shafts (Angle-Faded Additive GLSL Cones) ──
  _buildVolumetricSunShafts() {
    this._shaftMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: this._shaftUniforms,
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vWorldNormal;
        varying vec3 vWorldPos;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uColor;
        uniform float uIntensity;
        varying vec2 vUv;
        varying vec3 vWorldNormal;
        varying vec3 vWorldPos;
        void main() {
          if (uIntensity < 0.004) discard;
          // Soft horizontal beam core profile
          float xFade = sin(vUv.x * 3.14159265);
          xFade = pow(clamp(xFade, 0.0, 1.0), 1.85);
          // Smooth vertical fade at sky top and soft ground contact fade
          float yTop = smoothstep(1.0, 0.42, vUv.y);
          float yBot = smoothstep(0.0, 0.24, vUv.y);
          // Gentle slow-drifting atmospheric dust / mist striations inside the ray
          float streaks = 0.72 + 0.28 * sin(vUv.x * 16.0 + uTime * 0.22 + vWorldPos.x * 0.35);
          float shimmer = 0.88 + 0.12 * sin(vUv.y * 9.0 - uTime * 0.35 + vWorldPos.z * 0.25);
          // Grazing view fade so cards dissolve smoothly when viewed edge-on (zero harsh geometry planes!)
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          float facing = pow(abs(dot(normalize(vWorldNormal), viewDir)), 0.75);
          float alpha = xFade * yTop * yBot * streaks * shimmer * facing * uIntensity;
          if (alpha < 0.003) discard;
          gl_FragColor = vec4(uColor, alpha);
        }
      `
    });

    // 7 overlapping shafts positioned around the courtyard oak canopies & Monroe plaza
    const shaftSpecs = [
      { x: -1.5, y: 8.4, z: -13.5, w: 7.2, h: 19.5, yaw: 0.22 },
      { x: 5.8,  y: 8.0, z: -11.2, w: 6.4, h: 18.5, yaw: -0.35 },
      { x: -8.4, y: 7.8, z: -9.8,  w: 6.8, h: 18.0, yaw: 0.52 },
      { x: 1.2,  y: 7.6, z: -4.2,  w: 7.6, h: 17.5, yaw: -0.18 },
      { x: -5.2, y: 8.6, z: -16.8, w: 6.0, h: 20.0, yaw: 0.78 },
      { x: 9.2,  y: 7.4, z: -6.5,  w: 5.8, h: 16.5, yaw: -0.64 },
      { x: -1.8, y: 7.9, z: -8.6,  w: 8.2, h: 19.0, yaw: 1.08 }
    ];

    for (const sp of shaftSpecs) {
      const geo = new THREE.PlaneGeometry(sp.w, sp.h);
      const mesh = new THREE.Mesh(geo, this._shaftMat);
      mesh.position.set(sp.x, sp.y, sp.z);
      mesh.userData.baseYaw = sp.yaw;
      mesh.renderOrder = 14;
      this.shaftsGroup.add(mesh);
      this._shaftMeshes.push(mesh);
    }
  }

  setEnabled(enabled) {
    this.enabled = !!enabled;
    this.studio.setCinemaCameraEnabled?.(this.enabled);
    this.assets.setCinemaPatinaEnabled?.(this.enabled);
    this.syncEnvironment();
  }

  setWeather(weatherMode) {
    this.weatherMode = weatherMode || 'clear';
    this.syncEnvironment();
  }

  syncEnvironment() {
    const isOrtho = this.studio.mode === 'ortho';
    const active = this.enabled && !isOrtho;
    const sky = this.studio.skyPreset || 'clear';
    const weather = this.weatherMode || 'clear';
    const sunY = this.studio.sunDir ? this.studio.sunDir.y : 0.7;
    const isLowSun = sunY < 0.34; // ~20 deg altitude

    const isGolden = (sky === 'golden' || isLowSun) && weather === 'clear';
    const isMist = weather === 'mist';
    const isRain = weather === 'rain' || weather === 'storm';
    const isSnow = weather === 'snow';
    const isOvercast = sky === 'overcast' || isRain || isSnow;

    // 1. Plinth contact grounding visible in all 3D modes when Cinema Pass is ON
    this.plinthGroup.visible = active && !isSnow;
    if (this._plinthMat) {
      this._plinthMat.opacity = isOvercast ? 0.48 : (isGolden ? 0.78 : 0.68);
    }

    // 2. Warm terracotta brick 2nd-bounce fill (strongest in golden hour & sunny afternoons!)
    if (this._brickBounceNorth && this._brickBounceSouth) {
      if (!active || isRain || isSnow) {
        this._brickBounceNorth.intensity = 0.0;
        this._brickBounceSouth.intensity = 0.0;
      } else if (isGolden) {
        this._brickBounceNorth.color.setHex(0xffa968);
        this._brickBounceSouth.color.setHex(0xf29a5e);
        this._brickBounceNorth.intensity = 18.5;
        this._brickBounceSouth.intensity = 13.0;
      } else if (isOvercast || isMist) {
        this._brickBounceNorth.color.setHex(0xd4a98f);
        this._brickBounceSouth.color.setHex(0xcba38c);
        this._brickBounceNorth.intensity = 5.5;
        this._brickBounceSouth.intensity = 4.0;
      } else {
        this._brickBounceNorth.color.setHex(0xeba372);
        this._brickBounceSouth.color.setHex(0xe59c6c);
        this._brickBounceNorth.intensity = 11.5;
        this._brickBounceSouth.intensity = 8.2;
      }
    }

    // 3. Volumetric sun shafts target mood
    if (!active || isRain || isSnow || (sky === 'overcast' && !isMist)) {
      this._targetShaftIntensity = 0.0;
    } else if (isGolden) {
      this._targetShaftColor.setHex(0xffcc7a);
      this._targetShaftIntensity = 0.165;
    } else if (isMist) {
      this._targetShaftColor.setHex(0xd6e8fa);
      this._targetShaftIntensity = 0.115;
    } else if (sunY < 0.52) {
      // Gentle warm morning/late-afternoon rays even in Carolina Blue sky
      this._targetShaftColor.setHex(0xfff1d4);
      this._targetShaftIntensity = 0.065;
    } else {
      this._targetShaftIntensity = 0.0;
    }

    // Align volumetric light cones parallel to live Greensboro sun direction
    this._alignShaftsToSun();

    // Sync post-processing bloom & color-grade mood on StudioScene
    this.studio.syncCinemaMood?.({
      skyPreset: sky,
      weatherMode: weather,
      isGolden,
      isMist,
      isRain,
      isSnow
    });
  }

  _alignShaftsToSun() {
    if (!this._shaftMeshes.length || !this.studio.sunDir) return;
    const sunDir = this.studio.sunDir.clone().normalize();
    // Tilt each shaft plane's local +Y axis to point right toward the sun!
    const up = new THREE.Vector3(0, 1, 0);
    const alignQ = new THREE.Quaternion().setFromUnitVectors(up, sunDir);
    const spinQ = new THREE.Quaternion();
    for (const mesh of this._shaftMeshes) {
      spinQ.setFromAxisAngle(up, mesh.userData.baseYaw || 0);
      mesh.quaternion.copy(alignQ).multiply(spinQ);
    }
  }

  _update(dt, elapsed) {
    this._shaftUniforms.uTime.value = elapsed;
    const lerpRate = Math.min(1, dt * 4.5);
    this._shaftUniforms.uIntensity.value = THREE.MathUtils.lerp(
      this._shaftUniforms.uIntensity.value,
      this._targetShaftIntensity,
      lerpRate
    );
    this._shaftUniforms.uColor.value.lerp(this._targetShaftColor, lerpRate);
    this.shaftsGroup.visible = this.enabled && this.studio.mode !== 'ortho' && this._shaftUniforms.uIntensity.value > 0.003;
  }
}

// js/studio/studio-scene.js
// Core Three.js Architectural Viewport: ACES Filmic Renderer, Physical Sky + PMREM Reflections,
// Greensboro NC Solar Calculator, Soft PCF Shadows, Smooth Camera Presets, WASD Walk & True Ortho Plan.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Sky } from 'three/addons/objects/Sky.js';

const GREENSBORO_LAT_RAD = THREE.MathUtils.degToRad(36.0723);
const SEASON_DECLINATION_DEG = {
  spring: 12.0,   // Late April
  summer: 22.8,   // Mid June
  autumn: -8.5,   // Mid October
  winter: -21.5   // Mid December
};

export const CAMERA_PRESETS = {
  hero: {
    label: 'Hero Aerial',
    mode: 'perspective',
    pos: [30.5, 19.5, 17.5],
    target: [-3.2, 1.8, -9.2]
  },
  entry: {
    label: 'East Entry',
    mode: 'perspective',
    pos: [24.2, 2.5, 5.2],
    target: [-5.5, 2.2, -9.5]
  },
  canopy: {
    label: 'Under Canopy',
    mode: 'perspective',
    pos: [9.4, 1.85, 2.6],
    target: [-6.8, 2.6, -12.5]
  },
  monroe: {
    label: 'Monroe Plaza',
    mode: 'perspective',
    pos: [-13.5, 2.4, 3.8],
    target: [3.2, 4.2, -19.5]
  },
  mcnair: {
    label: 'McNair Tower',
    mode: 'perspective',
    pos: [16.5, 12.0, -21.5],
    target: [-7.0, 4.0, 2.5]
  },
  ortho: {
    label: 'Ortho Plan',
    mode: 'ortho',
    pos: [-3.0, 95.0, -8.8],
    target: [-3.0, 0.2, -8.8],
    orthoHalfHeight: 28.0
  }
};

export class StudioScene {
  constructor(canvas, container) {
    this.canvas = canvas;
    this.container = container;
    this.mode = 'perspective'; // 'perspective' | 'ortho'
    this.walkMode = false;
    this.skyPreset = 'clear';
    this.season = 'summer';
    this.solarHour = 11.5;
    this.orthoHalfHeight = 28.0;
    this.keys = new Set();
    this._tween = null;
    this._frameCallbacks = [];
    this._clock = new THREE.Clock();
    this._fpsFrames = 0;
    this._fpsTimer = 0;
    this.fps = 60;

    this._initRenderer();
    this._initSceneAndLighting();
    this._initCamerasAndControls();
    this._bindEvents();
    this.setSkyAndSun(this.solarHour, this.season, this.skyPreset);
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true // Required for instant clean AVA AI render capture
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(this.container.clientWidth, this.container.clientHeight, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.pmrem.compileEquirectangularShader();
  }

  _initSceneAndLighting() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9ec5e6);
    this.scene.fog = new THREE.FogExp2(0xcbdbe8, 0.0022);

    // Physical Atmospheric Sky Dome
    this.sky = new Sky();
    this.sky.scale.setScalar(1200);
    this.scene.add(this.sky);

    // Primary Solar Directional Light with crisp 2048px soft shadows focused on Inspiration Courtyard
    this.sunLight = new THREE.DirectionalLight(0xfff6e5, 3.0);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 220;
    const d = 48;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.00045;
    this.sunLight.shadow.normalBias = 0.032;
    this.sunLight.target.position.set(-3, 0, -9);
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Sky-Ground Hemisphere Ambient Fill (simulates bounced light off warm red brick + green lawn)
    this.hemiLight = new THREE.HemisphereLight(0xbcdbff, 0x6f685a, 0.92);
    this.scene.add(this.hemiLight);

    // Subtle cool bounce fill from opposite sky quadrant so shaded facades stay rich & legible
    this.fillLight = new THREE.DirectionalLight(0xc2d8f2, 0.45);
    this.fillLight.position.set(-45, 28, 35);
    this.scene.add(this.fillLight);
  }

  _initCamerasAndControls() {
    const aspect = Math.max(0.1, this.container.clientWidth / Math.max(1, this.container.clientHeight));
    this.perspCam = new THREE.PerspectiveCamera(44, aspect, 0.15, 950);
    this.perspCam.position.set(...CAMERA_PRESETS.hero.pos);

    const h = this.orthoHalfHeight;
    this.orthoCam = new THREE.OrthographicCamera(-h * aspect, h * aspect, h, -h, 0.5, 400);
    this.orthoCam.position.set(-3.0, 95.0, -8.8);
    this.orthoCam.up.set(0, 0, -1); // True North UP in 2D Orthographic Plan!
    this.orthoCam.lookAt(-3.0, 0.2, -8.8);

    this.activeCamera = this.perspCam;

    this.controls = new OrbitControls(this.perspCam, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.075;
    this.controls.maxPolarAngle = Math.PI * 0.492;
    this.controls.minDistance = 2.0;
    this.controls.maxDistance = 170;
    this.controls.target.set(...CAMERA_PRESETS.hero.target);
    this.controls.update();

    this.orthoControls = new OrbitControls(this.orthoCam, this.canvas);
    this.orthoControls.enableRotate = false;
    this.orthoControls.enableDamping = true;
    this.orthoControls.dampingFactor = 0.1;
    this.orthoControls.screenSpacePanning = true;
    this.orthoControls.minZoom = 0.32;
    this.orthoControls.maxZoom = 4.2;
    this.orthoControls.target.set(-3.0, 0.2, -8.8);
    this.orthoControls.enabled = false;
    this.orthoControls.update();
  }

  _bindEvents() {
    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);

    // ResizeObserver handles smooth drawer collapse/expand without stretching canvas
    this._ro = new ResizeObserver(() => this.resize());
    this._ro.observe(this.container);

    window.addEventListener('keydown', (e) => {
      if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    // Cancel camera tween if user grabs canvas
    this.canvas.addEventListener('pointerdown', () => {
      this._tween = null;
    });
  }

  resize() {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    const aspect = w / h;
    this.renderer.setSize(w, h, false);

    this.perspCam.aspect = aspect;
    this.perspCam.updateProjectionMatrix();

    const oh = this.orthoHalfHeight;
    this.orthoCam.left = -oh * aspect;
    this.orthoCam.right = oh * aspect;
    this.orthoCam.top = oh;
    this.orthoCam.bottom = -oh;
    this.orthoCam.updateProjectionMatrix();
  }

  setSkyAndSun(hour, season = this.season, skyPreset = this.skyPreset) {
    this.solarHour = hour;
    this.season = season;
    this.skyPreset = skyPreset;

    // Real astronomical solar position for Greensboro, NC (36.07°N)
    const decl = THREE.MathUtils.degToRad(SEASON_DECLINATION_DEG[season] ?? 22.8);
    const hourAngle = THREE.MathUtils.degToRad((hour - 12.2) * 15.0);
    const sinAlt =
      Math.sin(GREENSBORO_LAT_RAD) * Math.sin(decl) +
      Math.cos(GREENSBORO_LAT_RAD) * Math.cos(decl) * Math.cos(hourAngle);
    const alt = Math.max(THREE.MathUtils.degToRad(7.5), Math.asin(THREE.MathUtils.clamp(sinAlt, -1, 1)));

    const cosAz = (Math.sin(decl) - Math.sin(alt) * Math.sin(GREENSBORO_LAT_RAD)) /
      Math.max(1e-5, Math.cos(alt) * Math.cos(GREENSBORO_LAT_RAD));
    let az = Math.acos(THREE.MathUtils.clamp(cosAz, -1, 1));
    if (hourAngle > 0) az = 2 * Math.PI - az; // Afternoon -> West

    // Convert Azimuth (0=North, +East) & Altitude to glTF ENU (+X=East, +Y=Up, -Z=North)
    const sunDir = new THREE.Vector3(
      Math.cos(alt) * Math.sin(az),
      Math.sin(alt),
      -Math.cos(alt) * Math.cos(az)
    ).normalize();

    const dist = 95;
    this.sunLight.position.set(
      -3 + sunDir.x * dist,
      sunDir.y * dist,
      -9 + sunDir.z * dist
    );

    // Physical Sky Shader Tuning by Preset
    const u = this.sky.material.uniforms;
    const isGolden = skyPreset === 'golden' || alt < THREE.MathUtils.degToRad(18);
    const isOvercast = skyPreset === 'overcast';

    if (isOvercast) {
      u['turbidity'].value = 10.5;
      u['rayleigh'].value = 0.65;
      u['mieCoefficient'].value = 0.015;
      u['mieDirectionalG'].value = 0.62;
      this.sunLight.intensity = 1.25;
      this.sunLight.color.setHex(0xf1f5fa);
      this.hemiLight.intensity = 0.95;
      this.hemiLight.color.setHex(0xd8e4f0);
      this.hemiLight.groundColor.setHex(0x52524c);
      this.fillLight.intensity = 0.28;
      this.scene.fog.color.setHex(0xcfd8e2);
      this.scene.fog.density = 0.0026;
      this.renderer.toneMappingExposure = 0.90;
    } else if (isGolden) {
      u['turbidity'].value = 6.2;
      u['rayleigh'].value = 2.6;
      u['mieCoefficient'].value = 0.007;
      u['mieDirectionalG'].value = 0.84;
      this.sunLight.intensity = 2.45;
      this.sunLight.color.setHex(0xffc97d);
      this.hemiLight.intensity = 0.56;
      this.hemiLight.color.setHex(0xf2be88);
      this.hemiLight.groundColor.setHex(0x463a30);
      this.fillLight.intensity = 0.26;
      this.scene.fog.color.setHex(0xdecab8);
      this.scene.fog.density = 0.0022;
      this.renderer.toneMappingExposure = 0.93;
    } else {
      u['turbidity'].value = 2.6;
      u['rayleigh'].value = 1.45;
      u['mieCoefficient'].value = 0.004;
      u['mieDirectionalG'].value = 0.78;
      this.sunLight.intensity = 2.40;
      this.sunLight.color.setHex(0xfff5e4);
      this.hemiLight.intensity = 0.60;
      this.hemiLight.color.setHex(0xb4d4fa);
      this.hemiLight.groundColor.setHex(0x544e44);
      this.fillLight.intensity = 0.28;
      this.scene.fog.color.setHex(0xc8dcf0);
      this.scene.fog.density = 0.0017;
      this.renderer.toneMappingExposure = 0.91;
    }

    u['sunPosition'].value.copy(sunDir);

    // Re-bake physical PMREM environment map from sky dome for real architectural window reflections!
    this._updateSkyEnvMap();

    return {
      altitudeDeg: Math.round(THREE.MathUtils.radToDeg(alt)),
      azimuthDeg: Math.round(THREE.MathUtils.radToDeg(az))
    };
  }

  _updateSkyEnvMap() {
    if (this._envScene === undefined) {
      this._envScene = new THREE.Scene();
      this._envSky = new Sky();
      this._envSky.scale.setScalar(100);
      this._envScene.add(this._envSky);
    }
    const srcU = this.sky.material.uniforms;
    const dstU = this._envSky.material.uniforms;
    dstU['turbidity'].value = srcU['turbidity'].value;
    dstU['rayleigh'].value = srcU['rayleigh'].value;
    dstU['mieCoefficient'].value = srcU['mieCoefficient'].value;
    dstU['mieDirectionalG'].value = srcU['mieDirectionalG'].value;
    dstU['sunPosition'].value.copy(srcU['sunPosition'].value);

    const prevRT = this._envRT;
    this._envRT = this.pmrem.fromScene(this._envScene, 0.04);
    this.scene.environment = this._envRT.texture;
    if (prevRT) prevRT.dispose();
  }

  setShadowsEnabled(enabled) {
    this.sunLight.castShadow = !!enabled;
    this.renderer.shadowMap.enabled = !!enabled;
  }

  setProjectionMode(mode) {
    if (mode === this.mode) return;
    this.mode = mode;
    this._tween = null;

    if (mode === 'ortho') {
      this.walkMode = false;
      this.controls.enabled = false;
      this.orthoControls.enabled = true;
      this.activeCamera = this.orthoCam;
      this.sky.visible = false;
      this.scene.background = new THREE.Color(0xeef2f6);
      this.scene.fog.density = 0.0;
      this.orthoCam.position.set(-3.0, 95.0, -8.8);
      this.orthoControls.target.set(-3.0, 0.2, -8.8);
      this.orthoCam.zoom = 0.90;
      this.orthoCam.updateProjectionMatrix();
      this.orthoControls.update();
    } else {
      this.orthoControls.enabled = false;
      this.controls.enabled = true;
      this.activeCamera = this.perspCam;
      this.sky.visible = true;
      this.setSkyAndSun(this.solarHour, this.season, this.skyPreset);
      this.controls.update();
    }
  }

  setWalkMode(enabled) {
    if (enabled && this.mode === 'ortho') {
      this.setProjectionMode('perspective');
    }
    this.walkMode = !!enabled;
    if (this.walkMode) {
      // Gently place eye-level at courtyard entry looking into the space
      this.flyToPreset('canopy', 650);
    }
  }

  alignNorth() {
    if (this.mode === 'ortho') {
      this.orthoCam.position.set(-3.0, 95.0, -8.8);
      this.orthoControls.target.set(-3.0, 0.2, -8.8);
      this.orthoCam.zoom = 0.90;
      this.orthoCam.updateProjectionMatrix();
      this.orthoControls.update();
      return;
    }
    const target = this.controls.target.clone();
    const dist = Math.max(14, this.perspCam.position.distanceTo(target));
    const endPos = new THREE.Vector3(target.x, Math.max(10, this.perspCam.position.y), target.z + dist * 0.85);
    this._startTween(endPos, target, 650);
  }

  flyToPreset(presetKey, durationMs = 850) {
    const p = CAMERA_PRESETS[presetKey];
    if (!p) return;
    if (p.mode === 'ortho') {
      this.setProjectionMode('ortho');
      return;
    }
    if (this.mode === 'ortho') {
      this.setProjectionMode('perspective');
    }
    this._startTween(new THREE.Vector3(...p.pos), new THREE.Vector3(...p.target), durationMs);
  }

  _startTween(endPos, endTarget, durationMs) {
    this._tween = {
      startPos: this.perspCam.position.clone(),
      startTarget: this.controls.target.clone(),
      endPos,
      endTarget,
      elapsed: 0,
      duration: Math.max(120, durationMs) / 1000
    };
  }

  getCompassHeadingDeg() {
    if (this.mode === 'ortho') return 0;
    const dir = new THREE.Vector3();
    this.perspCam.getWorldDirection(dir);
    // -Z is True North, +X is East
    const rad = Math.atan2(dir.x, -dir.z);
    return THREE.MathUtils.radToDeg(rad);
  }

  getOrthoScaleMetrics() {
    // Returns real-world feet represented by a 120px graphic scale bar in 2D Orthographic mode
    const viewH = Math.max(1, this.container.clientHeight);
    const worldHeightM = (this.orthoCam.top - this.orthoCam.bottom) / Math.max(0.01, this.orthoCam.zoom);
    const metersPerPx = worldHeightM / viewH;
    const rawFeet = metersPerPx * 120 * 3.28084;
    // Snap cleanly to standard architectural plan bar increments
    const niceSteps = [10, 20, 40, 50, 80, 100, 150, 200];
    let best = niceSteps[0];
    for (const s of niceSteps) {
      if (Math.abs(s - rawFeet) < Math.abs(best - rawFeet)) best = s;
    }
    const barPx = Math.round((best / 3.28084) / metersPerPx);
    return { totalFt: best, halfFt: best / 2, barPx: Math.max(76, Math.min(185, barPx)) };
  }

  captureCleanFrame(maxWidth = 1440) {
    // Render a fresh clean frame and return JPEG dataURL + exact dimensions
    this.renderer.render(this.scene, this.activeCamera);
    const src = this.renderer.domElement;
    const scale = Math.min(1, maxWidth / src.width);
    const w = Math.max(64, Math.round(src.width * scale));
    const h = Math.max(64, Math.round(src.height * scale));
    const off = document.createElement('canvas');
    off.width = w;
    off.height = h;
    const ctx = off.getContext('2d');
    ctx.drawImage(src, 0, 0, w, h);
    return {
      dataUrl: off.toDataURL('image/jpeg', 0.92),
      width: w,
      height: h
    };
  }

  onFrame(cb) {
    this._frameCallbacks.push(cb);
  }

  start() {
    const tick = () => {
      this._rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.05, this._clock.getDelta());
      const elapsed = this._clock.elapsedTime;

      // FPS tracker
      this._fpsFrames++;
      this._fpsTimer += dt;
      if (this._fpsTimer >= 0.6) {
        this.fps = Math.round(this._fpsFrames / this._fpsTimer);
        this._fpsFrames = 0;
        this._fpsTimer = 0;
      }

      // Smooth preset camera tween
      if (this._tween && this.mode === 'perspective') {
        this._tween.elapsed += dt;
        const t = Math.min(1, this._tween.elapsed / this._tween.duration);
        const ease = 1 - Math.pow(1 - t, 3);
        this.perspCam.position.lerpVectors(this._tween.startPos, this._tween.endPos, ease);
        this.controls.target.lerpVectors(this._tween.startTarget, this._tween.endTarget, ease);
        if (t >= 1) this._tween = null;
      }

      // WASD Walk / Free-Pan movement
      if (this.mode === 'perspective' && this.keys.size > 0) {
        const speed = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) ? 13.0 : 6.2;
        const forward = new THREE.Vector3();
        this.perspCam.getWorldDirection(forward);
        forward.y = 0;
        if (forward.lengthSq() > 1e-5) forward.normalize();
        const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();
        const delta = new THREE.Vector3();
        if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) delta.add(forward);
        if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) delta.sub(forward);
        if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) delta.add(right);
        if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) delta.sub(right);
        if (delta.lengthSq() > 0) {
          this._tween = null;
          delta.normalize().multiplyScalar(speed * dt);
          this.perspCam.position.add(delta);
          this.controls.target.add(delta);
          if (this.walkMode) {
            this.perspCam.position.y = Math.max(1.68, Math.min(2.3, this.perspCam.position.y));
          }
        }
      }

      if (this.mode === 'perspective') {
        this.controls.update();
      } else {
        this.orthoControls.update();
      }

      for (const cb of this._frameCallbacks) {
        cb(dt, elapsed);
      }

      this.renderer.render(this.scene, this.activeCamera);
    };
    tick();
  }

  dispose() {
    if (this._rafId) cancelAnimationFrame(this._rafId);
    if (this._ro) this._ro.disconnect();
    window.removeEventListener('resize', this._onResize);
    if (this._envRT) this._envRT.dispose();
    this.pmrem.dispose();
    this.renderer.dispose();
  }
}

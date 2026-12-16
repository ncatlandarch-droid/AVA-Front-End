// js/studio/studio-scene.js
// Core Three.js Architectural Viewport: ACES Filmic Renderer, Physical Sky + PMREM Reflections,
// Continuous 365-Day Greensboro Solar Calculator, Screen-Space Ambient Occlusion (GTAO),
// Soft PCF Shadows, Smooth Camera Presets, WASD Walk & True Ortho Plan.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { dayOfYearToSolarDeclinationDeg } from './studio-phenology.js?v=14';

// Lightweight Afterlight-inspired photographic grading, optical vignette & anti-banding micro grain
const CINEMA_LENS_SHADER = {
  uniforms: {
    tDiffuse:  { value: null },
    uTime:     { value: 0.0 },
    uWarmth:   { value: 0.05 },   // + warm golden hour, - cool overcast/rain/snow
    uContrast: { value: 1.045 },
    uSat:      { value: 1.04 },
    uVignette: { value: 0.16 },
    uGrain:    { value: 0.009 }
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uWarmth;
    uniform float uContrast;
    uniform float uSat;
    uniform float uVignette;
    uniform float uGrain;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 col = texel.rgb;

      // Subtle architectural color split (warm sunlit highs, rich shadow clarity)
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      vec3 warmTint = vec3(1.0 + uWarmth * 0.14, 1.0 + uWarmth * 0.03, 1.0 - uWarmth * 0.16);
      col *= mix(vec3(1.0), warmTint, smoothstep(0.05, 0.85, luma));

      // Gentle midtone contrast & balanced saturation (preserves HDR range before OutputPass ACES)
      col = max(vec3(0.0), (col - 0.18) * uContrast + 0.18);
      float gLuma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(gLuma), col, uSat);

      // Soft optical lens vignette
      vec2 centered = (vUv - 0.5) * vec2(1.12, 1.0);
      float r2 = dot(centered, centered);
      float vig = 1.0 - smoothstep(0.22, 0.88, r2) * uVignette;
      col *= vig;

      // Subtle animated micro sensor grain (eliminates sky banding cleanly)
      float noise = (hash12(gl_FragCoord.xy + fract(uTime) * 37.0) - 0.5) * uGrain;
      col = max(vec3(0.0), col + vec3(noise));

      gl_FragColor = vec4(col, texel.a);
    }
  `
};

const GREENSBORO_LAT_RAD = THREE.MathUtils.degToRad(36.0723);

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
    pos: [24.2, 3.2, 5.2],
    target: [-5.5, 2.2, -9.5]
  },
  canopy: {
    label: 'Under Canopy',
    mode: 'perspective',
    pos: [9.4, 2.15, 2.6],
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
    this.walkFloorY = 0.25;
    this.skyPreset = 'clear';
    this.dayOfYear = 172; // June 21 Summer Solstice
    this.solarHour = 11.5;
    this.orthoHalfHeight = 28.0;
    this.aoEnabled = true;
    this.cinemaEnabled = true;
    this.bypassPostProcessing = false;
    this._aoExcludedGroups = [];
    this.sunDir = new THREE.Vector3(0.45, 0.82, 0.35).normalize();
    this._hdrEnvMaps = {};
    this._hdrBgMaps = {};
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
    this._initPostProcessing();
    this._bindEvents();
    this.setSkyAndSun(this.solarHour, this.dayOfYear, this.skyPreset);
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(this.container.clientWidth, this.container.clientHeight, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.92;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.localClippingEnabled = true;
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.pmrem.compileEquirectangularShader();
  }

  _initSceneAndLighting() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9ec5e6);
    this.scene.fog = new THREE.FogExp2(0xcbdbe8, 0.0018);

    this.sky = new Sky();
    this.sky.scale.setScalar(3200);
    this.scene.add(this.sky);

    // Painterly Carolina Cumulus Cloud Dome (soft atmospheric sky depth; shifts darker in Rain/Storm!)
    const cloudTex = new THREE.TextureLoader().load('data/models/studio/tex/sky_clouds.png?v=8');
    cloudTex.colorSpace = THREE.SRGBColorSpace;
    cloudTex.wrapS = THREE.RepeatWrapping;
    const cloudGeo = new THREE.SphereGeometry(1400, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.50);
    this.cloudMat = new THREE.MeshBasicMaterial({
      map: cloudTex,
      side: THREE.BackSide,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      fog: false,
      color: 0xffffff
    });
    this.cloudDome = new THREE.Mesh(cloudGeo, this.cloudMat);
    this.cloudDome.position.set(-3, -12, -9);
    this.scene.add(this.cloudDome);
    this._cloudWeather = 'clear';

    this.sunLight = new THREE.DirectionalLight(0xfff5e4, 2.55);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(4096, 4096);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 220;
    const d = 48;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.00035;
    this.sunLight.shadow.normalBias = 0.026;
    this.sunLight.target.position.set(-3, 0, -9);
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.hemiLight = new THREE.HemisphereLight(0xb4d4fa, 0x544e44, 0.62);
    this.scene.add(this.hemiLight);

    this.fillLight = new THREE.DirectionalLight(0xc2d8f2, 0.28);
    this.fillLight.position.set(-45, 28, 35);
    this.scene.add(this.fillLight);
  }

  _initCamerasAndControls() {
    const aspect = Math.max(0.1, this.container.clientWidth / Math.max(1, this.container.clientHeight));
    this.perspCam = new THREE.PerspectiveCamera(44, aspect, 0.25, 3600);
    this.perspCam.position.set(...CAMERA_PRESETS.hero.pos);

    const h = this.orthoHalfHeight;
    this.orthoCam = new THREE.OrthographicCamera(-h * aspect, h * aspect, h, -h, 0.5, 400);
    this.orthoCam.position.set(-3.0, 95.0, -8.8);
    this.orthoCam.up.set(0, 0, -1);
    this.orthoCam.lookAt(-3.0, 0.2, -8.8);

    this.activeCamera = this.perspCam;

    this.controls = new OrbitControls(this.perspCam, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.075;
    this.controls.maxPolarAngle = Math.PI * 0.492;
    this.controls.minDistance = 2.0;
    this.controls.maxDistance = 175;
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

  _initPostProcessing() {
    // Desktop Screen-Space Ambient Occlusion (GTAO) adds realistic dark crevices along seat walls, stairs & brick corners!
    this.composer = null;
    this.gtaoPass = null;
    try {
      const w = Math.max(64, this.container.clientWidth);
      const h = Math.max(64, this.container.clientHeight);
      this.composer = new EffectComposer(this.renderer);
      this.composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
      this.composer.setSize(w, h);

      this.renderPass = new RenderPass(this.scene, this.perspCam);
      this.composer.addPass(this.renderPass);

      this.gtaoPass = new GTAOPass(this.scene, this.perspCam, w, h);
      this.gtaoPass.output = GTAOPass.OUTPUT.Default;
      this.gtaoPass.updateGtaoMaterial({
        radius: 0.72,
        distanceExponent: 1.4,
        thickness: 1.1,
        scale: 1.05,
        samples: 12,
        distanceFallOff: 1.0
      });
      this.gtaoPass.blendIntensity = 0.58;
      // Exclude alpha-cutout foliage/shrub groups from GTAO depth/normal pass so cards NEVER ghost as grey boxes!
      const origGtaoRender = this.gtaoPass.render.bind(this.gtaoPass);
      this.gtaoPass.render = (renderer, writeBuffer, readBuffer, deltaTime, maskActive) => {
        const prevVis = this._aoExcludedGroups.map((g) => g.visible);
        this._aoExcludedGroups.forEach((g) => { g.visible = false; });
        try {
          origGtaoRender(renderer, writeBuffer, readBuffer, deltaTime, maskActive);
        } finally {
          this._aoExcludedGroups.forEach((g, idx) => { g.visible = prevVis[idx]; });
        }
      };
      this.composer.addPass(this.gtaoPass);

      // Afterlight-inspired selective HDR halation bloom (triggers only on sunlit glass, sky rim & wet puddles)
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.20, 0.54, 0.94);
      this.bloomPass.enabled = this.cinemaEnabled;
      this.composer.addPass(this.bloomPass);

      // Photographic lens grading, subtle optical vignette & anti-banding micro grain
      this.cinemaPass = new ShaderPass(CINEMA_LENS_SHADER);
      this.cinemaPass.enabled = this.cinemaEnabled;
      this.composer.addPass(this.cinemaPass);

      this.outputPass = new OutputPass();
      this.composer.addPass(this.outputPass);
    } catch (err) {
      console.warn('[StudioScene] Post-processing composer unavailable, falling back to direct WebGL render:', err.message);
      this.composer = null;
      this.aoEnabled = false;
      this.cinemaEnabled = false;
    }
  }

  _bindEvents() {
    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
    this._ro = new ResizeObserver(() => this.resize());
    this._ro.observe(this.container);

    window.addEventListener('keydown', (e) => {
      if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    this.canvas.addEventListener('pointerdown', () => { this._tween = null; });
  }

  resize() {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    const aspect = w / h;
    this.renderer.setSize(w, h, false);
    if (this.composer) this.composer.setSize(w, h);
    if (this.bloomPass) this.bloomPass.setSize(w, h);

    this.perspCam.aspect = aspect;
    this.perspCam.updateProjectionMatrix();

    const oh = this.orthoHalfHeight;
    this.orthoCam.left = -oh * aspect;
    this.orthoCam.right = oh * aspect;
    this.orthoCam.top = oh;
    this.orthoCam.bottom = -oh;
    this.orthoCam.updateProjectionMatrix();
  }

  excludeFromAmbientOcclusion(group) {
    if (group && !this._aoExcludedGroups.includes(group)) {
      this._aoExcludedGroups.push(group);
    }
  }

  setAmbientOcclusionEnabled(enabled) {
    this.aoEnabled = !!enabled && !!this.composer;
    if (this.gtaoPass) this.gtaoPass.enabled = this.aoEnabled;
  }

  setCinemaCameraEnabled(enabled) {
    this.cinemaEnabled = !!enabled && !!this.composer;
    if (this.bloomPass) this.bloomPass.enabled = this.cinemaEnabled;
    if (this.cinemaPass) this.cinemaPass.enabled = this.cinemaEnabled;
  }

  syncCinemaMood({ isGolden = false, isMist = false, isRain = false, isSnow = false, skyPreset = 'clear' } = {}) {
    if (this.bloomPass) {
      if (isGolden) {
        this.bloomPass.strength = 0.28;
        this.bloomPass.threshold = 0.88;
        this.bloomPass.radius = 0.62;
      } else if (isRain) {
        this.bloomPass.strength = 0.18;
        this.bloomPass.threshold = 0.90;
        this.bloomPass.radius = 0.50;
      } else if (isSnow) {
        this.bloomPass.strength = 0.14;
        this.bloomPass.threshold = 0.98;
        this.bloomPass.radius = 0.45;
      } else if (skyPreset === 'overcast' || isMist) {
        this.bloomPass.strength = 0.15;
        this.bloomPass.threshold = 0.95;
        this.bloomPass.radius = 0.55;
      } else {
        this.bloomPass.strength = 0.20;
        this.bloomPass.threshold = 0.94;
        this.bloomPass.radius = 0.54;
      }
    }
    if (this.cinemaPass?.uniforms) {
      const u = this.cinemaPass.uniforms;
      if (isGolden) {
        u.uWarmth.value = 0.30;
        u.uContrast.value = 1.06;
        u.uSat.value = 1.07;
        u.uVignette.value = 0.20;
      } else if (isRain) {
        u.uWarmth.value = -0.14;
        u.uContrast.value = 1.07;
        u.uSat.value = 1.02;
        u.uVignette.value = 0.19;
      } else if (isSnow) {
        u.uWarmth.value = -0.16;
        u.uContrast.value = 1.03;
        u.uSat.value = 0.98;
        u.uVignette.value = 0.14;
      } else if (isMist || skyPreset === 'overcast') {
        u.uWarmth.value = -0.06;
        u.uContrast.value = 1.03;
        u.uSat.value = 1.00;
        u.uVignette.value = 0.16;
      } else {
        u.uWarmth.value = 0.05;
        u.uContrast.value = 1.045;
        u.uSat.value = 1.04;
        u.uVignette.value = 0.15;
      }
    }
  }

  setSkyAndSun(hour, dayOfYear = this.dayOfYear, skyPreset = this.skyPreset) {
    this.solarHour = hour;
    this.dayOfYear = dayOfYear;
    this.skyPreset = skyPreset;

    const decl = THREE.MathUtils.degToRad(dayOfYearToSolarDeclinationDeg(dayOfYear));
    const hourAngle = THREE.MathUtils.degToRad((hour - 12.2) * 15.0);
    const sinAlt =
      Math.sin(GREENSBORO_LAT_RAD) * Math.sin(decl) +
      Math.cos(GREENSBORO_LAT_RAD) * Math.cos(decl) * Math.cos(hourAngle);
    const alt = Math.max(THREE.MathUtils.degToRad(6.5), Math.asin(THREE.MathUtils.clamp(sinAlt, -1, 1)));

    const cosAz = (Math.sin(decl) - Math.sin(alt) * Math.sin(GREENSBORO_LAT_RAD)) /
      Math.max(1e-5, Math.cos(alt) * Math.cos(GREENSBORO_LAT_RAD));
    let az = Math.acos(THREE.MathUtils.clamp(cosAz, -1, 1));
    if (hourAngle > 0) az = 2 * Math.PI - az;

    const sunDir = new THREE.Vector3(
      Math.cos(alt) * Math.sin(az),
      Math.sin(alt),
      -Math.cos(alt) * Math.cos(az)
    ).normalize();
    this.sunDir.copy(sunDir);

    const dist = 95;
    this.sunLight.position.set(-3 + sunDir.x * dist, sunDir.y * dist, -9 + sunDir.z * dist);

    const u = this.sky.material.uniforms;
    const isGolden = skyPreset === 'golden' || alt < THREE.MathUtils.degToRad(17);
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
      this.scene.fog.density = 0.0024;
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
      this.scene.fog.density = 0.0021;
      this.renderer.toneMappingExposure = 0.93;
    } else {
      u['turbidity'].value = 2.6;
      u['rayleigh'].value = 1.45;
      u['mieCoefficient'].value = 0.004;
      u['mieDirectionalG'].value = 0.78;
      this.sunLight.intensity = 2.45;
      this.sunLight.color.setHex(0xfff5e4);
      this.hemiLight.intensity = 0.60;
      this.hemiLight.color.setHex(0xb4d4fa);
      this.hemiLight.groundColor.setHex(0x544e44);
      this.fillLight.intensity = 0.28;
      this.scene.fog.color.setHex(0xc8dcf0);
      this.scene.fog.density = 0.00085;
      this.renderer.toneMappingExposure = 0.92;
    }

    u['sunPosition'].value.copy(sunDir);
    this._updateCloudAppearance();
    this._updateSkyEnvMap();

    return {
      altitudeDeg: Math.round(THREE.MathUtils.radToDeg(alt)),
      azimuthDeg: Math.round(THREE.MathUtils.radToDeg(az))
    };
  }

  setCloudWeather(weatherMode) {
    this._cloudWeather = weatherMode || 'clear';
    this._updateCloudAppearance();
    this._applyActiveSkyEnvironment();
  }

  _updateCloudAppearance() {
    if (!this.cloudMat) return;
    if (this._cloudWeather === 'storm') {
      this.cloudMat.color.setHex(0x64748b);
      this.cloudMat.opacity = 0.96;
    } else if (this._cloudWeather === 'rain') {
      this.cloudMat.color.setHex(0x8899ad);
      this.cloudMat.opacity = 0.92;
    } else if (this._cloudWeather === 'snow') {
      this.cloudMat.color.setHex(0xe2ecf5);
      this.cloudMat.opacity = 0.92;
    } else if (this._cloudWeather === 'mist' || this.skyPreset === 'overcast') {
      this.cloudMat.color.setHex(0xcbd5e1);
      this.cloudMat.opacity = 0.85;
    } else if (this.skyPreset === 'golden') {
      this.cloudMat.color.setHex(0xffd2a1);
      this.cloudMat.opacity = 0.74;
    } else {
      this.cloudMat.color.setHex(0xffffff);
      this.cloudMat.opacity = 0.70;
    }
  }

  async loadPhotorealHDRIs(envHdris) {
    if (!envHdris) return;
    const rgbe = new RGBELoader();
    const entries = Object.entries(envHdris);
    await Promise.all(entries.map(async ([key, url]) => {
      try {
        const tex = await rgbe.loadAsync(`${url}?v=13`);
        tex.mapping = THREE.EquirectangularReflectionMapping;
        this._hdrBgMaps[key] = tex;
        const rt = this.pmrem.fromEquirectangular(tex);
        this._hdrEnvMaps[key] = rt.texture;
      } catch (err) {
        console.warn(`[StudioScene] HDRI ${key} unavailable:`, err.message);
      }
    }));
    this._applyActiveSkyEnvironment();
  }

  _applyActiveSkyEnvironment() {
    if (this.mode === 'ortho') return;
    const isStormy = this._cloudWeather === 'rain' || this._cloudWeather === 'storm' || this._cloudWeather === 'mist' || this._cloudWeather === 'snow';
    const isGolden = this.skyPreset === 'golden' && !isStormy;
    const isOvercast = this.skyPreset === 'overcast' || isStormy;
    const hdrKey = isGolden ? 'golden' : 'clear';

    if (!isOvercast && this._hdrEnvMaps[hdrKey] && this._hdrBgMaps[hdrKey]) {
      this.scene.environment = this._hdrEnvMaps[hdrKey];
      this.scene.background = this._hdrBgMaps[hdrKey];
      this.scene.backgroundIntensity = isGolden ? 0.92 : 1.0;
      this.scene.environmentIntensity = isGolden ? 0.88 : 0.85;
      this.sky.visible = false;
      if (this.cloudDome) this.cloudDome.visible = false;
    } else {
      this.sky.visible = true;
      if (this.cloudDome) this.cloudDome.visible = true;
      this.scene.background = new THREE.Color(0x9ec5e6);
      this.scene.environmentIntensity = 0.72;
      this._updateSkyEnvMap();
    }
  }

  _updateSkyEnvMap() {
    const isStormy = this._cloudWeather === 'rain' || this._cloudWeather === 'storm' || this._cloudWeather === 'mist' || this._cloudWeather === 'snow';
    const isGolden = this.skyPreset === 'golden' && !isStormy;
    const isOvercast = this.skyPreset === 'overcast' || isStormy;
    const hdrKey = isGolden ? 'golden' : 'clear';
    if (this.mode !== 'ortho' && !isOvercast && this._hdrEnvMaps[hdrKey] && this._hdrBgMaps[hdrKey]) {
      this._applyActiveSkyEnvironment();
      return;
    }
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
      if (this.cloudDome) this.cloudDome.visible = false;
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
      if (this.cloudDome) this.cloudDome.visible = true;
      this.setSkyAndSun(this.solarHour, this.dayOfYear, this.skyPreset);
      this.controls.update();
    }
  }

  setWalkMode(enabled, { skipFly = false, floorY = 0.25 } = {}) {
    if (enabled && this.mode === 'ortho') this.setProjectionMode('perspective');
    this.walkMode = !!enabled;
    this.walkFloorY = Number.isFinite(floorY) ? floorY : 0.25;
    this.controls.minDistance = this.walkMode ? 0.45 : 2.0;
    this.controls.maxPolarAngle = this.walkMode ? Math.PI * 0.64 : Math.PI * 0.492;
    if (this.walkMode && !skipFly) this.flyToPreset('canopy', 650);
  }

  flyToPosition(posArr, targetArr, durationMs = 800, onDone = null) {
    if (this.mode === 'ortho') this.setProjectionMode('perspective');
    this._startTween(new THREE.Vector3(...posArr), new THREE.Vector3(...targetArr), durationMs, onDone);
  }

  flyWaypoints(waypoints, onAllDone = null) {
    if (!Array.isArray(waypoints) || waypoints.length === 0) {
      onAllDone?.();
      return;
    }
    const step = (idx) => {
      const wp = waypoints[idx];
      this.flyToPosition(wp.pos, wp.target, wp.durationMs ?? 750, () => {
        wp.onArrive?.();
        if (idx + 1 < waypoints.length) step(idx + 1);
        else onAllDone?.();
      });
    };
    step(0);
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
    if (this.mode === 'ortho') this.setProjectionMode('perspective');
    this._startTween(new THREE.Vector3(...p.pos), new THREE.Vector3(...p.target), durationMs);
  }

  _startTween(endPos, endTarget, durationMs, onDone = null) {
    this._tween = {
      startPos: this.perspCam.position.clone(),
      startTarget: this.controls.target.clone(),
      endPos,
      endTarget,
      elapsed: 0,
      duration: Math.max(120, durationMs) / 1000,
      onDone
    };
  }

  getCompassHeadingDeg() {
    if (this.mode === 'ortho') return 0;
    const dir = new THREE.Vector3();
    this.perspCam.getWorldDirection(dir);
    return THREE.MathUtils.radToDeg(Math.atan2(dir.x, -dir.z));
  }

  getOrthoScaleMetrics() {
    const viewH = Math.max(1, this.container.clientHeight);
    const worldHeightM = (this.orthoCam.top - this.orthoCam.bottom) / Math.max(0.01, this.orthoCam.zoom);
    const metersPerPx = worldHeightM / viewH;
    const rawFeet = metersPerPx * 120 * 3.28084;
    const niceSteps = [10, 20, 40, 50, 80, 100, 150, 200];
    let best = niceSteps[0];
    for (const s of niceSteps) {
      if (Math.abs(s - rawFeet) < Math.abs(best - rawFeet)) best = s;
    }
    const barPx = Math.round((best / 3.28084) / metersPerPx);
    return { totalFt: best, halfFt: best / 2, barPx: Math.max(76, Math.min(185, barPx)) };
  }

  _renderOnce() {
    // Use GTAO + Afterlight Cinema composer in desktop 3D perspective CAD mode; bypass in 2D Ortho, WebXR stereo, or 3DGS SparkJS Reality Mode!
    if (this.mode === 'perspective' && (this.aoEnabled || this.cinemaEnabled) && this.composer && !this.bypassPostProcessing && !this.renderer.xr.isPresenting) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.activeCamera);
    }
  }

  captureCleanFrame(maxWidth = 1440) {
    this._renderOnce();
    const src = this.renderer.domElement;
    const scale = Math.min(1, maxWidth / src.width);
    const w = Math.max(64, Math.round(src.width * scale));
    const h = Math.max(64, Math.round(src.height * scale));
    const off = document.createElement('canvas');
    off.width = w;
    off.height = h;
    const ctx = off.getContext('2d');
    ctx.drawImage(src, 0, 0, w, h);
    return { dataUrl: off.toDataURL('image/jpeg', 0.92), width: w, height: h };
  }

  onFrame(cb) {
    this._frameCallbacks.push(cb);
  }

  start() {
    const tick = () => {
      this._rafId = requestAnimationFrame(tick);
      if (this.renderer.xr.isPresenting) return;
      const dt = Math.min(0.05, this._clock.getDelta());
      const elapsed = this._clock.elapsedTime;
      if (this.cloudDome && this.cloudDome.visible) {
        this.cloudDome.rotation.y = elapsed * (this._cloudWeather === 'storm' ? 0.012 : 0.0035);
      }

      this._fpsFrames++;
      this._fpsTimer += dt;
      if (this._fpsTimer >= 0.6) {
        this.fps = Math.round(this._fpsFrames / this._fpsTimer);
        this._fpsFrames = 0;
        this._fpsTimer = 0;
      }

      if (this._tween && this.mode === 'perspective') {
        this._tween.elapsed += dt;
        const t = Math.min(1, this._tween.elapsed / this._tween.duration);
        const ease = 1 - Math.pow(1 - t, 3);
        this.perspCam.position.lerpVectors(this._tween.startPos, this._tween.endPos, ease);
        this.controls.target.lerpVectors(this._tween.startTarget, this._tween.endTarget, ease);
        if (t >= 1) {
          const cb = this._tween.onDone;
          this._tween = null;
          cb?.();
        }
      }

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
            const minEye = this.walkFloorY + 1.58;
            const maxEye = this.walkFloorY + 2.35;
            this.perspCam.position.y = Math.max(minEye, Math.min(maxEye, this.perspCam.position.y));
          }
        }
      }

      if (this.mode === 'perspective') this.controls.update();
      else this.orthoControls.update();

      if (this.cinemaPass?.uniforms?.uTime) {
        this.cinemaPass.uniforms.uTime.value = elapsed;
      }
      for (const cb of this._frameCallbacks) cb(dt, elapsed);
      this._renderOnce();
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

// js/studio/studio-assets.js
// Unified Inspiration Courtyard v13 PBR core, Monroe & McNair Hall architectural facades,
// 3D Bare-Earth DSM terrain-matched Pix4D ground apron (zero East-entry slab drop!),
// Clean Architectural PBR Mowed Fescue Turf & Broom Concrete toggle,
// True-scale alpha-cutout botanical foundation & rain-garden beds, and 8 NC Piedmont tree species
// driven by a continuous 365-day Seasonality Engine (true bare deciduous branches in winter!).

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  TREE_SPECIES_META,
  evaluateSpeciesPhenology,
  evaluateTurfAndBedPhenology
} from './studio-phenology.js?v=14';

export { TREE_SPECIES_META };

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
    this.bedsGroup = new THREE.Group();
    this.planRingsGroup = new THREE.Group();

    this.scene.add(this.apronGroup);
    this.scene.add(this.courtyardGroup);
    this.scene.add(this.contextGroup);
    this.scene.add(this.bedsGroup);
    this.bedsGroup.visible = false; // Authentic existing site is clean mowed fescue lawn; proposed concept beds toggleable!
    this.scene.add(this.treesGroup);
    this.scene.add(this.planRingsGroup);
    this.planRingsGroup.visible = false;
    // Keep alpha-cutout foliage & shrubs crisp without GTAO bounding-box halos!
    this.studio.excludeFromAmbientOcclusion?.(this.treesGroup);
    this.studio.excludeFromAmbientOcclusion?.(this.bedsGroup);

    this.partMeshes = [];
    this.landformMeshes = []; // Strictly bare landform surfaces: lawn, walks, covered (NEVER walls, stairs, awnings!)
    this.lawnMeshes = [];
    this.contextMeshes = [];
    this.treeTemplates = {};
    this._treeLoads = {};
    this.existingTrees = {};
    this.plantedTrees = [];
    this.growthYear = 10;
    this.dayOfYear = 172; // June 21
    this.archPbrActive = true;
    this.lawnFinish = 'matte'; // 'matte' (clean smooth architectural lawn) | 'pbr2k' (textured 2K fescue) | 'raw' (Pix4D scan)
    this.planOverlayActive = false;
    this.grass3dActive = false;

    this._rawCourtyardMats = new Map();
    this._archCourtyardMats = new Map();
    this._savedContextMats = new Map();
    this._turfMat = null;
    this._smoothMatteTurfMat = null;
    this._bedLayers = {}; // { shrub, sedge, muhly, perennial }
    this._swayDummy = new THREE.Object3D();
    this._raycaster = new THREE.Raycaster();
    this._pavingWetnessUniform = { value: 0.0 };
    this._cinemaPatinaUniform = { value: 1.0 };
  }

  async loadAll(onProgress = () => {}) {
    onProgress(8, 'Loading v13 site manifest & Pass 1 terrain metadata...');
    const [metaRes, manRes] = await Promise.all([
      fetch('data/models/studio/ic-studio-meta.json?v=21'),
      fetch('data/models/ic-v13-manifest.json?v=21')
    ]);
    this.meta = await metaRes.json();
    this.manifest = await manRes.json();
    // Kick off real CC0 Poly Haven Sky HDRI loading in parallel!
    if (this.meta.envHdris) {
      this.studio.loadPhotorealHDRIs?.(this.meta.envHdris).catch(() => {});
    }
    const partLookup = new Map();
    for (const p of (this.manifest.parts || [])) partLookup.set(p.nodeId, p);

    onProgress(22, 'Streaming 3D terrain-matched Pix4D apron, Courtyard v13 & Monroe/McNair...');
    const [apronGltf, courtyardGltf, contextGltf] = await Promise.all([
      this.loader.loadAsync(this.meta.terrainApron.glbUrl),
      this.loader.loadAsync(this.meta.courtyardGlbUrl),
      this.loader.loadAsync(this.meta.contextGlbUrl)
    ]);

    onProgress(55, 'Draping May 30 2026 Pix4D orthomosaic onto bare-earth terrain mesh...');
    this._mountTerrainApron(apronGltf.scene);
    this._initArchitecturalPbrMaterials();
    this._mountCourtyard(courtyardGltf.scene, partLookup);
    this._mountContextBuildings(contextGltf.scene);

    onProgress(76, 'Loading existing 3D botanical trees & 3-tier winter branch skeletons...');
    // Preload the 2 existing site species first for instant startup, then warm remaining 6 in background!
    await Promise.all([this.ensureTreeTemplate('trident_maple'), this.ensureTreeTemplate('linden')]);
    this._mountExistingTrees();

    onProgress(90, 'Planting true-scale Monroe foundation & seat-wall architectural beds...');
    this._buildArchitecturalPlantingBeds();
    this.setDayOfYear(this.dayOfYear);

    // Warm the remaining 6 NC Piedmont species silently in background so species swaps feel instant
    ['eastern_redbud', 'willow_oak', 'river_birch', 'crape_myrtle', 'southern_magnolia', 'foster_holly']
      .forEach((k) => this.ensureTreeTemplate(k).catch(() => {}));

    this.studio.onFrame((dt, elapsed) => this._animateFoliage(elapsed));
    onProgress(100, 'Architectural Studio ready.');
  }

  _loadRepeatingTex(url, isColor, repeatX = 1, repeatY = 1) {
    const tex = this.texLoader.load(`${url}?v=22`);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = 8;
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _applyVelvetyMowedTurfShader(mat) {
    // Crisp Lumion-grade manicured fescue turf shader:
    //  - Dual-scale rotated anti-tiling (zero grid repetition across large lawns!)
    //  - Subtle diagonal NC A&T campus mower stripes (2.2 m swath width, gentle sheen shift)
    //  - Soft organic micro-tone variation + velvety grazing-angle sunlit fescue scatter
    const studioRef = this.studio;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTurfSunDir = { value: studioRef.sunDir };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vTurfWorldPos;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvTurfWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 uTurfSunDir;\nvarying vec3 vTurfWorldPos;')
        .replace(
          '#include <map_fragment>',
          `#ifdef USE_MAP
            vec4 sampledDiffuseColor = texture2D( map, vMapUv );
            // Dual-scale rotated sample eliminates any visible repeat seam across open lawn panels
            mat2 tRot = mat2(0.7986, -0.6018, 0.6018, 0.7986);
            vec2 tUv2 = tRot * (vMapUv * 0.41) + vec2(0.31, 0.67);
            vec4 sampledAlt = texture2D( map, tUv2 );
            float tBlend = 0.38 * (0.62 + 0.38 * sin(vTurfWorldPos.x * 0.29 + vTurfWorldPos.z * 0.24));
            sampledDiffuseColor.rgb = mix(sampledDiffuseColor.rgb, sampledAlt.rgb, tBlend);
            diffuseColor *= sampledDiffuseColor;
          #endif`
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          // Subtle diagonal NC A&T grounds-crew mower stripes (~2.2 m swath)
          float mowCoord = (vTurfWorldPos.x * 0.78 + vTurfWorldPos.z * 0.62) / 2.2;
          float mowBand = smoothstep(-0.35, 0.35, sin(mowCoord * 3.14159265));
          float stripeGain = mix(0.955, 1.045, mowBand);
          // Gentle natural Piedmont lawn tone undulation (deep lush campus tall fescue — never chartreuse!)
          float lawnM1 = sin(vTurfWorldPos.x * 0.24 + cos(vTurfWorldPos.z * 0.21)) * cos(vTurfWorldPos.z * 0.27);
          float lawnM2 = sin(vTurfWorldPos.x * 0.72 - vTurfWorldPos.z * 0.58) * 0.5;
          float organic = 1.0 + (lawnM1 * 0.6 + lawnM2 * 0.4) * 0.095;
          diffuseColor.rgb *= vec3(organic * stripeGain * 0.82, organic * stripeGain * 0.89, organic * stripeGain * 0.76);`
        )
        .replace(
          '#include <lights_fragment_end>',
          `#include <lights_fragment_end>
          // Velvety grazing-angle sunlit fescue sheen (soft microfiber fuzz look without spiky polygons!)
          vec3 tView = normalize(vViewPosition);
          float tGrazing = pow(1.0 - clamp(dot(geometryNormal, tView), 0.0, 1.0), 2.8);
          vec3 tSunV = normalize((viewMatrix * vec4(uTurfSunDir, 0.0)).xyz);
          float tSunLit = clamp(dot(geometryNormal, tSunV) * 0.7 + 0.3, 0.0, 1.0);
          reflectedLight.directDiffuse += diffuseColor.rgb * vec3(0.88, 1.04, 0.54) * (tGrazing * tSunLit * 0.16);`
        );
    };
    mat.customProgramCacheKey = () => 'ava-velvety-mowed-turf-v23';
  }

  _applyMacroGroundBreakup(mat, strength = 0.14, dualScaleBlend = 0.34, allowPuddles = true) {
    // Lumion + Afterlight-inspired dual-scale anti-tiling shader + world-space patina weathering
    // + dynamic mirror-smooth Fresnel rain puddles on horizontal walks during Rain/Storm!
    const wetnessU = this._pavingWetnessUniform;
    const patinaU = this._cinemaPatinaUniform;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uAvaWetness = wetnessU;
      shader.uniforms.uAvaPatina = patinaU;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vAvaWorldPos;\nvarying float vAvaWorldNormY;')
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
          vAvaWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
          vAvaWorldNormY = normalize(mat3(modelMatrix) * objectNormal).y;`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uAvaWetness;\nuniform float uAvaPatina;\nvarying vec3 vAvaWorldPos;\nvarying float vAvaWorldNormY;')
        .replace(
          '#include <map_fragment>',
          `#ifdef USE_MAP
            vec4 sampledDiffuseColor = texture2D( map, vMapUv );
            // Secondary rotated & scaled lookup eliminates repeating concrete/stone/turf grid tiles!
            mat2 avaRot = mat2(0.7986, -0.6018, 0.6018, 0.7986);
            vec2 avaUv2 = avaRot * (vMapUv * 0.43) + vec2(0.37, 0.71);
            vec4 sampledAlt = texture2D( map, avaUv2 );
            float avaBlendW = ${dualScaleBlend.toFixed(3)} * (0.65 + 0.35 * sin(vAvaWorldPos.x * 0.33 + vAvaWorldPos.z * 0.29));
            sampledDiffuseColor.rgb = mix(sampledDiffuseColor.rgb, sampledAlt.rgb, avaBlendW);
            diffuseColor *= sampledDiffuseColor;
          #endif`
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float avaM1 = sin(vAvaWorldPos.x * 0.27 + cos(vAvaWorldPos.z * 0.23)) * cos(vAvaWorldPos.z * 0.31 - sin(vAvaWorldPos.x * 0.19));
          float avaM2 = sin(vAvaWorldPos.x * 0.78 - vAvaWorldPos.z * 0.64) * 0.5;
          float avaTone = 1.0 + (avaM1 * 0.65 + avaM2 * 0.35) * ${strength.toFixed(3)};
          diffuseColor.rgb *= vec3(avaTone, 1.0 + (avaTone - 1.0) * 0.85, 1.0 + (avaTone - 1.0) * 1.15);

          // World-space architectural concrete patina & hairline 5-ft expansion joint weathering
          float avaFlat = smoothstep(0.62, 0.86, vAvaWorldNormY);
          if (uAvaPatina > 0.5) {
            float jx = abs(fract(vAvaWorldPos.x / 1.524 + 0.5) - 0.5);
            float jz = abs(fract(vAvaWorldPos.z / 1.524 + 0.5) - 0.5);
            float jointMask = (1.0 - smoothstep(0.0, 0.016, min(jx, jz))) * avaFlat;
            float grimeWave = 0.5 + 0.5 * sin(vAvaWorldPos.x * 1.15 + sin(vAvaWorldPos.z * 0.92));
            diffuseColor.rgb *= (1.0 - jointMask * (0.09 + grimeWave * 0.06));
          }

          // Organic Fresnel rain puddles across horizontal micro-depressions when wet
          float avaPuddle = 0.0;
          ${allowPuddles ? `
          if (uAvaWetness > 0.01) {
            float pF1 = sin(vAvaWorldPos.x * 0.42 + cos(vAvaWorldPos.z * 0.38)) * cos(vAvaWorldPos.z * 0.46 - sin(vAvaWorldPos.x * 0.31));
            float pF2 = sin(vAvaWorldPos.x * 1.12 - vAvaWorldPos.z * 0.96) * 0.35;
            float pField = (pF1 * 0.68 + pF2 * 0.32) * 0.5 + 0.5;
            float pThresh = mix(0.74, 0.44, clamp(uAvaWetness, 0.0, 1.0));
            avaPuddle = smoothstep(pThresh, pThresh + 0.14, pField) * avaFlat * clamp(uAvaWetness, 0.0, 1.0);
            // Wet porous stone darkens subtly; standing water pools darken slightly deeper
            diffuseColor.rgb *= mix(1.0, 0.78, uAvaWetness * 0.55 + avaPuddle * 0.45);
          }` : ''}`
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          if (uAvaPatina > 0.5) {
            float patRough = 0.5 + 0.5 * sin(vAvaWorldPos.x * 0.62 - cos(vAvaWorldPos.z * 0.55));
            roughnessFactor = clamp(roughnessFactor * mix(0.86, 1.05, patRough), 0.18, 0.98);
          }
          ${allowPuddles ? `
          if (uAvaWetness > 0.01) {
            // Damp concrete = satin 0.34, standing rain puddles = mirror-smooth 0.04!
            float dampR = mix(roughnessFactor, 0.34, clamp(uAvaWetness, 0.0, 1.0));
            roughnessFactor = mix(dampR, 0.04, avaPuddle);
          }` : ''}`
        )
        .replace(
          '#include <lights_fragment_end>',
          `#include <lights_fragment_end>
          ${allowPuddles ? `
          if (avaPuddle > 0.02) {
            // Grazing-angle Fresnel sky shimmer on mirror rain puddles
            vec3 pView = normalize(vViewPosition);
            float pFresnel = pow(1.0 - clamp(dot(geometryNormal, pView), 0.0, 1.0), 3.4);
            reflectedLight.indirectSpecular += vec3(0.55, 0.66, 0.78) * (avaPuddle * (0.14 + pFresnel * 0.52));
          }` : ''}`
        );
    };
    mat.customProgramCacheKey = () => `ava-antitile-cinema-${strength}-${dualScaleBlend}-${allowPuddles ? 'p' : 'n'}`;
  }

  _applyLeafTranslucencyShader(mat, enableCrownAO = true) {
    // SpeedTree/Lumion-style GPU Radial Inner-Crown Ambient Occlusion + backlit Subsurface Scattering (SSS)!
    const studioRef = this.studio;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uAvaSunDir = { value: studioRef.sunDir };
      if (enableCrownAO) {
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vAvaLocalPos;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAvaLocalPos = position;');
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform vec3 uAvaSunDir;\nvarying vec3 vAvaLocalPos;')
          .replace(
            '#include <color_fragment>',
            `#include <color_fragment>
            float avaYNorm = clamp((vAvaLocalPos.y - 1.8) / 7.5, 0.0, 1.0);
            float avaRNorm = clamp(length(vAvaLocalPos.xz) / 4.6, 0.0, 1.0);
            float avaCrownAO = mix(0.54, 1.02, clamp(avaYNorm * 0.62 + avaRNorm * 0.48, 0.0, 1.0));
            diffuseColor.rgb *= avaCrownAO;`
          );
      } else {
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform vec3 uAvaSunDir;');
      }
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        vec3 avaViewDir = normalize(vViewPosition);
        vec3 avaSunView = normalize((viewMatrix * vec4(uAvaSunDir, 0.0)).xyz);
        float avaBack = pow(clamp(dot(avaViewDir, -avaSunView), 0.0, 1.0), 3.0);
        float avaWrap = clamp(dot(geometryNormal, avaSunView) * 0.45 + 0.55, 0.0, 1.0);
        reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.10, 1.24, 0.56) * (avaBack * 0.42 + avaWrap * 0.12);`
      );
    };
    mat.customProgramCacheKey = () => `ava-leaf-sss-ao-${enableCrownAO ? '1' : '0'}`;
  }

  _initArchitecturalPbrMaterials() {
    const t = this.meta.pbrTextures || {};
    const turfMap = this._loadRepeatingTex(t.turfAlbedo, true);
    const turfNorm = this._loadRepeatingTex(t.turfNormal, false);
    const turfRough = t.turfRough ? this._loadRepeatingTex(t.turfRough, false) : null;
    this._turfMat = new THREE.MeshStandardMaterial({
      map: turfMap,
      normalMap: turfNorm,
      normalScale: new THREE.Vector2(1.12, 1.12),
      roughnessMap: turfRough,
      roughness: turfRough ? 0.96 : 0.92,
      metalness: 0.0,
      envMapIntensity: 0.32,
      side: THREE.DoubleSide
    });
    this._applyVelvetyMowedTurfShader(this._turfMat);

    // Clean Smooth Matte Architectural Lawn (zero rough/grainy texture noise; shows sculpted berms & swales cleanly!)
    this._smoothMatteTurfMat = new THREE.MeshStandardMaterial({
      color: 0x628b42,
      roughness: 0.92,
      metalness: 0.0,
      envMapIntensity: 0.28,
      side: THREE.DoubleSide
    });
    this._smoothMatteTurfMat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vMatteTurfPos;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvMatteTurfPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vMatteTurfPos;')
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          // Subtle diagonal manicured mower sheen + smooth organic tonal warmth (zero noisy grit!)
          float mBand = smoothstep(-0.4, 0.4, sin(((vMatteTurfPos.x * 0.78 + vMatteTurfPos.z * 0.62) / 2.4) * 3.14159265));
          float mGain = mix(0.965, 1.035, mBand);
          float softWave = 1.0 + sin(vMatteTurfPos.x * 0.22 + cos(vMatteTurfPos.z * 0.19)) * 0.045;
          diffuseColor.rgb *= (mGain * softWave);`
        );
    };
    this._smoothMatteTurfMat.customProgramCacheKey = () => 'ava-smooth-matte-turf-v24';

    // 2K Broom-Finish Campus Concrete (default) + Lumion-style Anti-Tiling Shader
    const concMap = this._loadRepeatingTex(t.concreteAlbedo, true);
    const concNorm = this._loadRepeatingTex(t.concreteNormal, false);
    const concRough = t.concreteRough ? this._loadRepeatingTex(t.concreteRough, false) : null;
    this._concreteMat = new THREE.MeshStandardMaterial({
      map: concMap,
      normalMap: concNorm,
      normalScale: new THREE.Vector2(0.72, 0.72),
      roughnessMap: concRough,
      roughness: concRough ? 0.94 : 0.82,
      metalness: 0.0,
      envMapIntensity: 0.42,
      side: THREE.DoubleSide
    });
    this._applyMacroGroundBreakup(this._concreteMat, 0.10, 0.36);

    // 2K Cast Architectural Concrete / Limestone for tiered seat walls
    const limeMap = this._loadRepeatingTex(t.limestoneAlbedo, true);
    const limeNorm = t.limestoneNormal ? this._loadRepeatingTex(t.limestoneNormal, false) : concNorm;
    const limeRough = t.limestoneRough ? this._loadRepeatingTex(t.limestoneRough, false) : null;
    this._limestoneMat = new THREE.MeshStandardMaterial({
      map: limeMap,
      normalMap: limeNorm,
      normalScale: new THREE.Vector2(0.62, 0.62),
      roughnessMap: limeRough,
      roughness: limeRough ? 0.90 : 0.72,
      metalness: 0.02,
      envMapIntensity: 0.46,
      side: THREE.DoubleSide
    });
    this._applyMacroGroundBreakup(this._limestoneMat, 0.09, 0.32);

    // Pre-cache swappable 1K/2K hardscape library texture descriptors
    this._hardscapePresets = {
      concrete:    { label: 'Broom Concrete',    albedo: t.concreteAlbedo,   normal: t.concreteNormal,   rough: t.concreteRough,   repeat: 1.0, tint: 0xffffff },
      aggregate:   { label: 'Exposed Aggregate', albedo: t.aggregateAlbedo,  normal: t.aggregateNormal,  rough: t.aggregateRough,  repeat: 1.4, tint: 0xf4efe8 },
      paver_brick: { label: 'Herringbone Brick', albedo: t.paverBrickAlbedo, normal: t.paverBrickNormal, rough: t.paverBrickRough, repeat: 2.2, tint: 0xffebe2 },
      bluestone:   { label: 'Bluestone Pavers',  albedo: t.bluestoneAlbedo,  normal: t.bluestoneNormal,  rough: t.bluestoneRough,  repeat: 1.8, tint: 0xcbd5e1 }
    };
    this._hardscapeTexCache = {};

    // Crisp institutional red brick & reflective architectural bronze-tinted glazing for Monroe & McNair Hall!
    if (t.brickAlbedo) {
      this._brickMat = new THREE.MeshStandardMaterial({
        map: this._loadRepeatingTex(t.brickAlbedo, true),
        normalMap: t.brickNormal ? this._loadRepeatingTex(t.brickNormal, false) : null,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughnessMap: t.brickRough ? this._loadRepeatingTex(t.brickRough, false) : null,
        roughness: 0.92,
        metalness: 0.0,
        envMapIntensity: 0.35,
        side: THREE.DoubleSide
      });
    }
    if (t.glazingMullion) {
      this._glazingMat = new THREE.MeshStandardMaterial({
        map: this._loadRepeatingTex(t.glazingMullion, true),
        color: 0x3b526b,
        roughness: 0.08,
        metalness: 0.82,
        envMapIntensity: 1.85,
        side: THREE.DoubleSide
      });
    }
    // Authentic weathered ochre-bronze steel for the central AISC Engineering Sculpture (eliminates blown-out white glare!)
    this._sculptureMat = new THREE.MeshStandardMaterial({
      color: 0x9c7b48,
      roughness: 0.54,
      metalness: 0.36,
      envMapIntensity: 0.52,
      side: THREE.DoubleSide
    });
  }

  _mountTerrainApron(apronRoot) {
    const o = this.meta.orthoApron;
    const outerY = this.meta.terrainApron?.outerY ?? 1.0;

    // 1. Subtle distant architectural horizon ground plane (tucked slightly below apron perimeter)
    const horizonGeo = new THREE.CircleGeometry(460, 64);
    horizonGeo.rotateX(-Math.PI / 2);
    const horizonMat = new THREE.MeshStandardMaterial({
      color: 0x627058,
      roughness: 0.96,
      metalness: 0.0
    });
    const horizonMesh = new THREE.Mesh(horizonGeo, horizonMat);
    horizonMesh.position.set(-3, Math.min(0.25, outerY - 1.15), -9);
    horizonMesh.receiveShadow = true;
    this._horizonMesh = horizonMesh;
    this.apronGroup.add(horizonMesh);

    // 2. Clean Unified 3D Architectural Context Material (DEFAULT — zero blurry multi-era drone imagery!)
    // Renders crisp weathered asphalt East Parking Lot with painted stalls & ADA bays + 6" concrete curb
    // + clean manicured campus surround directly on the exact bare-earth DSM mesh!
    // When live Google Photorealistic 3D Tiles surround is active, uApronClipEnabled cleanly trims
    // the apron right along the courtyard + East Parking Lot perimeter so zero ground overlaps Google 3D!
    this._apronClipUniform = { value: 0.0 };
    this._apronSnowUniform = { value: 0.0 };
    this._interiorCutoutA = { value: new THREE.Vector4(-15.9, -40.1, 17.5, -25.0) }; // Monroe Hall interior footprint
    this._interiorCutoutB = { value: new THREE.Vector4(-18.2, 7.85, 8.8, 29.9) };   // McNair Hall interior footprint
    const apronClipU = this._apronClipUniform;
    const apronSnowU = this._apronSnowUniform;
    const cutA = this._interiorCutoutA;
    const cutB = this._interiorCutoutB;
    const cleanApronMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.92,
      metalness: 0.0,
      envMapIntensity: 0.30,
      polygonOffset: true,
      polygonOffsetFactor: 2,
      polygonOffsetUnits: 2
    });
    cleanApronMat.onBeforeCompile = (shader) => {
      shader.uniforms.uApronClipEnabled = apronClipU;
      shader.uniforms.uApronSnow = apronSnowU;
      shader.uniforms.uInteriorCutA = cutA;
      shader.uniforms.uInteriorCutB = cutB;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vCtxPos;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvCtxPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uApronClipEnabled;\nuniform float uApronSnow;\nuniform vec4 uInteriorCutA;\nuniform vec4 uInteriorCutB;\nvarying vec3 vCtxPos;')
        .replace(
          '#include <clipping_planes_fragment>',
          `#include <clipping_planes_fragment>
          if ((uInteriorCutA.z > uInteriorCutA.x &&
               vCtxPos.x > uInteriorCutA.x && vCtxPos.x < uInteriorCutA.z &&
               vCtxPos.z > uInteriorCutA.y && vCtxPos.z < uInteriorCutA.w) ||
              (uInteriorCutB.z > uInteriorCutB.x &&
               vCtxPos.x > uInteriorCutB.x && vCtxPos.x < uInteriorCutB.z &&
               vCtxPos.z > uInteriorCutB.y && vCtxPos.z < uInteriorCutB.w)) {
            discard;
          }
          if (uApronClipEnabled > 0.5) {
            bool keepMain   = (vCtxPos.x > -49.5 && vCtxPos.x < 20.6 && vCtxPos.z > -35.0 && vCtxPos.z < 15.0);
            bool keepMonroe = (vCtxPos.x > -17.5 && vCtxPos.x < 19.5 && vCtxPos.z > -55.7 && vCtxPos.z <= -33.8);
            bool keepMcNair = (vCtxPos.x > -19.7 && vCtxPos.x < 10.5 && vCtxPos.z >= 13.8 && vCtxPos.z < 31.3);
            bool keepLot    = (vCtxPos.x >= 18.8 && vCtxPos.x < 45.6 && vCtxPos.z > -28.0 && vCtxPos.z < 16.0);
            if (!(keepMain || keepMonroe || keepMcNair || keepLot)) {
              discard;
            }
          }`
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          vec2 wp = vCtxPos.xz;
          // Fine procedural aggregate grain (zero tiling!)
          float g1 = fract(sin(dot(floor(wp * 14.0), vec2(127.1, 311.7))) * 43758.5453);
          float g2 = sin(wp.x * 0.22 + cos(wp.y * 0.19)) * 0.5 + 0.5;
          float distR = length(wp - vec2(-2.0, -9.0));

          // Clean surrounding campus turf & concrete collar
          vec3 col = mix(vec3(0.35, 0.44, 0.27), vec3(0.41, 0.48, 0.33), g2);
          col *= (0.94 + g1 * 0.10);

          // Clean perimeter concrete skirt around building footprints (no photo bleed)
          float bldgPad = smoothstep(28.0, 22.0, abs(wp.x + 2.0)) * smoothstep(30.0, 24.0, abs(wp.y + 9.0));
          col = mix(col, vec3(0.56, 0.57, 0.55) * (0.94 + g1 * 0.08), bldgPad * 0.45);

          // East Parking Lot (clean dark weathered asphalt, X > 19.35)
          float inLot = smoothstep(19.28, 19.42, wp.x) * smoothstep(50.0, 44.0, wp.x)
                      * smoothstep(-32.0, -28.0, wp.y) * smoothstep(20.0, 16.0, wp.y);
          vec3 asphalt = vec3(0.21, 0.225, 0.245) * (0.90 + g1 * 0.14 + g2 * 0.08);
          // Painted white 90-deg parking stall stripes (X = 19.65..24.9, 2.75m spacing in Z)
          if (wp.x > 19.65 && wp.x < 24.95 && wp.y > -22.0 && wp.y < 10.5) {
            float stallMod = abs(fract((wp.y + 22.0) / 2.75) - 0.5) * 2.75;
            float stripe = 1.0 - smoothstep(0.04, 0.075, stallMod);
            // ADA Accessible Blue Bay markings near SE entry (Z = 2.75..8.25, matching studio inventory I23)
            bool isAda = (wp.y > 2.75 && wp.y < 8.25);
            vec3 stripeCol = isAda ? vec3(0.18, 0.52, 0.90) : vec3(0.86, 0.88, 0.90);
            asphalt = mix(asphalt, stripeCol, stripe * 0.82);
            if (isAda && wp.x > 21.4 && wp.x < 23.0 && abs(wp.y - 5.5) < 0.72) {
              asphalt = mix(asphalt, vec3(0.14, 0.46, 0.86), 0.78);
            }
          }
          col = mix(col, asphalt, inLot);

          // Crisp 6-inch architectural concrete curb along East sidewalk edge (X = 19.05..19.36)
          float inCurb = smoothstep(18.98, 19.06, wp.x) * (1.0 - smoothstep(19.32, 19.40, wp.x))
                       * smoothstep(-27.0, -25.0, wp.y) * smoothstep(13.0, 11.0, wp.y);
          col = mix(col, vec3(0.76, 0.76, 0.73) * (0.95 + g1 * 0.07), inCurb);

          // Soft distant horizon integration
          col = mix(col, vec3(0.39, 0.44, 0.36), smoothstep(42.0, 95.0, distR));

          // Physics-aware powdery snow drift blanket across surrounding campus turf & parking lot
          if (uApronSnow > 0.01) {
            float drift = 0.88 + 0.12 * sin(wp.x * 0.28 + cos(wp.y * 0.24));
            float lotAtten = mix(1.0, 0.72, inLot); // Asphalt melts slightly faster than grass
            float snowAmt = clamp(uApronSnow * drift * lotAtten, 0.0, 0.94);
            vec3 snowCol = mix(vec3(0.84, 0.89, 0.95), vec3(0.96, 0.98, 1.0), g2 * 0.65 + 0.35);
            col = mix(col, snowCol, snowAmt);
          }
          diffuseColor.rgb *= col;`
        );
    };
    cleanApronMat.customProgramCacheKey = () => 'ava-clean-arch-context-v6';

    // 3. Optional Historical May 30 Pix4D Ortho Photo material (OFF by default — clean twin first!)
    const colorTex = this.texLoader.load(o.jpgUrl);
    colorTex.colorSpace = THREE.SRGBColorSpace;
    colorTex.anisotropy = 8;
    const alphaTex = this.texLoader.load(o.alphaUrl);
    const photoApronMat = new THREE.MeshStandardMaterial({
      map: colorTex,
      alphaMap: alphaTex,
      transparent: true,
      roughness: 0.90,
      metalness: 0.0,
      envMapIntensity: 0.28,
      depthWrite: true,
      polygonOffset: true,
      polygonOffsetFactor: 2,
      polygonOffsetUnits: 2
    });

    this._cleanApronMat = cleanApronMat;
    this._photoApronMat = photoApronMat;
    this._apronMeshes = [];

    apronRoot.traverse((obj) => {
      if (!obj.isMesh) return;
      obj.receiveShadow = true;
      obj.castShadow = false;
      obj.material = cleanApronMat; // Clean architectural surround by default!
      this._apronMeshes.push(obj);
    });
    this.apronGroup.add(apronRoot);
  }

  _computeWorldMetricUVs(geometry, tileMeters) {
    // Store clean world-space planar/box UVs on UV2 (or swap cleanly) so tileable PBR turf & concrete never stretch!
    const pos = geometry.attributes.position;
    if (!pos) return null;
    const norm = geometry.attributes.normal;
    const uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const nx = norm ? Math.abs(norm.getX(i)) : 0.0;
      const ny = norm ? Math.abs(norm.getY(i)) : 1.0;
      const nz = norm ? Math.abs(norm.getZ(i)) : 0.0;
      if (ny > 0.55) {
        uv[i * 2] = x / tileMeters;
        uv[i * 2 + 1] = z / tileMeters;
      } else if (nx > nz) {
        uv[i * 2] = z / tileMeters;
        uv[i * 2 + 1] = y / tileMeters;
      } else {
        uv[i * 2] = x / tileMeters;
        uv[i * 2 + 1] = y / tileMeters;
      }
    }
    return new THREE.BufferAttribute(uv, 2);
  }

  _mountCourtyard(root, partLookup) {
    root.traverse((obj) => {
      if (!obj.isMesh) return;
      if (!obj.geometry.attributes.normal) obj.geometry.computeVertexNormals();
      obj.castShadow = true;
      obj.receiveShadow = true;

      const rawName = obj.name || obj.parent?.name || '';
      const baseId = rawName.replace(/_m\d+$/, '');
      const partInfo = partLookup.get(baseId) || null;
      if (partInfo) {
        obj.userData.partInfo = partInfo;
        this.partMeshes.push(obj);
        if (partInfo.category === 'lawn') this.lawnMeshes.push(obj);
        if (partInfo.category === 'lawn' || partInfo.category === 'walks' || partInfo.category === 'covered') {
          this.landformMeshes.push(obj);
        }
      }

      const origMat = obj.material;
      if (origMat && origMat.isMeshStandardMaterial) {
        origMat.envMapIntensity = partInfo?.category === 'awnings' || partInfo?.category === 'sculpture' ? 1.1 : 0.35;
        if (origMat.map) origMat.map.anisotropy = 8;
        origMat.needsUpdate = true;
      }

      this._rawCourtyardMats.set(obj, origMat);
      if (obj.geometry.attributes.uv) {
        obj.userData.origUvAttr = obj.geometry.attributes.uv;
      }

      // Prepare crisp Architectural PBR alternative for lawn, walks, covered paving, seating & stairs!
      const cat = partInfo?.category;
      if (cat === 'lawn') {
        obj.userData.metricUvAttr = this._computeWorldMetricUVs(obj.geometry, 3.2);
        this._archCourtyardMats.set(obj, this._smoothMatteTurfMat.clone());
      } else if (cat === 'walks' || cat === 'covered') {
        obj.userData.metricUvAttr = this._computeWorldMetricUVs(obj.geometry, 3.05); // 5-ft concrete joint rhythm!
        this._archCourtyardMats.set(obj, this._concreteMat.clone());
      } else if (cat === 'seating' || cat === 'stairs') {
        obj.userData.metricUvAttr = this._computeWorldMetricUVs(obj.geometry, 2.4);
        this._archCourtyardMats.set(obj, this._limestoneMat.clone());
      } else if (cat === 'sculpture' && this._sculptureMat) {
        this._archCourtyardMats.set(obj, this._sculptureMat.clone());
      } else {
        this._archCourtyardMats.set(obj, origMat);
      }
    });

    this.courtyardGroup.add(root);
    this.setArchitecturalPbrFinish(this.archPbrActive);
  }

  _applyCurrentCourtyardMaterials() {
    if (this.planOverlayActive) return;
    for (const mesh of this.partMeshes) {
      const cat = mesh.userData.partInfo?.category;
      const useRawForLawn = (cat === 'lawn' && this.lawnFinish === 'raw');
      if (this.archPbrActive && !useRawForLawn && this._archCourtyardMats.has(mesh)) {
        mesh.material = this._archCourtyardMats.get(mesh);
        if (mesh.userData.metricUvAttr) {
          mesh.geometry.setAttribute('uv', mesh.userData.metricUvAttr);
          mesh.geometry.attributes.uv.needsUpdate = true;
        }
      } else if (this._rawCourtyardMats.has(mesh)) {
        mesh.material = this._rawCourtyardMats.get(mesh);
        if (mesh.userData.origUvAttr) {
          mesh.geometry.setAttribute('uv', mesh.userData.origUvAttr);
          mesh.geometry.attributes.uv.needsUpdate = true;
        }
      }
    }
    this._applyTurfPhenology();
  }

  setLawnFinish(mode) {
    if (!['matte', 'pbr2k', 'raw'].includes(mode)) return;
    this.lawnFinish = mode;
    if (mode !== 'raw') {
      const srcMat = mode === 'matte' ? this._smoothMatteTurfMat : this._turfMat;
      for (const mesh of this.lawnMeshes) {
        if (srcMat) this._archCourtyardMats.set(mesh, srcMat.clone());
      }
    }
    this._applyCurrentCourtyardMaterials();
  }

  setArchitecturalPbrFinish(enabled) {
    this.archPbrActive = !!enabled;
    this._applyCurrentCourtyardMaterials();
  }

  setInteriorApronCutout() {
    // Both Monroe Hall & McNair Hall interior footprints are cleanly excavated inside their outer walls
    // so seamless walk-through doors never encounter terrain slab clipping from outside or inside.
  }

  setApronSnowCover(amount01) {
    const v = THREE.MathUtils.clamp(Number(amount01) || 0, 0, 1);
    if (this._apronSnowUniform) this._apronSnowUniform.value = v;
    if (this._horizonMesh?.material?.color) {
      this._horizonMesh.material.color.setHex(0x627058).lerp(new THREE.Color(0xdce6f0), v * 0.88);
    }
  }

  setPavingWetness(amount01) {
    if (this._pavingWetnessUniform) {
      this._pavingWetnessUniform.value = THREE.MathUtils.clamp(Number(amount01) || 0, 0, 1);
    }
  }

  setCinemaPatinaEnabled(enabled) {
    if (this._cinemaPatinaUniform) {
      this._cinemaPatinaUniform.value = enabled ? 1.0 : 0.0;
    }
  }

  _mountContextBuildings(root) {
    const bldgLookup = new Map();
    for (const b of (this.meta.buildings || [])) bldgLookup.set(b.id, b);

    root.traverse((obj) => {
      if (!obj.isMesh) return;
      if (!obj.geometry.attributes.normal) obj.geometry.computeVertexNormals();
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
          if (this._glazingMat) {
            obj.geometry.setAttribute('uv', this._computeWorldMetricUVs(obj.geometry, 3.4));
            obj.material = this._glazingMat.clone();
          } else {
            mat.roughness = 0.08;
            mat.metalness = 0.80;
            mat.envMapIntensity = 1.75;
          }
        } else if (mn.includes('brick') || mn.includes('masonry')) {
          if (this._brickMat) {
            obj.geometry.setAttribute('uv', this._computeWorldMetricUVs(obj.geometry, 2.2));
            obj.material = this._brickMat.clone();
          }
        } else if (mn.includes('frame') || mn.includes('metal')) {
          mat.roughness = 0.30;
          mat.metalness = 0.78;
          mat.envMapIntensity = 1.15;
        } else {
          mat.envMapIntensity = 0.42;
          if (mat.map) mat.map.anisotropy = 8;
        }
        obj.material.needsUpdate = true;
      }
    });
    this.contextGroup.add(root);
  }

  async ensureTreeTemplate(speciesKey) {
    if (this.treeTemplates[speciesKey]) return this.treeTemplates[speciesKey];
    const sp = TREE_SPECIES_META[speciesKey] || TREE_SPECIES_META.trident_maple;
    if (!this._treeLoads[sp.key]) {
      this._treeLoads[sp.key] = this.loader.loadAsync(`${sp.url}?v=14`).then((gltf) => {
        this._polishTreeTemplate(gltf.scene);
        this.treeTemplates[sp.key] = gltf.scene;
        return gltf.scene;
      });
    }
    return this._treeLoads[sp.key];
  }

  _polishTreeTemplate(treeScene) {
    treeScene.traverse((obj) => {
      if (!obj.isMesh) return;
      if (!obj.geometry.attributes.normal) obj.geometry.computeVertexNormals();
      obj.castShadow = true;
      obj.receiveShadow = true;
      const mat = obj.material;
      if (mat && mat.isMeshStandardMaterial) {
        const mn = (mat.name || obj.name || '').toLowerCase();
        const isBloom = mn.includes('bloom');
        const isFoliage = !isBloom && (mn.includes('foliage') || mn.includes('leaf') || mn.includes('canopy'));
        if (isFoliage || isBloom) {
          mat.alphaTest = 0.38;
          mat.transparent = false;
          mat.side = THREE.DoubleSide;
          mat.roughness = isBloom ? 0.68 : 0.74;
          mat.metalness = 0.0;
          mat.envMapIntensity = 0.55;
          if (mat.map) mat.map.anisotropy = 8;
          this._applyLeafTranslucencyShader(mat, true);
          obj.userData.partRole = isBloom ? 'bloom' : 'foliage';
          obj.userData.origColorHex = mat.color.getHex();
        } else {
          obj.userData.partRole = 'bark';
          mat.roughness = 0.92;
          mat.metalness = 0.0;
          mat.envMapIntensity = 0.32;
          if (mat.normalMap) mat.normalScale.set(1.15, 1.15);
        }
        mat.needsUpdate = true;
      }
    });
  }

  _sampleGroundY(x, z, fallbackY = 0.4) {
    this._raycaster.set(new THREE.Vector3(x, 40, z), new THREE.Vector3(0, -1, 0));
    const hits = this._raycaster.intersectObjects(this.partMeshes, false);
    return hits.length > 0 ? hits[0].point.y : fallbackY;
  }

  // Strictly samples bare landform grade (lawn, walks, covered paving ONLY — NEVER climbs walls, stairs, awnings, or sculpture!)
  _sampleLandformY(x, z, fallbackY = 0.4) {
    this._raycaster.set(new THREE.Vector3(x, 40, z), new THREE.Vector3(0, -1, 0));
    const targets = this.landformMeshes.length ? this.landformMeshes : this.partMeshes;
    const hits = this._raycaster.intersectObjects(targets, false);
    return hits.length > 0 ? hits[0].point.y : fallbackY;
  }

  _cloneTreeModel(speciesKey) {
    const tpl = this.treeTemplates[speciesKey] || this.treeTemplates.trident_maple;
    const clone = tpl.clone(true);
    clone.traverse((obj) => {
      if (obj.isMesh && obj.material) {
        obj.material = obj.material.clone();
        if (obj.userData.partRole === 'foliage' || obj.userData.partRole === 'bloom') {
          this._applyLeafTranslucencyShader(obj.material);
        }
      }
    });
    return clone;
  }

  _createPlanCanopyRing(radiusM, colorHex) {
    const ringGeo = new THREE.RingGeometry(Math.max(0.4, radiusM - 0.14), radiusM, 40);
    ringGeo.rotateX(-Math.PI / 2);
    const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }));
    const fillGeo = new THREE.CircleGeometry(radiusM, 40);
    fillGeo.rotateX(-Math.PI / 2);
    const fill = new THREE.Mesh(fillGeo, new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.18, depthWrite: false }));
    const grp = new THREE.Group();
    grp.add(fill);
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
    if (record.group) this.treesGroup.remove(record.group);
    if (record.ring) this.planRingsGroup.remove(record.ring);

    const model = this._cloneTreeModel(record.speciesKey);
    const holder = new THREE.Group();
    holder.position.copy(record.anchor);
    holder.rotation.y = record.rotY ?? (record.id === 'T1' ? 0.6 : 2.1);
    holder.userData.swayPhase = record.swayPhase ?? Math.random() * Math.PI * 2;
    holder.add(model);
    this.treesGroup.add(holder);
    record.group = holder;

    const sp = TREE_SPECIES_META[record.speciesKey] || TREE_SPECIES_META.trident_maple;
    const ringCol = sp.habit === 'evergreen' ? 0x15803d : (sp.nativeNC ? 0x16a34a : 0x0284c7);
    const ring = this._createPlanCanopyRing((sp.baseCrownDiamM * 0.5) * record.baseScale, ringCol);
    ring.position.set(record.anchor.x, record.anchor.y + 14.5, record.anchor.z);
    this.planRingsGroup.add(ring);
    record.ring = ring;

    this._applyGrowthAndPhenologyToTree(record);
  }

  async swapExistingTree(treeId, newSpeciesKey) {
    const rec = this.existingTrees[treeId];
    if (!rec || !TREE_SPECIES_META[newSpeciesKey]) return false;
    await this.ensureTreeTemplate(newSpeciesKey);
    rec.speciesKey = newSpeciesKey;
    this._rebuildTreeRecord(rec);
    return true;
  }

  async plantTreeAt(point, speciesKey) {
    if (!TREE_SPECIES_META[speciesKey]) return null;
    await this.ensureTreeTemplate(speciesKey);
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
    while (this.plantedTrees.length > 0) this.undoLastPlantedTree();
  }

  _growthMultiplier(yr, isPlanted = false) {
    if (yr <= 10) return isPlanted ? (0.42 + (yr - 1) * 0.055) : (0.58 + (yr - 1) * (0.42 / 9));
    return 1.0 + ((yr - 10) / 15) * 0.34;
  }

  _applyGrowthAndPhenologyToTree(rec) {
    const isPlanted = rec.id.startsWith('NEW_');
    const mult = this._growthMultiplier(this.growthYear, isPlanted);
    if (rec.group) rec.group.scale.setScalar(rec.baseScale * mult);
    if (rec.ring) rec.ring.scale.setScalar(mult);
    if (!rec.group) return;

    const ph = evaluateSpeciesPhenology(rec.speciesKey, this.dayOfYear);
    rec.group.traverse((obj) => {
      if (!obj.isMesh) return;
      const role = obj.userData.partRole;
      if (role === 'foliage') {
        // Genuine winter bare-branch deciduous drop!
        obj.visible = ph.leafVisible;
        if (ph.leafVisible) {
          obj.scale.setScalar(ph.leafScale);
          const origHex = typeof obj.userData.origColorHex === 'number' ? obj.userData.origColorHex : 0xffffff;
          obj.material.color.setHex(origHex).multiply(ph.leafTint);
          if (ph.autumnStrength > 0.01 && ph.fallHex) {
            obj.material.emissive.setHex(ph.fallHex);
            obj.material.emissiveIntensity = 0.24 * ph.autumnStrength;
          } else {
            obj.material.emissive.setHex(0x000000);
            obj.material.emissiveIntensity = 0;
          }
        }
      } else if (role === 'bloom') {
        obj.visible = ph.bloomVisible;
      }
    });
  }

  setGrowthYear(year) {
    this.growthYear = year;
    Object.values(this.existingTrees).forEach((r) => this._applyGrowthAndPhenologyToTree(r));
    this.plantedTrees.forEach((r) => this._applyGrowthAndPhenologyToTree(r));
  }

  setGrass3dActive(flag) {
    this.grass3dActive = !!flag;
    this._applyTurfPhenology();
  }

  _applyTurfPhenology() {
    const envPh = evaluateTurfAndBedPhenology(this.dayOfYear);
    if (this.archPbrActive && !this.planOverlayActive && this.lawnFinish !== 'raw') {
      const baseHex = this.lawnFinish === 'matte' ? 0x628b42 : 0xffffff;
      const gain = this.grass3dActive ? 0.84 : (this.lawnFinish === 'matte' ? 1.0 : 1.02);
      for (const mesh of this.lawnMeshes) {
        if (mesh.material && mesh.material.color) {
          mesh.material.color.setHex(baseHex).multiply(envPh.turfColor).multiplyScalar(gain);
        }
      }
    }
    this.onTurfPhenologyChange?.(envPh.turfColor);
    if (this._bedLayers.perennial) {
      this._bedLayers.perennial.mesh.visible = envPh.perennialVisible && this.bedsGroup.visible;
    }
    if (this._bedLayers.muhly) {
      this._bedLayers.muhly.mesh.material.color.copy(envPh.muhlyTint);
    }
    if (this._bedLayers.sedge) {
      this._bedLayers.sedge.mesh.material.color.copy(envPh.sedgeTint);
    }
  }

  setDayOfYear(dayOfYear) {
    this.dayOfYear = Math.max(1, Math.min(365, Math.round(dayOfYear)));
    Object.values(this.existingTrees).forEach((r) => this._applyGrowthAndPhenologyToTree(r));
    this.plantedTrees.forEach((r) => this._applyGrowthAndPhenologyToTree(r));
    this._applyTurfPhenology();
  }

  // ── True-Scale Crossed Alpha-Cutout Architectural Planting Beds (Monroe Bed + Seat-Wall Pockets ONLY!) ──
  _makeCrossedPlantCardGeometry(widthM, heightM) {
    // 2 orthogonal crossed vertical quads (8 verts, 4 tris) anchored cleanly at Y=0 base!
    const hw = widthM * 0.5;
    const positions = new Float32Array([
      // Plane 1 (XY)
      -hw, 0, 0,   hw, 0, 0,   hw, heightM, 0,   -hw, heightM, 0,
      // Plane 2 (ZY)
      0, 0, -hw,   0, 0, hw,   0, heightM, hw,   0, heightM, -hw
    ]);
    // Unified upward dome normals (0,1,0) completely eliminate vertical bright/dark split seams on crossed shrub cards!
    const normals = new Float32Array([
      0, 1, 0,  0, 1, 0,  0, 1, 0,  0, 1, 0,
      0, 1, 0,  0, 1, 0,  0, 1, 0,  0, 1, 0
    ]);
    const uvs = new Float32Array([
      0, 0,  1, 0,  1, 1,  0, 1,
      0, 0,  1, 0,  1, 1,  0, 1
    ]);
    const indices = [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7];
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    return geo;
  }

  _buildArchitecturalPlantingBeds() {
    const beds = this.meta.architecturalBeds || {};
    const t = this.meta.pbrTextures || {};

    const specs = [
      { key: 'shrub',     url: t.plantShrub,     w: 0.78, h: 0.50, swayAmp: 0.012 },
      { key: 'sedge',     url: t.plantSedge,     w: 0.48, h: 0.32, swayAmp: 0.042 },
      { key: 'muhly',     url: t.plantMuhly,     w: 0.60, h: 0.40, swayAmp: 0.048 },
      { key: 'perennial', url: t.plantPerennial, w: 0.48, h: 0.35, swayAmp: 0.032 }
    ];

    const dummy = new THREE.Object3D();
    for (const sp of specs) {
      const pts = beds[sp.key] || [];
      if (!pts.length || !sp.url) continue;

      const tex = this.texLoader.load(`${sp.url}?v=13`);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8;

      const geo = this._makeCrossedPlantCardGeometry(sp.w, sp.h);
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        alphaTest: 0.36,
        transparent: false,
        side: THREE.DoubleSide,
        roughness: 0.80,
        metalness: 0.0,
        envMapIntensity: 0.42
      });
      this._applyLeafTranslucencyShader(mat, false);

      const inst = new THREE.InstancedMesh(geo, mat, pts.length);
      inst.castShadow = true;
      inst.receiveShadow = true;
      const bases = [];
      pts.forEach((p, i) => {
        const sc = 0.82 + ((i * 37) % 100) / 100 * 0.38;
        dummy.position.set(p[0], p[1] - 0.03, p[2]);
        dummy.rotation.set(0, ((i * 73) % 360) * Math.PI / 180, 0);
        dummy.scale.set(sc, sc * (0.88 + ((i * 19) % 26) / 100), sc);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
        bases.push({ pos: dummy.position.clone(), rotY: dummy.rotation.y, scale: dummy.scale.clone() });
      });
      inst.instanceMatrix.needsUpdate = true;
      this.bedsGroup.add(inst);
      this._bedLayers[sp.key] = { mesh: inst, bases, swayAmp: sp.swayAmp };
    }
  }

  _animateFoliage(elapsed) {
    const allTrees = [...Object.values(this.existingTrees), ...this.plantedTrees];
    for (const rec of allTrees) {
      if (!rec.group) continue;
      const ph = rec.group.userData.swayPhase || 0;
      rec.group.rotation.z = Math.sin(elapsed * 0.85 + ph) * 0.009;
      rec.group.rotation.x = Math.cos(elapsed * 0.65 + ph * 1.3) * 0.006;
    }

    if (!this.bedsGroup.visible) return;
    const dummy = this._swayDummy;
    for (const layer of Object.values(this._bedLayers)) {
      if (!layer.mesh.visible) continue;
      const amp = layer.swayAmp;
      for (let i = 0; i < layer.bases.length; i++) {
        const b = layer.bases[i];
        const gust = Math.sin(elapsed * 1.7 + b.pos.x * 0.38 + b.pos.z * 0.28) * amp;
        dummy.position.copy(b.pos);
        dummy.rotation.set(gust * 0.5, b.rotY, gust);
        dummy.scale.copy(b.scale);
        dummy.updateMatrix();
        layer.mesh.setMatrixAt(i, dummy.matrix);
      }
      layer.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  setPlanLandcoverOverlay(enabled) {
    this.planOverlayActive = !!enabled;
    this.planRingsGroup.visible = !!enabled;

    for (const mesh of this.partMeshes) {
      const cat = mesh.userData.partInfo?.category || 'other';
      if (enabled) {
        const col = CATEGORY_COLORS[cat] ?? 0x94a3b8;
        mesh.material = new THREE.MeshLambertMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: 0.32,
          flatShading: true,
          side: THREE.DoubleSide
        });
      }
    }
    if (!enabled) {
      this._applyCurrentCourtyardMaterials();
    }

    for (const mesh of this.contextMeshes) {
      if (enabled) {
        if (!this._savedContextMats.has(mesh)) this._savedContextMats.set(mesh, mesh.material);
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

  setWalkwayMaterial(presetKey) {
    const spec = this._hardscapePresets?.[presetKey];
    if (!spec || !this._concreteMat || !spec.albedo) return false;
    if (!this._hardscapeTexCache[presetKey]) {
      const rep = spec.repeat || 1.0;
      this._hardscapeTexCache[presetKey] = {
        map: this._loadRepeatingTex(spec.albedo, true, rep, rep),
        normalMap: spec.normal ? this._loadRepeatingTex(spec.normal, false, rep, rep) : null,
        roughnessMap: spec.rough ? this._loadRepeatingTex(spec.rough, false, rep, rep) : null
      };
    }
    const bundle = this._hardscapeTexCache[presetKey];
    const applyMat = (m) => {
      if (!m) return;
      m.map = bundle.map;
      m.normalMap = bundle.normalMap;
      m.roughnessMap = bundle.roughnessMap;
      m.color.setHex(spec.tint ?? 0xffffff);
      m.needsUpdate = true;
    };
    applyMat(this._concreteMat);
    // Propagate across every cloned walkway/covered architectural material instance!
    for (const [mesh, archMat] of this._archCourtyardMats.entries()) {
      const cat = mesh.userData.partInfo?.category;
      if (cat === 'walks' || cat === 'covered') applyMat(archMat);
    }
    return spec.label;
  }

  applyCustomTexture(surfaceKey, objectUrl) {
    const catSets = {
      walks: new Set(['walks', 'covered']),
      walls: new Set(['seating', 'stairs']),
      lawn:  new Set(['lawn'])
    };
    const baseMatMap = {
      walks: this._concreteMat,
      walls: this._limestoneMat,
      lawn:  this._turfMat
    };
    const cats = catSets[surfaceKey];
    const baseMat = baseMatMap[surfaceKey];
    if (!cats || !baseMat || !objectUrl) return false;
    const applyTex = (tex) => {
      const update = (m) => {
        if (!m) return;
        m.map = tex;
        m.color.setHex(0xffffff);
        m.needsUpdate = true;
      };
      update(baseMat);
      for (const [mesh, archMat] of this._archCourtyardMats.entries()) {
        if (cats.has(mesh.userData.partInfo?.category)) update(archMat);
      }
    };
    const tex = this.texLoader.load(objectUrl, () => applyTex(tex));
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 8;
    tex.colorSpace = THREE.SRGBColorSpace;
    applyTex(tex);
    return true;
  }

  setContextVisible(visible) { this.contextGroup.visible = !!visible; }
  setApronCutoutMode(photorealActive) {
    // When full Google Photorealistic 3D Tiles surround is streaming, trim the flat apron
    // strictly inside our modeled courtyard + East Parking Lot block and hide the flat green horizon disk
    // so live 3D NC A&T campus grounds, roads, trees & buildings meet our site seamlessly!
    if (this._apronClipUniform) this._apronClipUniform.value = photorealActive ? 1.0 : 0.0;
    if (this._horizonMesh) this._horizonMesh.visible = !photorealActive;
  }
  setOrthoApronVisible(showPhotoOrtho) {
    // Toggle between Clean Unified 3D Context (default) and Historical May 30 Pix4D Ortho Photo!
    const mat = showPhotoOrtho ? this._photoApronMat : this._cleanApronMat;
    if (mat && this._apronMeshes) {
      for (const m of this._apronMeshes) {
        m.material = mat;
        m.material.needsUpdate = true;
      }
    }
  }
  setBedsVisible(visible) {
    this.bedsGroup.visible = !!visible;
    this._applyTurfPhenology();
  }

  getCanopyStats() {
    const siteTotalSF = this.manifest?.summary?.totalSurfaceSF || 14901.9;
    let totalCanopySF = 0;
    let nativeCount = 0;
    let evergreenCount = 0;
    let addedTreeCost = 0;
    const all = [...Object.values(this.existingTrees), ...this.plantedTrees];
    for (const rec of all) {
      const sp = TREE_SPECIES_META[rec.speciesKey] || TREE_SPECIES_META.trident_maple;
      const isPlanted = rec.id.startsWith('NEW_');
      const mult = this._growthMultiplier(this.growthYear, isPlanted);
      const diamM = sp.baseCrownDiamM * rec.baseScale * mult;
      totalCanopySF += Math.PI * Math.pow(diamM * 0.5, 2) * 10.7639;
      if (sp.nativeNC) nativeCount++;
      if (sp.habit === 'evergreen') evergreenCount++;
      if (isPlanted) addedTreeCost += sp.unitCost;
    }
    return {
      treeCount: all.length,
      plantedCount: this.plantedTrees.length,
      nativeCount,
      evergreenCount,
      totalCanopySF: Math.round(totalCanopySF),
      canopyPct: Number(Math.min(85, (totalCanopySF / siteTotalSF) * 100).toFixed(1)),
      addedTreeCost,
      understoryActive: this.bedsGroup.visible
    };
  }
}

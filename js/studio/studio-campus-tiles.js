// js/studio/studio-campus-tiles.js
// Live Surrounding NC A&T Campus 3D Tiles Engine for AVA Three.js Architectural Studio.
// Streams Google Photorealistic 3D Tiles (via Cesium ion Asset 2275207 or direct Google Maps key)
// with automatic fallback to Cesium ion OSM 3D Buildings (Asset 96188), mathematically locked to
// Inspiration Courtyard's exact WGS84 -> glTF ENU frame (+X=East, +Y=Up, -Z=North), with a
// GPU fragment cutout shader carving a razor-clean window for our crisp modeled courtyard,
// Monroe Hall, McNair Hall, West Academic Wing & East Parking Lot (ZERO Z-fighting or overlap!).

import * as THREE from 'three';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { TilesRenderer } from '3d-tiles-renderer';
import { CesiumIonAuthPlugin, GLTFExtensionsPlugin } from '3d-tiles-renderer/plugins';

const DRACO_DECODER_PATH = 'https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/libs/draco/gltf/';
const WGS84_A = 6378137.0;
const WGS84_F = 1.0 / 298.257223563;
const WGS84_E2 = 2.0 * WGS84_F - WGS84_F * WGS84_F;

// Exact world-space cutout rectangles (in local glTF ENU meters) so streaming campus 3D tiles
// NEVER bleed into our crisp modeled Monroe Hall, McNair Hall, West Wing, or Inspiration Courtyard!
const CUTOUT_PHOTOREAL = { minX: -49.5, maxX: 45.5, minZ: -55.5, maxZ: 31.5 }; // Includes clean East Parking Lot
const CUTOUT_OSM_BLDGS = { minX: -49.5, maxX: 20.5, minZ: -55.5, maxZ: 31.5 }; // Removes OSM Monroe/McNair/West Wing only

function buildEcefToGltfEnuMatrix(latDeg, lngDeg, heightM) {
  const lat = THREE.MathUtils.degToRad(latDeg);
  const lon = THREE.MathUtils.degToRad(lngDeg);
  const sinLat = Math.sin(lat);
  const cosLat = Math.cos(lat);
  const sinLon = Math.sin(lon);
  const cosLon = Math.cos(lon);

  const N = WGS84_A / Math.sqrt(1.0 - WGS84_E2 * sinLat * sinLat);
  const ox = (N + heightM) * cosLat * cosLon;
  const oy = (N + heightM) * cosLat * sinLon;
  const oz = (N * (1.0 - WGS84_E2) + heightM) * sinLat;

  // Orthonormal right-handed ECEF basis matching Three.js glTF Y-up ENU:
  //   +X = True East  = (-sinLon, cosLon, 0)
  //   +Y = Ellip. Up  = (cosLat*cosLon, cosLat*sinLon, sinLat)
  //   +Z = True South = (sinLat*cosLon, sinLat*sinLon, -cosLat)  [so -Z = True North!]
  const east  = new THREE.Vector3(-sinLon, cosLon, 0.0);
  const up    = new THREE.Vector3(cosLat * cosLon, cosLat * sinLon, sinLat);
  const south = new THREE.Vector3(sinLat * cosLon, sinLat * sinLon, -cosLat);
  const origin = new THREE.Vector3(ox, oy, oz);

  const enuToEcef = new THREE.Matrix4().makeBasis(east, up, south);
  enuToEcef.setPosition(origin);
  return enuToEcef.invert();
}

export class StudioCampusTiles {
  constructor(studioScene, studioAssets, onStatusChange = () => {}) {
    this.studio = studioScene;
    this.assets = studioAssets;
    this.scene = studioScene.scene;
    this.onStatusChange = onStatusChange;

    this.group = new THREE.Group();
    this.group.name = 'NCAT_Campus_3D_Tiles';
    this.scene.add(this.group);
    // Exclude distant photogrammetry / massing tiles from GTAO post-pass for crisp edges & high FPS
    this.studio.excludeFromAmbientOcclusion?.(this.group);

    this.mode = 'photoreal'; // 'photoreal' | 'osm' | 'off'
    this.activeSourceLabel = 'Connecting...';
    this.tilesRenderer = null;
    this._cesiumToken = null;
    this._verticalOffsetM = 0.0;
    this._activeCamera = null;
    this._initialized = false;
    this._switching = false;
    this._tilesLoadedCount = 0;

    // Shared GPU cutout uniforms updated automatically when switching between Photoreal & OSM modes
    this._cutoutUniforms = {
      uCutMinXZ: { value: new THREE.Vector2(CUTOUT_PHOTOREAL.minX, CUTOUT_PHOTOREAL.minZ) },
      uCutMaxXZ: { value: new THREE.Vector2(CUTOUT_PHOTOREAL.maxX, CUTOUT_PHOTOREAL.maxZ) }
    };

    // Architectural warm-stone material for OSM 3D Campus Massing mode
    this._osmWallMat = new THREE.MeshStandardMaterial({
      color: 0xd8d3c8,
      roughness: 0.88,
      metalness: 0.02,
      envMapIntensity: 0.35
    });
    this._injectCutoutShader(this._osmWallMat, 'ava-campus-osm-cutout-v1');
  }

  async init() {
    if (this._initialized) return;
    this._initialized = true;
    this.studio.onFrame(() => this._update());

    try {
      const res = await fetch('/.netlify/functions/cesium-config');
      if (res.ok) {
        const data = await res.json();
        this._cesiumToken = (data?.token || '').trim() || null;
      }
    } catch (err) {
      console.warn('[StudioCampusTiles] Could not fetch cesium-config:', err.message);
    }

    if (!this._cesiumToken) {
      this.mode = 'off';
      this._notify('Unavailable', 'off');
      this.assets.setApronCutoutMode?.(false);
      return;
    }

    await this.setMode('photoreal');
  }

  _notify(label, mode = this.mode) {
    this.activeSourceLabel = label;
    this.onStatusChange?.({ mode, label, tilesLoaded: this._tilesLoadedCount });
  }

  _getOriginCoords() {
    const o = this.assets.meta?.origin || {};
    const lat = Number(o.lat) || 36.0722884;
    const lng = Number(o.lng) || -79.7756451;
    // utm17n[2] = 205.0 m WGS84 ellipsoidal datum for glTF Y=0 (ground sits ~Y=0.15..1.05 m)
    const baseH = Array.isArray(o.utm17n) && Number.isFinite(o.utm17n[2]) ? o.utm17n[2] : 205.0;
    return { lat, lng, heightM: baseH + this._verticalOffsetM };
  }

  _applyEnuTransform() {
    if (!this.tilesRenderer) return;
    const { lat, lng, heightM } = this._getOriginCoords();
    const mat = buildEcefToGltfEnuMatrix(lat, lng, heightM);
    const g = this.tilesRenderer.group;
    g.matrixAutoUpdate = true;
    mat.decompose(g.position, g.quaternion, g.scale);
    g.updateMatrixWorld(true);
  }

  setVerticalOffset(offsetM) {
    this._verticalOffsetM = Number(offsetM) || 0;
    this._applyEnuTransform();
  }

  _injectCutoutShader(mat, cacheKey) {
    if (!mat || mat.userData._avaCutoutApplied) return;
    mat.userData._avaCutoutApplied = true;
    const u = this._cutoutUniforms;
    const prevCompile = mat.onBeforeCompile;
    mat.onBeforeCompile = (shader, renderer) => {
      if (typeof prevCompile === 'function') prevCompile(shader, renderer);
      shader.uniforms.uCutMinXZ = u.uCutMinXZ;
      shader.uniforms.uCutMaxXZ = u.uCutMaxXZ;

      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vAvaTileWorld;')
        .replace(
          '#include <project_vertex>',
          '#include <project_vertex>\nvAvaTileWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;'
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nuniform vec2 uCutMinXZ;\nuniform vec2 uCutMaxXZ;\nvarying vec3 vAvaTileWorld;'
        )
        .replace(
          '#include <clipping_planes_fragment>',
          `#include <clipping_planes_fragment>
          if (vAvaTileWorld.x > uCutMinXZ.x && vAvaTileWorld.x < uCutMaxXZ.x &&
              vAvaTileWorld.z > uCutMinXZ.y && vAvaTileWorld.z < uCutMaxXZ.y) {
            discard;
          }`
        );
    };
    mat.customProgramCacheKey = () => cacheKey;
    mat.needsUpdate = true;
  }

  _disposeActiveTileset() {
    if (!this.tilesRenderer) return;
    try {
      this.group.remove(this.tilesRenderer.group);
      this.tilesRenderer.dispose();
    } catch (err) {
      console.warn('[StudioCampusTiles] Dispose warning:', err.message);
    }
    this.tilesRenderer = null;
    this._activeCamera = null;
    this._tilesLoadedCount = 0;
  }

  async setMode(mode) {
    if (!['photoreal', 'osm', 'off'].includes(mode)) return;
    if (this._switching) return;
    this._switching = true;

    try {
      this.mode = mode;
      this._disposeActiveTileset();

      if (mode === 'off' || !this._cesiumToken) {
        this.group.visible = false;
        this.assets.setApronCutoutMode?.(false);
        this._notify('Hidden', 'off');
        return;
      }

      const isPhotoreal = mode === 'photoreal';
      const cut = isPhotoreal ? CUTOUT_PHOTOREAL : CUTOUT_OSM_BLDGS;
      this._cutoutUniforms.uCutMinXZ.value.set(cut.minX, cut.minZ);
      this._cutoutUniforms.uCutMaxXZ.value.set(cut.maxX, cut.maxZ);

      // Clip the studio ground apron strictly inside our courtyard + parking block when streaming
      // full Photorealistic Google 3D Tiles so surrounding NC A&T grounds/roads/buildings show seamlessly!
      this.assets.setApronCutoutMode?.(isPhotoreal);
      this.group.visible = true;

      const assetId = isPhotoreal ? 2275207 : 96188;
      this._notify(isPhotoreal ? 'Streaming Google 3D...' : 'Streaming OSM 3D...', mode);

      const tiles = new TilesRenderer();
      const dracoLoader = new DRACOLoader();
      dracoLoader.setDecoderPath(DRACO_DECODER_PATH);

      tiles.registerPlugin(new GLTFExtensionsPlugin({
        dracoLoader,
        rtc: true,
        metadata: false
      }));

      tiles.registerPlugin(new CesiumIonAuthPlugin({
        apiToken: this._cesiumToken,
        assetId,
        autoRefreshToken: true,
        useRecommendedSettings: true
      }));

      // Balance sharp nearby NC A&T campus detail (Graham, Fort IRC, Gibbs, Student Center) with fast 30-60 FPS
      tiles.errorTarget = isPhotoreal ? 14 : 10;
      tiles.maxDepth = 16;
      tiles.lruCache.minSize = 180;
      tiles.lruCache.maxSize = 420;
      tiles.downloadQueue.maxJobs = 8;
      tiles.parseQueue.maxJobs = 4;

      tiles.addEventListener('load-model', ({ scene }) => {
        this._tilesLoadedCount++;
        scene.traverse((obj) => {
          if (!obj.isMesh) return;
          if (isPhotoreal) {
            obj.castShadow = false;
            obj.receiveShadow = false;
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (const m of mats) {
              if (!m) continue;
              if (m.map) m.map.anisotropy = 4;
              // Keep photogrammetry daylight crisp & natural with our courtyard cutout shader
              this._injectCutoutShader(m, `ava-google3d-cutout-${m.type}-v1`);
            }
          } else {
            obj.castShadow = true;
            obj.receiveShadow = true;
            obj.material = this._osmWallMat;
          }
        });
        if (this._tilesLoadedCount === 1) {
          this._notify(isPhotoreal ? 'Google 3D Campus' : 'Cesium OSM 3D', mode);
        }
      });

      tiles.addEventListener('load-error', (ev) => {
        // Automatic silent fallback: if Google 3D Tiles via Ion fails, fall back cleanly to Cesium OSM 3D Buildings!
        if (this.mode === 'photoreal' && this._tilesLoadedCount === 0) {
          console.warn('[StudioCampusTiles] Google 3D Tiles unavailable, falling back to Cesium OSM 3D Buildings:', ev?.error?.message || '');
          this._switching = false;
          this.setMode('osm');
        }
      });

      this.tilesRenderer = tiles;
      this._applyEnuTransform();
      this.group.add(tiles.group);
      this._syncCamera(true);
    } finally {
      this._switching = false;
    }
  }

  _syncCamera(force = false) {
    if (!this.tilesRenderer) return;
    const cam = this.studio.activeCamera;
    if (!cam) return;
    if (force || this._activeCamera !== cam) {
      if (this._activeCamera) {
        try { this.tilesRenderer.deleteCamera(this._activeCamera); } catch (_) {}
      }
      this.tilesRenderer.setCamera(cam);
      this._activeCamera = cam;
    }
    this.tilesRenderer.setResolutionFromRenderer(cam, this.studio.renderer);
  }

  _update() {
    if (!this.tilesRenderer || !this.group.visible) return;
    this._syncCamera(false);
    this.studio.activeCamera?.updateMatrixWorld();
    this.tilesRenderer.update();
  }

  dispose() {
    this._disposeActiveTileset();
  }
}

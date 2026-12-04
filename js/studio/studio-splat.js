// js/studio/studio-splat.js
// Phase C — Photorealistic 3D Gaussian Splatting (3DGS) Reality Mode Controller via SparkJS 2.4.0.
// Streams Niantic .SPZ trained locally on RTX 3090 directly inside Three.js Studio with shared Z-depth
// compositing alongside proposed 3D trees, architectural people, stormwater flow, 1-ft contours & Rain Gardens.

import * as THREE from 'three';

export class StudioSplat {
  constructor(studioScene, studioAssets, showToast = () => {}) {
    this.studio = studioScene;
    this.assets = studioAssets;
    this.scene = studioScene.scene;
    this.showToast = showToast;

    this.mode = 'cad'; // 'cad' | 'reality' | 'hybrid'
    this.opacity = 1.0;
    this.loaded = false;
    this.loading = false;
    this.sparkRenderer = null;
    this.splatMesh = null;
    this.splatGroup = new THREE.Group();
    this.splatGroup.visible = false;
    this.scene.add(this.splatGroup);

    this.onStateChange = null;
  }

  hasAsset() {
    return Boolean(this.assets?.meta?.gaussianSplat?.spzUrl);
  }

  getInfo() {
    return this.assets?.meta?.gaussianSplat || null;
  }

  async ensureLoaded() {
    if (this.loaded) return true;
    if (this.loading) return false;
    const info = this.getInfo();
    if (!info?.spzUrl) {
      this.showToast('3DGS Reality cloud metadata not found');
      return false;
    }

    this.loading = true;
    this.onStateChange?.({ status: 'loading', mode: this.mode });
    this.showToast(`Streaming 3DGS Reality Cloud (${info.sizeMB} MB · ${(info.splatCount / 1000).toFixed(0)}K splats)...`);

    try {
      const sparkMod = await import('@sparkjsdev/spark');
      const { SparkRenderer, SplatMesh } = sparkMod;

      if (!this.sparkRenderer) {
        this.sparkRenderer = new SparkRenderer({ renderer: this.studio.renderer });
        this.scene.add(this.sparkRenderer);
      }

      const url = `${info.spzUrl}?v=11`;
      this.splatMesh = new SplatMesh({ url });
      this.splatMesh.opacity = this.opacity;
      this.splatGroup.add(this.splatMesh);

      if (this.splatMesh.initialized) {
        await this.splatMesh.initialized;
      }

      this.loaded = true;
      this.loading = false;
      this.onStateChange?.({ status: 'ready', mode: this.mode, info });
      this.showToast(`3DGS Reality Mode Ready (${(info.splatCount / 1000).toFixed(0)}K photorealistic splats)`);
      return true;
    } catch (err) {
      this.loading = false;
      console.error('[StudioSplat] Failed to initialize SparkJS 3DGS:', err);
      this.onStateChange?.({ status: 'error', error: err.message });
      this.showToast(`3DGS load error: ${err.message}`);
      return false;
    }
  }

  async setMode(nextMode) {
    if (!['cad', 'reality', 'hybrid'].includes(nextMode)) return;
    if (nextMode !== 'cad' && !this.loaded) {
      const ok = await this.ensureLoaded();
      if (!ok) {
        this.mode = 'cad';
        this.onStateChange?.({ status: 'idle', mode: 'cad' });
        return;
      }
    }

    this.mode = nextMode;
    const isReality = nextMode === 'reality';
    const isHybrid = nextMode === 'hybrid';
    const showSplat = isReality || isHybrid;

    this.splatGroup.visible = showSplat;
    // Bypass GTAO composer while rendering 3DGS so SparkJS composites crisp splats + meshes at 60 FPS!
    this.studio.bypassPostProcessing = showSplat;

    if (this.splatMesh) {
      this.splatMesh.opacity = isHybrid ? Math.min(this.opacity, 0.86) : this.opacity;
    }

    // In pure 3DGS Reality Mode: hide static CAD courtyard triangles, existing T1/T2 meshes, AND Monroe South/West Link
    // facades (already captured in crisp 3DGS photography!) to eliminate brick Z-fighting while keeping Click-to-Plant trees,
    // architectural people, stormwater flow, 1-ft contours & raycast inspection live!
    this.assets.courtyardGroup.visible = !isReality;
    this.assets.bedsGroup.visible = !isReality && (document.getElementById('chkNativePlanting')?.checked ?? true);

    for (const mesh of (this.assets.contextMeshes || [])) {
      const bid = mesh.userData?.buildingInfo?.id;
      if (bid === 'bldg_00' || bid === 'bldg_02') {
        mesh.visible = !isReality;
      }
    }

    Object.values(this.assets.existingTrees || {}).forEach((rec) => {
      if (rec.group) rec.group.visible = !isReality;
    });

    if (showSplat && this.studio.mode === 'ortho') {
      this.studio.setProjectionMode('perspective');
      this.studio.flyToPreset('canopy', 750);
    }

    this.onStateChange?.({ status: this.loaded ? 'ready' : 'idle', mode: this.mode, info: this.getInfo() });
  }

  setOpacity(val) {
    this.opacity = Math.max(0.15, Math.min(1.0, Number(val) || 1.0));
    if (this.splatMesh) {
      this.splatMesh.opacity = this.opacity;
    }
  }
}

// js/studio/studio-xr.js
// Native WebXR VR (Meta Quest 2 / 3 / 3S / Pro & Vision Pro) + Apple Quick Look AR (.USDZ) Export.
// Runs directly inside the browser with ZERO app install or tethered workstation!

import * as THREE from 'three';
import { USDZExporter } from 'three/addons/exporters/USDZExporter.js';

export class StudioXR {
  constructor(studioScene, studioAssets, showToast) {
    this.studio = studioScene;
    this.assets = studioAssets;
    this.showToast = showToast;
    this.vrSupported = false;
    this.currentSession = null;
    this.xrRig = null;
    this._controllers = [];
    this._teleportMarker = null;
    this._raycaster = new THREE.Raycaster();
    this._tempMatrix = new THREE.Matrix4();
  }

  async init(btnEnterVR, btnExportUSDZ) {
    this.btnVR = btnEnterVR;
    this.btnUSDZ = btnExportUSDZ;

    // Enable native Three.js WebXR pipeline
    this.studio.renderer.xr.enabled = true;
    this.studio.renderer.xr.setReferenceSpaceType('local-floor');

    // Create XR Camera Rig parked at Inspiration Courtyard East Entry (1:1 human eye height!)
    this.xrRig = new THREE.Group();
    this.xrRig.position.set(16.0, 1.35, 1.2);
    this.studio.scene.add(this.xrRig);

    // Subtle glowing gold teleport target ring for Meta Quest controller pointing
    const mGeo = new THREE.RingGeometry(0.24, 0.34, 28);
    mGeo.rotateX(-Math.PI / 2);
    this._teleportMarker = new THREE.Mesh(
      mGeo,
      new THREE.MeshBasicMaterial({ color: 0xfdb927, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
    );
    this._teleportMarker.visible = false;
    this.studio.scene.add(this._teleportMarker);

    this._setupControllers();

    if ('xr' in navigator && navigator.xr?.isSessionSupported) {
      try {
        this.vrSupported = await navigator.xr.isSessionSupported('immersive-vr');
      } catch (_) {
        this.vrSupported = false;
      }
    }

    if (this.btnVR) {
      if (this.vrSupported) {
        this.btnVR.querySelector('span').textContent = 'Enter VR';
        this.btnVR.title = 'Enter 1:1 Wireless Meta Quest / WebXR Immersion';
      } else {
        this.btnVR.querySelector('span').textContent = 'VR Ready';
        this.btnVR.title = 'WebXR Ready — Open this URL in Meta Quest Browser to walk 1:1 inside Inspiration Courtyard!';
      }
      this.btnVR.addEventListener('click', () => this.toggleVR());
    }

    if (this.btnUSDZ) {
      this.btnUSDZ.addEventListener('click', () => this.exportUSDZ());
    }
  }

  _setupControllers() {
    const renderer = this.studio.renderer;
    const lineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, -24)
    ]);
    const lineMat = new THREE.LineBasicMaterial({ color: 0xfdb927, transparent: true, opacity: 0.75 });

    for (let i = 0; i < 2; i++) {
      const ctrl = renderer.xr.getController(i);
      ctrl.add(new THREE.Line(lineGeo, lineMat));
      ctrl.addEventListener('selectend', () => this._tryTeleportFromController(ctrl));
      this.xrRig.add(ctrl);
      this._controllers.push(ctrl);
    }
  }

  _getControllerHit(ctrl) {
    this._tempMatrix.identity().extractRotation(ctrl.matrixWorld);
    this._raycaster.ray.origin.setFromMatrixPosition(ctrl.matrixWorld);
    this._raycaster.ray.direction.set(0, 0, -1).applyMatrix4(this._tempMatrix);
    const hits = this._raycaster.intersectObjects(this.assets.partMeshes, false);
    return hits.length > 0 ? hits[0] : null;
  }

  _tryTeleportFromController(ctrl) {
    if (!this.currentSession) return;
    const hit = this._getControllerHit(ctrl);
    if (hit) {
      this.xrRig.position.set(hit.point.x, hit.point.y, hit.point.z);
    }
  }

  async toggleVR() {
    if (this.currentSession) {
      await this.currentSession.end();
      return;
    }
    if (!this.vrSupported || !navigator.xr) {
      this.showToast('WebXR Ready! Open this exact URL in Meta Quest Browser (or Vision Pro Safari) and tap "Enter VR" for wireless 1:1 walkthrough.');
      return;
    }

    try {
      const session = await navigator.xr.requestSession('immersive-vr', {
        optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking']
      });
      this.currentSession = session;
      this.studio.setProjectionMode('perspective');
      // Attach camera into XR rig at East Entry eye-level & pause desktop RAF in favor of XR setAnimationLoop (72-90 FPS stereo!)
      this.xrRig.add(this.studio.perspCam);
      this.studio.controls.enabled = false;

      await this.studio.renderer.xr.setSession(session);
      if (this.btnVR) this.btnVR.querySelector('span').textContent = 'Exit VR';

      // Switch to WebXR stereo loop
      this.studio.renderer.setAnimationLoop(() => {
        let hitAny = false;
        for (const ctrl of this._controllers) {
          const hit = this._getControllerHit(ctrl);
          if (hit) {
            this._teleportMarker.position.set(hit.point.x, hit.point.y + 0.04, hit.point.z);
            this._teleportMarker.visible = true;
            hitAny = true;
            break;
          }
        }
        if (!hitAny) this._teleportMarker.visible = false;
        this.studio.renderer.render(this.studio.scene, this.studio.perspCam);
      });

      session.addEventListener('end', () => {
        this.currentSession = null;
        this._teleportMarker.visible = false;
        this.studio.renderer.setAnimationLoop(null);
        this.xrRig.remove(this.studio.perspCam);
        this.studio.scene.add(this.studio.perspCam);
        this.studio.controls.enabled = true;
        if (this.btnVR) this.btnVR.querySelector('span').textContent = 'Enter VR';
        this.studio.flyToPreset('entry', 400);
      });
    } catch (err) {
      console.error('[StudioXR] VR session start failed:', err);
      this.showToast(`VR unavailable: ${err.message}`);
    }
  }

  async exportUSDZ() {
    this.showToast('Packing Inspiration Courtyard 3D model for Apple AR (.usdz)...');
    try {
      const exporter = new USDZExporter();
      // Export clean architectural courtyard + surrounding Monroe/McNair envelope at true metric scale!
      const exportGroup = new THREE.Group();
      exportGroup.add(this.assets.courtyardGroup.clone(true));
      if (this.assets.contextGroup.visible) {
        exportGroup.add(this.assets.contextGroup.clone(true));
      }
      const arraybuffer = await exporter.parseAsync(exportGroup);
      const blob = new Blob([arraybuffer], { type: 'application/octet-stream' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `AVA_Inspiration_Courtyard_v13_AR.usdz`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      this.showToast('Exported AR .usdz — AirDrop to iPhone, iPad, or Vision Pro to view in AR!');
    } catch (err) {
      console.error('[StudioXR] USDZ export error:', err);
      this.showToast(`USDZ export error: ${err.message}`);
    }
  }
}

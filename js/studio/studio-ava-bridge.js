// js/studio/studio-ava-bridge.js
// 1-Click Three.js Viewport -> Secure Server-Side AVA Gemini AI Architectural Renderer.
// Uses /.netlify/functions/gemini-image-proxy (zero client-side API key exposure).

const IMAGE_MODELS = [
  'gemini-3.1-flash-image',
  'gemini-3-pro-image',
  'gemini-2.5-flash-image'
];

export class StudioAvaBridge {
  constructor(studioScene, studioInspector, uiRefs, showToast) {
    this.studio = studioScene;
    this.inspector = studioInspector;
    this.ui = uiRefs;
    this.showToast = showToast;
    this.lastBeforeUrl = null;
    this.lastAfterUrl = null;
    this.isRendering = false;

    this._bindModalEvents();
  }

  _bindModalEvents() {
    const slider = this.ui.compareSlider;
    if (slider) {
      slider.addEventListener('input', () => {
        const pct = Number(slider.value);
        if (this.ui.compareBeforeClip) {
          this.ui.compareBeforeClip.style.clipPath = `inset(0 ${100 - pct}% 0 0)`;
        }
        if (this.ui.compareDivider) {
          this.ui.compareDivider.style.left = `${pct}%`;
        }
      });
    }

    this.ui.btnCloseCompare?.addEventListener('click', () => this.closeCompareModal());
    this.ui.compareModal?.addEventListener('click', (e) => {
      if (e.target === this.ui.compareModal) this.closeCompareModal();
    });
    this.ui.btnModalDownload?.addEventListener('click', () => this.downloadWatermarkedRender());
    this.ui.btnDownloadRender?.addEventListener('click', () => this.downloadWatermarkedRender());
    this.ui.btnOpenCompare?.addEventListener('click', () => this.openCompareModal());
  }

  _buildPrompt(userPrompt, isOrtho) {
    if (isOrtho) {
      return `You are AVA (Adaptive Visualization Assistant), a senior landscape architect by Think! Design and Planning, LLC.
TASK: Transform this exact true-scale top-down ORTHOGRAPHIC 3D CAD plan of Inspiration Courtyard at NC A&T State University into a museum-grade landscape architecture Master Plan rendering.
CRITICAL GEOMETRY LOCK: Preserve the EXACT orthographic top-down projection, true-north alignment, building roof footprints (Monroe Hall to the north, McNair Hall to the south, West Academic Wing to the west), primary walk geometry, and scale. Do NOT tilt the camera into perspective.
STORMWATER RULES: NO reflecting pools, NO fountains, NO open water channels. Show lush vegetated rain gardens at downspout discharge points and permeable unit paving only.
GRAPHIC QUALITY: Crisp architectural presentation plan with realistic layered Piedmont NC native tree canopies casting clean soft directional shadows, vibrant native pollinator beds, finely textured permeable plazas, and clean border edge fidelity. No floating text labels or callout boxes.
USER DESIGN DIRECTION: ${userPrompt}`;
    }

    return `You are AVA (Adaptive Visualization Assistant), an award-winning landscape architect by Think! Design and Planning, LLC.
TASK: Render this exact 3D architectural model viewport of Inspiration Courtyard at NC A&T State University (Greensboro, NC — USDA Zone 7b Piedmont) into a breathtaking, hyperrealistic architectural photograph.
CAMERA & ARCHITECTURE LOCK (CRITICAL): Maintain the EXACT camera angle, focal length, eye height, and building geometry of Monroe Hall (red-brown brick north wing), McNair Hall (brick/concrete south tower), and the West glazed connector. Upgrade the 3D CAD materials into authentic real-world photography: natural weathered brick masonry, clear reflective glass windows, real concrete textures, authentic botanical trees with individual sunlit leaves, and natural dappled sunlight matching the scene's shadow direction.
PEOPLE & LIFE: Include 4-6 candid, natural-looking NC A&T State University students (predominantly African American college students in casual campus blue/gold attire) studying, conversing on seat walls, and walking naturally through the courtyard. Crisp, natural photographic faces.
STORMWATER RULES (STRICT): NO decorative fountains, NO reflecting pools, NO open standing water. Show functional vegetated Piedmont rain gardens (sedges, rushes, river stone inlets) and permeable pavers only.
PURE PHOTOGRAPH RULE: Output a clean, unannotated architectural photograph ONLY — zero text overlays, zero callouts, zero arrows.
USER DESIGN DIRECTION: ${userPrompt}`;
  }

  async renderCurrentViewport(userPrompt) {
    if (this.isRendering) return;
    const cleanPrompt = (userPrompt || '').trim() ||
      'Transform into a vibrant NC A&T student innovation plaza with native Piedmont rain gardens, warm timber seat-wall toppers, shaded gathering nodes, and dappled sunlight.';

    this.isRendering = true;
    this._setStatus(true, 'Capturing clean Three.js frame...');
    if (this.ui.btnRunAvaRender) this.ui.btnRunAvaRender.disabled = true;

    try {
      // Clear hover/select emissive highlights for an unblemished architectural capture
      this.inspector.clearVisualHighlights();
      const snap = this.studio.captureCleanFrame(1280);
      this.inspector.restoreVisualHighlights();

      this.lastBeforeUrl = snap.dataUrl;
      const base64Jpeg = snap.dataUrl.split(',')[1];
      const isOrtho = this.studio.mode === 'ortho';
      const fullPrompt = this._buildPrompt(cleanPrompt, isOrtho);

      const payload = {
        contents: [{
          parts: [
            { text: fullPrompt },
            { inlineData: { mimeType: 'image/jpeg', data: base64Jpeg } }
          ]
        }],
        generationConfig: { responseModalities: ['TEXT', 'IMAGE'] }
      };

      let imgData = null;
      let imgMime = 'image/png';
      let lastErr = null;

      for (const model of IMAGE_MODELS) {
        this._setStatus(true, `Rendering via AVA secure proxy (${model})...`);
        try {
          const resp = await fetch('/.netlify/functions/gemini-image-proxy', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ model, payload })
          });
          const rawText = (await resp.text()).trim();
          const parsed = rawText ? JSON.parse(rawText) : {};
          if (!resp.ok || parsed.ok === false) {
            throw new Error(parsed.error || `HTTP ${resp.status}`);
          }
          const parts = parsed.data?.candidates?.[0]?.content?.parts || [];
          for (const pt of parts) {
            if (pt.inlineData?.data) {
              imgData = pt.inlineData.data;
              imgMime = pt.inlineData.mimeType || 'image/png';
              break;
            }
          }
          if (imgData) break;
          lastErr = new Error(`${model} returned no image`);
        } catch (err) {
          lastErr = err;
          console.warn(`[Studio AVA Bridge] ${model} failed:`, err.message);
        }
      }

      if (!imgData) {
        throw lastErr || new Error('Render proxy unavailable. Please try again.');
      }

      this.lastAfterUrl = `data:${imgMime};base64,${imgData}`;
      if (this.ui.recentRenderThumb) this.ui.recentRenderThumb.src = this.lastAfterUrl;
      this.ui.recentRenderCard?.classList.remove('hidden');

      this.openCompareModal();
      this.showToast('AVA architectural render complete!');
    } catch (err) {
      console.error('[Studio AVA Bridge]', err);
      this.showToast(`Render error: ${err.message}`);
    } finally {
      this.isRendering = false;
      this._setStatus(false);
      if (this.ui.btnRunAvaRender) this.ui.btnRunAvaRender.disabled = false;
    }
  }

  _setStatus(visible, text = '') {
    if (!this.ui.renderStatusBox) return;
    this.ui.renderStatusBox.classList.toggle('hidden', !visible);
    if (this.ui.renderStatusText && text) this.ui.renderStatusText.textContent = text;
  }

  openCompareModal() {
    if (!this.lastBeforeUrl || !this.lastAfterUrl || !this.ui.compareModal) return;
    this.ui.compareBeforeImg.src = this.lastBeforeUrl;
    this.ui.compareAfterImg.src = this.lastAfterUrl;
    this.ui.compareSlider.value = '50';
    this.ui.compareBeforeClip.style.clipPath = 'inset(0 50% 0 0)';
    this.ui.compareDivider.style.left = '50%';
    this.ui.compareModal.classList.remove('hidden');
  }

  closeCompareModal() {
    this.ui.compareModal?.classList.add('hidden');
  }

  downloadViewportSnapshot() {
    this.inspector.clearVisualHighlights();
    const snap = this.studio.captureCleanFrame(1920);
    this.inspector.restoreVisualHighlights();
    this._saveWatermarkedImage(snap.dataUrl, `AVA_3D_Studio_View_${this.studio.mode}_${Date.now()}.png`, 'Three.js Architectural Studio (v13)');
    this.showToast('Saved clean viewport snapshot PNG');
  }

  downloadWatermarkedRender() {
    if (!this.lastAfterUrl) return;
    this._saveWatermarkedImage(this.lastAfterUrl, `AVA_Studio_AI_Render_${Date.now()}.png`, 'AVA Architectural Studio · AI Concept Visualization');
    this.showToast('Downloaded watermarked PNG render');
  }

  _saveWatermarkedImage(srcDataUrl, filename, caption) {
    const img = new Image();
    img.onload = () => {
      const barH = Math.max(38, Math.round(img.height * 0.055));
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height + barH;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0);
      ctx.fillStyle = '#002347';
      ctx.fillRect(0, img.height, c.width, barH);
      ctx.fillStyle = '#FDB927';
      ctx.fillRect(0, img.height, c.width, 3);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 ${Math.round(barH * 0.42)}px Outfit, Inter, sans-serif`;
      ctx.fillText(`AVA · ${caption}`, 16, img.height + Math.round(barH * 0.66));
      ctx.fillStyle = '#cbd5e1';
      ctx.textAlign = 'right';
      ctx.font = `500 ${Math.round(barH * 0.36)}px Inter, sans-serif`;
      ctx.fillText('Think! Design and Planning, LLC · Inspiration Courtyard', c.width - 16, img.height + Math.round(barH * 0.65));

      const a = document.createElement('a');
      a.href = c.toDataURL('image/png');
      a.download = filename;
      a.click();
    };
    img.src = srcDataUrl;
  }
}

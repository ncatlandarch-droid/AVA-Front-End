// js/studio/studio-ava-bridge.js
// 1-Click Three.js Viewport -> Secure Server-Side AVA Gemini AI Architectural Renderer.
// Uses /.netlify/functions/gemini-image-proxy (zero client-side API key exposure).

const IMAGE_MODELS = [
  'gemini-3.1-flash-image',
  'gemini-3-pro-image',
  'gemini-2.5-flash-image'
];

export class StudioAvaBridge {
  constructor(studioScene, studioInspector, uiRefs, showToast, hooks = {}) {
    this.studio = studioScene;
    this.inspector = studioInspector;
    this.ui = uiRefs;
    this.showToast = showToast;
    this.hooks = hooks; // { getSceneSummary(), hideAnalyticalOverlays(), restoreAnalyticalOverlays() }
    this.lastBeforeUrl = null;
    this.lastAfterUrl = null;
    this.isRendering = false;
    this.includeAggieStudents = true; // Mandatory candid NC A&T Aggie students & faculty while locking architecture 1:1!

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

  _buildPrompt(userPrompt, isOrtho, sceneSummary = '') {
    const trimmed = (userPrompt || '').trim();
    const isFaithfulOnly = !trimmed;
    const contextLine = sceneSummary ? `\nLIVE MODELED SCENE STATE: ${sceneSummary}` : '';

    if (isOrtho) {
      if (isFaithfulOnly) {
        return `You are AVA (Adaptive Visualization Assistant) by Think! Design and Planning, LLC.
TASK: Photorealistically clean up and render this exact true-scale top-down ORTHOGRAPHIC 3D model of Inspiration Courtyard at NC A&T State University into a crisp, museum-grade aerial architectural plan photograph.${contextLine}
STRICT 1:1 FIDELITY LOCK (DO NOT CHANGE ANYTHING):
- Preserve the EXACT orthographic top-down projection, true-north alignment, building roof footprints, walkway shapes, paving material shown, lawn vs. planting beds shown, exact tree locations & canopy sizes, concrete seat walls, and sculpture.
- Do NOT invent, add, remove, or relocate ANY trees, shrubs, benches, pergolas, fountains, pools, or paths that are not already visibly modeled in the input image.
- Upgrade ONLY texture realism, natural botanical foliage/turf clarity, soft realistic sun shadows, and crisp architectural edge quality. Zero text labels or callouts.`;
      }
      return `You are AVA (Adaptive Visualization Assistant), a senior landscape architect by Think! Design and Planning, LLC.
TASK: Transform this exact true-scale top-down ORTHOGRAPHIC 3D CAD plan of Inspiration Courtyard at NC A&T State University into a museum-grade landscape architecture Master Plan rendering.${contextLine}
CRITICAL GEOMETRY LOCK: Preserve the EXACT orthographic top-down projection, true-north alignment, building roof footprints (Monroe Hall to the north, McNair Hall to the south, West Academic Wing to the west), primary walk geometry, and scale. Do NOT tilt the camera into perspective. Change ONLY what the user explicitly requests below.
STORMWATER RULES: NO reflecting pools, NO fountains, NO open water channels unless explicitly requested.
PURE PLAN RULE: Zero floating text labels or callout boxes.
USER REQUESTED EDITS: ${trimmed}`;
    }

    const peopleBlock = this.includeAggieStudents
      ? `PEOPLE (MANDATORY — AUTHENTIC NC A&T AGGIE CAMPUS LIFE):
- Refine any 3D figures already visible in the frame AND naturally populate the courtyard with 4–7 hyperrealistic, candid North Carolina A&T State University students, faculty, and staff at MAXIMUM CLARITY.
- The majority MUST be African American college-age students (with natural HBCU campus diversity) wearing authentic everyday campus attire including subtle NC A&T Aggie Blue (#004684) and Aggie Gold (#FDB927) hoodies, tees, backpacks, laptops, and smart-casual faculty attire.
- Place students ONLY naturally on the ALREADY-MODELED surfaces: walking/conversing along the modeled concrete walkways, sitting/studying on the existing tiered concrete seat walls, or relaxing in the shade of the existing trees. NEVER invent unmodeled benches, tables, chairs, or structures for them, and NEVER block key building facades.
- FACES & REALISM: Crystal-clear, portrait-sharp natural faces with visible skin texture, authentic candid expressions, natural fabric detail, and crisp grounded contact shadows under every shoe — indistinguishable from a real DSLR campus photograph.`
      : `PEOPLE FIDELITY: Refine ONLY the people already visible in the exact locations and poses shown into candid, photorealistic NC A&T State University students, faculty, and staff (predominantly African American campus community). Do NOT add extra people or change their poses.`;

    if (isFaithfulOnly) {
      return `You are AVA (Adaptive Visualization Assistant), an architectural visualization photography engine by Think! Design and Planning, LLC.
TASK: Render this exact 3D model viewport of Inspiration Courtyard at North Carolina A&T State University (Greensboro, NC) into a crystal-clear, magazine-grade architectural photograph (Lumion / DSLR Canon EOS R5 quality) — keeping EVERY architectural, landscape, and background building element 100% faithfully locked to what is modeled in front of you.${contextLine}
STRICT 1:1 ARCHITECTURE & BACKGROUND LOCK (CRITICAL — DO NOT CHANGE ANY BUILDINGS OR SITE ELEMENTS):
- Keep the EXACT camera framing, focal length, eye height, and horizon line.
- FOREGROUND & COURTYARD ARCHITECTURE LOCKED 1:1: Preserve the exact building facades, rooflines, window counts, window mullions, brick color, and massing of Monroe Hall (red-brick north wing), McNair Hall (brick/concrete south tower & lower wing), and the West glazed connector. Preserve the exact walkway layout & paving material shown, exact tiered concrete seat walls, exact bronze steel sculpture, exact light poles, exact blue metal awnings, and exact HVAC units.
- BACKGROUND CAMPUS SKYLINE LOCKED 1:1: Preserve the exact positions, heights, silhouettes, and layout of all surrounding NC A&T campus buildings and distant tree canopy visible behind and around Monroe & McNair Hall. Polish their photographic texture/lighting realism ONLY — NEVER invent new background towers, NEVER alter or relocate existing background buildings, and NEVER replace campus skyline with generic imaginary buildings!
- VEGETATION LOCKED 1:1: Preserve the exact tree positions, trunks, canopy silhouettes, and seasonal foliage color shown. If the courtyard shows clean mowed fescue lawn, keep it clean mowed fescue lawn — do NOT invent unmodeled flower beds, shrubs, benches, pergolas, fountains, or water features!
${peopleBlock}
- PHOTOREAL UPGRADE ONLY: Replace CG shading with authentic real-world global illumination, natural sunlight bounce off red brick, crisp sky reflections in dark architectural glass, realistic fine-grained concrete/brick/asphalt surfaces, plush manicured fescue turf texture, detailed tree bark and translucent leaves, and crisp natural DSLR depth & clarity.
- PURE PHOTOGRAPH RULE: Zero text overlays, zero watermarks, zero floating labels or diagrams.`;
    }

    return `You are AVA (Adaptive Visualization Assistant), an award-winning landscape architect by Think! Design and Planning, LLC.
TASK: Render this exact 3D architectural model viewport of Inspiration Courtyard at NC A&T State University (Greensboro, NC — USDA Zone 7b Piedmont) into a breathtaking, hyperrealistic architectural photograph, applying ONLY the user's explicit design edits below while keeping ALL architecture, buildings, and background campus context strictly locked.${contextLine}
CAMERA, ARCHITECTURE & BACKGROUND LOCK (CRITICAL): Maintain the EXACT camera angle, focal length, eye height, building facades/windows of Monroe Hall, McNair Hall, West glazed connector, AND all surrounding background NC A&T campus buildings visible beyond the courtyard. NEVER reshape, invent, or relocate background buildings. Do NOT alter unmentioned trees, walls, or lawns.
${peopleBlock}
STORMWATER RULES (STRICT): NO decorative fountains, NO reflecting pools, NO open standing water unless explicitly requested.
PURE PHOTOGRAPH RULE: Output a clean, unannotated architectural photograph ONLY — zero text overlays, zero callouts, zero arrows.
USER REQUESTED EDITS: ${trimmed}`;
  }

  async renderCurrentViewport(userPrompt) {
    if (this.isRendering) return;
    const cleanPrompt = (userPrompt || '').trim();
    const isFaithful = !cleanPrompt;

    this.isRendering = true;
    this._setStatus(true, isFaithful ? 'Capturing clean 3D frame (Faithful 1:1 Polish)...' : 'Capturing clean 3D frame (Guided Edit)...');
    if (this.ui.btnRunAvaRender) this.ui.btnRunAvaRender.disabled = true;

    try {
      // Clear hover/select highlights AND temporarily hide analytical CAD overlays (contours/water/desire lines)
      // so Gemini receives a pure, unblemished architectural 3D viewport!
      this.inspector.clearVisualHighlights();
      const overlayState = this.hooks.hideAnalyticalOverlays?.();
      const snap = this.studio.captureCleanFrame(1280);
      this.hooks.restoreAnalyticalOverlays?.(overlayState);
      this.inspector.restoreVisualHighlights();

      this.lastBeforeUrl = snap.dataUrl;
      const base64Jpeg = snap.dataUrl.split(',')[1];
      const isOrtho = this.studio.mode === 'ortho';
      const sceneSummary = this.hooks.getSceneSummary?.() || '';
      const fullPrompt = this._buildPrompt(cleanPrompt, isOrtho, sceneSummary);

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

// js/studio/studio-inspector.js
// Raycast hover/click inspection across all 70 SketchUp v13 semantic parts & surrounding buildings,
// live RS Means cost + SITES v2 estimator, and CSV Takeoff exporter.

import * as THREE from 'three';
import { CATEGORY_COLORS } from './studio-assets.js?v=14';

function hexToCss(hex) {
  return '#' + hex.toString(16).padStart(6, '0');
}

function formatMoney(n) {
  return '$' + Math.round(n).toLocaleString('en-US');
}

export class StudioInspector {
  constructor(studioScene, studioAssets, uiRefs) {
    this.studio = studioScene;
    this.assets = studioAssets;
    this.ui = uiRefs;

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.hoveredMesh = null;
    this.selectedMesh = null;
    this.plantMode = false;
    this._origEmissive = new WeakMap();
    this._pointerDownXY = [0, 0];

    this._bindPointerEvents();
  }

  _bindPointerEvents() {
    const canvas = this.studio.canvas;

    canvas.addEventListener('pointerdown', (e) => {
      this._pointerDownXY = [e.clientX, e.clientY];
    });

    canvas.addEventListener('pointermove', (e) => {
      this._updatePointerNDC(e);
      if (this.plantMode || this.isInteractionBlocked?.()) {
        this._setHoverMesh(null);
        this._hideTooltip();
        return;
      }
      this._handleHover(e);
    });

    canvas.addEventListener('pointerleave', () => {
      this._setHoverMesh(null);
      this._hideTooltip();
    });

    canvas.addEventListener('pointerup', (e) => {
      if (e.button !== 0) return;
      if (this.isInteractionBlocked?.()) return;
      if (this.interiors?.isPortalClick?.(e)) return;
      const dist = Math.hypot(e.clientX - this._pointerDownXY[0], e.clientY - this._pointerDownXY[1]);
      if (dist > 5) return; // Drag orbit, not click
      this._updatePointerNDC(e);

      if (this.plantMode && typeof this.onPlantClick === 'function') {
        this.raycaster.setFromCamera(this.pointer, this.studio.activeCamera);
        const hits = this.raycaster.intersectObjects(this.assets.lawnMeshes, false);
        if (hits.length > 0) {
          this.onPlantClick(hits[0].point);
        } else {
          this.onPlantMiss?.();
        }
        return;
      }

      this._handleSelect();
    });
  }

  _updatePointerNDC(e) {
    const rect = this.studio.canvas.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  _pickTarget() {
    this.raycaster.setFromCamera(this.pointer, this.studio.activeCamera);
    const candidates = [
      ...this.assets.partMeshes.filter((m) => m.visible),
      ...(this.assets.contextGroup.visible ? this.assets.contextMeshes : [])
    ];
    const hits = this.raycaster.intersectObjects(candidates, false);
    return hits.length > 0 ? hits[0].object : null;
  }

  _applyTint(mesh, hex, intensity) {
    if (!mesh || !mesh.material || !mesh.material.emissive) return;
    if (!this._origEmissive.has(mesh)) {
      this._origEmissive.set(mesh, {
        color: mesh.material.emissive.clone(),
        intensity: mesh.material.emissiveIntensity ?? 1
      });
    }
    mesh.material.emissive.setHex(hex);
    mesh.material.emissiveIntensity = intensity;
  }

  _restoreTint(mesh) {
    if (!mesh || !mesh.material || !mesh.material.emissive) return;
    const saved = this._origEmissive.get(mesh);
    if (saved) {
      mesh.material.emissive.copy(saved.color);
      mesh.material.emissiveIntensity = saved.intensity;
    } else {
      mesh.material.emissive.setHex(0x000000);
      mesh.material.emissiveIntensity = 1;
    }
  }

  _setHoverMesh(mesh) {
    if (mesh === this.hoveredMesh) return;
    if (this.hoveredMesh && this.hoveredMesh !== this.selectedMesh) {
      this._restoreTint(this.hoveredMesh);
    }
    this.hoveredMesh = mesh;
    if (mesh && mesh !== this.selectedMesh) {
      this._applyTint(mesh, 0x38bdf8, 0.24);
    }
  }

  clearVisualHighlights() {
    if (this.hoveredMesh) this._restoreTint(this.hoveredMesh);
    if (this.selectedMesh) this._restoreTint(this.selectedMesh);
    this._hideTooltip();
  }

  restoreVisualHighlights() {
    if (this.selectedMesh) this._applyTint(this.selectedMesh, 0xfdb927, 0.36);
  }

  _handleHover(e) {
    const hit = this._pickTarget();
    this._setHoverMesh(hit);
    if (!hit) {
      this._hideTooltip();
      return;
    }
    const p = hit.userData.partInfo;
    const b = hit.userData.buildingInfo;
    const tip = this.ui.tooltip;
    if (!tip) return;

    if (p) {
      this.ui.tooltipCat.textContent = p.label || p.category;
      this.ui.tooltipName.textContent = p.name;
      this.ui.tooltipMeta.textContent = `${p.area_ft2.toLocaleString()} ft² · Click to inspect`;
    } else if (b) {
      this.ui.tooltipCat.textContent = 'Campus Architecture Context';
      this.ui.tooltipName.textContent = b.name;
      this.ui.tooltipMeta.textContent = `Height ${Math.round(b.heightM * 3.28084)} ft (${b.heightM} m) · Click to inspect`;
    } else {
      this._hideTooltip();
      return;
    }

    const rect = this.studio.container.getBoundingClientRect();
    const x = Math.min(rect.width - 250, Math.max(10, e.clientX - rect.left));
    const y = Math.min(rect.height - 95, Math.max(10, e.clientY - rect.top));
    tip.style.left = `${x}px`;
    tip.style.top = `${y}px`;
    tip.classList.remove('hidden');
  }

  _hideTooltip() {
    this.ui.tooltip?.classList.add('hidden');
  }

  _handleSelect() {
    const hit = this._pickTarget();
    if (this.selectedMesh) {
      this._restoreTint(this.selectedMesh);
    }
    this.selectedMesh = hit;
    if (hit) {
      this._applyTint(hit, 0xfdb927, 0.38);
      this._renderSelectedCard(hit);
      if (typeof this.onPartSelected === 'function') {
        this.onPartSelected(hit.userData.partInfo || hit.userData.buildingInfo);
      }
    }
  }

  _renderSelectedCard(mesh) {
    const card = this.ui.selectedPartCard;
    if (!card) return;
    const p = mesh.userData.partInfo;
    const b = mesh.userData.buildingInfo;

    if (p) {
      const costStr = p.estCost > 0 ? formatMoney(p.estCost) : 'Existing / Verify';
      const unitStr = p.unitCostSF > 0 ? `$${p.unitCostSF.toFixed(2)} / ft²` : 'Unit Allowance';
      card.innerHTML = `
        <span class="mini-badge gold">${this._esc(p.label)}</span>
        <div class="inspect-title">${this._esc(p.name)}</div>
        <div class="inspect-grid">
          <div class="inspect-stat"><span>Plan Area</span><strong>${p.area_ft2.toLocaleString()} ft²</strong></div>
          <div class="inspect-stat"><span>Metric Area</span><strong>${p.area_m2.toLocaleString()} m²</strong></div>
          <div class="inspect-stat"><span>RS Means Basis</span><strong>${this._esc(unitStr)}</strong></div>
          <div class="inspect-stat"><span>Est. Value</span><strong>${this._esc(costStr)}</strong></div>
        </div>
        <div class="inspect-sites">${this._esc(p.sitesCredit)}</div>
      `;
    } else if (b) {
      const hFt = Math.round(b.heightM * 3.28084);
      const lowName = (b.name || '').toLowerCase();
      const interiorTarget = lowName.includes('monroe') ? 'monroe' : (lowName.includes('mcnair') ? 'mcnair' : null);
      const interiorBtn = interiorTarget
        ? `<div class="interior-card-actions" style="margin-top:8px;">
             <button type="button" class="ava-cta-btn" data-walk-door="${interiorTarget}">Walk In Door</button>
             <button type="button" class="secondary-btn" data-open-interior="${interiorTarget}">Cutaway</button>
           </div>`
        : '';
      card.innerHTML = `
        <span class="mini-badge">Architectural Facade Context</span>
        <div class="inspect-title">${this._esc(b.name)}</div>
        <div class="inspect-grid">
          <div class="inspect-stat"><span>Building Height</span><strong>${hFt} ft (${b.heightM} m)</strong></div>
          <div class="inspect-stat"><span>Mesh Fidelity</span><strong>${b.triangles.toLocaleString()} tris</strong></div>
        </div>
        <div class="inspect-sites">Context Lock · Fixed Architectural Envelope</div>
        ${interiorBtn}
      `;
      const walkBtn = card.querySelector('[data-walk-door]');
      if (walkBtn && typeof this.onWalkThroughDoor === 'function') {
        walkBtn.addEventListener('click', () => this.onWalkThroughDoor(walkBtn.dataset.walkDoor));
      }
      const btn = card.querySelector('[data-open-interior]');
      if (btn && typeof this.onOpenInterior === 'function') {
        btn.addEventListener('click', () => this.onOpenInterior(btn.dataset.openInterior));
      }
    }
  }

  renderDashboardMetrics() {
    const man = this.assets.manifest;
    if (!man?.summary) return;
    const cats = man.summary.categories || [];
    const totalSF = man.summary.totalSurfaceSF || 14901.9;
    const canopy = this.assets.getCanopyStats();

    const lawnCat = cats.find((c) => c.category === 'lawn');
    const lawnSF = lawnCat ? lawnCat.area_ft2 : 7459.1;
    const zoneSum = this.drafting?.getProposedZonesSummary ? this.drafting.getProposedZonesSummary() : { count: 0, addedCost: 0, rainGardenSF: 0, permeableSF: 0, sitesBonus: 0 };
    const ppSum = this.pathsPlanting?.getSummary ? this.pathsPlanting.getSummary() : { pathCount: 0, pathCost: 0, perviousPathFt2: 0, plantCount: 0, plantAreaFt2: 0, plantCost: 0, totalCost: 0, sitesBonus: 0 };
    const perviousPct = Math.min(95, Math.round(((lawnSF + zoneSum.rainGardenSF + zoneSum.permeableSF + ppSum.perviousPathFt2) / totalSF) * 100));
    const hardscapePct = Math.max(0, 100 - perviousPct);

    const baseCost = cats.reduce((acc, c) => acc + (c.estCost || 0), 0);
    const understoryCost = canopy.understoryActive ? Math.round(lawnSF * 3.8) : 0;
    const gradingSum = this.grading?.getEarthworkSummary ? this.grading.getEarthworkSummary() : { cutCY: 0, fillCY: 0, earthworkCost: 0, sitesStormBonus: 0 };
    const kitSum = this.kit?.getKitSummary ? this.kit.getKitSummary() : { placedCount: 0, kitCost: 0, demoCount: 0, demoCost: 0, totalCost: 0, totalSeats: 0, shadeSF: 0, sitesBonus: 0 };
    const addedImprovementsCost = canopy.addedTreeCost + understoryCost + zoneSum.addedCost + (gradingSum.earthworkCost || 0) + (kitSum.totalCost || 0) + (ppSum.totalCost || 0);
    const grandTotal = baseCost + addedImprovementsCost;

    // Live SITES v2 Projection (baseline 63 + canopy + native understory + native trees + zones + sculpted stormwater + 3D kit/ADA + paths/native beds)
    let sitesEst = 63;
    sitesEst += Math.min(18, Math.round(canopy.canopyPct * 0.65));
    sitesEst += canopy.understoryActive ? 14 : 0;
    sitesEst += Math.min(12, canopy.nativeCount * 3);
    sitesEst += zoneSum.sitesBonus || 0;
    sitesEst += gradingSum.sitesStormBonus || 0;
    sitesEst += kitSum.sitesBonus || 0;
    sitesEst += ppSum.sitesBonus || 0;
    sitesEst = Math.min(190, sitesEst);
    const tier = sitesEst >= 135 ? 'Platinum' : sitesEst >= 100 ? 'Gold' : sitesEst >= 85 ? 'Silver' : sitesEst >= 70 ? 'Certified' : 'Baseline';
    this._lastMetrics = { sitesEst, tier, addedImprovementsCost, grandTotal, perviousPct };

    if (this.ui.hudTotalSF) this.ui.hudTotalSF.textContent = `${Math.round(totalSF).toLocaleString()} ft²`;
    if (this.ui.hudCanopyPct) this.ui.hudCanopyPct.textContent = `${canopy.canopyPct}% (${canopy.treeCount} trees)`;
    if (this.ui.hudSitesEst) this.ui.hudSitesEst.textContent = `${sitesEst} / 200 · ${tier}`;
    if (this.ui.kpiPervious) this.ui.kpiPervious.textContent = `${hardscapePct}% / ${perviousPct}%`;
    if (this.ui.kpiTotalCost) this.ui.kpiTotalCost.textContent = formatMoney(grandTotal);

    if (this.ui.catList) {
      const rows = cats.map((c) => {
        const dot = hexToCss(CATEGORY_COLORS[c.category] ?? 0x94a3b8);
        return `
          <div class="cat-row">
            <div class="cat-row-left">
              <span class="cat-dot" style="background:${dot}"></span>
              <span class="cat-row-name" title="${this._esc(c.label)}">${this._esc(c.label)} (${c.count})</span>
            </div>
            <span class="cat-row-val">${Math.round(c.area_ft2).toLocaleString()} ft²</span>
          </div>
        `;
      });
      if ((ppSum.plantCount || 0) > 0) {
        rows.unshift(`
          <div class="cat-row">
            <div class="cat-row-left">
              <span class="cat-dot" style="background:#10b981"></span>
              <span class="cat-row-name">Painted NC Native Guilds (${ppSum.plantAreaFt2} ft²)</span>
            </div>
            <span class="cat-row-val">${formatMoney(ppSum.plantCost)}</span>
          </div>
        `);
      }
      if ((ppSum.pathCount || 0) > 0) {
        rows.unshift(`
          <div class="cat-row">
            <div class="cat-row-left">
              <span class="cat-dot" style="background:#38bdf8"></span>
              <span class="cat-row-name">3D Spline Walkways (${ppSum.pathCount})</span>
            </div>
            <span class="cat-row-val">${formatMoney(ppSum.pathCost)}</span>
          </div>
        `);
      }
      if ((kitSum.demoCount || 0) > 0) {
        rows.unshift(`
          <div class="cat-row">
            <div class="cat-row-left">
              <span class="cat-dot" style="background:#ef4444"></span>
              <span class="cat-row-name">Selective Demolition (${kitSum.demoCount} elements)</span>
            </div>
            <span class="cat-row-val">${formatMoney(kitSum.demoCost)}</span>
          </div>
        `);
      }
      if ((kitSum.placedCount || 0) > 0) {
        rows.unshift(`
          <div class="cat-row">
            <div class="cat-row-left">
              <span class="cat-dot" style="background:#fdb927"></span>
              <span class="cat-row-name">3D Site Furnishings &amp; Structures (${kitSum.placedCount})</span>
            </div>
            <span class="cat-row-val">${formatMoney(kitSum.kitCost)}</span>
          </div>
        `);
      }
      if ((gradingSum.earthworkCost || 0) > 0) {
        rows.unshift(`
          <div class="cat-row">
            <div class="cat-row-left">
              <span class="cat-dot" style="background:#f59e0b"></span>
              <span class="cat-row-name">Sculpted Earthwork (${gradingSum.cutCY} Cut / ${gradingSum.fillCY} Fill CY)</span>
            </div>
            <span class="cat-row-val">${formatMoney(gradingSum.earthworkCost)}</span>
          </div>
        `);
      }
      if (zoneSum.count > 0) {
        rows.unshift(`
          <div class="cat-row">
            <div class="cat-row-left">
              <span class="cat-dot" style="background:#10b981"></span>
              <span class="cat-row-name">Drafted Proposed Zones (${zoneSum.count})</span>
            </div>
            <span class="cat-row-val">${formatMoney(zoneSum.addedCost)}</span>
          </div>
        `);
      }
      if (canopy.plantedCount > 0) {
        rows.unshift(`
          <div class="cat-row">
            <div class="cat-row-left">
              <span class="cat-dot" style="background:#22c55e"></span>
              <span class="cat-row-name">Proposed New Trees (${canopy.plantedCount})</span>
            </div>
            <span class="cat-row-val">${formatMoney(canopy.addedTreeCost)}</span>
          </div>
        `);
      }
      this.ui.catList.innerHTML = rows.join('');
    }
    this.onMetricsUpdated?.(this._lastMetrics);
  }

  getLastMetrics() {
    return this._lastMetrics || { sitesEst: 71, tier: 'Certified', addedImprovementsCost: 0, grandTotal: 244351, perviousPct: 50 };
  }

  exportTakeoffCSV() {
    const man = this.assets.manifest;
    if (!man?.parts) return;
    const headers = ['NodeID', 'Category', 'Element Name', 'Area_SF', 'Area_M2', 'Height_M', 'RSMeans_Unit_SF', 'Est_Cost_USD', 'SITES_v2_Credit'];
    const lines = [headers.join(',')];
    for (const p of man.parts) {
      const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      lines.push([
        esc(p.nodeId), esc(p.label), esc(p.name),
        p.area_ft2, p.area_m2, p.heightM, p.unitCostSF, p.estCost, esc(p.sitesCredit)
      ].join(','));
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `AVA_Inspiration_Courtyard_v13_Takeoff_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  _esc(str) {
    return String(str ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }
}

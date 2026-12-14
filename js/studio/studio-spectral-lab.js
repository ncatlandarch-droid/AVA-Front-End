// js/studio/studio-spectral-lab.js
// Spectral Reflectance, Albedo / Cooling ROI & Interactive Classroom Lab Puzzles
// Developed for Dr. Momtanu Chakraborty (Intelligent Agro Systems Lab, NRED/CAES) &
// W. Chris Harrison (Landscape Architecture, NC A&T) — Evans-Allen Year 3 (FY 2027).
// Purely modular: reads live 3D Studio geometry/materials and supports real spectroradiometer CSV uploads.

const DEFAULT_SIGNATURES = {
  concrete: {
    label: 'Broom Concrete',
    albedo: 0.34,
    runoffC: 0.90,
    peakTempF: 118,
    color: '#cbd5e1',
    // Reflectance % at [450, 550, 650, 750, 850, 950] nm (Visible Blue/Green/Red -> NIR)
    curve: [28, 33, 36, 38, 39, 38],
  },
  aggregate: {
    label: 'Exposed Aggregate',
    albedo: 0.28,
    runoffC: 0.85,
    peakTempF: 123,
    color: '#94a3b8',
    curve: [22, 26, 30, 33, 34, 33],
  },
  paver_brick: {
    label: 'Permeable Clay Brick',
    albedo: 0.26,
    runoffC: 0.52,
    peakTempF: 120,
    color: '#d97757',
    curve: [14, 19, 34, 41, 44, 43],
  },
  bluestone: {
    label: 'Piedmont Bluestone',
    albedo: 0.22,
    runoffC: 0.78,
    peakTempF: 127,
    color: '#64748b',
    curve: [19, 22, 23, 25, 26, 25],
  },
  lawn: {
    label: 'Mowed Fescue Lawn',
    albedo: 0.21,
    runoffC: 0.38,
    peakTempF: 94,
    color: '#84cc16',
    curve: [6, 15, 7, 46, 52, 50],
  },
  native_matrix: {
    label: 'Piedmont Native Matrix (75% Swap)',
    albedo: 0.26,
    runoffC: 0.14,
    peakTempF: 85,
    color: '#22c55e',
    curve: [5, 17, 6, 58, 66, 63],
  },
  oak_canopy: {
    label: 'Willow / Red Oak Canopy',
    albedo: 0.18,
    runoffC: 0.12,
    peakTempF: 81,
    color: '#34d399',
    curve: [4, 13, 5, 54, 62, 60],
  },
};

const WAVELENGTHS_NM = [450, 550, 650, 750, 850, 950];

export class StudioSpectralLab {
  constructor(deps, showToast = () => {}) {
    this.assets = deps.assets;
    this.grading = deps.grading;
    this.pathsPlanting = deps.pathsPlanting;
    this.inspector = deps.inspector;
    this.showToast = showToast;

    this.activeWalkMat = 'concrete';
    this.nativeSwap75 = false;
    this.customCurves = {}; // uploaded from ASD / Ocean Insight spectroradiometer CSV
    this.uploadedFileName = null;
    this.lastMetrics = null;
  }

  setWalkMaterial(matKey) {
    if (DEFAULT_SIGNATURES[matKey]) {
      this.activeWalkMat = matKey;
      this.refresh();
    }
  }

  setNativeSwap75(enabled) {
    this.nativeSwap75 = Boolean(enabled);
    // Reflect visually in 3D courtyard by turning on proposed native Piedmont planting beds!
    if (this.assets?.bedsGroup) {
      this.assets.bedsGroup.visible = this.nativeSwap75;
      const chk = document.getElementById('chkNativePlanting');
      if (chk) chk.checked = this.nativeSwap75;
    }
    this.refresh();
    this.showToast(
      this.nativeSwap75
        ? '75% Turf -> Biodiverse Piedmont Matrix active: Albedo, runoff & cooling ROI updated live'
        : 'Restored baseline mowed turf spectral profile'
    );
  }

  // Parse real Spectroradiometer CSV (columns: wavelength_nm, reflectance_pct or species columns)
  importSpectroCSV(csvText, fileName = 'spectroradiometer.csv') {
    const lines = csvText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines.length < 3) throw new Error('CSV requires header + wavelength rows (450–950 nm).');

    const headers = lines[0].split(',').map((h) => h.replace(/"/g, '').trim());
    const samples = [];
    for (let r = 1; r < lines.length; r++) {
      const cols = lines[r].split(',').map((c) => parseFloat(c.replace(/"/g, '').trim()));
      if (!Number.isFinite(cols[0]) || !Number.isFinite(cols[1])) continue;
      // Accept 0..1 or 0..100 reflectance scale
      const reflPct = cols[1] <= 1.2 ? cols[1] * 100 : cols[1];
      samples.push({ nm: cols[0], refl: Math.max(0, Math.min(100, reflPct)) });
    }
    if (samples.length < 2) throw new Error('Could not read numeric wavelength (nm) and reflectance values.');

    // Resample cleanly onto the 6 canonical VIS-NIR bands (450..950 nm)
    const curve = WAVELENGTHS_NM.map((targetNm) => {
      let nearest = samples[0];
      let bestD = Infinity;
      for (const s of samples) {
        const d = Math.abs(s.nm - targetNm);
        if (d < bestD) { bestD = d; nearest = s; }
      }
      return Math.round(nearest.refl * 10) / 10;
    });

    const meanAlbedo = Math.max(0.05, Math.min(0.85, (curve.reduce((a, b) => a + b, 0) / curve.length) / 100));
    const sampleName = headers[1] && !/refl|val/i.test(headers[1]) ? headers[1] : fileName.replace(/\.csv$/i, '');

    this.customCurves.lab_sample = {
      label: `Lab Measure: ${sampleName}`,
      albedo: Number(meanAlbedo.toFixed(2)),
      runoffC: 0.16,
      peakTempF: Math.round(112 - meanAlbedo * 58),
      color: '#fdb927',
      curve,
    };
    this.uploadedFileName = fileName;
    this.refresh();
    return this.customCurves.lab_sample;
  }

  evaluateMetrics() {
    const canopy = this.assets?.getCanopyStats?.() || { canopyPct: 8.2, treeCount: 2 };
    const ew = this.grading?.getEarthworkSummary?.() || { cutCY: 0, fillCY: 0, estCost: 0 };
    const pp = this.pathsPlanting?.getSummary?.() || { plantAreaFt2: 0, pathCount: 0 };

    const walkSig = DEFAULT_SIGNATURES[this.activeWalkMat] || DEFAULT_SIGNATURES.concrete;
    const softSig = this.nativeSwap75 ? DEFAULT_SIGNATURES.native_matrix : DEFAULT_SIGNATURES.lawn;
    const canopySig = DEFAULT_SIGNATURES.oak_canopy;

    const totalAreaSF = 14902;
    const hardFrac = 0.48;
    const canopyFrac = Math.max(0.05, Math.min(0.65, (canopy.canopyPct || 8.2) / 100));
    const softFrac = Math.max(0.10, 1 - hardFrac);

    // Weighted courtyard albedo + surface temp (canopy shading cools underlying hardscape/turf!)
    const baseAlbedo = hardFrac * walkSig.albedo + softFrac * softSig.albedo;
    const effectiveAlbedo = Number((baseAlbedo * (1 - canopyFrac * 0.25) + canopySig.albedo * canopyFrac * 0.25 + (this.nativeSwap75 ? 0.03 : 0)).toFixed(2));

    const baselineTempF = 109.5;
    const unshadedTempF = hardFrac * walkSig.peakTempF + softFrac * softSig.peakTempF;
    const shadeCoolF = canopyFrac * 18.5 + (this.nativeSwap75 ? 4.2 : 0) + (ew.cutCY > 4 ? 1.8 : 0);
    const peakSurfaceF = Math.round((unshadedTempF - shadeCoolF) * 10) / 10;
    const tempDeltaF = Math.round((baselineTempF - peakSurfaceF) * 10) / 10;

    // 1-inch design storm runoff (Rational Method Q = C * i * A + sculpted rain-garden retention)
    const baselineC = 0.65;
    const extraNativeFrac = Math.min(0.35, (pp.plantAreaFt2 || 0) / totalAreaSF + (this.nativeSwap75 ? 0.28 : 0));
    const compositeC = Math.max(0.18, Number((hardFrac * walkSig.runoffC + softFrac * softSig.runoffC - extraNativeFrac * 0.26).toFixed(2)));
    const baselineGal = Math.round(totalAreaSF * (1 / 12) * 7.48052 * baselineC);
    const sculptedStorageGal = Math.round((ew.cutCY || 0) * 201.97 * 0.65); // 65% void storage in excavated basins
    const proposedGal = Math.max(0, Math.round(totalAreaSF * (1 / 12) * 7.48052 * compositeC) - sculptedStorageGal);
    const runoffReductionPct = Math.max(0, Math.min(100, Math.round(((baselineGal - proposedGal) / Math.max(1, baselineGal)) * 100)));

    // Estimated annual HVAC cooling savings for adjacent Monroe & McNair south/north walls
    const annualCoolingSavings = Math.max(0, Math.round(tempDeltaF * 195 + (this.nativeSwap75 ? 480 : 0)));
    const estInterventionCost = Math.round((ew.earthworkCost || ew.estCost || 0) + (this.nativeSwap75 ? 14800 : 0) + (pp.plantAreaFt2 || 0) * 11);
    const lifeMeter = Math.min(100, Math.round(28 + canopy.canopyPct * 1.4 + (this.nativeSwap75 ? 32 : 0) + Math.min(20, (pp.plantAreaFt2 || 0) / 80) + Math.min(12, (ew.cutCY || 0) * 1.5)));

    // Evaluate 3 Classroom Lab Puzzles live!
    const puzzles = [
      {
        id: 'hydrology',
        title: 'Hydrology Puzzle: Cut 1" Runoff ≥ 35% Under $25K',
        target: `Runoff -${runoffReductionPct}% · Est $${estInterventionCost.toLocaleString()}`,
        passed: runoffReductionPct >= 35 && estInterventionCost <= 25000,
        hint: 'Sculpt rain gardens (Design tab) or switch paving to Brick + activate 75% Native Matrix.',
      },
      {
        id: 'thermal',
        title: 'Spectral / Heat Puzzle: Cool Surface ≥ 6.0°F',
        target: `Cooling -${Math.max(0, tempDeltaF).toFixed(1)}°F · Albedo ${effectiveAlbedo}`,
        passed: tempDeltaF >= 6.0,
        hint: 'Increase tree canopy (Trees tab) and replace dark paving / turf with native Piedmont matrix.',
      },
      {
        id: 'ecology',
        title: 'Biodiversity Life-Meter: Reach ≥ 65 / 100',
        target: `Life-Meter ${lifeMeter}/100 · ${canopy.treeCount} Trees`,
        passed: lifeMeter >= 65,
        hint: 'Enable 75% Native Matrix swap or paint native perennial guilds in Design.',
      },
    ];

    this.lastMetrics = {
      effectiveAlbedo,
      compositeC,
      peakSurfaceF,
      tempDeltaF,
      baselineGal,
      proposedGal,
      runoffReductionPct,
      annualCoolingSavings,
      estInterventionCost,
      lifeMeter,
      canopyPct: canopy.canopyPct,
      cutCY: ew.cutCY || 0,
      fillCY: ew.fillCY || 0,
      puzzles,
      walkSig,
      softSig,
    };
    return this.lastMetrics;
  }

  _buildSpectrumSVG(m) {
    const curves = [
      { label: m.walkSig.label, color: m.walkSig.color, pts: m.walkSig.curve },
      { label: m.softSig.label, color: m.softSig.color, pts: m.softSig.curve },
    ];
    if (this.customCurves.lab_sample) {
      curves.push({ label: this.customCurves.lab_sample.label, color: '#fdb927', pts: this.customCurves.lab_sample.curve });
    }

    const w = 290, h = 112, padL = 26, padR = 10, padT = 10, padB = 22;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const toX = (idx) => padL + (idx / (WAVELENGTHS_NM.length - 1)) * plotW;
    const toY = (pct) => padT + (1 - Math.min(80, pct) / 80) * plotH;

    const polyLines = curves.map((c) => {
      const d = c.pts.map((v, i) => `${toX(i).toFixed(1)},${toY(v).toFixed(1)}`).join(' ');
      return `<polyline fill="none" stroke="${c.color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" points="${d}" />`;
    }).join('');

    const xTicks = WAVELENGTHS_NM.map((nm, i) =>
      `<text x="${toX(i).toFixed(1)}" y="${h - 5}" text-anchor="middle" fill="#94a3b8" font-size="8.5">${nm}</text>`
    ).join('');

    const legend = curves.map((c) =>
      `<span class="spec-leg-item"><i style="background:${c.color}"></i>${c.label}</span>`
    ).join('');

    return `
      <svg viewBox="0 0 ${w} ${h}" class="spectral-svg" role="img" aria-label="450 to 950 nanometer spectral reflectance chart">
        <rect x="${padL}" y="${padT}" width="${plotW}" height="${plotH}" fill="rgba(15,23,42,0.55)" rx="4" />
        <line x1="${padL}" y1="${toY(40).toFixed(1)}" x2="${w - padR}" y2="${toY(40).toFixed(1)}" stroke="rgba(148,163,184,0.22)" stroke-dasharray="3 3" />
        <text x="4" y="${padT + 8}" fill="#94a3b8" font-size="8">80%</text>
        <text x="4" y="${toY(40) + 3}" fill="#94a3b8" font-size="8">40%</text>
        <text x="8" y="${h - padB}" fill="#94a3b8" font-size="8">0%</text>
        ${polyLines}
        ${xTicks}
      </svg>
      <div class="spec-legend">${legend}</div>
    `;
  }

  refresh() {
    const m = this.evaluateMetrics();
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    set('specAlbedoVal', `${m.effectiveAlbedo}`);
    set('specRunoffVal', `-${m.runoffReductionPct}%`);
    set('specTempVal', `${m.peakSurfaceF}°F`);
    set('specEnergyVal', `$${m.annualCoolingSavings.toLocaleString()}/yr`);
    set('specLifeVal', `${m.lifeMeter} / 100`);

    const chartEl = document.getElementById('spectralChartWrap');
    if (chartEl) chartEl.innerHTML = this._buildSpectrumSVG(m);

    const pList = document.getElementById('classroomPuzzlesList');
    if (pList) {
      const passedCount = m.puzzles.filter((p) => p.passed).length;
      set('puzzleScoreBadge', `${passedCount} / ${m.puzzles.length} Verified`);
      pList.innerHTML = m.puzzles.map((p) => `
        <div class="puzzle-card ${p.passed ? 'passed' : ''}">
          <div class="puzzle-head">
            <strong>${p.title}</strong>
            <span class="mini-badge ${p.passed ? 'green' : ''}">${p.passed ? 'PASS' : 'OPEN'}</span>
          </div>
          <div class="puzzle-meta">${p.target}</div>
          ${p.passed ? '' : `<div class="puzzle-hint">${p.hint}</div>`}
        </div>
      `).join('');
    }
  }

  // Export verified student lab engineering report for Canvas LMS (defeats generic AI spreadsheet cheating!)
  exportCanvasLabReport() {
    const m = this.evaluateMetrics();
    const ts = new Date().toISOString();
    const verificationCode = `NCAT-AV-${Math.abs(Math.round(m.effectiveAlbedo * 997 + m.runoffReductionPct * 31 + m.lifeMeter * 17)).toString(36).toUpperCase()}`;
    const md = [
      '# NC A&T Aggie Vision (Powered by AVA) — Verified 3D Lab Submittal',
      '',
      `- **Timestamp:** ${ts}`,
      `- **Verification Token:** \`${verificationCode}\``,
      `- **Site:** Inspiration Courtyard (Monroe & McNair Hall, 14,902 ft²)`,
      `- **Active Paving Spectral Profile:** ${m.walkSig.label} (Albedo ${m.walkSig.albedo}, Runoff C=${m.walkSig.runoffC})`,
      `- **Groundcover Mode:** ${m.softSig.label}`,
      `- **Custom Spectroradiometer File:** ${this.uploadedFileName || 'Baseline Piedmont Library'}`,
      '',
      '## Computed Physical Performance',
      '| Metric | Value |',
      '|---|---|',
      `| Composite Solar Albedo | ${m.effectiveAlbedo} |`,
      `| Peak Summer Surface Temp | ${m.peakSurfaceF} °F (Delta: -${m.tempDeltaF} °F) |`,
      `| 1-Inch Storm Runoff | ${m.proposedGal.toLocaleString()} gal (Baseline ${m.baselineGal.toLocaleString()} gal -> **-${m.runoffReductionPct}%**) |`,
      `| Sculpted Earthwork | Cut ${m.cutCY} CY / Fill ${m.fillCY} CY |`,
      `| Estimated Adjacent Cooling ROI | $${m.annualCoolingSavings.toLocaleString()} / yr |`,
      `| Biodiversity Life-Meter | ${m.lifeMeter} / 100 |`,
      '',
      '## Classroom Lab Verification Checklist',
      ...m.puzzles.map((p) => `- [${p.passed ? 'x' : ' '}] **${p.title}** — ${p.target}`),
      '',
    ].join('\n');

    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `NCAT-AggieVision-LabReport-${verificationCode}.md`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    this.showToast(`Exported verified Canvas Lab Report (${verificationCode})`);
  }
}

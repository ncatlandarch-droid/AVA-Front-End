/* ============================================================
 * AVA Community Design & Ideas Synthesis Report Engine
 * js/community-report.js · Think! Design and Planning, LLC
 *
 * Generates executive-grade community synthesis reports:
 * - Full descriptions & cumulative design prompts
 * - Natural language keyword extraction & ideas synthesis
 * - Categorized thematic analysis (Stormwater, Native Plants, Social, Circulation, Tech)
 * - Complete design catalog with all generated images
 * - Exports: Standalone Offline Printable HTML/PDF, Full ZIP Archive with PNGs, and CSV
 * ============================================================ */

const COMMUNITY_REPORT = {
  // Curated landscape architecture, ecology, and planning dictionary
  LEXICON: [
    // 💧 Stormwater & Hydrology
    { id: 'bioswale', name: 'Bioswale', category: 'water', icon: '💧', terms: ['bioswale', 'bio-swale', 'vegetated swale', 'infiltration swale'] },
    { id: 'rain-garden', name: 'Rain Garden', category: 'water', icon: '💧', terms: ['rain garden', 'raingarden', 'bioretention', 'bioretention cell'] },
    { id: 'permeable-pavers', name: 'Permeable Pavers', category: 'water', icon: '💧', terms: ['permeable paver', 'permeable paving', 'pervious pavement', 'porous concrete', 'porous asphalt'] },
    { id: 'cistern', name: 'Rainwater Cistern', category: 'water', icon: '💧', terms: ['cistern', 'rainwater harvest', 'water storage', 'rain barrel', 'water collection'] },
    { id: 'retention-basin', name: 'Retention / Detention Basin', category: 'water', icon: '💧', terms: ['retention basin', 'detention basin', 'catchment basin', 'sediment basin'] },
    { id: 'water-feature', name: 'Water Feature / Stream', category: 'water', icon: '💧', terms: ['water feature', 'stream', 'pond', 'fountain', 'reflection pool', 'creek', 'living water'] },

    // 🌿 Native Plants, Ecology & Canopy
    { id: 'native-trees', name: 'Native Canopy Trees', category: 'ecology', icon: '🌳', terms: ['willow oak', 'red oak', 'white oak', 'river birch', 'red maple', 'sweetgum', 'sycamore', 'canopy tree', 'shade tree', 'native tree'] },
    { id: 'understory-trees', name: 'Understory & Flowering Trees', category: 'ecology', icon: '🌸', terms: ['redbud', 'eastern redbud', 'serviceberry', 'dogwood', 'sweetbay magnolia', 'understory tree'] },
    { id: 'native-shrubs', name: 'Native Shrubs', category: 'ecology', icon: '🌿', terms: ['winterberry', 'inkberry', 'sweetspire', 'buttonbush', 'sweetshrub', 'fothergilla', 'oakleaf hydrangea', 'beautyberry', 'spicebush', 'native shrub'] },
    { id: 'native-grasses', name: 'Ornamental & Meadow Grasses', category: 'ecology', icon: '🌾', terms: ['switchgrass', 'little bluestem', 'big bluestem', 'sedge', 'carex', 'soft rush', 'juncus', 'cordgrass', 'native grass', 'meadow'] },
    { id: 'pollinator-meadow', name: 'Pollinator Wildflower Meadow', category: 'ecology', icon: '🦋', terms: ['pollinator', 'wildflower', 'coneflower', 'purple coneflower', 'black-eyed susan', 'rudbeckia', 'cardinal flower', 'blue flag iris', 'joe-pye', 'milkweed', 'goldenrod', 'aster', 'bee balm', 'mountain mint'] },
    { id: 'ferns-groundcover', name: 'Ferns & Forest Groundcover', category: 'ecology', icon: '🌱', terms: ['christmas fern', 'cinnamon fern', 'wild ginger', 'groundcover', 'spurge', 'forest floor'] },
    { id: 'green-wall', name: 'Living Green Wall / Trellis', category: 'ecology', icon: '🌿', terms: ['green wall', 'living wall', 'trellis', 'vertical garden', 'espalier'] },

    // 🪑 Social Gathering, Seating & Wellness
    { id: 'benches', name: 'Benches & Modular Seating', category: 'social', icon: '🪑', terms: ['bench', 'benches', 'seating', 'curved bench', 'stone bench', 'teak bench', 'wood bench', 'seat wall'] },
    { id: 'outdoor-classroom', name: 'Outdoor Classroom & Learning Pods', category: 'social', icon: '🎓', terms: ['outdoor classroom', 'classroom', 'study pod', 'study nook', 'lecture area', 'teaching space'] },
    { id: 'gathering-plaza', name: 'Gathering Plaza & Courtyard', category: 'social', icon: '🏛️', terms: ['gathering plaza', 'central plaza', 'courtyard', 'event plaza', 'social hub', 'communal space'] },
    { id: 'amphitheater', name: 'Terraced Amphitheater', category: 'social', icon: '🎭', terms: ['amphitheater', 'amphitheatre', 'stepped seating', 'grass terrace', 'tiered seating'] },
    { id: 'shade-structure', name: 'Pergola & Shade Structures', category: 'social', icon: '⛱️', terms: ['pergola', 'shade structure', 'canopy', 'pavilion', 'gazebo', 'covered seating', 'arbor', 'trellis'] },
    { id: 'wellness-meditation', name: 'Wellness & Contemplation Garden', category: 'social', icon: '🧘', terms: ['wellness', 'meditation', 'reflection', 'quiet garden', 'forest bathing', 'sensory garden', 'healing garden', 'peace garden'] },
    { id: 'tables-dining', name: 'Tables & Social Dining', category: 'social', icon: '🍽️', terms: ['picnic table', 'cafe table', 'dining table', 'patio table'] },

    // 🚶 Circulation, Hardscape & Accessibility
    { id: 'ada-path', name: 'Accessible ADA Pathways', category: 'circulation', icon: '♿', terms: ['ada', 'accessible path', 'accessible walkway', 'gentle grade', 'ramp', 'barrier-free'] },
    { id: 'boardwalk', name: 'Timber / Composite Boardwalk', category: 'circulation', icon: '🪵', terms: ['boardwalk', 'wood deck', 'timber walkway', 'elevated walk'] },
    { id: 'stone-paving', name: 'Natural Stone & Flagstone Trails', category: 'circulation', icon: '🪨', terms: ['flagstone', 'natural stone', 'granite paver', 'stone trail', 'slate'] },
    { id: 'brick-pavers', name: 'Heritage Brick Pavers', category: 'circulation', icon: '🧱', terms: ['brick paver', 'red brick', 'clay paver', 'brick walk'] },
    { id: 'decomposed-granite', name: 'Decomposed Granite / Gravel Trails', category: 'circulation', icon: '🛤️', terms: ['decomposed granite', 'gravel path', 'crushed stone', 'fines trail'] },

    // 💡 Technology, Lighting & Interpretive Education
    { id: 'solar-lighting', name: 'Solar & LED Pathway Lighting', category: 'tech', icon: '💡', terms: ['solar light', 'solar lighting', 'pathway light', 'bollard', 'led light', 'accent lighting', 'smart lighting'] },
    { id: 'solar-canopy', name: 'Solar Panels & Clean Energy', category: 'tech', icon: '⚡', terms: ['solar panel', 'solar array', 'photovoltaic', 'solar canopy', 'renewable'] },
    { id: 'iot-sensors', name: 'IoT Environmental Sensors', category: 'tech', icon: '📡', terms: ['iot', 'sensor', 'environmental monitor', 'smart sensor', 'weather station', 'soil sensor'] },
    { id: 'interpretive-signage', name: 'Interpretive Educational Signage', category: 'tech', icon: 'ℹ️', terms: ['interpretive sign', 'educational plaque', 'qr code', 'wayfinding', 'heritage marker', 'living laboratory'] },
    { id: 'public-art', name: 'Public Art & Corten Sculpture', category: 'tech', icon: '🎨', terms: ['sculpture', 'public art', 'corten steel', 'art installation', 'mural'] }
  ],

  CATEGORY_META: {
    water:       { label: 'Stormwater & Climate Resilience', icon: '💧', color: '#0284c7' },
    ecology:     { label: 'Native Flora, Canopy & Biodiversity', icon: '🌿', color: '#16a34a' },
    social:      { label: 'Community Gathering, Seating & Wellness', icon: '🪑', color: '#ea580c' },
    circulation: { label: 'Circulation, Hardscape & ADA Access', icon: '🚶', color: '#7c3aed' },
    tech:        { label: 'Clean Tech, IoT & Interpretive Education', icon: '💡', color: '#eab308' }
  },

  /* ═══════ ANALYSIS ENGINE ═══════ */

  analyzeDesigns(designs) {
    if (!designs || !designs.length) return null;

    const totalDesigns = designs.length;
    const authorsSet = new Set();
    const uniqueUsersSet = new Set();
    const sitesMap = {};
    let totalScore = 0;
    let scoredCount = 0;
    let totalCost = 0;
    const tierCounts = { platinum: 0, gold: 0, silver: 0, certified: 0, none: 0 };

    // Keyword detection counters
    const keywordHits = {};
    this.LEXICON.forEach(item => {
      keywordHits[item.id] = { ...item, count: 0, designIds: new Set() };
    });

    // Parsed design list with per-design extracted keywords & ideas
    const enrichedDesigns = designs.map((d, index) => {
      const siteId = d.siteId || 'site';
      const siteConfig = (window.SITE_CONFIGS && window.SITE_CONFIGS[siteId]) ? window.SITE_CONFIGS[siteId] : null;
      const siteName = siteConfig?.name || siteConfig?.shortName || siteId;

      if (d.authorName) authorsSet.add(d.authorName);
      const userKey = d.userId || d.user_id || d.authorEmail || d.authorName || d.id;
      if (userKey) uniqueUsersSet.add(userKey);
      if (!sitesMap[siteId]) sitesMap[siteId] = { siteId, siteName, count: 0, totalScore: 0 };
      sitesMap[siteId].count++;

      const score = d.sitesScore || 0;
      if (score > 0) {
        totalScore += score;
        scoredCount++;
        sitesMap[siteId].totalScore += score;
      }

      const tier = (d.tier || 'none').toLowerCase();
      if (tierCounts[tier] !== undefined) tierCounts[tier]++;

      // Cost calculation
      let costNum = d.grandTotal || (d.cost ? parseInt(String(d.cost).replace(/[^0-9]/g, ''), 10) : 0);
      if (!costNum && window.GALLERY && GALLERY.getCalculatedCostDisplay) {
        const cStr = GALLERY.getCalculatedCostDisplay(d);
        costNum = parseInt(String(cStr).replace(/[^0-9]/g, ''), 10) || 0;
      }
      totalCost += costNum;

      // Extract all prompts/descriptions
      const prompts = Array.isArray(d.cumulativePrompts) && d.cumulativePrompts.length > 0
        ? d.cumulativePrompts
        : (d.prompt ? [d.prompt] : []);
      const combinedText = prompts.join(' ');
      const lowerText = combinedText.toLowerCase();

      // Match keywords
      const matchedKeywords = [];
      this.LEXICON.forEach(item => {
        const isHit = item.terms.some(t => lowerText.includes(t.toLowerCase()));
        if (isHit) {
          matchedKeywords.push(item);
          keywordHits[item.id].count++;
          keywordHits[item.id].designIds.add(d.id || `idx_${index}`);
        }
      });

      // Extract distinct actionable ideas from text
      const extractedIdeas = this._extractActionableIdeas(prompts);

      return {
        ...d,
        index: index + 1,
        siteName,
        costNum,
        formattedCost: costNum > 0 ? `$${Math.round(costNum).toLocaleString()}` : (d.cost || 'Contact for estimate'),
        prompts,
        matchedKeywords,
        extractedIdeas,
        dateFormatted: d.createdAt?.toDate ? d.createdAt.toDate().toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }) : 'Recent'
      };
    });

    // Rank keywords by frequency
    const rankedKeywords = Object.values(keywordHits)
      .filter(k => k.count > 0)
      .sort((a, b) => b.count - a.count)
      .map(k => ({
        ...k,
        percentage: Math.round((k.designIds.size / totalDesigns) * 100)
      }));

    // Group ranked elements into thematic categories
    const thematicBreakdown = {};
    Object.keys(this.CATEGORY_META).forEach(cat => {
      const items = rankedKeywords.filter(k => k.category === cat);
      const totalMentions = items.reduce((s, i) => s + i.count, 0);
      thematicBreakdown[cat] = {
        meta: this.CATEGORY_META[cat],
        items,
        totalMentions,
        representativeIdeas: this._gatherCategoryIdeas(enrichedDesigns, cat)
      };
    });

    return {
      totalDesigns,
      uniqueAuthors: authorsSet.size || totalDesigns,
      uniqueUsers: uniqueUsersSet.size || (totalDesigns ? 1 : 0),
      sitesSummary: Object.values(sitesMap),
      averageScore: scoredCount ? Math.round(totalScore / scoredCount) : 0,
      totalCost,
      averageCost: totalDesigns ? Math.round(totalCost / totalDesigns) : 0,
      tierCounts,
      rankedKeywords,
      thematicBreakdown,
      enrichedDesigns,
      generatedAt: new Date().toLocaleDateString('en-US', {
        year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit'
      })
    };
  },

  _extractActionableIdeas(prompts) {
    const ideas = [];
    const seen = new Set();

    prompts.forEach(p => {
      if (!p || typeof p !== 'string') return;
      // Split on punctuation/newlines/bullet points
      const parts = p.split(/[\n.;•]/).map(s => s.trim()).filter(Boolean);
      parts.forEach(sentence => {
        if (sentence.length < 15 || sentence.length > 250) return;
        const normalized = sentence.toLowerCase().replace(/[^a-z0-9 ]/g, '');
        if (!seen.has(normalized)) {
          seen.add(normalized);
          // Capitalize first letter
          const formatted = sentence.charAt(0).toUpperCase() + sentence.slice(1);
          ideas.push(formatted);
        }
      });
    });

    return ideas.slice(0, 6);
  },

  _gatherCategoryIdeas(enrichedDesigns, category) {
    const catKeywords = this.LEXICON.filter(l => l.category === category).map(l => l.terms).flat();
    const matches = [];
    const seen = new Set();

    for (const d of enrichedDesigns) {
      for (const idea of d.extractedIdeas) {
        const lower = idea.toLowerCase();
        if (catKeywords.some(kw => lower.includes(kw))) {
          if (!seen.has(lower) && matches.length < 5) {
            seen.add(lower);
            matches.push({ idea, author: d.authorName || 'Designer', site: d.siteName });
          }
        }
      }
      if (matches.length >= 5) break;
    }

    return matches;
  },

  /* ═══════ HTML REPORT GENERATOR ═══════ */

  generateReportHTML(designs, options = {}) {
    const analysis = this.analyzeDesigns(designs);
    if (!analysis) return '<p>No community designs available to generate a report.</p>';

    const scopeTitle = options.siteName || (options.siteId && options.siteId !== 'all' ? options.siteId : 'All Campus Sites');

    // Build the standalone HTML document
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>AVA Community Design & Ideas Synthesis Report — ${escapeHTML(scopeTitle)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&family=Outfit:wght@500;600;700;800&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@24,400,0,0" />
  <style>
    /* ============================================================
       AVA Community Synthesis Report — Executive Print & Web Styles
       ============================================================ */
    :root {
      --aggie-blue: #002244;
      --aggie-navy: #004684;
      --aggie-gold: #FDB927;
      --think-dark: #111827;
      --bg-page: #f8fafc;
      --bg-card: #ffffff;
      --border-color: #e2e8f0;
      --text-main: #1e293b;
      --text-muted: #64748b;
      --radius-sm: 8px;
      --radius-md: 12px;
      --radius-lg: 18px;
      --shadow-sm: 0 1px 3px rgba(0,0,0,0.06);
      --shadow-md: 0 4px 12px rgba(0,0,0,0.08);
      --shadow-lg: 0 12px 32px rgba(0,0,0,0.12);
    }
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
      background: var(--bg-page);
      color: var(--text-main);
      line-height: 1.55;
      padding: 0;
      -webkit-font-smoothing: antialiased;
    }
    
    /* Top Sticky Control Bar */
    .report-actions-bar {
      position: sticky; top: 0; z-index: 1000;
      background: rgba(0, 34, 68, 0.94);
      backdrop-filter: blur(12px);
      padding: 12px 24px;
      display: flex; align-items: center; justify-content: space-between;
      border-bottom: 2px solid var(--aggie-gold);
      box-shadow: 0 4px 20px rgba(0,0,0,0.2);
      color: #fff;
    }
    .bar-brand { display: flex; align-items: center; gap: 12px; }
    .bar-brand h1 { font-family: 'Outfit', sans-serif; font-size: 16px; font-weight: 700; color: #fff; }
    .bar-brand span { font-size: 12px; color: rgba(255,255,255,0.7); }
    .bar-actions { display: flex; align-items: center; gap: 10px; }
    .report-btn {
      display: inline-flex; align-items: center; gap: 6px;
      padding: 8px 16px; border-radius: 99px; font-size: 13px; font-weight: 600;
      font-family: 'Outfit', sans-serif; cursor: pointer; transition: all 0.2s;
      border: none; text-decoration: none;
    }
    .btn-print { background: var(--aggie-gold); color: var(--aggie-blue); }
    .btn-print:hover { background: #e5a520; transform: translateY(-1px); }
    .btn-zip { background: rgba(255,255,255,0.15); color: #fff; border: 1px solid rgba(255,255,255,0.3); }
    .btn-zip:hover { background: rgba(255,255,255,0.25); }
    .btn-csv { background: transparent; color: rgba(255,255,255,0.85); border: 1px solid rgba(255,255,255,0.2); }
    .btn-csv:hover { color: #fff; border-color: #fff; }

    /* Page Layout */
    .report-container { max-width: 1200px; margin: 32px auto; padding: 0 24px 60px; }

    /* Executive Cover Header */
    .report-header-card {
      background: linear-gradient(135deg, #002244 0%, #004684 65%, #082f49 100%);
      border-radius: var(--radius-lg);
      padding: 40px;
      color: #fff;
      margin-bottom: 32px;
      box-shadow: var(--shadow-lg);
      position: relative; overflow: hidden;
    }
    .report-header-card::before {
      content: ''; position: absolute; top: -50%; right: -20%; width: 450px; height: 450px;
      background: radial-gradient(circle, rgba(253,185,39,0.15) 0%, transparent 70%);
      pointer-events: none;
    }
    .header-institution {
      font-size: 13px; font-weight: 700; text-transform: uppercase;
      letter-spacing: 1.5px; color: var(--aggie-gold); margin-bottom: 8px;
    }
    .header-title {
      font-family: 'Outfit', sans-serif; font-size: 34px; font-weight: 800;
      line-height: 1.2; margin-bottom: 12px; color: #fff;
    }
    .header-subtitle {
      font-size: 15px; color: rgba(255,255,255,0.8); max-width: 780px; margin-bottom: 28px; line-height: 1.6;
    }
    
    /* KPI Stats Grid */
    .kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 16px; }
    .kpi-tile {
      background: rgba(255,255,255,0.08); backdrop-filter: blur(8px);
      border: 1px solid rgba(255,255,255,0.14); border-radius: var(--radius-md);
      padding: 18px 20px;
    }
    .kpi-value { font-family: 'Outfit', sans-serif; font-size: 28px; font-weight: 800; color: var(--aggie-gold); }
    .kpi-label { font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; color: rgba(255,255,255,0.85); margin-top: 4px; }
    .kpi-sub { font-size: 11px; color: rgba(255,255,255,0.6); margin-top: 2px; }

    /* Section Styling */
    .report-section { margin-bottom: 40px; }
    .section-header {
      display: flex; align-items: center; justify-content: space-between;
      margin-bottom: 20px; border-bottom: 2px solid var(--border-color); padding-bottom: 12px;
    }
    .section-title {
      font-family: 'Outfit', sans-serif; font-size: 22px; font-weight: 700; color: var(--aggie-blue);
      display: flex; align-items: center; gap: 10px;
    }
    .section-title .material-symbols-outlined { color: var(--aggie-navy); font-size: 26px; }
    .section-badge {
      background: var(--bg-card); border: 1px solid var(--border-color);
      padding: 4px 12px; border-radius: 99px; font-size: 12px; font-weight: 600; color: var(--text-muted);
    }

    /* Keyword Ranking Bars */
    .ranking-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 14px; }
    .rank-card {
      background: var(--bg-card); border-radius: var(--radius-md); padding: 14px 18px;
      border: 1px solid var(--border-color); box-shadow: var(--shadow-sm);
      display: flex; flex-direction: column; gap: 8px;
    }
    .rank-header { display: flex; align-items: center; justify-content: space-between; font-size: 14px; font-weight: 600; }
    .rank-name { display: flex; align-items: center; gap: 8px; }
    .rank-stats { font-size: 12px; color: var(--text-muted); }
    .rank-bar-bg { width: 100%; height: 8px; background: #f1f5f9; border-radius: 99px; overflow: hidden; }
    .rank-bar-fill { height: 100%; border-radius: 99px; transition: width 0.3s; }

    /* Thematic Synthesis Pillars */
    .thematic-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); gap: 20px; }
    .theme-card {
      background: var(--bg-card); border-radius: var(--radius-md); padding: 22px;
      border: 1px solid var(--border-color); box-shadow: var(--shadow-sm);
      display: flex; flex-direction: column;
    }
    .theme-header { display: flex; align-items: center; gap: 10px; margin-bottom: 12px; }
    .theme-header h4 { font-family: 'Outfit', sans-serif; font-size: 16px; font-weight: 700; color: var(--aggie-blue); }
    .theme-pills { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 14px; }
    .theme-pill {
      background: #f1f5f9; border: 1px solid var(--border-color); border-radius: 99px;
      padding: 3px 10px; font-size: 11px; font-weight: 600; color: var(--text-main);
    }
    .theme-ideas { margin-top: auto; border-top: 1px dashed var(--border-color); padding-top: 12px; }
    .theme-ideas h5 { font-size: 11px; font-weight: 700; text-transform: uppercase; color: var(--text-muted); margin-bottom: 8px; letter-spacing: 0.5px; }
    .theme-ideas ul { list-style: none; padding: 0; }
    .theme-ideas li {
      font-size: 12px; color: var(--text-main); line-height: 1.45;
      padding-left: 14px; position: relative; margin-bottom: 6px;
    }
    .theme-ideas li::before { content: '•'; position: absolute; left: 0; color: var(--aggie-navy); font-weight: 900; }
    .idea-author { color: var(--text-muted); font-size: 11px; font-style: italic; }

    /* SITES v2 Performance Cards */
    .sites-metrics-bar {
      display: flex; gap: 16px; flex-wrap: wrap; margin-bottom: 24px;
    }
    .tier-stat-card {
      flex: 1; min-width: 140px; background: var(--bg-card); border-radius: var(--radius-md);
      padding: 14px 18px; border: 1px solid var(--border-color); box-shadow: var(--shadow-sm);
      text-align: center;
    }
    .tier-stat-count { font-family: 'Outfit', sans-serif; font-size: 24px; font-weight: 800; }
    .tier-stat-label { font-size: 11px; font-weight: 600; text-transform: uppercase; margin-top: 2px; }
    .tier-plat { color: #475569; }
    .tier-gold { color: #d97706; }
    .tier-silver { color: #64748b; }
    .tier-cert { color: #16a34a; }

    /* Full Design Catalog (Plates) */
    .catalog-grid { display: flex; flex-direction: column; gap: 32px; }
    .plate-card {
      background: var(--bg-card); border-radius: var(--radius-lg); overflow: hidden;
      border: 1px solid var(--border-color); box-shadow: var(--shadow-md);
      display: grid; grid-template-columns: 460px 1fr;
      page-break-inside: avoid; break-inside: avoid;
    }
    .plate-media {
      background: #0f172a; position: relative; overflow: hidden;
      display: flex; align-items: center; justify-content: center;
      min-height: 340px;
    }
    .plate-media img {
      width: 100%; height: 100%; object-fit: cover; display: block;
    }
    .plate-number {
      position: absolute; top: 14px; left: 14px;
      background: rgba(0,0,0,0.75); color: #fff;
      font-family: 'Outfit', sans-serif; font-size: 13px; font-weight: 700;
      padding: 4px 12px; border-radius: 99px; backdrop-filter: blur(4px);
    }
    .plate-content { padding: 26px 30px; display: flex; flex-direction: column; justify-content: space-between; }
    .plate-top { margin-bottom: 16px; }
    .plate-meta-row { display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; }
    .plate-site { font-size: 12px; font-weight: 700; text-transform: uppercase; color: var(--aggie-navy); letter-spacing: 0.5px; }
    .plate-date { font-size: 12px; color: var(--text-muted); }
    .plate-author { font-family: 'Outfit', sans-serif; font-size: 20px; font-weight: 700; color: var(--text-main); margin-bottom: 8px; }
    
    .plate-badges { display: flex; align-items: center; gap: 10px; margin-bottom: 14px; flex-wrap: wrap; }
    .badge-sites {
      background: rgba(0, 70, 132, 0.08); border: 1px solid rgba(0, 70, 132, 0.2);
      color: var(--aggie-navy); font-weight: 700; font-size: 12px; padding: 4px 10px; border-radius: 6px;
    }
    .badge-tier {
      padding: 4px 10px; border-radius: 6px; font-weight: 700; font-size: 12px; text-transform: uppercase;
    }
    .badge-tier.platinum { background: #f1f5f9; color: #334155; border: 1px solid #cbd5e1; }
    .badge-tier.gold { background: #fef3c7; color: #92400e; border: 1px solid #fde68a; }
    .badge-tier.silver { background: #f8fafc; color: #475569; border: 1px solid #cbd5e1; }
    .badge-tier.certified { background: #ecfdf5; color: #065f46; border: 1px solid #a7f3d0; }
    .badge-cost {
      background: #fef9c3; color: #854d0e; border: 1px solid #fef08a;
      font-weight: 700; font-size: 12px; padding: 4px 10px; border-radius: 6px;
    }

    /* Prompt Box */
    .plate-prompts-box {
      background: #f8fafc; border: 1px solid var(--border-color); border-radius: var(--radius-sm);
      padding: 14px 16px; margin-bottom: 14px;
    }
    .prompts-box-title { font-size: 11px; font-weight: 700; text-transform: uppercase; color: var(--text-muted); margin-bottom: 6px; letter-spacing: 0.5px; }
    .prompts-list { list-style: none; padding: 0; }
    .prompts-list li {
      font-size: 13px; color: var(--text-main); line-height: 1.5; margin-bottom: 6px;
      padding-left: 14px; position: relative;
    }
    .prompts-list li::before { content: '“'; position: absolute; left: 0; color: var(--aggie-gold); font-size: 18px; font-weight: 900; line-height: 1; top: -2px; }

    /* Extracted Keywords Tags */
    .plate-tags-row { display: flex; flex-wrap: wrap; gap: 6px; margin-top: auto; }
    .element-tag {
      background: #ffffff; border: 1px solid #cbd5e1; border-radius: 99px;
      padding: 3px 10px; font-size: 11px; font-weight: 600; color: var(--text-main);
      display: inline-flex; align-items: center; gap: 4px;
    }

    /* Footer */
    .report-footer {
      border-top: 2px solid var(--border-color); padding-top: 24px; margin-top: 60px;
      text-align: center; color: var(--text-muted); font-size: 12px;
    }
    .report-footer strong { color: var(--aggie-blue); }

    /* Responsive */
    @media (max-width: 900px) {
      .plate-card { grid-template-columns: 1fr; }
      .plate-media { min-height: 260px; }
      .report-header-card { padding: 24px; }
      .header-title { font-size: 26px; }
    }

    /* ============================================================
       PRINT STYLESHEET — Optimized for PDF & Multi-page Printing
       ============================================================ */
    @media print {
      body { background: #fff !important; color: #000 !important; font-size: 11pt; }
      .report-actions-bar { display: none !important; }
      .report-container { max-width: 100% !important; margin: 0 !important; padding: 0 !important; }
      .report-header-card {
        background: #002244 !important; color: #fff !important;
        box-shadow: none !important; border: 1px solid #000 !important;
        page-break-after: avoid; break-after: avoid;
      }
      .kpi-tile { background: rgba(255,255,255,0.15) !important; color: #fff !important; }
      .report-section { page-break-after: auto; }
      .ranking-grid, .thematic-grid { page-break-inside: avoid; break-inside: avoid; }
      
      /* Plates in Print */
      .plate-card {
        box-shadow: none !important; border: 1px solid #cbd5e1 !important;
        grid-template-columns: 320px 1fr !important;
        page-break-inside: avoid !important; break-inside: avoid !important;
        margin-bottom: 24px !important;
      }
      .plate-media { min-height: 240px !important; }
      .plate-media img { max-height: 240px !important; }
      
      a { text-decoration: none !important; color: inherit !important; }
      @page {
        margin: 12mm;
        size: letter portrait;
      }
    }
  </style>
</head>
<body>

  <!-- Top Sticky Control Bar (Hidden when Printing) -->
  <div class="report-actions-bar">
    <div class="bar-brand">
      <span class="material-symbols-outlined" style="color:var(--aggie-gold);font-size:24px;">psychology</span>
      <div>
        <h1>AVA Community Design & Ideas Synthesis Report</h1>
        <span>${escapeHTML(scopeTitle)} • Generated ${escapeHTML(analysis.generatedAt)}</span>
      </div>
    </div>
    <div class="bar-actions">
      <button class="report-btn btn-print" onclick="window.print()" title="Print this report or Save as PDF">
        <span class="material-symbols-outlined">print</span> Print / Save to PDF
      </button>
      <button class="report-btn btn-zip" onclick="window.COMMUNITY_REPORT.downloadZipArchive(window.__REPORT_DESIGNS__)" title="Download all images and raw data bundled as a ZIP">
        <span class="material-symbols-outlined">archive</span> Download ZIP Archive
      </button>
      <button class="report-btn btn-csv" onclick="window.COMMUNITY_REPORT.downloadCSV(window.__REPORT_DESIGNS__)" title="Download CSV summary spreadsheet">
        <span class="material-symbols-outlined">table_view</span> Export CSV
      </button>
    </div>
  </div>

  <div class="report-container">

    <!-- Executive Header Card -->
    <header class="report-header-card">
      <div class="header-institution">NC A&T State University • Landscape Architecture • Think! Design and Planning, LLC</div>
      <h2 class="header-title">Community Design Synthesis & Ideas Report</h2>
      <p class="header-subtitle">
        Comprehensive analysis of public visioning, generative landscape proposals, and ecological priorities submitted to the 
        <strong>${escapeHTML(scopeTitle)}</strong> digital twin repository. Synthesizes community prompts, actionable ideas, 
        and SITES v2 sustainability parameters across all saved participant designs.
      </p>

      <!-- KPI Summary Grid -->
      <div class="kpi-grid">
        <div class="kpi-tile">
          <div class="kpi-value">${analysis.totalDesigns}</div>
          <div class="kpi-label">Consented Designs</div>
          <div class="kpi-sub">${analysis.uniqueUsers || analysis.uniqueAuthors} Real Unique Users</div>
        </div>
        <div class="kpi-tile">
          <div class="kpi-value">${analysis.averageScore} / 200</div>
          <div class="kpi-label">Average SITES Score</div>
          <div class="kpi-sub">${analysis.tierCounts.platinum} Platinum • ${analysis.tierCounts.gold} Gold</div>
        </div>
        <div class="kpi-tile">
          <div class="kpi-value">$${Math.round(analysis.totalCost).toLocaleString()}</div>
          <div class="kpi-label">Total Est. Investment</div>
          <div class="kpi-sub">Avg $${Math.round(analysis.averageCost).toLocaleString()} per proposal</div>
        </div>
        <div class="kpi-tile">
          <div class="kpi-value">${analysis.rankedKeywords.length}</div>
          <div class="kpi-label">Identified Elements</div>
          <div class="kpi-sub">Across 5 Thematic Pillars</div>
        </div>
      </div>
    </header>

    <!-- Section 1: Most Requested Design Elements (Ranked) -->
    <section class="report-section">
      <div class="section-header">
        <h3 class="section-title">
          <span class="material-symbols-outlined">trending_up</span> Most Requested Landscape Elements
        </h3>
        <span class="section-badge">Frequency & Consensus Analysis</span>
      </div>

      <div class="ranking-grid">
        ${analysis.rankedKeywords.slice(0, 10).map(k => {
          const catMeta = COMMUNITY_REPORT.CATEGORY_META[k.category] || { color: '#004684' };
          return `<div class="rank-card">
            <div class="rank-header">
              <span class="rank-name">${k.icon} ${escapeHTML(k.name)}</span>
              <span class="rank-stats"><strong>${k.count} mentions</strong> (${k.percentage}% of designs)</span>
            </div>
            <div class="rank-bar-bg">
              <div class="rank-bar-fill" style="width:${Math.max(8, k.percentage)}%;background:${catMeta.color};"></div>
            </div>
          </div>`;
        }).join('')}
      </div>
    </section>

    <!-- Section 2: Thematic Synthesis Pillars -->
    <section class="report-section">
      <div class="section-header">
        <h3 class="section-title">
          <span class="material-symbols-outlined">category</span> Thematic Priorities & Community Ideas
        </h3>
        <span class="section-badge">Synthesized Themes</span>
      </div>

      <div class="thematic-grid">
        ${Object.entries(analysis.thematicBreakdown).map(([catKey, data]) => {
          const meta = data.meta;
          const topPills = data.items.slice(0, 5).map(i => `<span class="theme-pill">${i.icon} ${escapeHTML(i.name)} (${i.count})</span>`).join('');
          const ideasList = data.representativeIdeas.length > 0
            ? data.representativeIdeas.map(item => `<li>${escapeHTML(item.idea)} <span class="idea-author">— ${escapeHTML(item.author)} (${escapeHTML(item.site)})</span></li>`).join('')
            : '<li>Community interest expressed across multiple baseline proposals.</li>';

          return `<div class="theme-card">
            <div class="theme-header">
              <span style="font-size:24px;">${meta.icon}</span>
              <h4>${escapeHTML(meta.label)}</h4>
            </div>
            <div class="theme-pills">
              ${topPills || '<span class="theme-pill">General community intent</span>'}
            </div>
            <div class="theme-ideas">
              <h5>Direct Ideas Pulled From Community Submissions:</h5>
              <ul>${ideasList}</ul>
            </div>
          </div>`;
        }).join('')}
      </div>
    </section>

    <!-- Section 3: SITES v2 Certification Performance -->
    <section class="report-section">
      <div class="section-header">
        <h3 class="section-title">
          <span class="material-symbols-outlined">workspace_premium</span> SITES v2 Sustainability Distribution
        </h3>
        <span class="section-badge">Rating Benchmark</span>
      </div>

      <div class="sites-metrics-bar">
        <div class="tier-stat-card">
          <div class="tier-stat-count tier-plat">${analysis.tierCounts.platinum}</div>
          <div class="tier-stat-label">Platinum (135+ pts)</div>
        </div>
        <div class="tier-stat-card">
          <div class="tier-stat-count tier-gold">${analysis.tierCounts.gold}</div>
          <div class="tier-stat-label">Gold (100–134 pts)</div>
        </div>
        <div class="tier-stat-card">
          <div class="tier-stat-count tier-silver">${analysis.tierCounts.silver}</div>
          <div class="tier-stat-label">Silver (85–99 pts)</div>
        </div>
        <div class="tier-stat-card">
          <div class="tier-stat-count tier-cert">${analysis.tierCounts.certified}</div>
          <div class="tier-stat-label">Certified (70–84 pts)</div>
        </div>
      </div>
    </section>

    <!-- Section 4: Complete Community Design Catalog (Plates) -->
    <section class="report-section">
      <div class="section-header">
        <h3 class="section-title">
          <span class="material-symbols-outlined">collections</span> Community Design Catalog (${analysis.totalDesigns} Plates)
        </h3>
        <span class="section-badge">Full Image & Description Inventory</span>
      </div>

      <div class="catalog-grid">
        ${analysis.enrichedDesigns.map(d => {
          const tierClass = (d.tier || 'none').toLowerCase();
          const tagsHtml = d.matchedKeywords.map(k => `<span class="element-tag">${k.icon} ${escapeHTML(k.name)}</span>`).join('');
          const promptListHtml = d.prompts.map(p => `<li>${escapeHTML(p)}</li>`).join('');

          return `<article class="plate-card" id="plate-${d.index}">
            <div class="plate-media">
              <span class="plate-number">#${d.index} of ${analysis.totalDesigns}</span>
              <img src="${d.imageUrl}" alt="Community Design by ${escapeHTML(d.authorName || 'Designer')}" loading="lazy" onerror="this.onerror=null;this.parentElement.innerHTML='<div style=\\'padding:30px;color:rgba(255,255,255,0.6);text-align:center;\\'>Image archived</div>'">
            </div>
            <div class="plate-content">
              <div class="plate-top">
                <div class="plate-meta-row">
                  <span class="plate-site">${escapeHTML(d.siteName)}</span>
                  <span class="plate-date">${escapeHTML(d.dateFormatted)}</span>
                </div>
                <h4 class="plate-author">${escapeHTML(d.authorName || 'Community Designer')}</h4>
                
                <div class="plate-badges">
                  <span class="badge-sites">SITES v2: ${d.sitesScore || 0}/200</span>
                  <span class="badge-tier ${tierClass}">${escapeHTML(d.tier || 'Certified')}</span>
                  <span class="badge-cost">Est. ${escapeHTML(d.formattedCost)}</span>
                </div>

                <div class="plate-prompts-box">
                  <div class="prompts-box-title">Participant Vision & Design Prompts:</div>
                  <ul class="prompts-list">
                    ${promptListHtml}
                  </ul>
                </div>
              </div>

              <div>
                <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:var(--text-muted);margin-bottom:6px;letter-spacing:0.5px;">Extracted Design Elements & Materials:</div>
                <div class="plate-tags-row">
                  ${tagsHtml || '<span style="font-size:12px;color:var(--text-muted);">Ecological campus baseline</span>'}
                </div>
              </div>
            </div>
          </article>`;
        }).join('')}
      </div>
    </section>

    <!-- Footer -->
    <footer class="report-footer">
      <p>Report compiled automatically via <strong>AVA V.4 (Adaptive Visualization Assistant)</strong>.</p>
      <p>Department of Built Environment • College of Agriculture and Environmental Sciences • North Carolina Agricultural and Technical State University.</p>
      <p style="margin-top:6px;font-size:11px;opacity:0.7;">Think! Design and Planning, LLC • Licensed SITES v2 Academic Digital Twin Pilot.</p>
    </footer>

  </div>

  <script>
    // Embedded design data for direct ZIP and CSV download from the standalone report
    window.__REPORT_DESIGNS__ = ${JSON.stringify(designs)};
  </script>
</body>
</html>`;
  },

  /* ═══════ CSV EXPORT ═══════ */

  downloadCSV(designs, fileName = null) {
    const analysis = this.analyzeDesigns(designs);
    if (!analysis) {
      if (typeof showToast === 'function') showToast('No designs to export', 'warn');
      return;
    }

    const headers = [
      'Design_ID',
      'Index',
      'Site_ID',
      'Site_Name',
      'Author_Name',
      'Date_Created',
      'SITES_Score',
      'SITES_Tier',
      'Estimated_Cost',
      'Votes',
      'Extracted_Keywords',
      'Extracted_Ideas',
      'Primary_Prompt',
      'All_Cumulative_Prompts',
      'Image_URL'
    ];

    const escapeCsv = (str) => {
      if (str == null) return '""';
      const s = String(str).replace(/"/g, '""');
      return `"${s}"`;
    };

    const rows = analysis.enrichedDesigns.map(d => [
      escapeCsv(d.id || `des_${d.index}`),
      d.index,
      escapeCsv(d.siteId),
      escapeCsv(d.siteName),
      escapeCsv(d.authorName || 'Designer'),
      escapeCsv(d.dateFormatted),
      d.sitesScore || 0,
      escapeCsv(d.tier || 'none'),
      escapeCsv(d.formattedCost),
      d.votes || 0,
      escapeCsv(d.matchedKeywords.map(k => k.name).join('; ')),
      escapeCsv(d.extractedIdeas.join(' | ')),
      escapeCsv(d.prompt || (d.prompts[0] || '')),
      escapeCsv(d.prompts.join(' // ')),
      escapeCsv(d.imageUrl || '')
    ]);

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map(r => r.join(','))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const name = fileName || `AVA-Community-Designs-Summary-${Date.now()}.csv`;

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);

    if (typeof showToast === 'function') showToast('Downloaded Community CSV Summary! 📊', 'success');
  },

  /* ═══════ ZIP PACKAGING ENGINE (All Images + Report + CSV + JSON) ═══════ */

  async downloadZipArchive(designs, options = {}) {
    if (!designs || !designs.length) {
      if (typeof showToast === 'function') showToast('No designs to package', 'warn');
      return;
    }

    // Ensure JSZip is loaded
    await this._ensureJSZip();
    if (typeof JSZip === 'undefined') {
      alert('JSZip library could not be loaded. Please ensure you have internet connectivity.');
      return;
    }

    const zip = new JSZip();
    const imgFolder = zip.folder('images');
    const analysis = this.analyzeDesigns(designs);
    const total = designs.length;

    // Show Progress Toast / Dialog
    this._showProgressModal(total);

    const slugify = (text) => String(text || 'item').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

    const enrichedForZip = [];

    for (let i = 0; i < total; i++) {
      const d = analysis.enrichedDesigns[i];
      const authorSlug = slugify(d.authorName || 'designer');
      const siteSlug = slugify(d.siteId || 'site');
      const filename = `Design_${String(i + 1).padStart(2, '0')}_${siteSlug}_${authorSlug}_${d.sitesScore || 0}pts.png`;

      this._updateProgress(i + 1, total, `Downloading ${d.authorName || 'Design'} (${i + 1}/${total})...`);

      try {
        const imageBlob = await this._fetchImageBlob(d.imageUrl);
        if (imageBlob) {
          imgFolder.file(filename, imageBlob);
          enrichedForZip.push({ ...d, localImageFilename: `images/${filename}` });
        } else {
          console.warn('[AVA Report] Skipped image for', d.id);
          enrichedForZip.push({ ...d, localImageFilename: d.imageUrl });
        }
      } catch (err) {
        console.warn('[AVA Report] Image fetch failed for', d.id, err);
        enrichedForZip.push({ ...d, localImageFilename: d.imageUrl });
      }
    }

    this._updateProgress(total, total, 'Assembling report, CSV, and synthesis data...');

    // 1. Add Summary CSV
    const csvContent = this._generateCsvString(analysis);
    zip.file('Community_Designs_Summary.csv', '\uFEFF' + csvContent);

    // 2. Add Synthesis JSON
    const jsonContent = JSON.stringify(analysis, null, 2);
    zip.file('Community_Ideas_Synthesis.json', jsonContent);

    // 3. Add Standalone HTML Report (with local image paths!)
    const localDesigns = enrichedForZip.map(d => ({ ...d, imageUrl: d.localImageFilename }));
    const htmlReport = this.generateReportHTML(localDesigns, options);
    zip.file('Community_Design_Report.html', htmlReport);

    // 4. Generate README
    const readme = `# AVA Community Design & Ideas Synthesis Archive
Generated: ${new Date().toLocaleString()}
Campus Project: ${options.siteName || 'All Sites'}
Total Consented Designs: ${total}
Real Unique Users: ${analysis.uniqueUsers || 0}
Disclaimer Policy Version: ${window.DISCLAIMER_CONFIG?.version || '2026-10-v1'}
Notice Cutoff Date (PROMPT_NOTICE_SINCE): ${window.PROMPT_NOTICE_SINCE || '2026-10-10T15:00:00.000Z'}

## Contents of this Archive:
1. images/ — Full-resolution generated PNG designs for each community participant.
2. Community_Design_Report.html — Executive report with descriptions, keywords, ideas, and embedded design plates (opens offline in any web browser and prints to PDF).
3. Community_Designs_Summary.csv — Complete spreadsheet with participant names, unique user IDs, consent status, prompts, keywords, scores, and costs.
4. Community_Ideas_Synthesis.json — Structured machine-readable data for researchers and planning committees.

Published via AVA V.4 (Adaptive Visualization Assistant)
NC A&T State University • Think! Design and Planning, LLC
`;
    zip.file('README.txt', readme);

    this._updateProgress(total, total, 'Compressing archive...');

    const zipBlob = await zip.generateAsync({ type: 'blob' }, (metadata) => {
      this._updateProgress(total, total, `Compressing: ${Math.round(metadata.percent)}%`);
    });

    const timestamp = new Date().toISOString().slice(0, 10);
    const zipName = `AVA-Community-Report-${slugify(options.siteName || 'AllSites')}-${timestamp}.zip`;

    const url = URL.createObjectURL(zipBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = zipName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);

    this._hideProgressModal();
    if (typeof showToast === 'function') showToast('Complete Report Archive (.ZIP) Downloaded! 📦🎉', 'success');
  },

  async _fetchImageBlob(imageUrl) {
    if (!imageUrl) return null;

    // If data URL, convert directly
    if (imageUrl.startsWith('data:')) {
      const resp = await fetch(imageUrl);
      return await resp.blob();
    }

    // 1. Try direct fetch
    try {
      const resp = await fetch(imageUrl, { mode: 'cors' });
      if (resp.ok) return await resp.blob();
    } catch (_) {}

    // 2. Try Netlify image proxy
    try {
      const proxyUrl = `/.netlify/functions/image-proxy?url=${encodeURIComponent(imageUrl)}`;
      const pResp = await fetch(proxyUrl);
      if (pResp.ok) {
        const data = await pResp.json();
        if (data.base64) {
          const byteChars = atob(data.base64);
          const byteNums = new Array(byteChars.length);
          for (let i = 0; i < byteChars.length; i++) byteNums[i] = byteChars.charCodeAt(i);
          const byteArray = new Uint8Array(byteNums);
          return new Blob([byteArray], { type: data.mimeType || 'image/png' });
        }
      }
    } catch (e) {
      console.warn('[AVA Report] Proxy fetch failed:', e.message);
    }

    return null;
  },

  _generateCsvString(analysis) {
    const headers = [
      'Index', 'Site_Name', 'Author_Name', 'User_ID', 'Date', 'Consent_Given', 'Disclaimer_Version',
      'SITES_Score', 'SITES_Tier', 'Est_Cost', 'Extracted_Keywords', 'Extracted_Ideas', 'Prompt', 'Image_Filename'
    ];
    const escapeCsv = (str) => `"${String(str || '').replace(/"/g, '""')}"`;
    const rows = analysis.enrichedDesigns.map(d => [
      d.index,
      escapeCsv(d.siteName),
      escapeCsv(d.authorName || 'Designer'),
      escapeCsv(d.userId || d.user_id || 'anonymous'),
      escapeCsv(d.dateFormatted),
      d.consent_given ? 'Yes' : 'No',
      escapeCsv(d.disclaimer_version || '2026-10-v1'),
      d.sitesScore || 0,
      escapeCsv(d.tier || 'none'),
      escapeCsv(d.formattedCost),
      escapeCsv(d.matchedKeywords.map(k => k.name).join('; ')),
      escapeCsv(d.extractedIdeas.join(' | ')),
      escapeCsv(d.prompts.join(' // ')),
      escapeCsv(d.localImageFilename || d.imageUrl)
    ]);
    const summaryMeta = [
      `# AVA Inspiration Courtyard Community Synthesis Export`,
      `# Total Consented Designs: ${analysis.totalDesigns}`,
      `# Real Unique Users: ${analysis.uniqueUsers || 0}`,
      `# Disclaimer Version: ${window.DISCLAIMER_CONFIG?.version || '2026-10-v1'}`,
      `# Notice Cutoff: ${window.PROMPT_NOTICE_SINCE || '2026-10-10T15:00:00.000Z'}`
    ].join('\r\n');
    return summaryMeta + '\r\n' + [headers.join(','), ...rows.map(r => r.join(','))].join('\r\n');
  },

  async _ensureJSZip() {
    if (typeof JSZip !== 'undefined') return;
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';
      s.onload = resolve;
      s.onerror = reject;
      document.head.appendChild(s);
    });
  },

  /* ═══════ PROGRESS MODAL ═══════ */

  _showProgressModal(total) {
    let el = document.getElementById('reportProgressModal');
    if (!el) {
      el = document.createElement('div');
      el.id = 'reportProgressModal';
      el.style.cssText = 'position:fixed;inset:0;z-index:10005;background:rgba(0,0,0,0.75);backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;';
      el.innerHTML = `
        <div style="background:#0f172a;border:1px solid rgba(253,185,39,0.4);border-radius:18px;padding:32px;width:90%;max-width:440px;text-align:center;box-shadow:0 24px 60px rgba(0,0,0,0.5);color:#fff;">
          <div style="font-family:'Outfit',sans-serif;font-size:20px;font-weight:700;color:#FDB927;margin-bottom:8px;">📦 Packaging Community Archive</div>
          <p id="reportProgressStatus" style="font-size:13px;color:rgba(255,255,255,0.75);margin-bottom:20px;">Preparing bundle...</p>
          <div style="width:100%;height:10px;background:rgba(255,255,255,0.1);border-radius:99px;overflow:hidden;margin-bottom:12px;">
            <div id="reportProgressBar" style="width:0%;height:100%;background:linear-gradient(90deg,#FDB927,#0284c7);transition:width 0.2s;"></div>
          </div>
          <div id="reportProgressDetail" style="font-size:11px;color:rgba(255,255,255,0.5);">Please keep this window open while assets are bundled.</div>
        </div>`;
      document.body.appendChild(el);
    }
    el.style.display = 'flex';
  },

  _updateProgress(current, total, statusText) {
    const statusEl = document.getElementById('reportProgressStatus');
    const barEl = document.getElementById('reportProgressBar');
    if (statusEl) statusEl.textContent = statusText;
    if (barEl) {
      const pct = Math.round((current / total) * 100);
      barEl.style.width = `${pct}%`;
    }
  },

  _hideProgressModal() {
    const el = document.getElementById('reportProgressModal');
    if (el) el.style.display = 'none';
  },

  /* ═══════ ELIGIBLE DESIGNS FILTER (Consent & Privacy Compliance) ═══════ */

  getEligibleDesigns(designsList) {
    const list = Array.isArray(designsList)
      ? designsList
      : ((window.GALLERY && Array.isArray(GALLERY.allDesigns)) ? GALLERY.allDesigns : []);
    const noticeCutoff = window.PROMPT_NOTICE_SINCE || '2026-10-10T15:00:00.000Z';
    return list.filter(d => {
      // Exclude legacy pre-disclaimer designs
      if (d.pre_disclaimer === true) return false;
      // Exclude test/demo sessions
      if (d.is_test === true) return false;
      // Must have affirmative public sharing consent recorded
      if (d.consent_given !== true && d.consentGiven !== true) return false;
      // Exclude prompts saved prior to prompt notice date
      const createdIso = d.consent_at || (d.createdAt?.toDate ? d.createdAt.toDate().toISOString() : null);
      if (createdIso && createdIso < noticeCutoff) return false;
      return true;
    });
  },

  /* ═══════ EXPORT DIALOG / MODAL TRIGGER ═══════ */

  openExportModal() {
    const allDesigns = this.getEligibleDesigns();
    if (!allDesigns.length) {
      if (typeof showToast === 'function') {
        showToast('No eligible community designs to export yet. (Pre-disclaimer and test records are excluded).', 'info', 6000);
      }
      return;
    }

    const currentFilter = (window.GALLERY && GALLERY.currentFilter) ? GALLERY.currentFilter : 'all';
    const filteredDesigns = currentFilter !== 'all'
      ? allDesigns.filter(d => d.siteId === currentFilter)
      : allDesigns;

    let modal = document.getElementById('communityReportModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.className = 'modal-overlay';
      modal.id = 'communityReportModal';
      document.body.appendChild(modal);
    }

    const activeSiteName = (currentFilter !== 'all' && window.SITE_CONFIGS && SITE_CONFIGS[currentFilter])
      ? SITE_CONFIGS[currentFilter].name
      : 'All Campus Sites';

    modal.innerHTML = `
      <div class="modal-card modal-lg" style="max-width:680px;background:#0f172a;color:#fff;border:1px solid rgba(253,185,39,0.3);box-shadow:0 24px 80px rgba(0,0,0,0.6);">
        <div class="modal-header" style="border-bottom:1px solid rgba(255,255,255,0.1);padding:18px 24px;">
          <div style="display:flex;align-items:center;gap:10px;">
            <span class="material-symbols-outlined" style="color:#FDB927;font-size:26px;">description</span>
            <span class="modal-title" style="color:#fff;font-family:'Outfit',sans-serif;font-size:20px;font-weight:700;">Download Community Synthesis Report</span>
          </div>
          <button class="modal-close" onclick="closeModal('communityReportModal')"><span class="material-symbols-outlined">close</span></button>
        </div>

        <div class="modal-body" style="padding:24px;">
          <p style="font-size:13px;color:rgba(255,255,255,0.7);line-height:1.6;margin-bottom:20px;">
            Generate an executive-grade report containing all participant descriptions, natural language keywords, 
            categorized ideas (Stormwater, Native Ecology, Social Spaces, Technology), and full-resolution generated design images.
            Only publicly-consented community submissions are included.
          </p>

          <!-- Scope Selection -->
          <div style="margin-bottom:24px;background:rgba(255,255,255,0.05);padding:16px;border-radius:12px;border:1px solid rgba(255,255,255,0.1);">
            <div style="font-size:12px;font-weight:700;text-transform:uppercase;color:#FDB927;margin-bottom:10px;letter-spacing:0.5px;">Select Report Scope:</div>
            <div style="display:flex;gap:12px;flex-wrap:wrap;">
              <label style="display:flex;align-items:center;gap:8px;font-size:13px;cursor:pointer;background:rgba(255,255,255,0.06);padding:8px 14px;border-radius:8px;border:1px solid rgba(255,255,255,0.15);">
                <input type="radio" name="reportScope" value="filtered" ${currentFilter !== 'all' ? 'checked' : ''}>
                <span>Current Filter: <strong>${escapeHTML(activeSiteName)}</strong> (${filteredDesigns.length} designs)</span>
              </label>
              <label style="display:flex;align-items:center;gap:8px;font-size:13px;cursor:pointer;background:rgba(255,255,255,0.06);padding:8px 14px;border-radius:8px;border:1px solid rgba(255,255,255,0.15);">
                <input type="radio" name="reportScope" value="all" ${currentFilter === 'all' ? 'checked' : ''}>
                <span>All Campus Sites (${allDesigns.length} total designs)</span>
              </label>
            </div>
          </div>

          <!-- Download Action Options -->
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px;margin-bottom:12px;">
            
            <!-- Option 1: Interactive / Printable HTML Report -->
            <div style="background:rgba(255,255,255,0.04);border:1px solid rgba(253,185,39,0.3);border-radius:14px;padding:20px;display:flex;flex-direction:column;justify-content:space-between;">
              <div>
                <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;">
                  <span class="material-symbols-outlined" style="color:#FDB927;font-size:22px;">picture_as_pdf</span>
                  <strong style="font-family:'Outfit',sans-serif;font-size:16px;color:#fff;">Executive Report (HTML / PDF)</strong>
                </div>
                <p style="font-size:12px;color:rgba(255,255,255,0.65);line-height:1.5;margin-bottom:16px;">
                  Standalone, interactive publication with all images, keyword charts, and SITES scores. Formatted with print media styles for instant <strong>Save as PDF</strong>.
                </p>
              </div>
              <button onclick="COMMUNITY_REPORT.triggerExport('html')" style="width:100%;padding:12px;background:linear-gradient(135deg,#FDB927,#E5A520);color:#002244;font-family:'Outfit',sans-serif;font-weight:700;font-size:14px;border:none;border-radius:10px;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:6px;transition:transform 0.2s;">
                <span class="material-symbols-outlined" style="font-size:18px;">open_in_new</span> Open & Print Report
              </button>
            </div>

            <!-- Option 2: Full ZIP Archive -->
            <div style="background:rgba(255,255,255,0.04);border:1px solid rgba(2,132,199,0.3);border-radius:14px;padding:20px;display:flex;flex-direction:column;justify-content:space-between;">
              <div>
                <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;">
                  <span class="material-symbols-outlined" style="color:#38bdf8;font-size:22px;">archive</span>
                  <strong style="font-family:'Outfit',sans-serif;font-size:16px;color:#fff;">Full Archive (.ZIP Bundle)</strong>
                </div>
                <p style="font-size:12px;color:rgba(255,255,255,0.65);line-height:1.5;margin-bottom:16px;">
                  Downloads a complete ZIP containing <strong>all generated PNG image files</strong>, the HTML report, a CSV summary spreadsheet, and JSON synthesis data.
                </p>
              </div>
              <button onclick="COMMUNITY_REPORT.triggerExport('zip')" style="width:100%;padding:12px;background:linear-gradient(135deg,#0284c7,#0369a1);color:#fff;font-family:'Outfit',sans-serif;font-weight:700;font-size:14px;border:none;border-radius:10px;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:6px;transition:transform 0.2s;">
                <span class="material-symbols-outlined" style="font-size:18px;">download</span> Download All (.ZIP)
              </button>
            </div>

          </div>

          <!-- Option 3: Quick CSV -->
          <div style="text-align:center;margin-top:14px;">
            <button onclick="COMMUNITY_REPORT.triggerExport('csv')" style="background:transparent;border:none;color:rgba(255,255,255,0.6);font-size:12px;cursor:pointer;text-decoration:underline;">
              Or download summary data as CSV spreadsheet only
            </button>
          </div>
        </div>
      </div>`;

    if (typeof openModal === 'function') openModal('communityReportModal');
  },

  triggerExport(format) {
    const scopeRadio = document.querySelector('input[name="reportScope"]:checked');
    const scope = scopeRadio ? scopeRadio.value : 'all';

    const allDesigns = this.getEligibleDesigns();
    const currentFilter = (window.GALLERY && GALLERY.currentFilter) ? GALLERY.currentFilter : 'all';

    let selectedDesigns = allDesigns;
    let siteName = 'All Campus Sites';

    if (scope === 'filtered' && currentFilter !== 'all') {
      selectedDesigns = allDesigns.filter(d => d.siteId === currentFilter);
      siteName = (window.SITE_CONFIGS && SITE_CONFIGS[currentFilter]?.name) || currentFilter;
    }

    if (!selectedDesigns.length) {
      if (typeof showToast === 'function') showToast('No eligible consented designs found for the selected scope', 'warn');
      return;
    }

    if (typeof closeModal === 'function') closeModal('communityReportModal');

    if (format === 'html') {
      const html = this.generateReportHTML(selectedDesigns, { siteName });
      
      // 1. Open in new tab for immediate viewing / printing
      const reportWindow = window.open('', '_blank');
      if (reportWindow) {
        reportWindow.document.write(html);
        reportWindow.document.close();
      }

      // 2. Also trigger direct download of the .html file
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const slug = siteName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const filename = `AVA-Community-Report-${slug}-${Date.now()}.html`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);

      if (typeof showToast === 'function') showToast('Report opened in new tab & downloaded! 📄', 'success');
    } else if (format === 'zip') {
      this.downloadZipArchive(selectedDesigns, { siteName });
    } else if (format === 'csv') {
      this.downloadCSV(selectedDesigns);
    }
  }
};

window.COMMUNITY_REPORT = COMMUNITY_REPORT;

// Wire into window.GALLERY helper if GALLERY is loaded
if (typeof GALLERY !== 'undefined') {
  GALLERY.downloadCommunityReport = function() {
    COMMUNITY_REPORT.openExportModal();
  };
}

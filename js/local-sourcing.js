/* local-sourcing.js — Local, Small & Diverse Supplier Discovery for AVA V.4
 * Maps itemized RS Means / Vision AI cost takeoffs to verified Piedmont Triad &
 * North Carolina minority-owned (MBE), woman-owned (WBE), disadvantaged (NCDOT DBE),
 * small business (NCSBE), and regional native plant (<50 mi) suppliers & contractors.
 *
 * Aligns with:
 *   - SITES v2 Credit 6.10: Support Local Economy (3 pts)
 *   - SITES v2 Credit 5.5 / Section 4: Regional Materials & Piedmont Ecotype Plants (<50 mi)
 *   - NC Session Law 2026-41 / NC DOA Small Business Enterprise (NCSBE) & NCDOT DBE
 *     informational pre-bid market research (non-quota, public registry grounded)
 *
 * Exposes: window.LOCAL_SOURCING
 */

const LOCAL_SOURCING = {

  // Badge metadata for accessible high-contrast UI rendering & filtering
  BADGE_META: {
    MBE:    { code: 'MBE',    label: 'Minority-Owned',      shortLabel: 'Minority-Owned (MBE)', cls: 'ls-badge-mbe' },
    WBE:    { code: 'WBE',    label: 'Woman-Owned',         shortLabel: 'Woman-Owned (WBE)',    cls: 'ls-badge-wbe' },
    DBE:    { code: 'DBE',    label: 'NCDOT DBE',           shortLabel: 'NCDOT DBE',            cls: 'ls-badge-dbe' },
    SBE:    { code: 'SBE',    label: 'Small Business',      shortLabel: 'NC Small Business',    cls: 'ls-badge-sbe' },
    GROWER: { code: 'GROWER', label: 'Piedmont Grower',     shortLabel: 'Local Grower (<50 mi)',cls: 'ls-badge-grower' }
  },

  // Official public verification portals for live procurement due diligence
  OFFICIAL_PORTALS: [
    {
      name: 'NC eVP / NCSBE Portal',
      agency: 'NC Dept. of Administration — Purchase & Contract',
      url: 'https://evp.nc.gov/',
      desc: 'Official state electronic Vendor Portal & NC Small Business Enterprise registry'
    },
    {
      name: 'Connect NCDOT DBE / SBE Directory',
      agency: 'NC Dept. of Transportation — Civil Rights / UCP',
      url: 'https://connect.ncdot.gov/business/SmallBusiness/Pages/default.aspx',
      desc: 'Unified Certification Program directory for DBE, MBE, WBE & SBE site/civil firms'
    },
    {
      name: 'Greensboro Office of Business Opportunity',
      agency: 'City of Greensboro (Guilford, Randolph & Rockingham RMA)',
      url: 'https://www.greensboro-nc.gov/departments/office-of-business-opportunity',
      desc: 'Local municipal Small & Diverse Business Enterprise directory for the Triad'
    },
    {
      name: 'United Minority Contractors of NC (UMCNC)',
      agency: 'NAMC North Carolina Chapter',
      url: 'https://umcnc.org/',
      desc: 'Statewide network of vetted minority-owned prime & specialty trade contractors'
    }
  ],

  // Verified regional contractors, fabricators & Piedmont growers (all real NC firms)
  // Distances measured from NC A&T campus (1601 E. Market St, Greensboro, NC 27411)
  VENDORS: [
    // ── HARDSCAPE, MASONRY & CONCRETE ──
    {
      id: 'moore-masonry',
      name: 'Moore Masonry',
      city: 'Greensboro, NC',
      county: 'Guilford',
      distanceMi: 4,
      role: 'Trade Installer',
      badges: ['MBE', 'SBE'],
      registry: 'Guilford Co. · Historical NC A&T Vendor Registry',
      trades: ['Hardscape', 'Structures'],
      specialty: 'Clay brick walkways, herringbone pavers, architectural stonework, masonry seat walls & raised planters'
    },
    {
      id: 'smith-calhoun-masonry',
      name: 'Smith & Calhoun Masonry',
      city: 'Greensboro, NC',
      county: 'Guilford',
      distanceMi: 5,
      role: 'Trade Installer',
      badges: ['MBE', 'SBE'],
      registry: 'Guilford Co. · Historical NC A&T Vendor Registry',
      trades: ['Hardscape', 'Structures'],
      specialty: 'Commercial brick & natural stone flatwork, salvaged brick restoration, retaining & seating walls'
    },
    {
      id: 'certified-concrete',
      name: 'Certified Concrete Construction',
      city: 'Piedmont / Triangle, NC',
      county: 'Regional NC',
      distanceMi: 48,
      role: 'Trade Installer',
      badges: ['MBE', 'DBE'],
      registry: 'NCDOT Approved Vendor · MBE / DBE Certified',
      trades: ['Hardscape', 'Site Prep', 'Infrastructure'],
      specialty: 'Pervious/permeable concrete flatwork, architectural concrete, curbs, ADA ramps, truncated domes & hardscape demo'
    },
    {
      id: 'asphalt-paving-gso',
      name: 'Asphalt Paving Co. of Greensboro',
      city: 'Greensboro, NC',
      county: 'Guilford',
      distanceMi: 6,
      role: 'Trade Installer',
      badges: ['DBE', 'WBE', 'SBE'],
      registry: 'NCDOT DBE & WBE Certified · Guilford Co.',
      trades: ['Hardscape', 'Site Prep'],
      specialty: 'Aggregate sub-bases, decomposed granite & paved campus pathways, fine grading & site resurfacing'
    },

    // ── SITE PREP, EARTHWORK & STORMWATER ──
    {
      id: 'ps-grading',
      name: 'P & S Grading, LLC',
      city: 'Greensboro, NC',
      county: 'Guilford',
      distanceMi: 7,
      role: 'Prime / Site Civil',
      badges: ['DBE', 'WBE', 'SBE'],
      registry: 'NCDOT DBE #79191 · NC Unlimited GC #70444',
      trades: ['Site Prep', 'Stormwater'],
      specialty: 'Site clearing, earthwork & fine grading, hardscape demolition, aggregate/topsoil hauling & general conditions'
    },
    {
      id: 'triad-utilities-grading',
      name: 'Triad Utilities and Grading, LLC',
      city: 'Piedmont Triad, NC',
      county: 'Guilford / Forsyth',
      distanceMi: 18,
      role: 'Site Civil & Utilities',
      badges: ['WBE', 'SBE'],
      registry: '100% Woman-Owned · Triad Civil & Utility Contractor',
      trades: ['Stormwater', 'Site Prep', 'Infrastructure'],
      specialty: 'Bioswale & rain garden excavation, storm drainage piping, catch basins, underdrains, utility trenching & erosion control'
    },

    // ── PLANTING, SOILS & PIEDMONT NATIVE NURSERIES ──
    {
      id: 'green-and-clean',
      name: 'Green & Clean Landscaping, Inc.',
      city: 'Winston-Salem / Greensboro, NC',
      county: 'Forsyth / Guilford',
      distanceMi: 24,
      role: 'Landscape & Irrigation Installer',
      badges: ['MBE', 'SBE'],
      registry: 'NC Licensed Landscape & Irrigation Contractor · Diverse-Owned',
      trades: ['Planting', 'Infrastructure', 'Technology'],
      specialty: 'Commercial tree & native plant installation, soil remediation, hardwood mulching, turf & smart drip irrigation systems'
    },
    {
      id: 'piedmont-carolina-nursery',
      name: 'Piedmont Carolina Nursery',
      city: 'Colfax, NC',
      county: 'Guilford',
      distanceMi: 16,
      role: 'Wholesale Tree & Shrub Grower',
      badges: ['GROWER', 'SBE'],
      registry: 'Guilford Co. Wholesale Grower · SITES Regional (<20 mi)',
      trades: ['Planting'],
      specialty: '3–4" cal B&B specimen canopy trees (Willow Oak, Redbud, Red Maple), understory dogwoods & Bird-Friendly Native shrubs'
    },
    {
      id: 'mellow-marsh-farm',
      name: 'Mellow Marsh Farm',
      city: 'Siler City, NC',
      county: 'Chatham',
      distanceMi: 36,
      role: 'Native Ecotype Wholesale Nursery',
      badges: ['WBE', 'GROWER', 'SBE'],
      registry: 'Woman-Founded Carolina Ecotype Grower (<40 mi)',
      trades: ['Planting', 'Stormwater'],
      specialty: 'Bioretention & wetland plugs (Juncus, Carex, Swamp Milkweed, Joe-Pye Weed), pollinator meadow seed mixes & native shrubs'
    },
    {
      id: 'piedmont-plants-nursery',
      name: 'Piedmont Plants Nursery',
      city: 'Rural Hall, NC',
      county: 'Forsyth',
      distanceMi: 34,
      role: 'Piedmont Native Grower',
      badges: ['GROWER', 'SBE'],
      registry: 'Wild-Collected Piedmont Ecotype Nursery (<35 mi)',
      trades: ['Planting'],
      specialty: 'Chemical-free Piedmont NC native perennials, woodland ferns, ornamental grasses, sedges & pollinator container stock'
    },

    // ── STRUCTURES, METALWORK & CAMPUS SIGNAGE ──
    {
      id: 'bsi-services',
      name: 'BSI Services',
      city: 'Piedmont / Triangle, NC',
      county: 'Regional NC',
      distanceMi: 45,
      role: 'Steel Fabricator & Erector',
      badges: ['MBE', 'WBE'],
      registry: 'MWBE Certified · AISC Structural Steel Fabricator',
      trades: ['Structures', 'Hardscape'],
      specialty: 'Recycled structural steel arbors, trellises, shade canopies, weathering Corten steel art structures & custom frames'
    },
    {
      id: 'piedmont-metalworks',
      name: 'Piedmont Metalworks',
      city: 'Mebane, NC',
      county: 'Alamance',
      distanceMi: 31,
      role: 'Custom Architectural Metalwork',
      badges: ['SBE'],
      registry: 'Alamance / Triad Custom Metal Fabricator (<35 mi)',
      trades: ['Structures', 'Hardscape'],
      specialty: 'Powder-coated steel landscape edging, architectural railings, custom benches, receptacles & laser-cut metal panels'
    },
    {
      id: 'jed-signs',
      name: 'JED Graphics & Sign Design (JED Signs)',
      city: 'High Point / Greensboro, NC',
      county: 'Guilford',
      distanceMi: 17,
      role: 'Signage Fabricator & Installer',
      badges: ['SBE', 'WBE'],
      registry: 'Guilford Co. Diverse / Small Business Sign Contractor',
      trades: ['Structures'],
      specialty: 'UV-resistant outdoor interpretive panels, SITES living-lab educational displays, campus wayfinding totems & footings'
    },
    {
      id: 'signs-by-tomorrow-gso',
      name: 'Signs By Tomorrow — Greensboro',
      city: 'Greensboro, NC',
      county: 'Guilford',
      distanceMi: 6,
      role: 'ADA & Campus Graphics Supplier',
      badges: ['WBE', 'SBE'],
      registry: 'Woman-Co-Owned · 4533 W. Market St, Greensboro',
      trades: ['Structures'],
      specialty: 'ADA compliant tactile signage, QR code botanical/educational post markers, outdoor plaques & directory panels'
    },

    // ── ELECTRICAL, LIGHTING & SMART INFRASTRUCTURE ──
    {
      id: 'infrapros',
      name: 'InfraPros, LLC',
      city: 'Greensboro, NC',
      county: 'Guilford',
      distanceMi: 9,
      role: 'Electrical & Comms Contractor',
      badges: ['MBE', 'SBE'],
      registry: 'Minority-Owned · Greensboro Chamber Directory (5621 Production Ct)',
      trades: ['Technology', 'Infrastructure'],
      specialty: 'Commercial LED pathway & bollard lighting, underground electrical conduit, outdoor WiFi/IoT sensor power & interactive kiosks'
    }
  ],

  getVendor(id) {
    return this.VENDORS.find(v => v.id === id) || null;
  },

  /**
   * Match 1–3 specific verified local/diverse suppliers & installers to an itemized cost line item.
   */
  matchItem(item) {
    if (!item) return [];
    const id = (item.id || '').toLowerCase();
    const name = (item.name || '').toLowerCase();
    const cat = (item.category || item.cat || '').toLowerCase();

    const pick = (...ids) => ids.map(vId => this.getVendor(vId)).filter(Boolean);

    // 1. Specific item ID / keyword rules (highest precision)
    if (id.includes('brick') || name.includes('brick') || id === 'seat-wall' || name.includes('seat wall') || id === 'flagstone' || name.includes('stone') || name.includes('masonry')) {
      return pick('moore-masonry', 'smith-calhoun-masonry');
    }
    if (id.includes('permeable') || id.includes('concrete') || name.includes('permeable') || name.includes('paver')) {
      return pick('certified-concrete', 'moore-masonry', 'asphalt-paving-gso');
    }
    if (id.includes('granite') || id.includes('asphalt') || name.includes('decomposed granite')) {
      return pick('asphalt-paving-gso', 'ps-grading');
    }
    if (id === 'steel-edging' || name.includes('edging') || id === 'tree-grate' || name.includes('grate')) {
      return pick('piedmont-metalworks', 'green-and-clean');
    }
    if (id === 'ada-domes' || name.includes('ada') || name.includes('truncated')) {
      return pick('certified-concrete', 'triad-utilities-grading');
    }

    // Trees
    if (id === 'canopy-tree' || id === 'understory-tree' || id === 'vision-tree' ||
        /\b(tree|oak|redbud|dogwood|maple|sweetgum|pine|cypress|serviceberry|fringe|witch hazel|spicebush)\b/.test(name)) {
      return pick('piedmont-carolina-nursery', 'green-and-clean');
    }

    // Rain garden / wetland / pollinator / meadow plants
    if (id === 'rain-garden-planting' || id === 'wildflower-meadow' ||
        /\b(meadow|pollinator|milkweed|joe-pye|juncus|rush|carex|sedge|coneflower|echinacea|rudbeckia|susan|goldenrod|bluestem|switchgrass|panicum|bioretention native)\b/.test(name)) {
      return pick('mellow-marsh-farm', 'piedmont-plants-nursery', 'green-and-clean');
    }

    // Shrubs, ferns, groundcover, living walls, containers
    if (id === 'native-shrub' || id === 'vision-shrub' || id === 'ornamental-grass' || id === 'vision-grass' ||
        id === 'native-fern' || id === 'groundcover' || id === 'living-wall' || id === 'trellis-climber' || id === 'container-planting') {
      return pick('piedmont-plants-nursery', 'piedmont-carolina-nursery', 'green-and-clean');
    }

    // Mulch, topsoil, AirSpade soil remediation
    if (id === 'mulch' || id === 'topsoil-amendment' || id === 'airspade-decompaction' || name.includes('mulch') || name.includes('topsoil') || name.includes('soil')) {
      return pick('green-and-clean', 'ps-grading');
    }

    // Stormwater basins, bioswales, cisterns, drainage
    if (cat.includes('stormwater') || /\b(bioswale|rain garden|cistern|retention|detention|water channel|reflection pool|drain)\b/.test(name)) {
      return pick('triad-utilities-grading', 'ps-grading', 'mellow-marsh-farm');
    }

    // Signage, QR markers, mosaic / art walls
    if (id.includes('sign') || id === 'qr-marker' || /\b(sign|signage|wayfinding|interpretive|qr )\b/.test(name)) {
      return pick('jed-signs', 'signs-by-tomorrow-gso');
    }

    // High tunnels / hoop houses / farm crop beds / orchards
    if (id === 'high-tunnel' || /\b(high tunnel|hoop house|greenhouse|polytunnel)\b/.test(name)) {
      return pick('bsi-services', 'piedmont-metalworks', 'ps-grading');
    }
    if (id === 'crop-rows' || id === 'orchard-tree' || /\b(crop|lavender|orchard|food forest|production bed)\b/.test(name)) {
      return pick('piedmont-carolina-nursery', 'mellow-marsh-farm', 'green-and-clean');
    }

    // Arbors, pergolas, sculptures, benches, furnishings, boardwalks
    if (id === 'arbor' || id === 'pergola' || id === 'art-sculpture' || id === 'amphitheater' ||
        /\b(arbor|trellis|pergola|sculpture|corten|steel|bench|table|receptacle|amphitheater|boardwalk)\b/.test(name)) {
      return pick('bsi-services', 'piedmont-metalworks', 'moore-masonry');
    }

    // Irrigation
    if (id.includes('irrigation') || name.includes('irrigation')) {
      return pick('green-and-clean', 'triad-utilities-grading');
    }

    // Electrical, lighting, sensors, kiosks
    if (id.includes('light') || id.includes('electrical') || id.includes('conduit') || id.includes('sensor') || id.includes('kiosk') || cat.includes('technology')) {
      return pick('infrapros', 'triad-utilities-grading');
    }

    // Demolition, grading, erosion control, civil sub-base, mobilization
    if (cat.includes('site prep') || /\b(demolition|earthwork|grading|erosion|sub-base|mobilization)\b/.test(name)) {
      return pick('ps-grading', 'triad-utilities-grading', 'certified-concrete');
    }

    // Category fallbacks
    if (cat.includes('hardscape')) return pick('moore-masonry', 'certified-concrete');
    if (cat.includes('planting')) return pick('green-and-clean', 'piedmont-carolina-nursery');
    if (cat.includes('structure')) return pick('bsi-services', 'piedmont-metalworks');
    if (cat.includes('infrastructure')) return pick('triad-utilities-grading', 'infrapros');

    return pick('ps-grading');
  },

  /**
   * Compute full sourcing analytics for an AVA cost estimate (`est`).
   */
  analyzeEstimate(est) {
    if (!est || !Array.isArray(est.items)) {
      return {
        addressableTotal: 0,
        addressablePct: 0,
        guilfordTotal: 0,
        guilfordPct: 0,
        uniqueVendors: [],
        mbeWbeDbeCount: 0,
        growerCount: 0,
        byItemIndex: new Map(),
        byVendor: []
      };
    }

    const byItemIndex = new Map();
    const vendorMap = new Map(); // vendorId -> { vendor, matchedItems: [], totalScopeValue: 0 }

    let addressableTotal = 0;
    let guilfordTotal = 0;

    est.items.forEach((item, idx) => {
      const matched = this.matchItem(item);
      byItemIndex.set(idx, matched);

      const lineTotal = Number(item.total) || 0;
      const hasDiverseOrLocal = matched.some(v =>
        v.badges.includes('MBE') || v.badges.includes('WBE') || v.badges.includes('DBE') || v.distanceMi <= 50
      );
      if (hasDiverseOrLocal) {
        addressableTotal += lineTotal;
      }
      if (matched.some(v => v.county.includes('Guilford') || v.distanceMi <= 20)) {
        guilfordTotal += lineTotal;
      }

      matched.forEach(v => {
        if (!vendorMap.has(v.id)) {
          vendorMap.set(v.id, { vendor: v, matchedItems: [], totalScopeValue: 0 });
        }
        const entry = vendorMap.get(v.id);
        entry.matchedItems.push({ name: item.name, category: item.category || item.cat || 'General', total: lineTotal, qty: item.qty, unit: item.unit });
        entry.totalScopeValue += lineTotal;
      });
    });

    const constructionBase = Math.max(1, Number(est.constructionTotal) || 1);
    const addressablePct = Math.min(100, Math.round((addressableTotal / constructionBase) * 100));
    const guilfordPct = Math.min(100, Math.round((guilfordTotal / constructionBase) * 100));

    const byVendor = Array.from(vendorMap.values()).sort((a, b) => {
      // Sort closest local diverse contractors first, then by scope value
      if (a.vendor.distanceMi !== b.vendor.distanceMi) return a.vendor.distanceMi - b.vendor.distanceMi;
      return b.totalScopeValue - a.totalScopeValue;
    });

    const uniqueVendors = byVendor.map(e => e.vendor);
    const mbeWbeDbeCount = uniqueVendors.filter(v =>
      v.badges.includes('MBE') || v.badges.includes('WBE') || v.badges.includes('DBE')
    ).length;
    const growerCount = uniqueVendors.filter(v => v.badges.includes('GROWER')).length;

    return {
      addressableTotal,
      addressablePct,
      guilfordTotal,
      guilfordPct,
      uniqueVendors,
      mbeWbeDbeCount,
      growerCount,
      byItemIndex,
      byVendor
    };
  },

  /**
   * Render compact badge pill HTML (no generic emoji — clean semantic CSS pills)
   */
  renderBadgePills(badges) {
    return (badges || []).map(code => {
      const meta = this.BADGE_META[code];
      if (!meta) return '';
      return `<span class="ls-cert-badge ${meta.cls}">${meta.label}</span>`;
    }).join('');
  },

  /**
   * Generate a standalone Pre-Bid Local & Diverse Bidder Outreach CSV for studio/Facilities export
   */
  toSourcingCSV(est) {
    if (!est || !Array.isArray(est.items)) return '';
    const analysis = this.analyzeEstimate(est);
    const siteConfigs = (typeof window !== 'undefined' && window.SITE_CONFIGS) ? window.SITE_CONFIGS : {};
    const siteName = siteConfigs[est.siteId]?.name || est.siteId || 'Campus Site';
    const dateStr = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
    const fmt = (n) => '$' + Math.round(n || 0).toLocaleString('en-US');

    const rows = [
      ['AVA — Local, Small & Diverse Supplier Discovery Plan (SITES v2 Credit 6.10)'],
      ['Site', siteName],
      ['Date', dateStr],
      ['Construction Subtotal', fmt(est.constructionTotal)],
      ['Local / Diverse Addressable Construction Scope', `${fmt(analysis.addressableTotal)} (${analysis.addressablePct}%)`],
      ['Guilford County / Hyper-Local (<20 mi) Addressable Scope', `${fmt(analysis.guilfordTotal)} (${analysis.guilfordPct}%)`],
      ['Matched Regional Vendors', `${analysis.uniqueVendors.length} total (${analysis.mbeWbeDbeCount} Minority/Woman/DBE, ${analysis.growerCount} Piedmont Native Growers)`],
      [],
      ['Vendor / Firm Name', 'Role', 'Location', 'Distance from Campus', 'Designations', 'Registry / Verification Reference', 'Applicable Design Line Items', 'Addressable Package Value', 'Specialty Scope']
    ];

    analysis.byVendor.forEach(({ vendor, matchedItems, totalScopeValue }) => {
      const designations = vendor.badges.map(b => this.BADGE_META[b]?.shortLabel || b).join(' | ');
      const itemSummary = matchedItems.map(mi => `${mi.name} (${mi.qty} ${mi.unit})`).join('; ');
      rows.push([
        vendor.name,
        vendor.role,
        vendor.city,
        `~${vendor.distanceMi} mi`,
        designations,
        vendor.registry,
        itemSummary,
        fmt(totalScopeValue),
        vendor.specialty
      ]);
    });

    rows.push([]);
    rows.push(['Governance & Procurement Notice: Informational pre-bid market research & SITES v2 Credit 6.10 (Support Local Economy) discovery compiled from public registries (NC eVP/NCSBE, Connect NCDOT DBE, Greensboro Chamber/OBO, UMCNC). Verify active certification standing on official portals prior to solicitation. Formal public bidding governed by NC Session Law 2026-41 & University Purchasing.']);

    return rows.map(r =>
      r.map(cell => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(',')
    ).join('\n');
  }
};

if (typeof window !== 'undefined') window.LOCAL_SOURCING = LOCAL_SOURCING;
if (typeof module !== 'undefined' && module.exports) module.exports = LOCAL_SOURCING;

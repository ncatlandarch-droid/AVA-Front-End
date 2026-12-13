// js/studio/studio-interiors.js
// Navigable Architectural Concept Interiors, Per-Building Floor Cutaway Slicer,
// FICM Space Allocation Model & Facilities Asset Telemetry for Monroe Hall and McNair Hall.
// Concept Mockup geometry aligned precisely to v13 campus exterior shells (ready for LiDAR / BIM swap).

import * as THREE from 'three';

const M2_TO_FT2 = 10.7639104;

export const SPACE_TYPES = {
  studio:      { label: 'Academic Studio',    color: '#FDB927', hex: 0xfdb927, floorHex: 0xc9a97c, rough: 0.72 },
  lab:         { label: 'Research Lab',       color: '#38bdf8', hex: 0x38bdf8, floorHex: 0x9aa6b2, rough: 0.56 },
  classroom:   { label: 'Lecture / Class',    color: '#60a5fa', hex: 0x60a5fa, floorHex: 0x5c6b7d, rough: 0.86 },
  commons:     { label: 'Atrium / Commons',   color: '#22c55e', hex: 0x22c55e, floorHex: 0xdce1e7, rough: 0.42 },
  office:      { label: 'Faculty / Admin',    color: '#a78bfa', hex: 0xa78bfa, floorHex: 0x677285, rough: 0.84 },
  circulation: { label: 'Circulation / ADA',  color: '#94a3b8', hex: 0x94a3b8, floorHex: 0xd5dbe2, rough: 0.48 },
  facilities:  { label: 'Facilities / MEP',   color: '#fb7185', hex: 0xfb7185, floorHex: 0x7c8794, rough: 0.68 }
};

export const ASSET_CATEGORIES = {
  hvac:  { label: 'HVAC / BAS',       color: '#38bdf8', hex: 0x38bdf8 },
  elec:  { label: 'Electrical / UPS', color: '#f59e0b', hex: 0xf59e0b },
  fire:  { label: 'Fire & Life Safety', color: '#ef4444', hex: 0xef4444 },
  ada:   { label: 'ADA Access',       color: '#22c55e', hex: 0x22c55e },
  iot:   { label: 'IoT Sensor Node',  color: '#c084fc', hex: 0xc084fc }
};

// Real architectural walk-through exterior doorways punched via GPU shader cutout through outer shells:
export const EXTERIOR_PORTALS = {
  monroe: {
    id: 'monroe_south',
    buildingId: 'monroe',
    title: 'MONROE HALL',
    badge: 'Walk In · Monroe Hall',
    doorX: -2.10, // Cleanly west of downspout DS2 (X = +0.90) with 1.5m clearance!
    doorZ: -24.78,
    floorY: 0.85,
    width: 2.84,
    height: 2.42,
    depth: 0.72,
    facingZ: 1, // +Z faces South toward Inspiration Courtyard
    entryRoomId: 'MH-100',
    // Cutout boxes applied permanently to Monroe shell (bldg_00) so doorway is physically open
    cutouts: [
      { min: [-3.54, 0.55, -25.60], max: [-0.66, 3.30, -24.15] }
    ],
    approachPos: [-2.10, 2.48, -20.8],
    approachTarget: [-1.40, 2.34, -28.5],
    insidePos: [-2.10, 2.48, -26.4],
    insideTarget: [0.40, 2.34, -31.8],
    addApronPad: true
  },
  mcnair: {
    id: 'mcnair_awning',
    buildingId: 'mcnair',
    title: 'MCNAIR HALL',
    badge: 'Walk In · McNair Hall',
    doorX: -16.95,
    doorZ: 7.62,
    floorY: 0.85,
    width: 2.18,
    height: 2.40,
    depth: 0.68,
    facingZ: -1, // -Z faces North under blue courtyard awning icv13_awnings_028
    entryRoomId: 'MC-100',
    // Cutout boxes applied to McNair shells (bldg_05 outer awning entry + bldg_05/bldg_08 inner Atrium->Concourse portals!)
    cutouts: [
      { min: [-18.06, 0.55, 7.12], max: [-15.84, 3.28, 8.20] },
      { min: [-12.05, 0.65, 12.50], max: [-8.95, 3.22, 13.82] },
      { min: [1.15, 0.65, 12.50], max: [3.85, 3.22, 13.82] }
    ],
    approachPos: [-16.95, 2.48, 3.9],
    approachTarget: [-16.95, 2.36, 10.8],
    insidePos: [-16.1, 2.48, 10.3],
    insideTarget: [-6.5, 2.36, 11.2],
    addApronPad: false
  }
};

// Exact room footprints inset cleanly inside ic-v13-context.glb shells:
//   Monroe Hall (bldg_00): X [-16.20..17.81], Z [-40.41..-24.78], Y [0.15..14.45]
//   McNair Hall (bldg_05 + bldg_08): X [-18.48..8.60], Z [7.59..30.27], Y [0.15..26.95]
export const BUILDING_SPECS = {
  monroe: {
    id: 'monroe',
    name: 'Monroe Hall',
    subtitle: 'Academic & Design Wing · North of Courtyard',
    shellIds: ['bldg_00', 'bldg_01'],
    hideShellInCutawayIds: [],
    footprint: { x0: -15.65, x1: 17.25, z0: -39.85, z1: -25.35 },
    dollhouseCam: {
      1: { pos: [0.8, 25.5, -10.5], target: [0.8, 1.5, -32.6] },
      2: { pos: [0.8, 29.5, -10.5], target: [0.8, 5.6, -32.6] }
    },
    walkEntry: {
      1: { pos: [0.0, 2.50, -26.5], target: [0.0, 2.40, -33.5] },
      2: { pos: [-11.5, 6.60, -31.1], target: [8.0, 6.50, -31.1] }
    },
    floors: [
      {
        level: 1,
        label: 'Floor 1 · Ground / Courtyard Level',
        shortLabel: 'F1 Ground',
        y: 0.85,
        wallH: 2.75,
        cutY: 3.72,
        rooms: [
          {
            id: 'MH-100', name: 'Courtyard Entry Atrium', type: 'commons', dept: 'College of Engineering',
            bounds: [-4.2, -29.8, 4.2, -25.35], seats: 12,
            doors: [{ side: 'N', pos: 0.0, w: 2.6 }, { side: 'S', pos: -2.10, w: 2.8 }],
            glassSides: ['S', 'W', 'E'], furnish: 'atrium_monroe',
            telemetry: { tempF: 71.2, co2: 465, occ: '9 / 12', eui: 68, hvac: 'AHU-MH-01 Normal' }
          },
          {
            id: 'MH-101', name: 'Main East-West Corridor', type: 'circulation', dept: 'Shared Campus Circulation',
            bounds: [-15.65, -32.4, 17.25, -29.8], seats: 0,
            doors: [{ side: 'S', pos: 0.0, w: 2.6 }, { side: 'S', pos: -9.8, w: 1.8 }, { side: 'S', pos: 10.6, w: 1.8 }, { side: 'N', pos: -9.2, w: 2.0 }, { side: 'N', pos: 1.5, w: 2.0 }, { side: 'N', pos: 11.4, w: 1.6 }],
            glassSides: [], furnish: 'corridor',
            telemetry: { tempF: 71.8, co2: 440, occ: 'Active Flow', eui: 42, hvac: 'ADA 8.5 ft Clear' }
          },
          {
            id: 'MH-102', name: 'Design & Visualization Studio', type: 'studio', dept: 'Landscape & Spatial Design',
            bounds: [-15.65, -29.8, -4.2, -25.35], seats: 32,
            doors: [{ side: 'N', pos: -9.8, w: 1.8 }],
            glassSides: ['N', 'S'], furnish: 'studio_drafting',
            telemetry: { tempF: 70.6, co2: 535, occ: '22 / 32', eui: 74, hvac: 'VAV-102 Cooling' }
          },
          {
            id: 'MH-104', name: 'Smart Systems & IoT Lab', type: 'lab', dept: 'Electrical & Computer Eng.',
            bounds: [4.2, -29.8, 17.25, -25.35], seats: 24,
            doors: [{ side: 'N', pos: 10.6, w: 1.8 }],
            glassSides: ['N', 'S'], furnish: 'iot_lab',
            telemetry: { tempF: 69.4, co2: 510, occ: '16 / 24', eui: 118, hvac: 'VAV-104 Lab Exhaust' }
          },
          {
            id: 'MH-105', name: 'Tiered Lecture Hall', type: 'classroom', dept: 'General Academic Registrar',
            bounds: [-15.65, -39.85, -3.2, -32.4], seats: 48,
            doors: [{ side: 'S', pos: -9.2, w: 2.0 }],
            glassSides: [], furnish: 'lecture',
            telemetry: { tempF: 70.1, co2: 615, occ: '38 / 48', eui: 82, hvac: 'VAV-105 Occupied' }
          },
          {
            id: 'MH-107', name: 'Student Collaboration Commons', type: 'commons', dept: 'Student Success & Advising',
            bounds: [-3.2, -39.85, 6.2, -32.4], seats: 20,
            doors: [{ side: 'S', pos: 1.5, w: 2.0 }],
            glassSides: ['S'], furnish: 'collab_commons',
            telemetry: { tempF: 71.5, co2: 495, occ: '14 / 20', eui: 64, hvac: 'VAV-107 Econ Mode' }
          },
          {
            id: 'MH-109', name: 'MEP Core, Elevator & AHU Room', type: 'facilities', dept: 'NC A&T Facilities Operations',
            bounds: [6.2, -39.85, 17.25, -32.4], seats: 0,
            doors: [{ side: 'S', pos: 11.4, w: 1.6 }],
            glassSides: [], furnish: 'mep_core',
            telemetry: { tempF: 74.8, co2: 420, occ: 'Restricted Staff', eui: 145, hvac: 'AHU-MH-01 · 18.4 kW' }
          }
        ],
        assets: [
          { id: 'AHU-MH-01', roomId: 'MH-109', cat: 'hvac', label: 'AHU-MH-01 Air Handler', pos: [12.8, 0.85, -36.8], status: 'Normal · 55°F Supply · 18.4 kW', notes: 'Filter swap due in 24 days · Ready for BAS BACnet link' },
          { id: 'FACP-MH-1', roomId: 'MH-100', cat: 'fire', label: 'Fire Alarm Control Panel', pos: [3.4, 0.85, -26.2], status: 'Clear · Inspected Q2', notes: 'Main courtyard vestibule pull station & strobe loop' },
          { id: 'ADA-MH-S1', roomId: 'MH-100', cat: 'ada', label: 'ADA Auto-Opener Entry', pos: [-3.45, 0.85, -25.9], status: 'Compliant · 36" Clear', notes: 'Connects directly to Inspiration Courtyard north plaza' },
          { id: 'IOT-MH-102', roomId: 'MH-102', cat: 'iot', label: 'LoRaWAN Indoor Comfort Node', pos: [-9.8, 0.85, -26.2], status: '70.6°F · 535 ppm CO2 · 44% RH', notes: 'Mockup sensor slot · Ready for live Scaniverse + LoRaWAN feed' }
        ]
      },
      {
        level: 2,
        label: 'Floor 2 · Studios & Faculty Suites',
        shortLabel: 'F2 Studios',
        y: 4.95,
        wallH: 2.75,
        cutY: 7.82,
        rooms: [
          {
            id: 'MH-201', name: '2nd Floor Gallery Corridor', type: 'circulation', dept: 'Shared Campus Circulation',
            bounds: [-15.65, -32.4, 17.25, -29.8], seats: 0,
            doors: [{ side: 'S', pos: -8.5, w: 1.8 }, { side: 'S', pos: 5.0, w: 1.6 }, { side: 'N', pos: -6.2, w: 2.0 }, { side: 'N', pos: 10.2, w: 1.8 }],
            glassSides: [], furnish: 'corridor',
            telemetry: { tempF: 71.4, co2: 435, occ: 'Active Flow', eui: 40, hvac: 'ADA Corridor Clear' }
          },
          {
            id: 'MH-202', name: 'Geospatial & Digital Twin Lab', type: 'lab', dept: 'Built Environment / GIS',
            bounds: [-15.65, -29.8, -1.2, -25.35], seats: 28,
            doors: [{ side: 'N', pos: -8.5, w: 1.8 }],
            glassSides: ['N', 'S'], furnish: 'iot_lab',
            telemetry: { tempF: 69.8, co2: 520, occ: '19 / 28', eui: 112, hvac: 'VAV-202 Normal' }
          },
          {
            id: 'MH-204', name: 'Faculty & Advising Offices (204A-D)', type: 'office', dept: 'Department Faculty Suites',
            bounds: [-1.2, -29.8, 17.25, -25.35], seats: 12,
            doors: [{ side: 'N', pos: 5.0, w: 1.6 }, { side: 'N', pos: 13.0, w: 1.4 }],
            glassSides: ['N', 'S'], furnish: 'offices',
            telemetry: { tempF: 72.0, co2: 455, occ: '7 / 12', eui: 58, hvac: '4 Perimeter Zones' }
          },
          {
            id: 'MH-206', name: 'Graduate Capstone Design Studio', type: 'studio', dept: 'Graduate Design & Planning',
            bounds: [-15.65, -39.85, 3.2, -32.4], seats: 36,
            doors: [{ side: 'S', pos: -6.2, w: 2.0 }],
            glassSides: ['S'], furnish: 'studio_drafting',
            telemetry: { tempF: 70.9, co2: 545, occ: '24 / 36', eui: 76, hvac: 'VAV-206 Normal' }
          },
          {
            id: 'MH-208', name: 'Executive Conference & Core', type: 'office', dept: 'Dean & Department Admin',
            bounds: [3.2, -39.85, 17.25, -32.4], seats: 16,
            doors: [{ side: 'S', pos: 10.2, w: 1.8 }],
            glassSides: ['S'], furnish: 'conference',
            telemetry: { tempF: 71.0, co2: 470, occ: '6 / 16', eui: 62, hvac: 'VAV-208 Scheduled' }
          }
        ],
        assets: [
          { id: 'ELEC-MH-2A', roomId: 'MH-208', cat: 'elec', label: '2nd Floor Sub-Panel 2A', pos: [15.4, 4.95, -34.2], status: 'Normal · 42% Load · 208V', notes: 'Feeds Digital Twin Lab workstations & AV displays' },
          { id: 'IOT-MH-202', roomId: 'MH-202', cat: 'iot', label: 'Courtyard Daylight Sensor', pos: [-8.4, 4.95, -26.0], status: '620 lux · Dimming 38% Savings', notes: 'Auto-dims perimeter LED troffers using south courtyard sun' }
        ]
      }
    ]
  },

  mcnair: {
    id: 'mcnair',
    name: 'McNair Hall',
    subtitle: 'College of Engineering Tower & Courtyard Atrium · South',
    shellIds: ['bldg_05', 'bldg_07', 'bldg_08', 'bldg_09'],
    // Hide bldg_05's simple 32-tri opaque shell on Floor 1 so the Courtyard Atrium connects seamlessly into bldg_08!
    hideShellInCutawayIds: ['bldg_05'],
    footprint: { x0: -18.10, x1: 8.65, z0: 8.05, z1: 29.75 },
    dollhouseCam: {
      1: { pos: [-4.7, 29.5, -9.5], target: [-4.7, 1.5, 19.2] },
      2: { pos: [-4.7, 32.0, -5.5], target: [-4.7, 5.8, 21.5] }
    },
    walkEntry: {
      1: { pos: [-16.6, 2.50, 9.2], target: [-6.0, 2.40, 12.2] },
      2: { pos: [-15.5, 6.80, 15.0], target: [4.0, 6.70, 15.0] }
    },
    floors: [
      {
        level: 1,
        label: 'Floor 1 · Atrium, Auditorium & Robotics',
        shortLabel: 'F1 Atrium',
        y: 0.85,
        wallH: 2.90,
        cutY: 3.92,
        rooms: [
          {
            id: 'MC-100', name: 'Courtyard Glass Atrium & Lobby', type: 'commons', dept: 'College of Engineering',
            bounds: [-17.95, 8.05, 8.15, 12.92], seats: 26,
            doors: [{ side: 'N', pos: -16.95, w: 2.2 }, { side: 'S', pos: -10.5, w: 3.2 }, { side: 'S', pos: 2.5, w: 2.8 }],
            glassSides: ['N', 'E', 'W'], furnish: 'atrium_mcnair',
            telemetry: { tempF: 71.0, co2: 475, occ: '18 / 26', eui: 72, hvac: 'Atrium Supply Active' }
          },
          {
            id: 'MC-101', name: 'Tower Central Concourse', type: 'circulation', dept: 'Shared Campus Circulation',
            bounds: [-18.10, 13.58, 8.65, 16.45], seats: 0,
            doors: [{ side: 'N', pos: -10.5, w: 3.2 }, { side: 'N', pos: 2.5, w: 2.8 }, { side: 'S', pos: -10.2, w: 2.4 }, { side: 'S', pos: 3.2, w: 2.0 }],
            glassSides: [], furnish: 'corridor',
            telemetry: { tempF: 71.5, co2: 450, occ: 'Active Flow', eui: 44, hvac: 'ADA 9.8 ft Concourse' }
          },
          {
            id: 'MC-102', name: 'McNair Engineering Auditorium', type: 'classroom', dept: 'College of Engineering',
            bounds: [-18.10, 16.45, -2.2, 29.75], seats: 120,
            doors: [{ side: 'N', pos: -10.2, w: 2.4 }],
            glassSides: [], furnish: 'auditorium',
            telemetry: { tempF: 69.5, co2: 640, occ: '86 / 120', eui: 94, hvac: 'AHU-MC-AUD · CO2 Demand Ctrl' }
          },
          {
            id: 'MC-104', name: 'Robotics & Autonomous Systems Lab', type: 'lab', dept: 'Mechanical & Electrical Eng.',
            bounds: [-2.2, 16.45, 8.65, 24.45], seats: 24,
            doors: [{ side: 'N', pos: 3.2, w: 2.0 }],
            glassSides: ['N'], furnish: 'robotics_lab',
            telemetry: { tempF: 68.8, co2: 495, occ: '15 / 24', eui: 136, hvac: 'Lab Dedicated Exhaust' }
          },
          {
            id: 'MC-106', name: 'Chilled Water Plant, BAS & Core', type: 'facilities', dept: 'NC A&T Facilities Operations',
            bounds: [-2.2, 24.45, 8.65, 29.75], seats: 0,
            doors: [{ side: 'N', pos: 3.2, w: 1.6 }],
            glassSides: [], furnish: 'mep_core',
            telemetry: { tempF: 73.9, co2: 410, occ: 'Restricted Staff', eui: 162, hvac: 'CHW-MC-01 · 44.2°F Supply' }
          }
        ],
        assets: [
          { id: 'ADA-MC-N1', roomId: 'MC-100', cat: 'ada', label: 'Blue Awning Courtyard Doors', pos: [-16.95, 0.85, 8.35], status: 'Compliant · Auto-Opener', notes: 'Aligned directly under icv13_awnings_028 covered walk' },
          { id: 'CHW-MC-01', roomId: 'MC-106', cat: 'hvac', label: 'Chilled Water Manifold & BAS', pos: [4.8, 0.85, 27.2], status: '44.2°F Supply · 54.8°F Return', notes: 'Primary Tower cooling loop · Ready for Metasys/BACnet feed' },
          { id: 'UPS-MC-01', roomId: 'MC-106', cat: 'elec', label: 'Emergency Transfer & UPS', pos: [0.4, 0.85, 27.2], status: 'Standby Ready · 99.8% Health', notes: 'Protects Robotics Lab & Tower life-safety lighting' },
          { id: 'IOT-MC-100', roomId: 'MC-100', cat: 'iot', label: 'Atrium Pedestrian Counter', pos: [-9.2, 0.85, 10.6], status: '412 Entries Today · Zero PII', notes: 'Anonymous thermal/radar tally synced to courtyard desire lines' }
        ]
      },
      {
        level: 2,
        label: 'Floor 2 · Capstone Studio & Dean Suite',
        shortLabel: 'F2 Tower',
        y: 5.15,
        wallH: 2.90,
        cutY: 8.22,
        rooms: [
          {
            id: 'MC-201', name: 'Tower 2nd Floor Courtyard Gallery', type: 'circulation', dept: 'Shared Campus Circulation',
            bounds: [-18.10, 13.75, 8.65, 16.45], seats: 0,
            doors: [{ side: 'S', pos: -11.0, w: 2.2 }, { side: 'S', pos: 2.2, w: 1.8 }],
            glassSides: ['N'], furnish: 'corridor',
            telemetry: { tempF: 71.1, co2: 430, occ: 'Active Flow', eui: 42, hvac: 'Courtyard Overlook' }
          },
          {
            id: 'MC-202', name: 'Senior Engineering Capstone Studio', type: 'studio', dept: 'Multidisciplinary Engineering',
            bounds: [-18.10, 16.45, -4.2, 29.75], seats: 48,
            doors: [{ side: 'N', pos: -11.0, w: 2.2 }],
            glassSides: ['N'], furnish: 'studio_drafting',
            telemetry: { tempF: 70.4, co2: 560, occ: '34 / 48', eui: 84, hvac: 'VAV-202 Active' }
          },
          {
            id: 'MC-204', name: 'Dean Suite & Conference Center', type: 'office', dept: 'Office of the Dean (CoE)',
            bounds: [-4.2, 16.45, 8.65, 23.85], seats: 22,
            doors: [{ side: 'N', pos: 2.2, w: 1.8 }],
            glassSides: ['N'], furnish: 'conference',
            telemetry: { tempF: 71.8, co2: 465, occ: '11 / 22', eui: 66, hvac: 'Executive Zone Quiet' }
          },
          {
            id: 'MC-206', name: 'Energy & Cyber-Physical Lab', type: 'lab', dept: 'CERT / Energy Research',
            bounds: [-4.2, 23.85, 8.65, 29.75], seats: 20,
            doors: [{ side: 'N', pos: 2.2, w: 1.6 }],
            glassSides: [], furnish: 'iot_lab',
            telemetry: { tempF: 68.5, co2: 485, occ: '12 / 20', eui: 148, hvac: 'Server Rack Cooling Active' }
          }
        ],
        assets: [
          { id: 'FIRE-MC-2', roomId: 'MC-201', cat: 'fire', label: '2nd Floor Pull & Sprinkler Riser', pos: [-16.6, 5.15, 14.9], status: 'Pressurized · 65 PSI Normal', notes: 'Adjacent to west service elevator & egress stair core' },
          { id: 'IOT-MC-206', roomId: 'MC-206', cat: 'iot', label: 'Campus Energy Sub-Meter Bridge', pos: [5.4, 5.15, 26.8], status: '148 kBtu/ft² · Live Mockup', notes: 'Aggregates McNair Hall real-time kW & chilled water KPIs' }
        ]
      }
    ]
  }
};

export class StudioInteriors {
  constructor(studioScene, studioAssets, showToast = () => {}) {
    this.studio = studioScene;
    this.assets = studioAssets;
    this.showToast = showToast;

    this.rootGroup = new THREE.Group();
    this.rootGroup.name = 'StudioInteriorsRoot';
    this.rootGroup.visible = false;
    this.studio.scene.add(this.rootGroup);

    this.labelsGroup = new THREE.Group();
    this.labelsGroup.name = 'StudioInteriorsLabels';
    this.labelsGroup.visible = false;
    this.studio.scene.add(this.labelsGroup);
    this.studio.excludeFromAmbientOcclusion?.(this.labelsGroup);

    this.assetsPinGroup = new THREE.Group();
    this.assetsPinGroup.name = 'StudioInteriorsAssetPins';
    this.assetsPinGroup.visible = false;
    this.studio.scene.add(this.assetsPinGroup);
    this.studio.excludeFromAmbientOcclusion?.(this.assetsPinGroup);

    this.highlightGroup = new THREE.Group();
    this.highlightGroup.name = 'StudioInteriorsSelection';
    this.studio.scene.add(this.highlightGroup);
    this.studio.excludeFromAmbientOcclusion?.(this.highlightGroup);

    // Permanent Exterior Walk-Through Swinging Double Glass Doors + Clickable Door Badges
    this.portalsGroup = new THREE.Group();
    this.portalsGroup.name = 'StudioExteriorDoorPortals';
    this.studio.scene.add(this.portalsGroup);

    this.portalBadgesGroup = new THREE.Group();
    this.portalBadgesGroup.name = 'StudioExteriorDoorBadges';
    this.studio.scene.add(this.portalBadgesGroup);
    this.studio.excludeFromAmbientOcclusion?.(this.portalBadgesGroup);

    // Warm interior daylight bounce lights (active only when viewing an interior!)
    this._interiorLights = new THREE.Group();
    this._interiorLights.visible = false;
    this._bounceA = new THREE.PointLight(0xfff4e0, 1.55, 38, 1.05);
    this._bounceB = new THREE.PointLight(0xeef6ff, 1.25, 38, 1.05);
    this._interiorLights.add(this._bounceA, this._bounceB);
    this.studio.scene.add(this._interiorLights);

    this.activeBuilding = null; // null | 'monroe' | 'mcnair'
    this.activeFloor = 1;
    this.shellMode = 'cutaway'; // 'enclosed' | 'cutaway' | 'xray'
    this.spaceColorMode = false;
    this.showLabels = true;
    this.showAssets = true;
    this.selectedRoomId = null;
    this.selectedAssetId = null;
    this.isWalkingInside = false;
    this._autoEnteredBuilding = null;
    this._forcedDoorOpen = null; // buildingId while click-to-enter tween plays

    this._portals = new Map(); // buildingId -> { spec, leftPivot, rightPivot, angle, hitMeshes, badge }
    this._portalHitMeshes = [];
    this._builtFloors = new Map(); // key `${bldg}_${level}` -> { group, ceilingGroup, labels, pins, roomMeshes, pinMeshes, floorSlabs }
    this._shellSaved = new Map(); // mesh -> { material, visible }
    this._raycaster = new THREE.Raycaster();
    this._pointer = new THREE.Vector2();
    this._pointerDown = [0, 0];

    this.onChange = null;
    this.onSelect = null;

    this._initSharedMaterials();
  }

  _initSharedMaterials() {
    this._matWall = new THREE.MeshStandardMaterial({
      color: 0xf4f2ec,
      roughness: 0.88,
      metalness: 0.0,
      envMapIntensity: 0.35
    });
    this._matWallTrim = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.42,
      metalness: 0.55
    });
    this._matAggieAccent = new THREE.MeshStandardMaterial({
      color: 0x004684,
      roughness: 0.58,
      metalness: 0.08
    });
    this._matAggieGold = new THREE.MeshStandardMaterial({
      color: 0xfdb927,
      roughness: 0.36,
      metalness: 0.48
    });
    this._matGlass = new THREE.MeshStandardMaterial({
      color: 0xaad6f5,
      roughness: 0.12,
      metalness: 0.25,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    this._matWood = new THREE.MeshStandardMaterial({
      color: 0xb68652,
      roughness: 0.66,
      metalness: 0.02
    });
    this._matDeskTop = new THREE.MeshStandardMaterial({
      color: 0xe8e2d5,
      roughness: 0.52,
      metalness: 0.04
    });
    this._matDarkChair = new THREE.MeshStandardMaterial({
      color: 0x253244,
      roughness: 0.64,
      metalness: 0.18
    });
    this._matSteel = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.34,
      metalness: 0.72
    });
    this._matScreen = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: 0x1e3a5f,
      emissiveIntensity: 0.65,
      roughness: 0.22,
      metalness: 0.2
    });
    this._matMepBlue = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.42, metalness: 0.45 });
    this._matMepRed = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.40, metalness: 0.32 });
    this._matMepGrey = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.48, metalness: 0.55 });
    this._matDoorBronze = new THREE.MeshStandardMaterial({ color: 0x1e242c, roughness: 0.32, metalness: 0.78 });
    this._matDoorGlass = new THREE.MeshStandardMaterial({
      color: 0xd9f0ff,
      roughness: 0.08,
      metalness: 0.25,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    this._matCeiling = new THREE.MeshStandardMaterial({ color: 0xf1f3f5, roughness: 0.90, metalness: 0.02, side: THREE.DoubleSide });
    this._matLedLight = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfff6e0,
      emissiveIntensity: 1.35,
      roughness: 0.2,
      metalness: 0.0
    });
  }

  init() {
    this._applyPermanentShellDoorCutouts();
    this._buildExteriorPortals();
    this._bindCanvasPicking();
    this.studio.onFrame((dt, elapsed) => {
      this._animatePins(elapsed);
      this._updatePortalsAndProximity(dt, elapsed);
    });
  }

  isActive() {
    return Boolean(this.activeBuilding);
  }

  isPortalClick(event) {
    if (!this._portalHitMeshes.length || this.isExternalToolActive?.()) return false;
    const rect = this.studio.canvas.getBoundingClientRect();
    this._pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this._pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    this._raycaster.setFromCamera(this._pointer, this.studio.activeCamera);
    return this._raycaster.intersectObjects(this._portalHitMeshes, false).length > 0;
  }

  _applyDoorCutoutShaderToMaterial(mat, cutouts, cacheTag) {
    if (!mat || !cutouts?.length) return mat;
    const checks = cutouts.map((box) => (
      `(vDoorWorldPos.x > ${box.min[0].toFixed(2)} && vDoorWorldPos.x < ${box.max[0].toFixed(2)} && ` +
      `vDoorWorldPos.y > ${box.min[1].toFixed(2)} && vDoorWorldPos.y < ${box.max[1].toFixed(2)} && ` +
      `vDoorWorldPos.z > ${box.min[2].toFixed(2)} && vDoorWorldPos.z < ${box.max[2].toFixed(2)})`
    )).join(' || ');
    const prevCompile = mat.onBeforeCompile;
    mat.onBeforeCompile = (shader, renderer) => {
      if (typeof prevCompile === 'function') prevCompile(shader, renderer);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vDoorWorldPos;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvDoorWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vDoorWorldPos;')
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\nif (${checks}) { discard; }`);
    };
    mat.customProgramCacheKey = () => `ava-door-cutout-${cacheTag}-v30`;
    mat.needsUpdate = true;
    return mat;
  }

  _applyPermanentShellDoorCutouts() {
    // Punch real walkable architectural doorway openings permanently through Monroe (bldg_00)
    // and McNair (bldg_05 & bldg_08) exterior shells so our swinging glass doors open cleanly into Floor 1!
    for (const mesh of (this.assets.contextMeshes || [])) {
      const bId = mesh.userData.buildingInfo?.id;
      if (bId === 'bldg_00') {
        mesh.material = this._applyDoorCutoutShaderToMaterial(mesh.material.clone(), EXTERIOR_PORTALS.monroe.cutouts, 'monroe');
      } else if (bId === 'bldg_05' || bId === 'bldg_08') {
        mesh.material = this._applyDoorCutoutShaderToMaterial(mesh.material.clone(), EXTERIOR_PORTALS.mcnair.cutouts, 'mcnair');
      }
    }
  }

  _buildExteriorPortals() {
    for (const portal of Object.values(EXTERIOR_PORTALS)) {
      const pGroup = new THREE.Group();
      pGroup.name = `Portal_${portal.id}`;
      const { doorX, doorZ, floorY, width, height, depth, facingZ } = portal;
      const halfW = width * 0.5;
      const frameT = 0.11;

      // Deep bronze doorway reveal casing (bridges outer brick wall to interior partition cleanly)
      const leftJamb = new THREE.Mesh(new THREE.BoxGeometry(frameT, height + 0.14, depth), this._matDoorBronze);
      leftJamb.position.set(doorX - halfW - frameT * 0.5, floorY + height * 0.5, doorZ);
      const rightJamb = new THREE.Mesh(new THREE.BoxGeometry(frameT, height + 0.14, depth), this._matDoorBronze);
      rightJamb.position.set(doorX + halfW + frameT * 0.5, floorY + height * 0.5, doorZ);
      const header = new THREE.Mesh(new THREE.BoxGeometry(width + frameT * 2, 0.34, depth + 0.08), this._matDoorBronze);
      header.position.set(doorX, floorY + height + 0.17, doorZ);
      const sill = new THREE.Mesh(new THREE.BoxGeometry(width + 0.24, 0.06, depth + 0.24), this._matSteel);
      sill.position.set(doorX, floorY + 0.02, doorZ);
      pGroup.add(leftJamb, rightJamb, header, sill);

      // Architectural transom signboard above doors
      const signTex = this._createTransomTexture(portal.title);
      const signMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(width, 0.28),
        new THREE.MeshBasicMaterial({ map: signTex })
      );
      signMesh.position.set(doorX, floorY + height + 0.17, doorZ + facingZ * (depth * 0.5 + 0.05));
      if (facingZ < 0) signMesh.rotation.y = Math.PI;
      pGroup.add(signMesh);

      // Optional welcome concrete porch pad connecting Monroe's south entry to Inspiration Courtyard
      if (portal.addApronPad) {
        const pad = new THREE.Mesh(
          new THREE.BoxGeometry(width + 1.4, 0.28, 2.2),
          new THREE.MeshStandardMaterial({ color: 0xcbd2d9, roughness: 0.85, metalness: 0.02 })
        );
        pad.position.set(doorX, floorY - 0.14, doorZ + facingZ * 1.15);
        pad.receiveShadow = true;
        pGroup.add(pad);
      }

      // Subtle Aggie Gold ADA entry threshold indicator mat right outside the door
      const matMesh = new THREE.Mesh(
        new THREE.BoxGeometry(width - 0.15, 0.02, 0.85),
        new THREE.MeshStandardMaterial({ color: 0x0f2544, roughness: 0.88, metalness: 0.05 })
      );
      matMesh.position.set(doorX, floorY + 0.015, doorZ + facingZ * 0.72);
      const matStrip = new THREE.Mesh(
        new THREE.BoxGeometry(width - 0.25, 0.025, 0.08),
        this._matAggieGold
      );
      matStrip.position.set(doorX, floorY + 0.02, doorZ + facingZ * 1.08);
      pGroup.add(matMesh, matStrip);

      // Hinged Swinging Architectural Double Glass Doors (Left + Right Pivots)
      const leafW = width * 0.5 - 0.03;
      const leafH = height - 0.04;
      const buildLeaf = (isLeft) => {
        const pivot = new THREE.Group();
        pivot.position.set(doorX + (isLeft ? -halfW + 0.02 : halfW - 0.02), floorY + 0.03, doorZ);
        const dir = isLeft ? 1 : -1;

        const leaf = new THREE.Group();
        leaf.position.x = dir * (leafW * 0.5);

        // Glass pane
        const pane = new THREE.Mesh(new THREE.BoxGeometry(leafW - 0.12, leafH - 0.22, 0.03), this._matDoorGlass);
        pane.position.y = leafH * 0.5 + 0.04;
        // Stile & rail bronze frame around glass
        const topRail = new THREE.Mesh(new THREE.BoxGeometry(leafW, 0.10, 0.065), this._matDoorBronze);
        topRail.position.y = leafH - 0.05;
        const botRail = new THREE.Mesh(new THREE.BoxGeometry(leafW, 0.18, 0.065), this._matDoorBronze);
        botRail.position.y = 0.09;
        const outerStile = new THREE.Mesh(new THREE.BoxGeometry(0.08, leafH, 0.065), this._matDoorBronze);
        outerStile.position.set(-dir * (leafW * 0.5 - 0.04), leafH * 0.5, 0);
        const innerStile = new THREE.Mesh(new THREE.BoxGeometry(0.07, leafH, 0.065), this._matDoorBronze);
        innerStile.position.set(dir * (leafW * 0.5 - 0.035), leafH * 0.5, 0);
        // Brushed stainless push bar on both sides
        const pushBar = new THREE.Mesh(new THREE.BoxGeometry(leafW - 0.18, 0.055, 0.14), this._matSteel);
        pushBar.position.set(0, 1.02, 0);
        // Vertical pull handle near meeting stile
        const pullBar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.42, 8), this._matAggieGold);
        pullBar.position.set(dir * (leafW * 0.5 - 0.14), 1.06, facingZ * 0.08);

        leaf.add(pane, topRail, botRail, outerStile, innerStile, pushBar, pullBar);
        pivot.add(leaf);
        return pivot;
      };

      const leftPivot = buildLeaf(true);
      const rightPivot = buildLeaf(false);
      pGroup.add(leftPivot, rightPivot);

      // Subtle warm architectural lobby glow plane behind doors when Floor 1 is unloaded (>10.5m away)
      const idleBacking = new THREE.Mesh(
        new THREE.PlaneGeometry(width + 0.2, height + 0.1),
        new THREE.MeshStandardMaterial({
          color: 0xe6decb,
          emissive: 0xffe8bd,
          emissiveIntensity: 0.32,
          roughness: 0.85,
          side: THREE.DoubleSide
        })
      );
      idleBacking.position.set(doorX, floorY + height * 0.5, doorZ - facingZ * 0.42);
      pGroup.add(idleBacking);

      // Invisible generous click hitbox covering the exterior doorway so clicking anywhere on the doors enters!
      const hitMesh = new THREE.Mesh(
        new THREE.BoxGeometry(width + 0.4, height + 0.4, 1.0),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitMesh.position.set(doorX, floorY + height * 0.5, doorZ + facingZ * 0.15);
      hitMesh.userData.portalBuildingId = portal.buildingId;
      pGroup.add(hitMesh);

      // Floating clickable "Walk In · Monroe/McNair Hall" architectural badge above entry
      const badge = this._createPortalBadgeSprite(portal.badge);
      badge.position.set(doorX, floorY + height + 1.02, doorZ + facingZ * 0.55);
      badge.userData.portalBuildingId = portal.buildingId;
      this.portalBadgesGroup.add(badge);

      this.portalsGroup.add(pGroup);
      this._portalHitMeshes.push(hitMesh, badge);
      this._portals.set(portal.buildingId, {
        spec: portal,
        group: pGroup,
        leftPivot,
        rightPivot,
        idleBacking,
        angle: 0,
        badge
      });
    }

    // Crisp bronze portal casings framing McNair's two interior Atrium <-> Concourse openings (Z = 13.22)
    for (const [px, pw] of [[-10.5, 3.1], [2.5, 2.7]]) {
      const cGroup = new THREE.Group();
      const jL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.55, 0.85), this._matDoorBronze);
      jL.position.set(px - pw * 0.5, 0.85 + 1.275, 13.22);
      const jR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.55, 0.85), this._matDoorBronze);
      jR.position.set(px + pw * 0.5, 0.85 + 1.275, 13.22);
      const hdr = new THREE.Mesh(new THREE.BoxGeometry(pw + 0.24, 0.24, 0.88), this._matDoorBronze);
      hdr.position.set(px, 0.85 + 2.55, 13.22);
      cGroup.add(jL, jR, hdr);
      this.portalsGroup.add(cGroup);
    }
  }

  _createTransomTexture(title) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#002855';
    ctx.fillRect(0, 0, 512, 64);
    ctx.fillStyle = '#FDB927';
    ctx.fillRect(0, 56, 512, 8);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 30px Outfit, Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${title}  ·  ENTRY`, 256, 30);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _createPortalBadgeSprite(text) {
    const canvas = document.createElement('canvas');
    canvas.width = 360;
    canvas.height = 76;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'rgba(0, 38, 78, 0.92)';
    this._roundRect(ctx, 4, 4, 352, 68, 34);
    ctx.fill();
    ctx.strokeStyle = '#FDB927';
    ctx.lineWidth = 4;
    this._roundRect(ctx, 4, 4, 352, 68, 34);
    ctx.stroke();

    // Door icon pill
    ctx.fillStyle = '#FDB927';
    this._roundRect(ctx, 18, 18, 38, 40, 8);
    ctx.fill();
    ctx.fillStyle = '#071426';
    ctx.fillRect(28, 24, 18, 28);
    ctx.fillStyle = '#FDB927';
    ctx.beginPath();
    ctx.arc(41, 38, 2.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 22px Outfit, Inter, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 70, 39);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: true });
    const spr = new THREE.Sprite(mat);
    spr.scale.set(3.4, 0.72, 1);
    spr.renderOrder = 22;
    return spr;
  }

  _updatePortalsAndProximity(dt, elapsed) {
    const camPos = this.studio.perspCam.position;
    let nearestBldg = null;
    let nearestDist = Infinity;

    for (const [bId, p] of this._portals.entries()) {
      const s = p.spec;
      const dist = Math.hypot(camPos.x - s.doorX, camPos.z - s.doorZ);
      if (dist < nearestDist) {
        nearestDist = dist;
        nearestBldg = bId;
      }

      // Gently bob exterior Walk-In badge when outdoors
      if (p.badge) {
        const showBadge = this.studio.mode === 'perspective' && !(this.activeBuilding === bId && this.isWalkingInside);
        p.badge.visible = showBadge;
        p.badge.position.y = s.floorY + s.height + 1.02 + Math.sin(elapsed * 2.1 + s.doorX) * 0.08;
      }

      // Auto-swing double glass doors smoothly open when approaching from outside OR inside!
      const shouldOpen = (dist < 4.6 && camPos.y < 5.5) || this._forcedDoorOpen === bId;
      const targetAngle = shouldOpen ? 1.56 : 0.0; // ~90 deg open!
      p.angle += (targetAngle - p.angle) * Math.min(1, dt * 6.5);

      // Swing doors cleanly outward/inward in the travel direction
      const swingDir = s.facingZ;
      p.leftPivot.rotation.y = -swingDir * p.angle;
      p.rightPivot.rotation.y = swingDir * p.angle;
    }

    // Seamless Zero-Click Walk-Through Detection (triggers cleanly ONLY when actually walking up to a door in Walk mode!)
    if (this.studio.mode === 'perspective' && this.studio.walkMode && camPos.y < 5.0) {
      if (!this.activeBuilding && nearestBldg && nearestDist < 5.8) {
        // Pre-mount Floor 1 in Enclosed (Doors) mode right behind the opening glass doors as you walk up!
        this._autoEnteredBuilding = nearestBldg;
        this.activeBuilding = nearestBldg;
        this.activeFloor = 1;
        this.shellMode = 'enclosed';
        this.isWalkingInside = true;
        this._ensureFloorBuilt(nearestBldg, 1);
        this._syncVisibilityAndShells();
        const fl = this._getActiveFloorSpec();
        if (fl) this.selectedRoomId = EXTERIOR_PORTALS[nearestBldg].entryRoomId;
        this._emitChange();
      } else if (this.activeBuilding && this.shellMode === 'enclosed' && this.activeFloor === 1) {
        // Check whether user walked back outside into Inspiration Courtyard!
        const fp = BUILDING_SPECS[this.activeBuilding].footprint;
        const pSpec = EXTERIOR_PORTALS[this.activeBuilding];
        const insideFootprint = (
          camPos.x >= fp.x0 - 0.8 && camPos.x <= fp.x1 + 0.8 &&
          camPos.z >= fp.z0 - 0.8 && camPos.z <= fp.z1 + 0.8
        );
        const doorDist = Math.hypot(camPos.x - pSpec.doorX, camPos.z - pSpec.doorZ);
        if (!insideFootprint && doorDist > 8.5 && !this._forcedDoorOpen) {
          this._autoEnteredBuilding = null;
          this.exitInterior({ flyHero: false, keepWalk: true });
        } else if (insideFootprint) {
          this.isWalkingInside = true;
        }
      }
    }
  }

  walkThroughExteriorDoor(buildingId) {
    const portal = EXTERIOR_PORTALS[buildingId];
    const spec = BUILDING_SPECS[buildingId];
    if (!portal || !spec) return;

    this._forcedDoorOpen = buildingId;
    this._autoEnteredBuilding = null;
    this.activeBuilding = buildingId;
    this.activeFloor = 1;
    this.shellMode = 'enclosed';
    this.isWalkingInside = true;
    this.selectedAssetId = null;
    this.selectedRoomId = portal.entryRoomId;

    this._ensureFloorBuilt(buildingId, 1);
    this._syncVisibilityAndShells();
    this._updateSelectionHighlight();

    const floorSpec = this._getActiveFloorSpec();
    this.studio.setWalkMode(true, { skipFly: true, floorY: floorSpec?.y ?? 0.85 });

    // Smooth 2-stage architectural entry: walk up to exterior doors -> swing doors wide open -> glide straight inside!
    this.studio.flyWaypoints([
      {
        pos: portal.approachPos,
        target: portal.approachTarget,
        durationMs: 750
      },
      {
        pos: portal.insidePos,
        target: portal.insideTarget,
        durationMs: 950,
        onArrive: () => {
          this._forcedDoorOpen = null;
        }
      }
    ]);

    this.showToast(`Walking through ${spec.name} Courtyard Doors — use W/A/S/D to explore or walk right back outside!`);
    this._emitChange();
  }

  _bindCanvasPicking() {
    const canvas = this.studio.canvas;
    canvas.addEventListener('pointerdown', (e) => {
      this._pointerDown = [e.clientX, e.clientY];
    });
    canvas.addEventListener('pointerup', (e) => {
      if (e.button !== 0) return;
      if (this.isExternalToolActive?.()) return;
      const dist = Math.hypot(e.clientX - this._pointerDown[0], e.clientY - this._pointerDown[1]);
      if (dist > 5) return;

      const rect = canvas.getBoundingClientRect();
      this._pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this._pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this._raycaster.setFromCamera(this._pointer, this.studio.activeCamera);

      // Priority 0: Clicking an Exterior Walk-Through Courtyard Door / Badge from outside!
      if (this._portalHitMeshes.length > 0 && !(this.activeBuilding && this.isWalkingInside)) {
        const doorHits = this._raycaster.intersectObjects(this._portalHitMeshes, false);
        if (doorHits.length > 0) {
          const bId = doorHits[0].object.userData.portalBuildingId;
          if (bId) {
            this.walkThroughExteriorDoor(bId);
            return;
          }
        }
      }

      if (!this.activeBuilding) return;
      const entry = this._builtFloors.get(`${this.activeBuilding}_${this.activeFloor}`);
      if (!entry) return;

      // Priority 1: Facilities asset pin
      if (this.showAssets && entry.pinMeshes.length > 0) {
        const pinHits = this._raycaster.intersectObjects(entry.pinMeshes, false);
        if (pinHits.length > 0) {
          const asset = pinHits[0].object.userData.assetData;
          if (asset) {
            this.selectAsset(asset.id);
            return;
          }
        }
      }

      // Priority 2: Room floor slab
      if (entry.roomMeshes.length > 0) {
        const roomHits = this._raycaster.intersectObjects(entry.roomMeshes, false);
        if (roomHits.length > 0) {
          const room = roomHits[0].object.userData.roomData;
          if (room) {
            this.selectRoom(room.id);
          }
        }
      }
    });
  }

  // ── Public Controls ──

  enterBuilding(buildingId, floorLevel = 1, { mode = 'cutaway', walk = false } = {}) {
    const spec = BUILDING_SPECS[buildingId];
    if (!spec) return;

    this.activeBuilding = buildingId;
    this.activeFloor = floorLevel;
    this.shellMode = mode;
    this.isWalkingInside = Boolean(walk);
    this.selectedAssetId = null;

    this._ensureFloorBuilt(buildingId, floorLevel);
    this._syncVisibilityAndShells();

    const floorSpec = this._getActiveFloorSpec();
    if (floorSpec) {
      const firstRoom = floorSpec.rooms[0];
      if (!this.selectedRoomId || !floorSpec.rooms.some((r) => r.id === this.selectedRoomId)) {
        this.selectedRoomId = firstRoom?.id || null;
      }
      this._updateSelectionHighlight();

      if (walk) {
        const we = spec.walkEntry[floorLevel] || spec.walkEntry[1];
        this.studio.setWalkMode(true, { skipFly: true, floorY: floorSpec.y });
        this.studio.flyToPosition(we.pos, we.target, 750);
        this.showToast(`Walking inside ${spec.name} (${floorSpec.shortLabel}) — W/A/S/D to move, drag to look`);
      } else {
        this.studio.setWalkMode(false, { skipFly: true, floorY: 0.25 });
        const cam = spec.dollhouseCam[floorLevel] || spec.dollhouseCam[1];
        this.studio.flyToPosition(cam.pos, cam.target, 850);
        this.showToast(`${spec.name} ${floorSpec.shortLabel} Cutaway active — click any room or asset pin`);
      }
    }

    this._emitChange();
  }

  setFloor(floorLevel) {
    if (!this.activeBuilding) return;
    this.enterBuilding(this.activeBuilding, floorLevel, {
      mode: this.shellMode,
      walk: this.isWalkingInside
    });
  }

  setShellMode(mode) {
    if (!['enclosed', 'cutaway', 'xray'].includes(mode)) return;
    this.shellMode = mode;
    if (this.activeBuilding) {
      this._syncVisibilityAndShells();
      this._emitChange();
    }
  }

  setSpaceColorMode(enabled) {
    this.spaceColorMode = Boolean(enabled);
    for (const entry of this._builtFloors.values()) {
      for (const slab of entry.floorSlabs) {
        const room = slab.userData.roomData;
        const st = SPACE_TYPES[room.type] || SPACE_TYPES.commons;
        if (this.spaceColorMode) {
          slab.material.color.setHex(st.hex);
          slab.material.roughness = 0.62;
        } else {
          slab.material.color.setHex(st.floorHex);
          slab.material.roughness = st.rough;
        }
        slab.material.needsUpdate = true;
      }
    }
    this._emitChange();
  }

  setLabelsVisible(visible) {
    this.showLabels = Boolean(visible);
    this.labelsGroup.visible = Boolean(this.activeBuilding) && this.showLabels;
    this._emitChange();
  }

  setAssetsVisible(visible) {
    this.showAssets = Boolean(visible);
    this.assetsPinGroup.visible = Boolean(this.activeBuilding) && this.showAssets;
    this._emitChange();
  }

  walkInsideRoom(roomId) {
    if (!this.activeBuilding) return;
    const floorSpec = this._getActiveFloorSpec();
    if (!floorSpec) return;
    const room = floorSpec.rooms.find((r) => r.id === roomId) || floorSpec.rooms[0];
    if (!room) return;

    this.selectedRoomId = room.id;
    this.selectedAssetId = null;
    this.isWalkingInside = true;
    // Switch to Enclosed (Doors + Acoustic Lit Ceiling) when walking inside Floor 1/2 so there is a real roof above!
    if (this.shellMode !== 'enclosed') {
      this.shellMode = 'enclosed';
      this._syncVisibilityAndShells();
    }
    this._updateSelectionHighlight();

    const [x0, z0, x1, z1] = room.bounds;
    const cx = (x0 + x1) * 0.5;
    const cz = (z0 + z1) * 0.5;
    const eyeY = floorSpec.y + 1.68;
    const dx = Math.abs(x1 - x0);
    const dz = Math.abs(z1 - z0);
    // Frame diagonally from an inside corner across desks/furniture toward the opposite corner & courtyard glazing!
    const padX = Math.min(1.4, dx * 0.20);
    const padZ = Math.min(1.2, dz * 0.22);
    const camX = x0 + padX;
    const camZ = this.activeBuilding === 'monroe' ? (z0 + padZ) : (z1 - padZ);
    const lookX = x1 - padX * 0.8;
    const lookZ = this.activeBuilding === 'monroe' ? (z1 - padZ * 0.4) : (z0 + padZ * 0.4);

    this.studio.setWalkMode(true, { skipFly: true, floorY: floorSpec.y });
    this.studio.flyToPosition([camX, eyeY, camZ], [lookX, eyeY - 0.28, lookZ], 700);
    this.showToast(`Inside ${room.id} · ${room.name} (${room.areaFt2.toLocaleString()} ft²) — WASD to walk`);
    this._emitChange();
  }

  zoomDollhouse() {
    if (!this.activeBuilding) return;
    const spec = BUILDING_SPECS[this.activeBuilding];
    const cam = spec?.dollhouseCam[this.activeFloor];
    this.isWalkingInside = false;
    if (this.shellMode === 'enclosed') {
      this.shellMode = 'cutaway';
      this._syncVisibilityAndShells();
    }
    this.studio.setWalkMode(false, { skipFly: true, floorY: 0.25 });
    if (cam) this.studio.flyToPosition(cam.pos, cam.target, 750);
    this._emitChange();
  }

  selectRoom(roomId, { flyTo = false } = {}) {
    if (!this.activeBuilding) return;
    this.selectedRoomId = roomId;
    this.selectedAssetId = null;
    this._updateSelectionHighlight();
    if (flyTo) {
      const room = this.getSelectedRoom();
      const floorSpec = this._getActiveFloorSpec();
      if (room && floorSpec) {
        const [x0, z0, x1, z1] = room.bounds;
        const cx = (x0 + x1) * 0.5;
        const cz = (z0 + z1) * 0.5;
        const zOff = this.activeBuilding === 'monroe' ? 11.5 : -11.5;
        this.isWalkingInside = false;
        this.studio.setWalkMode(false, { skipFly: true, floorY: 0.25 });
        this.studio.flyToPosition([cx, floorSpec.y + 12.5, cz + zOff], [cx, floorSpec.y + 0.8, cz], 650);
      }
    }
    this._emitChange();
    this.onSelect?.({ kind: 'room', data: this.getSelectedRoom() });
  }

  selectAsset(assetId) {
    if (!this.activeBuilding) return;
    const floorSpec = this._getActiveFloorSpec();
    const asset = floorSpec?.assets.find((a) => a.id === assetId);
    if (!asset) return;
    this.selectedAssetId = asset.id;
    this.selectedRoomId = asset.roomId;
    this._updateSelectionHighlight();
    this._emitChange();
    this.onSelect?.({ kind: 'asset', data: asset, room: this.getSelectedRoom() });
  }

  exitInterior({ flyHero = false, keepWalk = false } = {}) {
    if (!this.activeBuilding) return;
    this.activeBuilding = null;
    this._autoEnteredBuilding = null;
    this._forcedDoorOpen = null;
    this.isWalkingInside = false;
    this.selectedRoomId = null;
    this.selectedAssetId = null;
    this._restoreAllShells();
    this.rootGroup.visible = false;
    this.labelsGroup.visible = false;
    this.assetsPinGroup.visible = false;
    this._interiorLights.visible = false;
    this._clearHighlight();
    if (!keepWalk) {
      this.studio.setWalkMode(false, { skipFly: true, floorY: 0.25 });
    } else {
      this.studio.walkFloorY = 0.25;
    }
    if (flyHero) this.studio.flyToPreset('hero', 850);
    this._emitChange();
  }

  // ── Data & Summary Getters ──

  _getActiveFloorSpec() {
    if (!this.activeBuilding) return null;
    const b = BUILDING_SPECS[this.activeBuilding];
    return b?.floors.find((f) => f.level === this.activeFloor) || null;
  }

  getSelectedRoom() {
    const f = this._getActiveFloorSpec();
    return f?.rooms.find((r) => r.id === this.selectedRoomId) || null;
  }

  getSelectedAsset() {
    const f = this._getActiveFloorSpec();
    return f?.assets.find((a) => a.id === this.selectedAssetId) || null;
  }

  getSummary() {
    const out = {
      activeBuilding: this.activeBuilding,
      activeFloor: this.activeFloor,
      shellMode: this.shellMode,
      isWalkingInside: this.isWalkingInside,
      spaceColorMode: this.spaceColorMode,
      showLabels: this.showLabels,
      showAssets: this.showAssets,
      buildings: {}
    };
    for (const [bId, b] of Object.entries(BUILDING_SPECS)) {
      let totalFt2 = 0;
      let totalSeats = 0;
      let roomCount = 0;
      let assetCount = 0;
      for (const fl of b.floors) {
        assetCount += fl.assets.length;
        for (const r of fl.rooms) {
          this._ensureRoomMetrics(r);
          totalFt2 += r.areaFt2;
          totalSeats += r.seats || 0;
          roomCount++;
        }
      }
      out.buildings[bId] = { name: b.name, totalFt2, totalSeats, roomCount, assetCount, floors: b.floors.length };
    }
    return out;
  }

  exportSpaceAllocationCSV() {
    const rows = [
      ['Building', 'Floor', 'Room ID', 'Room Name', 'FICM Space Type', 'Department', 'Area (ft2)', 'Area (m2)', 'Seats', 'Mockup Temp (F)', 'Mockup CO2 (ppm)', 'Mockup EUI (kBtu/ft2)', 'HVAC / Status', 'Data Provenance']
    ];
    for (const b of Object.values(BUILDING_SPECS)) {
      for (const fl of b.floors) {
        for (const r of fl.rooms) {
          this._ensureRoomMetrics(r);
          const st = SPACE_TYPES[r.type] || SPACE_TYPES.commons;
          rows.push([
            b.name,
            `Floor ${fl.level}`,
            r.id,
            r.name,
            st.label,
            r.dept,
            r.areaFt2,
            r.areaM2.toFixed(1),
            r.seats || 0,
            r.telemetry.tempF,
            r.telemetry.co2,
            r.telemetry.eui,
            r.telemetry.hvac,
            'Concept Mockup - Ready for LiDAR/BIM Swap'
          ]);
        }
      }
    }
    const csv = rows.map((row) => row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'aggie-vision-monroe-mcnair-space-allocation.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    this.showToast('Exported Monroe & McNair Space Allocation CSV');
  }

  // ── Exterior Shell Per-Building Clipping & X-Ray ──

  _restoreAllShells() {
    for (const [mesh, saved] of this._shellSaved.entries()) {
      mesh.material = saved.material;
      mesh.visible = saved.visible;
    }
    this._shellSaved.clear();
    this.assets.setInteriorApronCutout?.(null);
  }

  _syncVisibilityAndShells() {
    this._restoreAllShells();

    const activeKey = `${this.activeBuilding}_${this.activeFloor}`;
    const showCeiling = this.shellMode === 'enclosed';
    for (const [k, entry] of this._builtFloors.entries()) {
      const show = (k === activeKey);
      entry.group.visible = show;
      if (entry.ceilingGroup) entry.ceilingGroup.visible = show && showCeiling;
      entry.labels.visible = show && !showCeiling; // Hide overhead floating labels while walking under acoustic ceiling!
      entry.pins.visible = show;
    }

    this.rootGroup.visible = Boolean(this.activeBuilding);
    this.labelsGroup.visible = Boolean(this.activeBuilding) && this.showLabels && !showCeiling;
    this.assetsPinGroup.visible = Boolean(this.activeBuilding) && this.showAssets;

    // Show subtle warm lobby backing behind closed doors ONLY when that building's real Floor 1 is unloaded
    for (const [bId, p] of this._portals.entries()) {
      if (p.idleBacking) p.idleBacking.visible = (this.activeBuilding !== bId);
    }

    if (!this.activeBuilding) {
      this._interiorLights.visible = false;
      return;
    }

    const spec = BUILDING_SPECS[this.activeBuilding];
    const floorSpec = this._getActiveFloorSpec();
    if (!spec || !floorSpec) return;

    // Position warm interior bounce lights inside active building floor
    const fp = spec.footprint;
    const cx = (fp.x0 + fp.x1) * 0.5;
    const cz = (fp.z0 + fp.z1) * 0.5;
    const lightY = floorSpec.y + (showCeiling ? floorSpec.wallH - 0.35 : 3.4);
    this._bounceA.position.set(cx - 7.5, lightY, cz);
    this._bounceB.position.set(cx + 7.5, lightY, cz);
    this._interiorLights.visible = true;

    const cutPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), floorSpec.cutY);
    const shellSet = new Set(spec.shellIds);
    const hideInF1 = new Set(this.activeFloor === 1 && this.shellMode !== 'enclosed' ? (spec.hideShellInCutawayIds || []) : []);

    for (const mesh of (this.assets.contextMeshes || [])) {
      const bId = mesh.userData.buildingInfo?.id;
      if (!bId || !shellSet.has(bId)) continue;

      this._shellSaved.set(mesh, { material: mesh.material, visible: mesh.visible });

      // Hide McNair's simple 1-story awning shell box ONLY in Dollhouse Cutaway (keep intact in Enclosed Walk-Through!)
      if (hideInF1.has(bId)) {
        mesh.visible = false;
        continue;
      }

      const rawName = (mesh.name || '').toLowerCase();
      const isGlazing = rawName.includes('glazing') || rawName.includes('glass');
      const isRoof = rawName.includes('roof');
      const cutoutSpec = (bId === 'bldg_00') ? EXTERIOR_PORTALS.monroe : ((bId === 'bldg_05' || bId === 'bldg_08') ? EXTERIOR_PORTALS.mcnair : null);

      const cloneWithDoorCutout = (tagSuffix) => {
        const cloned = mesh.material.clone();
        if (cutoutSpec) {
          this._applyDoorCutoutShaderToMaterial(cloned, cutoutSpec.cutouts, `${cutoutSpec.buildingId}-${tagSuffix}`);
        }
        return cloned;
      };

      if (this.shellMode === 'enclosed') {
        // Keep full exterior walls & roof 100% intact (doorways are permanently cut via shader!)
        // and make courtyard window glass transparent so indoor walkers see Inspiration Courtyard outside!
        if (isGlazing) {
          const cloned = cloneWithDoorCutout('enc-glass');
          cloned.transparent = true;
          cloned.opacity = 0.20;
          cloned.depthWrite = false;
          cloned.needsUpdate = true;
          mesh.material = cloned;
        }
      } else if (this.shellMode === 'cutaway') {
        if (isRoof) {
          mesh.visible = false;
          continue;
        }
        const cloned = cloneWithDoorCutout('cut');
        cloned.clippingPlanes = [cutPlane];
        cloned.clipShadows = true;
        if (isGlazing) {
          cloned.transparent = true;
          cloned.opacity = 0.22;
          cloned.depthWrite = false;
        }
        cloned.needsUpdate = true;
        mesh.material = cloned;
      } else {
        // X-Ray Architectural Glass Mode — ghost entire exterior shell to show interior inside full silhouette
        const cloned = cloneWithDoorCutout('xray');
        cloned.transparent = true;
        cloned.opacity = isRoof ? 0.08 : (isGlazing ? 0.14 : 0.18);
        cloned.depthWrite = false;
        cloned.needsUpdate = true;
        mesh.material = cloned;
      }
    }
  }

  // ── Procedural Architectural Interior Builder ──

  _ensureRoomMetrics(room) {
    if (Number.isFinite(room.areaFt2)) return;
    const [x0, z0, x1, z1] = room.bounds;
    room.areaM2 = Math.abs(x1 - x0) * Math.abs(z1 - z0);
    room.areaFt2 = Math.round(room.areaM2 * M2_TO_FT2);
  }

  _ensureFloorBuilt(buildingId, floorLevel) {
    const key = `${buildingId}_${floorLevel}`;
    if (this._builtFloors.has(key)) return this._builtFloors.get(key);

    const spec = BUILDING_SPECS[buildingId];
    const floorSpec = spec.floors.find((f) => f.level === floorLevel);
    if (!floorSpec) return null;

    const group = new THREE.Group();
    group.name = `Interior_${key}`;
    const labels = new THREE.Group();
    labels.name = `Labels_${key}`;
    const pins = new THREE.Group();
    pins.name = `Pins_${key}`;

    const roomMeshes = [];
    const floorSlabs = [];
    const pinMeshes = [];

    const y = floorSpec.y;
    const wallH = floorSpec.wallH;

    // 1. Structural Base Floor Slab beneath the floor plate
    const fp = spec.footprint;
    const minZ = buildingId === 'mcnair' && floorLevel === 2 ? 13.55 : fp.z0;
    const plateW = fp.x1 - fp.x0 + 0.35;
    const plateD = fp.z1 - minZ + 0.35;
    const plateMesh = new THREE.Mesh(
      new THREE.BoxGeometry(plateW, 0.18, plateD),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85, metalness: 0.08 })
    );
    plateMesh.position.set((fp.x0 + fp.x1) * 0.5, y - 0.10, (minZ + fp.z1) * 0.5);
    plateMesh.receiveShadow = true;
    group.add(plateMesh);

    // 1B. Enclosed Acoustic Ceiling Slab + Glowing Linear LED Troffers (visible ONLY in Enclosed Walk-Through mode!)
    const ceilingGroup = new THREE.Group();
    ceilingGroup.visible = false;
    const ceilSlab = new THREE.Mesh(
      new THREE.BoxGeometry(plateW - 0.15, 0.12, plateD - 0.15),
      this._matCeiling
    );
    ceilSlab.position.set((fp.x0 + fp.x1) * 0.5, y + wallH + 0.08, (minZ + fp.z1) * 0.5);
    ceilingGroup.add(ceilSlab);
    // Warm architectural recessed LED light bars inside every room
    for (const room of floorSpec.rooms) {
      const [rx0, rz0, rx1, rz1] = room.bounds;
      const rcx = (rx0 + rx1) * 0.5;
      const rcz = (rz0 + rz1) * 0.5;
      const rw = rx1 - rx0;
      const rd = rz1 - rz0;
      const barLen = Math.max(1.2, Math.min(4.2, (rw >= rd ? rw : rd) * 0.55));
      const barGeo = rw >= rd
        ? new THREE.BoxGeometry(barLen, 0.04, 0.28)
        : new THREE.BoxGeometry(0.28, 0.04, barLen);
      const led = new THREE.Mesh(barGeo, this._matLedLight);
      led.position.set(rcx, y + wallH + 0.01, rcz);
      ceilingGroup.add(led);
    }
    group.add(ceilingGroup);

    // 2. Rooms: Floor finishes, partitioned walls with real door openings, glazing & custom furniture
    for (const room of floorSpec.rooms) {
      this._ensureRoomMetrics(room);
      const [x0, z0, x1, z1] = room.bounds;
      const rw = x1 - x0;
      const rd = z1 - z0;
      const cx = (x0 + x1) * 0.5;
      const cz = (z0 + z1) * 0.5;
      const st = SPACE_TYPES[room.type] || SPACE_TYPES.commons;

      // Clickable room floor slab
      const floorMat = new THREE.MeshStandardMaterial({
        color: this.spaceColorMode ? st.hex : st.floorHex,
        roughness: this.spaceColorMode ? 0.62 : st.rough,
        metalness: 0.04,
        envMapIntensity: 0.38
      });
      const slab = new THREE.Mesh(new THREE.BoxGeometry(rw - 0.08, 0.05, rd - 0.08), floorMat);
      slab.position.set(cx, y + 0.025, cz);
      slab.receiveShadow = true;
      slab.userData.roomData = room;
      group.add(slab);
      roomMeshes.push(slab);
      floorSlabs.push(slab);

      // Subtle architectural perimeter groove line
      const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(rw - 0.10, 0.06, rd - 0.10));
      const edgeLine = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: 0x64748b, transparent: true, opacity: 0.35 }));
      edgeLine.position.set(cx, y + 0.03, cz);
      group.add(edgeLine);

      // Partition walls with cut doorway openings and storefront glass
      this._buildRoomWalls(group, room, y, wallH);

      // Bespoke interior furniture & architectural fixtures
      this._furnishRoom(group, room, y);

      // Floating Room Number + ft² Sprite Label
      const sprite = this._createRoomLabelSprite(room, st);
      sprite.position.set(cx, y + wallH + 0.52, cz);
      labels.add(sprite);
    }

    // 3. Clickable Facilities Asset Telemetry Pins
    for (const asset of floorSpec.assets) {
      const cat = ASSET_CATEGORIES[asset.cat] || ASSET_CATEGORIES.iot;
      const pinObj = this._createAssetPin(asset, cat);
      pins.add(pinObj.group);
      pinMeshes.push(pinObj.hitMesh);
    }

    this.rootGroup.add(group);
    this.labelsGroup.add(labels);
    this.assetsPinGroup.add(pins);

    const entry = { group, ceilingGroup, labels, pins, roomMeshes, floorSlabs, pinMeshes };
    this._builtFloors.set(key, entry);
    return entry;
  }

  _buildRoomWalls(group, room, y, wallH) {
    const [x0, z0, x1, z1] = room.bounds;
    const t = 0.14;
    const doors = room.doors || [];
    const glassSet = new Set(room.glassSides || []);

    const addSegmentedWall = (side, start, end, fixedCoord, isHorizontal) => {
      const sideDoors = doors
        .filter((d) => d.side === side)
        .map((d) => ({ a: d.pos - d.w * 0.5, b: d.pos + d.w * 0.5 }))
        .sort((u, v) => u.a - v.a);

      const isGlass = glassSet.has(side);
      let cursor = start;
      const segments = [];
      for (const d of sideDoors) {
        if (d.a > cursor + 0.15) segments.push({ a: cursor, b: Math.min(end, d.a), door: false });
        segments.push({ a: Math.max(start, d.a), b: Math.min(end, d.b), door: true });
        cursor = Math.max(cursor, d.b);
      }
      if (cursor < end - 0.15) segments.push({ a: cursor, b: end, door: false });

      for (const seg of segments) {
        const len = seg.b - seg.a;
        if (len < 0.08) continue;
        const mid = (seg.a + seg.b) * 0.5;

        if (seg.door) {
          // Crisp dark-bronze architectural door jambs + lintel header (open walkable doorway!)
          const lintelH = Math.max(0.28, wallH - 2.25);
          const lintelGeo = isHorizontal
            ? new THREE.BoxGeometry(len, lintelH, t)
            : new THREE.BoxGeometry(t, lintelH, len);
          const lintel = new THREE.Mesh(lintelGeo, this._matWallTrim);
          lintel.position.set(isHorizontal ? mid : fixedCoord, y + wallH - lintelH * 0.5, isHorizontal ? fixedCoord : mid);
          group.add(lintel);
          // Door jamb posts
          for (const endPos of [seg.a + 0.04, seg.b - 0.04]) {
            const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.25, 0.16), this._matWallTrim);
            jamb.position.set(isHorizontal ? endPos : fixedCoord, y + 1.125, isHorizontal ? fixedCoord : endPos);
            group.add(jamb);
          }
          continue;
        }

        if (isGlass) {
          // Architectural storefront glass partition (low knee wall + glass + top aluminum rail)
          const kneeH = 0.72;
          const kneeGeo = isHorizontal
            ? new THREE.BoxGeometry(len, kneeH, t)
            : new THREE.BoxGeometry(t, kneeH, len);
          const knee = new THREE.Mesh(kneeGeo, this._matWall);
          knee.position.set(isHorizontal ? mid : fixedCoord, y + kneeH * 0.5, isHorizontal ? fixedCoord : mid);
          knee.castShadow = true;
          knee.receiveShadow = true;
          group.add(knee);

          const glassH = wallH - kneeH - 0.12;
          const glassGeo = isHorizontal
            ? new THREE.BoxGeometry(len, glassH, 0.04)
            : new THREE.BoxGeometry(0.04, glassH, len);
          const glass = new THREE.Mesh(glassGeo, this._matGlass);
          glass.position.set(isHorizontal ? mid : fixedCoord, y + kneeH + glassH * 0.5, isHorizontal ? fixedCoord : mid);
          group.add(glass);

          const railGeo = isHorizontal
            ? new THREE.BoxGeometry(len, 0.10, t)
            : new THREE.BoxGeometry(t, 0.10, len);
          const rail = new THREE.Mesh(railGeo, this._matWallTrim);
          rail.position.set(isHorizontal ? mid : fixedCoord, y + wallH - 0.05, isHorizontal ? fixedCoord : mid);
          group.add(rail);
        } else {
          // Solid gypsum architectural partition with crisp dark coping cap for clean dollhouse cut reading
          const wGeo = isHorizontal
            ? new THREE.BoxGeometry(len, wallH, t)
            : new THREE.BoxGeometry(t, wallH, len);
          const wall = new THREE.Mesh(wGeo, this._matWall);
          wall.position.set(isHorizontal ? mid : fixedCoord, y + wallH * 0.5, isHorizontal ? fixedCoord : mid);
          wall.castShadow = true;
          wall.receiveShadow = true;
          group.add(wall);

          const capGeo = isHorizontal
            ? new THREE.BoxGeometry(len, 0.06, t + 0.02)
            : new THREE.BoxGeometry(t + 0.02, 0.06, len);
          const cap = new THREE.Mesh(capGeo, this._matWallTrim);
          cap.position.set(isHorizontal ? mid : fixedCoord, y + wallH + 0.03, isHorizontal ? fixedCoord : mid);
          group.add(cap);
        }
      }
    };

    // Corridors rely on neighboring room walls on N/S so only build outer ends; other rooms build all 4 sides cleanly
    if (room.type === 'circulation') {
      addSegmentedWall('W', z0, z1, x0 + t * 0.5, false);
      addSegmentedWall('E', z0, z1, x1 - t * 0.5, false);
      return;
    }

    addSegmentedWall('N', x0, x1, z0 + t * 0.5, true);
    addSegmentedWall('S', x0, x1, z1 - t * 0.5, true);
    addSegmentedWall('W', z0, z1, x0 + t * 0.5, false);
    addSegmentedWall('E', z0, z1, x1 - t * 0.5, false);
  }

  _furnishRoom(group, room, y) {
    const [x0, z0, x1, z1] = room.bounds;
    const cx = (x0 + x1) * 0.5;
    const cz = (z0 + z1) * 0.5;
    const w = x1 - x0;
    const d = z1 - z0;

    const addBox = (bx, by, bz, sx, sy, sz, mat) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
      m.position.set(bx, y + by, bz);
      m.castShadow = true;
      m.receiveShadow = true;
      group.add(m);
      return m;
    };

    if (room.furnish === 'atrium_monroe' || room.furnish === 'atrium_mcnair') {
      // Aggie Blue & Gold Terrazzo Floor Medallion + Reception Kiosk + Lounge Seating
      const med = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.55, 0.03, 28), this._matAggieAccent);
      med.position.set(cx, y + 0.06, cz);
      group.add(med);
      const ring = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.38, 28), this._matAggieGold);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(cx, y + 0.08, cz);
      group.add(ring);

      // Architectural reception desk
      const rx = room.furnish === 'atrium_mcnair' ? cx + 4.5 : cx + 2.2;
      addBox(rx, 0.52, cz, 2.4, 1.04, 0.72, this._matWood);
      addBox(rx, 1.06, cz, 2.5, 0.06, 0.80, this._matDeskTop);
      // Digital wayfinding kiosk screen
      addBox(rx - 3.6, 1.15, cz, 0.14, 1.75, 0.95, this._matWallTrim);
      addBox(rx - 3.52, 1.25, cz, 0.04, 1.15, 0.78, this._matScreen);
      // Lounge benches
      addBox(cx - 2.4, 0.25, cz + 0.9, 2.2, 0.44, 0.68, this._matDarkChair);
      if (room.furnish === 'atrium_mcnair') {
        // McNair Engineering Showcase Display Pedestal + Extra Atrium Lounge Tables
        addBox(cx - 6.5, 0.52, cz, 1.4, 1.04, 1.4, this._matAggieAccent);
        addBox(cx - 6.5, 1.45, cz, 1.2, 0.85, 1.2, this._matGlass);
        for (const tx of [-1.2, 2.0]) {
          addBox(cx + tx, 0.38, cz - 1.1, 1.3, 0.72, 0.75, this._matWood);
        }
      }
      return;
    }

    if (room.furnish === 'studio_drafting') {
      // Studio drafting / design islands with warm timber tops & stools + critique display wall
      const cols = Math.max(2, Math.min(4, Math.floor((w - 2.2) / 3.2)));
      const rows = Math.max(1, Math.min(3, Math.floor((d - 1.4) / 2.2)));
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const tx = x0 + 1.8 + (cols === 1 ? (w - 3.6) * 0.5 : (c / (cols - 1)) * (w - 3.6));
          const tz = z0 + 1.4 + (rows === 1 ? (d - 2.8) * 0.5 : (r / (rows - 1)) * (d - 2.8));
          addBox(tx, 0.76, tz, 2.1, 0.07, 1.05, this._matDeskTop);
          addBox(tx - 0.88, 0.37, tz, 0.08, 0.74, 0.92, this._matWallTrim);
          addBox(tx + 0.88, 0.37, tz, 0.08, 0.74, 0.92, this._matWallTrim);
          // Drafting stools on both sides
          for (const sx of [-0.55, 0.55]) {
            for (const sz of [-0.72, 0.72]) {
              addBox(tx + sx, 0.28, tz + sz, 0.36, 0.46, 0.36, this._matDarkChair);
            }
          }
        }
      }
      // Wall pin-up / critique projection board
      addBox(x0 + 0.24, 1.45, cz, 0.08, 1.35, Math.min(3.4, d - 1.2), this._matScreen);
      return;
    }

    if (room.furnish === 'iot_lab' || room.furnish === 'robotics_lab') {
      // Technical engineering lab benches + dual monitors + robotics safety frame
      const cols = Math.max(2, Math.min(3, Math.floor((w - 2.0) / 3.4)));
      const rows = Math.max(1, Math.min(2, Math.floor((d - 1.5) / 2.5)));
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const tx = x0 + 1.9 + (cols === 1 ? 0 : (c / (cols - 1)) * (w - 3.8));
          const tz = z0 + 1.5 + (rows === 1 ? (d - 3.0) * 0.5 : (r / (rows - 1)) * (d - 3.0));
          addBox(tx, 0.80, tz, 2.3, 0.08, 0.95, this._matSteel);
          addBox(tx - 0.95, 0.40, tz, 0.10, 0.80, 0.85, this._matWallTrim);
          addBox(tx + 0.95, 0.40, tz, 0.10, 0.80, 0.85, this._matWallTrim);
          // Monitor screens
          addBox(tx - 0.5, 1.08, tz - 0.18, 0.58, 0.38, 0.06, this._matScreen);
          addBox(tx + 0.5, 1.08, tz - 0.18, 0.58, 0.38, 0.06, this._matScreen);
          addBox(tx - 0.5, 0.26, tz + 0.62, 0.42, 0.48, 0.42, this._matDarkChair);
          addBox(tx + 0.5, 0.26, tz + 0.62, 0.42, 0.48, 0.42, this._matDarkChair);
        }
      }
      if (room.furnish === 'robotics_lab') {
        // Yellow robotics safety gantry frame in corner
        const gx = x1 - 2.2;
        const gz = z1 - 2.2;
        for (const [ox, oz] of [[-1.1, -1.1], [1.1, -1.1], [-1.1, 1.1], [1.1, 1.1]]) {
          addBox(gx + ox, 1.20, gz + oz, 0.12, 2.35, 0.12, this._matAggieGold);
        }
        addBox(gx, 2.38, gz - 1.1, 2.3, 0.12, 0.12, this._matAggieGold);
        addBox(gx, 2.38, gz + 1.1, 2.3, 0.12, 0.12, this._matAggieGold);
      }
      return;
    }

    if (room.furnish === 'lecture' || room.furnish === 'auditorium') {
      // Presentation screen + lectern + tiered seating rows
      const isAud = room.furnish === 'auditorium';
      const screenZ = isAud ? z1 - 0.32 : z0 + 0.32;
      addBox(cx, 1.55, screenZ, Math.min(5.6, w * 0.55), 1.75, 0.10, this._matScreen);
      addBox(cx - 2.2, 0.58, isAud ? z1 - 1.8 : z0 + 1.8, 0.85, 1.12, 0.65, this._matWood);

      const numRows = isAud ? 7 : 4;
      for (let i = 0; i < numRows; i++) {
        const frac = (i + 1) / (numRows + 1.4);
        const rz = isAud ? (z1 - 2.6 - frac * (d - 3.8)) : (z0 + 2.4 + frac * (d - 3.4));
        const rise = isAud ? i * 0.16 : 0;
        const rowW = w - 2.6;
        // Left & right seating banks separated by center ADA aisle
        addBox(cx - rowW * 0.27, rise + 0.40, rz, rowW * 0.42, 0.54, 0.62, this._matAggieAccent);
        addBox(cx + rowW * 0.27, rise + 0.40, rz, rowW * 0.42, 0.54, 0.62, this._matAggieAccent);
        if (rise > 0.05) {
          addBox(cx, rise * 0.5, rz, w - 0.5, rise, 1.25, this._matDarkChair);
        }
      }
      return;
    }

    if (room.furnish === 'collab_commons') {
      // Round café/collaboration tables + lounge chairs
      for (const [dx, dz] of [[-2.4, -1.5], [2.2, -1.5], [-2.4, 1.5], [2.2, 1.5]]) {
        const tbl = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.06, 18), this._matWood);
        tbl.position.set(cx + dx, y + 0.74, cz + dz);
        tbl.castShadow = true;
        group.add(tbl);
        const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.26, 0.72, 12), this._matWallTrim);
        ped.position.set(cx + dx, y + 0.36, cz + dz);
        group.add(ped);
        for (let a = 0; a < 4; a++) {
          const ang = (a / 4) * Math.PI * 2 + 0.4;
          addBox(cx + dx + Math.cos(ang) * 1.0, 0.25, cz + dz + Math.sin(ang) * 1.0, 0.42, 0.46, 0.42, this._matDarkChair);
        }
      }
      return;
    }

    if (room.furnish === 'offices' || room.furnish === 'conference') {
      if (room.furnish === 'conference') {
        // Executive boardroom table + chairs + wall display
        addBox(cx, 0.74, cz, Math.min(5.2, w * 0.48), 0.08, 1.85, this._matWood);
        addBox(cx - 1.6, 0.36, cz, 0.32, 0.72, 0.9, this._matWallTrim);
        addBox(cx + 1.6, 0.36, cz, 0.32, 0.72, 0.9, this._matWallTrim);
        for (let i = -2; i <= 2; i++) {
          addBox(cx + i * 0.95, 0.30, cz - 1.25, 0.48, 0.56, 0.48, this._matDarkChair);
          addBox(cx + i * 0.95, 0.30, cz + 1.25, 0.48, 0.56, 0.48, this._matDarkChair);
        }
        addBox(x1 - 0.26, 1.45, cz, 0.08, 1.25, 2.4, this._matScreen);
      } else {
        // 4 glass-partitioned faculty offices with L-desks
        const bays = 4;
        const bayW = w / bays;
        for (let i = 0; i < bays; i++) {
          const bx = x0 + (i + 0.5) * bayW;
          if (i > 0) {
            addBox(x0 + i * bayW, 1.25, cz, 0.10, 2.50, d - 0.3, this._matWall);
          }
          addBox(bx, 0.74, cz + 0.45, Math.min(1.85, bayW - 1.2), 0.07, 0.85, this._matWood);
          addBox(bx, 0.28, cz - 0.25, 0.48, 0.52, 0.48, this._matDarkChair);
        }
      }
      return;
    }

    if (room.furnish === 'mep_core') {
      // Realistic Facilities Equipment: AHU air handler + chilled water pipes + electrical & fire panels + elevator shaft
      addBox(x1 - 2.6, 1.05, cz - 0.8, 3.2, 2.05, 1.65, this._matMepGrey);
      addBox(x1 - 2.6, 2.25, cz - 0.8, 1.8, 0.45, 0.75, this._matSteel); // supply duct
      // Insulated chilled water pipes
      for (const pz of [-0.4, 0.25]) {
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 2.2, 12), this._matMepBlue);
        pipe.position.set(cx, y + 1.1, cz + pz);
        group.add(pipe);
      }
      // Electrical gear + yellow floor clearance strip
      addBox(x0 + 1.5, 1.05, z1 - 0.55, 1.4, 2.05, 0.55, this._matWallTrim);
      addBox(x0 + 1.5, 0.06, z1 - 1.35, 1.7, 0.02, 0.85, this._matAggieGold);
      // Fire riser valve manifold
      addBox(x0 + 3.4, 0.95, z1 - 0.45, 0.42, 1.80, 0.36, this._matMepRed);
      // Elevator cab enclosure
      addBox(x0 + 1.5, 1.35, z0 + 1.5, 2.2, 2.65, 2.2, this._matSteel);
    }
  }

  _createRoomLabelSprite(room, st) {
    const canvas = document.createElement('canvas');
    canvas.width = 360;
    canvas.height = 104;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = 'rgba(7, 15, 29, 0.88)';
    this._roundRect(ctx, 4, 4, 352, 96, 18);
    ctx.fill();
    ctx.strokeStyle = st.color;
    ctx.lineWidth = 4;
    this._roundRect(ctx, 4, 4, 352, 96, 18);
    ctx.stroke();

    // Color badge strip
    ctx.fillStyle = st.color;
    this._roundRect(ctx, 16, 18, 92, 30, 8);
    ctx.fill();
    ctx.fillStyle = '#07101f';
    ctx.font = '800 18px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(room.id, 62, 39);

    // Area pill
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 17px Inter, system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${room.areaFt2.toLocaleString()} ft²`, 340, 39);

    // Room name
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 20px Outfit, Inter, system-ui, sans-serif';
    ctx.textAlign = 'left';
    const shortName = room.name.length > 26 ? `${room.name.slice(0, 25)}…` : room.name;
    ctx.fillText(shortName, 18, 78);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const spr = new THREE.Sprite(mat);
    spr.scale.set(3.7, 1.06, 1);
    spr.renderOrder = 30;
    return spr;
  }

  _createAssetPin(asset, cat) {
    const group = new THREE.Group();
    const [ax, ay, az] = asset.pos;
    group.position.set(ax, ay + 1.85, az);

    // Vertical beacon stem down to floor equipment
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 1.65, 8),
      new THREE.MeshBasicMaterial({ color: cat.hex, transparent: true, opacity: 0.72 })
    );
    stem.position.y = -0.82;
    group.add(stem);

    // Glowing diamond marker (clickable!)
    const hitMesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.32, 0),
      new THREE.MeshStandardMaterial({
        color: cat.hex,
        emissive: cat.hex,
        emissiveIntensity: 0.75,
        roughness: 0.25,
        metalness: 0.3
      })
    );
    hitMesh.userData.assetData = asset;
    group.add(hitMesh);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.38, 0.50, 20),
      new THREE.MeshBasicMaterial({ color: cat.hex, side: THREE.DoubleSide, transparent: true, opacity: 0.55 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = -1.78;
    group.add(ring);

    group.userData.baseY = ay + 1.85;
    group.userData.phase = (ax * 0.4 + az * 0.3);
    return { group, hitMesh };
  }

  _animatePins(elapsed) {
    if (!this.activeBuilding || !this.assetsPinGroup.visible) return;
    const entry = this._builtFloors.get(`${this.activeBuilding}_${this.activeFloor}`);
    if (!entry) return;
    for (const pin of entry.pins.children) {
      const ph = pin.userData.phase || 0;
      pin.position.y = (pin.userData.baseY || 2.5) + Math.sin(elapsed * 2.4 + ph) * 0.12;
      if (pin.children[1]) pin.children[1].rotation.y = elapsed * 1.1 + ph;
    }
  }

  _clearHighlight() {
    while (this.highlightGroup.children.length > 0) {
      const ch = this.highlightGroup.children[0];
      ch.geometry?.dispose();
      ch.material?.dispose();
      this.highlightGroup.remove(ch);
    }
  }

  _updateSelectionHighlight() {
    this._clearHighlight();
    const room = this.getSelectedRoom();
    const floorSpec = this._getActiveFloorSpec();
    if (!room || !floorSpec) return;

    const [x0, z0, x1, z1] = room.bounds;
    const w = x1 - x0 - 0.16;
    const d = z1 - z0 - 0.16;
    const cx = (x0 + x1) * 0.5;
    const cz = (z0 + z1) * 0.5;

    const borderGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(w, 0.12, d));
    const borderMat = new THREE.LineBasicMaterial({ color: 0xfdb927 });
    const border = new THREE.LineSegments(borderGeo, borderMat);
    border.position.set(cx, floorSpec.y + 0.12, cz);
    this.highlightGroup.add(border);

    const glowMat = new THREE.MeshBasicMaterial({
      color: 0xfdb927,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(w, d), glowMat);
    glow.rotation.x = -Math.PI / 2;
    glow.position.set(cx, floorSpec.y + 0.09, cz);
    this.highlightGroup.add(glow);
  }

  _roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  _emitChange() {
    this.onChange?.(this.getSummary());
  }
}

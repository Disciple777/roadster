// Repeatable screenshots, video and frame timing of a track, for before / after comparisons (docs/graphics/).
// Same cameras every time, real GPU, its own headless Chrome and web server; nothing here is deployed.
//
//   node tools/gfx_shots.mjs --track canyon --out <folder>            every view of the track (1920x1080 PNG)
//     --root <folder>      serve another copy of the game (e.g. a git worktree of an older commit = "before")
//     --only a,b           just these views          --size 1280x720        --quality high (default ultra)
//     --video 20           also fly the lap's best stretches for 20 s -> <out>/fly.mp4 (needs ffmpeg)
//     --time               print frame timings per view instead of saving pictures
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : (process.argv[i + 1] || '').startsWith('--') || i + 1 >= process.argv.length ? true : process.argv[i + 1]; };
const ROOT = path.resolve(arg('root', path.join(path.dirname(fileURLToPath(import.meta.url)), '..')));
const TRACK = arg('track', 'canyon'), OUT = path.resolve(arg('out', 'shots')), QUALITY = arg('quality', 'ultra');
const [WID, HEI] = String(arg('size', '1920x1080')).split('x').map(Number);

// name: [metres along the lap, car's lane offset, camera?] camera = { pos: [along, side, up], look: [along, side, up], fov } in
// track space (up = over the road there); no camera = the game's own chase camera
const VIEWS = {
  city: {
    '01-start': [60, 1.8],
    '02-street': [250, 1.8, { pos: [-10, 3.4, 1.7], look: [40, -6, 6], fov: 58 }],
    '03-pavement': [420, 1.8, { pos: [-6, 12.5, 1.7], look: [24, 14, 3], fov: 58 }],
    '04-shopfronts': [600, 1.8, { pos: [-4, 3, 1.8], look: [14, 24, 4], fov: 60 }],
    '05-facades': [800, 1.8, { pos: [-14, 0, 2.2], look: [40, -26, 22], fov: 66 }],
    '06-corner': [1000, 1.8],
    '07-rooftops': [1200, 1.8, { pos: [-60, -40, 62], look: [90, 30, 14], fov: 60 }],
    '08-skyline': [300, 1.8, { pos: [-160, -120, 120], look: [200, 60, 40], fov: 60 }],
    '09-trees': [1400, 1.8, { pos: [-7, 10.5, 1.6], look: [30, 11, 3.4], fov: 55 }],
    '10-lamplight': [1650, 1.8],
    '11-tower-foot': [1850, 1.8, { pos: [-6, -6, 1.6], look: [30, -20, 26], fov: 70 }],
    '12-far-side': [2100, 1.8],
    '13-asphalt-close': [700, 1.8, { pos: [-5.5, -1.2, 0.7], look: [10, 0.4, 0.4], fov: 45 }],
  },
  canyon: {
    '01-start': [60, 1.8],
    '02-desert-road': [250, -1.8, { pos: [-9, 3.4, 1.5], look: [30, -2, 1.2], fov: 55 }],
    '03-river-canyon': [440, 1.8, { pos: [-14, -4, 5], look: [120, 0, 8], fov: 60 }],
    '04-arch-side': [500, 1.8, { pos: [10, 26, 9], look: [75, -6, 6], fov: 62 }],
    '05-hoodoos': [1150, -1.8, { pos: [-10, 5, 2], look: [60, -8, 7], fov: 58 }],
    '06-roadside-rock': [1500, 1.8, { pos: [-7, -5, 1.1], look: [14, -16, 2.5], fov: 50 }],
    '07-mesa-climb': [2150, 1.8],
    '08-tunnel-mouth': [2330, 1.8, { pos: [-12, 3, 3], look: [50, 0, 7], fov: 60 }],
    '09-in-tunnel': [2520, -1.8],
    '10-bridge-out': [2790, 1.8, { pos: [-10, -12, 7], look: [70, 0, 0], fov: 62 }],
    '11-mesa-drop': [3150, 1.8, { pos: [-14, 0, 6], look: [130, 0, 2], fov: 62 }],
    '12-cliff-wall': [3420, 1.8, { pos: [-6, 6, 2], look: [-60, -14, 12], fov: 60 }],
    '13-slot-canyon': [4510, 1.8, { pos: [-10, 7, 5], look: [60, -4, -4], fov: 62 }],
    '14-asphalt-close': [1700, 1.8, { pos: [-5.5, -1.2, 0.7], look: [10, 0.4, 0.4], fov: 45 }],
  },
  atitlan: {
    '01-start': [60, 1.8],
    '02-lake-shore': [230, 1.8, { pos: [-9, 3.6, 1.8], look: [40, -14, 2], fov: 58 }],
    '03-river-jump': [350, 1.8, { pos: [-14, -4, 5], look: [120, 0, 4], fov: 60 }],
    '04-climb': [900, 1.8, { pos: [-10, 5, 2.4], look: [60, -6, 7], fov: 60 }],
    '05-landslide': [1130, 1.8, { pos: [-14, 0, 6], look: [80, 0, 2], fov: 62 }],
    '06-lookout': [1800, 1.8, { pos: [-14, -8, 7], look: [120, 20, 6], fov: 66 }],
    '07-lake-view': [2250, 1.8, { pos: [0, 0, 14], look: [60, 90, -4], fov: 66 }],
    '08-pueblo': [2620, 1.8, { pos: [-10, -3, 2.6], look: [40, 3, 2.5], fov: 60 }],
    '09-volcanoes': [3500, 1.8, { pos: [-8, 4, 2.2], look: [60, -30, 16], fov: 66 }],
    '10-hillside': [3950, 1.8],
    '11-indian-nose': [4600, 1.8, { pos: [-12, 4, 5], look: [110, 0, 4], fov: 62 }],
    '12-three-jumps': [4900, 1.8, { pos: [-14, -3, 7], look: [120, 0, -8], fov: 62 }],
    '13-water-level': [200, 1.8, { pos: [0, 60, 3], look: [120, 160, 4], fov: 62 }],
    '14-asphalt-close': [3300, 1.8, { pos: [-5.5, -1.2, 0.7], look: [10, 0.4, 0.4], fov: 45 }],
  },  alps: {
    '01-start': [60, 1.8],
    '02-valley-road': [150, 1.8, { pos: [-9, 3.6, 1.8], look: [40, -12, 4], fov: 58 }],
    '03-viaduct-jump': [320, 1.8, { pos: [-14, -4, 5], look: [120, 0, 7], fov: 60 }],
    '04-climb': [800, 1.8, { pos: [-10, 5, 2.4], look: [60, -8, 8], fov: 60 }],
    '05-gallery': [1030, 1.8, { pos: [-12, -3, 3.4], look: [50, -3, 4], fov: 62 }],
    '06-in-gallery': [1150, 1.8],
    '07-mountainside': [1650, 1.8, { pos: [-12, 6, 5], look: [80, -30, 14], fov: 66 }],
    '08-tunnel-mouth': [2150, 1.8, { pos: [-14, 3, 3.4], look: [50, 0, 7], fov: 62 }],
    '09-high-pass': [2850, 1.8, { pos: [-14, -6, 7], look: [120, 20, 4], fov: 66 }],
    '10-ski-jump': [3130, 1.8, { pos: [-14, 0, 6], look: [130, 0, 0], fov: 62 }],
    '11-valley-view': [3480, 1.8, { pos: [0, 0, 16], look: [60, 70, 2], fov: 66 }],
    '12-gorge-bridge': [4190, 1.8, { pos: [-12, -9, 7], look: [80, 0, -3], fov: 62 }],
    '13-forest-edge': [4830, 1.8, { pos: [-8, 4, 2], look: [50, 14, 5], fov: 60 }],
    '14-asphalt-close': [240, 1.8, { pos: [-5.5, -1.2, 0.7], look: [10, 0.4, 0.4], fov: 45 }],
  },
  fjord: {
    '01-start': [60, 1.8],
    '02-harbour-road': [190, 1.8, { pos: [-9, 3.6, 1.8], look: [40, -10, 3.5], fov: 58 }],
    '03-railway': [480, 1.8, { pos: [-14, 4, 4], look: [90, -4, 11], fov: 62 }],
    '04-troll-gorge': [840, 1.8, { pos: [-14, -4, 6], look: [110, 0, 6], fov: 62 }],
    '05-cliff-road': [1330, 1.8, { pos: [-12, 5, 4], look: [70, -26, 5], fov: 66 }],
    '06-sea-view': [1480, 1.8, { pos: [0, 0, 16], look: [70, -90, -14], fov: 68 }],
    '07-tunnel-mouth': [1590, 1.8, { pos: [-14, -3, 3.4], look: [50, 0, 7], fov: 62 }],
    '08-cliff-gallery': [2320, 1.8, { pos: [-12, -3, 3.4], look: [50, -3, 4], fov: 62 }],
    '09-pulpit': [2950, 1.8, { pos: [-14, -4, 7], look: [130, 0, 0], fov: 64 }],
    '10-waterfall': [3060, 1.8, { pos: [-60, -46, 14], look: [40, 10, 4], fov: 62 }],
    '11-down-to-the-sea': [3480, 1.8, { pos: [-12, 6, 5], look: [80, -30, 0], fov: 66 }],
    '12-troll-steps': [4240, 1.8, { pos: [-14, -4, 7], look: [120, 0, -8], fov: 62 }],
    '13-water-level': [5150, 1.8, { pos: [-30, -62, 6], look: [90, -20, 16], fov: 64 }],
    '14-asphalt-close': [330, 1.8, { pos: [-5.5, -1.2, 0.7], look: [10, 0.4, 0.4], fov: 45 }],
  },
  isle: {
    '01-start': [60, 1.8],
    '02-beach-road': [230, 1.8, { pos: [-9, 3.6, 1.8], look: [40, -10, 2.5], fov: 58 }],
    '03-lagoon-jump': [520, 1.8, { pos: [-14, -4, 5], look: [110, 0, 6], fov: 62 }],
    '04-jungle-road': [1250, 1.8, { pos: [-9, 4, 2], look: [50, -8, 5], fov: 60 }],
    '05-jungle-gorge': [2030, 1.8, { pos: [-14, -4, 6], look: [90, 0, 4], fov: 62 }],
    '06-lava-tube-mouth': [2320, 1.8, { pos: [-14, 3, 3.4], look: [50, 0, 7], fov: 62 }],
    '07-in-the-tube': [2500, 1.8],
    '08-volcano': [1700, 1.8, { pos: [-20, -30, 14], look: [60, 90, 40], fov: 68 }],
    '09-caldera': [3020, 1.8, { pos: [-16, -4, 8], look: [120, 0, 0], fov: 64 }],
    '10-shipwreck': [3510, 1.8, { pos: [-14, -4, 6], look: [90, 0, 4], fov: 62 }],
    '11-down-the-flank': [4100, 1.8, { pos: [-12, 5, 5], look: [80, -24, 3], fov: 66 }],
    '12-lava-channels': [4640, 1.8, { pos: [-14, -3, 6], look: [90, 0, -3], fov: 62 }],
    '13-water-level': [300, 1.8, { pos: [-20, -120, 3], look: [90, 60, 40], fov: 66 }],
    '14-asphalt-close': [330, 1.8, { pos: [-5.5, -1.2, 0.7], look: [10, 0.4, 0.4], fov: 45 }],
    '15-over-the-caldera': [3110, 1.8, { pos: [-60, -40, 38], look: [20, 40, -28], fov: 66 }],
    '16-lava-channel': [4700, 1.8, { pos: [4, -34, 15], look: [34, 30, -14], fov: 62 }],
  },
  skyway: {
    '01-start': [60, 1.8],
    '02-street-level': [250, 1.8, { pos: [-10, 3.4, 1.7], look: [40, -5, 5], fov: 60 }],
    '03-under-the-flyover': [760, 1.8, { pos: [-16, 4, 2.2], look: [60, -4, 9], fov: 64 }],
    '04-climb': [1120, 1.8],
    '05-flyover-loop': [1500, 1.8, { pos: [-50, -46, 30], look: [60, 30, -4], fov: 62 }],
    '06-top-of-the-loop': [1720, 1.8, { pos: [-11, 3, 2.6], look: [50, -8, 3], fov: 60 }],
    '07-pillars': [1950, 1.8, { pos: [-10, 26, -9.5], look: [40, -6, -3], fov: 62 }],
    '08-coming-down': [2150, 1.8],
    '09-cross-street': [2450, 1.8, { pos: [-12, -5, 4.5], look: [46, 6, 1.5], fov: 64 }],
    '10-viaduct': [4000, 1.8, { pos: [-14, -4, 4.5], look: [90, 4, 2], fov: 62 }],
    '11-viaduct-from-below': [4080, 1.8, { pos: [-10, -44, -6.5], look: [70, 0, 2], fov: 60 }],
    '12-viaduct-from-above': [4000, 1.8, { pos: [-120, -110, 70], look: [180, 30, -10], fov: 60 }],
    '13-viaduct-chase': [4150, 1.8],
    '14-far-side': [5000, 1.8, { pos: [-10, -3, 2], look: [60, 3, 5], fov: 60 }],
    '15-loop-from-above': [1300, 1.8, { pos: [-190, -60, 120], look: [150, 120, 0], fov: 60 }],
    '17-port': [3790, 1.8, { pos: [-20, -5, 6], look: [60, -90, 6], fov: 64 }],
    '18-marina': [4030, 1.8, { pos: [-40, 70, 6], look: [60, 170, -8], fov: 62 }],
    '16-asphalt-close': [300, 1.8, { pos: [-5.5, -1.2, 0.7], look: [10, 0.4, 0.4], fov: 45 }],
  },
  highway: {
    '01-start': [60, 1.8],
    '02-eight-lanes': [300, 1.8, { pos: [-12, 9, 2.6], look: [50, -4, 3.5], fov: 62 }],
    '03-roadside': [520, 5.4, { pos: [-8, 9, 1.7], look: [30, 22, 4], fov: 60 }],
    '04-long-sweeper': [900, 1.8],
    '05-skyline': [1250, 1.8, { pos: [-40, -30, 26], look: [160, 20, 24], fov: 62 }],
    '06-over-the-road': [1700, 1.8, { pos: [-40, 0, 26], look: [90, 0, 0], fov: 64 }],
    '07-towers': [2150, 1.8, { pos: [-14, -8, 2.2], look: [50, 40, 26], fov: 68 }],
    '08-median-close': [2500, -5.4, { pos: [-9, -9, 1.5], look: [22, -20, 3], fov: 58 }],
    '09-evening-sun': [3000, 1.8, { pos: [-14, 3, 3], look: [80, 0, 7], fov: 62 }],
    '10-from-outside': [3500, 1.8, { pos: [-30, 60, 24], look: [60, -20, 4], fov: 64 }],
    '11-far-side': [4100, 1.8],
    '12-city-from-above': [4500, 1.8, { pos: [-180, -140, 130], look: [220, 60, 20], fov: 62 }],
    '13-last-bend': [5000, 1.8, { pos: [-12, 6, 3], look: [70, -14, 6], fov: 62 }],
    '15-cross-street': [1548, 1.8, { pos: [-12, -9, 4.5], look: [46, 14, 1.5], fov: 66 }],
    '16-under-the-signs': [885, 5.4, { pos: [-12, 4, 2], look: [60, -2, 9], fov: 58 }],
    '14-asphalt-close': [700, 1.8, { pos: [-5.5, -1.2, 0.7], look: [10, 0.4, 0.4], fov: 45 }],
  },
};
// stretches for the video: [from metre, to metre, lane, camera like above]
const FLY = {
  city: [
    [150, 470, 1.8, { pos: [-9, -2.5, 2.4], look: [22, 2, 2.6], fov: 60 }],
    [1000, 1320, 1.8, { pos: [-9, 4, 1.8], look: [22, -2, 3.4], fov: 60 }],
    [1700, 2020, 1.8, { pos: [-10, 0, 3], look: [24, 0, 3], fov: 62 }],
    [2500, 2820, 1.8, { pos: [-8, -5, 2.4], look: [22, 3, 3.2], fov: 60 }],
  ],
  canyon: [
    [150, 470, 1.8, { pos: [-9, -2.5, 2.6], look: [22, 0, 1.6], fov: 60 }],
    [1050, 1370, -1.8, { pos: [-8, 5, 1.6], look: [20, -3, 2.4], fov: 60 }],
    [2060, 2380, 1.8, { pos: [-10, 0, 3], look: [24, 0, 2], fov: 62 }],
    [3400, 3720, 1.8, { pos: [-8, -6, 3], look: [22, 1, 1.5], fov: 60 }],
  ],
  atitlan: [
    [60, 380, 1.8, { pos: [-9, -2.5, 2.8], look: [24, 1, 2.2], fov: 60 }],
    [2190, 2510, 1.8, { pos: [-9, -4, 5], look: [30, 22, 0.5], fov: 64 }],
    [3240, 3560, 1.8, { pos: [-8, 5, 2], look: [22, -4, 4], fov: 62 }],
    [1620, 1940, 1.8, { pos: [-10, -3, 4], look: [26, 4, 3], fov: 62 }],
  ],  alps: [
    [40, 350, 1.8, { pos: [-9, -2.5, 2.8], look: [24, 1, 2.6], fov: 60 }],
    [820, 1140, 1.8, { pos: [-9, 4, 3], look: [24, -4, 4.5], fov: 62 }],
    [1850, 2170, 1.8, { pos: [-10, -3, 3.4], look: [26, 2, 4], fov: 62 }],
    [3560, 3880, 1.8, { pos: [-9, 4, 4], look: [26, -3, 2.6], fov: 62 }],
  ],
  fjord: [
    [60, 380, 1.8, { pos: [-9, -2.5, 2.8], look: [24, 1, 2.6], fov: 60 }],
    [1310, 1630, 1.8, { pos: [-9, 5, 4], look: [26, -9, 2], fov: 64 }],
    [2720, 2985, 1.8, { pos: [-10, -3, 3.6], look: [26, 1, 3], fov: 62 }],
    [3400, 3690, 1.8, { pos: [-9, 5, 4], look: [26, -8, 1.5], fov: 64 }],
  ],
  isle: [
    [60, 380, 1.8, { pos: [-9, -2.5, 2.8], look: [24, 1, 2.6], fov: 60 }],
    [1250, 1570, 1.8, { pos: [-9, 4, 3], look: [24, -4, 4], fov: 62 }],
    [2700, 3020, 1.8, { pos: [-10, -3, 3.6], look: [26, 1, 3], fov: 62 }],
    [4320, 4640, 1.8, { pos: [-9, 5, 4], look: [26, -6, 1.5], fov: 64 }],
  ],
  skyway: [
    [3880, 4200, 1.8, { pos: [-9, -2.5, 3.2], look: [24, -3, 3.4], fov: 62 }],
    [1180, 1500, 1.8, { pos: [-9, 4, 2.8], look: [24, -4, 3], fov: 62 }],
    [60, 380, 1.8, { pos: [-9, -2.5, 2.6], look: [24, 1, 3], fov: 60 }],
    [4200, 4520, 1.8, { pos: [-10, 5, 4], look: [26, -6, 2.4], fov: 64 }],
  ],
  highway: [
    [60, 380, 1.8, { pos: [-9, -2.5, 2.8], look: [24, 1, 2.6], fov: 60 }],
    [1150, 1470, 1.8, { pos: [-9, 5, 2.4], look: [24, -4, 4], fov: 62 }],
    [2300, 2620, 1.8, { pos: [-10, -5, 3.4], look: [26, 3, 4], fov: 62 }],
    [3800, 4120, 1.8, { pos: [-9, 5, 3], look: [26, -5, 3.4], fov: 62 }],
  ],
};

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.glb': 'model/gltf-binary' };
const server = http.createServer((q, r) => {
  const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || !fs.statSync(f).isFile() || path.basename(f).startsWith('.env')) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); fs.createReadStream(f).pipe(r);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = `http://localhost:${server.address().port}/`;

const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome'].find((f) => fs.existsSync(f));
const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'gfx-'));
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + prof, `--window-size=${WID},${HEI}`, '--use-angle=d3d11', '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio', '--no-first-run', '--host-resolver-rules=MAP localhost 127.0.0.1', 'about:blank'], { stdio: 'ignore' });
const bye = async (code) => { chrome.kill(); server.close(); await new Promise((r) => setTimeout(r, 800)); try { fs.rmSync(prof, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }); } catch { /* Chrome still letting go */ } process.exit(code); };
const errors = [];
try {
  let port; for (let i = 0; i < 100 && !port; i++) { await new Promise((r) => setTimeout(r, 100)); try { port = fs.readFileSync(path.join(prof, 'DevToolsActivePort'), 'utf8').split('\n')[0]; } catch { /* not yet */ } }
  const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; });
  let id = 0; const wait = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { wait.get(m.id)(m); wait.delete(m.id); } else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map((a) => a.value || a.description).join(' ').slice(0, 600)); };
  const cdp = (method, params = {}) => new Promise((r) => { const k = ++id; wait.set(k, r); ws.send(JSON.stringify({ id: k, method, params })); });
  const js = async (code) => { const r = await cdp('Runtime.evaluate', { expression: `(async()=>{${code}})()`, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || 'js error'); return r.result.result.value; };
  // a picture of the canvas, fetched in pieces: a detailed 1080p PNG is too big for one message
  const pic = async (code, type) => { const n = await js(`${code} const u = G.game.renderer.domElement.toDataURL(${type}); window.shot = u.slice(u.indexOf(',') + 1); return shot.length;`); let b = ''; for (let i = 0; i < n; i += 1e6) b += await js(`return shot.slice(${i}, ${i + 1e6});`); return b; };
  await cdp('Runtime.enable'); await cdp('Page.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: WID, height: HEI, deviceScaleFactor: 1, mobile: false });
  await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.setItem('rt_tester','true'); localStorage.setItem('rt_seenKeys','true'); localStorage.setItem('rt_settings', JSON.stringify({ quality: '${QUALITY}', track: '${TRACK}', traffic: 'off', rivals: 0, tod: 'auto', todAuto: 1, laps: 2, courseLaps: 1, lapsV: 2, ghosts: 'off', shake: false })); } catch (e) {}` });
  const t0 = Date.now();
  await cdp('Page.navigate', { url });
  await js(`for (let i = 0; i < 300 && !(window.G && G.game && G.game.state && G.game.state !== 'loading'); i++) await new Promise(r => setTimeout(r, 200));
    const g = G.game; if (!g || g.state === 'loading') throw new Error('the game did not load: ' + document.getElementById('load-text').textContent);
    if (window.G.texturesReady) await window.G.texturesReady();
    ${arg('eval') ? fs.readFileSync(String(arg('eval')), 'utf8') : ''}
    ${arg('page') ? 'return;' : ''}
    g.startRace('free'); g.renderer.setAnimationLoop(null);
    window.T0 = performance.now(); window.step = (n) => { for (let i = 0; i < n; i++) { T0 += 16.7; g.frame(T0); } };
    window.aim = (ds, cam) => { const tr = g.track, c = g.camera, P = ([a, l, h]) => { const q = tr.sample(ds + a, {}); return [q.x + q.rx * l, tr.heightAt(ds + a) + h, q.z + q.rz * l]; };
      c.fov = cam.fov; c.updateProjectionMatrix(); c.position.set(...P(cam.pos)); c.up.set(0, 1, 0); c.lookAt(...P(cam.look)); c.updateMatrixWorld(); };
    window.put = (ds, lat) => { const p = g.player; p.place(ds, lat, 0); p.vel.set(0, 0, 0); };
    window.draw = () => { const rc = g.reflCam; g.reflCam = null; g.render(); g.reflCam = rc; };`);
  if (arg('page')) { // --page: a picture of the whole page, menus included, after --eval
    await new Promise((r) => setTimeout(r, 700)); fs.mkdirSync(OUT, { recursive: true }); const f = path.join(OUT, arg('page') + '.png');
    fs.writeFileSync(f, Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).result.data, 'base64')); console.log('  ' + f); await bye(0);
  }
  console.log(`loaded ${TRACK} from ${ROOT} in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  console.log('first frames (ms): ' + await js(`const o = [], gl = g0().renderer.getContext(), px = new Uint8Array(4); function g0() { return G.game; } for (let i = 0; i < 4; i++) { const a = performance.now(); step(1); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); o.push(Math.round(performance.now() - a)); } return o.join(', ');`));
  const only = arg('only') ? String(arg('only')).split(',') : null;
  const views = Object.entries(VIEWS[TRACK] || { '01-start': [40, 0, null], '02-further': [900, 0, null] }).filter(([n]) => !only || only.some((o) => n.includes(o)));
  if (!views.length) throw new Error('no views for this track: add them to VIEWS');
  fs.mkdirSync(OUT, { recursive: true });
  for (const [name, [ds, lat, cam]] of views) {
    await js(`put(${ds}, ${lat}); step(${cam ? 60 : 150}); ${cam ? `aim(${ds}, ${JSON.stringify(cam)}); draw();` : ''}`);
    if (arg('time')) {
      const r = await js(`const gl = G.game.renderer.getContext(), px = new Uint8Array(4), t = []; for (let i = 0; i < 40; i++) { const a = performance.now(); draw(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); t.push(performance.now() - a); } t.sort((a, b) => a - b);
        const f = []; for (let i = 0; i < 36; i++) { const a = performance.now(); step(1); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); f.push(performance.now() - a); } f.sort((a, b) => a - b); // the whole game frame, with the car's reflections
        const inf = G.game.renderer.info; return { ms: +t[20].toFixed(1), p90: +t[36].toFixed(1), frame: +f[18].toFixed(1), frameMax: +f[34].toFixed(1), calls: inf.render.calls, tris: inf.render.triangles, textures: inf.memory.textures, geometries: inf.memory.geometries };`);
      console.log(name.padEnd(20), JSON.stringify(r)); continue;
    }
    const b = await pic(`draw();`, `'image/png'`);
    fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(b, 'base64')); console.log('  ' + name);
  }
  if (arg('video')) {
    const fps = 30, legs = FLY[TRACK], n = Math.round(Number(arg('video')) * fps / legs.length);
    const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-crf', '17', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', path.join(OUT, 'fly.mp4')], { stdio: ['pipe', 'inherit', 'inherit'] });
    for (const [a, b, lat, cam] of legs) {
      await js(`put(${a}, ${lat}); step(30);`);
      for (let k = 0; k < n; k++) {
        const s = a + (b - a) * k / (n - 1);
        const f = await pic(`put(${s}, ${lat}); step(1); aim(${s}, ${JSON.stringify(cam)}); draw();`, `'image/jpeg', 0.95`);
        if (!ff.stdin.write(Buffer.from(f, 'base64'))) await new Promise((r) => ff.stdin.once('drain', r));
      }
    }
    ff.stdin.end(); await new Promise((r) => ff.on('close', r)); console.log('  fly.mp4');
  }
  if (errors.length) console.log('PAGE ERRORS:\n' + [...new Set(errors)].join('\n').slice(0, 3000));
  await bye(errors.length ? 2 : 0);
} catch (e) { console.error('FAILED: ' + e.message + '\n' + errors.join('\n').slice(0, 2000)); await bye(1); }

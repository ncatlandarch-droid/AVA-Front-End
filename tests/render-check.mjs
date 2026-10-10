// tests/render-check.mjs — Visual & DOM Verification Runner
import http from 'http';
import fs from 'fs';
import path from 'path';
import { execFile } from 'child_process';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const port = 8089;

// Simple static file server
const mimeTypes = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml'
};

const server = http.createServer((req, res) => {
  let filePath = path.join(rootDir, req.url.split('?')[0]);
  if (filePath === rootDir || filePath.endsWith(path.sep)) filePath = path.join(rootDir, 'index.html');

  fs.readFile(filePath, (err, content) => {
    if (err) {
      if (err.code === 'ENOENT') {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('Not found');
      } else {
        res.writeHead(500);
        res.end('Error: ' + err.code);
      }
    } else {
      const ext = path.extname(filePath);
      res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'application/octet-stream' });
      res.end(content);
    }
  });
});

server.listen(port, async () => {
  console.log(`Server running at http://localhost:${port}`);
  const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
  const artifactDir = 'C:\\Users\\Chris\\.gemini\\antigravity\\brain\\cadb84d4-37fc-416b-881f-da8fb89230c8';

  // 1. Mobile viewport screenshot with modal opened
  const mobileShot = path.join(artifactDir, 'disclaimer_modal_mobile_375px.png');
  const desktopShot = path.join(artifactDir, 'disclaimer_modal_desktop.png');

  // Helper to run headless edge
  const runEdge = (args) => new Promise((resolve, reject) => {
    execFile(edgePath, args, (err, stdout, stderr) => {
      if (err) reject(err);
      else resolve(stdout || stderr);
    });
  });

  try {
    console.log('Capturing mobile 375px screenshot...');
    await runEdge([
      '--headless=new',
      '--disable-gpu',
      `--window-size=375,720`,
      `--screenshot=${mobileShot}`,
      `http://localhost:${port}/#test-consent-modal`
    ]);
    console.log(`Mobile screenshot saved: ${mobileShot}`);

    console.log('Capturing desktop screenshot...');
    await runEdge([
      '--headless=new',
      '--disable-gpu',
      `--window-size=1280,800`,
      `--screenshot=${desktopShot}`,
      `http://localhost:${port}/#test-consent-modal`
    ]);
    console.log(`Desktop screenshot saved: ${desktopShot}`);
  } catch (e) {
    console.error('Edge capture failed:', e.message);
  } finally {
    server.close();
    process.exit(0);
  }
});

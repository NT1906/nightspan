// Lettering atlas (1024x512): number plates, destination boards, taxi sign, haulage livery. All names are invented.
import * as THREE from 'three';
export function makeAtlas() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d'), F = (s, w = 700) => { x.font = `${w} ${s}px "Helvetica Neue", Arial, sans-serif`; }; x.textAlign = 'center'; x.textBaseline = 'middle';
  const P = ['7KD 482', 'BRX 1906', '3MV 075', 'HLT 5528', '9ZQ 614', 'CWA 3371', '5JN 290', 'TGE 8043'];
  P.forEach((t, i) => { const X = i * 128; x.fillStyle = i % 3 === 1 ? '#e9e4cf' : '#e4e7ea'; x.fillRect(X, 0, 128, 64); x.fillStyle = '#26406e'; F(9, 600); x.fillText(i % 3 === 1 ? 'HARBOUR STATE' : 'BAY PROVINCE', X + 64, 9); x.fillStyle = '#182338'; F(27); x.fillText(t, X + 64, 35, 116); x.strokeStyle = '#5b6470'; x.lineWidth = 2; x.strokeRect(X + 3, 2, 122, 60); });
  ['42 HARBOUR', '7 CIVIC CTR', '18 OLD MILL', '31 HEADLAND'].forEach((t, i) => { const X = i * 256; x.fillStyle = '#000'; x.fillRect(X, 64, 256, 64); x.fillStyle = '#ffb347'; F(38, 700); x.fillText(t, X + 128, 98, 240); x.fillStyle = 'rgba(0,0,0,.55)'; for (let k = 0; k < 256; k += 4) x.fillRect(X + k, 64, 1, 64); for (let k = 0; k < 64; k += 4) x.fillRect(X, 64 + k, 256, 1); });
  x.fillStyle = '#fff3cf'; x.fillRect(0, 128, 256, 64); x.fillStyle = '#17130a'; F(46, 800); x.fillText('TAXI', 128, 163);
  const L = [['#16406b', 'NORTHQUAY', 'FREIGHT & STORAGE'], ['#7c1f1c', 'Alder & Finch', 'FRESH PRODUCE'], ['#2d5a3a', 'GREYLOCK', 'BUILDING SUPPLY'], ['#2b2e33', 'MERIDIAN LINEN', 'HOTEL SERVICES']];
  L.forEach(([col, a, b], i) => { const X = (i % 2) * 512, Y = 192 + (i >> 1) * 160; x.fillStyle = '#e6e6e2'; x.fillRect(X, Y, 512, 160); x.fillStyle = col; if (i % 2) x.fillRect(X, Y + 118, 512, 42); else { x.beginPath(); x.moveTo(X, Y); x.lineTo(X + 92, Y); x.lineTo(X + 34, Y + 160); x.lineTo(X, Y + 160); x.fill(); } F(52, 800); x.fillText(a, X + 278, Y + 58, 400); F(22, 600); x.fillText(b, X + 278, Y + 98); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

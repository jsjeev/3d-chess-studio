import * as THREE from 'three';
import { PieceSkin, TexturePattern } from '../constants/pieceSkins';

interface CachedTexturePair {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

const textureCache = new Map<string, CachedTexturePair>();

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function drawPolygon(
  ctx: CanvasRenderingContext2D,
  pts: [number, number][],
  fill: boolean,
  stroke: boolean
) {
  ctx.beginPath();
  pts.forEach(([x, y], idx) => (idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  if (fill) ctx.fill();
  if (stroke) ctx.stroke();
}

function createProceduralTexturePair(
  cacheKey: string,
  skinId: string,
  side: 'w' | 'b',
  baseHex: string,
  accentHex: string,
  strokeHex: string,
  pattern: TexturePattern
): CachedTexturePair {
  const existing = textureCache.get(cacheKey);
  if (existing) return existing;

  const size = 256;
  const seed = hashString(skinId);
  const rand = (n: number) => ((Math.sin(seed * 0.01 + n * 12.9898) * 43758.5453) % 1 + 1) % 1;
  // On White pieces, use darker/richer strokeHex for main lines so texture reads boldly on bright ivory/silver;
  // on Black pieces, use bright accentHex/white highlights so texture shines on dark obsidian/ebony.
  const linePrimary = side === 'w' ? strokeHex : accentHex;
  const lineSecondary = side === 'w' ? accentHex : '#ffffff';

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  if (ctx && bCtx) {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);

    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);

    const drawRidge = (
      drawFn: (c: CanvasRenderingContext2D) => void,
      colorAlpha: number,
      bumpColor: string,
      bumpAlpha = 0.75
    ) => {
      ctx.save();
      ctx.globalAlpha = colorAlpha;
      drawFn(ctx);
      ctx.restore();

      bCtx.save();
      bCtx.globalAlpha = bumpAlpha;
      bCtx.strokeStyle = bumpColor;
      bCtx.fillStyle = bumpColor;
      drawFn(bCtx);
      bCtx.restore();
    };

    if (pattern === 'wood' || pattern === 'burl') {
      const freq = pattern === 'burl' ? 10 : 12;
      for (let i = 0; i < 24; i++) {
        const y0 = (i / 24) * size;
        const amp = pattern === 'burl' ? 24 : 11;
        drawRidge(
          (c) => {
            c.lineWidth = i % 3 === 0 ? 4.5 : 2.2;
            c.strokeStyle = c === ctx ? (i % 2 === 0 ? linePrimary : lineSecondary) : '#383838';
            c.beginPath();
            c.moveTo(0, y0);
            c.bezierCurveTo(
              85,
              y0 + Math.sin(i * 0.9 + seed) * amp,
              170,
              y0 - Math.cos(i * 1.1) * amp,
              size,
              y0 + (i % 2 === 0 ? 8 : -8)
            );
            c.stroke();
          },
          i % 2 === 0 ? 0.52 : 0.32,
          i % 2 === 0 ? '#383838' : '#d0d0d0',
          0.65
        );
      }
      if (pattern === 'burl') {
        for (let k = 0; k < freq; k++) {
          const cx = rand(k * 2) * size;
          const cy = rand(k * 2 + 1) * size;
          const r = 10 + rand(k + 50) * 18;
          drawRidge(
            (c) => {
              c.lineWidth = 2.6;
              c.strokeStyle = c === ctx ? linePrimary : '#282828';
              c.beginPath();
              c.ellipse(cx, cy, r * 1.4, r * 0.7, rand(k + 9) * Math.PI, 0, Math.PI * 2);
              c.stroke();
            },
            0.48,
            '#3a3a3a',
            0.7
          );
        }
      }
    } else if (pattern === 'marble' || pattern === 'damascus') {
      const bands = pattern === 'damascus' ? 22 : 14;
      for (let i = 0; i < bands; i++) {
        const xStart = (i * 29 + (seed % 40)) % size;
        drawRidge(
          (c) => {
            c.lineWidth = pattern === 'damascus' ? (i % 3 === 0 ? 3.8 : 2) : i % 4 === 0 ? 4.2 : 1.8;
            c.strokeStyle = c === ctx ? (i % 3 === 0 ? linePrimary : lineSecondary) : '#383838';
            c.beginPath();
            c.moveTo(xStart, 0);
            for (let y = 16; y <= size; y += 16) {
              const wobble =
                pattern === 'damascus'
                  ? Math.sin(y * 0.06 + i * 0.7) * 26
                  : Math.sin(y * 0.04 + i * 1.3 + rand(i) * 5) * 34;
              c.lineTo((xStart + wobble + size) % size, y);
            }
            c.stroke();
          },
          pattern === 'damascus' ? 0.62 : 0.56,
          i % 2 === 0 ? '#e4e4e4' : '#262626',
          0.7
        );
      }
    } else if (pattern === 'carbon' || pattern === 'hex_armor') {
      if (pattern === 'carbon') {
        const step = 16;
        for (let y = 0; y < size; y += step) {
          for (let x = 0; x < size; x += step) {
            const alt = ((x + y) / step) % 2 === 0;
            drawRidge(
              (c) => {
                c.fillStyle = c === ctx ? (alt ? linePrimary : lineSecondary) : alt ? '#dcdcdc' : '#282828';
                c.fillRect(x + 1, y + 1, step - 3, step / 2 - 1);
                c.fillStyle = c === ctx ? lineSecondary : '#646464';
                c.fillRect(x + 1, y + step / 2 + 1, step / 2 - 2, step / 2 - 2);
              },
              alt ? 0.5 : 0.3,
              alt ? '#e6e6e6' : '#303030',
              0.9
            );
          }
        }
      } else {
        const r = 18;
        const dx = r * 1.5;
        const dy = r * Math.sqrt(3);
        for (let col = -1; col < size / dx + 2; col++) {
          for (let row = -1; row < size / dy + 2; row++) {
            const cx = col * dx;
            const cy = row * dy + (col % 2 ? dy / 2 : 0);
            const pts: [number, number][] = Array.from({ length: 6 }, (_, i) => [
              cx + (r - 2) * Math.cos((Math.PI / 3) * i),
              cy + (r - 2) * Math.sin((Math.PI / 3) * i),
            ]);
            drawRidge(
              (c) => {
                c.lineWidth = 2.6;
                c.strokeStyle = c === ctx ? linePrimary : '#ffffff';
                drawPolygon(c, pts, false, true);
              },
              0.72,
              '#ffffff',
              0.85
            );
          }
        }
      }
    } else if (pattern === 'crystal' || pattern === 'stained_glass' || pattern === 'frost') {
      const grid = 4;
      const cell = size / grid;
      const colors = [linePrimary, lineSecondary, '#ffffff', linePrimary];
      for (let gx = 0; gx < grid; gx++) {
        for (let gy = 0; gy < grid; gy++) {
          const x0 = gx * cell;
          const y0 = gy * cell;
          const mx = x0 + cell * (0.3 + rand(gx * 7 + gy) * 0.4);
          const my = y0 + cell * (0.3 + rand(gx + gy * 11) * 0.4);
          const tris: [number, number][][] = [
            [[x0, y0], [x0 + cell, y0], [mx, my]],
            [[x0 + cell, y0], [x0 + cell, y0 + cell], [mx, my]],
            [[x0 + cell, y0 + cell], [x0, y0 + cell], [mx, my]],
            [[x0, y0 + cell], [x0, y0], [mx, my]],
          ];
          tris.forEach((tri, idx) => {
            drawRidge(
              (c) => {
                c.fillStyle = c === ctx ? colors[(gx + gy + idx) % colors.length] : idx % 2 === 0 ? '#e4e4e4' : '#323232';
                c.strokeStyle = c === ctx ? (side === 'w' ? linePrimary : '#ffffff') : '#181818';
                c.lineWidth = pattern === 'stained_glass' ? 2.6 : 1.6;
                drawPolygon(c, tri, true, true);
              },
              idx % 2 === 0 ? 0.34 : 0.16,
              idx % 2 === 0 ? '#ececec' : '#404040',
              0.85
            );
          });
        }
      }
    } else if (pattern === 'neon' || pattern === 'matrix') {
      if (pattern === 'neon') {
        for (let i = 0; i < 12; i++) {
          const x = ((i * 23) % 10) * 24 + 12;
          const y = ((i * 41) % 10) * 24 + 12;
          drawRidge(
            (c) => {
              c.lineWidth = 2.8;
              c.strokeStyle = c === ctx ? linePrimary : '#f0f0f0';
              c.beginPath();
              c.moveTo(x, 0);
              c.lineTo(x, y);
              c.lineTo((x + 48) % size, y);
              c.lineTo((x + 48) % size, size);
              c.stroke();
              c.beginPath();
              c.arc(x, y, 4.5, 0, Math.PI * 2);
              c.fillStyle = c === ctx ? lineSecondary : '#ffffff';
              c.fill();
            },
            0.8,
            '#ffffff',
            0.9
          );
        }
      } else {
        for (let x = 10; x < size; x += 20) {
          for (let y = 8; y < size; y += 16) {
            if (rand(x * 3 + y) > 0.35) {
              drawRidge(
                (c) => {
                  c.fillStyle = c === ctx ? linePrimary : '#e5e5e5';
                  c.fillRect(x, y, 6, 10);
                },
                0.78,
                '#ffffff',
                0.8
              );
            }
          }
        }
      }
    } else if (pattern === 'galaxy') {
      const grad = ctx.createRadialGradient(128, 110, 14, 128, 128, 140);
      grad.addColorStop(0, lineSecondary);
      grad.addColorStop(0.55, linePrimary);
      grad.addColorStop(1, 'transparent');
      ctx.save();
      ctx.globalAlpha = 0.4;
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
      ctx.restore();

      for (let i = 0; i < 85; i++) {
        const sx = rand(i * 3) * size;
        const sy = rand(i * 3 + 1) * size;
        const r = i % 7 === 0 ? 3.4 : (i % 3) + 0.9;
        drawRidge(
          (c) => {
            c.fillStyle = c === ctx ? (i % 4 === 0 ? linePrimary : '#ffffff') : '#ffffff';
            c.beginPath();
            c.arc(sx, sy, r, 0, Math.PI * 2);
            c.fill();
          },
          0.88,
          '#ffffff',
          0.7
        );
      }
    } else if (pattern === 'flame' || pattern === 'lightning') {
      const count = pattern === 'lightning' ? 10 : 14;
      for (let i = 0; i < count; i++) {
        let px = (i * 29 + (seed % 50)) % size;
        drawRidge(
          (c) => {
            c.lineWidth = i % 2 === 0 ? 3.6 : 2;
            c.strokeStyle = c === ctx ? (i % 3 === 0 ? lineSecondary : linePrimary) : '#ffffff';
            c.beginPath();
            c.moveTo(px, 0);
            for (let y = 24; y <= size; y += 24) {
              px += (rand(i * 19 + y) - 0.5) * 44;
              c.lineTo(px, y);
            }
            c.stroke();
          },
          0.82,
          '#ffffff',
          0.9
        );
      }
    } else if (pattern === 'dragonscale' || pattern === 'art_deco' || pattern === 'celtic') {
      // High-contrast scalloped scales / Gatsby arches / Celtic rings without washing out baseHex!
      const rad = 20;
      for (let row = 0; row < size / (rad * 0.72) + 2; row++) {
        const y = row * rad * 0.72;
        const offset = row % 2 === 0 ? 0 : rad;
        for (let x = -rad + offset; x < size + rad; x += rad * 2) {
          drawRidge(
            (c) => {
              c.lineWidth = 3.2;
              c.strokeStyle = c === ctx ? linePrimary : '#ffffff';
              c.beginPath();
              c.arc(x, y, rad, 0, pattern === 'dragonscale' ? Math.PI : Math.PI * 2);
              c.stroke();
              c.lineWidth = 1.4;
              c.strokeStyle = c === ctx ? lineSecondary : '#404040';
              c.beginPath();
              c.arc(x, y, rad - 3.5, 0, pattern === 'dragonscale' ? Math.PI : Math.PI * 2);
              c.stroke();
            },
            0.78,
            '#f0f0f0',
            0.9
          );
        }
      }
    } else if (pattern === 'halftone') {
      const step = 18;
      for (let y = 9; y < size; y += step) {
        for (let x = 9; x < size; x += step) {
          const rad = 3 + (((x + y) / step) % 3) * 2;
          drawRidge(
            (c) => {
              c.fillStyle = c === ctx ? linePrimary : '#ffffff';
              c.beginPath();
              c.arc(x, y, rad, 0, Math.PI * 2);
              c.fill();
            },
            0.72,
            '#ffffff',
            0.85
          );
        }
      }
    } else if (pattern === 'metallic') {
      const grad = ctx.createLinearGradient(0, 0, size, size);
      grad.addColorStop(0, 'rgba(255,255,255,0.3)');
      grad.addColorStop(0.5, 'rgba(255,255,255,0.0)');
      grad.addColorStop(1, 'rgba(255,255,255,0.24)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);

      for (let y = 0; y < size; y += 3) {
        drawRidge(
          (c) => {
            c.fillStyle = c === ctx ? linePrimary : '#b4b4b4';
            c.fillRect(0, y, size, 1);
          },
          0.28,
          y % 6 === 0 ? '#b4b4b4' : '#585858',
          0.55
        );
      }
    } else {
      // 'prism' and 'godforge' iridescent ribbons + celestial runes
      const prismGrad = ctx.createLinearGradient(0, 0, size, size);
      prismGrad.addColorStop(0, 'transparent');
      prismGrad.addColorStop(0.3, '#38bdf8');
      prismGrad.addColorStop(0.5, lineSecondary);
      prismGrad.addColorStop(0.75, '#f472b6');
      prismGrad.addColorStop(1, 'transparent');
      ctx.save();
      ctx.globalAlpha = 0.36;
      ctx.fillStyle = prismGrad;
      ctx.fillRect(0, 0, size, size);
      ctx.restore();

      for (let ring = 1; ring <= 6; ring++) {
        drawRidge(
          (c) => {
            c.lineWidth = ring % 2 === 0 ? 3.2 : 1.8;
            c.strokeStyle = c === ctx ? linePrimary : '#ffffff';
            c.beginPath();
            c.arc(128, 128, ring * 20, 0, Math.PI * 2);
            c.stroke();
          },
          0.72,
          '#ffffff',
          0.9
        );
      }
      if (pattern === 'godforge') {
        for (let a = 0; a < 8; a++) {
          const ang = (a / 8) * Math.PI * 2;
          drawRidge(
            (c) => {
              c.lineWidth = 3;
              c.strokeStyle = c === ctx ? lineSecondary : '#ffffff';
              c.beginPath();
              c.moveTo(128 + Math.cos(ang) * 22, 128 + Math.sin(ang) * 22);
              c.lineTo(128 + Math.cos(ang) * 124, 128 + Math.sin(ang) * 124);
              c.stroke();
            },
            0.78,
            '#ffffff',
            0.95
          );
        }
      }
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(4, 3);
  map.colorSpace = THREE.SRGBColorSpace;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(4, 3);
  bumpMap.needsUpdate = true;

  const pair = { map, bumpMap };
  textureCache.set(cacheKey, pair);
  return pair;
}

export function applySkinToPieceMaterial(
  mat: THREE.MeshStandardMaterial,
  skin: PieceSkin,
  side: 'w' | 'b',
  isExotic: boolean
) {
  const baseHex = side === 'w' ? skin.whiteColor : skin.blackColor;
  const strokeHex = side === 'w' ? skin.whiteStroke : skin.blackStroke;
  const { map, bumpMap } = createProceduralTexturePair(
    `${skin.id}-${side}-${isExotic ? 'ex' : 'st'}-v2`,
    skin.id,
    side,
    baseHex,
    skin.accentColor,
    strokeHex,
    skin.pattern
  );
  mat.map = map;
  mat.bumpMap = bumpMap;
  mat.bumpScale =
    skin.pattern === 'carbon' || skin.pattern === 'hex_armor' || skin.pattern === 'dragonscale'
      ? 0.08
      : 0.05;
  mat.color.set('#ffffff');
  mat.roughness = Math.max(0.05, isExotic ? skin.roughness * 0.85 : skin.roughness);
  mat.metalness = isExotic ? Math.min(0.95, skin.metalness + 0.15) : skin.metalness;
  if (skin.emissiveIntensity && skin.emissiveIntensity > 0) {
    mat.emissive.set(skin.accentColor);
    mat.emissiveMap = map;
    mat.emissiveIntensity =
      side === 'w'
        ? Math.min(0.14, skin.emissiveIntensity * 0.2)
        : Math.min(0.32, skin.emissiveIntensity * (isExotic ? 0.55 : 0.4));
  } else if (isExotic) {
    mat.emissive.set(side === 'w' ? '#d97706' : '#312e81');
    mat.emissiveMap = null;
    mat.emissiveIntensity = 0.1;
  } else {
    mat.emissive.set('#000000');
    mat.emissiveMap = null;
    mat.emissiveIntensity = 0;
  }
  mat.needsUpdate = true;
}

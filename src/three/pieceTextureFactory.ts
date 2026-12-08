import * as THREE from 'three';
import { PieceSkin, TexturePattern } from '../constants/pieceSkins';

const textureCache = new Map<string, THREE.CanvasTexture>();

function createProceduralTexture(
  cacheKey: string,
  baseHex: string,
  accentHex: string,
  pattern: TexturePattern
): THREE.CanvasTexture {
  const existing = textureCache.get(cacheKey);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 128, 128);

    ctx.strokeStyle = accentHex;
    ctx.fillStyle = accentHex;

    if (pattern === 'wood') {
      ctx.globalAlpha = 0.22;
      ctx.lineWidth = 2;
      for (let y = 0; y < 128; y += 7) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(42, y + ((y % 14) - 7), 84, y - ((y % 14) - 7), 128, y);
        ctx.stroke();
      }
    } else if (pattern === 'marble' || pattern === 'damascus') {
      ctx.globalAlpha = 0.28;
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 8; i++) {
        ctx.beginPath();
        ctx.moveTo((i * 19) % 128, 0);
        ctx.bezierCurveTo(20 + i * 11, 44, 100 - i * 8, 86, (i * 29 + 40) % 128, 128);
        ctx.stroke();
      }
    } else if (pattern === 'metallic') {
      ctx.globalAlpha = 0.16;
      for (let y = 0; y < 128; y += 3) {
        ctx.fillRect(0, y, 128, 1);
      }
      const grad = ctx.createLinearGradient(0, 0, 128, 128);
      grad.addColorStop(0, 'rgba(255,255,255,0.28)');
      grad.addColorStop(0.5, 'rgba(255,255,255,0)');
      grad.addColorStop(1, 'rgba(255,255,255,0.2)');
      ctx.globalAlpha = 1;
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 128, 128);
    } else if (pattern === 'carbon') {
      ctx.globalAlpha = 0.25;
      for (let y = 0; y < 128; y += 8) {
        for (let x = 0; x < 128; x += 8) {
          if (((x + y) / 8) % 2 === 0) {
            ctx.fillRect(x, y, 6, 4);
          } else {
            ctx.fillRect(x, y + 4, 4, 6);
          }
        }
      }
    } else if (pattern === 'neon' || pattern === 'crystal') {
      ctx.globalAlpha = 0.42;
      ctx.lineWidth = 1.5;
      for (let g = 16; g < 128; g += 24) {
        ctx.strokeRect(g, g, 128 - g * 2, 128 - g * 2);
      }
    } else if (pattern === 'galaxy') {
      ctx.globalAlpha = 0.65;
      for (let i = 0; i < 42; i++) {
        const sx = (i * 37 + 13) % 128;
        const sy = (i * 53 + 29) % 128;
        const r = (i % 3) + 0.6;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (pattern === 'flame') {
      const grad = ctx.createLinearGradient(0, 128, 0, 0);
      grad.addColorStop(0, accentHex);
      grad.addColorStop(1, 'transparent');
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 128, 128);
    } else if (pattern === 'prism') {
      const grad = ctx.createLinearGradient(0, 0, 128, 128);
      grad.addColorStop(0, baseHex);
      grad.addColorStop(0.5, accentHex);
      grad.addColorStop(1, baseHex);
      ctx.globalAlpha = 0.48;
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 128, 128);
      ctx.globalAlpha = 0.45;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.arc(64, 64, 14 + i * 12, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  textureCache.set(cacheKey, tex);
  return tex;
}

export function applySkinToPieceMaterial(
  mat: THREE.MeshStandardMaterial,
  skin: PieceSkin,
  side: 'w' | 'b',
  isExotic: boolean
) {
  const baseHex = side === 'w' ? skin.whiteColor : skin.blackColor;
  const tex = createProceduralTexture(
    `${skin.id}-${side}-${isExotic ? 'ex' : 'st'}`,
    baseHex,
    skin.accentColor,
    skin.pattern
  );
  mat.map = tex;
  mat.color.set('#ffffff');
  mat.roughness = Math.max(0.05, isExotic ? skin.roughness * 0.85 : skin.roughness);
  mat.metalness = isExotic ? Math.min(0.95, skin.metalness + 0.15) : skin.metalness;
  if (skin.emissiveIntensity && skin.emissiveIntensity > 0) {
    mat.emissive.set(skin.accentColor);
    mat.emissiveIntensity = isExotic ? skin.emissiveIntensity * 0.55 : skin.emissiveIntensity * 0.32;
  } else if (isExotic) {
    mat.emissive.set(side === 'w' ? '#d97706' : '#312e81');
    mat.emissiveIntensity = 0.12;
  } else {
    mat.emissive.set('#000000');
    mat.emissiveIntensity = 0;
  }
  mat.needsUpdate = true;
}

import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Color, Square } from 'chess.js';
import { AnyPieceSymbol, createSafeChess, ExoticPieceMap, isExoticType } from '../../shared/fairyPieces';
import { PieceSkin } from '../constants/pieceSkins';
import { getPieceGeometry } from '../three/pieceGeometries';
import { applySkinToPieceMaterial } from '../three/pieceTextureFactory';
import { BoardTheme, PlayerColor, AnnotationColor, BoardAnnotationArrow } from '../types/chess';
import { ANNOTATION_HEX, getAnnotationColorFromEvent } from './ChessBoard2D';

export type CameraPreset = 'white' | 'black' | 'top' | 'angled';

interface ChessBoard3DProps {
  fen: string;
  exoticPieces?: ExoticPieceMap;
  orientation: PlayerColor;
  cameraPreset: CameraPreset;
  cameraTrigger: number;
  theme: BoardTheme;
  pieceSkin?: PieceSkin;
  selectedSquare: Square | null;
  legalMoves: { to: Square; isCapture: boolean }[];
  lastMove: { from: string; to: string } | null;
  checkSquare: Square | null;
  bestMoveArrow: { from: string; to: string } | null;
  highlightedSquares?: Record<string, AnnotationColor>;
  drawnArrows?: BoardAnnotationArrow[];
  interactive: boolean;
  onSquareClick: (square: Square) => void;
  onToggleHighlight?: (square: string, color: AnnotationColor) => void;
  onToggleArrow?: (from: string, to: string, color: AnnotationColor) => void;
  onClearAnnotations?: () => void;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = ['1', '2', '3', '4', '5', '6', '7', '8'] as const;

function squareToWorld(square: string): THREE.Vector3 {
  const fileIdx = square.charCodeAt(0) - 97; // a=0..h=7
  const rankIdx = parseInt(square[1], 10) - 1; // 1=0..8=7
  const x = fileIdx - 3.5;
  const z = 3.5 - rankIdx;
  return new THREE.Vector3(x, 0.08, z);
}

function createCoordinateLabelTexture(text: string, color: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);
  ctx.fillStyle = color;
  ctx.font = 'bold 70px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 64, 66);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface PieceAnimState {
  mesh: THREE.Mesh;
  type: AnyPieceSymbol;
  color: Color;
  square: Square;
  fromPos: THREE.Vector3;
  toPos: THREE.Vector3;
  progress: number;
}

export const ChessBoard3D: React.FC<ChessBoard3DProps> = ({
  fen,
  exoticPieces = {},
  orientation,
  cameraPreset,
  cameraTrigger,
  theme,
  pieceSkin,
  selectedSquare,
  legalMoves,
  lastMove,
  checkSquare,
  bestMoveArrow,
  highlightedSquares = {},
  drawnArrows = [],
  interactive,
  onSquareClick,
  onToggleHighlight,
  onToggleArrow,
  onClearAnnotations,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const onSquareClickRef = useRef(onSquareClick);
  const onToggleHighlightRef = useRef(onToggleHighlight);
  const onToggleArrowRef = useRef(onToggleArrow);
  const onClearAnnotationsRef = useRef(onClearAnnotations);
  const interactiveRef = useRef(interactive);

  useEffect(() => {
    onSquareClickRef.current = onSquareClick;
  }, [onSquareClick]);
  useEffect(() => {
    onToggleHighlightRef.current = onToggleHighlight;
  }, [onToggleHighlight]);
  useEffect(() => {
    onToggleArrowRef.current = onToggleArrow;
  }, [onToggleArrow]);
  useEffect(() => {
    onClearAnnotationsRef.current = onClearAnnotations;
  }, [onClearAnnotations]);

  useEffect(() => {
    interactiveRef.current = interactive;
  }, [interactive]);

  const sceneRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    renderer: THREE.WebGLRenderer;
    controls: OrbitControls;
    squareMeshes: Map<Square, THREE.Mesh>;
    highlightMeshes: Map<Square, THREE.Mesh>;
    legalIndicatorsGroup: THREE.Group;
    piecesGroup: THREE.Group;
    arrowGroup: THREE.Group;
    particlesGroup: THREE.Group;
    particles: { mesh: THREE.Mesh; vel: THREE.Vector3; life: number }[];
    frameMesh: THREE.Mesh;
    coordMeshes: { mesh: THREE.Mesh; label: string }[];
    whiteMat: THREE.MeshStandardMaterial;
    blackMat: THREE.MeshStandardMaterial;
    whiteExoticMat: THREE.MeshStandardMaterial;
    blackExoticMat: THREE.MeshStandardMaterial;
    pieceStates: Map<string, PieceAnimState>;
    targetCameraPos: THREE.Vector3 | null;
    prevFen: string;
  } | null>(null);

  // Initialize Three.js scene once
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#302e2b');
    scene.fog = new THREE.FogExp2('#302e2b', 0.018);

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 600;

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(0, 8.7, 8.5);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.mouseButtons = {
      LEFT: THREE.MOUSE.ROTATE,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: null as unknown as THREE.MOUSE,
    };
    controls.minDistance = 5.2;
    controls.maxDistance = 18.5;
    controls.minPolarAngle = 0.12;
    controls.maxPolarAngle = Math.PI / 2 - 0.14;
    controls.target.set(0, 0.25, 0);

    // Studio Lighting
    const hemi = new THREE.HemisphereLight('#e2e8f0', '#1e293b', 0.85);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#fff7ed', 2.0);
    keyLight.position.set(6, 12, 7);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 30;
    keyLight.shadow.camera.left = -6;
    keyLight.shadow.camera.right = 6;
    keyLight.shadow.camera.top = 6;
    keyLight.shadow.camera.bottom = -6;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#93c5fd', 0.75);
    rimLight.position.set(-7, 6, -7);
    scene.add(rimLight);

    const fillLight = new THREE.PointLight('#fde68a', 0.35, 22);
    fillLight.position.set(0, 5, 0);
    scene.add(fillLight);

    // Subtle table surface under the board
    const tableGeo = new THREE.CircleGeometry(18, 64);
    const tableMat = new THREE.MeshStandardMaterial({
      color: '#262522',
      roughness: 0.92,
      metalness: 0.04,
    });
    const tableMesh = new THREE.Mesh(tableGeo, tableMat);
    tableMesh.rotation.x = -Math.PI / 2;
    tableMesh.position.y = -0.22;
    tableMesh.receiveShadow = true;
    scene.add(tableMesh);

    // Outer Wooden/Slate Frame
    const frameGeo = new THREE.BoxGeometry(9.0, 0.28, 9.0);
    const frameMat = new THREE.MeshStandardMaterial({
      color: theme.frameColor,
      roughness: 0.52,
      metalness: 0.1,
    });
    const frameMesh = new THREE.Mesh(frameGeo, frameMat);
    frameMesh.position.y = -0.07;
    frameMesh.receiveShadow = true;
    frameMesh.castShadow = true;
    scene.add(frameMesh);

    // 64 Squares + Highlight Planes
    const squareMeshes = new Map<Square, THREE.Mesh>();
    const highlightMeshes = new Map<Square, THREE.Mesh>();
    const squareGeo = new THREE.BoxGeometry(1, 0.14, 1);
    const hlGeo = new THREE.PlaneGeometry(0.96, 0.96);

    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const sq = `${FILES[f]}${RANKS[r]}` as Square;
        const isLight = (f + r) % 2 === 1;
        const sqMat = new THREE.MeshStandardMaterial({
          color: isLight ? theme.lightSquare : theme.darkSquare,
          roughness: 0.42,
          metalness: 0.04,
        });
        const sqMesh = new THREE.Mesh(squareGeo, sqMat);
        sqMesh.position.set(f - 3.5, 0.01, 3.5 - r);
        sqMesh.receiveShadow = true;
        sqMesh.userData = { square: sq, isLight };
        scene.add(sqMesh);
        squareMeshes.set(sq, sqMesh);

        const hlMat = new THREE.MeshBasicMaterial({
          color: '#fbbf24',
          transparent: true,
          opacity: 0,
          depthWrite: false,
        });
        const hlMesh = new THREE.Mesh(hlGeo, hlMat);
        hlMesh.rotation.x = -Math.PI / 2;
        hlMesh.position.set(f - 3.5, 0.083, 3.5 - r);
        scene.add(hlMesh);
        highlightMeshes.set(sq, hlMesh);
      }
    }

    // Coordinate labels around the frame
    const coordMeshes: { mesh: THREE.Mesh; label: string }[] = [];
    const coordGeo = new THREE.PlaneGeometry(0.42, 0.42);
    for (let i = 0; i < 8; i++) {
      // Bottom files (a-h)
      const texFile = createCoordinateLabelTexture(FILES[i].toUpperCase(), theme.coordColor);
      const matFile = new THREE.MeshBasicMaterial({ map: texFile, transparent: true, depthWrite: false });
      const mBottom = new THREE.Mesh(coordGeo, matFile);
      mBottom.rotation.x = -Math.PI / 2;
      mBottom.position.set(i - 3.5, 0.075, 4.26);
      scene.add(mBottom);
      coordMeshes.push({ mesh: mBottom, label: FILES[i].toUpperCase() });

      // Top files (a-h) rotated for Black
      const mTop = new THREE.Mesh(coordGeo, matFile);
      mTop.rotation.x = -Math.PI / 2;
      mTop.rotation.z = Math.PI;
      mTop.position.set(i - 3.5, 0.075, -4.26);
      scene.add(mTop);
      coordMeshes.push({ mesh: mTop, label: FILES[i].toUpperCase() });

      // Left ranks (1-8)
      const texRank = createCoordinateLabelTexture(RANKS[i], theme.coordColor);
      const matRank = new THREE.MeshBasicMaterial({ map: texRank, transparent: true, depthWrite: false });
      const mLeft = new THREE.Mesh(coordGeo, matRank);
      mLeft.rotation.x = -Math.PI / 2;
      mLeft.position.set(-4.26, 0.075, 3.5 - i);
      scene.add(mLeft);
      coordMeshes.push({ mesh: mLeft, label: RANKS[i] });

      // Right ranks (1-8) rotated for Black
      const mRight = new THREE.Mesh(coordGeo, matRank);
      mRight.rotation.x = -Math.PI / 2;
      mRight.rotation.z = Math.PI;
      mRight.position.set(4.26, 0.075, 3.5 - i);
      scene.add(mRight);
      coordMeshes.push({ mesh: mRight, label: RANKS[i] });
    }

    const legalIndicatorsGroup = new THREE.Group();
    const piecesGroup = new THREE.Group();
    const arrowGroup = new THREE.Group();
    const particlesGroup = new THREE.Group();
    scene.add(legalIndicatorsGroup);
    scene.add(piecesGroup);
    scene.add(arrowGroup);
    scene.add(particlesGroup);

    const whiteMat = new THREE.MeshStandardMaterial({
      color: '#f5ebd8',
      roughness: 0.28,
      metalness: 0.04,
    });

    const blackMat = new THREE.MeshStandardMaterial({
      color: '#20242c',
      roughness: 0.26,
      metalness: 0.14,
    });

    const whiteExoticMat = new THREE.MeshStandardMaterial({
      color: '#f8e5b0',
      roughness: 0.22,
      metalness: 0.24,
    });

    const blackExoticMat = new THREE.MeshStandardMaterial({
      color: '#232b3e',
      roughness: 0.22,
      metalness: 0.32,
    });

    sceneRef.current = {
      scene,
      camera,
      renderer,
      controls,
      squareMeshes,
      highlightMeshes,
      legalIndicatorsGroup,
      piecesGroup,
      arrowGroup,
      particlesGroup,
      particles: [],
      frameMesh,
      coordMeshes,
      whiteMat,
      blackMat,
      whiteExoticMat,
      blackExoticMat,
      pieceStates: new Map(),
      targetCameraPos: null,
      prevFen: '',
    };

    // Raycasting with click-vs-drag check + right-click Chess.com arrow & square highlights
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;
    let rightDownSquare: Square | null = null;

    const raycastSquare = (clientX: number, clientY: number): Square | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const state = sceneRef.current;
      if (!state) return null;

      const pieceHits = raycaster.intersectObjects(state.piecesGroup.children, false);
      if (pieceHits.length > 0) {
        const sq = pieceHits[0].object.userData.square as Square | undefined;
        if (sq) return sq;
      }
      const squareHits = raycaster.intersectObjects(Array.from(state.squareMeshes.values()), false);
      if (squareHits.length > 0) {
        return (squareHits[0].object.userData.square as Square | undefined) || null;
      }
      return null;
    };

    const handleContextMenu = (e: MouseEvent) => e.preventDefault();

    const handlePointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
      if (e.button === 2) {
        rightDownSquare = raycastSquare(e.clientX, e.clientY);
        return;
      }
      if (sceneRef.current) {
        sceneRef.current.targetCameraPos = null;
      }
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (e.button === 2) {
        const fromSq = rightDownSquare;
        rightDownSquare = null;
        if (!fromSq) return;
        const toSq = raycastSquare(e.clientX, e.clientY) || fromSq;
        const color = getAnnotationColorFromEvent(e);
        if (fromSq === toSq) {
          onToggleHighlightRef.current?.(fromSq, color);
        } else {
          onToggleArrowRef.current?.(fromSq, toSq, color);
        }
        return;
      }

      const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
      const maxTapDist = e.pointerType === 'touch' ? 14 : 6;
      if (dist > maxTapDist) return; // User dragged to orbit camera

      onClearAnnotationsRef.current?.();
      if (!interactiveRef.current) return;
      const sq = raycastSquare(e.clientX, e.clientY);
      if (sq) {
        onSquareClickRef.current(sq);
      }
    };

    renderer.domElement.addEventListener('contextmenu', handleContextMenu);
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);

    // Resize observer
    const resizeObserver = new ResizeObserver(() => {
      if (!container || !sceneRef.current) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w === 0 || h === 0) return;
      sceneRef.current.camera.aspect = w / h;
      sceneRef.current.camera.updateProjectionMatrix();
      sceneRef.current.renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    // Animation loop
    let animId = 0;
    let lastTime = performance.now();

    const animate = (now: number) => {
      animId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const s = sceneRef.current;
      if (!s) return;

      // Smooth camera transition to preset
      if (s.targetCameraPos) {
        s.camera.position.lerp(s.targetCameraPos, Math.min(1, dt * 6.5));
        if (s.camera.position.distanceTo(s.targetCameraPos) < 0.05) {
          s.camera.position.copy(s.targetCameraPos);
          s.targetCameraPos = null;
        }
      }

      // Smooth piece movement animations
      for (const [, pState] of s.pieceStates) {
        if (pState.progress < 1) {
          pState.progress = Math.min(1, pState.progress + dt * 4.8);
          const ease = 1 - Math.pow(1 - pState.progress, 3);
          pState.mesh.position.lerpVectors(pState.fromPos, pState.toPos, ease);
          const dist = pState.fromPos.distanceTo(pState.toPos);
          if (dist > 0.1) {
            const arcHeight = pState.type === 'n' ? 0.68 : 0.25;
            pState.mesh.position.y = 0.08 + Math.sin(ease * Math.PI) * arcHeight;
          }
        } else {
          pState.mesh.position.copy(pState.toPos);
        }
      }

      // Update 3D capture sparks & atomic particles
      for (let i = s.particles.length - 1; i >= 0; i--) {
        const pt = s.particles[i];
        pt.life -= dt * 1.9;
        if (pt.life <= 0) {
          s.particlesGroup.remove(pt.mesh);
          pt.mesh.geometry.dispose();
          (pt.mesh.material as THREE.Material).dispose();
          s.particles.splice(i, 1);
        } else {
          pt.mesh.position.addScaledVector(pt.vel, dt);
          pt.vel.y -= 9.5 * dt;
          pt.mesh.scale.setScalar(Math.max(0.1, pt.life));
          (pt.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, pt.life);
        }
      }

      s.controls.update();
      s.renderer.render(s.scene, s.camera);
    };

    animId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(animId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('contextmenu', handleContextMenu);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Update theme colors dynamically
  useEffect(() => {
    const s = sceneRef.current;
    if (!s) return;

    (s.frameMesh.material as THREE.MeshStandardMaterial).color.set(theme.frameColor);
    for (const [, mesh] of s.squareMeshes) {
      const isLight = mesh.userData.isLight as boolean;
      (mesh.material as THREE.MeshStandardMaterial).color.set(
        isLight ? theme.lightSquare : theme.darkSquare
      );
    }

    const updatedTex = new Map<string, THREE.CanvasTexture>();
    for (const item of s.coordMeshes) {
      let tex = updatedTex.get(item.label);
      if (!tex) {
        tex = createCoordinateLabelTexture(item.label, theme.coordColor);
        updatedTex.set(item.label, tex);
      }
      const mat = item.mesh.material as THREE.MeshBasicMaterial;
      if (mat.map && mat.map !== tex) mat.map.dispose();
      mat.map = tex;
      mat.needsUpdate = true;
    }
  }, [theme]);

  // Update 3D piece texture skins dynamically
  useEffect(() => {
    const s = sceneRef.current;
    if (!s || !pieceSkin) return;
    applySkinToPieceMaterial(s.whiteMat, pieceSkin, 'w', false);
    applySkinToPieceMaterial(s.blackMat, pieceSkin, 'b', false);
    applySkinToPieceMaterial(s.whiteExoticMat, pieceSkin, 'w', true);
    applySkinToPieceMaterial(s.blackExoticMat, pieceSkin, 'b', true);
  }, [pieceSkin]);

  // Update camera preset / orientation
  useEffect(() => {
    const s = sceneRef.current;
    if (!s) return;

    const effectiveSide =
      cameraPreset === 'white'
        ? 'w'
        : cameraPreset === 'black'
        ? 'b'
        : orientation;

    if (cameraPreset === 'top') {
      s.targetCameraPos =
        effectiveSide === 'w'
          ? new THREE.Vector3(0, 12.0, 0.95)
          : new THREE.Vector3(0, 12.0, -0.95);
    } else if (cameraPreset === 'angled') {
      s.targetCameraPos =
        effectiveSide === 'w'
          ? new THREE.Vector3(5.2, 7.2, 7.5)
          : new THREE.Vector3(-5.2, 7.2, -7.5);
    } else {
      s.targetCameraPos =
        effectiveSide === 'w'
          ? new THREE.Vector3(0, 8.7, 8.5)
          : new THREE.Vector3(0, 8.7, -8.5);
    }
  }, [orientation, cameraPreset, cameraTrigger]);

  // Sync pieces on board with smooth animation
  useEffect(() => {
    const s = sceneRef.current;
    if (!s) return;

    const chess = createSafeChess(fen);
    const board = chess.board();
    const nextPieces: { key: string; sq: Square; type: AnyPieceSymbol; color: Color }[] = [];

    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const sq = `${FILES[f]}${RANKS[7 - r]}` as Square;
        const exotic = exoticPieces?.[sq];
        if (exotic) {
          nextPieces.push({ key: sq, sq, type: exotic.type, color: exotic.color });
          continue;
        }
        const cell = board[r][f];
        if (!cell) continue;
        nextPieces.push({ key: sq, sq, type: cell.type, color: cell.color });
      }
    }

    // Track previous pieces to match moved piece for smooth animation
    const prevList = Array.from(s.pieceStates.values());
    const matchedPrev = new Set<PieceAnimState>();
    const nextStates = new Map<string, PieceAnimState>();

    // First pass: exact same square, type, color
    const unmatchedNext: typeof nextPieces = [];
    for (const np of nextPieces) {
      const exact = prevList.find(
        (p) => !matchedPrev.has(p) && p.square === np.sq && p.type === np.type && p.color === np.color
      );
      if (exact) {
        matchedPrev.add(exact);
        nextStates.set(np.sq, exact);
      } else {
        unmatchedNext.push(np);
      }
    }

    // Second pass: moved piece (same color & type, or promoted pawn!)
    const stillUnmatched: typeof nextPieces = [];
    for (const np of unmatchedNext) {
      let moved = prevList.find(
        (p) => !matchedPrev.has(p) && p.type === np.type && p.color === np.color
      );
      if (!moved) {
        moved = prevList.find(
          (p) => !matchedPrev.has(p) && p.color === np.color && p.type === 'p'
        );
      }

      if (moved) {
        matchedPrev.add(moved);
        if (moved.type !== np.type) {
          moved.mesh.geometry = getPieceGeometry(np.type);
          const exoticPiece = isExoticType(np.type);
          moved.mesh.material = exoticPiece
            ? np.color === 'w'
              ? s.whiteExoticMat
              : s.blackExoticMat
            : np.color === 'w'
            ? s.whiteMat
            : s.blackMat;
          moved.type = np.type;
        }
        moved.fromPos = moved.mesh.position.clone();
        moved.toPos = squareToWorld(np.sq);
        moved.progress = 0;
        moved.square = np.sq;
        moved.mesh.userData.square = np.sq;
        nextStates.set(np.sq, moved);
      } else {
        stillUnmatched.push(np);
      }
    }

    // Remove captured / vanished pieces + spawn 3D spark bursts on capture
    const didBoardReset = s.prevFen === '' || Math.abs(prevList.length - nextPieces.length) >= 5;
    for (const old of prevList) {
      if (!matchedPrev.has(old)) {
        if (!didBoardReset && s.particles.length < 70) {
          const sparkColor = old.color === 'w' ? '#fbbf24' : '#38bdf8';
          for (let k = 0; k < 8; k++) {
            const pGeo = new THREE.SphereGeometry(0.065, 6, 6);
            const pMat = new THREE.MeshBasicMaterial({
              color: sparkColor,
              transparent: true,
              opacity: 1,
            });
            const pMesh = new THREE.Mesh(pGeo, pMat);
            pMesh.position.copy(old.mesh.position).add(new THREE.Vector3(0, 0.35, 0));
            const angle = (k / 8) * Math.PI * 2 + Math.random() * 0.4;
            const speed = 1.6 + Math.random() * 2.2;
            const vel = new THREE.Vector3(
              Math.cos(angle) * speed,
              2.2 + Math.random() * 2.4,
              Math.sin(angle) * speed
            );
            s.particlesGroup.add(pMesh);
            s.particles.push({ mesh: pMesh, vel, life: 0.75 });
          }
        }
        s.piecesGroup.remove(old.mesh);
      }
    }

    // Spawn newly created pieces (initial load or FEN jump)
    for (const np of stillUnmatched) {
      const geom = getPieceGeometry(np.type);
      const exoticPiece = isExoticType(np.type);
      const mat = exoticPiece
        ? np.color === 'w'
          ? s.whiteExoticMat
          : s.blackExoticMat
        : np.color === 'w'
        ? s.whiteMat
        : s.blackMat;
      const mesh = new THREE.Mesh(geom, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      const worldPos = squareToWorld(np.sq);
      mesh.position.copy(worldPos);
      // Black pieces face +Z (rotated PI around Y), White pieces face -Z
      mesh.rotation.y = np.color === 'b' ? Math.PI : 0;
      mesh.userData = { square: np.sq, color: np.color, type: np.type };
      s.piecesGroup.add(mesh);

      nextStates.set(np.sq, {
        mesh,
        type: np.type,
        color: np.color,
        square: np.sq,
        fromPos: worldPos.clone(),
        toPos: worldPos.clone(),
        progress: 1,
      });
    }

    s.pieceStates = nextStates;
    s.prevFen = fen;
  }, [fen, exoticPieces]);

  // Update highlights, legal moves, and best-move arrow
  useEffect(() => {
    const s = sceneRef.current;
    if (!s) return;

    // Reset square highlights (annotations take visual priority when user draws them)
    for (const [sq, hl] of s.highlightMeshes) {
      const mat = hl.material as THREE.MeshBasicMaterial;
      const ann = highlightedSquares[sq];
      if (ann) {
        mat.color.set(ANNOTATION_HEX[ann]);
        mat.opacity = 0.62;
      } else if (checkSquare === sq) {
        mat.color.set('#ef4444');
        mat.opacity = 0.65;
      } else if (selectedSquare === sq) {
        mat.color.set('#f59e0b');
        mat.opacity = 0.55;
      } else if (lastMove && (lastMove.from === sq || lastMove.to === sq)) {
        mat.color.set('#38bdf8');
        mat.opacity = 0.32;
      } else {
        mat.opacity = 0;
      }
    }

    // Clear old legal indicators
    while (s.legalIndicatorsGroup.children.length > 0) {
      const child = s.legalIndicatorsGroup.children[0] as THREE.Mesh;
      child.geometry.dispose();
      (child.material as THREE.Material).dispose();
      s.legalIndicatorsGroup.remove(child);
    }

    // Add legal move dots and capture rings
    for (const lm of legalMoves) {
      const pos = squareToWorld(lm.to);
      if (lm.isCapture) {
        const ringGeo = new THREE.RingGeometry(0.32, 0.44, 32);
        const ringMat = new THREE.MeshBasicMaterial({
          color: '#10b981',
          transparent: true,
          opacity: 0.85,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(pos.x, 0.088, pos.z);
        s.legalIndicatorsGroup.add(ring);
      } else {
        const dotGeo = new THREE.CircleGeometry(0.16, 24);
        const dotMat = new THREE.MeshBasicMaterial({
          color: '#10b981',
          transparent: true,
          opacity: 0.78,
          depthWrite: false,
        });
        const dot = new THREE.Mesh(dotGeo, dotMat);
        dot.rotation.x = -Math.PI / 2;
        dot.position.set(pos.x, 0.088, pos.z);
        s.legalIndicatorsGroup.add(dot);
      }
    }

    // Clear old best-move arrow
    while (s.arrowGroup.children.length > 0) {
      const child = s.arrowGroup.children[0] as THREE.Mesh;
      child.geometry.dispose();
      (child.material as THREE.Material).dispose();
      s.arrowGroup.remove(child);
    }

    const renderArrow3D = (from: string, to: string, colorHex: string, yHeight: number) => {
      const fromPos = squareToWorld(from);
      const toPos = squareToWorld(to);
      const dir = new THREE.Vector3().subVectors(toPos, fromPos);
      const totalLen = dir.length();
      if (totalLen <= 0.2) return;
      const headLen = 0.42;
      const shaftLen = Math.max(0.1, totalLen - headLen);
      const angle = Math.atan2(dir.x, dir.z);

      const arrowMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.88,
      });

      const shaftGeo = new THREE.CylinderGeometry(0.07, 0.07, shaftLen, 12);
      shaftGeo.rotateX(Math.PI / 2);
      const shaft = new THREE.Mesh(shaftGeo, arrowMat);
      const mid = fromPos.clone().addScaledVector(dir.clone().normalize(), shaftLen / 2);
      shaft.position.set(mid.x, yHeight, mid.z);
      shaft.rotation.y = angle;
      s.arrowGroup.add(shaft);

      const headGeo = new THREE.ConeGeometry(0.2, headLen, 16);
      headGeo.rotateX(Math.PI / 2);
      const head = new THREE.Mesh(headGeo, arrowMat.clone());
      const headPos = fromPos.clone().addScaledVector(dir.clone().normalize(), shaftLen + headLen / 2);
      head.position.set(headPos.x, yHeight, headPos.z);
      head.rotation.y = angle;
      s.arrowGroup.add(head);
    };

    // Render user right-click drawn Chess.com arrows + Best Move Arrow
    for (const arr of drawnArrows) {
      renderArrow3D(arr.from, arr.to, ANNOTATION_HEX[arr.color], 0.24);
    }
    if (bestMoveArrow) {
      renderArrow3D(bestMoveArrow.from, bestMoveArrow.to, '#22c55e', 0.3);
    }
  }, [selectedSquare, legalMoves, lastMove, checkSquare, bestMoveArrow, highlightedSquares, drawnArrows]);

  return (
    <div
      ref={containerRef}
      className="board-3d-canvas"
      aria-label="3D Chess Board"
    />
  );
};

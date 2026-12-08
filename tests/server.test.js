import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SERVER_PATH = path.resolve(__dirname, '../server/index.js');
const TEST_PORT = 3199;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;
const WS_URL = `ws://127.0.0.1:${TEST_PORT}/ws`;

function waitForServer(child) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Server start timeout')), 5000);
    child.stdout.on('data', (chunk) => {
      if (chunk.toString().includes('listening')) {
        clearTimeout(timer);
        resolve();
      }
    });
    child.stderr.on('data', (chunk) => {
      // keep stderr visible on failure
      console.error(chunk.toString());
    });
    child.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Server exited early with code ${code}`));
    });
  });
}

function connectWs() {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(WS_URL);
    const queue = [];
    const waiters = [];

    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString());
      if (waiters.length > 0) {
        const w = waiters.shift();
        w(msg);
      } else {
        queue.push(msg);
      }
    });

    const nextMsg = (timeoutMs = 3000) =>
      new Promise((res, rej) => {
        if (queue.length > 0) {
          res(queue.shift());
          return;
        }
        const t = setTimeout(() => rej(new Error('WS message timeout')), timeoutMs);
        waiters.push((msg) => {
          clearTimeout(t);
          res(msg);
        });
      });

    ws.on('open', () => resolve({ ws, nextMsg }));
    ws.on('error', reject);
  });
}

test('3D Chess Server HTTP + WebSocket multiplayer flow', async (t) => {
  const child = spawn(process.execPath, [SERVER_PATH], {
    env: { ...process.env, PORT: String(TEST_PORT) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  t.after(() => {
    child.kill();
  });

  await waitForServer(child);

  // 1. Health endpoint & static frontend
  const healthRes = await fetch(`${BASE_URL}/api/health`);
  assert.equal(healthRes.status, 200);
  const health = await healthRes.json();
  assert.equal(health.ok, true);

  const htmlRes = await fetch(`${BASE_URL}/`);
  assert.equal(htmlRes.status, 200);
  const html = await htmlRes.text();
  assert.match(html, /Grandmaster 3D Chess/);

  // 2. Room creation, join, moves, illegal move rejection, and checkmate (Fool's Mate)
  const p1 = await connectWs();
  const p2 = await connectWs();

  p1.ws.send(
    JSON.stringify({
      type: 'create_room',
      playerName: 'Alice',
      colorPref: 'w',
      timeControl: { id: 'blitz-5', label: '5 + 0 Blitz', initialSeconds: 300, incrementSeconds: 0 },
    })
  );
  const created = await p1.nextMsg();
  assert.equal(created.type, 'room_created');
  assert.equal(created.yourColor, 'w');
  assert.ok(created.roomCode);

  p2.ws.send(
    JSON.stringify({
      type: 'join_room',
      roomCode: created.roomCode,
      playerName: 'Bob',
    })
  );

  const start1 = await p1.nextMsg();
  const start2 = await p2.nextMsg();
  assert.equal(start1.type, 'game_start');
  assert.equal(start2.type, 'game_start');
  assert.equal(start2.yourColor, 'b');

  // Illegal move by White (e2-e5)
  p1.ws.send(JSON.stringify({ type: 'make_move', roomCode: created.roomCode, from: 'e2', to: 'e5' }));
  const errMsg = await p1.nextMsg();
  assert.equal(errMsg.type, 'error');

  // Play Fool's Mate: 1. f3 e5 2. g4 Qh4#
  const sequence = [
    { client: p1, from: 'f2', to: 'f3' },
    { client: p2, from: 'e7', to: 'e5' },
    { client: p1, from: 'g2', to: 'g4' },
    { client: p2, from: 'd8', to: 'h4' },
  ];

  for (const step of sequence) {
    step.client.ws.send(
      JSON.stringify({ type: 'make_move', roomCode: created.roomCode, from: step.from, to: step.to })
    );
    const m1 = await p1.nextMsg();
    const m2 = await p2.nextMsg();
    assert.equal(m1.type, 'move_made');
    assert.equal(m2.type, 'move_made');
  }

  const over1 = await p1.nextMsg();
  const over2 = await p2.nextMsg();
  assert.equal(over1.type, 'game_over');
  assert.equal(over1.result, '0-1');
  assert.equal(over1.reason, 'Checkmate');
  assert.equal(over2.result, '0-1');

  p1.ws.close();
  p2.ws.close();

  // 3. Quick Matchmaking pairing
  const q1 = await connectWs();
  const q2 = await connectWs();

  q1.ws.send(JSON.stringify({ type: 'quick_match', playerName: 'QuickA' }));
  const searching = await q1.nextMsg();
  assert.equal(searching.type, 'searching');

  q2.ws.send(JSON.stringify({ type: 'quick_match', playerName: 'QuickB' }));
  const qStart1 = await q1.nextMsg();
  const qStart2 = await q2.nextMsg();
  assert.equal(qStart1.type, 'game_start');
  assert.equal(qStart2.type, 'game_start');
  assert.notEqual(qStart1.yourColor, qStart2.yourColor);

  // Verify moves work inside paired Quick Match room
  const whiteQuick = qStart1.yourColor === 'w' ? q1 : q2;
  whiteQuick.ws.send(
    JSON.stringify({ type: 'make_move', roomCode: qStart1.roomCode, from: 'e2', to: 'e4' })
  );
  const qm1 = await q1.nextMsg();
  const qm2 = await q2.nextMsg();
  assert.equal(qm1.type, 'move_made');
  assert.equal(qm2.type, 'move_made');

  q1.ws.close();
  q2.ws.close();

  // 4. Variant room (Exotic Hybrid Clash) creates starting exotic pieces
  const v1 = await connectWs();
  const v2 = await connectWs();
  v1.ws.send(
    JSON.stringify({
      type: 'create_room',
      playerName: 'VarWhite',
      colorPref: 'w',
      variant: 'exotic_clash',
    })
  );
  const vCreated = await v1.nextMsg();
  assert.equal(vCreated.type, 'room_created');
  assert.equal(vCreated.variant, 'exotic_clash');
  assert.ok(vCreated.exoticPieces?.d1, 'Exotic Clash has hybrid pieces on starting squares');

  // 5. Spectator watches room & Chess960 generates randomized FEN
  v2.ws.send(JSON.stringify({ type: 'watch_room', roomCode: vCreated.roomCode, playerName: 'Watcher' }));
  const specJoin1 = await v1.nextMsg();
  const specJoin2 = await v2.nextMsg();
  assert.equal(specJoin2.isSpectator, true);
  assert.equal(specJoin2.spectatorCount, 1);
  assert.equal(specJoin1.spectatorCount, 1);

  v1.ws.close();
  v2.ws.close();

  const c960 = await connectWs();
  c960.ws.send(
    JSON.stringify({ type: 'create_room', playerName: 'BobbyF', colorPref: 'w', variant: 'chess960' })
  );
  const c960Room = await c960.nextMsg();
  assert.equal(c960Room.variant, 'chess960');
  assert.ok(c960Room.fen && c960Room.fen.includes('PPPPPPPP'), 'Chess960 valid FEN returned');
  c960.ws.close();
});

// HOSTING: the standalone-site backend for net.js — a room over PeerJS + a db over localStorage.
// Loaded only when transportMode() === 'peer' (never inside the Claude artifact).
import { createPeerRoom } from './peer-room.js';
import { createLocalDb } from './local-db.js';

export function createHosting() {
  const room = createPeerRoom();
  const db = createLocalDb({ room });
  room.pairing.resume();          // a stored pairing (reload, relaunch, …) reconnects by itself
  return { room, db };
}

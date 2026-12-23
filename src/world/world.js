// The playable planet. Contract: createWorld(scene, { quality }).
import * as THREE from 'three';
import { LANDMARKS } from '../data/lore.js';
import { continentAt, heightAt, regionAt, regionWeights } from './terrain.js';
import { SHARED } from './toon.js';
import { createGround, detailTexture } from './ground.js';
import { createSky } from './sky.js';
import { createWater } from './water.js';
import { createGrass, createMotes, createTrees, scatter } from './foliage.js';
import { createLandmarks, floatingIslands, wonders } from './landmarks.js';
import { createNpc } from './models.js';
import { drawMap } from './map.js';

export function createWorld(scene, { quality = 'high' } = {}) {
  const high = quality !== 'low', colliders = [];
  const detail = detailTexture();
  const sky = createSky(scene, high, detail), ground = createGround(scene, high, detail), water = createWater(scene, ground, sky, detail);
  const marks = createLandmarks(scene, colliders, high), blockers = wonders(scene, colliders, high), isles = floatingIslands(scene, high);
  const trees = createTrees(scene, scatter(blockers, colliders), high), grass = createGrass(scene, ground, sky, high), motes = createMotes(scene, high);

  const landmarks = {}, npcs = [];
  for (const l of LANDMARKS) {
    const position = new THREE.Vector3(l.pos[0], heightAt(l.pos[0], l.pos[1]), l.pos[1]);
    let npc = null;
    if (l.id === 'village' || l.id === 'sect') {
      const m = createNpc(l.id === 'village' ? 'elder' : 'master'); npc = m.group;
      npc.position.set(position.x + 1.5, heightAt(position.x + 1.5, position.z - 5), position.z - 5); npc.rotation.y = -0.2;
      scene.add(npc); npcs.push(m); colliders.push({ x: npc.position.x, z: npc.position.z, r: 0.5, h: 1.8 });
    }
    landmarks[l.id] = { ...l, position, npc };
  }
  const v = landmarks.village.position, spawnPoint = new THREE.Vector3(v.x, heightAt(v.x, v.z + 14), v.z + 14);
  const idle = { speed: 0, grounded: true, flying: false, attack: -1, combo: 0, hurt: 0, dead: 0, meditating: false }, rw = new Float32Array(4);
  let zone = 'none', timer = 0;

  function update(dt, elapsed, pos) {
    SHARED.uTime.value = elapsed; SHARED.uPlayer.value.copy(pos);
    if ((timer -= dt) <= 0) { // which mood is the player standing in
      timer = 0.3; const c = continentAt(pos.x, pos.z); zone = c || 'none';
      if (c === 'wasteland') { regionWeights(pos.x, pos.z, rw); if (rw[1] > 0.55) zone = 'mist'; else if (rw[0] > 0.55 && heightAt(pos.x, pos.z) > 13) zone = 'snow'; }
    }
    sky.update(dt, elapsed, pos, zone); water.update(dt, pos, zone); ground.update(pos.x, pos.z); trees.update(pos.x, pos.z);
    grass.update(dt, zone); motes.update(dt, zone, SHARED.uNight.value); marks.update(dt, elapsed, pos); isles.update(elapsed);
    for (let i = 0; i < npcs.length; i++) { const g = npcs[i].group, dx = pos.x - g.position.x, dz = pos.z - g.position.z, d = dx * dx + dz * dz; if (d > 14400) { g.visible = false; continue; } g.visible = true; if (d < 100) { const a = Math.atan2(dx, dz) - g.rotation.y; g.rotation.y += Math.atan2(Math.sin(a), Math.cos(a)) * Math.min(1, dt * 3); } npcs[i].update(dt, idle); }
  }
  update(0.016, 0, spawnPoint);
  return {
    update, heightAt, continentAt, regionAt, colliders, landmarks, spawnPoint, drawMap,
    setGateOpen: marks.setGateOpen, setTombCleared: marks.setTombCleared,
    setTimeOfDay: sky.setTimeOfDay, // extra: 0..1 (0.15 noon, 0.5 dusk, 0.8 night); handy for tests and cutscenes
  };
}

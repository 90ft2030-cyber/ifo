import { Vector3 } from 'three';

const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class CameraRig {
  constructor(g, camera) {
    this.g = g; this.cam = camera;
    this.yaw = 0; this.pitch = 0.28; this.dist = 6.5; this.wantDist = 6.5; this.clear = 6.5;
    this.focus = new Vector3(); this.trauma = 0; this.t = 0; this.idleLook = 9; this.kick = 0; this.pull = 0;
    this.dir = new Vector3(); this.look = new Vector3();
  }
  snap() { const p = this.g.player; this.focus.copy(p.pos); this.focus.y += 1.5; this.clear = this.dist; }
  shake(a) { this.trauma = Math.min(1, this.trauma + a); }
  /** Unit vector the camera looks along, flattened. */
  forward() { return { x: Math.sin(this.yaw), z: Math.cos(this.yaw) }; }

  update(dt, input) {
    const { player, world } = this.g;
    this.t += dt;
    if (input.lookX || input.lookY) this.idleLook = 0; else this.idleLook += dt;
    this.yaw = wrap(this.yaw - input.lookX);
    this.pitch = Math.max(-0.75, Math.min(1.35, this.pitch + input.lookY));
    if (input.zoom) this.wantDist = Math.max(3, Math.min(15, this.wantDist * 1.12 ** input.zoom));
    input.lookX = input.lookY = input.zoom = 0;

    // Without a hand on the camera, drift behind the hero while travelling.
    const sp = Math.hypot(player.vel.x, player.vel.z);
    if (!this.g.bosses.engaged && this.idleLook > (input.touchMode ? 0.7 : 1.8) && sp > 3 && input.lockWanted === false) {
      const d = wrap(Math.atan2(player.vel.x, player.vel.z) - this.yaw);
      if (Math.abs(d) < 2.4) this.yaw = wrap(this.yaw + d * Math.min(1, dt * (player.flying ? 1.5 : 1.0)));
    }

    this.pull = Math.max(0, this.pull - dt);
    // Keep a fighting boss in frame unless the player is steering the view.
    const foe = this.g.bosses.engaged ? this.g.bosses.current : null;
    if (foe && this.idleLook > 0.8) {
      const d = wrap(Math.atan2(foe.pos.x - player.pos.x, foe.pos.z - player.pos.z) - this.yaw);
      if (Math.abs(d) > 0.35) this.yaw = wrap(this.yaw + d * Math.min(1, dt * 2.4));
      this.pitch = damp(this.pitch, Math.max(this.pitch, 0.32), 1.5, dt);
    }
    const lock = player.lock;
    if (lock && this.idleLook > 0.35) {
      const d = wrap(Math.atan2(lock.pos.x - player.pos.x, lock.pos.z - player.pos.z) - this.yaw);
      this.yaw = wrap(this.yaw + d * (1 - Math.exp(-6 * dt)));
    }
    const far = this.wantDist + (lock && !this.g.bosses.engaged ? 0.9 : 0) + Math.min(1, this.pull) * 4.5 + (player.flying ? 2.2 : 0) + (this.g.bosses.engaged ? 2.2 : 0);
    this.dist = damp(this.dist, far, 5, dt);
    const f = this.focus, p = player.pos;
    const grip = player.dash > 0 ? 6 : 22; f.x = damp(f.x, p.x, grip, dt); f.z = damp(f.z, p.z, grip, dt);
    f.y = damp(f.y, p.y + 1.55, player.grounded ? 11 : 18, dt);
    if (Math.hypot(f.x - p.x, f.z - p.z) > 24) this.snap();

    const cp = Math.cos(this.pitch);
    const d = this.dir.set(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp);
    // Shorten the arm where terrain or a wide solid stands in the way.
    let clear = this.dist;
    for (let s = 0.8; s <= this.dist + 0.4; s += 0.5) {
      const x = f.x + d.x * s, y = f.y + d.y * s, z = f.z + d.z * s;
      if (y < world.heightAt(x, z) + 0.4 || y < 0.35 || this.g.solids.blocksView(x, y, z) || (foe && y < foe.pos.y + foe.height && Math.hypot(x - foe.pos.x, z - foe.pos.z) < foe.radius + 0.5)) { clear = Math.max(1.6, s - 0.6); break; }
    }
    this.clear = clear < this.clear ? damp(this.clear, clear, 26, dt) : damp(this.clear, clear, 4, dt);
    const c = this.cam;
    c.position.copy(f).addScaledVector(d, Math.min(this.clear, this.dist));
    const floor = Math.max(world.heightAt(c.position.x, c.position.z), 0) + 0.45;
    if (c.position.y < floor) c.position.y = floor;
    this.look.copy(f).addScaledVector(d, -6);
    c.lookAt(this.look);

    this.trauma = Math.max(0, this.trauma - dt * 1.9);
    const s = this.trauma * this.trauma, t = this.t * 38;
    c.rotateZ(s * 0.035 * Math.sin(t * 1.1)); c.rotateX(s * 0.028 * Math.sin(t * 1.37 + 1)); c.rotateY(s * 0.028 * Math.sin(t * 0.93 + 2));

    this.kick = damp(this.kick, player.flying ? Math.min(1, sp / 40) : player.speed > 9 ? 0.25 : 0, 5, dt);
    const fov = (c.aspect < 0.8 ? 70 : 58) + this.kick * 15 + s * 3;
    if (Math.abs(c.fov - fov) > 0.02) { c.fov = fov; c.updateProjectionMatrix(); }
  }

  /** Slow turn around the spawn point behind the title screen. */
  orbit(t, center) {
    const a = t * 0.045 + 2.4, r = 34;
    const x = center.x + Math.sin(a) * r, z = center.z + Math.cos(a) * r;
    this.cam.position.set(x, Math.max(this.g.world.heightAt(x, z), center.y, 0) + 11, z);
    this.cam.lookAt(center.x, center.y + 5, center.z);
  }
}

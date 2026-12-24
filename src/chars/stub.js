// CHARS stub (ENGINE-owned fallback): simple capsule figures implementing the CHARS contract.
import * as THREE from 'three';

export default async function createChars(G) {
  const list = new Set();
  function createAvatar(kind = 'heir') {
    const g = new THREE.Group();
    g.name = 'avatar:' + kind;
    const tall = kind === 'mourner' ? 1.25 : kind.startsWith('watcher') ? 1.08 : kind === 'rintu' || kind === 'child_moyna' ? 0.6 : 1;
    const col = kind === 'mourner' ? 0x050505 : kind.startsWith('watcher') ? 0xb8b4aa : kind === 'heir' ? 0x3a3f4a : 0x4a3a34;
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.2 * tall, 1.05 * tall, 4, 10), new THREE.MeshStandardMaterial({ color: col, roughness: 0.9 }));
    body.position.y = 0.75 * tall; body.castShadow = true;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.12 * tall, 14, 10), new THREE.MeshStandardMaterial({ color: kind === 'mourner' ? 0x000000 : 0xb79a80, roughness: 0.8 }));
    head.position.y = 1.55 * tall; head.castShadow = true;
    g.add(body, head);
    let light = null, t = 0, anim = 'idle';
    const av = {
      object3d: g, kind,
      setPose({ pos, yaw }) { if (pos) g.position.copy(pos); if (yaw !== undefined) g.rotation.y = yaw; },
      play(a) { anim = a; },
      setFlashlight(on) {
        if (on && !light) {
          light = new THREE.SpotLight(0xffe6c8, 14, 14, 0.45, 0.6, 1.6);
          light.position.set(0.15, 1.35, -0.1); light.target.position.set(0, 1.1, -3);
          g.add(light, light.target);
        }
        if (light) light.visible = !!on;
      },
      setVisible(b) { g.visible = !!b; },
      setGender() { },
      update(dt) { t += dt; body.position.y = 0.75 * tall + (anim === 'walk' || anim === 'run' ? Math.abs(Math.sin(t * 7)) * 0.03 : 0); },
      dispose() { g.removeFromParent(); list.delete(av); },
    };
    list.add(av);
    return av;
  }
  const done = (fn, ms = 1500) => setTimeout(() => fn && fn(), ms);
  return {
    stub: true,
    update(dt) { for (const a of list) a.update(dt); },
    createAvatar,
    watchers: {
      spawn(id, variant, anchorId, visibleTo = 'both') {
        const a = createAvatar('watcher:' + variant);
        const an = G.world?.anchors?.get?.(anchorId);
        if (an) a.setPose({ pos: an.pos, yaw: Number.isFinite(an.yaw) ? an.yaw : (an.rotY || 0) + Math.PI });
        a.object3d.userData.visibleTo = visibleTo;
        a.object3d.userData.ghostId = id;
        G.scene.add(a.object3d);
        return a;
      },
    },
    scare: {
      takenCloseup: (cb) => done(cb, 1800), handsInWater() { }, wetFootprints() { }, faceInMirror() { },
      flashFigure() { }, mourneReveal: (cb) => done(cb, 3000),
    },
  };
}

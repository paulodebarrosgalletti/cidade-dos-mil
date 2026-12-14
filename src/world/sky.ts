import * as THREE from 'three';
import { BASE, GeoBuilder, sharedMaterial } from './builder';
import { range, rng } from '../util/rng';

export interface Sky {
  sun: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  update(dt: number, focus: THREE.Vector3): void;
  setShadowSize(s: number): void;
}

export function buildSky(scene: THREE.Scene): Sky {
  const horizon = new THREE.Color('#f6d7b0');
  scene.fog = new THREE.Fog(horizon.clone().lerp(new THREE.Color('#bcd9ea'), 0.45), 140, 520);
  const skyGeo = new THREE.SphereGeometry(1200, 32, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color('#79b7e6') }, mid: { value: new THREE.Color('#b9daf0') }, bottom: { value: horizon } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 bottom; varying vec3 vP;
      void main(){ float h = vP.y; vec3 c = h > 0.12 ? mix(mid, top, smoothstep(0.12, 0.7, h)) : mix(bottom, mid, smoothstep(-0.02, 0.12, h));
      gl_FragColor = vec4(c, 1.0);
      #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(skyGeo, skyMat);
  sky.renderOrder = -1;
  scene.add(sky);

  const hemi = new THREE.HemisphereLight('#cfe6ff', '#7d9b5c', 1.25);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#ffd8a6', 2.6);
  const sunDir = new THREE.Vector3(-0.62, 0.52, 0.58).normalize();
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);
  const fill = new THREE.DirectionalLight('#b9d4ff', 0.35);
  fill.position.set(60, 40, -50);
  scene.add(fill);

  // nuvens
  const r = rng(99);
  const clouds: THREE.Mesh[] = [];
  for (let i = 0; i < 14; i++) {
    const b = new GeoBuilder();
    const n = 3 + Math.floor(r() * 3);
    for (let k = 0; k < n; k++) b.add(BASE.ico, '#ffffff', { x: k * 6 - n * 3 + range(r, -1, 1), y: range(r, -1, 1.5), z: range(r, -2, 2), sx: range(r, 8, 13), sy: range(r, 5, 7), sz: range(r, 7, 10) });
    const m = new THREE.Mesh(b.build()!, sharedMaterial);
    m.position.set(range(r, -500, 500), range(r, 85, 130), range(r, -500, 500));
    scene.add(m);
    clouds.push(m);
  }

  let size = 70;
  const setShadowSize = (s: number) => {
    size = s;
    const c = sun.shadow.camera;
    c.left = -s; c.right = s; c.top = s; c.bottom = -s; c.near = 1; c.far = 400;
    c.updateProjectionMatrix();
  };
  setShadowSize(size);
  const snap = new THREE.Vector3();
  return {
    sun, hemi, setShadowSize,
    update(dt, focus) {
      // sombra acompanha o foco (com passo fixo para não "tremer")
      const step = (size * 2) / sun.shadow.mapSize.x;
      snap.set(Math.round(focus.x / step) * step, 0, Math.round(focus.z / step) * step);
      sun.target.position.copy(snap);
      sun.position.copy(snap).addScaledVector(sunDir, 160);
      for (const c of clouds) {
        c.position.x += dt * 2.2;
        if (c.position.x > 560) c.position.x = -560;
      }
    },
  };
}

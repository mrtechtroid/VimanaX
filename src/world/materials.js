// Shader patches that add per-pixel detail on top of MeshStandardMaterial (lighting, fog and shadows stay stock).
import * as THREE from 'three';

// One baked, mipmapped value-noise tile (64 cells across) replaces per-pixel hashing: a single fetch per octave, and no distant shimmer.
function noiseTile(size = 256, cells = 64) {
  const d = new Uint8Array(size * size * 4), h = (x, y) => { const v = Math.sin((x % cells) * 127.1 + (y % cells) * 311.7) * 43758.5453; return v - Math.floor(v); };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const gx = x * cells / size, gy = y * cells / size, i = Math.floor(gx), j = Math.floor(gy), tx = (gx - i) ** 2 * (3 - 2 * (gx - i)), ty = (gy - j) ** 2 * (3 - 2 * (gy - j));
    const top = h(i, j) + (h(i + 1, j) - h(i, j)) * tx, bot = h(i, j + 1) + (h(i + 1, j + 1) - h(i, j + 1)) * tx;
    d.fill((top + (bot - top) * ty) * 255, (y * size + x) * 4, (y * size + x) * 4 + 4);
  }
  const t = new THREE.DataTexture(d, size, size); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
const tile = { value: noiseTile() };
const NOISE = `
uniform sampler2D uNoise; float vn(vec2 p){ return texture2D(uNoise, p / 64.0).r; }`;

/** Aerial perspective for every fogged material: haze pools in low ground and thins with altitude. Call once, before materials compile. */
export function installHeightHaze() {
  const C = THREE.ShaderChunk;
  C.fog_pars_vertex = '#ifdef USE_FOG\n varying float vFogDepth; varying vec3 vRay;\n#endif';
  C.fog_vertex = '#ifdef USE_FOG\n vFogDepth = -mvPosition.z; vRay = mvPosition.xyz * mat3(viewMatrix);\n#endif';
  C.fog_pars_fragment = C.fog_pars_fragment.replace('varying float vFogDepth;', 'varying float vFogDepth; varying vec3 vRay;');
  C.fog_fragment = C.fog_fragment.replace('gl_FragColor.rgb = mix', `#ifndef FOG_EXP2
    float hazeH = max(cameraPosition.y + vRay.y * 0.5, 0.0);
    fogFactor = max(fogFactor, 0.8 * (1.0 - exp(-length(vRay) / (fogFar * 0.5) * exp(-hazeH / 700.0))));
  #endif
  gl_FragColor.rgb = mix`);
}

/** Ground: multi-scale mottling, exposed rock with strata on steep faces, and a bump normal that fades with distance. */
export function terrainDetail(mat) {
  mat.onBeforeCompile = (s) => {
    s.uniforms.uNoise = tile;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying float vUp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.0)).xyz; vUp = normal.y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying float vUp;' + NOISE)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float dist = length(vViewPosition), near = 1.0 - smoothstep(80.0, 600.0, dist);
        float fine = vn(vW.xz * 1.7), mid = vn(vW.xz * 0.19), big = vn(vW.xz * 0.021);
        diffuseColor.rgb *= 0.82 + 0.2 * big + 0.16 * mid + 0.24 * fine * near;
        float steep = smoothstep(0.12, 0.34, 1.0 - vUp) * step(1.0, vW.y);
        float strata = vn(vec2(vW.y * 0.35 + mid * 3.0, big * 4.0));
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.11, 0.095, 0.08), vec3(0.27, 0.24, 0.2), strata), steep * 0.75);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        float bh = (vn(vW.xz * 0.45) * 0.6 + vn(vW.xz * 1.9) * 0.15) * (1.0 - smoothstep(60.0, 450.0, length(vViewPosition))) * step(0.5, vW.y);
        vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx);
        float det = dot(sx, r1);
        normal = normalize(abs(det) * normal - sign(det) * (dFdx(bh) * r1 + dFdy(bh) * r2));`);
  };
}

/** Foliage: canopy sways with a shared clock and each tree gets leafy colour breakup. */
export function foliage(mat, clock) {
  mat.onBeforeCompile = (s) => {
    s.uniforms.uTime = clock; s.uniforms.uNoise = tile;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; varying vec3 vLeaf;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 root = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        float bend = max(position.y - 3.0, 0.0) * 0.025;
        transformed.x += sin(uTime * 1.3 + root.x * 0.05) * bend; transformed.z += cos(uTime * 1.1 + root.z * 0.05) * bend;
        vLeaf = position;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLeaf;' + NOISE)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 0.65 + 0.7 * vn(vLeaf.xz * 2.3 + vLeaf.y * 1.7);');
  };
}

// Shared materials. Everything gets a soft rim light so characters pop off the background.
import * as THREE from 'three';
export const rimUniform = { color: { value: new THREE.Color('#ffe6c2') } }; // tinted per house

function patchRim(mat, rim, power) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uRimC = rimUniform.color; sh.uniforms.uFlash = mat.userData.flash;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uRimC; uniform vec4 uFlash;')
      .replace('#include <opaque_fragment>', `
        float rimF = pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), ${power.toFixed(2)});
        outgoingLight += uRimC * rimF * ${rim.toFixed(3)} * (0.45 + 0.55 * saturate(normal.y + 0.35));
        outgoingLight = mix(outgoingLight, uFlash.rgb, uFlash.a);
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => `rim${rim}_${power}`;
  return mat;
}
/** Character skin / fur / chitin. Uses vertex colours by default. mat.userData.flash.value.w = 0..1 hit-flash. */
export function charMat(o = {}) {
  const { rim = 0.5, rimPower = 2.6, sheen = 0, sheenColor = '#ffffff', vertexColors = true, ...rest } = o;
  const m = new THREE.MeshPhysicalMaterial({ roughness: 0.72, metalness: 0, vertexColors, ...rest });
  if (sheen) { m.sheen = sheen; m.sheenRoughness = 0.5; m.sheenColor = new THREE.Color(sheenColor); }
  m.userData.flash = { value: new THREE.Vector4(1, 1, 1, 0) };
  return patchRim(m, rim, rimPower);
}
const std = new Map();
/** Cached solid-colour material for props: matte('#c33'), matte('#c33',{roughness:.3,metalness:.6}) */
export function matte(color, o = {}) {
  const key = color + JSON.stringify(o);
  if (!std.has(key)) std.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0, ...o }));
  return std.get(key);
}
export const metal = (color = '#cfd4da') => matte(color, { roughness: 0.28, metalness: 0.85 });
export const glow = (color, i = 1.5) => matte(color, { emissive: color, emissiveIntensity: i, roughness: 0.5 });
export const glass = (color = '#dff3ff', opacity = 0.32) => matte(color, { transparent: true, opacity, roughness: 0.08, metalness: 0, depthWrite: false });

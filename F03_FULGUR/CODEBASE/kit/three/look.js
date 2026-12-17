// Shading look: standard view transform with a medium-high-contrast curve.
// Use with renderer.toneMapping = NoToneMapping; runs after OutputPass (display sRGB in, display sRGB out).
export function shadingLook(o = {}) {
  return {
    uniforms: { tDiffuse: { value: null }, g: { value: o.g ?? 1.28 }, sat: { value: o.sat ?? 1.0 }, vig: { value: o.vig ?? 0.0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `uniform sampler2D tDiffuse; uniform float g, sat, vig; varying vec2 vUv;
      vec3 sc(vec3 x){ x = clamp(x,0.0,1.0);
        vec3 lo = 0.5*pow(2.0*x, vec3(g)), hi = 1.0-0.5*pow(2.0*(1.0-x), vec3(g));
        return mix(lo, hi, step(0.5, x)); }
      void main(){ vec3 c = texture2D(tDiffuse,vUv).rgb; c = sc(c);
        float l = dot(c, vec3(0.2126,0.7152,0.0722)); c = mix(vec3(l), c, sat);
        vec2 d = vUv-0.5; d.x *= 0.75; c *= 1.0 - vig*smoothstep(0.25,0.75,length(d)*1.3);
        gl_FragColor = vec4(clamp(c,0.0,1.0),1.0); }`,
  };
}

// GTAO draws every mesh with a plain normal material (it ignores alpha), so the face sticker's
// see-through rectangle ends up in the AO buffer and shows as a pale "paper" patch. Hide stickers while GTAO runs.
export function gtaoSkipDecals(gtao, scene) {
  const orig = gtao.render.bind(gtao);
  gtao.render = (...a) => {
    const hid = []; scene.traverse((o) => { if (o.userData.decal && o.visible) { o.visible = false; hid.push(o); } });
    orig(...a); hid.forEach((o) => (o.visible = true));
  };
}

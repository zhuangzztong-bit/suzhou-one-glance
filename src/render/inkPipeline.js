import * as THREE from "three";

// Shared Suzhou Sunset-to-Blue-Hour procedural sky GLSL (used by both sky dome for reflections & post pass!)
const SKY_GLSL = `
  float s_hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float s_noise(vec2 p){
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(s_hash(i), s_hash(i + vec2(1.0, 0.0)), f.x),
               mix(s_hash(i + vec2(0.0, 1.0)), s_hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float s_fbm(vec2 p){
    float a = 0.5, v = 0.0;
    for (int i = 0; i < 5; i++) {
      v += a * s_noise(p);
      p = p * 2.03 + vec2(17.1, 9.4);
      a *= 0.5;
    }
    return v;
  }

  // Continuous Suzhou twilight sky driven by view direction & normalized time tNorm in [0, 1]
  // tNorm=0: Luminous crisp Pingjiang warm sunset (golden-apricot horizon -> clear ink-cerulean zenith)
  // tNorm=0.5: Xiangmen amber-rose dusk transition
  // tNorm=1.0: Jinji Lake clear blue hour (#152542 deep indigo zenith -> #264266 mid -> #B87B9C rose-lavender west glow)
  vec3 suzhouSky(vec3 dir, float tNorm, vec3 sunDir) {
    float e = clamp(dir.y, -0.15, 1.0);
    float dusk = smoothstep(0.10, 0.90, tNorm);
    float blueH = smoothstep(0.48, 1.0, tNorm);

    // Crisp luminous sunset palette (linear space)
    vec3 horWarm = vec3(0.84, 0.56, 0.30);   // radiant warm gold-apricot sunset horizon
    vec3 lowWarm = vec3(0.82, 0.72, 0.58);   // clean Xuan-paper warm mist
    vec3 midWarm = vec3(0.26, 0.40, 0.56);   // clear Jiangnan twilight cerulean
    vec3 zenWarm = vec3(0.085, 0.175, 0.32); // refined slate-indigo zenith

    // Clear poetic blue-hour palette
    vec3 horCool = vec3(0.46, 0.22, 0.36);   // rose-lavender twilight residue
    vec3 lowCool = vec3(0.16, 0.17, 0.32);   // soft twilight violet-blue
    vec3 midCool = vec3(0.048, 0.105, 0.23); // Jinji Lake blue-hour azure
    vec3 zenCool = vec3(0.012, 0.030, 0.088);// deep sapphire indigo

    vec3 hor = mix(horWarm, horCool, dusk);
    vec3 low = mix(lowWarm, lowCool, dusk);
    vec3 mid = mix(midWarm, midCool, dusk);
    vec3 zen = mix(zenWarm, zenCool, dusk);

    // Directional west-sky glow (sun sets in the west -X, creating warm rosy glow behind Gate of the Orient!)
    float westGlow = pow(max(0.0, dot(normalize(vec3(dir.x, 0.0, dir.z)), normalize(vec3(-0.96, 0.0, 0.22)))), 2.2);
    hor += mix(vec3(0.24, 0.12, 0.04), vec3(0.24, 0.10, 0.14), blueH) * westGlow * (1.0 - smoothstep(0.02, 0.38, e));

    vec3 c = mix(hor, low, smoothstep(-0.02, 0.085, e));
    c = mix(c, mid, smoothstep(0.085, 0.29, e));
    c = mix(c, zen, smoothstep(0.29, 0.74, e));

    // Silky painted Suzhou ink-wash clouds anchored to world view direction
    vec2 q = dir.xz / (max(e, 0.025) + 0.15);
    float n = s_fbm(q * 0.78 + vec2(4.2, 8.6));
    float band = smoothstep(0.02, 0.12, e) * (1.0 - smoothstep(0.46, 0.80, e));
    float cl = smoothstep(0.49, 0.65, n) * band;
    vec3 clRimWarm = vec3(0.92, 0.66, 0.40);
    vec3 clRimCool = vec3(0.48, 0.26, 0.38);
    vec3 clBodyWarm = vec3(0.36, 0.36, 0.44);
    vec3 clBodyCool = vec3(0.055, 0.095, 0.195);
    vec3 clCol = mix(mix(clRimWarm, clRimCool, dusk), mix(clBodyWarm, clBodyCool, dusk), smoothstep(0.52, 0.74, n));
    c = mix(c, clCol, cl * 0.62);

    // Subtle setting sun halo
    float sDot = max(dot(normalize(dir), normalize(sunDir)), 0.0);
    float sunHalo = pow(sDot, 22.0) * (0.42 * (1.0 - blueH * 0.72)) + pow(sDot, 200.0) * (0.50 * (1.0 - dusk));
    c += mix(vec3(1.0, 0.78, 0.48), vec3(0.90, 0.56, 0.64), dusk) * sunHalo;

    return c;
  }
`;

export function createSkyDome() {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTNorm: { value: 0 },
      uSunDir: { value: new THREE.Vector3(-0.85, 0.25, 0.35).normalize() },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTNorm;
      uniform vec3 uSunDir;
      varying vec3 vDir;
      ${SKY_GLSL}
      void main() {
        vec3 col = suzhouSky(normalize(vDir), uTNorm, uSunDir);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: true,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(7200, 32, 18), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -100;
  return { mesh, material: mat };
}

// Adapted 4-Pass Illustration Pipeline (origin: dotslashsimran/simcraft perspective-illusion, MIT)
export function createInkPipeline(renderer, width, height, overlayTexture) {
  const colorRT = new THREE.WebGLRenderTarget(width, height);
  const nrmRT = new THREE.WebGLRenderTarget(width, height);
  nrmRT.depthTexture = new THREE.DepthTexture(width, height, THREE.UnsignedIntType);
  const shdRT = new THREE.WebGLRenderTarget(width, height);
  const albRT = new THREE.WebGLRenderTarget(width, height);

  const frameRT = new THREE.WebGLRenderTarget(width, height);
  const accRT = new THREE.WebGLRenderTarget(width, height);

  const normalMat = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide });
  const shadowMat = new THREE.MeshLambertMaterial({ color: "#ffffff" });

  const postMat = new THREE.ShaderMaterial({
    uniforms: {
      tC: { value: colorRT.texture },
      tN: { value: nrmRT.texture },
      tD: { value: nrmRT.depthTexture },
      tS: { value: shdRT.texture },
      tA: { value: albRT.texture },
      invVP: { value: new THREE.Matrix4() },
      camRot: { value: new THREE.Matrix3() },
      camPos: { value: new THREE.Vector3() },
      sunDir: { value: new THREE.Vector3(-0.85, 0.25, 0.35).normalize() },
      res: { value: new THREE.Vector2(width, height) },
      near: { value: 0.25 },
      far: { value: 8500.0 },
      tNorm: { value: 0.0 },
      ink: { value: new THREE.Color("#141C24") }, // deep Suzhou pine-soot ink (linearized automatically by Color)
      dbg: { value: 0.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D tC, tN, tD, tS, tA;
      uniform mat4 invVP;
      uniform mat3 camRot;
      uniform vec3 camPos, sunDir, ink;
      uniform vec2 res;
      uniform float near, far, tNorm, dbg;
      varying vec2 vUv;

      ${SKY_GLSL}

      float lin(float d) {
        return near * far / max(0.0001, far - d * (far - near));
      }

      vec3 toSRGB(vec3 c) {
        return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
      }

      float ecol;
      float edgeAt(vec2 uv, float r, float cdens) {
        vec2 px = r / res;
        vec3 ac = texture2D(tA, uv).rgb;
        float dc = texture2D(tD, uv).r;
        bool skyC = dc > 0.99999;
        float zc = lin(dc);
        vec3 nc = texture2D(tN, uv).xyz * 2.0 - 1.0;
        float e = 0.0;
        ecol = 0.0;
        for (int k = 0; k < 4; k++) {
          float a = float(k) * 0.78539816;
          vec2 o = vec2(cos(a), sin(a)) * px;
          float d1 = texture2D(tD, uv + o).r;
          float d2 = texture2D(tD, uv - o).r;
          bool s1 = d1 > 0.99999;
          bool s2 = d2 > 0.99999;
          if (skyC != s1 || skyC != s2) { e = max(e, 0.92); continue; }
          if (skyC) continue;
          float z1 = lin(d1);
          float z2 = lin(d2);
          float kz = 1.0 + zc / 26.0;
          e = max(e, smoothstep(0.007 * kz, 0.024 * kz, abs(z1 + z2 - 2.0 * zc) / max(0.5, zc)));
          vec3 n1 = texture2D(tN, uv + o).xyz * 2.0 - 1.0;
          vec3 n2 = texture2D(tN, uv - o).xyz * 2.0 - 1.0;
          e = max(e, smoothstep(0.28, 0.56, 1.0 - min(dot(nc, n1), dot(nc, n2))));
          vec3 a1 = texture2D(tA, uv + o).rgb;
          vec3 a2 = texture2D(tA, uv - o).rgb;
          float dcol = max(length(a1 - ac), length(a2 - ac));
          ecol = max(ecol, smoothstep(0.08, 0.14, dcol) * cdens);
        }
        return e;
      }

      void main() {
        float d = texture2D(tD, vUv).r;
        bool isSky = d > 0.99999;
        float zl = lin(d);

        // Compute world ray and position
        vec4 fp = invVP * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
        fp /= fp.w;
        vec3 viewDir = normalize(fp.xyz - camPos);

        vec4 wp0 = invVP * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
        wp0 /= wp0.w;
        float foot = length(fwidth(wp0.xyz));
        // Fade fine internal colour lines when pixel footprint exceeds a few centimetres
        float cdens = 1.0 - smoothstep(0.04, 0.14, foot);
        // Ink stroke width adapts delicately from foreground architectural details to distant skyline
        float w = mix(1.22, 0.72, smoothstep(14.0, 280.0, zl)) * (res.x / 2160.0);
        float e = edgeAt(vUv, w, cdens);

        vec3 c = texture2D(tC, vUv).rgb;
        // Detect water plane & glowing fixtures (kept outside NOINK normal buffer!)
        vec4 nSample = texture2D(tN, vUv);
        bool hasNormal = (nSample.a > 0.05) && !isSky;

        // If pixel has no geometry in depth buffer, paint world-direction sky (unless water/glow already drew into colorRT!)
        // Water & glow are in colorRT but excluded from nrmRT -> detect via alpha/luminance of colorRT!
        if (!hasNormal) {
          // Pure sky pixels had clear color black in colorRT if skyDome wasn't hit; skyDome IS in colorRT!
          // So if isSky (depth==1.0), check whether skyDome or water was rendered: water is at y=0 so its color differs from pure sky
          // Wait: water IS visible in colorRT, so colorRT already has water AND skyDome!
          // For pure sky (above horizon or no water hit), re-evaluate crisp analytical suzhouSky so sky has zero banding!
          if (viewDir.y > 0.002) {
            // Keep bright GLOW pixels (lanterns, spire beacons) intact while sharpening pure sky
            float glowBright = max(c.r, max(c.g, c.b));
            vec3 anaSky = suzhouSky(viewDir, tNorm, sunDir);
            c = mix(anaSky, c, smoothstep(0.85, 1.15, glowBright));
          }
        }

        if (hasNormal) {
          vec3 nC = normalize(nSample.xyz * 2.0 - 1.0);
          vec3 nw = normalize(camRot * nC);
          vec3 an = abs(nw);
          float lit = texture2D(tS, vUv).r;
          float graze = smoothstep(0.14, 0.36, abs(nC.z));
          float thr = an.y > 0.7 ? 0.35 : 0.58;
          float sh = (1.0 - smoothstep(thr - 0.06, thr + 0.06, lit)) * graze;

          // Two-to-three value step cel shading: cool twilight shadow tint (warmer early, deeper indigo late)
          vec3 shadeTint = mix(vec3(0.70, 0.72, 0.82), vec3(0.56, 0.62, 0.78), smoothstep(0.25, 0.9, tNorm));
          // Do not darken strongly emissive lit windows / lanterns
          float lumC = dot(c, vec3(0.2126, 0.7152, 0.0722));
          float keepEmissive = 1.0 - smoothstep(0.62, 0.92, lumC);
          c *= mix(vec3(1.0), shadeTint, sh * 0.75 * keepEmissive);

          // World-space diagonal cast-shadow hatching (VISUAL_STYLE.md: 阴影的排线落在世界坐标)
          vec2 q = an.y > 0.7 ? wp0.xz : (an.x > an.z ? wp0.zy : wp0.xy);
          float hv = (q.x + q.y) * 5.2;
          float fw = fwidth(hv);
          float st = 1.0 - smoothstep(0.0, fw * 1.6 + 0.12, abs(fract(hv) - 0.5) - 0.30);
          float castOnly = smoothstep(0.18, 0.30, dot(nw, sunDir));
          float hatchOn = sh * castOnly * (1.0 - smoothstep(0.08, 0.18, fw)) * (1.0 - smoothstep(12.0, 55.0, zl));
          c = mix(c, c * vec3(0.78, 0.80, 0.88), st * hatchOn * 0.42 * keepEmissive);

          // Subtle Xuan-paper texture (宣纸颗粒, world-anchored, fades with distance so zero shimmer!)
          float paper = (s_noise(q * 3.4) - 0.5) * 0.032 * (1.0 - smoothstep(18.0, 110.0, zl));
          c += vec3(paper, paper * 0.96, paper * 0.88) * keepEmissive;

          // Atmospheric ink-wash mist: creates poetic Jiangnan depth separation between hero & far skyline
          float fogStart = mix(95.0, 480.0, smoothstep(0.32, 0.82, tNorm));
          float fogEnd = mix(920.0, 3800.0, smoothstep(0.32, 0.85, tNorm));
          float fogAmt = smoothstep(fogStart, fogEnd, zl) * mix(0.66, 0.72, tNorm);
          vec3 fogCol = suzhouSky(normalize(vec3(viewDir.x, max(0.012, viewDir.y * 0.25 + 0.045), viewDir.z)), tNorm, sunDir);
          c = mix(c, fogCol, fogAmt);

          // Refined Suzhou pine-soot ink outlines: delicate foreground accents, fading softly into mist
          float distInkFade = 1.0 - smoothstep(140.0, 1200.0, zl) * 0.82;
          float colW = an.y > 0.7 ? 0.22 : 0.62;
          float finalEdge = max(smoothstep(0.40, 0.72, e), smoothstep(0.42, 0.72, ecol) * colW);
          // Protect glowing lanterns & architectural lights from dark outlines
          finalEdge *= distInkFade * mix(1.0, 0.16, smoothstep(0.72, 1.02, lumC));
          vec3 inkTint = mix(ink, fogCol * 0.58, smoothstep(200.0, 1100.0, zl) * 0.72);
          c = mix(c, inkTint, finalEdge * 0.76);
        }

        // Selective soft golden/champagne bloom ONLY on bright lanterns, Xiangmen eaves & CBD lights (>0.86)
        vec3 gsum = vec3(0.0);
        for (int k = 0; k < 12; k++) {
          float a = float(k) * 2.399963;
          float r = (3.5 + float(k) * 2.1) * (res.x / 2160.0);
          vec3 sc = texture2D(tC, vUv + vec2(cos(a), sin(a)) * r / res).rgb;
          gsum += max(sc - vec3(0.86), vec3(0.0)) * (1.0 - float(k) / 14.0);
        }
        c += gsum * 0.125;

        // Gentle cinematic vignette & poetic Suzhou color grade (clean luminous ivory -> crisp blue-hour clarity)
        float vig = mix(1.0, 0.85, smoothstep(0.64, 1.18, length((vUv - 0.5) * vec2(1.55, 1.0))));
        c *= vig;
        float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = max(mix(vec3(lum), c, 1.08), vec3(0.0));
        c = c * c * (3.0 - 2.0 * c) * 0.18 + c * 0.82;

        if (dbg > 0.5 && dbg < 1.5) c = texture2D(tC, vUv).rgb;
        if (dbg >= 1.5 && dbg < 2.5) c = vec3(texture2D(tS, vUv).r);
        if (dbg >= 2.5 && dbg < 3.5) c = texture2D(tA, vUv).rgb;
        if (dbg >= 3.5) c = vec3(1.0 - e);

        gl_FragColor = vec4(toSRGB(clamp(c, 0.0, 1.0)), 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
  });

  const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const makeQuadScene = (mat) => {
    const sc = new THREE.Scene();
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    q.frustumCulled = false;
    sc.add(q);
    return sc;
  };

  const postScene = makeQuadScene(postMat);

  const accMat = new THREE.ShaderMaterial({
    uniforms: {
      t: { value: frameRT.texture },
      w: { value: 1.0 },
    },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: "uniform sampler2D t; uniform float w; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(t, vUv).rgb * w, 1.0); }",
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthTest: false,
    depthWrite: false,
  });
  const accScene = makeQuadScene(accMat);

  // Final output shader: blits accumulated frame + crisp anti-aliased title/OSM overlay (straight alpha)
  const outMat = new THREE.ShaderMaterial({
    uniforms: {
      tBase: { value: accRT.texture },
      tOverlay: { value: overlayTexture },
      uOverlayAlpha: { value: 0.0 },
    },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: `
      uniform sampler2D tBase;
      uniform sampler2D tOverlay;
      uniform float uOverlayAlpha;
      varying vec2 vUv;
      void main() {
        vec3 base = texture2D(tBase, vUv).rgb;
        if (uOverlayAlpha > 0.001) {
          vec4 ov = texture2D(tOverlay, vUv);
          float a = clamp(ov.a * uOverlayAlpha, 0.0, 1.0);
          base = mix(base, ov.rgb, a);
        }
        gl_FragColor = vec4(base, 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
  });
  const outScene = makeQuadScene(outMat);

  function renderFourPasses(scene, cam, sun, amb, registries, skyMesh, tNorm, target = null) {
    const { GLOW, NOINK } = registries;
    const prevAutoClear = renderer.autoClear;
    renderer.autoClear = true;

    // Pass 1: Lit Toon Color + Water Reflections + Sky Dome
    renderer.setRenderTarget(colorRT);
    renderer.setClearColor(0x000000, 1);
    renderer.clear();
    renderer.render(scene, cam);

    // Pass 2: Normals + Linearizable Depth (hide NOINK & sky dome)
    if (skyMesh) skyMesh.visible = false;
    for (const o of NOINK) o.visible = false;
    scene.overrideMaterial = normalMat;
    renderer.setRenderTarget(nrmRT);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(scene, cam);

    // Pass 3: Flat Albedo (no sun, hide GLOW & NOINK)
    for (const o of GLOW) o.visible = false;
    scene.overrideMaterial = null;
    sun.visible = false;
    const prevAmbInt = amb.intensity;
    amb.intensity = 2.4;
    renderer.setRenderTarget(albRT);
    renderer.setClearColor(0x000000, 1);
    renderer.clear();
    renderer.render(scene, cam);
    amb.intensity = prevAmbInt;
    sun.visible = true;

    // Pass 4: Crisp Sun-Only Shadow Mask (sun.intensity = 2 * PI per perspective-illusion spec!)
    const prevSunInt = sun.intensity;
    sun.intensity = 2 * Math.PI;
    amb.visible = false;
    scene.overrideMaterial = shadowMat;
    renderer.setRenderTarget(shdRT);
    renderer.setClearColor(0x000000, 1);
    renderer.clear();
    renderer.render(scene, cam);

    // Restore scene visibility & light intensities
    sun.intensity = prevSunInt;
    amb.visible = true;
    scene.overrideMaterial = null;
    for (const o of GLOW) o.visible = true;
    for (const o of NOINK) o.visible = true;
    if (skyMesh) skyMesh.visible = true;

    // Update post shader uniforms
    postMat.uniforms.near.value = cam.near;
    postMat.uniforms.far.value = cam.far;
    postMat.uniforms.tNorm.value = tNorm;
    postMat.uniforms.camPos.value.copy(cam.position);
    postMat.uniforms.sunDir.value.copy(sun.position).sub(sun.target.position).normalize();
    postMat.uniforms.invVP.value.copy(cam.matrixWorld).multiply(cam.projectionMatrixInverse);
    postMat.uniforms.camRot.value.setFromMatrix4(cam.matrixWorld);

    renderer.setRenderTarget(target);
    renderer.render(postScene, postCam);
    renderer.autoClear = prevAutoClear;
  }

  return {
    postMat,
    frameRT,
    accRT,
    accMat,
    accScene,
    outMat,
    outScene,
    postCam,
    renderFourPasses,
  };
}

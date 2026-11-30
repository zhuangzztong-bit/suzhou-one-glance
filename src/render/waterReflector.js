import * as THREE from "three";

// Real-time planar mirror camera reflector for y = 0 water plane (Pingjiang River, Outer Moat, Jinji Lake)
// Uses oblique near-clip-plane projection so underwater geometry never leaks into reflections!
export function createWaterReflector(renderer, width, height) {
  const rw = Math.max(256, Math.round(width * 0.5));
  const rh = Math.max(128, Math.round(height * 0.5));

  const renderTarget = new THREE.WebGLRenderTarget(rw, rh, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
  });

  const virtualCamera = new THREE.PerspectiveCamera();
  const textureMatrix = new THREE.Matrix4();
  const reflectorWorldPosition = new THREE.Vector3(0, 0, 0);
  const normal = new THREE.Vector3(0, 1, 0);
  const view = new THREE.Vector3();
  const target = new THREE.Vector3();
  const lookAtPosition = new THREE.Vector3();
  const clipPlane = new THREE.Vector4();
  const q = new THREE.Vector4();
  const rotationMatrix = new THREE.Matrix4();
  const cameraWorldPosition = new THREE.Vector3();

  const material = new THREE.ShaderMaterial({
    uniforms: {
      tReflect: { value: renderTarget.texture },
      uTextureMatrix: { value: textureMatrix },
      uTime: { value: 0 },
      uTNorm: { value: 0 },
      uCamPos: { value: new THREE.Vector3() },
      uSunDir: { value: new THREE.Vector3(-0.8, 0.25, 0.35).normalize() },
      uWaterDeep: { value: new THREE.Color("#29474A") },
      uWaterShallow: { value: new THREE.Color("#3E5D58") },
      uHorizonGlow: { value: new THREE.Color("#CF9E63") },
    },
    vertexShader: `
      uniform mat4 uTextureMatrix;
      varying vec4 vReflectUv;
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vReflectUv = uTextureMatrix * wp;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform sampler2D tReflect;
      uniform float uTime;
      uniform float uTNorm;
      uniform vec3 uCamPos;
      uniform vec3 uSunDir;
      uniform vec3 uWaterDeep;
      uniform vec3 uWaterShallow;
      uniform vec3 uHorizonGlow;
      varying vec4 vReflectUv;
      varying vec3 vWorldPos;

      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                   mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }

      void main() {
        vec3 V = normalize(uCamPos - vWorldPos);
        float dist = length(uCamPos - vWorldPos);

        // Adapt ripple frequency cleanly by scale (fine canal ripples in Pingjiang -> broad silky Jinji Lake waves)
        float isLake = smoothstep(2600.0, 3800.0, vWorldPos.x);
        float freq = mix(0.95, 0.14, isLake);
        float speed = mix(0.55, 0.34, isLake);

        // Multi-directional silky organic wavelets (eliminates any parallel grid aliasing at grazing angles!)
        vec2 wp = vWorldPos.xz;
        float nA = noise(vec2(wp.x * freq * 0.45, wp.y * freq * 1.65) + vec2(uTime * 0.12, -uTime * 0.20)) * 2.0 - 1.0;
        float nB = noise(vec2(wp.x * freq * 1.15 - wp.y * freq * 0.55, wp.y * freq * 1.35) + vec2(-uTime * 0.09, uTime * 0.16)) * 2.0 - 1.0;
        float distFade = 1.0 - smoothstep(16.0, mix(180.0, 1200.0, isLake), dist);
        float ripple = (nA * 0.62 + nB * 0.38) * distFade;

        vec2 projUv = vReflectUv.xy / max(0.0001, vReflectUv.w);
        vec2 distort = vec2(ripple * mix(0.0075, 0.0045, isLake), ripple * mix(0.0030, 0.0018, isLake));
        vec2 suv = clamp(projUv + distort, vec2(0.003), vec2(0.997));

        // Soft 5-tap reflection sample (extra softness at distance to prevent shimmering)
        float blurR = mix(0.0012, 0.0036, 1.0 - distFade);
        vec3 refl = texture2D(tReflect, suv).rgb * 0.40
                  + texture2D(tReflect, clamp(suv + vec2(blurR, 0.0), 0.003, 0.997)).rgb * 0.15
                  + texture2D(tReflect, clamp(suv - vec2(blurR, 0.0), 0.003, 0.997)).rgb * 0.15
                  + texture2D(tReflect, clamp(suv + vec2(0.0, blurR * 1.4), 0.003, 0.997)).rgb * 0.15
                  + texture2D(tReflect, clamp(suv - vec2(0.0, blurR * 1.4), 0.003, 0.997)).rgb * 0.15;

        // Water base color transitions from jade-teal Pingjiang (#355852) to clear blue-hour Jinji Lake (#122642)
        vec3 baseCol = mix(
          mix(uWaterDeep, uWaterShallow, 0.46 + 0.10 * ripple),
          vec3(0.038, 0.098, 0.205),
          smoothstep(0.45, 0.95, uTNorm) * (0.45 + 0.55 * isLake)
        );

        // Schlick Fresnel with rich silky mirror reflection for Pingjiang canal & Jinji Lake skyline
        float ndv = clamp(V.y, 0.0, 1.0);
        float fresnel = clamp(0.36 + 0.58 * pow(1.0 - ndv, 1.9), 0.36, 0.93);
        vec3 col = mix(baseCol, refl * 1.06, fresnel);

        // Subtle warm sunset / twilight specular shimmer
        vec3 N = normalize(vec3(ripple * 0.05, 1.0, ripple * 0.09));
        vec3 H = normalize(V + normalize(vec3(uSunDir.x, max(0.14, uSunDir.y), uSunDir.z)));
        float spec = pow(max(dot(N, H), 0.0), mix(44.0, 68.0, isLake));
        col += uHorizonGlow * spec * (0.34 - 0.14 * uTNorm);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.FrontSide,
  });

  function renderReflection(scene, camera, waterMesh, skyBackdropMesh, tNorm, sec, sunDir) {
    if (!waterMesh) return;
    waterMesh.visible = false;

    cameraWorldPosition.setFromMatrixPosition(camera.matrixWorld);
    rotationMatrix.extractRotation(camera.matrixWorld);

    // Mirror camera position & lookAt across y = 0 plane
    view.copy(cameraWorldPosition);
    view.y = -view.y;
    virtualCamera.position.copy(view);

    lookAtPosition.set(0, 0, -1).applyMatrix4(rotationMatrix).add(cameraWorldPosition);
    target.copy(lookAtPosition);
    target.y = -target.y;

    virtualCamera.up.set(0, 1, 0).applyMatrix4(rotationMatrix);
    virtualCamera.up.y = -virtualCamera.up.y;
    virtualCamera.up.negate();

    virtualCamera.fov = camera.fov;
    virtualCamera.aspect = camera.aspect;
    virtualCamera.near = camera.near;
    virtualCamera.far = camera.far;
    virtualCamera.lookAt(target);
    virtualCamera.updateMatrixWorld(true);
    // CRITICAL: explicitly sync matrixWorldInverse BEFORE building textureMatrix & oblique clip plane!
    // Otherwise sample 0 reuses the previous frame's matrixWorldInverse, breaking determinism & clipping reflections.
    virtualCamera.matrixWorldInverse.copy(virtualCamera.matrixWorld).invert();
    virtualCamera.updateProjectionMatrix();

    // Sync sky dome to virtual camera position so mirrored sky reflects accurately!
    if (skyBackdropMesh) {
      skyBackdropMesh.position.copy(virtualCamera.position);
      skyBackdropMesh.updateMatrixWorld();
    }

    // Build projective texture matrix cleanly from exact mirrored camera (no grazing oblique-clip distortion!)
    textureMatrix.set(
      0.5, 0.0, 0.0, 0.5,
      0.0, 0.5, 0.0, 0.5,
      0.0, 0.0, 0.5, 0.5,
      0.0, 0.0, 0.0, 1.0
    );
    textureMatrix.multiply(virtualCamera.projectionMatrix);
    textureMatrix.multiply(virtualCamera.matrixWorldInverse);

    const prevTarget = renderer.getRenderTarget();
    const prevAutoClear = renderer.autoClear;
    renderer.autoClear = true;
    renderer.setRenderTarget(renderTarget);
    renderer.clear();
    renderer.render(scene, virtualCamera);
    renderer.setRenderTarget(prevTarget);
    renderer.autoClear = prevAutoClear;

    // Restore sky dome to main camera position
    if (skyBackdropMesh) {
      skyBackdropMesh.position.copy(camera.position);
      skyBackdropMesh.updateMatrixWorld();
    }
    waterMesh.visible = true;

    material.uniforms.uTime.value = sec;
    material.uniforms.uTNorm.value = tNorm;
    material.uniforms.uCamPos.value.copy(camera.position);
    material.uniforms.uSunDir.value.copy(sunDir);
    // Shift horizon specular tint from warm sunset gold (#CF9E63) to blue-hour rose-champagne (#C99D99)
    material.uniforms.uHorizonGlow.value.set("#CF9E63").lerp(new THREE.Color("#D4A89B"), THREE.MathUtils.smoothstep(tNorm, 0.45, 0.95));
  }

  return { material, renderReflection, renderTarget };
}

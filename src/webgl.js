/**
 * WebGL particle/mesh background for 313Sports hero & CTA sections.
 * Uses Three.js for GPU-accelerated visuals.
 */

import * as THREE from 'three';

// ─────────────────────────────────────────────────────────────────────────────
// HERO CANVAS – animated particle field with connecting lines
// ─────────────────────────────────────────────────────────────────────────────
export function initHeroWebGL(canvasEl) {
  const renderer = new THREE.WebGLRenderer({ canvas: canvasEl, alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1000);
  camera.position.z = 80;

  // ── Particle geometry ──
  const PARTICLE_COUNT = 350;
  const positions = new Float32Array(PARTICLE_COUNT * 3);
  const velocities = [];

  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const x = (Math.random() - 0.5) * 200;
    const y = (Math.random() - 0.5) * 120;
    const z = (Math.random() - 0.5) * 80;
    positions[i * 3]     = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;
    velocities.push({
      x: (Math.random() - 0.5) * 0.06,
      y: (Math.random() - 0.5) * 0.06,
      z: (Math.random() - 0.5) * 0.02,
    });
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  const mat = new THREE.PointsMaterial({
    size: 1.4,
    color: 0xf0c228,
    transparent: true,
    opacity: 0.55,
    sizeAttenuation: true,
  });

  const particles = new THREE.Points(geo, mat);
  scene.add(particles);

  // ── Connection lines ──
  const lineMat = new THREE.LineBasicMaterial({
    color: 0xf0c228,
    transparent: true,
    opacity: 0.08,
  });
  const lineGeo = new THREE.BufferGeometry();
  const linePositions = new Float32Array(PARTICLE_COUNT * PARTICLE_COUNT * 6);
  lineGeo.setAttribute('position', new THREE.BufferAttribute(linePositions, 3));
  const lines = new THREE.LineSegments(lineGeo, lineMat);
  scene.add(lines);

  // ── Background gradient mesh ──
  const bgGeo = new THREE.PlaneGeometry(400, 250);
  const bgMat = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        float r1 = distance(vUv, vec2(0.7 + 0.05 * sin(uTime * 0.5), 0.35));
        float r2 = distance(vUv, vec2(0.25 + 0.04 * cos(uTime * 0.4), 0.65));
        float glow1 = smoothstep(0.55, 0.0, r1) * 0.18;
        float glow2 = smoothstep(0.45, 0.0, r2) * 0.10;
        vec3 col1 = vec3(0.94, 0.76, 0.16); // accent yellow
        vec3 col2 = vec3(0.12, 0.25, 0.55); // deep blue
        vec3 color = col1 * glow1 + col2 * glow2;
        gl_FragColor = vec4(color, (glow1 + glow2) * 0.9);
      }
    `,
  });
  const bgMesh = new THREE.Mesh(bgGeo, bgMat);
  bgMesh.position.z = -20;
  scene.add(bgMesh);

  // ── Mouse parallax ──
  const mouse = { x: 0, y: 0 };
  window.addEventListener('mousemove', (e) => {
    mouse.x = (e.clientX / window.innerWidth - 0.5) * 2;
    mouse.y = -(e.clientY / window.innerHeight - 0.5) * 2;
  });

  // ── Resize ──
  function resize() {
    const w = canvasEl.parentElement.offsetWidth;
    const h = canvasEl.parentElement.offsetHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize', resize);

  // ── Animate ──
  const clock = new THREE.Clock();
  let frameId;

  function animate() {
    frameId = requestAnimationFrame(animate);
    const elapsed = clock.getElapsedTime();

    bgMat.uniforms.uTime.value = elapsed;

    // Drift particles
    const pos = particles.geometry.attributes.position;
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      pos.array[i * 3]     += velocities[i].x;
      pos.array[i * 3 + 1] += velocities[i].y;
      pos.array[i * 3 + 2] += velocities[i].z;

      // Wrap edges
      if (pos.array[i * 3] >  100) pos.array[i * 3]     = -100;
      if (pos.array[i * 3] < -100) pos.array[i * 3]     =  100;
      if (pos.array[i * 3 + 1] >  60) pos.array[i * 3 + 1] = -60;
      if (pos.array[i * 3 + 1] < -60) pos.array[i * 3 + 1] =  60;
    }
    pos.needsUpdate = true;

    // Build connection lines
    const DIST_THRESHOLD = 22;
    let lineIdx = 0;
    for (let a = 0; a < PARTICLE_COUNT; a++) {
      for (let b = a + 1; b < PARTICLE_COUNT; b++) {
        const ax = pos.array[a * 3], ay = pos.array[a * 3 + 1];
        const bx = pos.array[b * 3], by = pos.array[b * 3 + 1];
        const dist = Math.sqrt((ax-bx)**2 + (ay-by)**2);
        if (dist < DIST_THRESHOLD) {
          linePositions[lineIdx++] = ax; linePositions[lineIdx++] = ay; linePositions[lineIdx++] = pos.array[a * 3 + 2];
          linePositions[lineIdx++] = bx; linePositions[lineIdx++] = by; linePositions[lineIdx++] = pos.array[b * 3 + 2];
        }
      }
    }
    lines.geometry.attributes.position.needsUpdate = true;
    lines.geometry.setDrawRange(0, lineIdx / 3);

    // Mouse parallax
    camera.position.x += (mouse.x * 8 - camera.position.x) * 0.05;
    camera.position.y += (mouse.y * 5 - camera.position.y) * 0.05;
    camera.lookAt(scene.position);

    // Slow rotation
    particles.rotation.y = elapsed * 0.015;

    renderer.render(scene, camera);
  }

  animate();

  // ── Error simulation – toggled by webgl-error-simulation feature flag ──
  let errorIntervalId = null;

  function startErrorSimulation() {
    if (errorIntervalId) return;
    cancelAnimationFrame(frameId);
    renderer.setClearColor(0x000000, 1);
    renderer.clear();

    // Throw a realistic WebGL error every 2s so LD Observability
    // captures multiple occurrences with full stack traces
    errorIntervalId = setInterval(() => {
      try {
        const nullGeometry = null;
        nullGeometry.attributes.position.needsUpdate = true;
      } catch (err) {
        const webglError = new Error(
          'WebGLRenderingContext: attempting to use a deleted object. ' +
          'BufferGeometry.attributes is null — particle system geometry was disposed unexpectedly.'
        );
        webglError.name = 'WebGLContextError';
        webglError.stack = err.stack;
        throw webglError;
      }
    }, 2000);
  }

  function stopErrorSimulation() {
    if (!errorIntervalId) return;
    clearInterval(errorIntervalId);
    errorIntervalId = null;
    renderer.setClearColor(0x000000, 0);
    animate();
  }

  // Returned function accepts an optional flag — true = toggle errors, false/undefined = full cleanup
  return ({ simulateError } = {}) => {
    if (simulateError === true)  { startErrorSimulation(); return; }
    if (simulateError === false) { stopErrorSimulation();  return; }
    // Full teardown
    cancelAnimationFrame(frameId);
    if (errorIntervalId) clearInterval(errorIntervalId);
    renderer.dispose();
    window.removeEventListener('resize', resize);
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// CTA CANVAS – flowing wave mesh
// ─────────────────────────────────────────────────────────────────────────────
export function initCtaWebGL(canvasEl) {
  const renderer = new THREE.WebGLRenderer({ canvas: canvasEl, alpha: true, antialias: false, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 500);
  camera.position.set(0, 20, 80);
  camera.lookAt(0, 0, 0);

  // Subdivided plane = wave mesh
  const geoWave = new THREE.PlaneGeometry(180, 100, 80, 45);
  geoWave.rotateX(-Math.PI / 4.5);

  const matWave = new THREE.ShaderMaterial({
    transparent: true,
    wireframe: true,
    uniforms: {
      uTime: { value: 0 },
      uAccent: { value: new THREE.Color(0xf0c228) },
    },
    vertexShader: `
      uniform float uTime;
      varying float vHeight;
      void main() {
        vec3 pos = position;
        float wave = sin(pos.x * 0.08 + uTime * 0.7) * 5.0
                   + cos(pos.y * 0.12 + uTime * 0.5) * 3.5
                   + sin((pos.x + pos.y) * 0.05 + uTime * 0.9) * 2.5;
        pos.z += wave;
        vHeight = (wave + 11.0) / 22.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uAccent;
      varying float vHeight;
      void main() {
        float alpha = mix(0.04, 0.22, vHeight);
        gl_FragColor = vec4(uAccent, alpha);
      }
    `,
  });

  const waveMesh = new THREE.Mesh(geoWave, matWave);
  scene.add(waveMesh);

  function resize() {
    const w = canvasEl.parentElement.offsetWidth;
    const h = canvasEl.parentElement.offsetHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize', resize);

  const clock = new THREE.Clock();
  let frameId;

  function animate() {
    frameId = requestAnimationFrame(animate);
    matWave.uniforms.uTime.value = clock.getElapsedTime();
    renderer.render(scene, camera);
  }
  animate();

  return () => {
    cancelAnimationFrame(frameId);
    renderer.dispose();
    window.removeEventListener('resize', resize);
  };
}

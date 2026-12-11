import * as THREE from 'three';
import { GLTFLoader } from 'https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/loaders/DRACOLoader.js';

const $ = (id) => document.getElementById(id);
const canvas = $('engineCanvas');
const cameraFeed = $('cameraFeed');
const hud = $('xrHud');
const toast = $('toast');
let renderer, scene, camera, session, cameraStream, mixer, actions = [], engineRoot, engineLoadPromise, playing = true, timer;
const partMeshes = new Map();
const xrPanelCanvas = document.createElement('canvas');
xrPanelCanvas.width = 640;
xrPanelCanvas.height = 1280;
const xrPanelContext = xrPanelCanvas.getContext('2d');
const xrPanelTexture = new THREE.CanvasTexture(xrPanelCanvas);
const xrPanel = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 1.24), new THREE.MeshBasicMaterial({ map: xrPanelTexture, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
xrPanel.renderOrder = 5;
// Keep the controls in their own fixed XR-space location; engineRoot is the only movable scene object.
xrPanel.position.set(-0.9, 1.36, -3.45);
xrPanel.updateMatrix();
xrPanel.matrixAutoUpdate = false;
const xrRaycaster = new THREE.Raycaster();
const xrControllers = [];
let engineScale = 1;
const partPatterns = {
  block: /V6_Engine_Block/i,
  heads: /Cylinder_Head_V6_Engine/i,
  covers: /Front_cover_V6_engine|Cover_2/i,
  oilPan: /Oil_pan_V6/i,
  intake: /Intake_Manifold_V6_Engine/i,
  airFilters: /Air_Filter_V6_Engine/i,
  exhaust: /Exhaust_Manifold/i,
  turbo: /Turbo_V6/i,
  hoses: /Hose_[12]/i,
  crankshaft: /V6_Engine_CrankShaft/i,
  crankBushings: /CrankShaft_Bushing/i,
  pulleys: /Belt_Wheel/i,
  pistons: /Piston_Head|Piston_Pin/i,
  rods: /Piston_arm/i,
  camshafts: /Cam_Shaft_V6_Engine/i,
  camRetainers: /Cam_S_retainer|ADDED_missing_cam_lobe/i,
  camBushings: /Cam_Shaft_Bushing/i,
  rockerArms: /Rocker_arm_\d+/i,
  rockerHardware: /Rocker_Arm_pin|Rocker_arm_wheel/i,
  springs: /Valve_Spring/i,
  valves: /Valve_V6_engine/i,
  fasteners: /91280A171_Medium-Strength_Class_8\.8_Steel_Hex_Head_Screw/i,
};
const clock = new THREE.Clock();

function drawXRPanel() {
  const ctx = xrPanelContext;
  const width = xrPanelCanvas.width;
  const height = xrPanelCanvas.height;
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = 'rgba(7,12,17,.92)';
  ctx.strokeStyle = 'rgba(109,227,236,.55)';
  ctx.lineWidth = 3;
  roundedRect(ctx, 8, 8, width - 16, height - 16, 28);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#6de3ec'; ctx.font = '700 28px Arial';
  ctx.fillText('V6 ENGINE · CONTROLS', 34, 58);
  ctx.fillStyle = '#a7bbc4'; ctx.font = '20px Arial';
  ctx.fillText('Hold both controller grips while aiming at engine to move', 34, 88);
  ctx.fillText('Panel stays fixed. Use a trigger to hide or show parts', 34, 114);
  Object.entries(partPatterns).forEach(([id], index) => {
    const button = document.querySelector(`[data-part="${id}"]`);
    const y = 138 + index * 43;
    const isVisible = button?.getAttribute('aria-pressed') === 'true';
    ctx.fillStyle = isVisible ? 'rgba(109,227,236,.16)' : 'rgba(255,255,255,.06)';
    ctx.strokeStyle = isVisible ? 'rgba(109,227,236,.48)' : 'rgba(255,255,255,.16)';
    roundedRect(ctx, 26, y, width - 52, 37, 9); ctx.fill(); ctx.stroke();
    const label = button?.dataset.label || id;
    ctx.fillStyle = isVisible ? '#bffaff' : '#f1c2aa';
    ctx.font = '600 20px Arial';
    ctx.fillText(`${isVisible ? 'HIDE' : 'SHOW'}  ${label}`, 42, y + 25, width - 84);
  });
  const footerY = 138 + Object.keys(partPatterns).length * 43 + 8;
  drawXRAction(ctx, 26, footerY, width - 52, 42, 'SHOW ALL PARTS', 'all');
  drawXRAction(ctx, 26, footerY + 52, width - 52, 42, 'BACK', 'back');
  drawXRAction(ctx, 26, footerY + 104, width - 52, 42, 'EXIT TO HOME', 'home');
  xrPanelTexture.needsUpdate = true;
}

function roundedRect(ctx, x, y, width, height, radius) {
  ctx.beginPath(); ctx.roundRect(x, y, width, height, radius);
}
function drawXRAction(ctx, x, y, width, height, label, action) {
  ctx.fillStyle = action === 'home' ? 'rgba(255,139,82,.24)' : 'rgba(109,227,236,.22)';
  ctx.strokeStyle = action === 'home' ? 'rgba(255,139,82,.7)' : 'rgba(109,227,236,.65)';
  ctx.lineWidth = 2; roundedRect(ctx, x, y, width, height, 10); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#f3f7f8'; ctx.font = '700 21px Arial'; ctx.textAlign = 'center';
  ctx.fillText(label, x + width / 2, y + 28); ctx.textAlign = 'left';
}

function activateXRPanelAt(uv) {
  const px = uv.x * xrPanelCanvas.width;
  const py = (1 - uv.y) * xrPanelCanvas.height;
  const index = Math.floor((py - 138) / 43);
  if (px >= 26 && px <= xrPanelCanvas.width - 26 && index >= 0 && index < Object.keys(partPatterns).length && (py - 138) % 43 <= 37) {
    const id = Object.keys(partPatterns)[index];
    setPartVisible(id, document.querySelector(`[data-part="${id}"]`)?.getAttribute('aria-pressed') !== 'true');
  } else {
    const footerY = 138 + Object.keys(partPatterns).length * 43 + 8;
    if (py >= footerY && py <= footerY + 42) showAllEngineParts();
    else if (py >= footerY + 52 && py <= footerY + 94) closeExperience();
    else if (py >= footerY + 104 && py <= footerY + 146) window.location.assign(new URL('./', window.location.href).href);
  }
  drawXRPanel();
}

function setupXRPanel() {
  scene.add(xrPanel);
  drawXRPanel();
  for (let index = 0; index < 2; index++) {
    const controller = renderer.xr.getController(index);
    controller.addEventListener('connected', (event) => { controller.userData.inputSource = event.data; });
    controller.addEventListener('disconnected', () => { controller.userData.inputSource = null; });
    controller.addEventListener('selectstart', () => {
      setTimeout(() => {
        const bothTriggersHeld = xrControllers.filter((item) => item.userData.inputSource?.gamepad?.buttons?.[0]?.pressed).length > 1;
        if (bothTriggersHeld) return;
        xrRaycaster.setFromXRController(controller);
        const hit = xrRaycaster.intersectObject(xrPanel, false)[0];
        const engineHit = xrRaycaster.intersectObject(engineRoot, true)[0];
        if (hit?.uv && (!engineHit || hit.distance < engineHit.distance)) activateXRPanelAt(hit.uv);
      }, 100);
    });
    const beam = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -4)]), new THREE.LineBasicMaterial({ color: 0x6de3ec, transparent: true, opacity: 0.72 }));
    controller.add(beam);
    scene.add(controller);
    xrControllers.push(controller);
  }
}

function placeExperienceAtInitialView(xrSession) {
  return new Promise((resolve) => {
    xrSession.requestAnimationFrame((_, frame) => {
      const referenceSpace = renderer.xr.getReferenceSpace();
      const pose = referenceSpace && frame.getViewerPose(referenceSpace);
      if (!pose) { resolve(); return; }

      const { position, orientation } = pose.transform;
      const viewerPosition = new THREE.Vector3(position.x, position.y, position.z);
      const viewerRotation = new THREE.Quaternion(orientation.x, orientation.y, orientation.z, orientation.w);
      const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(viewerRotation);
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(viewerRotation);

      // Set the engine once in front of the initial headset pose, then leave it in local-floor space.
      engineRoot.position.copy(viewerPosition).addScaledVector(forward, 1.45);
      engineRoot.position.y = Math.max(0.72, viewerPosition.y - 0.55);
      engineRoot.rotation.set(0, 0, 0);

      // Put the controls beside the engine and face them toward the initial viewer position.
      xrPanel.position.copy(viewerPosition).addScaledVector(forward, 2.55).addScaledVector(right, -0.72);
      xrPanel.position.y = Math.max(1.1, viewerPosition.y - 0.15);
      xrPanel.rotation.set(0, Math.atan2(-forward.x, -forward.z), 0);
      xrPanel.updateMatrix();
      resolve();
    });
  });
}

function updateEngineGrab() {
  if (!session || !engineRoot) return;
  const controllers = xrControllers.filter((controller) => controller.userData?.inputSource?.gamepad);
  // Trigger (button 0) is reserved for clicking panel controls. Require both grip/squeeze buttons to move the engine.
  const activeControllers = controllers.filter((controller) => controller.userData.inputSource.gamepad.buttons?.[1]?.pressed);
  if (activeControllers.length < 2) {
    engineRoot.userData.twoHandGrabOffset = null;
    return;
  }

  // The fixed control panel is never a grab target; only the engine can move.
  const aimedAtEngine = activeControllers.slice(0, 2).every((controller) => {
    xrRaycaster.setFromXRController(controller);
    const panelHit = xrRaycaster.intersectObject(xrPanel, false)[0];
    const engineHit = xrRaycaster.intersectObject(engineRoot, true)[0];
    return Boolean(engineHit && (!panelHit || engineHit.distance < panelHit.distance));
  });
  if (aimedAtEngine && !engineRoot.userData.twoHandGrabOffset) {
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    activeControllers[0].getWorldPosition(a);
    activeControllers[1].getWorldPosition(b);
    engineRoot.userData.twoHandGrabOffset = engineRoot.position.clone().sub(a.add(b).multiplyScalar(0.5));
  }
  if (engineRoot.userData.twoHandGrabOffset) {
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    activeControllers[0].getWorldPosition(a);
    activeControllers[1].getWorldPosition(b);
    engineRoot.position.copy(a.add(b).multiplyScalar(0.5)).add(engineRoot.userData.twoHandGrabOffset);
  }
}
const _controllerPoint = new THREE.Vector3();

function message(text) {
  toast.textContent = text;
  toast.classList.add('show');
  clearTimeout(timer);
  timer = setTimeout(() => toast.classList.remove('show'), 4500);
}
function updateStatus(status, hint) {
  $('statusText').textContent = status;
  $('hintText').textContent = hint;
}
function setPlayback(next) {
  playing = next;
  if (mixer) mixer.timeScale = playing ? 1 : 0;
  $('playLabel').textContent = playing ? 'PAUSE ENGINE' : 'PLAY ENGINE';
  $('playIcon').textContent = playing ? 'Ⅱ' : '▶';
  $('xrPlay').textContent = playing ? 'Ⅱ' : '▶';
  $('engineState').textContent = playing ? 'RUNNING' : 'PAUSED';
}
function collectPartMeshes(model) {
  for (const id of Object.keys(partPatterns)) partMeshes.set(id, []);
  model.traverse((object) => {
    if (!object.isMesh) return;
    for (const [id, pattern] of Object.entries(partPatterns)) {
      if (matchesPartName(object, pattern)) partMeshes.get(id).push(object);
    }
  });
  document.querySelectorAll('[data-part]').forEach((button) => {
    const count = partMeshes.get(button.dataset.part)?.length || 0;
    const label = button.dataset.label || button.textContent.trim();
    button.dataset.label = `${label} · ${count}`;
    button.textContent = `Hide ${button.dataset.label}`;
    button.disabled = count === 0;
    if (!count) button.title = 'No matching model parts were found.';
  });
}
function matchesPartName(object, pattern) {
  for (let node = object; node; node = node.parent) {
    if (pattern.test(node.name)) return true;
  }
  return false;
}
function setPartVisible(id, visible) {
  const meshes = partMeshes.get(id) || [];
  meshes.forEach((mesh) => { mesh.visible = visible; });
  const button = document.querySelector(`[data-part="${id}"]`);
  if (button) {
    button.classList.toggle('active', visible);
    button.setAttribute('aria-pressed', String(visible));
    const label = button.dataset.label || button.textContent.trim();
    button.dataset.label = label;
    button.textContent = `${visible ? 'Hide' : 'Show'} ${label}`;
  }
  drawXRPanel();
}
function showAllEngineParts() {
  for (const id of Object.keys(partPatterns)) setPartVisible(id, true);
  drawXRPanel();
}
function createRenderer() {
  if (renderer) return;
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType('local-floor');
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.01, 100);
  camera.position.set(2.7, 1.8, 3.7);
  camera.lookAt(0, 0, 0);
  scene.add(camera);
  scene.add(new THREE.HemisphereLight(0xd9f4ff, 0x26303b, 2.0));
  const key = new THREE.DirectionalLight(0xffe0c0, 3.0); key.position.set(3, 5, 4); scene.add(key);
  const fill = new THREE.DirectionalLight(0x7bdce9, 2.0); fill.position.set(-4, 1, -3); scene.add(fill);
  engineRoot = new THREE.Group();
  scene.add(engineRoot);
  setupXRPanel();
  renderer.setAnimationLoop((_, frame) => {
    const delta = Math.min(clock.getDelta(), 0.05);
    if (mixer) mixer.update(delta);
    updateEngineGrab();
    xrPanel.visible = Boolean(session);
    if (!session && !document.body.classList.contains('camera-mode')) engineRoot.rotation.y += delta * 0.12;
    renderer.render(scene, camera);
  });
}
async function loadEngine() {
  createRenderer();
  try {
    const loader = new GLTFLoader();
    const draco = new DRACOLoader();
    draco.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
    loader.setDRACOLoader(draco);
    loader.dracoLoader = draco;
    const gltf = await loader.loadAsync(new URL('assets/v6-engine.glb', import.meta.url).href);
    const model = gltf.scene;
    collectPartMeshes(model);
    model.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(model);
    const size = bounds.getSize(new THREE.Vector3());
    const center = bounds.getCenter(new THREE.Vector3());
    const maxDimension = Math.max(size.x, size.y, size.z) || 1;
    const scale = 1.05 / maxDimension;
    engineScale = scale;
    model.scale.setScalar(scale);
    model.position.sub(center.multiplyScalar(scale));
    engineRoot.add(model);
    mixer = new THREE.AnimationMixer(model);
    actions = gltf.animations.map((clip) => mixer.clipAction(clip));
    actions.forEach((action) => action.play());
    mixer.timeScale = playing ? 1 : 0;
    $('engineState').textContent = 'RUNNING';
    updateStatus('3D ENGINE READY', 'Choose Enter VR Headset or View on Mobile.');
    return true;
  } catch (error) {
    console.error('Could not load assets/v6-engine.glb', error);
    $('engineState').textContent = 'LOAD ERROR';
    updateStatus('ENGINE FAILED TO LOAD', 'Run the site from its launcher or an HTTPS host, then reload.');
    message('The 3D engine could not load. Check that assets/v6-engine.glb is present.');
    return false;
  }
}
async function startCameraPassthrough() {
  updateStatus('PREPARING MOBILE 3D VIEW', 'Loading the engine model before opening the camera.');
  if (engineLoadPromise && !(await engineLoadPromise)) {
    updateStatus('ENGINE MODEL UNAVAILABLE', 'Reload the page and check the internet connection, then try again.');
    message('The engine model did not load, so the camera view was not started.');
    return;
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    updateStatus('CAMERA UNAVAILABLE', 'Open this site over HTTPS in a browser with camera access.');
    message('Camera access needs localhost or HTTPS in a browser with a camera.'); return;
  }
  updateStatus('ALLOW CAMERA ACCESS', 'Choose Allow in the browser camera permission prompt.');
  message('Allow camera access to place the 3D engine in your room.');
  try {
    try { cameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false }); }
    catch { cameraStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false }); }
    cameraFeed.srcObject = cameraStream;
    await cameraFeed.play();
    cameraFeed.hidden = false;
    document.body.classList.add('camera-mode');
    document.body.appendChild(canvas);
    document.body.classList.remove('mobile-panel-open');
    $('mobilePanelToggle').setAttribute('aria-expanded', 'false');
    $('mobilePanelToggle').setAttribute('aria-label', 'Show engine parts panel');
    camera.position.set(0, 0, 0);
    camera.rotation.set(0, 0, 0);
    camera.fov = 48; camera.updateProjectionMatrix();
    engineRoot.scale.setScalar(1.25);
    engineRoot.position.set(0, 0, -2.1);
    engineRoot.rotation.set(0, 0, 0);
    resizeRendererView();
    hud.hidden = false;
    updateStatus('MOBILE 3D VIEW ACTIVE', 'The engine is in the camera view. Drag on it to rotate; use the three-dot button for part controls.');
  } catch (error) {
    console.error(error);
    if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
      updateStatus('CAMERA PERMISSION NEEDED', 'Allow camera access in browser settings, then press View on Mobile again.');
      message('Camera permission was blocked. Allow it in the browser, then try again.');
    } else {
      updateStatus('CAMERA START FAILED', 'Check that the camera is connected and not in use by another app.');
      message('Could not start the camera. Check that it is connected and available.');
    }
  }
}
async function enterExperience() {
  updateStatus('CHECKING VR HEADSET', 'Starting the headset experience. Use View on Mobile for phone camera passthrough.');
  if (!navigator.xr) {
    updateStatus('VR HEADSET NOT AVAILABLE', 'Use View on Mobile to see the engine with your phone camera.');
    message('VR is available on a supported headset. On a phone, choose View on Mobile.');
    return;
  }
  try {
    const arSupported = await navigator.xr.isSessionSupported('immersive-ar');
    const mode = arSupported ? 'immersive-ar' : (await navigator.xr.isSessionSupported('immersive-vr') ? 'immersive-vr' : null);
    if (!mode) {
      updateStatus('VR HEADSET NOT AVAILABLE', 'Use View on Mobile to see the engine with your phone camera.');
      message('No supported VR headset was found. Choose View on Mobile on a phone.');
      return;
    }
    session = await navigator.xr.requestSession(mode, {
      optionalFeatures: ['local-floor', 'bounded-floor', 'dom-overlay'],
      domOverlay: { root: hud }
    });
    await renderer.xr.setSession(session);
    await placeExperienceAtInitialView(session);
    engineRoot.userData.twoHandGrabOffset = null;
    // The control panel keeps its fixed scene anchor; only engineRoot responds to grab gestures.
    document.body.classList.add('in-xr');
    hud.hidden = false;
    xrPanel.visible = true;
    drawXRPanel();
    updateStatus(mode === 'immersive-ar' ? 'HEADSET PASSTHROUGH ACTIVE' : 'VR SESSION ACTIVE', 'The panel is fixed. Use triggers for part controls; hold both grips while aiming at the engine to move it.');
    session.addEventListener('end', finishXR, { once: true });
  } catch (error) {
    console.error(error);
    updateStatus('VR SESSION FAILED', 'Check headset browser permissions, then try Enter VR Headset again.');
    message('Could not start the headset experience. Use View on Mobile on a phone.');
  }
}
function finishXR() {
  document.body.classList.remove('in-xr');
  hud.hidden = true;
  xrPanel.visible = false;
  engineRoot.userData.twoHandGrabOffset = null;
  session = null;
  engineRoot.position.set(0, 0, 0);
  camera.position.set(2.7, 1.8, 3.7); camera.fov = 45; camera.lookAt(0, 0, 0); camera.updateProjectionMatrix();
  showAllEngineParts();
  updateStatus('3D ENGINE READY', 'Choose Enter VR Headset or View on Mobile.');
}
function closeExperience() {
  if (session) { session.end(); return; }
  if (cameraStream) cameraStream.getTracks().forEach((track) => track.stop());
  cameraStream = null; cameraFeed.srcObject = null; cameraFeed.hidden = true;
  document.body.classList.remove('camera-mode', 'mobile-panel-open'); hud.hidden = true;
  document.querySelector('.model-stage').appendChild(canvas);
  $('mobilePanelToggle').setAttribute('aria-expanded', 'false');
  $('mobilePanelToggle').setAttribute('aria-label', 'Show engine parts panel');
  engineRoot.position.set(0, 0, 0);
  engineRoot.scale.setScalar(1);
  engineRoot.rotation.set(0, 0, 0);
  camera.position.set(2.7, 1.8, 3.7); camera.fov = 45; camera.lookAt(0, 0, 0); camera.updateProjectionMatrix();
  showAllEngineParts();
  updateStatus('3D ENGINE READY', 'Choose Enter VR Headset or View on Mobile.');
  resizeRendererView();
}
document.querySelectorAll('[data-part]').forEach((button) => {
  button.dataset.label = button.textContent.trim();
  button.addEventListener('click', () => {
    const visible = button.getAttribute('aria-pressed') !== 'true';
    setPartVisible(button.dataset.part, visible);
  });
});
$('showAllParts').addEventListener('click', () => {
  showAllEngineParts();
});
$('enterButton').addEventListener('click', enterExperience);
$('mobileViewButton').addEventListener('click', startCameraPassthrough);
$('mobilePanelToggle').addEventListener('click', () => {
  const isOpen = document.body.classList.toggle('mobile-panel-open');
  $('mobilePanelToggle').setAttribute('aria-expanded', String(isOpen));
  $('mobilePanelToggle').setAttribute('aria-label', `${isOpen ? 'Hide' : 'Show'} engine parts panel`);
});
$('mobileExitButton').addEventListener('click', closeExperience);
$('playButton').addEventListener('click', () => setPlayback(!playing));
$('xrPlay').addEventListener('click', () => setPlayback(!playing));
$('backButton').addEventListener('click', closeExperience);
$('homeButton').addEventListener('click', () => window.location.assign(new URL('./', window.location.href).href));
function resizeRendererView() {
  if (!renderer || session) return;
  const mobileMode = document.body.classList.contains('camera-mode');
  if (mobileMode) {
    canvas.style.removeProperty('width');
    canvas.style.removeProperty('height');
  }
  const rect = mobileMode ? canvas.getBoundingClientRect() : null;
  const width = Math.max(1, Math.round(mobileMode ? rect.width : window.innerWidth));
  const height = Math.max(1, Math.round(mobileMode ? rect.height : window.innerHeight));
  renderer.setSize(width, height, !mobileMode);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}
let rotatePointerId = null;
let lastPointer = null;
canvas.addEventListener('pointerdown', (event) => {
  if (!document.body.classList.contains('camera-mode')) return;
  rotatePointerId = event.pointerId;
  lastPointer = { x: event.clientX, y: event.clientY };
  canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener('pointermove', (event) => {
  if (!document.body.classList.contains('camera-mode') || event.pointerId !== rotatePointerId || !lastPointer) return;
  const dx = event.clientX - lastPointer.x;
  const dy = event.clientY - lastPointer.y;
  engineRoot.rotation.y += dx * 0.01;
  engineRoot.rotation.x = THREE.MathUtils.clamp(engineRoot.rotation.x + dy * 0.008, -0.75, 0.75);
  lastPointer = { x: event.clientX, y: event.clientY };
});
function stopEngineDrag(event) {
  if (event.pointerId !== rotatePointerId) return;
  rotatePointerId = null;
  lastPointer = null;
}
canvas.addEventListener('pointerup', stopEngineDrag);
canvas.addEventListener('pointercancel', stopEngineDrag);
window.addEventListener('resize', resizeRendererView);
engineLoadPromise = loadEngine();





import * as THREE from 'three';
import { GLTFLoader } from 'https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/loaders/DRACOLoader.js';

const $ = (id) => document.getElementById(id);
const canvas = $('engineCanvas');
const cameraFeed = $('cameraFeed');
const hud = $('xrHud');
const toast = $('toast');
let renderer, scene, camera, session, cameraStream, mixer, actions = [], engineRoot, playing = true, timer;
const clock = new THREE.Clock();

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
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.01, 100);
  camera.position.set(2.7, 1.8, 3.7);
  camera.lookAt(0, 0, 0);
  scene.add(new THREE.HemisphereLight(0xd9f4ff, 0x26303b, 2.0));
  const key = new THREE.DirectionalLight(0xffe0c0, 3.0); key.position.set(3, 5, 4); scene.add(key);
  const fill = new THREE.DirectionalLight(0x7bdce9, 2.0); fill.position.set(-4, 1, -3); scene.add(fill);
  engineRoot = new THREE.Group();
  scene.add(engineRoot);
  renderer.setAnimationLoop((_, frame) => {
    const delta = Math.min(clock.getDelta(), 0.05);
    if (mixer) mixer.update(delta);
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
    model.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(model);
    const size = bounds.getSize(new THREE.Vector3());
    const center = bounds.getCenter(new THREE.Vector3());
    const maxDimension = Math.max(size.x, size.y, size.z) || 1;
    const scale = 1.65 / maxDimension;
    model.scale.setScalar(scale);
    model.position.sub(center.multiplyScalar(scale));
    engineRoot.add(model);
    mixer = new THREE.AnimationMixer(model);
    actions = gltf.animations.map((clip) => mixer.clipAction(clip));
    actions.forEach((action) => action.play());
    mixer.timeScale = playing ? 1 : 0;
    $('engineState').textContent = 'RUNNING';
    updateStatus('3D ENGINE READY', 'Select Enter VR for headset passthrough or the laptop camera.');
  } catch (error) {
    console.error('Could not load assets/v6-engine.glb', error);
    $('engineState').textContent = 'LOAD ERROR';
    updateStatus('ENGINE FAILED TO LOAD', 'Run the site from its launcher or an HTTPS host, then reload.');
    message('The 3D engine could not load. Check that assets/v6-engine.glb is present.');
  }
}
async function startCameraPassthrough() {
  if (!navigator.mediaDevices?.getUserMedia) {
    message('Camera access needs localhost or HTTPS in a browser with a camera.'); return;
  }
  try {
    try { cameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false }); }
    catch { cameraStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false }); }
    cameraFeed.srcObject = cameraStream;
    await cameraFeed.play();
    cameraFeed.hidden = false;
    document.body.classList.add('camera-mode');
    camera.position.set(0, 0, 0);
    camera.rotation.set(0, 0, 0);
    camera.fov = 50; camera.updateProjectionMatrix();
    engineRoot.position.set(0, 0, -2.5);
    engineRoot.rotation.set(0, 0, 0);
    hud.hidden = false;
    updateStatus('LAPTOP CAMERA ACTIVE', 'The 3D engine is centered over the live camera view.');
  } catch (error) {
    console.error(error);
    message(error.name === 'NotAllowedError' ? 'Allow camera access in your browser, then press Enter VR again.' : 'Could not start the camera. Check that it is connected and available.');
  }
}
async function enterExperience() {
  if (!navigator.xr) { await startCameraPassthrough(); return; }
  try {
    const arSupported = await navigator.xr.isSessionSupported('immersive-ar');
    const mode = arSupported ? 'immersive-ar' : (await navigator.xr.isSessionSupported('immersive-vr') ? 'immersive-vr' : null);
    if (!mode) { await startCameraPassthrough(); return; }
    session = await navigator.xr.requestSession(mode, {
      optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking', 'dom-overlay'],
      domOverlay: { root: hud }
    });
    await renderer.xr.setSession(session);
    engineRoot.position.set(0, 1.15, -1.7);
    engineRoot.rotation.set(0, 0, 0);
    document.body.classList.add('in-xr');
    hud.hidden = false;
    updateStatus(mode === 'immersive-ar' ? 'HEADSET PASSTHROUGH ACTIVE' : 'VR SESSION ACTIVE', 'Look around the animated 3D engine. Use Close to leave.');
    session.addEventListener('end', finishXR, { once: true });
  } catch (error) {
    console.error(error);
    if (!session) { message('Headset mode could not start. Trying the device camera instead.'); await startCameraPassthrough(); }
    else message('Could not start the headset experience.');
  }
}
function finishXR() {
  document.body.classList.remove('in-xr');
  hud.hidden = true;
  session = null;
  engineRoot.position.set(0, 0, 0);
  camera.position.set(2.7, 1.8, 3.7); camera.fov = 45; camera.lookAt(0, 0, 0); camera.updateProjectionMatrix();
  updateStatus('3D ENGINE READY', 'Select Enter VR to use headset passthrough or the laptop camera.');
}
function closeExperience() {
  if (session) { session.end(); return; }
  if (cameraStream) cameraStream.getTracks().forEach((track) => track.stop());
  cameraStream = null; cameraFeed.srcObject = null; cameraFeed.hidden = true;
  document.body.classList.remove('camera-mode'); hud.hidden = true;
  engineRoot.position.set(0, 0, 0);
  camera.position.set(2.7, 1.8, 3.7); camera.fov = 45; camera.lookAt(0, 0, 0); camera.updateProjectionMatrix();
  updateStatus('3D ENGINE READY', 'Select Enter VR to use headset passthrough or the laptop camera.');
}
$('enterButton').addEventListener('click', enterExperience);
$('playButton').addEventListener('click', () => setPlayback(!playing));
$('xrPlay').addEventListener('click', () => setPlayback(!playing));
$('exitButton').addEventListener('click', closeExperience);
window.addEventListener('resize', () => {
  if (!renderer || session) return;
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
});
loadEngine();






// Show feedback immediately while the browser waits for camera permission.
$('enterButton').addEventListener('click', () => updateStatus('STARTING MIXED REALITY', 'Allow camera access in the browser prompt.'), { capture: true });

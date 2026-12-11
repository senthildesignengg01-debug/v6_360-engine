import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';

const $ = (id) => document.getElementById(id);
const engineVideo = $('xrVideo');
const stageVideo = $('engine');
const cameraFeed = $('cameraFeed');
const cameraEngine = $('cameraEngine');
const hud = $('xrHud');
const toast = $('toast');
let renderer, scene, camera, session, cameraStream, playing = true, timer;

function message(text) {
  toast.textContent = text;
  toast.classList.add('show');
  clearTimeout(timer);
  timer = setTimeout(() => toast.classList.remove('show'), 4000);
}

function setPlayback(next) {
  playing = next;
  [engineVideo, stageVideo, cameraEngine].forEach((element) => {
    if (playing) element.play().catch(() => {});
    else element.pause();
  });
  $('playLabel').textContent = playing ? 'PAUSE ENGINE' : 'PLAY ENGINE';
  $('xrPlay').textContent = playing ? 'PAUSE' : 'PLAY';
}

function updateStatus(status, hint) {
  $('statusText').textContent = status;
  $('hintText').textContent = hint;
}

function initXRScene() {
  if (renderer) return;
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.xr.enabled = true;
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  Object.assign(renderer.domElement.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', zIndex: '4', pointerEvents: 'none' });
  document.body.appendChild(renderer.domElement);
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.01, 30);
  const texture = new THREE.VideoTexture(engineVideo);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, side: THREE.DoubleSide, toneMapped: false, depthWrite: false });
  const enginePlane = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.64), material);
  enginePlane.position.set(0, 1.15, -1.55);
  scene.add(enginePlane);
  renderer.setAnimationLoop(() => renderer.render(scene, camera));
}

async function startCameraPassthrough() {
  if (!navigator.mediaDevices?.getUserMedia) {
    message('Camera access is not available. Open this page on localhost or HTTPS in a browser with a camera.');
    return;
  }
  try {
    try {
      cameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
    } catch {
      cameraStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
    }
    cameraFeed.srcObject = cameraStream;
    await cameraFeed.play();
    await cameraEngine.play();
    cameraFeed.hidden = false;
    cameraEngine.hidden = false;
    hud.hidden = false;
    document.body.classList.add('camera-mode');
    updateStatus('LAPTOP CAMERA ACTIVE', 'The engine is overlaid on the live camera view. Move the overlay by moving the browser window.');
  } catch (error) {
    console.error(error);
    const explanation = error.name === 'NotAllowedError'
      ? 'Allow camera access in your browser, then press Enter VR again.'
      : 'Could not start the camera. Check that it is connected and not being used by another app.';
    message(explanation);
  }
}

async function enterExperience() {
  if (!navigator.xr) {
    await startCameraPassthrough();
    return;
  }
  try {
    const arSupported = await navigator.xr.isSessionSupported('immersive-ar');
    if (arSupported) {
      initXRScene();
      session = await navigator.xr.requestSession('immersive-ar', {
        optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking', 'dom-overlay'],
        domOverlay: { root: hud }
      });
      await engineVideo.play();
      await renderer.xr.setSession(session);
      document.body.classList.add('in-xr');
      hud.hidden = false;
      renderer.domElement.style.pointerEvents = 'auto';
      updateStatus('HEADSET PASSTHROUGH ACTIVE', 'Look around your room. Use Close to leave the experience.');
      session.addEventListener('end', finishXR, { once: true });
      return;
    }
    const vrSupported = await navigator.xr.isSessionSupported('immersive-vr');
    if (vrSupported) {
      initXRScene();
      session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'hand-tracking', 'dom-overlay'], domOverlay: { root: hud } });
      await engineVideo.play();
      await renderer.xr.setSession(session);
      document.body.classList.add('in-xr');
      hud.hidden = false;
      renderer.domElement.style.pointerEvents = 'auto';
      updateStatus('VR SESSION ACTIVE', 'Your browser does not expose passthrough; the engine is shown in the VR view.');
      session.addEventListener('end', finishXR, { once: true });
      return;
    }
    await startCameraPassthrough();
  } catch (error) {
    console.error(error);
    if (!session) {
      message('Headset mode could not start. Trying the device camera instead.');
      await startCameraPassthrough();
    } else {
      message('Could not start the headset experience.');
    }
  }
}

function finishXR() {
  document.body.classList.remove('in-xr');
  hud.hidden = true;
  renderer.domElement.style.pointerEvents = 'none';
  renderer.setAnimationLoop(null);
  session = null;
  updateStatus('READY TO ENTER', 'Select Enter VR to use headset passthrough or the laptop camera.');
}

function closeExperience() {
  if (session) {
    session.end();
    return;
  }
  if (cameraStream) cameraStream.getTracks().forEach((track) => track.stop());
  cameraStream = null;
  cameraFeed.srcObject = null;
  cameraFeed.hidden = true;
  cameraEngine.pause();
  cameraEngine.hidden = true;
  hud.hidden = true;
  document.body.classList.remove('camera-mode');
  updateStatus('READY TO ENTER', 'Select Enter VR to use headset passthrough or the laptop camera.');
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

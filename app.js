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
    if (mixer) mixer.update(delta); updateHeadsetControls(frame, delta);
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
    const scale = 1.05 / maxDimension;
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
    engineRoot.position.set(0, 0.88, -1.45);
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


// Mixed-reality part controls (match the Blender-exported node names).
const partSets = {
  'Engine covers': /front_cover|cover_2|oil_pan/i,
  'Cylinder heads': /cylinder_head_v6_engine/i,
  'Intake & air filter': /intake_manifold|air_filter/i,
  'Exhaust system': /exhaust_manifold|turbo_v6|hose_[12]/i,
  'Pistons & rods': /piston_head|piston_pin|piston_arm/i,
  Valvetrain: /cam_shaft|cam_s_retainer|rocker_arm|valve_spring|valve_v6_engine/i,
};
const partPanel = document.createElement('aside');
partPanel.setAttribute('aria-label', 'Engine part visibility');
Object.assign(partPanel.style, { position:'fixed', right:'16px', top:'82px', width:'min(220px,42vw)', maxHeight:'calc(100dvh - 110px)', overflowY:'auto', display:'flex', flexDirection:'column', gap:'7px', padding:'12px', border:'1px solid rgba(255,255,255,.18)', borderRadius:'14px', background:'rgba(7,12,17,.82)', color:'#e8f0f2', font:'10px monospace', pointerEvents:'auto', zIndex:'9', backdropFilter:'blur(16px)' });
const partTitle = document.createElement('p'); partTitle.textContent = 'ENGINE PARTS'; Object.assign(partTitle.style,{margin:'2px 3px 4px',color:'#a7bbc4',fontSize:'9px',letterSpacing:'.16em'}); partPanel.append(partTitle);
const partButtons = [];
function togglePart(pattern, visible) { engineRoot.traverse((obj) => { if (obj.isMesh && pattern.test(obj.name)) obj.visible = visible; }); }
for (const [label, pattern] of Object.entries(partSets)) {
  const button = document.createElement('button'); let visible = true; button.type='button'; button.textContent = 'Hide ' + label; button.setAttribute('aria-pressed','true');
  Object.assign(button.style,{minHeight:'39px',border:'1px solid rgba(109,227,236,.3)',borderRadius:'8px',padding:'7px 10px',background:'rgba(255,255,255,.07)',color:'#8cebf0',textAlign:'left',font:'600 10px monospace',cursor:'pointer',touchAction:'manipulation'});
  button.addEventListener('click',()=>{visible=!visible;togglePart(pattern,visible);button.textContent=(visible?'Hide ':'Show ')+label;button.setAttribute('aria-pressed',String(visible));}); partButtons.push(()=>{visible=true;togglePart(pattern,true);button.textContent='Hide '+label;button.setAttribute('aria-pressed','true');}); partPanel.append(button);
}
const showParts = document.createElement('button'); showParts.type='button'; showParts.textContent='Show all parts'; Object.assign(showParts.style,{minHeight:'39px',border:'1px solid rgba(109,227,236,.4)',borderRadius:'8px',padding:'7px 10px',background:'rgba(109,227,236,.17)',color:'#b5f5f5',font:'600 10px monospace',cursor:'pointer'}); showParts.addEventListener('click',()=>partButtons.forEach((reset)=>reset())); partPanel.append(showParts); hud.append(partPanel);
$('exitButton').textContent = 'BACK HOME ↩';


// Replace broad filters with complete, non-overlapping groups for every rendered GLB part.
const completePartSets = {
  'Engine block': /V6_Engine_Block/i,
  'Cylinder heads': /Cylinder_Head_V6_Engine/i,
  'Cylinder / front covers': /Front_cover_V6_engine|Cover_2/i,
  'Oil pan': /Oil_pan_V6/i,
  'Intake manifold': /Intake_Manifold_V6_Engine/i,
  'Air filters': /Air_Filter_V6_Engine/i,
  'Exhaust manifolds': /Exhaust_Manifold/i,
  'Turbochargers': /Turbo_V6/i,
  'Hoses': /Hose_[12]/i,
  'Crankshaft': /V6_Engine_CrankShaft/i,
  'Crankshaft bushings': /CrankShaft_Bushing/i,
  'Pulleys': /Belt_Wheel/i,
  'Pistons & pins': /Piston_Head|Piston_Pin/i,
  'Connecting rods': /Piston_arm/i,
  'Camshafts': /Cam_Shaft_V6_Engine/i,
  'Cam lobes / retainers': /Cam_S_retainer|ADDED_missing_cam_lobe/i,
  'Camshaft bushings': /Cam_Shaft_Bushing/i,
  'Rocker arms': /Rocker_arm_\d+/i,
  'Rocker pins / wheels': /Rocker_Arm_pin|Rocker_arm_wheel/i,
  'Valve springs': /Valve_Spring/i,
  'Valves': /Valve_V6_engine/i,
  'Bolts / fasteners': /Screw|Bolt|Fastener_Medium-Strength_Class_8\.8_Steel_Hex_Head_Screw/i,
};
partPanel.replaceChildren(); partButtons.length = 0;
const fullTitle = document.createElement('p'); fullTitle.textContent = 'ENGINE PARTS · 174 MESHES'; Object.assign(fullTitle.style,{margin:'2px 3px 4px',color:'#a7bbc4',fontSize:'9px',letterSpacing:'.12em'}); partPanel.append(fullTitle);
const completeButtons = [];
for (const [label, pattern] of Object.entries(completePartSets)) {
  let visible = true; const button = document.createElement('button'); button.type='button'; button.setAttribute('aria-pressed','true');
  const countMeshes = () => { let count=0; engineRoot.traverse((obj)=>{if(obj.isMesh && pattern.test(obj.name)) count++;}); return count; };
  const setLabel = () => { const count=countMeshes(); button.textContent=(visible?'Hide ':'Show ')+label+' · '+count; button.disabled=count===0; };
  Object.assign(button.style,{minHeight:'37px',border:'1px solid rgba(109,227,236,.3)',borderRadius:'8px',padding:'6px 9px',background:'rgba(255,255,255,.07)',color:'#8cebf0',textAlign:'left',font:'600 9px monospace',cursor:'pointer',touchAction:'manipulation'});
  button.addEventListener('click',()=>{visible=!visible;togglePart(pattern,visible);button.setAttribute('aria-pressed',String(visible));setLabel();});
  completeButtons.push(()=>{visible=true;togglePart(pattern,true);button.setAttribute('aria-pressed','true');setLabel();}); partPanel.append(button);
}
const showEverything = document.createElement('button'); showEverything.type='button'; showEverything.textContent='Show all parts'; Object.assign(showEverything.style,{minHeight:'37px',border:'1px solid rgba(109,227,236,.4)',borderRadius:'8px',padding:'6px 9px',background:'rgba(109,227,236,.17)',color:'#b5f5f5',font:'600 9px monospace',cursor:'pointer'}); showEverything.addEventListener('click',()=>completeButtons.forEach((reset)=>reset())); partPanel.append(showEverything);
const countRefresh = setInterval(()=>{if(engineRoot?.children.length){partPanel.querySelectorAll('button[aria-pressed]').forEach((button)=>button.dispatchEvent(new Event('refresh-label')));clearInterval(countRefresh);}},250);


// Populate accurate mesh counts once the GLB has finished loading.
const finalCountRefresh = setInterval(()=>{if(engineRoot?.children.length){const entries=Object.entries(completePartSets);partPanel.querySelectorAll('button[aria-pressed]').forEach((button,index)=>{const [label,pattern]=entries[index];let count=0;engineRoot.traverse((obj)=>{if(obj.isMesh&&pattern.test(obj.name))count++;});button.textContent=(button.getAttribute('aria-pressed')==='true'?'Hide ':'Show ')+label+' · '+count;button.disabled=count===0;});clearInterval(finalCountRefresh);}},250);


// Match component names on parent GLTF nodes as well as the render meshes below them.
function modelPartMatches(mesh, pattern) { for(let node=mesh; node; node=node.parent) if(pattern.test(node.name)) return true; return false; }
function setModelPartVisibility(pattern, visible) { engineRoot.traverse(obj=>{if(obj.isMesh&&modelPartMatches(obj,pattern))obj.visible=visible;}); }
partPanel.replaceChildren();
const verifiedTitle=document.createElement('p'); verifiedTitle.textContent='ENGINE PARTS'; Object.assign(verifiedTitle.style,{margin:'2px 3px 4px',color:'#a7bbc4',fontSize:'9px',letterSpacing:'.12em'}); partPanel.append(verifiedTitle);
const verifiedPartResets=[];
for(const [label,pattern] of Object.entries(completePartSets)){let visible=true;const button=document.createElement('button');button.type='button';button.setAttribute('aria-pressed','true');const countMeshes=()=>{let count=0;engineRoot.traverse(obj=>{if(obj.isMesh&&modelPartMatches(obj,pattern))count++;});return count;};const setLabel=()=>{const count=countMeshes();button.textContent=(visible?'Hide ':'Show ')+label+' · '+count;button.disabled=count===0;};Object.assign(button.style,{minHeight:'37px',border:'1px solid rgba(109,227,236,.3)',borderRadius:'8px',padding:'6px 9px',background:'rgba(255,255,255,.07)',color:'#8cebf0',textAlign:'left',font:'600 9px monospace',cursor:'pointer',touchAction:'manipulation'});button.addEventListener('click',()=>{visible=!visible;setModelPartVisibility(pattern,visible);button.setAttribute('aria-pressed',String(visible));setLabel();});verifiedPartResets.push(()=>{visible=true;setModelPartVisibility(pattern,true);button.setAttribute('aria-pressed','true');setLabel();});partPanel.append(button);}
const restoreAllParts=document.createElement('button');restoreAllParts.type='button';restoreAllParts.textContent='Show all parts';Object.assign(restoreAllParts.style,{minHeight:'37px',border:'1px solid rgba(109,227,236,.4)',borderRadius:'8px',padding:'6px 9px',background:'rgba(109,227,236,.17)',color:'#b5f5f5',font:'600 9px monospace',cursor:'pointer'});restoreAllParts.addEventListener('click',()=>verifiedPartResets.forEach(reset=>reset()));partPanel.append(restoreAllParts);
const refreshVerifiedPartCounts=setInterval(()=>{if(engineRoot?.children.length){let total=0,covered=0;engineRoot.traverse(obj=>{if(obj.isMesh){total++;if(Object.values(completePartSets).some(pattern=>modelPartMatches(obj,pattern)))covered++;}});partPanel.querySelectorAll('button[aria-pressed]').forEach((button,index)=>{const [label,pattern]=Object.entries(completePartSets)[index];let count=0;engineRoot.traverse(obj=>{if(obj.isMesh&&modelPartMatches(obj,pattern))count++;});button.textContent=(button.getAttribute('aria-pressed')==='true'?'Hide ':'Show ')+label+' · '+count;button.disabled=count===0;});verifiedTitle.textContent='ENGINE PARTS · '+covered+'/'+total+' MESHES';clearInterval(refreshVerifiedPartCounts);}},250);
const resetAllVerifiedParts=()=>verifiedPartResets.forEach(reset=>reset());$('exitButton').addEventListener('click',resetAllVerifiedParts,{capture:true});renderer.xr.addEventListener('sessionend',resetAllVerifiedParts);
// Headset-native 3D controls: these render in immersive VR even when DOM overlay is unavailable.
const xrPanelCanvas = document.createElement('canvas');
xrPanelCanvas.width = 640; xrPanelCanvas.height = 1300;
const xrPanelContext = xrPanelCanvas.getContext('2d');
const xrPanelTexture = new THREE.CanvasTexture(xrPanelCanvas);
const xrPanel = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 1.26), new THREE.MeshBasicMaterial({ map: xrPanelTexture, transparent: true, depthTest: false, side: THREE.DoubleSide }));
xrPanel.renderOrder = 1000; xrPanel.position.set(-0.72, 0, -1.15); xrPanel.visible = false;
const xrRaycaster = new THREE.Raycaster();
const xrControllers = [];
const xrHandDrag = { source: null, offset: new THREE.Vector3() };
const xrControllerPoint = new THREE.Vector3();
let xrPanelReady = false;
function drawWorldPartPanel() {
  const ctx = xrPanelContext, w = xrPanelCanvas.width, h = xrPanelCanvas.height;
  ctx.clearRect(0, 0, w, h); ctx.fillStyle = 'rgba(7,12,17,.94)'; ctx.strokeStyle = 'rgba(109,227,236,.7)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.roundRect(8, 8, w - 16, h - 16, 26); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#6de3ec'; ctx.font = '700 29px Arial'; ctx.fillText('V6 ENGINE · CONTROLS', 32, 53); ctx.fillStyle = '#b8c6cc'; ctx.font = '19px Arial'; ctx.fillText('Aim controller + trigger to select', 32, 82); ctx.fillText('Pinch/grip engine to move · thumbstick repositions', 32, 108);
  const entries = Object.entries(completePartSets);
  entries.forEach(([label], i) => { const button = partPanel.querySelectorAll('button[aria-pressed]')[i]; const y = 132 + i * 43; const visible = button?.getAttribute('aria-pressed') === 'true'; ctx.fillStyle = visible ? 'rgba(109,227,236,.16)' : 'rgba(255,139,82,.12)'; ctx.strokeStyle = visible ? 'rgba(109,227,236,.55)' : 'rgba(255,139,82,.4)'; ctx.beginPath(); ctx.roundRect(24,y,w-48,37,8); ctx.fill(); ctx.stroke(); ctx.fillStyle=visible?'#c8fbff':'#ffd0ba'; ctx.font='600 19px Arial'; ctx.fillText((visible?'HIDE  ':'SHOW  ')+label,40,y+25,w-80); });
  const y=132+entries.length*43+8; [['SHOW ALL PARTS',y,'all'],[playing?'PAUSE ENGINE':'PLAY ENGINE',y+49,'play'],['BACK HOME',y+98,'back']].forEach(([label,top,action])=>{ctx.fillStyle=action==='back'?'rgba(255,139,82,.25)':'rgba(109,227,236,.2)';ctx.strokeStyle=action==='back'?'rgba(255,139,82,.75)':'rgba(109,227,236,.65)';ctx.beginPath();ctx.roundRect(24,top,w-48,40,9);ctx.fill();ctx.stroke();ctx.fillStyle='#f3f7f8';ctx.font='700 20px Arial';ctx.textAlign='center';ctx.fillText(label,w/2,top+27);ctx.textAlign='left';}); xrPanelTexture.needsUpdate=true;
}
function hitWorldPanel(uv){const x=uv.x*xrPanelCanvas.width,y=(1-uv.y)*xrPanelCanvas.height,i=Math.floor((y-132)/43),entries=Object.entries(completePartSets);if(x>=24&&x<=616&&i>=0&&i<entries.length&&(y-132)%43<=37)partPanel.querySelectorAll('button[aria-pressed]')[i]?.click();else{const footer=132+entries.length*43+8;if(y>=footer&&y<=footer+40)restoreAllParts.click();else if(y>=footer+49&&y<=footer+89)$('xrPlay').click();else if(y>=footer+98&&y<=footer+138)$('exitButton').click();}drawWorldPartPanel();}
function setupHeadsetControls(){if(xrPanelReady||!renderer||!scene||!camera)return;xrPanelReady=true;scene.add(camera);camera.add(xrPanel);drawWorldPartPanel();for(let i=0;i<2;i++){const c=renderer.xr.getController(i);c.addEventListener('connected',e=>c.userData.inputSource=e.data);c.addEventListener('disconnected',()=>{c.userData.inputSource=null;c.userData.grabbing=false;});c.addEventListener('selectstart',()=>{xrRaycaster.setFromXRController(c);const hit=xrRaycaster.intersectObject(xrPanel,false)[0];if(hit?.uv)hitWorldPanel(hit.uv);});c.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(),new THREE.Vector3(0,0,-4)]),new THREE.LineBasicMaterial({color:0x6de3ec,transparent:true,opacity:.8})));scene.add(c);xrControllers.push(c);}}
function updateHeadsetControls(frame,delta){if(!session||!engineRoot||!frame)return;const ref=renderer.xr.getReferenceSpace();for(const source of session.inputSources){if(!source.hand||!ref)continue;const t=source.hand.get('thumb-tip'),i=source.hand.get('index-finger-tip');if(!t||!i)continue;const a=frame.getJointPose(t,ref),b=frame.getJointPose(i,ref);if(!a||!b)continue;const p1=new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().fromArray(a.transform.matrix)),p2=new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().fromArray(b.transform.matrix)),pinch=p1.distanceTo(p2)<.04,mid=p1.add(p2).multiplyScalar(.5);if(pinch&&!xrHandDrag.source&&mid.distanceTo(engineRoot.position)<.9){xrHandDrag.source=source;xrHandDrag.offset.copy(engineRoot.position).sub(mid);}if(pinch&&xrHandDrag.source===source)engineRoot.position.copy(mid).add(xrHandDrag.offset);if(!pinch&&xrHandDrag.source===source)xrHandDrag.source=null;}for(const c of xrControllers){const pad=c.userData.inputSource?.gamepad;if(!pad)continue;c.getWorldPosition(xrControllerPoint);const grip=Boolean(pad.buttons?.[1]?.pressed);if(grip&&!c.userData.grabbing&&xrControllerPoint.distanceTo(engineRoot.position)<1){c.userData.grabbing=true;c.userData.grabOffset=engineRoot.position.clone().sub(xrControllerPoint);}if(grip&&c.userData.grabbing)engineRoot.position.copy(xrControllerPoint).add(c.userData.grabOffset);if(!grip)c.userData.grabbing=false;if(!grip&&!xrHandDrag.source){const a=pad.axes||[],x=Math.abs(a[2]||0)>.16?a[2]:(Math.abs(a[0]||0)>.16?a[0]:0),z=Math.abs(a[3]||0)>.16?a[3]:(Math.abs(a[1]||0)>.16?a[1]:0);engineRoot.position.x-=x*delta*.8;engineRoot.position.z+=z*delta*.8;}}}
renderer.xr.addEventListener('sessionstart',()=>{setupHeadsetControls();xrPanel.visible=true;drawWorldPartPanel();});
renderer.xr.addEventListener('sessionend',()=>{xrPanel.visible=false;xrHandDrag.source=null;});

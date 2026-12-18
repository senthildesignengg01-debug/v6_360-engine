import * as THREE from 'three';
import { GLTFLoader } from 'https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/loaders/DRACOLoader.js';


const $ = (id) => document.getElementById(id);
const canvas = $('engineCanvas');
const hud = $('xrHud');
const toast = $('toast');
let renderer, scene, camera, session, mixer, actions = [], engineRoot, engineLoadPromise, placementReticle, hitTestSource, hitTestPose, hitTestResult, arAnchor, arPlacementActive = false, arPlaced = false, xrPanelHidden = false, engineHalfHeight = 0.5, playing = true, timer;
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
let engineAssembly = null, explodedComponents = [], engineFxObjects = [], engineExploded = false, assemblyAnimating = false, assemblyElapsed = 0;
let partNameSprite = null, partNameCanvas = null, partNameContext = null, partNameTexture = null, currentPartName = '', partNameFrame = 0;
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




const clock=new THREE.Clock();const combustionMaterials=[];const combustionCameraWorld=new THREE.Vector3();function applyCombustionVolumes(model){model.traverse(object=>{if(!object.isMesh||!/^FX_Flame_/.test(object.name))return;object.geometry=object.geometry.clone();const p=object.geometry.attributes.position;let minZ=Infinity;for(let i=0;i<p.count;i++)minZ=Math.min(minZ,p.getZ(i));for(let i=0;i<p.count;i++)p.setZ(i,minZ+(p.getZ(i)-minZ)*1.35);p.needsUpdate=true;object.geometry.computeBoundingBox();const bounds=object.geometry.boundingBox;const material=new THREE.ShaderMaterial({uniforms:{uTime:{value:0},uPhase:{value:(({FX_Flame_L1:0,FX_Flame_R2:1,FX_Flame_R1:2,FX_Flame_L3:3,FX_Flame_L2:4,FX_Flame_R3:5})[object.name]||0)/6},uCameraLocal:{value:new THREE.Vector3()},uMin:{value:bounds.min.clone()},uMax:{value:bounds.max.clone()}},vertexShader:'varying vec3 vLocalPosition;void main(){vLocalPosition=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',fragmentShader:['precision highp float;','uniform float uTime;uniform float uPhase;uniform vec3 uCameraLocal;uniform vec3 uMin;uniform vec3 uMax;varying vec3 vLocalPosition;','float h(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}','float n(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}','void main(){float cycle=fract(uTime*0.82+uPhase);float ignitionFlash=exp(-pow((cycle-0.105)/0.055,2.0));float combustionPulse=clamp(ignitionFlash+0.28*exp(-cycle*5.2),0.0,1.0);float smokePulse=0.24+0.76*exp(-max(cycle-0.10,0.0)*2.1);vec3 ray=normalize(vLocalPosition-uCameraLocal),inv=1.0/ray;vec3 a=(uMin-uCameraLocal)*inv,b=(uMax-uCameraLocal)*inv,lo=min(a,b),hi=max(a,b);float start=max(max(max(lo.x,lo.y),lo.z),0.0),end=min(min(hi.x,hi.y),hi.z);if(end<=start)discard;float alpha=0.0;vec3 rgb=vec3(0.0);float ds=(end-start)/24.0;for(int i=0;i<24;i++){float t=start+(float(i)+0.5)*ds;vec3 q=(uCameraLocal+ray*t-uMin)/max(uMax-uMin,vec3(0.0001));float r=length((q.xy-0.5)*2.0),turb=n(vec3(q.xy*5.5,q.z*8.0-uTime*1.7));float edge=mix(0.43,0.13,clamp(q.z,0.0,1.0))+(turb-0.5)*0.18;float flame=(1.0-smoothstep(edge*0.58,edge,r))*smoothstep(0.025,0.18,q.z)*(1.0-smoothstep(0.82,1.0,q.z))*(0.55+turb*0.65)*(0.82+0.18*sin(uTime*24.0+q.z*17.0+turb*5.0))*combustionPulse;float smokeWisp=n(vec3(q.xy*3.2+vec2(0.0,uTime*0.14),q.z*5.0-uTime*0.42));float smokeEdge=0.50-0.14*q.z+(smokeWisp-0.5)*0.20;float smoke=smoothstep(0.35,0.57,q.z)*(1.0-smoothstep(0.94,1.0,q.z))*(1.0-smoothstep(smokeEdge*0.72,smokeEdge,r))*(0.42+turb*0.30)*smokePulse;float sa=1.0-exp(-(flame*2.55+smoke*3.2)*ds*2.7),core=1.0-smoothstep(0.03,0.60,r+(1.0-turb)*0.10);vec3 fire=mix(vec3(1.25,0.025,0.001),vec3(3.5,1.45,0.28),core),col=mix(fire,vec3(0.52,0.49,0.45),clamp(smoke*2.8,0.0,0.82));rgb+=(1.0-alpha)*col*sa;alpha+=(1.0-alpha)*sa;if(alpha>0.985)break;}if(alpha<0.008)discard;gl_FragColor=vec4(rgb/max(alpha,0.001),alpha);}'].join(String.fromCharCode(10)),transparent:true,depthWrite:false,side:THREE.BackSide});material.onBeforeRender=(_r,_s,camera)=>{camera.getWorldPosition(combustionCameraWorld);object.worldToLocal(combustionCameraWorld);material.uniforms.uCameraLocal.value.copy(combustionCameraWorld);};if(Array.isArray(object.material))object.material.forEach(m=>m.dispose());else object.material.dispose();object.material=material;combustionMaterials.push(material);});}function drawXRPanel() {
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
  ctx.fillText(arPlacementActive && !arPlaced ? 'Aim at your work area, then press trigger' : engineExploded ? 'EXPLODED VIEW · PRESS TRIGGER TO ASSEMBLE' : assemblyAnimating ? 'ALIGNING COMPONENTS · PLEASE WAIT' : 'ENGINE RUNNING · POINT AT A PART FOR ITS NAME', 34, 88, width - 68);
  ctx.fillText(arPlacementActive && !arPlaced ? 'Point at floor or desk to place the 3D model' : currentPartName ? `PART NAME · ${currentPartName}` : 'Panel trigger toggles part groups', 34, 114, width - 68);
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
        if (arPlacementActive && !arPlaced) {
          if (hitTestPose) placeEngineAtHit(hitTestResult, hitTestPose);
          else message('Aim at a floor or desk until the placement ring appears.');
          return;
        }
        xrRaycaster.setFromXRController(controller);
        const hit = xrRaycaster.intersectObject(xrPanel, false)[0];
        const engineHit = xrRaycaster.intersectObject(engineRoot, true)[0];
        if (hit?.uv && (!engineHit || hit.distance < engineHit.distance)) activateXRPanelAt(hit.uv);
        else if (engineExploded) beginEngineAssembly();
        else if (engineHit) { currentPartName = readablePartName(engineHit.object.name); drawXRPanel(); }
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
      engineRoot.rotation.set(0, 0.45, 0);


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


function readablePartName(name) {
  return String(name || 'Engine part').replace(/\.\d{3,}$/, '').replace(/__/g, ' · ').replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
}
function prepareExplodedComponents(model) {
  if (explodedComponents.length) return;
  engineAssembly = model.getObjectByName('ENGINE_ROOT') || model;
  engineAssembly.updateMatrixWorld(true);
  engineFxObjects = [];
  model.traverse((object) => { if (object.isMesh && /^FX_/.test(object.name)) engineFxObjects.push(object); });
  const records = [];
  const overallBounds = new THREE.Box3();
  for (const object of [...engineAssembly.children]) {
    if (/^FX_/.test(object.name)) continue;
    const bounds = new THREE.Box3().setFromObject(object);
    if (bounds.isEmpty()) continue;
    records.push({ object, bounds, name: object.name || 'Engine component' });
    overallBounds.union(bounds);
  }
  if (!records.length || overallBounds.isEmpty()) return;
  const overallCenterLocal = engineAssembly.worldToLocal(overallBounds.getCenter(new THREE.Vector3()));
  const overallSize = overallBounds.getSize(new THREE.Vector3());
  const baseOffset = Math.max(overallSize.x, overallSize.y, overallSize.z) / Math.max(engineScale, 0.001) * 0.2;
  records.forEach((record, index) => {
    const direction = engineAssembly.worldToLocal(record.bounds.getCenter(new THREE.Vector3())).sub(overallCenterLocal);
    if (direction.lengthSq() < 0.0001) {
      const angle = index * 2.399963229728653;
      direction.set(Math.cos(angle), 0.28 + (index % 3) * 0.12, Math.sin(angle));
    } else {
      direction.x += Math.sin(index * 1.73) * 0.12;
      direction.y += (index % 3 - 1) * 0.1;
      direction.z += Math.cos(index * 1.19) * 0.12;
    }
    direction.normalize();
    const isEngineBlock = /V6_Engine_Block|Engine_Block|Cylinder_Block/i.test(record.name);
    const distance = isEngineBlock ? baseOffset * 0.025 : baseOffset * (0.82 + (index % 4) * 0.08);
    const wrapper = new THREE.Group();
    wrapper.name = 'EXPLODED_' + record.name;
    wrapper.userData.componentName = readablePartName(record.name);
    wrapper.userData.isExplodedComponent = true;
    engineAssembly.add(wrapper);
    engineAssembly.remove(record.object);
    wrapper.add(record.object);
    wrapper.userData.homePosition = wrapper.position.clone();
    wrapper.userData.explodedPosition = direction.multiplyScalar(distance);
    wrapper.userData.assemblyDelay = /Engine_Block|Oil_pan|Cylinder_Head|Front_cover/i.test(record.name) ? 0
      : /Crankshaft|Piston|Rod_/i.test(record.name) ? 0.12
      : /Camshaft|Valve|Rocker|Spring/i.test(record.name) ? 0.28
      : /Screw|Bolt|Washer/i.test(record.name) ? 0.42 : 0.2;
    explodedComponents.push(wrapper);
  });
  engineAssembly.updateMatrixWorld(true);
}
function setupPartNameLabel() {
  if (partNameSprite) return;
  partNameCanvas = document.createElement('canvas');
  partNameCanvas.width = 512; partNameCanvas.height = 112;
  partNameContext = partNameCanvas.getContext('2d');
  partNameTexture = new THREE.CanvasTexture(partNameCanvas);
  partNameTexture.colorSpace = THREE.SRGBColorSpace;
  partNameSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: partNameTexture, transparent: true, depthTest: false, depthWrite: false }));
  partNameSprite.scale.set(0.62, 0.14, 1); partNameSprite.renderOrder = 10; partNameSprite.visible = false;
  scene.add(partNameSprite);
}
function updatePartNameLabel() {
  if (!session || !partNameSprite || (++partNameFrame % 3)) return;
  const controller = xrControllers.find((item) => item.userData.inputSource?.gamepad);
  if (!controller) { partNameSprite.visible = false; return; }
  xrRaycaster.setFromXRController(controller);
  const panelHit = xrRaycaster.intersectObject(xrPanel, false)[0];
  const partHit = xrRaycaster.intersectObject(engineRoot, true).find((hit) => hit.object.isMesh && !/^FX_/.test(hit.object.name));
  if (!partHit || (panelHit && panelHit.distance < partHit.distance)) { partNameSprite.visible = false; return; }
  const name = readablePartName(partHit.object.name);
  if (name !== currentPartName) {
    currentPartName = name;
    partNameContext.clearRect(0, 0, partNameCanvas.width, partNameCanvas.height);
    partNameContext.fillStyle = 'rgba(5,12,17,.94)'; partNameContext.strokeStyle = 'rgba(109,227,236,.9)'; partNameContext.lineWidth = 4;
    partNameContext.beginPath(); partNameContext.roundRect(3, 3, 506, 106, 24); partNameContext.fill(); partNameContext.stroke();
    partNameContext.fillStyle = '#eafcff'; partNameContext.font = '700 30px Arial'; partNameContext.textAlign = 'center'; partNameContext.textBaseline = 'middle';
    partNameContext.fillText(name, 256, 57, 466);
    partNameTexture.needsUpdate = true; drawXRPanel();
  }
  partNameSprite.position.copy(partHit.point).add(new THREE.Vector3(0, 0.1, 0)); partNameSprite.visible = true;
}
function setExplodedView(exploded) {
  engineExploded = exploded; assemblyAnimating = false; assemblyElapsed = 0;
  if (exploded) playing = false;
  explodedComponents.forEach((component) => component.position.copy(exploded ? component.userData.explodedPosition : component.userData.homePosition));
  engineFxObjects.forEach((object) => { object.visible = !exploded; });
  if (mixer) mixer.timeScale = playing && !exploded ? 1 : 0;
  $('playLabel').textContent = playing ? 'PAUSE ENGINE' : 'PLAY ENGINE'; $('playIcon').textContent = playing ? 'Ⅱ' : '▶'; $('xrPlay').textContent = playing ? 'Ⅱ' : '▶';
  $('engineState').textContent = exploded ? 'EXPLODED' : (playing ? 'RUNNING' : 'PAUSED');
  if (partNameSprite) partNameSprite.visible = false; currentPartName = ''; drawXRPanel();
}
function beginEngineAssembly() {
  if (!engineExploded || assemblyAnimating) return;
  assemblyAnimating = true; assemblyElapsed = 0; if (mixer) mixer.timeScale = 0;
  updateStatus('ALIGNING ENGINE COMPONENTS', 'The exploded parts are assembling. Engine animation starts when assembly completes.'); drawXRPanel();
}
function updateAssemblyAnimation(delta) {
  if (!assemblyAnimating) return;
  assemblyElapsed += delta;
  let complete = true;
  for (const component of explodedComponents) {
    const t = THREE.MathUtils.clamp((assemblyElapsed - component.userData.assemblyDelay) / 1.7, 0, 1);
    component.position.lerpVectors(component.userData.explodedPosition, component.userData.homePosition, 1 - Math.pow(1 - t, 3));
    if (t < 1) complete = false;
  }
  if (!complete) return;
  engineExploded = false; assemblyAnimating = false; engineFxObjects.forEach((object) => { object.visible = true; });
  setPlayback(true); $('engineState').textContent = 'RUNNING';
  updateStatus('ENGINE ASSEMBLED · RUNNING', 'Point a controller at a part to see its name. Use the panel to hide or show part groups.'); drawXRPanel();
}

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
  playing = Boolean(next) && !engineExploded && !assemblyAnimating;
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


function createRenderer() { if (renderer) return;
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  const stageBounds=canvas.getBoundingClientRect();const stageWidth=Math.max(1,Math.round(stageBounds.width));const stageHeight=Math.max(1,Math.round(stageBounds.height));renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(stageWidth,stageHeight);
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType('local-floor');
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(42, stageWidth / stageHeight, 0.01, 100);
  camera.position.set(1.9, 1.15, 2.65);
  camera.lookAt(0, -0.1, 0);
  scene.add(camera);
  scene.add(new THREE.HemisphereLight(0xd9f4ff, 0x26303b, 2.0));
  const key = new THREE.DirectionalLight(0xffe0c0, 3.0); key.position.set(3, 5, 4); scene.add(key);
  const fill = new THREE.DirectionalLight(0x7bdce9, 2.0); fill.position.set(-4, 1, -3); scene.add(fill);
  engineRoot = new THREE.Group();
  scene.add(engineRoot);
  placementReticle = new THREE.Mesh(
    new THREE.RingGeometry(0.13, 0.17, 40),
    new THREE.MeshBasicMaterial({ color: 0x6de3ec, side: THREE.DoubleSide, transparent: true, opacity: 0.95 })
  );
  placementReticle.geometry.rotateX(-Math.PI / 2);
  placementReticle.matrixAutoUpdate = false;
  placementReticle.visible = false;
  scene.add(placementReticle);
  setupXRPanel();
  setupPartNameLabel();
  renderer.setAnimationLoop((_, frame) => {
    const delta = Math.min(clock.getDelta(), 0.05);
    if (mixer) mixer.update(delta);
    updateAssemblyAnimation(delta);
    updatePartNameLabel();
    const combustionTime=mixer?mixer.time:clock.elapsedTime; combustionMaterials.forEach(m=>{m.uniforms.uTime.value=combustionTime;});
    updateARPlacement(frame);
    updateEngineGrab();
    xrPanel.visible = Boolean(session) && !xrPanelHidden;
    // Keep the homepage preview fixed while the internal engine animation runs.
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
    const gltf = await loader.loadAsync(new URL('assets/v6-engine-smoke-ignition-clean-r4.glb?v=v6-smoke-clean-r4-20261216', import.meta.url).href);
    const model = gltf.scene; applyCombustionVolumes(model);
    collectPartMeshes(model);
    model.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(model);
    const size = bounds.getSize(new THREE.Vector3());
    const center = bounds.getCenter(new THREE.Vector3());
    const maxDimension = Math.max(size.x, size.y, size.z) || 1;
    const scale = 1.7 / maxDimension;
    engineScale = scale;
    engineHalfHeight = Math.max(0.1, size.y * scale * 0.5);
    model.scale.setScalar(scale);
    model.position.sub(center.multiplyScalar(scale));
    engineRoot.add(model); engineRoot.position.set(0, 0, 0); engineRoot.rotation.y = 0.45; void 0;
    prepareExplodedComponents(model);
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
function setObjectPose(object, pose, verticalOffset = 0) {
  const matrix = new THREE.Matrix4().fromArray(pose.transform.matrix);
  const position = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  matrix.decompose(position, quaternion, scale);
  object.position.copy(position);
  object.position.y += verticalOffset;
  object.quaternion.copy(quaternion);
}
function updateARPlacement(frame) {
  if (!session || !frame) return;
  const referenceSpace = renderer.xr.getReferenceSpace();
  if (arAnchor && arPlaced) {
    const pose = frame.getPose(arAnchor.anchorSpace, referenceSpace);
    if (pose) setObjectPose(engineRoot, pose, engineHalfHeight);
    return;
  }
  if (!arPlacementActive || arPlaced || !hitTestSource) return;
  const result = frame.getHitTestResults(hitTestSource)[0] || null;
  hitTestResult = result;
  hitTestPose = result?.getPose(referenceSpace) || null;
  placementReticle.visible = Boolean(hitTestPose);
  if (hitTestPose) {
    placementReticle.matrix.fromArray(hitTestPose.transform.matrix);
    placementReticle.matrixWorldNeedsUpdate = true;
    updateStatus('AIM AT YOUR WORK AREA', 'Point at the floor or desk, then press the trigger to place the engine.');
  } else {
    updateStatus('SCANNING FOR A SURFACE', 'Slowly look at the floor or desk until the placement ring appears.');
  }
}
function placeEngineAtHit(result = hitTestResult, pose = hitTestPose) {
  if (!pose || arPlaced) return;
  setObjectPose(engineRoot, pose, engineHalfHeight);
  engineRoot.visible = true;
  arPlaced = true;
  placementReticle.visible = false;
  drawXRPanel();
  updateStatus('ENGINE PLACED IN YOUR ROOM', 'Walk around it to inspect the 3D model. It stays fixed at this spot.');
  if (result?.createAnchor) {
    result.createAnchor().then((anchor) => { if (session && arPlaced) arAnchor = anchor; }).catch(() => {});
  }
}
function placeEngineAheadOfViewer(xrSession) {
  return new Promise((resolve) => {
    xrSession.requestAnimationFrame((_, frame) => {
      const referenceSpace = renderer.xr.getReferenceSpace();
      const pose = referenceSpace && frame.getViewerPose(referenceSpace);
      if (pose) {
        const viewer = pose.transform.position;
        const orientation = pose.transform.orientation;
        const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(new THREE.Quaternion(orientation.x, orientation.y, orientation.z, orientation.w));
        forward.y = 0;
        if (forward.lengthSq() < 0.001) forward.set(0, 0, -1);
        forward.normalize();
        engineRoot.position.set(viewer.x + forward.x * 1.6, engineHalfHeight, viewer.z + forward.z * 1.6);
        engineRoot.rotation.set(0, Math.atan2(-forward.x, -forward.z), 0);
      }
      engineRoot.visible = true;
      arPlaced = true;
      resolve();
    });
  });
}
async function startARExperience() {
  updateStatus('PREPARING ROOM-PLACED ENGINE', 'Loading the 3D engine and checking room-tracking support.');
  if (engineLoadPromise && !(await engineLoadPromise)) {
    updateStatus('ENGINE MODEL UNAVAILABLE', 'Reload the page and try again after the model finishes loading.');
    message('The engine model could not load.');
    return;
  }
  if (!navigator.xr || !(await navigator.xr.isSessionSupported('immersive-ar'))) {
    updateStatus('ROOM AR NOT SUPPORTED', 'Open this page in Meta Quest Browser or an AR-enabled mobile browser.');
    message('This browser does not provide room-tracked AR. The engine needs WebXR tracking to stay fixed in your room.');
    return;
  }
  try {
    arPlacementActive = true;
    arPlaced = false;
    xrPanelHidden = false;
    arAnchor = null;
    hitTestPose = null;
    hitTestResult = null;
    $('mobilePanelToggle').setAttribute('aria-expanded', 'false');
    $('mobilePanelToggle').setAttribute('aria-label', 'Show engine parts panel');
    engineRoot.visible = false;
    engineRoot.scale.setScalar(1);
    placementReticle.visible = false;
    session = await navigator.xr.requestSession('immersive-ar', {
      requiredFeatures: ['local-floor'],
      optionalFeatures: ['hit-test', 'anchors', 'plane-detection', 'dom-overlay'],
      domOverlay: { root: hud }
    });
    await renderer.xr.setSession(session);
    document.body.classList.add('in-xr');
    hud.hidden = false;
    xrPanel.visible = true;
    await placeExperienceAtInitialView(session);
    if (session.requestHitTestSource) {
      try {
        const viewerSpace = await session.requestReferenceSpace('viewer');
        hitTestSource = await session.requestHitTestSource({ space: viewerSpace });
      } catch (error) {
        console.warn('AR surface placement is unavailable; placing the engine in front of the viewer.', error);
      }
    }
    if (hitTestSource) {
      updateStatus('AIM AT YOUR WORK AREA', 'Point at the floor or desk, then press the trigger to place the engine.');
    } else {
      await placeEngineAheadOfViewer(session);
      arPlacementActive = false;
      updateStatus('ENGINE FIXED IN YOUR ROOM', 'Walk around the engine to inspect it. It stays at its placed spot.');
    }
    drawXRPanel();
    session.addEventListener('select', () => {
      if (arPlacementActive && !arPlaced) {
        if (hitTestPose) placeEngineAtHit(hitTestResult, hitTestPose);
        else message('Aim at a floor or desk until the placement ring appears.');
      }
    });
    session.addEventListener('end', finishXR, { once: true });
  } catch (error) {
    console.error(error);
    updateStatus('ROOM AR COULD NOT START', 'Check the headset browser’s WebXR support and try again.');
    message('Room-tracked AR could not start in this browser.');
    if (session) { const failedSession = session; session = null; await failedSession.end().catch(() => {}); }
    document.body.classList.remove('in-xr');
    hud.hidden = true;
    xrPanel.visible = false;
    engineRoot.visible = true;
    arPlacementActive = false; arPlaced = false; hitTestSource = null; hitTestPose = null; hitTestResult = null; arAnchor = null;
    placementReticle.visible = false;
  }
}
async function enterExperience() {
  updateStatus('CHECKING HEADSET PASSTHROUGH', 'Checking for room passthrough support.');
  if (!navigator.xr) {
    updateStatus('WEBXR NOT AVAILABLE', 'Open this page in Meta Quest Browser to use room passthrough.');
    message('This browser does not provide WebXR.');
    return;
  }
  let supportsPassthrough = false;
  try {
    supportsPassthrough = await navigator.xr.isSessionSupported('immersive-ar');
  } catch (error) {
    console.warn('Could not detect headset passthrough support.', error);
  }
  if (!supportsPassthrough) {
    updateStatus('HEADSET PASSTHROUGH NOT AVAILABLE', 'Use Meta Quest Browser with immersive AR support, then try again.');
    message('Passthrough is unavailable here, so the page did not open a black VR scene.');
    return;
  }
  try {
    session = await navigator.xr.requestSession('immersive-ar', {
      requiredFeatures: ['local-floor'],
      optionalFeatures: ['bounded-floor', 'dom-overlay'],
      domOverlay: { root: hud }
    });
    arPlacementActive = false;
    arPlaced = false;
    xrPanelHidden = false;
    engineRoot.visible = true;
    await renderer.xr.setSession(session);
    await placeExperienceAtInitialView(session);
    setExplodedView(true);
    updateStatus('EXPLODED VIEW READY', 'Press the controller trigger to assemble the engine.');
    engineRoot.userData.twoHandGrabOffset = null;
    document.body.classList.add('in-xr');
    hud.hidden = false;
    xrPanel.visible = true;
    drawXRPanel();
    updateStatus('ROOM PASSTHROUGH ACTIVE', 'The engine is anchored in your room. Use controller triggers for parts.');
    session.addEventListener('end', finishXR, { once: true });
  } catch (error) {
    console.error(error);
    updateStatus('HEADSET PASSTHROUGH FAILED', 'Check headset browser permissions and try again.');
    message('Could not start room passthrough.');
  }
}
function finishXR() {
  document.body.classList.remove('in-xr');
  hud.hidden = true;
  xrPanel.visible = false;
  xrPanelHidden = false;
  placementReticle.visible = false;
  if (hitTestSource) hitTestSource.cancel();
  hitTestSource = null; hitTestPose = null; hitTestResult = null; arAnchor = null;
  arPlacementActive = false; arPlaced = false;
  $('mobilePanelToggle').setAttribute('aria-expanded', 'false');
  $('mobilePanelToggle').setAttribute('aria-label', 'Show engine parts panel');
  engineRoot.userData.twoHandGrabOffset = null;
  session = null;
  engineRoot.visible = true;
  engineRoot.position.set(0, 0, 0);
  engineRoot.quaternion.identity(); engineRoot.scale.setScalar(1);
  setExplodedView(false);
  setPlayback(true);
  camera.position.set(1.9, 1.15, 2.65); camera.fov = 45; camera.lookAt(0, -0.1, 0); camera.updateProjectionMatrix(); void 0;
  showAllEngineParts();
  updateStatus('3D ENGINE READY', 'Choose Enter VR Headset or View on Mobile.');
}
function closeExperience() {
  if (session) { session.end(); return; }
  document.body.classList.remove('camera-mode', 'mobile-panel-open'); hud.hidden = true;
  document.querySelector('.model-stage').appendChild(canvas);
  $('mobilePanelToggle').setAttribute('aria-expanded', 'false');
  $('mobilePanelToggle').setAttribute('aria-label', 'Show engine parts panel');
  engineRoot.position.set(0, 0, 0);
  engineRoot.scale.setScalar(1);
  engineRoot.rotation.set(0, 0.45, 0);
  camera.position.set(1.9, 1.15, 2.65); camera.fov = 45; camera.lookAt(0, -0.1, 0); camera.updateProjectionMatrix(); void 0;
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
$('mobileViewButton').addEventListener('click', startARExperience);
$('mobilePanelToggle').addEventListener('click', () => {
  let isOpen;
  if (session) {
    xrPanelHidden = !xrPanelHidden;
    xrPanel.visible = !xrPanelHidden;
    isOpen = !xrPanelHidden;
  } else {
    isOpen = document.body.classList.toggle('mobile-panel-open');
  }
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
  const rect = canvas.getBoundingClientRect();
  const width = Math.max(1, Math.round(mobileMode ? window.innerWidth : rect.width));
  const height = Math.max(1, Math.round(mobileMode ? window.innerHeight : rect.height));
  renderer.setSize(width, height, !mobileMode);
  camera.aspect = width / height;
  camera.updateProjectionMatrix(); void 0;
}
window.addEventListener('resize', resizeRendererView);
engineLoadPromise = loadEngine();

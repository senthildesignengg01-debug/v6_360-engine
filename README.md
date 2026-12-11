# V6 Engine Mixed Reality WebXR

The site loads the animated 3D engine exported from the attached Blender project (`assets/v6-engine.glb`). Its model and animation clips are rendered in Three.js; the Play/Pause control pauses the engine animation.

## Run on a laptop
Double-click `Start Website.bat` and keep the server window open. Select **Enter VR** and allow camera permission to show the laptop camera feed with the actual animated 3D model over it. The laptop view is screen-centered and does not anchor the engine to a physical floor or surface. Select **Close** to turn off the camera and return to the page.

## Run in a headset
Publish the folder to an HTTPS host such as GitHub Pages, then open the HTTPS URL in the headset browser. Select **Enter VR**. Browsers that support WebXR `immersive-ar` can show passthrough with the 3D engine. If the browser does not expose AR mode, the site tries VR mode and then a camera fallback where available. Headset browser capabilities and permissions determine the available mode.

## Model source
`assets/v6-engine.glb` contains the Blender engine mesh and animation clips. The site loads this model directly; it no longer uses the older WebM/video engine overlay.

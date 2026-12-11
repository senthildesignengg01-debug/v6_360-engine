# V6 Engine Mixed Reality WebXR

The site loads the animated 3D engine exported from the attached Blender project (`assets/v6-engine.glb`). Its model and animation clips are rendered in Three.js; the Play/Pause control pauses the engine animation.

## Run on a laptop
Double-click `Start Website.bat` and keep the server window open. The page can preview the animated engine in 3D. Immersive AR requires a WebXR browser and a compatible AR device.

## Run in a headset or AR-enabled mobile browser
Publish the folder to HTTPS and open it in Meta Quest Browser or another browser that supports WebXR `immersive-ar` and hit testing. Select **View on Mobile**, aim at the floor or work surface, then press the trigger (or tap on a supported phone) when the placement ring appears. The engine is placed as a 3D model in the room and stays fixed while you walk around it. Select **Enter VR Headset** for a separate immersive VR session. A camera-video fallback is not used because it cannot keep the model anchored to the room.

## Model source
`assets/v6-engine.glb` contains the Blender engine mesh and animation clips. The site loads this model directly; it no longer uses the older WebM/video engine overlay.

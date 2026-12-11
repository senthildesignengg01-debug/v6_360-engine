# V6 Engine Mixed Reality WebXR

Standalone web experience for a looping transparent engine animation.

## Run on a laptop
Double-click `Start Website.bat`. It starts a small local server and opens the site at `http://127.0.0.1` on an available port. Keep the server window open while using the page. Select **Enter VR** and allow camera permission to show the laptop camera feed with the engine animation over it. Select **Close** to turn the camera off and return to the page.

The laptop camera view is a screen-centered overlay; it does not track a real-world floor position or lock the engine to a physical surface.

## Run in a headset
Publish the folder to an HTTPS host (such as GitHub Pages), then open its HTTPS URL in the headset browser. Select **Enter VR**. If the browser supports `immersive-ar`, it uses headset passthrough. Otherwise it tries `immersive-vr` where available. Browser/headset capability and permissions control which mode starts.

## Animation source
`assets/v6-engine-loop.webm` is the transparent animation used by this build. A Blender `.blend` file cannot play directly in a webpage. To replace it with a different animation, export a transparent WebM or export a model and animation to GLB. The current WebM is shown as a video overlay; it is not a part-by-part interactive engine simulation.

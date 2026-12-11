# V6 Engine Mixed Reality WebXR

Standalone web experience for a looping transparent V6 engine animation in a headset room.

## Run
WebXR requires a secure context. For desktop preview, run `python -m http.server 8000` from this folder and open `http://localhost:8000`. For a headset, publish to an HTTPS host (such as GitHub Pages), then open the HTTPS URL in Meta Quest Browser. Press **Enter VR** to start passthrough (`immersive-ar`); if unavailable, it requests immersive VR. The engine appears about 1.5 m ahead and 1.15 m above the local-floor origin.

## Controls
- Enter VR: begin the headset session.
- Pause / Play Engine: pause or resume its loop.
- Close: exit WebXR and return to the page.

## Animation source
`assets/v6-engine-loop.webm` is the transparent loop bundled with this build. A Blender `.blend` file itself cannot play in a webpage. To use a different Blender animation, export a transparent WebM or a 3D model/animation as GLB and update the scene accordingly. This package currently uses a video plane overlay, not an interactive engine simulation.

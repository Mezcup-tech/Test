# Noël à Menton

Open `dist/index.html` in a browser. The page uses plain JavaScript and the Canvas 2D API. Everything needed at runtime is in `dist/`. Use an HTTPS host for phone sensors and shareable links.

Enter a name of up to 24 characters and choose **Copier le lien**. A recipient URL ends with `#pour=...`. The browser reads the name from this fragment. Anyone with the link can see the name. There is no recipient list or application database.

## Controls

- Hold the phone upright, allow motion on the first touch if prompted, then tilt or turn the phone over. Shake to break the ice.
- With a mouse or without motion access, drag up to uncover the beach. Tap or click to fracture the ice. Arrow keys set gravity and the space bar shakes the water.
- Let the sea rest for about 20 seconds to see the engraving. Reduced motion lowers the frame rate, snow speed, flake count and applied impulses.

## Implementation and tests

The FLIP/PIC solver advances fluid markers on a staggered pressure grid. The renderer reconstructs the surface from particle density and uses the photograph for refraction and reflected light. The ice model grows from flake impacts along the resting waterline. When fractured, each Voronoi polygon carries a cropped piece of the textured engraving. Buoyancy samples the same fluid grid. This is a stylized two-dimensional simulation.

With Node.js 22 or later, run `node tests/motion.cjs` and `node tests/fluid.cjs`. For the offscreen freeze and fracture test, install the optional test dependency with `npm install --no-save --no-package-lock @napi-rs/canvas`, then run `node tests/freeze.cjs`. No test dependencies are needed to open or publish the card.

See [GITHUB.md](GITHUB.md) for Pages publication, automatic push and update detection.

## Assets

The [portrait photograph](https://woody.cloudly.space/app/uploads/cotedazur-france/2022/02/thumbs/cover-menton-istock-v2jpg-1200x1920.jpg) was provided by the sender. The [wider original](https://woody.cloudly.space/app/uploads/cotedazur-france/2022/02/cover-menton-istock-v2jpg.jpg) from the same Côte d’Azur France site is used for desktop. Photo rights remain with their respective holders. The generation of recipient links does not load external photos.

The included Caveat and Manrope fonts carry their SIL Open Font Licenses in `dist/assets/`.

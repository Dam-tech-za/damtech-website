# Steel tank installation steps — motion graphic

Source for `public/videos/steel-tank-install-steps.mp4` (and its poster), shown after "Site Preparation and Installation" on `/steel-water-storage-tanks/`.

- Made with [HyperFrames](https://github.com/heygen-com/hyperframes) (HTML rendered to video). 19 s, 1920×1080 master, silent.
- It is a drawn diagram in the Waterline palette, not footage, and its words come from the page's own "Linings, Roofs and Standard Fittings", "Site Preparation and Installation" and capacity-table text. Do not add claims the page doesn't make.
- Fonts and GSAP are not committed. To rebuild: `npx hyperframes init <dir>`, copy this `index.html` in, put `gsap.min.js` (gsap@3.15.0) in `assets/`, and the site's Archivo and Inter latin woff2 files in `assets/fonts/archivo.woff2` and `assets/fonts/inter.woff2`. Then:

```
npx hyperframes check --json
npx hyperframes render -o renders/master.mp4
ffmpeg -i renders/master.mp4 -an -vf "scale=1280:-2:flags=lanczos" -c:v libx264 -preset veryslow -crf 30 -pix_fmt yuv420p -movflags +faststart steel-tank-install-steps.mp4
ffmpeg -ss 18.8 -i renders/master.mp4 -frames:v 1 -vf "scale=1280:-2" -c:v libwebp -quality 78 steel-tank-install-steps-poster.webp
```

Web files: MP4 208 KB, poster 17 KB. The player (`components/MotionGraphic.tsx`) is server markup plus a small inline script: no JS chunk, no download until it scrolls near view, no autoplay under reduced motion or Save-Data, and a pause button.

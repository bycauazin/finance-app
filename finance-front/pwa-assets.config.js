import { defineConfig } from "@vite-pwa/assets-generator/config";

/**
 * App icons from public/logo.svg: `npm run icons` writes them to public/.
 * The favicons and the apple-touch-icon (180 px) already in public/ are kept.
 */
export default defineConfig({
  headLinkOptions: { preset: "2023" },
  preset: {
    // The logo already has its navy rounded square: no extra margin.
    transparent: { sizes: [192, 512], padding: 0 },
    // Android crops maskable icons to a circle/squircle. The drawing already sits inside the
    // safe zone (central 80%), so no margin; the transparent rounded corners become navy.
    maskable: { sizes: [512], padding: 0, resizeOptions: { background: "#101b33" } },
    apple: { sizes: [] },
  },
  images: ["public/logo.svg"],
});

import { defineConfig } from "@vite-pwa/assets-generator/config";

/**
 * App icons from public/logo.svg: `npm run icons` writes them to public/.
 * The favicons and the apple-touch-icon (180 px) already in public/ are kept.
 */
export default defineConfig({
  headLinkOptions: { preset: "2023" },
  preset: {
    // The logo already has its charcoal rounded square: no extra margin.
    transparent: { sizes: [192, 512], padding: 0 },
    // Android crops maskable icons to a circle/squircle: a 12% margin keeps the tall ribbon
    // inside the safe zone (central 80%); the margin and rounded corners become charcoal.
    maskable: { sizes: [512], padding: 0.12, resizeOptions: { background: "#222222" } },
    apple: { sizes: [] },
  },
  images: ["public/logo.svg"],
});

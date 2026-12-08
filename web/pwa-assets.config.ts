import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config'

// Generates the PNG icons in public/ from public/icon.svg.
// Run `pnpm generate-icons` after changing the SVG.
export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    ...minimal2023Preset,
    // Full-bleed brand colour: iOS and Android apply their own rounded mask,
    // so the SVG's transparent rounded corners are filled in.
    maskable: { sizes: [512], padding: 0.1, resizeOptions: { background: '#4f46e5' } },
    apple: { sizes: [180], padding: 0, resizeOptions: { background: '#4f46e5' } },
  },
  images: ['public/icon.svg'],
})

import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig({
  plugins: [viteSingleFile()],
  build: {
    // Output the final files to the root /dist folder
    outDir: '../../dist',
    // Don't clear the dist folder, as our backend code is also there
    emptyOutDir: false, 
  },
  // This is important for GAS compatibility
  base: './', 
});
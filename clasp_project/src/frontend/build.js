import { build } from 'vite';
import { resolve } from 'path';

// An array of all HTML entry points
const pages = [
  'index.html',
  'case-details.html',
  'document-upload.html'
];

async function buildPages() {
  console.log('Starting sequential build for each page...');
  
  for (const page of pages) {
    console.log(`Building: ${page}`);
    await build({
      // Load the config from the frontend folder
      configFile: resolve('vite.config.js'),
      build: {
        // Tell Vite to build only this single file
        rollupOptions: {
          input: resolve(`${page}`)
        },
        // Ensure the output goes to the correct folder
        outDir: resolve('../../dist'),
      }
    });
  }
  
  console.log('Frontend build complete.');
}

buildPages();
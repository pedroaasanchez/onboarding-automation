import nodeResolve from '@rollup/plugin-node-resolve';
import commonjs from '@rollup/plugin-commonjs';
import googleAppsScript from 'rollup-plugin-google-apps-script';
import copy from 'rollup-plugin-copy';

export default {
  input: 'src/index.js',
  output: {
    file: 'dist/Code.js',
    format: 'iife', // The format required by GAS
    name: 'exports',
    footer: 'Object.assign(globalThis, exports);',
  },
  plugins: [
    nodeResolve(), // Helps Rollup find npm packages
    commonjs(),    // Converts CommonJS modules to ES modules
    googleAppsScript(), // Handles making functions global for GAS
    copy({
      targets: [
        { src: 'appsscript.json', dest: 'dist/' },
        { src: 'src/html_files/*', dest: 'dist/' },
        { src: 'src/Triggers.js', dest: 'dist/' }
      ]
    }),
  ],
};
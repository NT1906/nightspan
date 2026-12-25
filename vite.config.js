import { defineConfig } from 'vite';
export default defineConfig({ cacheDir: '.vite', build: { target: 'es2022', chunkSizeWarningLimit: 2000 }, optimizeDeps: { include: ['three', 'three/addons/loaders/GLTFLoader.js', 'three/addons/loaders/HDRLoader.js', 'three/addons/utils/BufferGeometryUtils.js'] } });

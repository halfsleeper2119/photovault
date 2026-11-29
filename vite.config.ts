import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    // aws-amplify + Amplify UI make one large chunk; acceptable for this project.
    chunkSizeWarningLimit: 1500,
  },
});

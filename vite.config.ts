import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Chế độ Live: web gọi backend (npm run server) qua cùng origin, không cần CORS
  server: {
    proxy: { '/api': 'http://localhost:1100' },
    // Không theo dõi file dữ liệu: CSV đang mở bằng Excel bị khoá -> watcher EBUSY làm sập dev server
    watch: { ignored: ['**/data/**', '**/server/*.db*'] },
  },
});

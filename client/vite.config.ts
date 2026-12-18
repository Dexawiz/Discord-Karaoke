import { defineConfig } from "vite";

export default defineConfig({
    server: {
        port: 5173,
        strictPort: true,

        allowedHosts: [
            "reforest-shed-mummy.ngrok-free.dev"
        ],

        proxy: {
            "/api": {
                target: "http://localhost:3000",
                changeOrigin: true
            },

            "/ws": {
                target: "ws://localhost:3000",
                ws: true
            }
        }
    }
});
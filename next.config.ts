import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: 'standalone',
  // 這些只在 server 端使用，保持在 node_modules 而不是打進 chunk：
  // pg 有原生相依；openai / @google/genai 是 dist/worker.cjs 在 runtime require 的，
  // 沒列在這裡就不會被 trace 進 standalone，worker 容器會炸。
  serverExternalPackages: ['pg', 'openai', '@google/genai'],

  experimental: {
    serverActions: {
      // Server Action 會比對 Origin 與 Host，走反向代理／CDN 時容易被誤判成 CSRF。
      // 把自己的網域列進來，/admin 的 Reset Demo 才不會靜默失敗。
      allowedOrigins: [
        process.env.DOMAIN,
        process.env.APP_BASE_URL?.replace(/^https?:\/\//, '').replace(/\/$/, ''),
        'localhost:3000',
      ].filter((v): v is string => !!v),
    },
  },
};

export default nextConfig;

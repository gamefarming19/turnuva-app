/** @type {import('next').NextConfig} */
const nextConfig = {
   // Yayına alınan (build edilen) sürümün tarihi; koordinatör sayfasının altında gösterilir.
   env: { NEXT_PUBLIC_BUILD_TIME: new Date().toISOString() },
   allowedDevOrigins: ['192.168.1.102:3000', 'localhost:3000']
};

export default nextConfig;

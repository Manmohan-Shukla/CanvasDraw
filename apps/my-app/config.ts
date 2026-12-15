export const BACKEND_URL = (
  process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:3001"
).replace(/\/+$/, "");

export const WS_URL = (
  process.env.NEXT_PUBLIC_WS_URL || "ws://localhost:8080"
).replace(/\/+$/, "");

export const FRONTEND_URL = (
  process.env.NEXT_PUBLIC_FRONTEND_URL || "http://localhost:3000"
).replace(/\/+$/, "");

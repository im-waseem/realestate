export const DEMO_MODE = process.env.NEXT_PUBLIC_DEMO_MODE === "true";
export const DEMO_SESSION_COOKIE = "waseem_demo_session";
export const DEMO_SESSION_STORAGE_KEY = "waseem_demo_v1_session";
export const DEMO_CREDENTIALS = {
  email: "demo@waseemrealty.com",
  password: "Demo@12345",
} as const;

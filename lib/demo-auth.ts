import { DEMO_CREDENTIALS } from "@/lib/demo/config";

export function isDemoCredentials(email: string, password: string) {
  return email.trim().toLowerCase() === DEMO_CREDENTIALS.email
    && password === DEMO_CREDENTIALS.password;
}

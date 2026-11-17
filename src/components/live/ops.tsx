"use client";

/**
 * Network console. Kept as `OpsLive` so older imports and /ops links keep working;
 * the console itself lives in ./admin (route: /admin).
 */
import { AdminConsole } from "./admin/console";

export function OpsLive() {
  return <AdminConsole />;
}

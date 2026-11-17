import os from "node:os";
import { connection } from "next/server";

/** The machine's Wi-Fi/LAN IPv4 so QR codes work from other devices on the same network. */
export async function GET() {
  await connection();
  const ips: string[] = [];
  const wifi: string[] = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    for (const n of list ?? []) if (n.family === "IPv4" && !n.internal) {
      ips.push(n.address);
      if (/wi-?fi|wlan|wireless/i.test(name)) wifi.push(n.address);
    }
  }
  const pick = wifi[0] ?? ips.find((ip) => ip.startsWith("192.168.")) ?? ips.find((ip) => ip.startsWith("10.")) ?? ips.find((ip) => /^172\.(1[6-9]|2\d|3[01])\./.test(ip)) ?? ips[0] ?? null;
  return Response.json({ ip: pick, all: ips }, { headers: { "Cache-Control": "no-store" } });
}

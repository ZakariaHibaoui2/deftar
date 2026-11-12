"use client";

import { useEffect, useState } from "react";

/** Origin other devices can open: swaps localhost for the machine's LAN IP. */
export function useBaseUrl() {
  const [base, setBase] = useState("");
  const [isLocal, setIsLocal] = useState(false);
  useEffect(() => {
    const { protocol, hostname, port } = window.location;
    const local = hostname === "localhost" || hostname === "127.0.0.1";
    setIsLocal(local);
    setBase(window.location.origin);
    if (!local) return;
    fetch("/api/live/lan", { cache: "no-store" })
      .then((r) => r.json())
      .then((j: { ip: string | null }) => { if (j.ip) setBase(`${protocol}//${j.ip}${port ? `:${port}` : ""}`); })
      .catch(() => {});
  }, []);
  return { base, isLocal };
}

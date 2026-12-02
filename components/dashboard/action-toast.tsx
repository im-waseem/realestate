"use client";

import { useEffect, useRef } from "react";
import { useToast } from "@/components/dashboard/toaster";

export function ActionToast({ event }: { event?: string }) {
  const toast = useToast();
  const shown = useRef(false);

  useEffect(() => {
    if (shown.current || (event !== "login" && event !== "logout")) return;
    shown.current = true;
    toast(event === "login" ? "Login successful." : "Logout successful.", "success");

    const url = new URL(window.location.href);
    url.searchParams.delete("toast");
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
  }, [event, toast]);

  return null;
}

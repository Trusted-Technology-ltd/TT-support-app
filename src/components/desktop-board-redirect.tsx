"use client";

import { useEffect } from "react";

/** Office staff on a wide screen land on the board, unless they asked to stay on the phone list. */
export function DesktopBoardRedirect({ enabled }: { enabled: boolean }) {
  useEffect(() => {
    if (!enabled) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("stay") === "1") return;
    if (window.matchMedia("(min-width: 1100px)").matches) {
      window.location.replace("/board");
    }
  }, [enabled]);
  return null;
}

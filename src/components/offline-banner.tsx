"use client";

import { Icon } from "anvilui";
import { useOffline } from "next/offline";

// With experimental.useOffline (next.config.ts), saves made while offline
// wait and are sent once the connection is back, but nothing else shows
// they're waiting. This says so. The live region is always there, so screen
// readers announce the message when it appears.
export function OfflineBanner() {
  const offline = useOffline();
  return (
    <div role="status" className="offline-banner-region">
      {offline && (
        <div className="offline-banner">
          <Icon name="cloud_off" />
          <span>You're offline. Changes will save when you reconnect.</span>
        </div>
      )}
    </div>
  );
}

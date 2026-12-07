"use client";

import { Skeleton, Typography } from "anvilui";

/**
 * A page's heading over pulsing rows: the fallback while a page's data loads,
 * so navigating to it can show something at once.
 */
export function PageSkeleton({ title, rows = 4 }: { title: string; rows?: number }) {
  return (
    <div className="page" aria-busy="true">
      <Typography type="h4" as="h1" className="page-title">
        {title}
      </Typography>
      <div className="skeleton-rows">
        {Array.from({ length: rows }, (_, index) => (
          <Skeleton key={index} type="rectangular" className="skeleton-row" />
        ))}
      </div>
    </div>
  );
}

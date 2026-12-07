"use client";

export function GlobalLoader() {
  // Non-blocking: ToffeeLoader remains available on /loading-demo without
  // obscuring the homepage or /privacy for first-time visitors and crawlers.
  return null;
}

import type { MetadataRoute } from "next";

// Served at /manifest.webmanifest. It's what lets browsers install Doable as
// an app: its name, icons and how it opens (in its own window, no browser UI).

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Doable",
    short_name: "Doable",
    description: "A simple and pretty todo list app.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    // The light theme's background, shown on the splash screen while loading.
    background_color: "#FCF9F8",
    theme_color: "#FCF9F8",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      {
        src: "/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    // Long-press the installed app's icon to see these. On Android they can
    // also be dragged to the home screen as icons of their own.
    shortcuts: [
      {
        name: "New task",
        short_name: "New task",
        description: "Add a task",
        // NewTaskSheet opens itself when it sees this parameter.
        url: "/?new-task",
        icons: [{ src: "/icon-new-task.png", sizes: "192x192", type: "image/png" }],
      },
    ],
  };
}

import express, { type Express } from "express";
import fs from "fs";
import path from "path";

export function serveStatic(app: Express) {
  const distPath = path.resolve(__dirname, "public");
  if (!fs.existsSync(distPath)) {
    throw new Error(
      `Could not find the build directory: ${distPath}, make sure to build the client first`,
    );
  }

  app.use(express.static(distPath, {
    setHeaders(res, filePath) {
      // These vendored, unchanged pixel assets are shared by every team.
      if (filePath === path.join(distPath, "mascots", "researchers.js") ||
          filePath === path.join(distPath, "mascots", "backs.json")) {
        res.setHeader("Cache-Control", "public, max-age=86400");
      }
    },
  }));

  // fall through to index.html if the file doesn't exist
  app.use("/{*path}", (_req, res) => {
    res.sendFile(path.resolve(distPath, "index.html"));
  });
}

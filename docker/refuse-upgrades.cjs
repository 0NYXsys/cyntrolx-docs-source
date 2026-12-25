// CyntrolX Docs - refuse HTTP upgrade (WebSocket) requests in the production
// server. docker/docker-entrypoint.sh loads it with `node --require` before
// Next.js starts.
//
// The app serves no WebSockets. The Next.js 14 upgrade handler proxies an
// upgrade request whenever routing yields an absolute URL, without the checks
// it applies to normal requests: server-side request forgery towards internal
// services and the task metadata endpoint (CVE-2026-44578,
// GHSA-c4j6-fc7j-m34r; fixed only in Next.js 15.5.16 and 16.2.5, whose
// advisory suggests blocking upgrades when they are not needed). Wrapping
// http.createServer covers the server that
// next/dist/server/lib/start-server.js creates, without patching Next.js.
"use strict";

const http = require("node:http");

const REFUSAL =
  "HTTP/1.1 400 Bad Request\r\nConnection: close\r\nContent-Length: 0\r\n\r\n";

function refuseUpgrades(server) {
  const emit = server.emit;
  server.emit = function emitWithoutUpgrades(event, ...args) {
    if (event !== "upgrade") return emit.call(this, event, ...args);
    const socket = args[1];
    // Without an error listener a reset from the client would crash the process.
    socket.on("error", () => socket.destroy());
    socket.setTimeout(5000, () => socket.destroy());
    socket.end(REFUSAL, () => socket.destroy());
    return true;
  };
  return server;
}

const createServer = http.createServer;
http.createServer = function createServerWithoutUpgrades(...args) {
  return refuseUpgrades(createServer.apply(this, args));
};

module.exports = { refuseUpgrades };

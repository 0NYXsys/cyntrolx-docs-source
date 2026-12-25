// docker/refuse-upgrades.cjs keeps upgrade requests away from the Next.js 14
// upgrade handler, which proxies upgrades without the checks applied to normal
// requests (CVE-2026-44578). The 'upgrade' listener below stands in for the
// one Next.js registers.
import http from "node:http";
import { createRequire } from "node:module";
import net from "node:net";
import type { AddressInfo } from "node:net";
import { afterAll, describe, expect, it } from "vitest";

const originalCreateServer = http.createServer;
createRequire(import.meta.url)("../../docker/refuse-upgrades.cjs");

afterAll(() => {
  http.createServer = originalCreateServer;
});

async function listen(server: http.Server): Promise<number> {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return (server.address() as AddressInfo).port;
}

function rawRequest(port: number, request: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const socket = net.connect(port, "127.0.0.1", () => socket.write(request));
    let reply = "";
    socket.setEncoding("utf8");
    socket.on("data", (chunk) => (reply += chunk));
    socket.on("close", () => resolve(reply));
    socket.on("error", reject);
    socket.setTimeout(3000, () => {
      socket.destroy();
      reject(new Error(`no reply; got ${JSON.stringify(reply)}`));
    });
  });
}

describe("refuse-upgrades", () => {
  it("answers an upgrade request with 400 before the app sees it", async () => {
    const upgradesSeenByApp: string[] = [];
    const server = http.createServer((_req, res) => res.end("ok"));
    server.on("upgrade", (req, socket) => {
      upgradesSeenByApp.push(req.url ?? "");
      socket.end("HTTP/1.1 101 Switching Protocols\r\n\r\n");
    });
    const port = await listen(server);
    try {
      const reply = await rawRequest(
        port,
        "GET http://169.254.170.2/v2/credentials HTTP/1.1\r\n" +
          "Host: 169.254.170.2\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n",
      );
      expect(reply).toMatch(/^HTTP\/1\.1 400 /);
      expect(upgradesSeenByApp).toEqual([]);

      const res = await fetch(`http://127.0.0.1:${port}/`);
      expect(await res.text()).toBe("ok");
    } finally {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    }
  });
});

const { PeerServer } = require("peer");

const port = Number(process.env.PORT || 9000);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT must be a valid TCP port");
}

const peerServer = PeerServer({
  port,
  path: "/",
  proxied: process.env.TRUST_PROXY === "true",
  expire_timeout: 10000,
  alive_timeout: 60000,
  concurrent_limit: 100,
  allow_discovery: false
});

peerServer.on("connection", () => {
  console.log("[KOB signaling] peer connected");
});

peerServer.on("disconnect", () => {
  console.log("[KOB signaling] peer disconnected");
});

console.log(`[KOB signaling] PeerServer listening on port ${port}`);

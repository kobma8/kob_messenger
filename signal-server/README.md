# KOB self-hosted signaling server

This folder contains a self-hosted PeerServer for the Android app. It replaces the dependency on the public PeerJS Cloud service after a real hostname has been assigned and the Android client is configured to use it.

PeerServer handles signaling only. It does not store chat messages or transfer chat/file contents. WebRTC still needs working STUN/TURN connectivity between the phones.

## Requirements

- A Linux VPS or other always-on internet server.
- A public DNS name, for example `signal.your-domain.example`.
- Docker Engine with the Docker Compose plugin.
- Inbound TCP ports 80 and 443 available for Caddy's HTTPS certificate and client traffic. UDP 443 is optional (HTTP/3).
- The DNS A record must point to the server's public IPv4 address. Add an AAAA record only when the server has working public IPv6.

Have the account owner/adult handle any paid hosting or domain account. Do not put passwords, SSH private keys, provider tokens, or billing details into this repository or chat.

## Deploy

From this directory on the server:

```bash
cp .env.example .env
```

Edit `.env` and set `KOB_SIGNALING_DOMAIN` to the real hostname. Then start the services:

```bash
docker compose up -d --build
docker compose ps
docker compose logs -f caddy peerjs
```

Caddy obtains and renews the HTTPS certificate automatically when the DNS name points to this server and external ports 80/443 can reach Caddy.

## Verify

Open this URL in a browser, replacing the hostname with the value from `.env`:

```
https://signal.your-domain.example/peerjs/id
```

A successful response is a short, newly generated PeerJS ID. The server container's health check tests the same endpoint internally.

Do not expose container port 9000 directly to the internet; the public entry point should be Caddy on HTTPS. The server deliberately keeps peer discovery disabled and caps concurrent connections at 100.

## Android client

Do not change the app to a made-up hostname. After deployment has been verified, update the Android-only `www/index.html` so both the primary PeerJS connection and the diagnostics use the same hostname, HTTPS port 443, and root path `/`. Keep the existing STUN/TURN ICE configuration in the client. Then build and test the new APK on both phones.

The original web version on `main` must remain unchanged.

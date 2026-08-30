#!/usr/bin/env node

// Keeps mobile/.env's EXPO_PUBLIC_API_URL pointed at this machine's current
// LAN IPv4. A physical phone (Expo Go) can't reach `localhost` — it needs
// the dev machine's actual LAN address, which DHCP silently reassigns on
// every Wi-Fi reconnect. This bit us three separate times as "everything is
// broken" before we noticed the pattern — see AGENTS.md. Runs automatically
// via `npm start` (see the "prestart" script in package.json); `npx expo
// start` bypasses npm lifecycle hooks and won't trigger this, so prefer
// `npm start` going forward.

const os = require('os');
const fs = require('fs');
const path = require('path');

const PORT = 8090;
const ENV_PATH = path.join(__dirname, '..', '.env');

function findLanIP() {
  const interfaces = os.networkInterfaces();
  const candidates = [];

  for (const [name, addrs] of Object.entries(interfaces)) {
    for (const addr of addrs || []) {
      if (addr.family !== 'IPv4' || addr.internal) continue;
      if (addr.address.startsWith('169.254.')) continue; // link-local/APIPA, not a usable LAN IP
      if (/vEthernet|WSL|Virtual|Loopback/i.test(name)) continue; // Hyper-V/WSL virtual adapters
      candidates.push({ name, address: addr.address });
    }
  }

  if (candidates.length === 0) return null;

  // Prefer an adapter that's obviously the real network connection.
  const preferred = candidates.find((c) => /wi-?fi|ethernet/i.test(c.name));
  return (preferred || candidates[0]).address;
}

function main() {
  const ip = findLanIP();
  if (!ip) {
    console.warn('[update-lan-ip] Could not detect a LAN IPv4 address — leaving .env unchanged.');
    return;
  }

  const desiredLine = `EXPO_PUBLIC_API_URL=http://${ip}:${PORT}`;
  const existing = fs.existsSync(ENV_PATH) ? fs.readFileSync(ENV_PATH, 'utf8') : '';

  let updated;
  if (/^EXPO_PUBLIC_API_URL=.*$/m.test(existing)) {
    updated = existing.replace(/^EXPO_PUBLIC_API_URL=.*$/m, desiredLine);
  } else {
    updated = existing + (existing.length > 0 && !existing.endsWith('\n') ? '\n' : '') + desiredLine + '\n';
  }

  if (updated === existing) {
    console.log(`[update-lan-ip] Already up to date (${ip}).`);
    return;
  }

  fs.writeFileSync(ENV_PATH, updated);
  console.log(`[update-lan-ip] EXPO_PUBLIC_API_URL -> http://${ip}:${PORT}`);
}

main();

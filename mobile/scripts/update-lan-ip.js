#!/usr/bin/env node

// Keeps mobile/.env's EXPO_PUBLIC_API_URL pointed at a URL your phone
// (Expo Go) can actually reach. `localhost` doesn't work from a phone — it
// needs the dev machine's address *as seen from the LAN*.
//
// Prefer this machine's mDNS hostname (`<hostname>.local`) over a raw IP:
// DHCP silently reassigns the LAN IP on every Wi-Fi reconnect (bit us 4
// separate times as "everything is broken" before we noticed the pattern —
// see AGENTS.md), but the mDNS hostname stays constant across reconnects,
// so once it resolves, this whole class of bug goes away.
//
// mDNS only works if this machine is actually publishing it, which on
// Windows requires the Wi-Fi network profile to be set to **Private** (not
// Public) with Network Discovery on — see the README/AGENTS.md note next to
// this script for the exact one-time setup. If the hostname doesn't
// resolve (checked below via a real DNS lookup), we fall back to
// auto-detecting the LAN IP like before, so this script never leaves you
// stuck either way.
//
// Runs automatically via `npm start` (see the "prestart" script in
// package.json); `npx expo start` bypasses npm lifecycle hooks and won't
// trigger this, so prefer `npm start` going forward.

const os = require('os');
const fs = require('fs');
const path = require('path');
const mdns = require('multicast-dns');

const PORT = 8090;
const ENV_PATH = path.join(__dirname, '..', '.env');
const MDNS_QUERY_TIMEOUT_MS = 1500;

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

// Sends a REAL multicast DNS query on the wire (224.0.0.251:5353) and waits
// for an actual response, the same way a phone on the LAN would resolve
// this hostname. Deliberately NOT using Node's `dns.lookup` here — on
// Windows, `dns.lookup('<own-hostname>.local')` succeeds trivially via the
// OS's own-name shortcut even when nothing is actually publishing mDNS on
// the network, which would be a false positive (this bit us while building
// this script: it "resolved" to a link-local IPv6 address that no other
// device on the network could reach). Querying the wire is the only way to
// know a real responder (e.g. Windows' mDNS responder) is answering.
function queryMdns(hostname) {
  return new Promise((resolve) => {
    const responder = mdns();
    let settled = false;

    function finish(result) {
      if (settled) return;
      settled = true;
      responder.removeListener('response', onResponse);
      responder.destroy();
      resolve(result);
    }

    function onResponse(response) {
      const match = response.answers.find(
        (a) => a.type === 'A' && a.name.toLowerCase() === hostname.toLowerCase()
      );
      if (match) finish(match.data);
    }

    responder.on('response', onResponse);
    responder.on('error', () => finish(null));
    responder.on('ready', () => responder.query({ questions: [{ name: hostname, type: 'A' }] }));

    setTimeout(() => finish(null), MDNS_QUERY_TIMEOUT_MS);
  });
}

function writeEnvURL(url) {
  const desiredLine = `EXPO_PUBLIC_API_URL=${url}`;
  const existing = fs.existsSync(ENV_PATH) ? fs.readFileSync(ENV_PATH, 'utf8') : '';

  let updated;
  if (/^EXPO_PUBLIC_API_URL=.*$/m.test(existing)) {
    updated = existing.replace(/^EXPO_PUBLIC_API_URL=.*$/m, desiredLine);
  } else {
    updated = existing + (existing.length > 0 && !existing.endsWith('\n') ? '\n' : '') + desiredLine + '\n';
  }

  if (updated === existing) {
    console.log(`[update-lan-ip] Already up to date (${url}).`);
    return;
  }

  fs.writeFileSync(ENV_PATH, updated);
  console.log(`[update-lan-ip] EXPO_PUBLIC_API_URL -> ${url}`);
}

async function main() {
  const ip = findLanIP();
  const mdnsHostname = `${os.hostname()}.local`;
  const resolvedIP = await queryMdns(mdnsHostname);

  // Only trust the mDNS answer if it matches the real Wi-Fi/Ethernet IP.
  // This machine has a WSL virtual adapter (vEthernet) that answers mDNS
  // queries too, on its own private 172.x address — a real response isn't
  // enough on its own; it has to be the address your phone can actually
  // reach, or a phone resolving this hostname would get routed to an
  // address that only exists inside this machine's WSL virtual network.
  if (resolvedIP && resolvedIP === ip) {
    console.log(`[update-lan-ip] mDNS is working (${mdnsHostname} -> ${resolvedIP} over the wire, matches Wi-Fi IP).`);
    writeEnvURL(`http://${mdnsHostname}:${PORT}`);
    return;
  }

  if (resolvedIP) {
    console.warn(
      `[update-lan-ip] "${mdnsHostname}" resolved to ${resolvedIP}, but that's not this machine's LAN IP ` +
        `(${ip}) — looks like a virtual adapter (e.g. WSL) is answering instead of the real network. ` +
        'Falling back to the raw LAN IP for safety.'
    );
  } else {
    console.warn(
      `[update-lan-ip] "${mdnsHostname}" did not resolve on this machine, so it likely won't resolve from ` +
        'your phone either — falling back to a raw LAN IP (which WILL drift again on reconnect). To fix this ' +
        'for good on Windows: Settings > Network & Internet > Wi-Fi > (your network) > set network profile to ' +
        '"Private", then confirm "Network Discovery" is on. See AGENTS.md for details.'
    );
  }

  if (!ip) {
    console.warn('[update-lan-ip] Could not detect a LAN IPv4 address either — leaving .env unchanged.');
    return;
  }

  writeEnvURL(`http://${ip}:${PORT}`);
}

main();

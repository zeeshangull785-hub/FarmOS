const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

function pickLanIp() {
  const nets = os.networkInterfaces();
  const candidates = [];

  for (const [name, addrs] of Object.entries(nets)) {
    if (!addrs) continue;
    const lower = name.toLowerCase();
    // Skip virtual/VPN adapters like Tailscale, WSL, Hyper-V, VirtualBox, Docker
    if (/tailscale|vethernet|wsl|docker|virtualbox|vmware|loopback|zerotier|wireguard/.test(lower)) {
      continue;
    }
    for (const addr of addrs) {
      if (addr.family !== 'IPv4' || addr.internal) continue;
      // Skip Tailscale CGNAT (100.64.0.0/10) and link-local (169.254.x.x)
      if (addr.address.startsWith('169.254.')) continue;
      const parts = addr.address.split('.').map(Number);
      if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) continue;

      const isWifi = /wi-?fi|wlan|wireless/.test(lower);
      const isPrivateLan = addr.address.startsWith('192.168.') || addr.address.startsWith('10.');
      candidates.push({ name, address: addr.address, score: (isWifi ? 10 : 0) + (isPrivateLan ? 5 : 0) });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  return candidates[0] || null;
}

const picked = pickLanIp();
const env = { ...process.env };
if (picked) {
  env.REACT_NATIVE_PACKAGER_HOSTNAME = picked.address;
  console.log(`[FarmOS] Using ${picked.name} IP: ${picked.address}`);
} else {
  console.log('[FarmOS] No LAN IP detected; falling back to Expo default.');
}

const expoCli = require.resolve('expo/bin/cli');

const args = [expoCli, 'start', ...process.argv.slice(2)];
const child = spawn(process.execPath, args, {
  stdio: 'inherit',
  env,
});

child.on('exit', (code) => process.exit(code ?? 0));

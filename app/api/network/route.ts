import { NextResponse } from 'next/server';
import os from 'os';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function findLanIp(): string {
  const interfaces = os.networkInterfaces();
  let fallback = '';
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name] || []) {
      if (iface.family !== 'IPv4' || iface.internal) continue;
      const lower = name.toLowerCase();
      // Prefer Wi-Fi / Ethernet adapters over virtual ones (Docker, VPN, Hyper-V...)
      if (lower.includes('wi-fi') || lower.includes('wlan') || lower.includes('wireless') || lower.includes('ethernet') || lower.startsWith('en') || lower.startsWith('eth')) {
        return iface.address;
      }
      if (!fallback) fallback = iface.address;
    }
  }
  return fallback || '127.0.0.1';
}

// GET /api/network — address other devices can use to open the dashboard
export async function GET(request: Request) {
  try {
    const host = request.headers.get('x-forwarded-host') || request.headers.get('host') || '';
    const proto = (request.headers.get('x-forwarded-proto') || new URL(request.url).protocol.replace(':', '')).split(',')[0].trim();
    const [hostname, hostPort] = host.split(':');
    const isLocalHost = !hostname || hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '0.0.0.0';

    // Deployed behind a real domain (e.g. Render): that public URL is what phones should use.
    if (!isLocalHost && !/^\d+\.\d+\.\d+\.\d+$/.test(hostname)) {
      return NextResponse.json({ success: true, localIp: hostname, port: hostPort ? Number(hostPort) : null, networkUrl: `${proto}://${host}` });
    }

    const port = hostPort || process.env.PORT || '3000';
    const localIp = isLocalHost ? findLanIp() : hostname;
    return NextResponse.json({
      success: true,
      localIp,
      port: Number(port),
      networkUrl: `http://${localIp}:${port}`,
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

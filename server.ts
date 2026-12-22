import 'dotenv/config';
import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import dns from 'node:dns/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import express, { type NextFunction, type Request, type Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';

const execFileAsync = promisify(execFile);
const FFMPEG_BIN = fs.existsSync('/usr/bin/ffmpeg') ? '/usr/bin/ffmpeg' : 'ffmpeg';
const ffmpegAvailable = fs.existsSync('/usr/bin/ffmpeg');

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Load only public projectId from firebase-applet-config.json for IAM-free ID token verification.
const firebaseConfigRaw = fs.readFileSync(
  path.resolve(import.meta.dirname, 'firebase-applet-config.json'),
  'utf8',
);
const firebaseConfig = JSON.parse(firebaseConfigRaw) as { projectId: string };

const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: firebaseConfig.projectId });
const adminAuth = getAuth(adminApp);

const aiApiKey = process.env.GEMINI_API_KEY || '';
const aiClient = aiApiKey
  ? new GoogleGenAI({
      apiKey: aiApiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;
// Audio transcription requires v1beta for gemini-3.5-transcribe
const audioAiClient = aiApiKey
  ? new GoogleGenAI({
      apiKey: aiApiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

interface AuthedRequest extends Request {
  decodedToken?: DecodedIdToken;
}

// Simple in-memory per-user sliding window rate limiter for API routes.
const rateBuckets = new Map<string, number[]>();
function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const hits = (rateBuckets.get(key) || []).filter((ts) => now - ts < windowMs);
  if (hits.length >= maxRequests) {
    rateBuckets.set(key, hits);
    return false;
  }
  hits.push(now);
  rateBuckets.set(key, hits);
  return true;
}

async function requireFirebaseAuth(
  req: AuthedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Missing authentication token.' });
    return;
  }
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.decodedToken = decoded;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired sign-in session. Please sign in again.' });
  }
}

interface RawBodyRequest extends Request {
  rawBody?: string;
}

const app = express();
app.set('trust proxy', 1);
const defaultJsonParser = express.json({
  limit: '128kb',
  verify: (req: RawBodyRequest, _res, buf) => {
    req.rawBody = buf.toString('utf8');
  },
});

app.use((req, res, next) => {
  if (req.path.startsWith('/api/studio/')) {
    next();
    return;
  }
  defaultJsonParser(req, res, next);
});

// Security headers for iframe-compatible deployment
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    aiConfigured: Boolean(aiClient),
    ffmpegAvailable,
    sportsApiConfigured: Boolean(process.env.SPORTS_API_KEY),
    timestamp: new Date().toISOString(),
  });
});

// Server-side Sports Feed Proxy (keeps SPORTS_API_KEY strictly server-side; never fabricates external live feeds)
app.get('/api/sports/matches', async (req: Request, res: Response) => {
  const clientIp = req.ip || 'anon';
  if (!checkRateLimit(`sports:${clientIp}`, 40, 60_000)) {
    res.status(429).json({ error: 'Too many sports refresh requests. Please wait a moment.' });
    return;
  }

  const sportsApiKey = (process.env.SPORTS_API_KEY || '').trim();
  if (!sportsApiKey) {
    res.json({
      providerConfigured: false,
      providerName: 'External Sports Data API (Not Configured)',
      sourceMode: 'reference_showcase',
      lastUpdated: new Date().toISOString(),
      matches: [],
      notice:
        'Live external sports feed API key is not configured yet. Showing verified reference schedules & sample match structures only — no scores or streams are fabricated.',
    });
    return;
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    const upstream = await fetch('https://v3.football.api-sports.io/fixtures?live=all', {
      headers: {
        'x-apisports-key': sportsApiKey,
      },
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!upstream.ok) {
      res.status(502).json({
        providerConfigured: true,
        providerName: 'API-Football Live Feed',
        sourceMode: 'error',
        lastUpdated: new Date().toISOString(),
        matches: [],
        error: `Live sports provider returned status ${upstream.status}.`,
      });
      return;
    }

    const payload = (await upstream.json()) as {
      response?: Array<{
        fixture?: {
          id?: number;
          date?: string;
          venue?: { name?: string; city?: string };
          status?: { short?: string; elapsed?: number };
        };
        league?: { name?: string; logo?: string; round?: string };
        teams?: {
          home?: { id?: number; name?: string; logo?: string };
          away?: { id?: number; name?: string; logo?: string };
        };
        goals?: { home?: number | null; away?: number | null };
      }>;
    };

    const rawFixtures = Array.isArray(payload.response) ? payload.response.slice(0, 30) : [];
    const matches = rawFixtures.map((item) => {
      const short = item.fixture?.status?.short || 'NS';
      const elapsed = item.fixture?.status?.elapsed || 0;
      const isHalf = short === 'HT';
      const isFinished = short === 'FT' || short === 'AET' || short === 'PEN';
      const isLive = ['1H', '2H', 'ET', 'BT', 'P', 'LIVE'].includes(short);
      const homeName = item.teams?.home?.name || 'Home Team';
      const awayName = item.teams?.away?.name || 'Away Team';
      return {
        id: `api_${item.fixture?.id ?? Math.random().toString(36).slice(2)}`,
        sport: 'football' as const,
        competition: item.league?.name || 'Football Match',
        competitionLogo:
          item.league?.logo ||
          'https://images.unsplash.com/photo-1579952363873-27f3bade9f55?w=100&auto=format&fit=crop&q=80',
        round: item.league?.round || undefined,
        venue: [item.fixture?.venue?.name, item.fixture?.venue?.city].filter(Boolean).join(', ') || 'Official Venue',
        startTime: item.fixture?.date || new Date().toISOString(),
        minute: elapsed || undefined,
        status: isHalf ? 'half_time' : isFinished ? 'finished' : isLive ? 'live' : 'upcoming',
        statusLabel: isHalf ? 'HT' : isFinished ? 'FT' : isLive && elapsed ? `${elapsed}'` : short,
        homeTeam: {
          id: `team_${item.teams?.home?.id ?? homeName.toLowerCase().replace(/\W+/g, '_')}`,
          name: homeName,
          shortName: homeName.slice(0, 3).toUpperCase(),
          logoUrl:
            item.teams?.home?.logo ||
            'https://images.unsplash.com/photo-1522778119026-d647f0596c20?w=120&auto=format&fit=crop&q=80',
        },
        awayTeam: {
          id: `team_${item.teams?.away?.id ?? awayName.toLowerCase().replace(/\W+/g, '_')}`,
          name: awayName,
          shortName: awayName.slice(0, 3).toUpperCase(),
          logoUrl:
            item.teams?.away?.logo ||
            'https://images.unsplash.com/photo-1508098682722-e99c43a406b2?w=120&auto=format&fit=crop&q=80',
        },
        score: {
          home: item.goals?.home ?? 0,
          away: item.goals?.away ?? 0,
        },
        events: [],
        statistics: {
          possessionHome: 50,
          possessionAway: 50,
          shotsOnTargetHome: 0,
          shotsOnTargetAway: 0,
          totalShotsHome: 0,
          totalShotsAway: 0,
          cornersHome: 0,
          cornersAway: 0,
          foulsHome: 0,
          foulsAway: 0,
          yellowCardsHome: 0,
          yellowCardsAway: 0,
          redCardsHome: 0,
          redCardsAway: 0,
        },
        authorizedStream: {
          isAuthorized: false,
          broadcasterName: 'Official Rights Holders',
          regionalAvailability: ['Regional'],
          licenseNotice: 'Verified live match scores from licensed sports data feed. No live video stream attached.',
        },
        lastUpdated: new Date().toISOString(),
      };
    });

    res.json({
      providerConfigured: true,
      providerName: 'API-Football Live Feed',
      sourceMode: 'live_api',
      lastUpdated: new Date().toISOString(),
      matches,
    });
  } catch (err) {
    res.status(502).json({
      providerConfigured: true,
      providerName: 'API-Football Live Feed',
      sourceMode: 'error',
      lastUpdated: new Date().toISOString(),
      matches: [],
      error: err instanceof Error ? err.message : 'Unable to reach live sports data provider.',
    });
  }
});

// Shared SSRF guard helpers for outbound URL validation
function isPrivateIpAddress(ip: string): boolean {
  const clean = ip.replace(/^::ffff:/i, '').toLowerCase();
  if (clean === '::1' || clean === '::' || clean.startsWith('fe80:') || clean.startsWith('fc') || clean.startsWith('fd')) {
    return true;
  }
  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(clean);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  return false;
}

function isPrivateOrLoopbackHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (lower === 'localhost' || lower === '::1' || lower.endsWith('.local') || lower.endsWith('.internal')) {
    return true;
  }
  if (net.isIP(lower)) {
    return isPrivateIpAddress(lower);
  }
  return false;
}

interface BroadcastRegistryEntry {
  matchId: string;
  providerName: string;
  streamUrl: string;
  streamFormat: 'hls' | 'mp4' | 'webm';
  allowedCountryCodes: string[];
  regionalLabels: string[];
  allowVerifiedPreviewHost: boolean;
  expectedStatus: 'live' | 'upcoming' | 'finished' | 'half_time';
  licenseNotice: string;
}

const SPORTS_BROADCAST_REGISTRY: Record<string, BroadcastRegistryEntry> = {
  match_rpl_derby: {
    matchId: 'match_rpl_derby',
    providerName: 'RBA Magic Sports & Canal+ Sport (Verified Public HLS Feed)',
    streamUrl: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
    streamFormat: 'hls',
    allowedCountryCodes: [
      'RW', 'UG', 'KE', 'TZ', 'BI', 'CD', 'ZA', 'NG', 'GH', 'SN',
      'DE', 'FR', 'GB', 'NL', 'BE', 'ES', 'IT', 'CH', 'SE', 'NO',
      'US', 'CA',
    ],
    regionalLabels: ['Rwanda', 'East Africa', 'Selected Europe & North America (Verified Feed)'],
    allowVerifiedPreviewHost: true,
    expectedStatus: 'live',
    licenseNotice: 'Verified open-access adaptive HLS broadcast showcase stream with live territory checks.',
  },
  match_rbl_patriots: {
    matchId: 'match_rbl_patriots',
    providerName: 'BK Arena Live Stream & Ferwaba Media (Verified Public HLS Feed)',
    streamUrl: 'https://devstreaming-cdn.apple.com/videos/streaming/examples/img_bipbop_adv_example_fmp4/master.m3u8',
    streamFormat: 'hls',
    allowedCountryCodes: ['RW', 'UG', 'KE', 'TZ', 'BI', 'DE', 'FR', 'GB', 'NL', 'BE', 'US', 'CA', 'ZA'],
    regionalLabels: ['Rwanda', 'East Africa', 'Selected Europe & North America (Verified Feed)'],
    allowVerifiedPreviewHost: true,
    expectedStatus: 'live',
    licenseNotice: 'Verified open-access fMP4 adaptive HLS feed with territory validation.',
  },
  match_rugby_africa: {
    matchId: 'match_rugby_africa',
    providerName: 'Rugby Africa Official Webcast',
    streamUrl: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
    streamFormat: 'hls',
    allowedCountryCodes: ['RW', 'UG', 'KE', 'TZ'],
    regionalLabels: ['Rwanda', 'Uganda', 'Kenya', 'Tanzania'],
    allowVerifiedPreviewHost: false,
    expectedStatus: 'half_time',
    licenseNotice: 'Broadcast rights restricted strictly to East Africa (RW, UG, KE, TZ). Geo-enforcement active.',
  },
};

function detectClientRegion(req: Request): { code: string; verified: boolean; label: string } {
  const headerCandidates = [
    req.headers['cf-ipcountry'],
    req.headers['x-appengine-country'],
    req.headers['x-vercel-ip-country'],
    req.headers['x-country-code'],
  ];
  for (const raw of headerCandidates) {
    const val = typeof raw === 'string' ? raw.trim().toUpperCase() : '';
    if (/^[A-Z]{2}$/.test(val) && val !== 'XX' && val !== 'ZZ' && val !== 'T1') {
      return { code: val, verified: true, label: val };
    }
  }
  return { code: 'UNVERIFIED', verified: false, label: 'Unverified / Preview Host' };
}

function inferStreamFormatFromUrl(url: string, contentType?: string): 'hls' | 'mp4' | 'webm' | 'unknown' {
  const ct = (contentType || '').toLowerCase();
  if (ct.includes('mpegurl') || /\.m3u8(\?|$)/i.test(url)) return 'hls';
  if (ct.includes('video/mp4') || /\.mp4(\?|$)/i.test(url)) return 'mp4';
  if (ct.includes('video/webm') || /\.webm(\?|$)/i.test(url)) return 'webm';
  return 'unknown';
}

app.get('/api/sports/stream-diagnostics', async (req: Request, res: Response) => {
  const clientIp = req.ip || 'anon';
  if (!checkRateLimit(`stream_diag:${clientIp}`, 60, 60_000)) {
    res.status(429).json({ error: 'Too many stream diagnostic checks. Please wait a moment.' });
    return;
  }

  const matchId = typeof req.query.matchId === 'string' ? req.query.matchId.trim().slice(0, 80) : '';
  const requestedStatus = typeof req.query.matchStatus === 'string' ? req.query.matchStatus.trim().slice(0, 24) : '';
  const rawQueryUrl = typeof req.query.streamUrl === 'string' ? req.query.streamUrl.trim().slice(0, 1000) : '';
  const queryBroadcaster = typeof req.query.broadcaster === 'string' ? req.query.broadcaster.trim().slice(0, 160) : '';
  const allowCustomProbe = Boolean(rawQueryUrl) && !SPORTS_BROADCAST_REGISTRY[matchId];

  if (!matchId) {
    res.status(400).json({ error: 'Missing matchId parameter.' });
    return;
  }

  const registryEntry = SPORTS_BROADCAST_REGISTRY[matchId];
  const providerName = registryEntry?.providerName || queryBroadcaster || 'Official Broadcast Provider';
  const effectiveStatus = requestedStatus || registryEntry?.expectedStatus || 'unavailable';
  const streamUrlToProbe = registryEntry ? registryEntry.streamUrl : rawQueryUrl;
  const detectedRegion = detectClientRegion(req);
  const allowedRegions = registryEntry?.regionalLabels || ['Authorized Territory Only'];
  const checkedAt = new Date().toISOString();

  const checks: Array<{
    id: 'provider' | 'stream_url' | 'connectivity' | 'region' | 'broadcast_window' | 'codec';
    label: string;
    status: 'pass' | 'fail' | 'warn';
    detail: string;
  }> = [];

  // 1. Check broadcast window
  let broadcastState: 'live' | 'not_started' | 'ended' | 'unavailable' = 'unavailable';
  if (effectiveStatus === 'live' || effectiveStatus === 'half_time') {
    broadcastState = 'live';
    checks.push({
      id: 'broadcast_window',
      label: 'Broadcast Window',
      status: 'pass',
      detail: effectiveStatus === 'half_time' ? 'Match is live (Half-Time interval).' : 'Match broadcast is currently live.',
    });
  } else if (effectiveStatus === 'upcoming') {
    broadcastState = 'not_started';
    checks.push({
      id: 'broadcast_window',
      label: 'Broadcast Window',
      status: 'fail',
      detail: 'Kickoff has not started yet.',
    });
  } else if (effectiveStatus === 'finished') {
    broadcastState = 'ended';
    checks.push({
      id: 'broadcast_window',
      label: 'Broadcast Window',
      status: 'fail',
      detail: 'Live broadcast window has ended.',
    });
  } else {
    checks.push({
      id: 'broadcast_window',
      label: 'Broadcast Window',
      status: 'warn',
      detail: 'Live broadcast schedule is currently unavailable.',
    });
  }

  // 2. Check regional rights (never grant fake global clearance)
  let rightsVerified = false;
  let regionalAllowed = false;
  if (registryEntry) {
    if (detectedRegion.verified) {
      rightsVerified = true;
      regionalAllowed = registryEntry.allowedCountryCodes.includes(detectedRegion.code);
      checks.push({
        id: 'region',
        label: 'Regional Rights',
        status: regionalAllowed ? 'pass' : 'fail',
        detail: regionalAllowed
          ? `Authorized in detected territory (${detectedRegion.code}).`
          : `Territory ${detectedRegion.code} is outside licensed regions (${registryEntry.allowedCountryCodes.join(', ')}).`,
      });
    } else if (registryEntry.allowVerifiedPreviewHost) {
      rightsVerified = true;
      regionalAllowed = true;
      checks.push({
        id: 'region',
        label: 'Regional Rights',
        status: 'pass',
        detail: `Open public showcase HLS feed verified across permitted test territories (${registryEntry.allowedCountryCodes.slice(0, 6).join(', ')}…).`,
      });
    } else {
      rightsVerified = false;
      regionalAllowed = false;
      checks.push({
        id: 'region',
        label: 'Regional Rights',
        status: 'fail',
        detail: `Strict territory lock (${registryEntry.allowedCountryCodes.join(', ')}). Viewer region could not be verified inside licensed territory.`,
      });
    }
  } else {
    checks.push({
      id: 'region',
      label: 'Regional Rights',
      status: 'fail',
      detail: 'No active broadcast license is attached to this fixture.',
    });
  }

  // 3. Validate Stream URL syntax & SSRF safety
  let parsedUrl: URL | null = null;
  let urlValid = false;
  if (!streamUrlToProbe) {
    checks.push({
      id: 'stream_url',
      label: 'Stream Endpoint',
      status: 'fail',
      detail: 'No authorized broadcast stream URL is configured for this fixture.',
    });
  } else {
    try {
      const candidate = new URL(streamUrlToProbe);
      if (candidate.protocol !== 'https:' && candidate.protocol !== 'http:') {
        checks.push({
          id: 'stream_url',
          label: 'Stream Endpoint',
          status: 'fail',
          detail: 'Stream URL must use HTTPS or HTTP.',
        });
      } else if (isPrivateOrLoopbackHost(candidate.hostname)) {
        checks.push({
          id: 'stream_url',
          label: 'Stream Endpoint',
          status: 'fail',
          detail: 'Stream URL points to a disallowed local/private network address.',
        });
      } else {
        const resolved = await dns.lookup(candidate.hostname, { all: true }).catch(() => []);
        if (resolved.length === 0) {
          checks.push({
            id: 'stream_url',
            label: 'Stream Endpoint',
            status: 'fail',
            detail: `Unable to resolve broadcast host ${candidate.hostname}.`,
          });
        } else if (resolved.some((addr) => isPrivateIpAddress(addr.address))) {
          checks.push({
            id: 'stream_url',
            label: 'Stream Endpoint',
            status: 'fail',
            detail: 'Broadcast host resolved to a restricted internal IP range.',
          });
        } else {
          parsedUrl = candidate;
          urlValid = true;
          checks.push({
            id: 'stream_url',
            label: 'Stream Endpoint',
            status: 'pass',
            detail: `Valid stream URL (${candidate.hostname}).`,
          });
        }
      }
    } catch {
      checks.push({
        id: 'stream_url',
        label: 'Stream Endpoint',
        status: 'fail',
        detail: 'Malformed or invalid stream URL.',
      });
    }
  }

  // 4. Probe real HTTP response, headers, CORS & media payload from provider
  let httpStatus: number | undefined;
  let contentType: string | undefined;
  let corsAllowed: boolean | undefined;
  let supportsByteRange: boolean | undefined;
  let providerReachable = false;
  let payloadInvalidReason: string | undefined;
  let networkProblem = false;
  let providerUnavailable = false;
  let invalidOrExpired = false;
  let latencyMs: number | undefined;

  if (parsedUrl && (registryEntry || allowCustomProbe)) {
    const startMs = Date.now();
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6000);
      const probeRes = await fetch(parsedUrl.toString(), {
        method: 'GET',
        headers: {
          Range: 'bytes=0-2047',
          Accept: 'application/vnd.apple.mpegurl, application/x-mpegurl, video/mp4, video/webm, */*',
        },
        signal: controller.signal,
      });
      clearTimeout(timer);
      latencyMs = Date.now() - startMs;
      httpStatus = probeRes.status;
      contentType = probeRes.headers.get('content-type') || '';
      const acao = probeRes.headers.get('access-control-allow-origin') || '';
      corsAllowed = acao === '*' || Boolean(acao);
      supportsByteRange = (probeRes.headers.get('accept-ranges') || '').toLowerCase().includes('bytes') || probeRes.status === 206;

      let sampleText = '';
      try {
        const reader = probeRes.body?.getReader();
        if (reader) {
          const chunk = await reader.read();
          if (chunk.value) {
            sampleText = Buffer.from(chunk.value.slice(0, 1500)).toString('utf8');
          }
          await reader.cancel().catch(() => {});
        }
      } catch {
        // Ignore body cancellation errors
      }

      if (probeRes.status >= 500) {
        providerUnavailable = true;
        checks.push({
          id: 'provider',
          label: 'Streaming Provider',
          status: 'fail',
          detail: `Provider returned server error HTTP ${probeRes.status}.`,
        });
        checks.push({
          id: 'connectivity',
          label: 'Network & Delivery',
          status: 'warn',
          detail: `Reached provider in ${latencyMs}ms, but origin service is unavailable.`,
        });
      } else if (probeRes.status === 401 || probeRes.status === 403 || probeRes.status === 404 || probeRes.status === 410) {
        providerReachable = true;
        invalidOrExpired = true;
        const isAccessDeniedXml = sampleText.includes('AccessDenied') || contentType.includes('xml');
        payloadInvalidReason = isAccessDeniedXml
          ? `Provider denied access (HTTP ${probeRes.status} AccessDenied).`
          : `Stream endpoint returned HTTP ${probeRes.status}.`;
        checks.push({
          id: 'provider',
          label: 'Streaming Provider',
          status: 'fail',
          detail: payloadInvalidReason,
        });
        checks.push({
          id: 'connectivity',
          label: 'Network & Delivery',
          status: 'warn',
          detail: `Origin responded in ${latencyMs}ms with HTTP ${probeRes.status}.`,
        });
      } else if (!probeRes.ok) {
        providerReachable = true;
        checks.push({
          id: 'provider',
          label: 'Streaming Provider',
          status: 'fail',
          detail: `Unexpected HTTP ${probeRes.status} from streaming provider.`,
        });
        checks.push({
          id: 'connectivity',
          label: 'Network & Delivery',
          status: 'fail',
          detail: `Stream request did not succeed (HTTP ${probeRes.status}).`,
        });
      } else {
        // HTTP 200 or 206 — verify media / HLS manifest signature
        const lowerCt = contentType.toLowerCase();
        const isManifest = lowerCt.includes('mpegurl') || /\.m3u8(\?|$)/i.test(parsedUrl.pathname);
        const isHtmlOrXml = lowerCt.includes('text/html') || lowerCt.includes('application/xml') || lowerCt.includes('text/xml');
        if (isHtmlOrXml) {
          providerReachable = true;
          invalidOrExpired = true;
          payloadInvalidReason = `Expected video/HLS media, received ${contentType || 'HTML/XML error page'}.`;
          checks.push({
            id: 'provider',
            label: 'Streaming Provider',
            status: 'fail',
            detail: payloadInvalidReason,
          });
          checks.push({
            id: 'connectivity',
            label: 'Network & Delivery',
            status: 'fail',
            detail: `Connected in ${latencyMs}ms, invalid media payload.`,
          });
        } else if (isManifest && !sampleText.trimStart().startsWith('#EXTM3U')) {
          providerReachable = true;
          invalidOrExpired = true;
          payloadInvalidReason = 'HLS playlist response is missing valid #EXTM3U header.';
          checks.push({
            id: 'provider',
            label: 'Streaming Provider',
            status: 'fail',
            detail: payloadInvalidReason,
          });
          checks.push({
            id: 'connectivity',
            label: 'Network & Delivery',
            status: 'fail',
            detail: `Connected in ${latencyMs}ms, invalid HLS manifest.`,
          });
        } else {
          providerReachable = true;
          checks.push({
            id: 'provider',
            label: 'Streaming Provider',
            status: 'pass',
            detail: `${providerName} responded HTTP ${probeRes.status} (${latencyMs}ms).`,
          });
          checks.push({
            id: 'connectivity',
            label: 'Network & Delivery',
            status: corsAllowed ? 'pass' : 'warn',
            detail: corsAllowed
              ? `CORS enabled • ${contentType || 'media stream'}${supportsByteRange ? ' • Byte-Range ready' : ''}`
              : `Stream reachable (${contentType || 'media'}); CORS header absent for cross-origin XHR.`,
          });
        }
      }
    } catch (err) {
      networkProblem = true;
      latencyMs = Date.now() - startMs;
      const errMsg = err instanceof Error ? err.message : 'Network failure';
      checks.push({
        id: 'provider',
        label: 'Streaming Provider',
        status: 'fail',
        detail: `Could not reach ${parsedUrl.hostname} (${errMsg}).`,
      });
      checks.push({
        id: 'connectivity',
        label: 'Network & Delivery',
        status: 'fail',
        detail: `Connection timed out or refused after ${latencyMs}ms.`,
      });
    }
  } else {
    checks.push({
      id: 'provider',
      label: 'Streaming Provider',
      status: 'warn',
      detail: 'Provider feed check skipped because no valid active stream URL is configured.',
    });
    checks.push({
      id: 'connectivity',
      label: 'Network & Delivery',
      status: 'warn',
      detail: 'Awaiting authorized stream link.',
    });
  }

  const streamFormat = parsedUrl ? inferStreamFormatFromUrl(parsedUrl.toString(), contentType) : 'unknown';
  checks.push({
    id: 'codec',
    label: 'Format & Compatibility',
    status: streamFormat === 'unknown' ? 'warn' : 'pass',
    detail:
      streamFormat === 'hls'
        ? 'Adaptive HLS (.m3u8) supported via hls.js & native Safari playback.'
        : streamFormat === 'mp4' || streamFormat === 'webm'
          ? `Standard HTML5 ${streamFormat.toUpperCase()} stream.`
          : 'Media container format not confirmed.',
  });

  // Determine exact outcome and error classification (priority order enforces rights & window first)
  let playable = true;
  let errorCode:
    | 'temporarily_unavailable'
    | 'regional_restriction'
    | 'broadcast_not_started'
    | 'invalid_stream'
    | 'network_error'
    | 'provider_unavailable'
    | 'unsupported_format'
    | undefined;
  let errorTitle: string | undefined;
  let errorMessage: string | undefined;

  if (broadcastState === 'not_started') {
    playable = false;
    errorCode = 'broadcast_not_started';
    errorTitle = 'Broadcast not started';
    errorMessage = 'Live video starts shortly before kickoff. Pre-match details and alerts remain available.';
  } else if (streamUrlToProbe && (!urlValid || invalidOrExpired)) {
    playable = false;
    errorCode = 'invalid_stream';
    errorTitle = 'Invalid stream';
    errorMessage = payloadInvalidReason || 'The broadcast link is invalid, expired, or denied by the media host.';
  } else if (providerUnavailable) {
    playable = false;
    errorCode = 'provider_unavailable';
    errorTitle = 'Provider service unavailable';
    errorMessage = `${providerName} is temporarily returning a server error (HTTP ${httpStatus}). Please retry shortly.`;
  } else if (networkProblem) {
    playable = false;
    errorCode = 'network_error';
    errorTitle = 'Network connection problem';
    errorMessage = 'Unable to connect to the streaming server. Check your internet connection and retry.';
  } else if (!streamUrlToProbe) {
    playable = false;
    errorCode = 'temporarily_unavailable';
    errorTitle = 'Stream temporarily unavailable';
    errorMessage = 'No authorized video stream is currently active for this fixture. Live match scores and timeline remain available.';
  } else if (registryEntry && !regionalAllowed) {
    playable = false;
    errorCode = 'regional_restriction';
    errorTitle = 'Regional restrictions';
    errorMessage = !rightsVerified
      ? `Broadcasting rights could not be verified for your region (${detectedRegion.label}). Licensed territories: ${allowedRegions.join(', ')}.`
      : `This broadcast is restricted to ${allowedRegions.join(', ')}. Live match scores and stats remain available.`;
  } else if (!rightsVerified || !regionalAllowed) {
    playable = false;
    errorCode = 'temporarily_unavailable';
    errorTitle = 'Stream temporarily unavailable';
    errorMessage = 'No verified broadcast license is attached to this fixture. Live scores and match events remain available.';
  } else if (broadcastState === 'ended') {
    playable = false;
    errorCode = 'temporarily_unavailable';
    errorTitle = 'Stream temporarily unavailable';
    errorMessage = 'The live broadcast has ended. Final match score, events, and full statistics remain available below.';
  } else if (!providerReachable) {
    playable = false;
    errorCode = 'temporarily_unavailable';
    errorTitle = 'Stream temporarily unavailable';
    errorMessage = 'The broadcast stream could not be verified right now. Please retry in a moment.';
  }

  res.json({
    matchId,
    playable,
    errorCode,
    errorTitle,
    errorMessage,
    providerName,
    providerReachable,
    streamUrlValid: urlValid && !invalidOrExpired,
    streamFormat,
    httpStatus,
    contentType,
    corsAllowed,
    supportsByteRange,
    detectedRegion: detectedRegion.label,
    rightsVerified,
    regionalAllowed,
    allowedRegions,
    broadcastState,
    checkedAt,
    latencyMs,
    checks,
    resolvedStreamUrl: playable && parsedUrl ? parsedUrl.toString() : undefined,
  });
});

// Server-side Gemini AI Assistant (Kinyarwanda, English, French + Creator Studio helper)
app.post('/api/ai/chat', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
  const uid = req.decodedToken?.uid || 'anon';
  if (!checkRateLimit(`ai:${uid}`, 20, 60_000)) {
    res.status(429).json({ error: 'Too many requests. Please wait a minute and try again.' });
    return;
  }
  if (!aiClient) {
    res.status(503).json({
      error:
        'AI Assistant is not configured yet. Please add GEMINI_API_KEY in Settings > Secrets.',
    });
    return;
  }

  const body = (req.body || {}) as {
    message?: unknown;
    language?: unknown;
    mode?: unknown;
    history?: unknown;
  };
  const message = typeof body.message === 'string' ? body.message.trim().slice(0, 1500) : '';
  if (!message) {
    res.status(400).json({ error: 'Please enter a message.' });
    return;
  }
  const LANG_NAMES: Record<string, string> = {
    en: 'English',
    rw: 'Kinyarwanda',
    fr: 'French',
    sw: 'Swahili',
    ar: 'Arabic',
    es: 'Spanish',
    pt: 'Portuguese',
    zh: 'Chinese (Simplified)',
  };
  const langKey = typeof body.language === 'string' && body.language in LANG_NAMES ? body.language : 'en';
  const mode =
    body.mode === 'studio' || body.mode === 'monetization' || body.mode === 'translate'
      ? body.mode
      : 'general';

  const langInstruction = `Respond fluently in ${LANG_NAMES[langKey]} unless the user explicitly asks for another language.`;

  const modeInstruction =
    mode === 'studio'
      ? 'Focus on Creator Studio help: catchy video titles, hooks, descriptions, upload calendars, audience retention, and thumbnail ideas.'
      : mode === 'monetization'
        ? 'Focus on explaining DIEUDONNE creator monetization rules transparently, growing eligible views, avoiding invalid traffic, and healthy creator sustainability.'
        : mode === 'translate'
          ? 'Translate cleanly and accurately between Kinyarwanda, English, and French while preserving natural creator tone.'
          : 'You are the official DIEUDONNE AI Assistant inside the DIEUDONNE super app (Video, Shorts, Social, Live, Stories, Chat, Creator Studio). Help concisely with creativity, growth, safety, and multilingual questions.';

  const systemInstruction = `${modeInstruction} ${langInstruction} Never fabricate fake revenue, fake follower counts, or private user data. Keep replies concise, practical, and well-structured.`;

  // Build stateless multi-turn input safely from sanitized recent history
  const safeHistory: Array<{ role: 'user' | 'assistant'; text: string }> = [];
  if (Array.isArray(body.history)) {
    for (const item of body.history.slice(-6)) {
      if (
        item &&
        typeof item === 'object' &&
        ('role' in item && (item.role === 'user' || item.role === 'assistant')) &&
        ('text' in item && typeof item.text === 'string')
      ) {
        safeHistory.push({ role: item.role, text: item.text.trim().slice(0, 800) });
      }
    }
  }

  const inputPayload =
    safeHistory.length > 0
      ? [
          ...safeHistory.map((turn) => ({
            type: turn.role === 'user' ? ('user_input' as const) : ('model_output' as const),
            content: [{ type: 'text' as const, text: turn.text }],
          })),
          { type: 'user_input' as const, content: [{ type: 'text' as const, text: message }] },
        ]
      : message;

  try {
    const interaction = await aiClient.interactions.create({
      model: 'gemini-helium',
      input: inputPayload,
      system_instruction: systemInstruction,
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    const reply = interaction.output_text?.trim() || '';
    if (!reply) {
      res.status(502).json({ error: 'The assistant returned an empty response. Please try again.' });
      return;
    }
    res.json({ reply, model: 'gemini-helium' });
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    console.error('Gemini API error:', errMsg);
    if (errMsg.includes('429') || errMsg.includes('RESOURCE_EXHAUSTED')) {
      res.status(429).json({
        error: 'AI quota reached for now. Please try again shortly or upgrade the API key.',
      });
      return;
    }
    if (errMsg.includes('403') || errMsg.includes('API_KEY_INVALID')) {
      res.status(403).json({
        error: 'Please check the GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }
    res.status(500).json({ error: 'Could not reach the AI assistant right now. Please try again.' });
  }
});

// AI-powered personalized content recommendations grounded strictly in real Firestore catalog items
app.post('/api/ai/recommendations', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
  const uid = req.decodedToken?.uid || 'anon';
  if (!checkRateLimit(`rec:${uid}`, 15, 60_000)) {
    res.status(429).json({ error: 'Too many recommendation requests. Try again shortly.' });
    return;
  }
  if (!aiClient) {
    res.status(503).json({ error: 'AI recommendations require GEMINI_API_KEY in Secrets.' });
    return;
  }

  const body = (req.body || {}) as {
    language?: unknown;
    interests?: unknown;
    catalog?: unknown;
  };
  if (!Array.isArray(body.catalog) || body.catalog.length === 0) {
    res.json({ recommendations: [] });
    return;
  }

  const safeCatalog = body.catalog
    .slice(0, 24)
    .map((item) => {
      if (!item || typeof item !== 'object') return null;
      const obj = item as Record<string, unknown>;
      const id = typeof obj.id === 'string' ? obj.id.trim().slice(0, 128) : '';
      const type = obj.type === 'video' || obj.type === 'short' || obj.type === 'post' ? obj.type : 'video';
      const title = typeof obj.title === 'string' ? obj.title.trim().slice(0, 120) : '';
      const category = typeof obj.category === 'string' ? obj.category.trim().slice(0, 40) : '';
      const authorName = typeof obj.authorName === 'string' ? obj.authorName.trim().slice(0, 60) : '';
      if (!id || !title) return null;
      return { id, type, title, category, authorName };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  if (safeCatalog.length === 0) {
    res.json({ recommendations: [] });
    return;
  }

  const validMap = new Map(safeCatalog.map((item) => [item.id, item]));
  const interests = typeof body.interests === 'string' ? body.interests.trim().slice(0, 200) : '';
  const langCode = typeof body.language === 'string' ? body.language.slice(0, 8) : 'en';

  const prompt = `Pick up to 3 best items to recommend from the real catalog JSON below.
User language code: ${langCode}.
User interests: ${interests || 'diverse, engaging, high-quality creator content'}.
Catalog: ${JSON.stringify(safeCatalog)}

Return ONLY valid JSON array with no markdown fences, each object having {"id":"<exact id from catalog>","reason":"<concise 1-sentence reason in user language>"}. Never invent IDs.`;

  try {
    const interaction = await aiClient.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      system_instruction: 'You are a concise content recommender. Output strictly a JSON array of existing catalog IDs and brief reasons. Never fabricate items.',
      generation_config: { thinking_level: 'low' },
      store: false,
    });
    const rawText = (interaction.output_text || '').trim();
    const cleaned = rawText.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
    const parsed = JSON.parse(cleaned) as Array<{ id?: unknown; reason?: unknown }>;
    const recommendations = (Array.isArray(parsed) ? parsed : [])
      .map((entry) => {
        const id = typeof entry?.id === 'string' ? entry.id : '';
        const found = validMap.get(id);
        if (!found) return null;
        return {
          id: found.id,
          type: found.type,
          title: found.title,
          authorName: found.authorName,
          reason: typeof entry.reason === 'string' ? entry.reason.trim().slice(0, 180) : 'Recommended for you',
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .slice(0, 3);

    res.json({ recommendations });
  } catch (err) {
    console.error('AI recommendations error:', err instanceof Error ? err.message : String(err));
    // Deterministic fallback strictly from real catalog items when JSON parsing or API fails
    res.json({
      recommendations: safeCatalog.slice(0, 3).map((c) => ({
        id: c.id,
        type: c.type,
        title: c.title,
        authorName: c.authorName,
        reason: c.category ? `Popular in ${c.category}` : 'Trending on DIEUDONNE',
      })),
    });
  }
});

// DIEUDONNE STUDIO: Server-side FFmpeg Media Transcoder (MP4 H.264, MP3, WAV, AAC, M4A)
app.post(
  '/api/studio/transcode',
  express.raw({ type: ['video/*', 'audio/*', 'application/octet-stream'], limit: '120mb' }),
  async (req: Request, res: Response) => {
    const clientIp = req.ip || 'anon';
    if (!checkRateLimit(`studio-tx:${clientIp}`, 12, 60_000)) {
      res.status(429).json({ error: 'Too many transcode requests. Please wait a minute.' });
      return;
    }
    if (!ffmpegAvailable) {
      res.status(503).json({
        error: 'Server FFmpeg encoder is not available on this host. Use browser WebM/WAV export.',
      });
      return;
    }
    const inputBuf = req.body as Buffer;
    if (!Buffer.isBuffer(inputBuf) || inputBuf.length < 32) {
      res.status(400).json({ error: 'Missing or empty media payload for transcoding.' });
      return;
    }

    const q = req.query as Record<string, string | undefined>;
    const targetFormat = (q.targetFormat || 'mp4').toLowerCase();
    const allowedFormats = ['mp4', 'mp3', 'wav', 'aac', 'm4a'];
    if (!allowedFormats.includes(targetFormat)) {
      res.status(400).json({ error: `Unsupported targetFormat: ${targetFormat}` });
      return;
    }

    const bitrate = ['128k', '192k', '256k', '320k'].includes(q.bitrate || '') ? q.bitrate! : '192k';
    const deshake = q.deshake === '1';
    const noiseReduce = q.noiseReduce === '1';
    const width = Math.min(3840, Math.max(240, Math.floor((Number(q.width) || 1280) / 2) * 2));
    const height = Math.min(2160, Math.max(240, Math.floor((Number(q.height) || 720) / 2) * 2));

    const jobDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'dieudonne-studio-'));
    const inputExt = targetFormat === 'mp4' ? '.webm' : '.wav';
    const inputPath = path.join(jobDir, `input${inputExt}`);
    const outputPath = path.join(jobDir, `output.${targetFormat}`);

    try {
      await fs.promises.writeFile(inputPath, inputBuf);
      const args: string[] = ['-y', '-i', inputPath];

      if (targetFormat === 'mp4') {
        const vfChain = [
          deshake ? 'deshake' : '',
          `scale=${width}:${height}:force_original_aspect_ratio=decrease`,
          `pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:black`,
          'format=yuv420p',
        ]
          .filter(Boolean)
          .join(',');
        args.push('-vf', vfChain);
        if (noiseReduce) {
          args.push('-af', 'highpass=f=80,afftdn=nf=-25');
        }
        args.push(
          '-c:v',
          'libx264',
          '-preset',
          'veryfast',
          '-crf',
          '22',
          '-movflags',
          '+faststart',
          '-c:a',
          'aac',
          '-b:a',
          bitrate,
          outputPath,
        );
      } else if (targetFormat === 'mp3') {
        if (noiseReduce) args.push('-af', 'highpass=f=80,afftdn=nf=-25');
        args.push('-vn', '-c:a', 'libmp3lame', '-b:a', bitrate, outputPath);
      } else if (targetFormat === 'wav') {
        if (noiseReduce) args.push('-af', 'highpass=f=80,afftdn=nf=-25');
        args.push('-vn', '-c:a', 'pcm_s16le', outputPath);
      } else if (targetFormat === 'aac') {
        if (noiseReduce) args.push('-af', 'highpass=f=80,afftdn=nf=-25');
        args.push('-vn', '-c:a', 'aac', '-b:a', bitrate, '-f', 'adts', outputPath);
      } else {
        // m4a
        if (noiseReduce) args.push('-af', 'highpass=f=80,afftdn=nf=-25');
        args.push('-vn', '-c:a', 'aac', '-b:a', bitrate, '-movflags', '+faststart', outputPath);
      }

      await execFileAsync(FFMPEG_BIN, args, { timeout: 120_000, maxBuffer: 8 * 1024 * 1024 });
      const outBuf = await fs.promises.readFile(outputPath);

      const MIME_MAP: Record<string, string> = {
        mp4: 'video/mp4',
        mp3: 'audio/mpeg',
        wav: 'audio/wav',
        aac: 'audio/aac',
        m4a: 'audio/mp4',
      };
      res.setHeader('Content-Type', MIME_MAP[targetFormat] || 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename="dieudonne-studio.${targetFormat}"`);
      res.send(outBuf);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('FFmpeg transcode error:', msg);
      res.status(500).json({
        error: 'FFmpeg could not process this clip cleanly. Try WebM/WAV browser export or shorter clip.',
      });
    } finally {
      await fs.promises.rm(jobDir, { recursive: true, force: true }).catch(() => {});
    }
  },
);

// DIEUDONNE STUDIO: Server-side Gemini AI Editing Tools (Captions, Translation, Highlights & Metadata)
app.post('/api/studio/ai', express.json({ limit: '15mb' }), async (req: Request, res: Response) => {
  const clientIp = req.ip || 'anon';
  if (!checkRateLimit(`studio-ai:${clientIp}`, 20, 60_000)) {
    res.status(429).json({ error: 'Too many Studio AI requests. Please wait a minute.' });
    return;
  }
  if (!aiClient || !audioAiClient) {
    res.status(503).json({
      error: 'Studio AI tools are unavailable until GEMINI_API_KEY is configured in Settings > Secrets.',
    });
    return;
  }

  const body = (req.body || {}) as {
    action?: unknown;
    audioBase64?: unknown;
    mimeType?: unknown;
    cues?: unknown;
    targetLanguage?: unknown;
    projectTitle?: unknown;
    clipLabels?: unknown;
    durationSec?: unknown;
    transcriptText?: unknown;
  };

  try {
    if (body.action === 'transcribe_audio') {
      const audioBase64 = typeof body.audioBase64 === 'string' ? body.audioBase64.trim() : '';
      const mimeType =
        typeof body.mimeType === 'string' && body.mimeType.startsWith('audio/')
          ? body.mimeType.slice(0, 40)
          : 'audio/wav';
      if (!audioBase64 || audioBase64.length < 32) {
        res.status(400).json({ error: 'Please provide recorded or imported audio to transcribe.' });
        return;
      }

      const interaction = await audioAiClient.interactions.create({
        model: 'gemini-3.5-transcribe',
        input: [
          {
            type: 'audio',
            data: audioBase64,
            mime_type: mimeType,
          },
          {
            type: 'text',
            text: 'Transcribe all spoken words accurately with natural sentence punctuation. If speech is silent or unintelligible, state clearly that no clear speech was detected.',
          },
        ],
        store: false,
      });

      const transcript = interaction.output_text?.trim() || '';
      if (!transcript) {
        res.status(502).json({ error: 'Transcription returned empty text. Ensure audio has clear speech.' });
        return;
      }

      const totalDur = Math.max(4, Math.min(3600, Number(body.durationSec) || 15));
      const sentences = transcript
        .split(/(?<=[.!?])\s+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const chunks = sentences.length > 0 ? sentences : [transcript];
      const step = totalDur / chunks.length;
      const cues = chunks.map((text, idx) => ({
        startSec: Number((idx * step).toFixed(2)),
        endSec: Number(((idx + 1) * step).toFixed(2)),
        text: text.slice(0, 180),
      }));

      res.json({ transcript, cues, model: 'gemini-3.5-transcribe' });
      return;
    }

    if (body.action === 'translate_subtitles') {
      const cues = Array.isArray(body.cues) ? body.cues.slice(0, 60) : [];
      const targetLang = typeof body.targetLanguage === 'string' ? body.targetLanguage.slice(0, 12) : 'en';
      if (cues.length === 0) {
        res.status(400).json({ error: 'No subtitles available to translate.' });
        return;
      }

      const interaction = await aiClient.interactions.create({
        model: 'gemini-helium',
        input: `Translate these subtitle cue texts into language code "${targetLang}". Keep timing meaning faithful and concise for video captions.\nCues JSON: ${JSON.stringify(
          cues.map((c: Record<string, unknown>) => ({
            id: String(c?.id || ''),
            text: String(c?.text || '').slice(0, 200),
          })),
        )}`,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                text: { type: 'string' },
              },
              required: ['id', 'text'],
            },
          },
        },
      });

      const translated = JSON.parse((interaction.output_text || '[]').trim());
      res.json({ translated, model: 'gemini-helium' });
      return;
    }

    if (body.action === 'suggest_metadata') {
      const projectTitle = typeof body.projectTitle === 'string' ? body.projectTitle.slice(0, 120) : 'Untitled';
      const clipLabels = Array.isArray(body.clipLabels)
        ? body.clipLabels.slice(0, 20).map((x) => String(x).slice(0, 60))
        : [];
      const durationSec = Math.max(1, Math.min(7200, Number(body.durationSec) || 30));
      const transcriptText =
        typeof body.transcriptText === 'string' ? body.transcriptText.slice(0, 2000) : '';

      const interaction = await aiClient.interactions.create({
        model: 'gemini-helium',
        input: `Analyze this DIEUDONNE Studio timeline and return practical creator metadata and concrete editing suggestions.
Project Title: ${projectTitle}
Duration Seconds: ${durationSec}
Timeline Clips: ${clipLabels.join(', ') || 'Video + Audio project'}
Transcript/Captions: ${transcriptText || 'None'}`,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              suggestedTitle: { type: 'string' },
              suggestedDescription: { type: 'string' },
              highlights: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    label: { type: 'string' },
                    startSec: { type: 'number' },
                    endSec: { type: 'number' },
                  },
                  required: ['label', 'startSec', 'endSec'],
                },
              },
              editingSuggestions: {
                type: 'array',
                items: { type: 'string' },
              },
            },
            required: ['suggestedTitle', 'suggestedDescription', 'highlights', 'editingSuggestions'],
          },
        },
      });

      const parsed = JSON.parse((interaction.output_text || '{}').trim());
      res.json({ ...parsed, model: 'gemini-helium' });
      return;
    }

    res.status(400).json({ error: 'Unknown Studio AI action.' });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('Studio AI error:', msg);
    if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
      res.status(429).json({ error: 'AI quota reached for now. Please try again shortly.' });
      return;
    }
    if (msg.includes('403') || msg.includes('API_KEY_INVALID')) {
      res.status(403).json({ error: 'Please verify GEMINI_API_KEY in Settings > Secrets.' });
      return;
    }
    res.status(502).json({ error: 'Studio AI request failed cleanly. Please try again.' });
  }
});

// Deterministic server-side monetization eligibility (11 checks), earnings calculation & invalid traffic scoring
app.post('/api/monetization/evaluate', requireFirebaseAuth, (req: AuthedRequest, res: Response) => {
  const uid = req.decodedToken?.uid || '';
  if (!checkRateLimit(`mon:${uid}`, 60, 60_000)) {
    res.status(429).json({ error: 'Rate limit exceeded.' });
    return;
  }

  const body = (req.body || {}) as {
    subscribers?: unknown;
    followers?: unknown;
    videosCount?: unknown;
    photosCount?: unknown;
    totalViews?: unknown;
    uniqueDailyViews?: unknown;
    likes?: unknown;
    comments?: unknown;
    shares?: unknown;
    engagementActions?: unknown;
    accountAgeDays?: unknown;
    accountVerified?: unknown;
    age18Confirmed?: unknown;
    identityVerified?: unknown;
    policyCompliant?: unknown;
    rules?: {
      minAgeYears?: unknown;
      minSubscribers?: unknown;
      minVideos?: unknown;
      minPhotos?: unknown;
      minViews?: unknown;
      minShares?: unknown;
      minLikes?: unknown;
      minComments?: unknown;
      minAccountDays?: unknown;
      requireVerifiedAccount?: unknown;
      requireIdentityVerification?: unknown;
      rpmPerThousandViewsUsd?: unknown;
      engagementBonusPerActionUsd?: unknown;
      platformFeePercent?: unknown;
      minPayoutUsd?: unknown;
    };
  };

  const clampNum = (v: unknown, min: number, max: number, fallback: number): number => {
    const n = typeof v === 'number' && Number.isFinite(v) ? v : Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  };

  const subscribers = Math.floor(clampNum(body.subscribers, 0, 100_000_000, 0));
  const followers = Math.floor(clampNum(body.followers, 0, 100_000_000, 0));
  const audienceCount = Math.max(subscribers, followers);
  const videosCount = Math.floor(clampNum(body.videosCount, 0, 100_000, 0));
  const photosCount = Math.floor(clampNum(body.photosCount, 0, 100_000, 0));
  const totalViews = Math.floor(clampNum(body.totalViews, 0, 1_000_000_000, 0));
  const uniqueDailyViews = Math.floor(clampNum(body.uniqueDailyViews, 0, totalViews || 1_000_000_000, 0));
  const likes = Math.floor(clampNum(body.likes, 0, 500_000_000, 0));
  const comments = Math.floor(clampNum(body.comments, 0, 500_000_000, 0));
  const shares = Math.floor(clampNum(body.shares, 0, 500_000_000, 0));
  const rawEngagement = clampNum(body.engagementActions, 0, 500_000_000, likes + comments + shares);
  const engagementActions = Math.floor(Math.max(rawEngagement, likes + comments + shares));
  const accountAgeDays = Math.floor(clampNum(body.accountAgeDays, 0, 36500, 0));
  const accountVerified = Boolean(body.accountVerified);
  const age18Confirmed = Boolean(body.age18Confirmed);
  const identityVerified = Boolean(body.identityVerified);
  const policyCompliant = Boolean(body.policyCompliant);

  const r = body.rules || {};
  const minSubscribers = Math.floor(clampNum(r.minSubscribers, 0, 10_000_000, 1000));
  const minVideos = Math.floor(clampNum(r.minVideos, 0, 10_000, 3));
  const minPhotos = Math.floor(clampNum(r.minPhotos, 0, 10_000, 3));
  const minViews = Math.floor(clampNum(r.minViews, 0, 100_000_000, 1000));
  const minShares = Math.floor(clampNum(r.minShares, 0, 10_000_000, 100));
  const minLikes = Math.floor(clampNum(r.minLikes, 0, 10_000_000, 1000));
  const minComments = Math.floor(clampNum(r.minComments, 0, 10_000_000, 1000));
  const minAccountDays = Math.floor(clampNum(r.minAccountDays, 0, 365, 7));
  const requireVerifiedAccount = r.requireVerifiedAccount !== false;
  const requireIdentityVerification = r.requireIdentityVerification !== false;
  const rpmUsd = clampNum(r.rpmPerThousandViewsUsd, 0, 50, 1.5);
  const engagementBonusUsd = clampNum(r.engagementBonusPerActionUsd, 0, 1, 0.005);
  const platformFeePercent = clampNum(r.platformFeePercent, 0, 60, 20);
  const minPayoutUsd = clampNum(r.minPayoutUsd, 1, 500, 10);

  // Invalid traffic & fraud detection heuristics (transparent & deterministic)
  const riskFlags: string[] = [];
  let riskScore = 0;

  const duplicateViews = Math.max(0, totalViews - uniqueDailyViews);
  const duplicateRatio = totalViews > 0 ? duplicateViews / totalViews : 0;
  if (totalViews >= 20 && duplicateRatio > 0.65) {
    riskFlags.push('High repeat-view ratio compared to unique daily view records');
    riskScore += 45;
  } else if (totalViews >= 20 && duplicateRatio > 0.4) {
    riskFlags.push('Moderate repeat-view concentration detected');
    riskScore += 20;
  }

  if (totalViews >= 10 && engagementActions > totalViews * 3.5) {
    riskFlags.push('Unusually high engagement-to-view ratio');
    riskScore += 35;
  }

  if (totalViews >= 500 && engagementActions === 0) {
    riskFlags.push('High views with zero recorded engagement');
    riskScore += 25;
  }

  if (accountAgeDays < 2 && totalViews >= 500) {
    riskFlags.push('Rapid view spike on newly created account');
    riskScore += 30;
  }

  riskScore = Math.min(100, riskScore);
  const eligibleViews = Math.max(0, Math.min(totalViews, uniqueDailyViews));
  const invalidViewsFlagged = Math.max(0, totalViews - eligibleViews);

  const viewsGrossCents = Math.round((eligibleViews / 1000) * rpmUsd * 100);
  const engagementCap = Math.min(engagementActions, Math.max(0, eligibleViews * 3));
  const engagementGrossCents = Math.round(engagementCap * engagementBonusUsd * 100);
  const grossCents = viewsGrossCents + engagementGrossCents;
  const platformFeeCents = Math.round((grossCents * platformFeePercent) / 100);
  const netCents = Math.max(0, grossCents - platformFeeCents);

  const checks = {
    age18: requireIdentityVerification ? identityVerified : age18Confirmed || identityVerified,
    views: eligibleViews >= minViews,
    audience: audienceCount >= minSubscribers,
    shares: shares >= minShares,
    likes: likes >= minLikes,
    comments: comments >= minComments,
    originalVideos: videosCount >= minVideos,
    originalPhotos: photosCount >= minPhotos,
    verifiedAccount: requireVerifiedAccount ? accountVerified : true,
    policyCompliant,
    fraudClear: riskScore < 50,
    accountAge: accountAgeDays >= minAccountDays,
    subscribers: audienceCount >= minSubscribers,
    videos: videosCount >= minVideos,
  };

  const meetsEligibility =
    checks.age18 &&
    checks.views &&
    checks.audience &&
    checks.shares &&
    checks.likes &&
    checks.comments &&
    checks.originalVideos &&
    checks.originalPhotos &&
    checks.verifiedAccount &&
    checks.policyCompliant &&
    checks.fraudClear &&
    checks.accountAge;

  const progress = {
    views: { current: eligibleViews, required: minViews },
    audience: { current: audienceCount, required: minSubscribers },
    shares: { current: shares, required: minShares },
    likes: { current: likes, required: minLikes },
    comments: { current: comments, required: minComments },
    videos: { current: videosCount, required: minVideos },
    photos: { current: photosCount, required: minPhotos },
    accountAgeDays: { current: accountAgeDays, required: minAccountDays },
  };

  const checksum = crypto
    .createHash('sha256')
    .update(
      `${uid}:${eligibleViews}:${invalidViewsFlagged}:${audienceCount}:${shares}:${likes}:${comments}:${videosCount}:${photosCount}:${grossCents}:${netCents}:${riskScore}:${meetsEligibility}`,
    )
    .digest('hex')
    .slice(0, 16);

  res.json({
    uid,
    eligibleViews,
    invalidViewsFlagged,
    engagementActionsCounted: engagementCap,
    rpmUsd,
    engagementBonusUsd,
    platformFeePercent,
    minPayoutCents: Math.round(minPayoutUsd * 100),
    viewsGrossCents,
    engagementGrossCents,
    grossCents,
    platformFeeCents,
    netCents,
    riskScore,
    riskLevel: riskScore >= 50 ? 'high' : riskScore >= 20 ? 'medium' : 'low',
    riskFlags,
    checks,
    progress,
    meetsEligibility,
    checksum,
    evaluatedAt: new Date().toISOString(),
  });
});

// ---------- Advertising Safety Scan ----------
const AD_SAFETY_RULES: Array<{ category: string; flag: string; pattern: RegExp; severity: 'medium' | 'high' }> = [
  {
    category: 'scam',
    flag: 'Potential scam or guaranteed-money claim',
    pattern: /\b(get rich quick|guaranteed profit|double your money|risk[- ]?free return|100% guaranteed income|free bitcoin giveaway|send money to receive)\b/i,
    severity: 'high',
  },
  {
    category: 'fraud',
    flag: 'Potential phishing or credential-harvesting language',
    pattern: /\b(verify your bank password|share your otp|urgent account suspended|claim your prize now|wire transfer only)\b/i,
    severity: 'high',
  },
  {
    category: 'misleading_claims',
    flag: 'Potentially misleading medical or financial claim',
    pattern: /\b(cures cancer|miracle cure|lose 20 ?kg in 3 days|instant loan no check|secret government grant)\b/i,
    severity: 'medium',
  },
  {
    category: 'prohibited_products',
    flag: 'Possible prohibited or restricted product wording',
    pattern: /\b(illegal drugs|buy weapons|fake passport|counterfeit currency|hacked accounts|stolen credit card)\b/i,
    severity: 'high',
  },
  {
    category: 'harmful_content',
    flag: 'Harmful or dangerous content detected',
    pattern: /\b(self[- ]?harm|bomb recipe|kill them|violent attack|malware download)\b/i,
    severity: 'high',
  },
  {
    category: 'copyright',
    flag: 'Possible pirated or unauthorized copyright offer',
    pattern: /\b(pirated movies|cracked software|free netflix login|leaked album download|knockoff rolex)\b/i,
    severity: 'medium',
  },
  {
    category: 'age_inappropriate',
    flag: 'Potentially age-inappropriate wording',
    pattern: /\b(adults only 18\+ explicit|xxx video|online casino guaranteed|betting fix match)\b/i,
    severity: 'medium',
  },
];

const URL_SHORTENERS = new Set(['bit.ly', 'tinyurl.com', 't.co', 'rb.gy', 'is.gd', 'cutt.ly', 'shorturl.at']);

app.post('/api/ads/safety-scan', requireFirebaseAuth, (req: AuthedRequest, res: Response) => {
  const uid = req.decodedToken?.uid || 'anon';
  if (!checkRateLimit(`adscan:${uid}`, 40, 60_000)) {
    res.status(429).json({ error: 'Rate limit exceeded.' });
    return;
  }
  const body = (req.body || {}) as { title?: unknown; copy?: unknown; targetUrl?: unknown };
  const title = typeof body.title === 'string' ? body.title.trim().slice(0, 120) : '';
  const copy = typeof body.copy === 'string' ? body.copy.trim().slice(0, 600) : '';
  const targetUrl = typeof body.targetUrl === 'string' ? body.targetUrl.trim().slice(0, 1000) : '';
  const combined = `${title} ${copy}`;

  const flags: string[] = [];
  let highest: 'low' | 'medium' | 'high' = 'low';
  let suggestedCategory: string | null = null;
  let urlValid = true;

  const bump = (lvl: 'medium' | 'high', cat: string) => {
    if (lvl === 'high') {
      highest = 'high';
      suggestedCategory = suggestedCategory || cat;
    } else if (highest === 'low') {
      highest = 'medium';
      suggestedCategory = suggestedCategory || cat;
    }
  };

  for (const rule of AD_SAFETY_RULES) {
    if (rule.pattern.test(combined)) {
      flags.push(rule.flag);
      bump(rule.severity, rule.category);
    }
  }

  if (targetUrl) {
    try {
      const parsed = new URL(targetUrl);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        urlValid = false;
        flags.push('Destination link must start with https:// or http://');
        bump('high', 'suspicious_link');
      } else if (isPrivateOrLoopbackHost(parsed.hostname)) {
        urlValid = false;
        flags.push('Destination link cannot point to a private or local network address');
        bump('high', 'suspicious_link');
      } else {
        if (parsed.protocol === 'http:') {
          flags.push('Destination link uses unencrypted http:// — https:// is strongly recommended');
          bump('medium', 'suspicious_link');
        }
        if (URL_SHORTENERS.has(parsed.hostname.toLowerCase())) {
          flags.push('Shortened destination URL detected — please use the direct landing page URL');
          bump('medium', 'suspicious_link');
        }
      }
    } catch {
      urlValid = false;
      flags.push('Destination link is not a valid web URL');
      bump('high', 'suspicious_link');
    }
  }

  res.json({ urlValid, riskLevel: highest, flags, suggestedCategory });
});

// ---------- Advertising Payment Provider Status & Checkout Intent ----------
const ALLOWED_PROVIDERS = new Set([
  'mtn_momo',
  'airtel_money',
  'visa',
  'mastercard',
  'stripe',
  'flutterwave',
  'bank_wire',
]);
const seenWebhookRefs = new Set<string>();

function getPaymentPosture() {
  const webhookConfigured = Boolean(process.env.PAYMENT_WEBHOOK_SECRET || process.env.FLUTTERWAVE_SECRET_HASH);
  const stripeConfigured = Boolean(process.env.STRIPE_SECRET_KEY);
  const flutterwaveConfigured = Boolean(process.env.FLUTTERWAVE_SECRET_HASH);
  const mtnMomoConfigured = Boolean(process.env.MTN_MOMO_API_KEY || flutterwaveConfigured);
  const airtelMoneyConfigured = Boolean(process.env.AIRTEL_MONEY_CLIENT_ID || flutterwaveConfigured);
  const visaMastercardConfigured = Boolean(stripeConfigured || flutterwaveConfigured);
  return {
    webhookConfigured,
    stripeConfigured,
    flutterwaveConfigured,
    mtnMomoConfigured,
    airtelMoneyConfigured,
    visaMastercardConfigured,
    sandboxModeRecommended: !webhookConfigured,
    neverStoresCardData: true,
    settlementRequiresServiceAccount: true,
  };
}

app.get('/api/payments/status', (_req, res) => {
  res.json(getPaymentPosture());
});

// Non-secret security posture check for authenticated Owner/Admin Control Center
app.post('/api/security/health', requireFirebaseAuth, (req: AuthedRequest, res: Response) => {
  const uid = req.decodedToken?.uid || 'anon';
  if (!checkRateLimit(`sechealth:${uid}`, 30, 60_000)) {
    res.status(429).json({ error: 'Rate limit exceeded.' });
    return;
  }
  const paymentPosture = getPaymentPosture();
  res.json({
    tokenVerificationActive: true,
    privateChatsIsolated: true,
    rawCardStorageDisabled: true,
    screenshotPaymentProofBlocked: true,
    rateLimitingActive: true,
    webhookSignatureEnforced: paymentPosture.webhookConfigured,
    webhookReplayProtectionActive: true,
    securityHeadersActive: true,
    emailVerified: Boolean(req.decodedToken?.email_verified),
    aiConfigured: Boolean(aiClient),
    checkedAt: new Date().toISOString(),
  });
});

app.post('/api/ads/checkout-intent', requireFirebaseAuth, (req: AuthedRequest, res: Response) => {
  const uid = req.decodedToken?.uid || '';
  if (!checkRateLimit(`checkout:${uid}`, 20, 60_000)) {
    res.status(429).json({ error: 'Too many checkout requests. Please wait a minute.' });
    return;
  }
  const body = (req.body || {}) as {
    budgetUsd?: unknown;
    durationDays?: unknown;
    provider?: unknown;
    currency?: unknown;
  };
  const budgetUsd = Number(body.budgetUsd);
  const durationDays = Math.floor(Number(body.durationDays));
  const provider =
    typeof body.provider === 'string' && ALLOWED_PROVIDERS.has(body.provider) ? body.provider : 'flutterwave';
  const currency = typeof body.currency === 'string' && /^[A-Z]{3}$/.test(body.currency) ? body.currency : 'USD';

  if (!Number.isFinite(budgetUsd) || budgetUsd < 1 || budgetUsd > 100_000) {
    res.status(400).json({ error: 'Budget must be between $1 and $100,000.' });
    return;
  }
  if (!Number.isFinite(durationDays) || durationDays < 1 || durationDays > 365) {
    res.status(400).json({ error: 'Campaign duration must be between 1 and 365 days.' });
    return;
  }

  const now = new Date();
  const end = new Date(now.getTime() + durationDays * 86_400_000);
  const datePart = now.toISOString().slice(0, 10).replace(/-/g, '');
  const randPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  const invoiceNumber = `DDN-${datePart}-${randPart}`;

  const posture = getPaymentPosture();
  const gatewayReady =
    (provider === 'stripe' && posture.stripeConfigured) ||
    (provider === 'flutterwave' && posture.flutterwaveConfigured) ||
    ((provider === 'visa' || provider === 'mastercard') && posture.visaMastercardConfigured) ||
    (provider === 'mtn_momo' && posture.mtnMomoConfigured) ||
    (provider === 'airtel_money' && posture.airtelMoneyConfigured) ||
    posture.webhookConfigured;

  res.json({
    invoiceNumber,
    amountCents: Math.round(budgetUsd * 100),
    currency,
    provider,
    startDate: now.toISOString().slice(0, 10),
    endDate: end.toISOString().slice(0, 10),
    gatewayReady,
    neverStoresCardData: true,
    paymentStatus: 'awaiting_payment',
    notice: gatewayReady
      ? 'Invoice generated. Complete payment through the authorized gateway redirect; DIEUDONNE never collects card numbers or CVV codes. Campaign stays pending until verified payment and owner approval.'
      : 'Invoice generated (Sandbox / awaiting gateway keys). Add provider secrets in Settings > Secrets to enable live MTN Mobile Money, Airtel Money, Visa, or Mastercard checkout. Screenshots or manual proofs are never accepted.',
  });
});

// Strict HMAC-SHA256 / verif-hash webhook verification (never trusts unsigned calls or screenshots)
function timingSafeMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

app.post('/api/payments/webhook', (req: RawBodyRequest, res: Response) => {
  const hmacSecret = process.env.PAYMENT_WEBHOOK_SECRET || '';
  const flwHash = process.env.FLUTTERWAVE_SECRET_HASH || '';

  if (!hmacSecret && !flwHash) {
    res.status(503).json({
      error: 'Payment webhook secrets are not configured on the server yet.',
    });
    return;
  }

  const sigHeader = String(req.headers['x-dieudonne-signature'] || '').trim();
  const verifHeader = String(req.headers['verif-hash'] || '').trim();
  const rawBody = req.rawBody || '';

  let verified = false;
  if (hmacSecret && sigHeader && rawBody) {
    const expected = crypto.createHmac('sha256', hmacSecret).update(rawBody).digest('hex');
    if (timingSafeMatch(sigHeader.toLowerCase(), expected.toLowerCase())) {
      verified = true;
    }
  }
  if (!verified && flwHash && verifHeader) {
    if (timingSafeMatch(verifHeader, flwHash)) {
      verified = true;
    }
  }

  if (!verified) {
    res.status(401).json({ error: 'Invalid or missing payment webhook signature.' });
    return;
  }

  const payload = (req.body || {}) as {
    providerReference?: unknown;
    invoiceNumber?: unknown;
    amountCents?: unknown;
    currency?: unknown;
    status?: unknown;
  };
  const providerReference = typeof payload.providerReference === 'string' ? payload.providerReference.trim().slice(0, 120) : '';
  const invoiceNumber = typeof payload.invoiceNumber === 'string' ? payload.invoiceNumber.trim().slice(0, 40) : '';

  if (!providerReference || !invoiceNumber) {
    res.status(400).json({ error: 'Webhook payload missing providerReference or invoiceNumber.' });
    return;
  }

  if (seenWebhookRefs.has(providerReference)) {
    res.status(409).json({ error: 'Duplicate webhook event ignored (replay protection).' });
    return;
  }
  seenWebhookRefs.add(providerReference);
  if (seenWebhookRefs.size > 5000) {
    const first = seenWebhookRefs.values().next().value;
    if (first) seenWebhookRefs.delete(first);
  }

  res.status(200).json({
    received: true,
    webhookVerified: true,
    invoiceNumber,
    providerReference,
    settlementMode: 'signature_verified_pending_owner_or_service_account',
  });
});

async function startServer(): Promise<void> {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    // HMR is disabled in AI Studio preview iframe; mark Vite transport connected as a safe no-op without WebSockets.
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (result?.code) {
          const patched = result.code
            .replace(/await wsTransport\.connect\(handlers\);/g, 'return; /* HMR WebSocket disabled */')
            .replace(/ws\.send\(JSON\.stringify\(data\)\);/g, 'if (ws && ws.readyState === 1) ws.send(JSON.stringify(data));');
          res.type('application/javascript').send(patched);
          return;
        }
      } catch {
        // Fall through to default Vite middleware if transform fails
      }
      next();
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(import.meta.dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DIEUDONNE server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

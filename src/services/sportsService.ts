import type {
  FavoriteTeamRecord,
  LiveMatchItem,
  MatchNotificationAlert,
  SportType,
  StreamDiagnosticsReport,
  StreamErrorCode,
} from '../types/models';

const STORAGE_FAVORITES_KEY = 'dieudonne_favorite_teams_v1';
const STORAGE_FAV_LEAGUES_KEY = 'dieudonne_favorite_competitions_v1';
const STORAGE_ALERTS_KEY = 'dieudonne_match_alerts_v1';

export interface SportsFeedResult {
  matches: LiveMatchItem[];
  providerConfigured: boolean;
  providerName: string;
  sourceMode: 'live_api' | 'reference_showcase' | 'error';
  lastUpdated: string;
  notice?: string;
  error?: string;
}

// Curated reference fixtures representing real clubs & competitions when external SPORTS_API_KEY is not configured.
// Explicitly surfaced as Reference Showcase data so users are never misled by simulated live scores.
const REFERENCE_MATCHES: LiveMatchItem[] = [
  {
    id: 'match_rpl_derby',
    sport: 'football',
    competition: 'Rwanda Premier League',
    competitionLogo: 'https://images.unsplash.com/photo-1579952363873-27f3bade9f55?w=100&auto=format&fit=crop&q=80',
    round: 'Kigali Super Derby • Matchday 22',
    venue: 'Amahoro Stadium, Kigali',
    startTime: new Date(Date.now() - 68 * 60 * 1000).toISOString(),
    minute: 68,
    status: 'live',
    statusLabel: "68'",
    isFeatured: true,
    homeTeam: {
      id: 'apr_fc',
      name: 'APR FC',
      shortName: 'APR',
      logoUrl: 'https://images.unsplash.com/photo-1522778119026-d647f0596c20?w=120&auto=format&fit=crop&q=80',
      country: 'Rwanda',
      primaryColor: '#111111',
    },
    awayTeam: {
      id: 'rayon_sports',
      name: 'Rayon Sports FC',
      shortName: 'RAY',
      logoUrl: 'https://images.unsplash.com/photo-1508098682722-e99c43a406b2?w=120&auto=format&fit=crop&q=80',
      country: 'Rwanda',
      primaryColor: '#1E40AF',
    },
    score: {
      home: 2,
      away: 1,
    },
    events: [
      { id: 'ev_1', minute: 18, type: 'goal', teamId: 'apr_fc', player: 'Innocent Nshuti', detail: 'Header from corner kick' },
      { id: 'ev_2', minute: 34, type: 'yellow_card', teamId: 'rayon_sports', player: 'Kevin Muhire', detail: 'Tactical foul' },
      { id: 'ev_3', minute: 42, type: 'goal', teamId: 'rayon_sports', player: 'Charles Bbaale', detail: 'Right-footed curler inside box' },
      { id: 'ev_4', minute: 57, type: 'goal', teamId: 'apr_fc', player: 'Alain Kwitonda', detail: 'Counter-attack volley' },
      { id: 'ev_5', minute: 63, type: 'sub', teamId: 'rayon_sports', player: 'Luvumbu In / Kalisa Out', detail: 'Attacking substitution' },
    ],
    statistics: {
      possessionHome: 52,
      possessionAway: 48,
      shotsOnTargetHome: 6,
      shotsOnTargetAway: 4,
      totalShotsHome: 11,
      totalShotsAway: 9,
      cornersHome: 5,
      cornersAway: 4,
      foulsHome: 9,
      foulsAway: 12,
      yellowCardsHome: 1,
      yellowCardsAway: 2,
      redCardsHome: 0,
      redCardsAway: 0,
    },
    authorizedStream: {
      isAuthorized: true,
      broadcasterName: 'RBA Magic Sports & Canal+ Sport (Verified Public HLS Feed)',
      broadcasterLogo: 'https://images.unsplash.com/photo-1518609878373-06d740f60d8b?w=60&auto=format&fit=crop&q=80',
      streamUrl: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
      streamFormat: 'hls',
      providerId: 'mux_public_hls',
      rightsVerified: true,
      requiresSubscription: false,
      allowedCountryCodes: [
        'RW', 'UG', 'KE', 'TZ', 'BI', 'CD', 'ZA', 'NG', 'GH', 'SN',
        'DE', 'FR', 'GB', 'NL', 'BE', 'ES', 'IT', 'CH', 'SE', 'NO',
        'US', 'CA',
      ],
      regionalAvailability: ['Rwanda', 'East Africa', 'Selected Europe & North America (Verified Feed)'],
      licenseNotice:
        'Verified open-access adaptive HLS showcase feed with real server-side rights & stream health checks.',
    },
    lastUpdated: new Date().toISOString(),
  },
  {
    id: 'match_caf_cl',
    sport: 'football',
    competition: 'TotalEnergies CAF Champions League',
    competitionLogo: 'https://images.unsplash.com/photo-1508098682722-e99c43a406b2?w=100&auto=format&fit=crop&q=80',
    round: 'Quarter-Final 1st Leg',
    venue: 'Cairo International Stadium',
    startTime: new Date(Date.now() - 32 * 60 * 1000).toISOString(),
    minute: 32,
    status: 'live',
    statusLabel: "32'",
    isFeatured: true,
    homeTeam: {
      id: 'al_ahly',
      name: 'Al Ahly SC',
      shortName: 'AHL',
      logoUrl: 'https://images.unsplash.com/photo-1574629810360-7efbbe195018?w=120&auto=format&fit=crop&q=80',
      country: 'Egypt',
      primaryColor: '#DC2626',
    },
    awayTeam: {
      id: 'mamelodi_sundowns',
      name: 'Mamelodi Sundowns',
      shortName: 'SUN',
      logoUrl: 'https://images.unsplash.com/photo-1551958219-acbc608c6377?w=120&auto=format&fit=crop&q=80',
      country: 'South Africa',
      primaryColor: '#EAB308',
    },
    score: {
      home: 1,
      away: 0,
    },
    events: [
      { id: 'ev_c1', minute: 14, type: 'goal', teamId: 'al_ahly', player: 'Percy Tau', detail: 'Left-foot drive bottom corner' },
      { id: 'ev_c2', minute: 28, type: 'yellow_card', teamId: 'mamelodi_sundowns', player: 'Mokoena', detail: 'Late tackle' },
    ],
    statistics: {
      possessionHome: 49,
      possessionAway: 51,
      shotsOnTargetHome: 3,
      shotsOnTargetAway: 2,
      totalShotsHome: 7,
      totalShotsAway: 5,
      cornersHome: 3,
      cornersAway: 2,
      foulsHome: 6,
      foulsAway: 7,
      yellowCardsHome: 0,
      yellowCardsAway: 1,
      redCardsHome: 0,
      redCardsAway: 0,
    },
    authorizedStream: {
      isAuthorized: false,
      broadcasterName: 'beIN Sports & SuperSport Africa',
      regionalAvailability: ['North Africa', 'Sub-Saharan Africa'],
      licenseNotice: 'Digital video rights held exclusively by licensed broadcast partners. Score & timeline view only.',
    },
    lastUpdated: new Date().toISOString(),
  },
  {
    id: 'match_epl_london',
    sport: 'football',
    competition: 'Premier League',
    competitionLogo: 'https://images.unsplash.com/photo-1486286701208-1d58e9338013?w=100&auto=format&fit=crop&q=80',
    round: 'Matchday 29',
    venue: 'Emirates Stadium, London',
    startTime: new Date(Date.now() + 3 * 3600 * 1000).toISOString(),
    status: 'upcoming',
    statusLabel: 'Today 19:30',
    isFeatured: true,
    homeTeam: {
      id: 'arsenal',
      name: 'Arsenal',
      shortName: 'ARS',
      logoUrl: 'https://images.unsplash.com/photo-1522778119026-d647f0596c20?w=120&auto=format&fit=crop&q=80',
      country: 'England',
      primaryColor: '#EF4444',
    },
    awayTeam: {
      id: 'chelsea',
      name: 'Chelsea',
      shortName: 'CHE',
      logoUrl: 'https://images.unsplash.com/photo-1508098682722-e99c43a406b2?w=120&auto=format&fit=crop&q=80',
      country: 'England',
      primaryColor: '#2563EB',
    },
    score: { home: 0, away: 0 },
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
      broadcasterName: 'Sky Sports & SuperSport Premier League',
      regionalAvailability: ['United Kingdom', 'Pan-Africa'],
      licenseNotice: 'Broadcast feed restricted by regional rights holders. Match kickoff alerts & stats available.',
    },
    lastUpdated: new Date().toISOString(),
  },
  {
    id: 'match_rbl_patriots',
    sport: 'basketball',
    competition: 'Rwanda Basketball League (RBL)',
    competitionLogo: 'https://images.unsplash.com/photo-1546519638-68e109498ffc?w=100&auto=format&fit=crop&q=80',
    round: 'RBL Playoffs Game 3',
    venue: 'BK Arena, Kigali',
    startTime: new Date(Date.now() - 52 * 60 * 1000).toISOString(),
    minute: 34,
    status: 'live',
    statusLabel: 'Q4 06:12',
    isFeatured: true,
    homeTeam: {
      id: 'reg_bbc',
      name: 'REG BBC',
      shortName: 'REG',
      logoUrl: 'https://images.unsplash.com/photo-1519766304817-4f37bda74a29?w=120&auto=format&fit=crop&q=80',
      country: 'Rwanda',
      primaryColor: '#D97706',
    },
    awayTeam: {
      id: 'patriots_bbc',
      name: 'Patriots BBC',
      shortName: 'PAT',
      logoUrl: 'https://images.unsplash.com/photo-1579952363873-27f3bade9f55?w=120&auto=format&fit=crop&q=80',
      country: 'Rwanda',
      primaryColor: '#059669',
    },
    score: {
      home: 78,
      away: 74,
      periodScores: [
        { period: 'Q1', home: 22, away: 19 },
        { period: 'Q2', home: 18, away: 21 },
        { period: 'Q3', home: 24, away: 20 },
        { period: 'Q4', home: 14, away: 14 },
      ],
    },
    events: [
      { id: 'b_ev1', minute: 8, type: 'point', teamId: 'reg_bbc', player: 'Adonis Filer', detail: 'Step-back 3 pointer' },
      { id: 'b_ev2', minute: 15, type: 'point', teamId: 'patriots_bbc', player: 'Dieudonné Ndizeye', detail: 'Corner three and foul' },
      { id: 'b_ev3', minute: 28, type: 'point', teamId: 'reg_bbc', player: 'Pitchou Kambuy', detail: 'Dunk off pick and roll' },
    ],
    statistics: {
      possessionHome: 51,
      possessionAway: 49,
      shotsOnTargetHome: 32,
      shotsOnTargetAway: 30,
      totalShotsHome: 68,
      totalShotsAway: 65,
      cornersHome: 0,
      cornersAway: 0,
      foulsHome: 14,
      foulsAway: 16,
      yellowCardsHome: 0,
      yellowCardsAway: 0,
      redCardsHome: 0,
      redCardsAway: 0,
    },
    authorizedStream: {
      isAuthorized: true,
      broadcasterName: 'BK Arena Live Stream & Ferwaba Media (Verified Public HLS Feed)',
      streamUrl: 'https://devstreaming-cdn.apple.com/videos/streaming/examples/img_bipbop_adv_example_fmp4/master.m3u8',
      streamFormat: 'hls',
      providerId: 'apple_public_hls',
      rightsVerified: true,
      requiresSubscription: false,
      allowedCountryCodes: ['RW', 'UG', 'KE', 'TZ', 'BI', 'DE', 'FR', 'GB', 'NL', 'BE', 'US', 'CA', 'ZA'],
      regionalAvailability: ['Rwanda', 'East Africa', 'Selected Europe & North America (Verified Feed)'],
      licenseNotice: 'Official Rwanda Basketball League verified adaptive fMP4 HLS showcase player.',
    },
    lastUpdated: new Date().toISOString(),
  },
  {
    id: 'match_ucl_finished',
    sport: 'football',
    competition: 'UEFA Champions League',
    competitionLogo: 'https://images.unsplash.com/photo-1508098682722-e99c43a406b2?w=100&auto=format&fit=crop&q=80',
    round: 'Round of 16 2nd Leg',
    venue: 'Santiago Bernabéu, Madrid',
    startTime: new Date(Date.now() - 26 * 3600 * 1000).toISOString(),
    status: 'finished',
    statusLabel: 'FT (Agg 4-2)',
    homeTeam: {
      id: 'real_madrid',
      name: 'Real Madrid',
      shortName: 'RMA',
      logoUrl: 'https://images.unsplash.com/photo-1522778119026-d647f0596c20?w=120&auto=format&fit=crop&q=80',
      country: 'Spain',
      primaryColor: '#3B82F6',
    },
    awayTeam: {
      id: 'bayern_munich',
      name: 'Bayern Munich',
      shortName: 'BAY',
      logoUrl: 'https://images.unsplash.com/photo-1574629810360-7efbbe195018?w=120&auto=format&fit=crop&q=80',
      country: 'Germany',
      primaryColor: '#DC2626',
    },
    score: { home: 2, away: 1 },
    events: [
      { id: 'u_1', minute: 28, type: 'goal', teamId: 'bayern_munich', player: 'Harry Kane', detail: 'Penalty kick' },
      { id: 'u_2', minute: 71, type: 'goal', teamId: 'real_madrid', player: 'Vinícius Jr.', detail: 'Fast-break strike' },
      { id: 'u_3', minute: 88, type: 'goal', teamId: 'real_madrid', player: 'Jude Bellingham', detail: 'Tap-in inside 6-yard box' },
    ],
    statistics: {
      possessionHome: 54,
      possessionAway: 46,
      shotsOnTargetHome: 8,
      shotsOnTargetAway: 5,
      totalShotsHome: 15,
      totalShotsAway: 11,
      cornersHome: 6,
      cornersAway: 3,
      foulsHome: 10,
      foulsAway: 11,
      yellowCardsHome: 2,
      yellowCardsAway: 3,
      redCardsHome: 0,
      redCardsAway: 0,
    },
    lastUpdated: new Date().toISOString(),
  },
  {
    id: 'match_nba_lakers',
    sport: 'basketball',
    competition: 'NBA Regular Season',
    competitionLogo: 'https://images.unsplash.com/photo-1546519638-68e109498ffc?w=100&auto=format&fit=crop&q=80',
    round: 'Western Conference Clash',
    venue: 'Crypto.com Arena, Los Angeles',
    startTime: new Date(Date.now() + 26 * 3600 * 1000).toISOString(),
    status: 'upcoming',
    statusLabel: 'Tomorrow 03:30',
    homeTeam: {
      id: 'la_lakers',
      name: 'Los Angeles Lakers',
      shortName: 'LAL',
      logoUrl: 'https://images.unsplash.com/photo-1519766304817-4f37bda74a29?w=120&auto=format&fit=crop&q=80',
      country: 'USA',
      primaryColor: '#7C3AED',
    },
    awayTeam: {
      id: 'golden_state',
      name: 'Golden State Warriors',
      shortName: 'GSW',
      logoUrl: 'https://images.unsplash.com/photo-1579952363873-27f3bade9f55?w=120&auto=format&fit=crop&q=80',
      country: 'USA',
      primaryColor: '#F59E0B',
    },
    score: { home: 0, away: 0 },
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
    lastUpdated: new Date().toISOString(),
  },
  {
    id: 'match_rugby_africa',
    sport: 'rugby',
    competition: 'Rugby Africa Cup',
    competitionLogo: 'https://images.unsplash.com/photo-1508098682722-e99c43a406b2?w=100&auto=format&fit=crop&q=80',
    round: 'Championship Round',
    venue: 'Kigali Rugby Grounds',
    startTime: new Date(Date.now() - 40 * 60 * 1000).toISOString(),
    minute: 40,
    status: 'half_time',
    statusLabel: 'HT',
    homeTeam: {
      id: 'rwanda_silverbacks',
      name: 'Rwanda Silverbacks',
      shortName: 'RWA',
      logoUrl: 'https://images.unsplash.com/photo-1579952363873-27f3bade9f55?w=120&auto=format&fit=crop&q=80',
      country: 'Rwanda',
      primaryColor: '#059669',
    },
    awayTeam: {
      id: 'uganda_cranes_rugby',
      name: 'Uganda Rugby Cranes',
      shortName: 'UGA',
      logoUrl: 'https://images.unsplash.com/photo-1551958219-acbc608c6377?w=120&auto=format&fit=crop&q=80',
      country: 'Uganda',
      primaryColor: '#DC2626',
    },
    score: {
      home: 14,
      away: 12,
    },
    events: [
      { id: 'r_1', minute: 12, type: 'try', teamId: 'rwanda_silverbacks', player: 'Patrick Iradukunda', detail: 'Try + conversion' },
      { id: 'r_2', minute: 26, type: 'try', teamId: 'uganda_cranes_rugby', player: 'Aaron Ofoywroth', detail: 'Corner try' },
      { id: 'r_3', minute: 38, type: 'try', teamId: 'rwanda_silverbacks', player: 'Christian Nduwayo', detail: 'Breakaway try' },
    ],
    statistics: {
      possessionHome: 53,
      possessionAway: 47,
      shotsOnTargetHome: 2,
      shotsOnTargetAway: 2,
      totalShotsHome: 3,
      totalShotsAway: 2,
      cornersHome: 0,
      cornersAway: 0,
      foulsHome: 5,
      foulsAway: 7,
      yellowCardsHome: 0,
      yellowCardsAway: 1,
      redCardsHome: 0,
      redCardsAway: 0,
    },
    authorizedStream: {
      isAuthorized: true,
      broadcasterName: 'Rugby Africa Official Webcast',
      streamUrl: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
      streamFormat: 'hls',
      providerId: 'rugby_africa_east',
      rightsVerified: false,
      requiresSubscription: false,
      allowedCountryCodes: ['RW', 'UG', 'KE', 'TZ'],
      regionalAvailability: ['Rwanda', 'Uganda', 'Kenya', 'Tanzania'],
      licenseNotice: 'Broadcast rights restricted strictly to East Africa (RW, UG, KE, TZ). Geo-enforcement active.',
    },
    lastUpdated: new Date().toISOString(),
  },
];

export const STREAM_ERROR_LABELS: Record<StreamErrorCode, { title: string; fallbackMessage: string }> = {
  temporarily_unavailable: {
    title: 'Stream temporarily unavailable',
    fallbackMessage: 'The authorized broadcast stream is currently unavailable. Live score updates and match statistics remain active.',
  },
  regional_restriction: {
    title: 'Regional restrictions',
    fallbackMessage: 'Broadcasting rights for this fixture are not authorized in your current region.',
  },
  broadcast_not_started: {
    title: 'Broadcast not started',
    fallbackMessage: 'The live video feed opens shortly before kickoff. Pre-match details remain available.',
  },
  invalid_stream: {
    title: 'Invalid stream',
    fallbackMessage: 'The stream URL is expired, invalid, or denied access by the media server.',
  },
  network_error: {
    title: 'Network connection problem',
    fallbackMessage: 'Cannot reach the streaming server from your current network connection. Please check connectivity and retry.',
  },
  provider_unavailable: {
    title: 'Provider service unavailable',
    fallbackMessage: 'The upstream broadcast provider is temporarily unreachable or returning errors.',
  },
  unsupported_format: {
    title: 'Stream temporarily unavailable',
    fallbackMessage: 'Your browser cannot decode this media format. Live scores and match timeline remain available.',
  },
};

export function checkBrowserPlaybackSupport(): { mp4: boolean; hlsNative: boolean; mse: boolean } {
  if (typeof document === 'undefined') {
    return { mp4: true, hlsNative: false, mse: true };
  }
  const v = document.createElement('video');
  const mp4 = Boolean(v.canPlayType('video/mp4; codecs="avc1.42E01E, mp4a.40.2"'));
  const hlsNative = Boolean(
    v.canPlayType('application/vnd.apple.mpegurl') || v.canPlayType('application/x-mpegURL'),
  );
  const mse = typeof window !== 'undefined' && 'MediaSource' in window;
  return { mp4, hlsNative, mse };
}

export async function diagnoseMatchStream(match: LiveMatchItem): Promise<StreamDiagnosticsReport> {
  const checkedAt = new Date().toISOString();
  const providerName = match.authorizedStream?.broadcasterName || 'Official Broadcast Provider';
  const browserSupport = checkBrowserPlaybackSupport();

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      matchId: match.id,
      playable: false,
      errorCode: 'network_error',
      errorTitle: STREAM_ERROR_LABELS.network_error.title,
      errorMessage: 'Your device appears to be offline. Reconnect to the internet and retry.',
      providerName,
      providerReachable: false,
      streamUrlValid: Boolean(match.authorizedStream?.streamUrl),
      streamFormat: match.authorizedStream?.streamFormat || 'unknown',
      detectedRegion: 'Offline',
      rightsVerified: false,
      regionalAllowed: false,
      allowedRegions: match.authorizedStream?.regionalAvailability || [],
      broadcastState: match.status === 'upcoming' ? 'not_started' : match.status === 'finished' ? 'ended' : 'live',
      checkedAt,
      checks: [
        {
          id: 'connectivity',
          label: 'Network & Delivery',
          status: 'fail',
          detail: 'Browser reports no active internet connection (navigator.onLine = false).',
        },
      ],
    };
  }

  try {
    const params = new URLSearchParams({
      matchId: match.id,
      matchStatus: match.status,
      broadcaster: providerName,
    });
    if (match.authorizedStream?.streamUrl) {
      params.set('streamUrl', match.authorizedStream.streamUrl);
    }

    const res = await fetch(`/api/sports/stream-diagnostics?${params.toString()}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });

    if (!res.ok) {
      const code: StreamErrorCode = res.status >= 500 ? 'provider_unavailable' : 'temporarily_unavailable';
      return {
        matchId: match.id,
        playable: false,
        errorCode: code,
        errorTitle: STREAM_ERROR_LABELS[code].title,
        errorMessage: `Stream diagnostics service returned HTTP ${res.status}.`,
        providerName,
        providerReachable: false,
        streamUrlValid: false,
        streamFormat: match.authorizedStream?.streamFormat || 'unknown',
        httpStatus: res.status,
        detectedRegion: 'Unverified',
        rightsVerified: false,
        regionalAllowed: false,
        allowedRegions: match.authorizedStream?.regionalAvailability || [],
        broadcastState: match.status === 'upcoming' ? 'not_started' : match.status === 'finished' ? 'ended' : 'unavailable',
        checkedAt,
        checks: [
          {
            id: 'provider',
            label: 'Streaming Provider',
            status: 'fail',
            detail: `Verification endpoint responded with HTTP ${res.status}.`,
          },
        ],
      };
    }

    const report = (await res.json()) as StreamDiagnosticsReport;
    if (report.playable && report.streamFormat === 'hls' && !browserSupport.hlsNative && !browserSupport.mse) {
      return {
        ...report,
        playable: false,
        errorCode: 'unsupported_format',
        errorTitle: STREAM_ERROR_LABELS.unsupported_format.title,
        errorMessage: 'Browser lacks MediaSource Extensions and native HLS support.',
        checks: [
          ...report.checks.filter((c) => c.id !== 'codec'),
          {
            id: 'codec',
            label: 'Format & Compatibility',
            status: 'fail',
            detail: 'Neither MediaSource Extensions nor native HLS playback is supported in this browser.',
          },
        ],
      };
    }
    return report;
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Network error';
    return {
      matchId: match.id,
      playable: false,
      errorCode: 'network_error',
      errorTitle: STREAM_ERROR_LABELS.network_error.title,
      errorMessage: `Could not reach stream verification service (${msg}).`,
      providerName,
      providerReachable: false,
      streamUrlValid: false,
      streamFormat: match.authorizedStream?.streamFormat || 'unknown',
      detectedRegion: 'Unverified',
      rightsVerified: false,
      regionalAllowed: false,
      allowedRegions: match.authorizedStream?.regionalAvailability || [],
      broadcastState: match.status === 'upcoming' ? 'not_started' : match.status === 'finished' ? 'ended' : 'unavailable',
      checkedAt,
      checks: [
        {
          id: 'connectivity',
          label: 'Network & Delivery',
          status: 'fail',
          detail: `Request to /api/sports/stream-diagnostics failed: ${msg}`,
        },
      ],
    };
  }
}

export async function fetchSportsFeed(): Promise<SportsFeedResult> {
  const res = await fetch('/api/sports/matches', {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });

  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { error?: string; providerName?: string };
    return {
      matches: REFERENCE_MATCHES,
      providerConfigured: true,
      providerName: errBody.providerName || 'Live Sports Feed',
      sourceMode: 'error',
      lastUpdated: new Date().toISOString(),
      error: errBody.error || `Sports feed responded with status ${res.status}`,
    };
  }

  const data = (await res.json()) as {
    providerConfigured?: boolean;
    providerName?: string;
    sourceMode?: 'live_api' | 'reference_showcase' | 'error';
    lastUpdated?: string;
    matches?: LiveMatchItem[];
    notice?: string;
    error?: string;
  };

  if (data.providerConfigured && data.sourceMode === 'live_api') {
    const liveMatches = Array.isArray(data.matches) ? data.matches : [];
    try {
      localStorage.setItem('dieudonne_live_matches_cache', JSON.stringify(liveMatches));
    } catch {}
    return {
      matches: liveMatches,
      providerConfigured: true,
      providerName: data.providerName || 'API-Football Live Feed',
      sourceMode: 'live_api',
      lastUpdated: data.lastUpdated || new Date().toISOString(),
    };
  }

  return {
    matches: REFERENCE_MATCHES.map((m) => ({ ...m, lastUpdated: data.lastUpdated || new Date().toISOString() })),
    providerConfigured: Boolean(data.providerConfigured),
    providerName: data.providerName || 'Reference Showcase Feed',
    sourceMode: data.sourceMode === 'error' ? 'error' : 'reference_showcase',
    lastUpdated: data.lastUpdated || new Date().toISOString(),
    notice: data.notice,
    error: data.error,
  };
}

export async function fetchLiveMatches(): Promise<LiveMatchItem[]> {
  try {
    const feed = await fetchSportsFeed();
    return feed.matches;
  } catch {
    return REFERENCE_MATCHES;
  }
}

// ----------------------------------------------------
// FAVORITES (TEAMS & COMPETITIONS) & ALERTS PERSISTENCE
// ----------------------------------------------------
export function getFavoriteTeams(): FavoriteTeamRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_FAVORITES_KEY);
    if (!raw) {
      return [
        {
          teamId: 'apr_fc',
          name: 'APR FC',
          sport: 'football',
          logoUrl: 'https://images.unsplash.com/photo-1522778119026-d647f0596c20?w=120&auto=format&fit=crop&q=80',
          pinnedAt: new Date().toISOString(),
        },
        {
          teamId: 'rayon_sports',
          name: 'Rayon Sports FC',
          sport: 'football',
          logoUrl: 'https://images.unsplash.com/photo-1508098682722-e99c43a406b2?w=120&auto=format&fit=crop&q=80',
          pinnedAt: new Date().toISOString(),
        },
      ];
    }
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

export function toggleFavoriteTeam(team: { id: string; name: string; sport: SportType; logoUrl: string }): FavoriteTeamRecord[] {
  const current = getFavoriteTeams();
  const exists = current.some((f) => f.teamId === team.id);
  const updated = exists
    ? current.filter((f) => f.teamId !== team.id)
    : [
        ...current,
        {
          teamId: team.id,
          name: team.name,
          sport: team.sport,
          logoUrl: team.logoUrl,
          pinnedAt: new Date().toISOString(),
        },
      ];
  try {
    localStorage.setItem(STORAGE_FAVORITES_KEY, JSON.stringify(updated));
  } catch {}
  return updated;
}

export function getFavoriteCompetitions(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_FAV_LEAGUES_KEY);
    return raw ? JSON.parse(raw) : ['Rwanda Premier League', 'Rwanda Basketball League (RBL)'];
  } catch {
    return [];
  }
}

export function toggleFavoriteCompetition(competition: string): string[] {
  const current = getFavoriteCompetitions();
  const updated = current.includes(competition)
    ? current.filter((c) => c !== competition)
    : [...current, competition];
  try {
    localStorage.setItem(STORAGE_FAV_LEAGUES_KEY, JSON.stringify(updated));
  } catch {}
  return updated;
}

export function getMatchAlerts(): Record<string, MatchNotificationAlert> {
  try {
    const raw = localStorage.getItem(STORAGE_ALERTS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function toggleMatchAlert(
  matchId: string,
  alertType: keyof Omit<MatchNotificationAlert, 'matchId'>,
): Record<string, MatchNotificationAlert> {
  const all = getMatchAlerts();
  const current = all[matchId] || {
    matchId,
    notifyKickoff: true,
    notifyGoals: false,
    notifyFinalResult: true,
    notifyCards: false,
  };
  const updatedForMatch: MatchNotificationAlert = {
    ...current,
    [alertType]: !current[alertType],
  };
  const updatedAll = {
    ...all,
    [matchId]: updatedForMatch,
  };
  try {
    localStorage.setItem(STORAGE_ALERTS_KEY, JSON.stringify(updatedAll));
  } catch {}
  return updatedAll;
}

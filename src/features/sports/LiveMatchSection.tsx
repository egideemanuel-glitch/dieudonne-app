import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  BellRing,
  Calendar,
  Check,
  ChevronDown,
  Clock,
  Eye,
  EyeOff,
  Flame,
  Play,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Trophy,
  WifiOff,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { loadComprehensiveSettings } from '../../services/settingsService';
import {
  fetchSportsFeed,
  getFavoriteCompetitions,
  getFavoriteTeams,
  getMatchAlerts,
  toggleFavoriteCompetition,
  toggleFavoriteTeam,
  toggleMatchAlert,
  type SportsFeedResult,
} from '../../services/sportsService';
import type {
  AppSection,
  FavoriteTeamRecord,
  LiveMatchItem,
  MatchNotificationAlert,
  SportType,
} from '../../types/models';
import { LiveStreamModal } from './LiveStreamModal';

interface LiveMatchSectionProps {
  onBack?: () => void;
  onOpenSection?: (section: AppSection, focusId?: string) => void;
  focusMatchId?: string | null;
  onClearFocus?: () => void;
}

type DateFilter = 'all' | 'today' | 'yesterday' | 'tomorrow';

function isSameCalendarDay(dateA: Date, dateB: Date): boolean {
  return (
    dateA.getFullYear() === dateB.getFullYear() &&
    dateA.getMonth() === dateB.getMonth() &&
    dateA.getDate() === dateB.getDate()
  );
}

export function LiveMatchSection({ onBack, onOpenSection, focusMatchId, onClearFocus }: LiveMatchSectionProps) {
  const { user } = useAuth();

  const [matches, setMatches] = useState<LiveMatchItem[]>([]);
  const [feedMeta, setFeedMeta] = useState<Omit<SportsFeedResult, 'matches'>>({
    providerConfigured: false,
    providerName: 'Loading...',
    sourceMode: 'reference_showcase',
    lastUpdated: new Date().toISOString(),
  });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<string>('');

  // Preferences loaded from Settings Category 10
  const [refreshIntervalSec, setRefreshIntervalSec] = useState(30);
  const [spoilerProtection, setSpoilerProtection] = useState(false);
  const [revealedScores, setRevealedScores] = useState<Set<string>>(new Set());

  // Filters: Sport, League, Status, Date, Search
  const [selectedSport, setSelectedSport] = useState<SportType | 'all'>('all');
  const [selectedLeague, setSelectedLeague] = useState<string>('all');
  const [selectedDate, setSelectedDate] = useState<DateFilter>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'live' | 'upcoming' | 'finished' | 'favorites'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [autoRefresh, setAutoRefresh] = useState(true);

  // Expanded match for details / statistics
  const [expandedMatchId, setExpandedMatchId] = useState<string | null>(focusMatchId || null);
  const [openAlertMenuId, setOpenAlertMenuId] = useState<string | null>(null);

  // Watch Live Stream Modal
  const [activeStreamMatch, setActiveStreamMatch] = useState<LiveMatchItem | null>(null);

  // Favorites (Teams + Competitions) & Alerts
  const [favoriteTeams, setFavoriteTeams] = useState<FavoriteTeamRecord[]>([]);
  const [favoriteLeagues, setFavoriteLeagues] = useState<string[]>([]);
  const [alerts, setAlerts] = useState<Record<string, MatchNotificationAlert>>({});
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3200);
  };

  const loadData = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);
    setConnectionError(null);
    try {
      const result = await fetchSportsFeed();
      setMatches(result.matches);
      setFeedMeta({
        providerConfigured: result.providerConfigured,
        providerName: result.providerName,
        sourceMode: result.sourceMode,
        lastUpdated: result.lastUpdated,
        notice: result.notice,
        error: result.error,
      });
      if (result.sourceMode === 'error' && result.error) {
        setConnectionError(result.error);
      }
      setLastRefreshedAt(
        new Date(result.lastUpdated).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
      );
      if (manual) showToast('Match schedule and scores refreshed');
    } catch (err) {
      setConnectionError(
        err instanceof Error ? err.message : 'Network error reaching DIEUDONNE sports feed.',
      );
    } finally {
      setLoading(false);
      setTimeout(() => setRefreshing(false), 350);
    }
  }, []);

  useEffect(() => {
    void loadData(false);
    setFavoriteTeams(getFavoriteTeams());
    setFavoriteLeagues(getFavoriteCompetitions());
    setAlerts(getMatchAlerts());
    loadComprehensiveSettings(user?.uid)
      .then((prefs) => {
        setRefreshIntervalSec(prefs.liveMatchAutoRefreshSec || 30);
        setSpoilerProtection(Boolean(prefs.liveMatchSpoilerProtection));
      })
      .catch(() => {});
  }, [loadData, user?.uid]);

  useEffect(() => {
    if (!focusMatchId) return;
    setExpandedMatchId(focusMatchId);
    setStatusFilter('all');
    setSelectedSport('all');
    setSelectedLeague('all');
    setSelectedDate('all');
    onClearFocus?.();
  }, [focusMatchId, onClearFocus]);

  // Periodic Auto-Refresh driven by saved Settings interval
  useEffect(() => {
    if (!autoRefresh) return;
    const ms = Math.max(15, refreshIntervalSec) * 1000;
    const interval = setInterval(() => {
      void loadData(false);
    }, ms);
    return () => clearInterval(interval);
  }, [autoRefresh, refreshIntervalSec, loadData]);

  const handleToggleFavoriteTeam = (match: LiveMatchItem, teamType: 'home' | 'away') => {
    const team = teamType === 'home' ? match.homeTeam : match.awayTeam;
    const updated = toggleFavoriteTeam({
      id: team.id,
      name: team.name,
      sport: match.sport,
      logoUrl: team.logoUrl,
    });
    setFavoriteTeams(updated);
    const isFavNow = updated.some((f) => f.teamId === team.id);
    showToast(isFavNow ? `Pinned ${team.name} to Favorites` : `Removed ${team.name} from Favorites`);
  };

  const handleToggleFavoriteLeague = (competition: string) => {
    const updated = toggleFavoriteCompetition(competition);
    setFavoriteLeagues(updated);
    const active = updated.includes(competition);
    showToast(active ? `Following ${competition}` : `Unfollowed ${competition}`);
  };

  const handleToggleAlert = (
    matchId: string,
    type: keyof Omit<MatchNotificationAlert, 'matchId'>,
  ) => {
    const updated = toggleMatchAlert(matchId, type);
    setAlerts(updated);
    const labelMap = {
      notifyKickoff: 'kickoff',
      notifyGoals: 'goal & score',
      notifyFinalResult: 'final result',
      notifyCards: 'cards',
    };
    showToast(
      updated[matchId]?.[type]
        ? `Enabled ${labelMap[type]} alerts`
        : `Muted ${labelMap[type]} alerts`,
    );
  };

  const isTeamFavorite = (teamId: string) => favoriteTeams.some((f) => f.teamId === teamId);

  const availableLeagues = useMemo(() => {
    const subset = selectedSport === 'all' ? matches : matches.filter((m) => m.sport === selectedSport);
    return Array.from(new Set(subset.map((m) => m.competition))).sort();
  }, [matches, selectedSport]);

  // Reset league filter if selected league is no longer in sport
  useEffect(() => {
    if (selectedLeague !== 'all' && !availableLeagues.includes(selectedLeague)) {
      setSelectedLeague('all');
    }
  }, [availableLeagues, selectedLeague]);

  // Filtered Matches
  const filteredMatches = useMemo(() => {
    let result = matches;

    if (selectedSport !== 'all') {
      result = result.filter((m) => m.sport === selectedSport);
    }

    if (selectedLeague !== 'all') {
      result = result.filter((m) => m.competition === selectedLeague);
    }

    if (selectedDate !== 'all') {
      const today = new Date();
      const yesterday = new Date(today);
      yesterday.setDate(today.getDate() - 1);
      const tomorrow = new Date(today);
      tomorrow.setDate(today.getDate() + 1);

      result = result.filter((m) => {
        const d = new Date(m.startTime);
        if (selectedDate === 'today') return isSameCalendarDay(d, today);
        if (selectedDate === 'yesterday') return isSameCalendarDay(d, yesterday);
        return isSameCalendarDay(d, tomorrow);
      });
    }

    if (statusFilter === 'live') {
      result = result.filter((m) => m.status === 'live' || m.status === 'half_time');
    } else if (statusFilter === 'upcoming') {
      result = result.filter((m) => m.status === 'upcoming');
    } else if (statusFilter === 'finished') {
      result = result.filter((m) => m.status === 'finished');
    } else if (statusFilter === 'favorites') {
      const favIds = new Set(favoriteTeams.map((f) => f.teamId));
      result = result.filter(
        (m) =>
          favIds.has(m.homeTeam.id) ||
          favIds.has(m.awayTeam.id) ||
          favoriteLeagues.includes(m.competition),
      );
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(
        (m) =>
          m.homeTeam.name.toLowerCase().includes(q) ||
          m.awayTeam.name.toLowerCase().includes(q) ||
          m.competition.toLowerCase().includes(q) ||
          m.venue.toLowerCase().includes(q),
      );
    }

    return result;
  }, [matches, selectedSport, selectedLeague, selectedDate, statusFilter, searchQuery, favoriteTeams, favoriteLeagues]);

  const liveCount = useMemo(() => {
    return matches.filter((m) => m.status === 'live' || m.status === 'half_time').length;
  }, [matches]);

  const liveActiveStreamMatch = useMemo(() => {
    if (!activeStreamMatch) return null;
    return matches.find((m) => m.id === activeStreamMatch.id) || activeStreamMatch;
  }, [activeStreamMatch, matches]);

  const handleOpenStream = (match: LiveMatchItem) => {
    if (!match.authorizedStream?.isAuthorized || !match.authorizedStream.streamUrl) {
      showToast('Live video stream unavailable: Broadcasting rights apply to this fixture');
      return;
    }
    setActiveStreamMatch(match);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 space-y-5">
      {/* Toast notification banner */}
      {toastMessage && (
        <div className="fixed bottom-20 md:bottom-8 start-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-2xl bg-zinc-900/95 dark:bg-white/95 text-white dark:text-zinc-900 text-xs font-semibold shadow-2xl backdrop-blur-md flex items-center gap-2 animate-fade-in">
          <Check className="w-4 h-4 text-[#E5484D]" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header bar with Back Button, Title, and Score Refresh controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-[#E6E6E1] dark:border-zinc-800">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                aria-label="Back to home"
                className="w-9 h-9 rounded-xl bg-white dark:bg-[#18181D] border border-[#E6E6E1] dark:border-zinc-800 flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:text-[#111110] dark:hover:text-white transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
              </button>
            )}
            <div className="inline-flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#E5484D] animate-ping" />
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#111110] dark:text-zinc-100 tracking-tight">
                Live Match
              </h1>
            </div>
          </div>
          <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
            Live football & multi-sport scores, fixtures, tactical timelines, and authorized rights-holder broadcasts.
          </p>
        </div>

        {/* Refresh & Auto-Refresh Controls */}
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <div className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 text-[11px] font-mono-num text-zinc-500">
            <Clock className="w-3.5 h-3.5 text-zinc-400" />
            <span>Updated: {lastRefreshedAt || 'Just now'}</span>
          </div>

          <button
            type="button"
            onClick={() => setAutoRefresh((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
              autoRefresh
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'border-[#E6E6E1] dark:border-zinc-800 bg-white dark:bg-[#141417] text-zinc-500'
            }`}
          >
            <span>Auto ({refreshIntervalSec}s): {autoRefresh ? 'ON' : 'OFF'}</span>
          </button>

          {onOpenSection && (
            <button
              type="button"
              onClick={() => onOpenSection('settings')}
              className="px-3 py-2 rounded-xl border border-[#E6E6E1] dark:border-zinc-800 bg-white dark:bg-[#141417] text-xs font-semibold text-zinc-600 dark:text-zinc-300 hover:border-[#E5484D]/40 cursor-pointer"
            >
              Sports Prefs
            </button>
          )}

          <button
            type="button"
            onClick={() => void loadData(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#111110] dark:bg-white text-white dark:text-[#111110] text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Honest Data Source & Connection Banner */}
      {connectionError ? (
        <div className="p-3.5 rounded-2xl bg-red-500/10 border border-red-500/30 flex flex-wrap items-center justify-between gap-3 text-xs text-red-700 dark:text-red-300">
          <div className="flex items-center gap-2">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>
              <strong>Sports Feed Connection Issue:</strong> {connectionError}. Displaying last reference schedule.
            </span>
          </div>
          <button
            type="button"
            onClick={() => void loadData(true)}
            className="px-3 py-1.5 rounded-xl bg-red-600 text-white font-semibold hover:bg-red-700 cursor-pointer"
          >
            Retry Connection
          </button>
        </div>
      ) : (
        <div className="p-3 rounded-2xl bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-600 dark:text-zinc-400">
          <div className="flex items-center gap-2">
            <ShieldCheck
              className={`w-4 h-4 shrink-0 ${
                feedMeta.providerConfigured ? 'text-emerald-600' : 'text-amber-500'
              }`}
            />
            <span>
              <strong className="text-[#111110] dark:text-zinc-100">{feedMeta.providerName}:</strong>{' '}
              {feedMeta.providerConfigured
                ? 'Live match fixtures connected via server API.'
                : feedMeta.notice ||
                  'External live sports API key is not configured in Secrets. Reference schedule fixtures shown transparently.'}
            </span>
          </div>
          {spoilerProtection && (
            <span className="px-2.5 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 text-[11px] font-bold">
              Spoiler Protection ON
            </span>
          )}
        </div>
      )}

      {/* Sport Selector Pills Strip */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5 text-xs font-semibold">
        {[
          { id: 'all', label: 'All Sports', icon: Trophy },
          { id: 'football', label: 'Football', icon: Flame },
          { id: 'basketball', label: 'Basketball', icon: Sparkles },
          { id: 'rugby', label: 'Rugby', icon: Trophy },
          { id: 'tennis', label: 'Tennis', icon: Sparkles },
          { id: 'athletics', label: 'Athletics', icon: Trophy },
        ].map((item) => {
          const active = selectedSport === item.id;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => setSelectedSport(item.id as SportType | 'all')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl transition-all shrink-0 cursor-pointer ${
                active
                  ? 'bg-[#E5484D] text-white shadow-xs'
                  : 'bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-[#111110] dark:hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Filters Row: Status Tabs + League Filter + Date Filter + Team/Competition Search */}
      <div className="space-y-3">
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          {/* Status Tabs */}
          <div className="flex items-center p-1 rounded-2xl bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 overflow-x-auto no-scrollbar">
            {[
              { id: 'all', label: 'All Matches' },
              { id: 'live', label: 'Live Now', badge: liveCount },
              { id: 'upcoming', label: 'Upcoming' },
              { id: 'finished', label: 'Results' },
              { id: 'favorites', label: 'Favorites', badge: favoriteTeams.length + favoriteLeagues.length },
            ].map((tab) => {
              const active = statusFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setStatusFilter(tab.id as typeof statusFilter)}
                  className={`relative px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer flex items-center gap-1.5 ${
                    active
                      ? 'bg-[#111110] dark:bg-white text-white dark:text-[#111110]'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111110] dark:hover:text-white'
                  }`}
                >
                  {tab.id === 'live' && (
                    <span className="w-2 h-2 rounded-full bg-[#E5484D] animate-ping" />
                  )}
                  <span>{tab.label}</span>
                  {typeof tab.badge === 'number' && tab.badge > 0 && (
                    <span
                      className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                        active ? 'bg-[#E5484D] text-white' : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Search + League + Date Controls */}
          <div className="flex flex-wrap items-center gap-2">
            {/* League Filter */}
            <select
              value={selectedLeague}
              onChange={(e) => setSelectedLeague(e.target.value)}
              aria-label="Filter by competition or league"
              className="h-10 px-3 rounded-xl bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 text-xs font-semibold outline-none cursor-pointer max-w-[200px]"
            >
              <option value="all">All Leagues ({availableLeagues.length})</option>
              {availableLeagues.map((league) => (
                <option key={league} value={league}>
                  {league}
                </option>
              ))}
            </select>

            {/* Date Filter */}
            <div className="flex items-center gap-1 bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-xl px-2 h-10">
              <Calendar className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
              <select
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value as DateFilter)}
                aria-label="Filter by date"
                className="bg-transparent text-xs font-semibold outline-none cursor-pointer pe-1"
              >
                <option value="all">All Dates</option>
                <option value="today">Today</option>
                <option value="yesterday">Yesterday</option>
                <option value="tomorrow">Tomorrow</option>
              </select>
            </div>

            {/* Search */}
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-zinc-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search team, league, or venue..."
                className="w-full h-10 ps-9 pe-8 rounded-xl bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 text-xs font-medium outline-none focus:border-[#E5484D]/50 transition-colors"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute end-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Match Cards Grid */}
      {loading ? (
        <div className="p-16 text-center space-y-3">
          <RefreshCw className="w-6 h-6 text-[#E5484D] animate-spin mx-auto" />
          <p className="text-xs font-semibold text-zinc-500">Connecting to DIEUDONNE Sports Data Feed...</p>
        </div>
      ) : filteredMatches.length === 0 ? (
        <div className="p-12 text-center bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl space-y-3">
          <Trophy className="w-8 h-8 text-zinc-400 mx-auto" />
          <h3 className="font-display text-base font-bold text-[#111110] dark:text-zinc-100">
            No matches match your filters
          </h3>
          <p className="text-xs text-zinc-500 max-w-sm mx-auto">
            Try changing sport, league, date, or favorites filters to see available fixtures.
          </p>
          <button
            onClick={() => {
              setSelectedSport('all');
              setSelectedLeague('all');
              setSelectedDate('all');
              setStatusFilter('all');
              setSearchQuery('');
            }}
            className="px-4 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-semibold cursor-pointer"
          >
            Reset All Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredMatches.map((match) => {
            const isLive = match.status === 'live' || match.status === 'half_time';
            const isFinished = match.status === 'finished';
            const isUpcoming = match.status === 'upcoming';
            const isExpanded = expandedMatchId === match.id;
            const matchAlert = alerts[match.id];
            const hasAnyAlert = Boolean(
              matchAlert?.notifyGoals || matchAlert?.notifyKickoff || matchAlert?.notifyFinalResult,
            );
            const alertMenuOpen = openAlertMenuId === match.id;
            const homeFav = isTeamFavorite(match.homeTeam.id);
            const awayFav = isTeamFavorite(match.awayTeam.id);
            const leagueFav = favoriteLeagues.includes(match.competition);
            const hasStream = match.authorizedStream?.isAuthorized && Boolean(match.authorizedStream.streamUrl);
            const hideScore = spoilerProtection && !isUpcoming && !revealedScores.has(match.id);

            return (
              <div
                key={match.id}
                className={`bg-white dark:bg-[#141417] border rounded-2xl overflow-hidden transition-all shadow-xs ${
                  isLive
                    ? 'border-[#E5484D]/40 ring-1 ring-[#E5484D]/20'
                    : 'border-[#E6E6E1] dark:border-zinc-800'
                }`}
              >
                {/* Match Header (Competition & Status) */}
                <div className="px-4 py-3 bg-zinc-50/70 dark:bg-[#18181D]/60 border-b border-[#E6E6E1] dark:border-zinc-800 flex items-center justify-between gap-2 relative">
                  <div className="flex items-center gap-2 min-w-0">
                    <img
                      src={match.competitionLogo}
                      alt={match.competition}
                      className="w-5 h-5 rounded-md object-cover shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-[#111110] dark:text-zinc-200 truncate">
                          {match.competition}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleToggleFavoriteLeague(match.competition)}
                          aria-label={`Favorite competition ${match.competition}`}
                          className={`p-0.5 rounded transition-colors cursor-pointer shrink-0 ${
                            leagueFav ? 'text-amber-500' : 'text-zinc-400 hover:text-amber-500'
                          }`}
                        >
                          <Star className={`w-3.5 h-3.5 ${leagueFav ? 'fill-current' : ''}`} />
                        </button>
                      </div>
                      {match.round && (
                        <span className="text-[10px] text-zinc-500 truncate block">
                          {match.round}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {isLive ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#E5484D] text-white text-[10px] font-mono-num font-bold animate-pulse">
                        <span className="w-1.5 h-1.5 rounded-full bg-white" />
                        LIVE {match.statusLabel}
                      </span>
                    ) : isFinished ? (
                      <span className="px-2 py-0.5 rounded-full bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-[10px] font-mono-num font-bold">
                        {match.statusLabel}
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 text-[10px] font-mono-num font-bold">
                        {match.statusLabel}
                      </span>
                    )}

                    {/* Alert configuration button */}
                    <button
                      type="button"
                      onClick={() => setOpenAlertMenuId(alertMenuOpen ? null : match.id)}
                      aria-label="Configure match notifications"
                      className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                        hasAnyAlert
                          ? 'bg-[#E5484D]/15 text-[#E5484D]'
                          : 'text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-800'
                      }`}
                    >
                      {hasAnyAlert ? <BellRing className="w-3.5 h-3.5" /> : <Bell className="w-3.5 h-3.5" />}
                    </button>
                  </div>

                  {/* Notification Preferences Popover */}
                  {alertMenuOpen && (
                    <div className="absolute end-3 top-12 z-20 w-56 rounded-xl bg-white dark:bg-[#1C1C22] border border-[#E6E6E1] dark:border-zinc-700 shadow-xl p-2.5 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between pb-1 border-b border-[#E6E6E1] dark:border-zinc-800">
                        <span className="font-bold text-[11px] uppercase tracking-wider text-zinc-400">
                          Match Alerts
                        </span>
                        <button
                          type="button"
                          onClick={() => setOpenAlertMenuId(null)}
                          className="text-zinc-400 hover:text-zinc-600 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      {(
                        [
                          ['notifyKickoff', 'Match Kickoff'],
                          ['notifyGoals', 'Goals & Points'],
                          ['notifyFinalResult', 'Final Result'],
                        ] as const
                      ).map(([field, label]) => (
                        <label
                          key={field}
                          className="flex items-center justify-between py-1 px-1.5 rounded-lg hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
                        >
                          <span>{label}</span>
                          <input
                            type="checkbox"
                            checked={Boolean(matchAlert?.[field])}
                            onChange={() => handleToggleAlert(match.id, field)}
                            className="accent-[#E5484D] cursor-pointer"
                          />
                        </label>
                      ))}
                    </div>
                  )}
                </div>

                {/* Scoreboard Body */}
                <div className="p-4 sm:p-5 space-y-4">
                  <div className="grid grid-cols-7 items-center gap-2">
                    {/* Home Team */}
                    <div className="col-span-3 flex flex-col items-center text-center space-y-2">
                      <div className="relative">
                        <img
                          src={match.homeTeam.logoUrl}
                          alt={match.homeTeam.name}
                          className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl object-cover p-1 bg-zinc-100 dark:bg-zinc-800 border border-[#E6E6E1] dark:border-zinc-700"
                        />
                        <button
                          type="button"
                          onClick={() => handleToggleFavoriteTeam(match, 'home')}
                          aria-label={`Favorite ${match.homeTeam.name}`}
                          className={`absolute -top-1.5 -end-1.5 w-6 h-6 rounded-full flex items-center justify-center transition-colors cursor-pointer shadow-xs ${
                            homeFav
                              ? 'bg-amber-400 text-black'
                              : 'bg-white dark:bg-zinc-800 text-zinc-400 border border-[#E6E6E1] dark:border-zinc-700'
                          }`}
                        >
                          <Star className={`w-3 h-3 ${homeFav ? 'fill-current' : ''}`} />
                        </button>
                      </div>
                      <span className="text-xs sm:text-sm font-bold text-[#111110] dark:text-zinc-100 line-clamp-1">
                        {match.homeTeam.name}
                      </span>
                      {match.homeTeam.country && (
                        <span className="text-[10px] text-zinc-400 uppercase tracking-wider">
                          {match.homeTeam.country}
                        </span>
                      )}
                    </div>

                    {/* Center Score / Versus */}
                    <div className="col-span-1 flex flex-col items-center justify-center text-center space-y-1">
                      {isUpcoming ? (
                        <div className="text-xs font-mono font-bold text-zinc-400 uppercase tracking-widest">
                          VS
                        </div>
                      ) : hideScore ? (
                        <button
                          type="button"
                          onClick={() =>
                            setRevealedScores((prev) => new Set(prev).add(match.id))
                          }
                          className="px-2.5 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-[10px] font-bold text-zinc-600 dark:text-zinc-300 flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3 h-3" />
                          <span>Reveal</span>
                        </button>
                      ) : (
                        <div className="font-mono text-2xl sm:text-3xl font-black text-[#111110] dark:text-white tracking-wider flex items-center justify-center gap-1.5">
                          <span>{match.score.home}</span>
                          <span className="text-zinc-400 font-light">-</span>
                          <span>{match.score.away}</span>
                          {spoilerProtection && (
                            <button
                              type="button"
                              onClick={() =>
                                setRevealedScores((prev) => {
                                  const next = new Set(prev);
                                  next.delete(match.id);
                                  return next;
                                })
                              }
                              aria-label="Hide score"
                              className="ms-1 text-zinc-400 hover:text-zinc-600 cursor-pointer"
                            >
                              <EyeOff className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                      <span className="text-[10px] text-zinc-400 truncate max-w-full">
                        {match.venue.split(',')[0]}
                      </span>
                    </div>

                    {/* Away Team */}
                    <div className="col-span-3 flex flex-col items-center text-center space-y-2">
                      <div className="relative">
                        <img
                          src={match.awayTeam.logoUrl}
                          alt={match.awayTeam.name}
                          className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl object-cover p-1 bg-zinc-100 dark:bg-zinc-800 border border-[#E6E6E1] dark:border-zinc-700"
                        />
                        <button
                          type="button"
                          onClick={() => handleToggleFavoriteTeam(match, 'away')}
                          aria-label={`Favorite ${match.awayTeam.name}`}
                          className={`absolute -top-1.5 -end-1.5 w-6 h-6 rounded-full flex items-center justify-center transition-colors cursor-pointer shadow-xs ${
                            awayFav
                              ? 'bg-amber-400 text-black'
                              : 'bg-white dark:bg-zinc-800 text-zinc-400 border border-[#E6E6E1] dark:border-zinc-700'
                          }`}
                        >
                          <Star className={`w-3 h-3 ${awayFav ? 'fill-current' : ''}`} />
                        </button>
                      </div>
                      <span className="text-xs sm:text-sm font-bold text-[#111110] dark:text-zinc-100 line-clamp-1">
                        {match.awayTeam.name}
                      </span>
                      {match.awayTeam.country && (
                        <span className="text-[10px] text-zinc-400 uppercase tracking-wider">
                          {match.awayTeam.country}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Period Breakdown if applicable */}
                  {!hideScore && match.score.periodScores && match.score.periodScores.length > 0 && (
                    <div className="grid grid-cols-4 gap-1 p-2 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-[#E6E6E1] dark:border-zinc-800 text-[10px] font-mono-num text-center">
                      {match.score.periodScores.map((p) => (
                        <div key={p.period} className="space-y-0.5">
                          <span className="text-zinc-400 font-bold block">{p.period}</span>
                          <span className="text-zinc-700 dark:text-zinc-300 font-bold">
                            {p.home}:{p.away}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Recent Timeline Events */}
                  {!hideScore && match.events.length > 0 && (
                    <div className="pt-2 border-t border-[#E6E6E1] dark:border-zinc-800/80 space-y-1">
                      {match.events.slice(-2).map((ev) => (
                        <div key={ev.id} className="flex items-center gap-2 text-[11px] text-zinc-600 dark:text-zinc-300">
                          <span className="font-mono-num font-bold text-[#E5484D] w-6 shrink-0">
                            {ev.minute}'
                          </span>
                          <span className="truncate flex-1">
                            <strong>{ev.player}</strong> {ev.detail ? `(${ev.detail})` : ''}
                          </span>
                          <span className="text-[10px] text-zinc-400 uppercase font-bold shrink-0">
                            {ev.type.replace('_', ' ')}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Actions Row (Watch Live ONLY when authorized stream exists + Stats/Details) */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                    {hasStream ? (
                      <button
                        type="button"
                        onClick={() => handleOpenStream(match)}
                        className="flex-1 min-w-[140px] min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#E5484D] text-white text-xs font-bold hover:bg-[#D13A3F] transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Watch Live</span>
                      </button>
                    ) : (
                      <div className="flex-1 min-w-[160px] flex items-center gap-1.5 text-[11px] text-zinc-400 bg-zinc-50 dark:bg-zinc-900/60 px-3 py-2 rounded-xl border border-[#E6E6E1] dark:border-zinc-800">
                        <ShieldCheck className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                        <span className="truncate">
                          {match.authorizedStream?.broadcasterName || 'Live scores & stats only'}
                        </span>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => setExpandedMatchId(isExpanded ? null : match.id)}
                      className="min-h-[38px] px-3 py-2 rounded-xl border border-[#E6E6E1] dark:border-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800/60 transition-colors flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <span>Stats & Details</span>
                      <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
                    </button>
                  </div>

                  {/* Expandable Match Details & Statistics */}
                  {isExpanded && (
                    <div className="pt-4 border-t border-[#E6E6E1] dark:border-zinc-800 space-y-4 animate-fade-in">
                      <div className="space-y-3 bg-zinc-50 dark:bg-zinc-900/40 p-3.5 rounded-xl border border-[#E6E6E1] dark:border-zinc-800">
                        <h4 className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                          Match Statistics
                        </h4>

                        <div className="space-y-1">
                          <div className="flex justify-between text-xs font-mono font-semibold">
                            <span>{match.statistics.possessionHome}%</span>
                            <span className="text-[10px] text-zinc-400 uppercase">Possession</span>
                            <span>{match.statistics.possessionAway}%</span>
                          </div>
                          <div className="h-2 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden flex">
                            <div
                              className="bg-[#E5484D] h-full transition-all"
                              style={{ width: `${match.statistics.possessionHome}%` }}
                            />
                            <div
                              className="bg-blue-600 h-full transition-all"
                              style={{ width: `${match.statistics.possessionAway}%` }}
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-center font-mono text-xs">
                          <div className="p-2 rounded-lg bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800">
                            <span className="text-zinc-400 text-[10px] block">Shots on Target</span>
                            <strong className="text-[#111110] dark:text-white">
                              {match.statistics.shotsOnTargetHome} - {match.statistics.shotsOnTargetAway}
                            </strong>
                          </div>
                          <div className="p-2 rounded-lg bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800">
                            <span className="text-zinc-400 text-[10px] block">Corners</span>
                            <strong className="text-[#111110] dark:text-white">
                              {match.statistics.cornersHome} - {match.statistics.cornersAway}
                            </strong>
                          </div>
                          <div className="p-2 rounded-lg bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800">
                            <span className="text-zinc-400 text-[10px] block">Fouls</span>
                            <strong className="text-[#111110] dark:text-white">
                              {match.statistics.foulsHome} - {match.statistics.foulsAway}
                            </strong>
                          </div>
                          <div className="p-2 rounded-lg bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800">
                            <span className="text-zinc-400 text-[10px] block">Yellow Cards</span>
                            <strong className="text-[#111110] dark:text-white">
                              {match.statistics.yellowCardsHome} - {match.statistics.yellowCardsAway}
                            </strong>
                          </div>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <h4 className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                          Timeline Events
                        </h4>
                        {match.events.length === 0 ? (
                          <p className="text-xs text-zinc-500 italic">No major events recorded yet.</p>
                        ) : (
                          <div className="space-y-1.5 divide-y divide-[#E6E6E1] dark:divide-zinc-800">
                            {match.events.map((ev) => (
                              <div key={ev.id} className="pt-1.5 flex items-center justify-between gap-2 text-xs">
                                <div className="flex items-center gap-2">
                                  <span className="px-1.5 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 font-mono font-bold text-[10px] text-[#E5484D]">
                                    {ev.minute}'
                                  </span>
                                  <span className="font-semibold text-[#111110] dark:text-zinc-100">
                                    {ev.player}
                                  </span>
                                  {ev.detail && (
                                    <span className="text-zinc-400 text-[11px]">
                                      ({ev.detail})
                                    </span>
                                  )}
                                </div>
                                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                                  {ev.type.replace('_', ' ')}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-[#E6E6E1] dark:border-zinc-800 flex items-start gap-2 text-[11px] text-zinc-500">
                        <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <div className="space-y-0.5">
                          <p className="font-semibold text-zinc-700 dark:text-zinc-300">
                            Broadcast & Regional Rights Notice
                          </p>
                          <p>
                            {match.authorizedStream?.licenseNotice ||
                              'Official match info and scores only. Live video streaming is disabled unless licensed by rights holders.'}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Authorized Live Video Stream & Diagnostics Modal */}
      {liveActiveStreamMatch && (
        <LiveStreamModal
          match={liveActiveStreamMatch}
          spoilerProtection={spoilerProtection}
          onClose={() => setActiveStreamMatch(null)}
        />
      )}
    </div>
  );
}

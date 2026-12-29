import { useCallback, useEffect, useRef, useState } from 'react';
import { MobileBottomNav, Navbar, type AppView } from './components/Navbar.tsx';
import { HomeView } from './components/HomeView.tsx';
import { LiveRoomsView } from './components/LiveRoomsView.tsx';
import { AuctionRoomView } from './components/AuctionRoomView.tsx';
import { CreateRoomModal, type CreateRoomPayload } from './components/CreateRoomModal.tsx';
import { WelcomeNameModal } from './components/WelcomeNameModal.tsx';
import { CricketGridView } from './components/CricketGridView.tsx';
import { OddOneOutView } from './components/OddOneOutView.tsx';
import { useTheme } from './theme/ThemeProvider.tsx';
import { evaluateTeamSquad } from './utils/squadEvaluator.ts';
import { playSoundboardSting, setStadiumAmbience } from './utils/sound.ts';
import type {
  AuctionFormat,
  AuctionReaction,
  ClientToServerMessage,
  PublicRoomSummary,
  RoomState,
  SavedAuctionRecord,
  ServerToClientMessage,
  SoundboardEvent,
  TeamCode,
} from './shared/types.ts';

const SESSION_KEY = 'crickauction_session_id_v1';
const NAME_KEY = 'crickauction_display_name_v1';
const HISTORY_KEY = 'crickauction_history_v1';

function getOrCreateSessionId(): string {
  try {
    const existing = localStorage.getItem(SESSION_KEY);
    if (existing) return existing;
    const created = `s_${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
    localStorage.setItem(SESSION_KEY, created);
    return created;
  } catch {
    return `s_${Math.random().toString(36).slice(2)}`;
  }
}

function loadHistory(): SavedAuctionRecord[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (raw) return JSON.parse(raw) as SavedAuctionRecord[];
  } catch {
    // ignore
  }
  return [];
}

export default function App() {
  const { syncTeamAccent } = useTheme();
  const [sessionId] = useState<string>(() => getOrCreateSessionId());
  const [hasSavedName, setHasSavedName] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(NAME_KEY);
      return Boolean(saved && saved.trim().length > 0);
    } catch {
      return false;
    }
  });
  const [displayName, setDisplayName] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(NAME_KEY)?.trim();
      return saved || '';
    } catch {
      return '';
    }
  });
  const [nameModalOpen, setNameModalOpen] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(NAME_KEY);
      return !(saved && saved.trim().length > 0);
    } catch {
      return true;
    }
  });

  const [activeView, setActiveView] = useState<AppView>('home');
  const [publicRooms, setPublicRooms] = useState<PublicRoomSummary[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(false);

  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [roomState, setRoomState] = useState<RoomState | null>(null);
  const [wsConnected, setWsConnected] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [createInitialFormat, setCreateInitialFormat] = useState<AuctionFormat>('EXPRESS');
  const [toast, setToast] = useState<{ text: string; tone: 'info' | 'error' } | null>(null);
  const [reactions, setReactions] = useState<AuctionReaction[]>([]);
  const [activeSoundboard, setActiveSoundboard] = useState<SoundboardEvent | null>(null);
  const [history, setHistory] = useState<SavedAuctionRecord[]>(loadHistory);
  const savedRoomIdsRef = useRef<Set<string>>(new Set());

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const activeRoomIdRef = useRef<string | null>(null);
  activeRoomIdRef.current = activeRoomId;

  const showToast = useCallback((text: string, tone: 'info' | 'error' = 'info') => {
    setToast({ text, tone });
    window.setTimeout(() => {
      setToast((curr) => (curr?.text === text ? null : curr));
    }, 3200);
  }, []);

  const fetchPublicRooms = useCallback(async () => {
    setLoadingRooms(true);
    try {
      const res = await fetch('/api/rooms');
      if (res.ok) {
        const data = (await res.json()) as { rooms: PublicRoomSummary[] };
        setPublicRooms(data.rooms || []);
      }
    } catch {
      // ignore transient network errors
    } finally {
      setLoadingRooms(false);
    }
  }, []);

  useEffect(() => {
    fetchPublicRooms();
    const interval = window.setInterval(fetchPublicRooms, 10000);
    return () => window.clearInterval(interval);
  }, [fetchPublicRooms]);

  // Automatically sync site accent with the user's claimed franchise inside an auction room
  const myRoomTeamCode = roomState?.teams.find((t) => t.sessionId === sessionId)?.teamCode;
  useEffect(() => {
    if (myRoomTeamCode) {
      syncTeamAccent(myRoomTeamCode);
    }
  }, [myRoomTeamCode, syncTeamAccent]);

  // Save completed auction record once per room
  useEffect(() => {
    if (!roomState || roomState.phase !== 'COMPLETED') return;
    if (savedRoomIdsRef.current.has(roomState.roomId)) return;
    const myTeam = roomState.teams.find((t) => t.sessionId === sessionId);
    if (!myTeam) return;

    savedRoomIdsRef.current.add(roomState.roomId);
    const ranked = roomState.teams
      .map((t) => ({ team: t, ev: evaluateTeamSquad(t, roomState.settings.enforceMin18Rule) }))
      .sort((a, b) => {
        if (a.ev.disqualified !== b.ev.disqualified) {
          return a.ev.disqualified ? 1 : -1;
        }
        return b.ev.overallScore - a.ev.overallScore || b.team.purseLakhs - a.team.purseLakhs;
      });
    const myRankIdx = ranked.findIndex((r) => r.team.teamCode === myTeam.teamCode);
    const myEval = ranked[myRankIdx]?.ev;
    if (!myEval) return;

    const myBadges = (roomState.badges ?? [])
      .filter((b) => b.teamCode === myTeam.teamCode)
      .map((b) => b.title);
    const myTradesCount = roomState.trades.filter(
      (t) => t.status === 'ACCEPTED' && (t.fromTeam === myTeam.teamCode || t.toTeam === myTeam.teamCode)
    ).length;
    const myRtmsUsed = myTeam.players.filter((p) => p.viaRtm).length;
    const mySteal = [...myTeam.players]
      .filter((p) => !p.isRetained && p.priceLakhs > 0)
      .sort((a, b) => b.rating / (b.priceLakhs + 100) - a.rating / (a.priceLakhs + 100))[0];

    const record: SavedAuctionRecord = {
      id: `${roomState.roomId}-${Date.now()}`,
      roomName: roomState.roomName,
      format: roomState.settings.format,
      userTeamCode: myTeam.teamCode,
      userScore: myEval.overallScore,
      userRank: myRankIdx + 1,
      totalTeams: roomState.teams.length,
      playersBought: myTeam.players.length,
      purseLeftLakhs: myTeam.purseLakhs,
      topBuyName: myEval.topBuy?.name ?? '—',
      topBuyPriceLakhs: myEval.topBuy?.priceLakhs ?? 0,
      completedAt: Date.now(),
      badges: myBadges,
      tradesCompleted: myTradesCount,
      rtmsUsed: myRtmsUsed,
      biggestStealName: mySteal?.name,
    };

    setHistory((prev) => {
      const next = [record, ...prev].slice(0, 15);
      try {
        localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, [roomState, sessionId]);

  const sendWs = useCallback((msg: ClientToServerMessage) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(msg));
    }
  }, []);

  const connectAndJoin = useCallback(
    (roomId: string, nameOverride?: string) => {
      if (reconnectTimerRef.current) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }

      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.close();
        wsRef.current = null;
      }

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const socket = new WebSocket(`${protocol}//${window.location.host}/ws`);
      wsRef.current = socket;

      const userName = (nameOverride || displayName || 'Skipper').trim();

      socket.onopen = () => {
        setWsConnected(true);
        socket.send(
          JSON.stringify({
            type: 'room:join',
            roomId,
            sessionId,
            displayName: userName,
          } satisfies ClientToServerMessage)
        );
      };

      socket.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string) as ServerToClientMessage;
          if (msg.type === 'room:state' && msg.state) {
            setRoomState(msg.state);
          } else if (msg.type === 'room:bid_update') {
            setRoomState((prev) => {
              if (!prev) return prev;
              const nextLog =
                msg.bidEntry && !prev.bidLog.some((b) => b.id === msg.bidEntry!.id)
                  ? [msg.bidEntry, ...prev.bidLog].slice(0, 60)
                  : prev.bidLog;
              return {
                ...prev,
                currentBidLakhs: msg.currentBidLakhs ?? prev.currentBidLakhs,
                currentBidderTeam: msg.currentBidderTeam ?? prev.currentBidderTeam,
                timerEndsAt: msg.timerEndsAt ?? prev.timerEndsAt,
                timerRemainingSec: msg.timerRemainingSec ?? prev.timerRemainingSec,
                bidWar: msg.bidWar !== undefined ? msg.bidWar : prev.bidWar,
                bidLog: nextLog,
              };
            });
          } else if (msg.type === 'room:timer_tick') {
            setRoomState((prev) => {
              if (!prev) return prev;
              const nextSec = msg.timerRemainingSec ?? prev.timerRemainingSec;
              return {
                ...prev,
                timerRemainingSec: nextSec,
                timerEndsAt: msg.timerEndsAt ?? prev.timerEndsAt,
                sealedBid:
                  prev.phase === 'SEALED_BID' && prev.sealedBid && !prev.sealedBid.revealed
                    ? { ...prev.sealedBid, remainingSec: nextSec }
                    : prev.sealedBid,
                tradeWindowRemainingSec:
                  prev.phase === 'TRADE_WINDOW' ? nextSec : prev.tradeWindowRemainingSec,
              };
            });
          } else if (msg.type === 'room:chat' && msg.chatMessage) {
            setRoomState((prev) => {
              if (!prev) return prev;
              if (prev.chat.some((c) => c.id === msg.chatMessage!.id)) return prev;
              return { ...prev, chat: [...prev.chat, msg.chatMessage!].slice(-80) };
            });
          } else if (msg.type === 'room:reaction' && msg.reaction) {
            const incoming = msg.reaction;
            setReactions((prev) => [...prev.slice(-6), incoming]);
            window.setTimeout(() => {
              setReactions((curr) => curr.filter((r) => r.id !== incoming.id));
            }, 3200);
          } else if (msg.type === 'room:soundboard' && msg.soundboard) {
            const evt = msg.soundboard;
            playSoundboardSting(evt.soundId);
            setActiveSoundboard(evt);
            window.setTimeout(() => {
              setActiveSoundboard((curr) => (curr?.id === evt.id ? null : curr));
            }, 3000);
          } else if (msg.type === 'room:error' && msg.error) {
            showToast(msg.error, 'error');
            if (msg.error.includes('not found')) {
              setActiveRoomId(null);
              setRoomState(null);
              setActiveView('rooms');
            }
          }
        } catch {
          // ignore malformed frames
        }
      };

      socket.onclose = () => {
        setWsConnected(false);
        if (activeRoomIdRef.current === roomId) {
          reconnectTimerRef.current = window.setTimeout(() => {
            if (activeRoomIdRef.current === roomId) {
              connectAndJoin(roomId, userName);
            }
          }, 1800);
        }
      };
    },
    [displayName, sessionId, showToast]
  );

  // Clean up WebSocket and ambience on unmount
  useEffect(() => {
    return () => {
      setStadiumAmbience(false);
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.close();
      }
    };
  }, []);

  const handleJoinRoom = useCallback(
    (code: string, nameOverride?: string) => {
      const cleaned = code.trim().toUpperCase();
      if (!cleaned) return;
      setActiveRoomId(cleaned);
      setActiveView('auction');
      connectAndJoin(cleaned, nameOverride);
    },
    [connectAndJoin]
  );

  const handleCreateRoom = useCallback(
    async (payload: CreateRoomPayload) => {
      setDisplayName(payload.displayName);
      setHasSavedName(true);
      try {
        localStorage.setItem(NAME_KEY, payload.displayName);
      } catch {
        // ignore
      }

      const res = await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          hostSessionId: sessionId,
        }),
      });
      if (!res.ok) {
        throw new Error('Could not create auction room.');
      }
      const data = (await res.json()) as { roomId: string; state: RoomState };
      setCreateOpen(false);
      setRoomState(data.state);
      handleJoinRoom(data.roomId, payload.displayName);
      fetchPublicRooms();
    },
    [fetchPublicRooms, handleJoinRoom, sessionId]
  );

  const handleQuickPlaySolo = useCallback(
    async (format: AuctionFormat) => {
      const teams: TeamCode[] = ['RCB', 'CSK', 'MI', 'KKR', 'SRH', 'RR'];
      const chosen = teams[Math.floor(Math.random() * teams.length)];
      await handleCreateRoom({
        roomName: `Solo ${format} Auction`,
        format,
        teamCount: 10,
        timerSeconds: 10,
        isPublic: false,
        aiSpeed: 'FAST',
        teamCode: chosen,
        displayName,
        autoStart: true,
        enableRetentions: false,
        enableRtm: format !== 'LEGENDS' && format !== 'WPL',
        includeAiPlayers: true,
        enforceMin18Rule: format === 'MEGA',
        customPlayers: [],
      });
    },
    [displayName, handleCreateRoom]
  );

  const handleLeaveRoom = useCallback(() => {
    setStadiumAmbience(false);
    setReactions([]);
    if (reconnectTimerRef.current) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (wsRef.current) {
      wsRef.current.onclose = null;
      wsRef.current.close();
      wsRef.current = null;
    }
    setActiveRoomId(null);
    setRoomState(null);
    setWsConnected(false);
    setActiveView('home');
    fetchPublicRooms();
  }, [fetchPublicRooms]);

  const handleOpenCreate = useCallback((format?: AuctionFormat) => {
    setCreateInitialFormat(format ?? 'EXPRESS');
    setCreateOpen(true);
  }, []);

  const handleSaveManagerName = useCallback(
    (name: string) => {
      const cleaned = name.trim().slice(0, 24);
      if (!cleaned) return;
      setDisplayName(cleaned);
      setHasSavedName(true);
      setNameModalOpen(false);
      try {
        localStorage.setItem(NAME_KEY, cleaned);
      } catch {
        // ignore
      }
      showToast(`Welcome, ${cleaned}! Your manager name is saved.`);
    },
    [showToast]
  );

  const hideMobileNav = activeView === 'auction' && Boolean(roomState);

  return (
    <div className="min-h-screen bg-canvas text-ink transition-colors duration-200">
      <Navbar
        activeView={activeView}
        inActiveRoom={Boolean(roomState)}
        activeRoomId={roomState?.roomId}
        onLeaveRoom={handleLeaveRoom}
        managerName={displayName}
        onEditManagerName={() => setNameModalOpen(true)}
        onNavigate={(view) => {
          setActiveView(view);
          if (view === 'rooms') fetchPublicRooms();
        }}
        onOpenCreate={() => handleOpenCreate('EXPRESS')}
      />

      {activeView === 'home' && (
        <HomeView
          publicRooms={publicRooms}
          history={history}
          managerName={displayName}
          onEditManagerName={() => setNameModalOpen(true)}
          onQuickPlaySolo={handleQuickPlaySolo}
          onOpenCreate={handleOpenCreate}
          onJoinRoomCode={(code) => handleJoinRoom(code)}
          onNavigate={setActiveView}
        />
      )}

      {activeView === 'rooms' && (
        <LiveRoomsView
          rooms={publicRooms}
          loading={loadingRooms}
          onRefresh={fetchPublicRooms}
          onJoinRoom={(code) => handleJoinRoom(code)}
          onOpenCreate={() => handleOpenCreate('EXPRESS')}
        />
      )}

      {activeView === 'auction' && roomState && (
        <AuctionRoomView
          room={roomState}
          sessionId={sessionId}
          connected={wsConnected}
          reactions={reactions}
          onClaimTeam={(teamCode) => sendWs({ type: 'room:claim_team', teamCode })}
          onReleaseTeam={() => sendWs({ type: 'room:release_team' })}
          onToggleRetentions={(enabled) => sendWs({ type: 'room:toggle_retentions', enabled })}
          onToggleAiPlayers={(enabled) => sendWs({ type: 'room:toggle_ai_players', enabled })}
          onToggleMin18Rule={(enabled) => sendWs({ type: 'room:toggle_min18_rule', enabled })}
          onAddCustomPlayer={(customPlayer) =>
            sendWs({ type: 'room:add_custom_player', customPlayer })
          }
          onStartAuction={() => sendWs({ type: 'auction:start' })}
          onBid={(customAmountLakhs) => sendWs({ type: 'auction:bid', customAmountLakhs })}
          onRtmDecision={(useRtm) => sendWs({ type: 'auction:rtm_decision', useRtm })}
          onPause={() => sendWs({ type: 'auction:pause' })}
          onResume={() => sendWs({ type: 'auction:resume' })}
          onSkip={() => sendWs({ type: 'auction:skip' })}
          onStartAccelerated={(nominatedUnsoldIds) =>
            sendWs({ type: 'auction:start_accelerated', nominatedUnsoldIds })
          }
          onStartSealedBid={() => sendWs({ type: 'auction:start_sealed_bid' })}
          onSubmitSealedBid={(amountLakhs) =>
            sendWs({ type: 'auction:submit_sealed_bid', amountLakhs })
          }
          onCloseTradeWindow={() => sendWs({ type: 'auction:close_trade_window' })}
          onSetVibe={(auctioneerMode) => sendWs({ type: 'auction:set_vibe', auctioneerMode })}
          onEndAuction={() => sendWs({ type: 'auction:end' })}
          onProposeTrade={(payload) =>
            sendWs({
              type: 'trade:propose',
              toTeam: payload.toTeam,
              offerPlayerId: payload.offerPlayerId,
              requestPlayerId: payload.requestPlayerId,
              cashFromSenderLakhs: payload.cashFromSenderLakhs,
            })
          }
          onRespondTrade={(tradeId, accept) => sendWs({ type: 'trade:respond', tradeId, accept })}
          onSendChat={(text) => sendWs({ type: 'chat:send', text })}
          onSendReaction={(emoji, label) => sendWs({ type: 'reaction:send', emoji, label })}
          activeSoundboard={activeSoundboard}
          onSendSoundboard={(soundId) => sendWs({ type: 'soundboard:send', soundId })}
          onToggleRetentionPick={(teamCode, playerId) =>
            sendWs({ type: 'room:toggle_retention_pick', teamCode, playerId })
          }
          onLockRetentions={() => sendWs({ type: 'auction:lock_retentions' })}
          onUndoLastLot={() => sendWs({ type: 'auction:undo_last_lot' })}
          onLeaveRoom={handleLeaveRoom}
          onPlayAgain={() => handleOpenCreate(roomState.settings.format)}
        />
      )}

      {activeView === 'auction' && !roomState && (
        <div className="mx-auto max-w-md px-6 py-24 text-center">
          <p className="text-sm font-medium text-muted">Connecting to room {activeRoomId}...</p>
          <button
            type="button"
            onClick={handleLeaveRoom}
            className="cursor-pointer mt-5 rounded-lg border border-line bg-surface px-4 py-2 text-xs font-semibold text-ink hover:bg-subtle"
          >
            Cancel
          </button>
        </div>
      )}

      {activeView === 'grid' && <CricketGridView />}

      {activeView === 'oddoneout' && (
        <OddOneOutView sessionId={sessionId} displayName={displayName} />
      )}

      <CreateRoomModal
        open={createOpen}
        initialFormat={createInitialFormat}
        initialDisplayName={displayName}
        onClose={() => setCreateOpen(false)}
        onCreate={handleCreateRoom}
      />

      <WelcomeNameModal
        open={nameModalOpen}
        initialName={displayName}
        canClose={hasSavedName}
        onSave={handleSaveManagerName}
        onClose={() => setNameModalOpen(false)}
      />

      {!hideMobileNav && (
        <footer className="mx-auto max-w-[1280px] border-t border-line px-4 pt-5 pb-24 text-center text-xs text-muted sm:px-8 md:pb-8">
          BidCamp · Created by{' '}
          <span className="font-semibold text-ink">Subba Kishan Addagalla</span>
        </footer>
      )}

      {!hideMobileNav && (
        <MobileBottomNav
          activeView={activeView}
          inActiveRoom={Boolean(roomState)}
          onNavigate={(view) => {
            setActiveView(view);
            if (view === 'rooms') fetchPublicRooms();
          }}
        />
      )}

      {toast && (
        <div
          role="status"
          className={`fixed left-4 right-4 z-50 rounded-xl border px-4 py-3 text-center text-sm font-medium shadow-lg sm:bottom-5 sm:left-auto sm:right-5 sm:text-left ${
            hideMobileNav ? 'bottom-36' : 'bottom-20'
          } ${
            toast.tone === 'error'
              ? 'border-crimson/35 bg-crimson-soft text-crimson-strong'
              : 'border-accent/25 bg-stage text-white'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}

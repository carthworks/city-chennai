import { useCallback, useEffect, useRef, useState } from 'react';
import { CATEGORY_META, CHENNAI_LANDMARKS } from '../data/chennaiLayout';
import type { AudioZoneName } from '../audio/chennaiSoundscape';
import { formatSimTime, getTimePhase } from '../utils/time';
import type {
  LandmarkCategory,
  LandmarkDef,
  LiveEntityTelemetry,
  SelectedEntity,
  SimStats,
  TimeMode,
  TimePhase,
} from '../types';

interface HudOverlayProps {
  sceneReady: boolean;
  timeOfDay: number;
  timeMode: TimeMode;
  onSetTimeOfDay: (hour: number) => void;
  onSetTimeMode: (mode: TimeMode) => void;
  isMonsoon: boolean;
  onToggleMonsoon: () => void;
  bloomEnabled: boolean;
  onToggleBloom: () => void;
  tiltShiftEnabled: boolean;
  onToggleTiltShift: () => void;
  globeEnabled: boolean;
  onToggleGlobe: () => void;
  audioEnabled: boolean;
  audioZone: AudioZoneName;
  onToggleAudio: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  exploreMode: boolean;
  onToggleExplore: () => void;
  onResetOverview: () => void;
  compassArrowRef: React.MutableRefObject<HTMLSpanElement | null>;
  onSnapNorth: () => void;
  tourActive: boolean;
  tourPaused: boolean;
  tourIndex: number;
  tourStopCount: number;
  tourCaption: string;
  tourLandmarkName: string;
  onToggleTour: () => void;
  onTourPrev: () => void;
  onTourNext: () => void;
  onTourTogglePause: () => void;
  onStopTour: () => void;
  onCapturePostcard: () => void;
  captureStatus: 'idle' | 'saved';
  liveTelemetry: LiveEntityTelemetry | null;
  selected: SelectedEntity | null;
  onClearSelected: () => void;
  onSelectLandmark: (landmark: LandmarkDef) => void;
  onPlayTempleBell: () => void;
  followedEntityId: string | null;
  onFollowEntity: (entityId: string) => void;
  onStopFollow: () => void;
  activeCategory: LandmarkCategory | null;
  onToggleCategory: (cat: LandmarkCategory) => void;
  stats: SimStats;
  pinRefs: React.MutableRefObject<Record<number, HTMLButtonElement | null>>;
}

const WELCOME_SEEN_KEY = 'singara_chennai_welcome_seen';
const WELCOME_AUTO_MS = 6000;
const WELCOME_EXIT_MS = 260;

function shouldShowWelcomeOnLoad(): boolean {
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('welcome') === '1') return true;
    return window.localStorage.getItem(WELCOME_SEEN_KEY) !== '1';
  } catch {
    return true;
  }
}

function markWelcomeSeen(): void {
  try {
    window.localStorage.setItem(WELCOME_SEEN_KEY, '1');
  } catch {
    /* ignore storage failures */
  }
}

const TIME_PRESETS = [
  { label: 'Dawn', hour: 6.0 },
  { label: 'Day', hour: 10.5 },
  { label: 'Golden', hour: 17.75 },
  { label: 'Dusk', hour: 18.75 },
  { label: 'Night', hour: 21.5 },
];

function getPhaseIcon(phase: TimePhase): string {
  if (phase === 'Night') return '☾';
  if (phase === 'Dawn' || phase === 'Golden Hour' || phase === 'Dusk') return '◐';
  return '☀';
}

export function HudOverlay({
  sceneReady,
  timeOfDay,
  timeMode,
  onSetTimeOfDay,
  onSetTimeMode,
  isMonsoon,
  onToggleMonsoon,
  bloomEnabled,
  onToggleBloom,
  tiltShiftEnabled,
  onToggleTiltShift,
  globeEnabled,
  onToggleGlobe,
  audioEnabled,
  audioZone,
  onToggleAudio,
  onZoomIn,
  onZoomOut,
  exploreMode,
  onToggleExplore,
  onResetOverview,
  compassArrowRef,
  onSnapNorth,
  tourActive,
  tourPaused,
  tourIndex,
  tourStopCount,
  tourCaption,
  tourLandmarkName,
  onToggleTour,
  onTourPrev,
  onTourNext,
  onTourTogglePause,
  onStopTour,
  onCapturePostcard,
  captureStatus,
  liveTelemetry,
  selected,
  onClearSelected,
  onSelectLandmark,
  onPlayTempleBell,
  followedEntityId,
  onFollowEntity,
  onStopFollow,
  activeCategory,
  onToggleCategory,
  stats,
  pinRefs,
}: HudOverlayProps) {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [atmosphereOpen, setAtmosphereOpen] = useState(false);
  const [welcomeToastOpen, setWelcomeToastOpen] = useState(shouldShowWelcomeOnLoad);
  const [welcomeToastPaused, setWelcomeToastPaused] = useState(false);
  const [welcomeToastExiting, setWelcomeToastExiting] = useState(false);
  const [howToOpen, setHowToOpen] = useState(false);
  const [howToPulse, setHowToPulse] = useState(false);

  const remainingMsRef = useRef(WELCOME_AUTO_MS);
  const timerStartRef = useRef<number | null>(null);
  const autoTimerRef = useRef<number | null>(null);
  const exitTimerRef = useRef<number | null>(null);
  const pulseTimerRef = useRef<number | null>(null);

  const dismissToast = useCallback(
    (triggerPulse: boolean) => {
      markWelcomeSeen();
      if (!welcomeToastOpen || welcomeToastExiting) return;
      if (autoTimerRef.current) {
        window.clearTimeout(autoTimerRef.current);
        autoTimerRef.current = null;
      }
      setWelcomeToastExiting(true);
      if (exitTimerRef.current) window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = window.setTimeout(() => {
        setWelcomeToastOpen(false);
        setWelcomeToastExiting(false);
        if (triggerPulse) {
          setHowToPulse(true);
          if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
          pulseTimerRef.current = window.setTimeout(() => {
            setHowToPulse(false);
          }, 1400);
        }
      }, WELCOME_EXIT_MS);
    },
    [welcomeToastOpen, welcomeToastExiting]
  );

  const openHowTo = useCallback(() => {
    markWelcomeSeen();
    if (autoTimerRef.current) {
      window.clearTimeout(autoTimerRef.current);
      autoTimerRef.current = null;
    }
    if (exitTimerRef.current) window.clearTimeout(exitTimerRef.current);
    setWelcomeToastOpen(false);
    setWelcomeToastExiting(false);
    setWelcomeToastPaused(false);
    setDropdownOpen(false);
    setAtmosphereOpen(false);
    setHowToPulse(false);
    setHowToOpen(true);
  }, []);

  const toastTimerPaused = welcomeToastPaused || !sceneReady;

  // Auto-dismiss compact first-visit corner toast using a pauseable single timer
  useEffect(() => {
    if (!welcomeToastOpen || welcomeToastExiting || toastTimerPaused) {
      return;
    }
    timerStartRef.current = performance.now();
    autoTimerRef.current = window.setTimeout(() => {
      autoTimerRef.current = null;
      dismissToast(true);
    }, remainingMsRef.current);

    return () => {
      if (autoTimerRef.current) {
        window.clearTimeout(autoTimerRef.current);
        autoTimerRef.current = null;
      }
      if (timerStartRef.current !== null) {
        remainingMsRef.current = Math.max(
          0,
          remainingMsRef.current - (performance.now() - timerStartRef.current)
        );
        timerStartRef.current = null;
      }
    };
  }, [welcomeToastOpen, welcomeToastExiting, toastTimerPaused, dismissToast]);

  // Close How-To modal or welcome toast on Escape
  useEffect(() => {
    if (!howToOpen && !welcomeToastOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        if (howToOpen) {
          setHowToOpen(false);
        } else if (welcomeToastOpen) {
          dismissToast(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [howToOpen, welcomeToastOpen, dismissToast]);

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      if (autoTimerRef.current) window.clearTimeout(autoTimerRef.current);
      if (exitTimerRef.current) window.clearTimeout(exitTimerRef.current);
      if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
    };
  }, []);

  const simClock = formatSimTime(timeOfDay);
  const phase = getTimePhase(timeOfDay);
  const phaseIcon = getPhaseIcon(phase);
  const categories = Object.keys(CATEGORY_META) as LandmarkCategory[];

  return (
    <>
      {/* Projected 3D -> 2D Landmark Pins */}
      <div className="pins-layer">
        {CHENNAI_LANDMARKS.map((lm) => {
          const isSelected =
            selected?.kind === 'landmark' && selected.landmark.id === lm.id;
          const isDimmed =
            activeCategory !== null && lm.category !== activeCategory;
          return (
            <button
              key={lm.id}
              ref={(el) => {
                pinRefs.current[lm.id] = el;
              }}
              type="button"
              className={`landmark-pin${isSelected ? ' active' : ''}${
                isDimmed ? ' dimmed' : ''
              }`}
              title={`${lm.name} (${lm.neighborhood})`}
              onClick={() => onSelectLandmark(lm)}
            >
              {lm.id}
            </button>
          );
        })}
      </div>

      {/* Main Editorial HUD */}
      <div className="hud-layer">
        <div className="hud-top">
          <div className="brand-block">
            <div className="brand-title">
              <span className="brand-serif">Singara Chennai</span>
              <span className="brand-slash">/</span>
              <span className="brand-city">CITY NON-SLEEPS</span>
            </div>
            <div className="brand-sub">
              Bay of Bengal to Tambaram — an interactive 3D metropolis in motion.
            </div>
            <div className="telemetry-line">
              {simClock} &middot; {phase.toUpperCase()}
              {timeMode === 'live' ? ' · LIVE IST' : ''}
              {isMonsoon ? ' · MONSOON' : ''} &middot;{' '}
              <button
                type="button"
                className="compass-inline-btn"
                onClick={onSnapNorth}
                title="Snap camera to true North"
              >
                <span>N</span>
                <span ref={compassArrowRef} className="compass-arrow">
                  ↑
                </span>
              </button>{' '}
              &middot; {stats.vehicleCount} VEHICLES &middot; {stats.metroCount}{' '}
              METROS &middot; {stats.pedestrianCount} PEOPLE
            </div>
          </div>

          <div className="nav-cluster">
            <div className="nav-pill-group">
              <button
                type="button"
                className={`pill-btn${exploreMode ? ' solid' : ''}`}
                onClick={onToggleExplore}
              >
                {exploreMode ? 'Globe View' : 'Street View'}
              </button>
              <button
                type="button"
                className={`pill-btn${tourActive ? ' solid' : ''}`}
                onClick={onToggleTour}
                title="Cinematic Guided Tour of Chennai"
              >
                {tourActive ? '■ Tour' : '▶ Tour'}
              </button>
              <button
                type="button"
                className="pill-btn"
                onClick={() => {
                  setAtmosphereOpen(false);
                  setDropdownOpen((v) => !v);
                }}
              >
                Places ▾
              </button>
              <button
                type="button"
                className={`pill-btn${howToPulse ? ' howto-pulse' : ''}`}
                onClick={openHowTo}
              >
                How to
              </button>

              {dropdownOpen && (
                <div className="landmarks-dropdown">
                  {CHENNAI_LANDMARKS.map((lm) => (
                    <button
                      key={lm.id}
                      type="button"
                      className="dropdown-item"
                      onClick={() => {
                        setDropdownOpen(false);
                        onSelectLandmark(lm);
                      }}
                    >
                      <span className="dropdown-num">{lm.id}</span>
                      <span className="dropdown-info">
                        <span className="dropdown-name">{lm.name}</span>
                        <span className="dropdown-sub">
                          {lm.neighborhood} &middot;{' '}
                          {CATEGORY_META[lm.category].label}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              className={`monsoon-pill${audioEnabled ? ' active' : ''}`}
              onClick={onToggleAudio}
              title="Toggle Spatial Ambient Soundscape (U)"
            >
              <span>{audioEnabled ? '🔊' : '🔇'}</span>
              <span>{audioEnabled ? audioZone : 'SOUND'}</span>
            </button>

            <button
              type="button"
              className={`monsoon-pill${isMonsoon ? ' active' : ''}`}
              onClick={onToggleMonsoon}
              title="Toggle Chennai Monsoon Rain (M)"
            >
              <span>{isMonsoon ? '🌧' : '☁'}</span>
              <span>{isMonsoon ? 'RAIN' : 'CLEAR'}</span>
            </button>

            <div className="atmosphere-wrap">
              <button
                type="button"
                className="day-night-pill"
                onClick={() => {
                  setDropdownOpen(false);
                  setAtmosphereOpen((v) => !v);
                }}
                title="Atmosphere, Time & Weather (N for Day/Night)"
              >
                <span>{phaseIcon}</span>
                <span>{simClock}</span>
                <span className="pill-caret">▾</span>
              </button>

              {atmosphereOpen && (
                <div className="atmosphere-popover">
                  <div className="atmo-header">
                    <div>
                      <div className="atmo-clock">{simClock}</div>
                      <div className="atmo-phase">
                        {phase}
                        {timeMode === 'live'
                          ? ' · Live IST'
                          : timeMode === 'cycle'
                          ? ' · Auto Cycle'
                          : ''}
                      </div>
                    </div>
                    <div className="atmo-mode-group">
                      <button
                        type="button"
                        className={`atmo-chip${timeMode === 'cycle' ? ' active' : ''}`}
                        onClick={() =>
                          onSetTimeMode(timeMode === 'cycle' ? 'manual' : 'cycle')
                        }
                      >
                        {timeMode === 'cycle' ? '⏸ Cycle' : '▶ Cycle'}
                      </button>
                      <button
                        type="button"
                        className={`atmo-chip${timeMode === 'live' ? ' active' : ''}`}
                        onClick={() =>
                          onSetTimeMode(timeMode === 'live' ? 'manual' : 'live')
                        }
                      >
                        Live IST
                      </button>
                    </div>
                  </div>

                  <div className="atmo-slider-wrap">
                    <input
                      type="range"
                      min={0}
                      max={24}
                      step={0.05}
                      value={timeOfDay}
                      onChange={(e) => onSetTimeOfDay(parseFloat(e.target.value))}
                      className="atmo-slider"
                      aria-label="Time of day"
                    />
                  </div>

                  <div className="atmo-presets">
                    {TIME_PRESETS.map((p) => {
                      const isNear = Math.abs(timeOfDay - p.hour) < 0.35;
                      return (
                        <button
                          key={p.label}
                          type="button"
                          className={`atmo-preset-btn${isNear ? ' active' : ''}`}
                          onClick={() => onSetTimeOfDay(p.hour)}
                        >
                          {p.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="atmo-divider" />

                  <div className="atmo-toggles">
                    <button
                      type="button"
                      className={`atmo-toggle-row${isMonsoon ? ' active' : ''}`}
                      onClick={onToggleMonsoon}
                    >
                      <span>Monsoon Rain</span>
                      <span className="atmo-toggle-state">
                        {isMonsoon ? 'ON · M' : 'OFF · M'}
                      </span>
                    </button>
                    <button
                      type="button"
                      className={`atmo-toggle-row${bloomEnabled ? ' active' : ''}`}
                      onClick={onToggleBloom}
                    >
                      <span>Night Bloom</span>
                      <span className="atmo-toggle-state">
                        {bloomEnabled ? 'ON' : 'OFF'}
                      </span>
                    </button>
                    <button
                      type="button"
                      className={`atmo-toggle-row${tiltShiftEnabled ? ' active' : ''}`}
                      onClick={onToggleTiltShift}
                    >
                      <span>Miniature Tilt-Shift</span>
                      <span className="atmo-toggle-state">
                        {tiltShiftEnabled ? 'ON · T' : 'OFF · T'}
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Floating Selection Inspector */}
        {selected && (
          <div className="inspector-card">
            <div className="inspector-header">
              <span className="inspector-badge">
                {selected.kind === 'landmark'
                  ? CATEGORY_META[selected.landmark.category].label
                  : selected.kind === 'train'
                  ? 'Rail Transit'
                  : selected.kind === 'metro'
                  ? `CMRL ${selected.line}`
                  : selected.kind === 'plane'
                  ? 'Aviation'
                  : selected.vehicleType}
              </span>
              <button
                type="button"
                className="inspector-close"
                onClick={onClearSelected}
                aria-label="Close inspector"
              >
                ×
              </button>
            </div>

            {selected.kind === 'landmark' && (
              <>
                <a
                  className="inspector-landmark-link"
                  href={selected.landmark.googleMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={`Open ${selected.landmark.name} on Google Maps`}
                >
                  <div className="inspector-title">{selected.landmark.name}</div>
                  <div className="inspector-sub">
                    #{selected.landmark.id} &middot;{' '}
                    {selected.landmark.neighborhood}
                  </div>
                  <div className="inspector-desc">
                    {selected.landmark.description}
                  </div>
                  <span className="inspector-maps-cta">
                    📍 Open in Google Maps ↗
                  </span>
                </a>
                <div className="inspector-actions">
                  <button
                    type="button"
                    className="inspector-btn primary"
                    onClick={() => onSelectLandmark(selected.landmark)}
                  >
                    Fly To
                  </button>
                  {selected.landmark.id === 1 && (
                    <button
                      type="button"
                      className="inspector-btn"
                      onClick={onPlayTempleBell}
                      title="Play Kovil Bell Aradhana"
                    >
                      🔔 Aradhana
                    </button>
                  )}
                  <button
                    type="button"
                    className="inspector-btn"
                    onClick={onResetOverview}
                  >
                    Overview
                  </button>
                </div>
              </>
            )}

            {selected.kind === 'vehicle' && (
              <>
                <div className="inspector-title">{selected.label}</div>
                <div className="inspector-sub">
                  {selected.neighborhood} &middot; ~{selected.speedKmh} km/h
                </div>
                <div className="inspector-desc">
                  Navigating Chennai’s real-time road graph using Indian
                  left-hand traffic lanes and intersection spacing.
                </div>
                <div className="inspector-actions">
                  {followedEntityId === selected.entityId ? (
                    <button
                      type="button"
                      className="inspector-btn primary"
                      onClick={onStopFollow}
                    >
                      Stop Follow
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="inspector-btn primary"
                      onClick={() => onFollowEntity(selected.entityId)}
                    >
                      Follow (F)
                    </button>
                  )}
                  <button
                    type="button"
                    className="inspector-btn"
                    onClick={onResetOverview}
                  >
                    Overview
                  </button>
                </div>
              </>
            )}

            {selected.kind === 'train' && (
              <>
                <div className="inspector-title">{selected.label}</div>
                <div className="inspector-sub">{stats.trainStatus}</div>
                <div className="inspector-desc">
                  Suburban express running along the twin Park Town tracks,
                  stopping at Chennai Central Station between tunnel portals.
                </div>
                <div className="inspector-actions">
                  {followedEntityId === selected.entityId ? (
                    <button
                      type="button"
                      className="inspector-btn primary"
                      onClick={onStopFollow}
                    >
                      Stop Follow
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="inspector-btn primary"
                      onClick={() => onFollowEntity(selected.entityId)}
                    >
                      Follow (F)
                    </button>
                  )}
                  <button
                    type="button"
                    className="inspector-btn"
                    onClick={onResetOverview}
                  >
                    Overview
                  </button>
                </div>
              </>
            )}

            {selected.kind === 'metro' && (
              <>
                <div className="inspector-title">{selected.label}</div>
                <div className="inspector-sub">{selected.statusText}</div>
                <div className="inspector-desc">
                  Elevated Chennai Metro (CMRL) 3-car train gliding along the{' '}
                  {selected.line} viaduct above arterial avenues and Kathipara.
                </div>
                <div className="inspector-actions">
                  {followedEntityId === selected.entityId ? (
                    <button
                      type="button"
                      className="inspector-btn primary"
                      onClick={onStopFollow}
                    >
                      Stop Follow
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="inspector-btn primary"
                      onClick={() => onFollowEntity(selected.entityId)}
                    >
                      Follow (F)
                    </button>
                  )}
                  <button
                    type="button"
                    className="inspector-btn"
                    onClick={onResetOverview}
                  >
                    Overview
                  </button>
                </div>
              </>
            )}

            {selected.kind === 'plane' && (
              <>
                <div className="inspector-title">{selected.label}</div>
                <div className="inspector-sub">{stats.planePhase}</div>
                <div className="inspector-desc">
                  Departing Tambaram Airport in the South-West, climbing across
                  Guindy National Park and looping over Marina Beach &amp; Bay
                  of Bengal.
                </div>
                <div className="inspector-actions">
                  {followedEntityId === selected.entityId ? (
                    <button
                      type="button"
                      className="inspector-btn primary"
                      onClick={onStopFollow}
                    >
                      Stop Follow
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="inspector-btn primary"
                      onClick={() => onFollowEntity(selected.entityId)}
                    >
                      Follow (F)
                    </button>
                  )}
                  <button
                    type="button"
                    className="inspector-btn"
                    onClick={onResetOverview}
                  >
                    Overview
                  </button>
                </div>
              </>
            )}
            {selected.kind !== 'landmark' && (() => {
              const fallbackSpeed =
                selected.kind === 'vehicle'
                  ? selected.speedKmh
                  : selected.kind === 'train'
                  ? 58
                  : selected.kind === 'metro'
                  ? 46
                  : 245;
              const speedKmh = liveTelemetry?.speedKmh ?? fallbackSpeed;
              const maxScale = selected.kind === 'plane' ? 300 : 80;
              const pct = Math.min(100, Math.max(4, Math.round((speedKmh / maxScale) * 100)));
              const location =
                liveTelemetry?.location ??
                (selected.kind === 'vehicle' ? selected.neighborhood : 'Chennai Corridor');
              return (
                <div className="ride-telemetry">
                  <div className="ride-speed-row">
                    <span className="ride-speed-val">{speedKmh} KM/H</span>
                    <div className="speed-bar-track">
                      <div className="speed-bar-fill" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                  <div className="ride-location">
                    📍 {location}
                    {liveTelemetry?.detail ? ` · ${liveTelemetry.detail}` : ''}
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        <div className="hud-bottom">
          <div className="legend-card">
            <div className="legend-heading">DISTRICT GUIDE</div>
            {categories.map((cat) => {
              const meta = CATEGORY_META[cat];
              const inactive =
                activeCategory !== null && activeCategory !== cat;
              return (
                <button
                  key={cat}
                  type="button"
                  className={`legend-row${inactive ? ' inactive' : ''}`}
                  onClick={() => onToggleCategory(cat)}
                >
                  <span className="legend-left">
                    <span
                      className="legend-dot"
                      style={{ background: meta.color }}
                    />
                    <span>{meta.label}</span>
                  </span>
                  <span className="legend-count">
                    {String(meta.count).padStart(2, '0')}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="bottom-center">
            {tourActive && (
              <div
                className={`tour-banner${tourPaused ? ' paused' : ''}`}
                aria-label="Chennai Tour Guide"
              >
                <div className="tour-banner-top">
                  <span className="tour-kicker">
                    CHENNAI TOUR · {tourIndex + 1} / {tourStopCount}
                    {tourLandmarkName ? ` · ${tourLandmarkName}` : ''}
                  </span>
                  <div className="tour-banner-controls">
                    <button
                      type="button"
                      className="tour-ctrl-btn"
                      onClick={onTourPrev}
                      aria-label="Previous stop"
                      title="Previous stop"
                    >
                      ‹
                    </button>
                    <button
                      type="button"
                      className="tour-ctrl-btn"
                      onClick={onTourTogglePause}
                      aria-label={tourPaused ? 'Resume tour' : 'Pause tour'}
                      title={tourPaused ? 'Resume tour' : 'Pause tour'}
                    >
                      {tourPaused ? '▶' : '⏸'}
                    </button>
                    <button
                      type="button"
                      className="tour-ctrl-btn"
                      onClick={onTourNext}
                      aria-label="Next stop"
                      title="Next stop"
                    >
                      ›
                    </button>
                    <button
                      type="button"
                      className="tour-ctrl-btn"
                      onClick={onStopTour}
                      aria-label="Exit tour"
                      title="Exit tour"
                    >
                      ×
                    </button>
                  </div>
                </div>
                <div className="tour-caption">{tourCaption}</div>
                <div className="welcome-progress-track">
                  <div key={tourIndex} className="tour-progress-bar" />
                </div>
              </div>
            )}
            <button
              type="button"
              className="explore-main-pill"
              onClick={onToggleExplore}
            >
              <span className="explore-dot" />
              <span>
                {exploreMode ? 'RETURN TO GLOBE' : 'DIVE INTO CHENNAI'}
              </span>
              <span>{exploreMode ? 'v' : '^'}</span>
            </button>
            <div className="controls-hint desktop-only">
              DRAG &middot; ORBIT / WASD &middot; ROAM / CLICK &middot; PLACES
              &amp; CARS / F &middot; RIDE ALONG / G &middot; GLOBE / N &middot;
              DAY-NIGHT / M &middot; RAIN
            </div>
            <div className="controls-hint mobile-only">
              1-FINGER ORBIT &middot; PINCH ZOOM &middot; 2-FINGER PAN &middot;
              TAP PINS &amp; CARS
            </div>
          </div>

          <div className="bottom-spacer" />
        </div>
      </div>

      {/* Right-Side Quick Camera & Globe Toolbar */}
      <div className="quick-toolbar" aria-label="Quick camera controls">
        <button
          type="button"
          className="quick-tool-btn"
          onClick={onZoomIn}
          title="Zoom In"
        >
          +
        </button>
        <button
          type="button"
          className="quick-tool-btn"
          onClick={onZoomOut}
          title="Zoom Out"
        >
          −
        </button>
        <button
          type="button"
          className="quick-tool-btn"
          onClick={onResetOverview}
          title="Reset Overview (R)"
        >
          ↻
        </button>
        <button
          type="button"
          className={`quick-tool-btn${globeEnabled ? ' active' : ''}`}
          onClick={onToggleGlobe}
          title="Toggle Glass Globe (G)"
        >
          🌐
        </button>
        <button
          type="button"
          className={`quick-tool-btn${captureStatus === 'saved' ? ' saved' : ''}`}
          onClick={onCapturePostcard}
          title="Save Singara Chennai Postcard (PNG)"
          aria-label="Save Singara Chennai Postcard"
        >
          {captureStatus === 'saved' ? '✓' : '📷'}
        </button>
      </div>

      {/* Compact First-Visit Corner Toast (Non-Blocking, Non-Blurred) */}
      {welcomeToastOpen && (
        <aside
          className={`welcome-toast${welcomeToastExiting ? ' exiting' : ''}${
            toastTimerPaused ? ' paused' : ''
          }`}
          aria-label="Quick start guide"
          onMouseEnter={() => setWelcomeToastPaused(true)}
          onMouseLeave={() => setWelcomeToastPaused(false)}
          onTouchStart={() => setWelcomeToastPaused(true)}
        >
          <div className="welcome-toast-top">
            <span className="welcome-kicker">SINGARA CHENNAI · 3D</span>
            <button
              type="button"
              className="inspector-close"
              onClick={() => dismissToast(false)}
              aria-label="Dismiss quick tip"
            >
              ×
            </button>
          </div>
          <p className="welcome-toast-text">
            Drag to orbit, tap 15 landmarks or vehicles to ride along (
            <span className="kbd">F</span>).
          </p>
          <div className="welcome-toast-actions">
            <button
              type="button"
              className="welcome-toast-guide-btn"
              onClick={openHowTo}
            >
              Full Guide
            </button>
            <span className="welcome-toast-hint">Reopen anytime in How to</span>
          </div>
          <div className="welcome-progress-track">
            <div className="welcome-toast-progress" />
          </div>
        </aside>
      )}

      {/* On-Demand "How to" Guide Modal */}
      {howToOpen && (
        <div
          className="modal-backdrop"
          onClick={() => setHowToOpen(false)}
        >
          <div
            className="modal-card welcome-card"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="welcome-top-row">
              <span className="welcome-kicker">HOW TO EXPLORE</span>
              <button
                type="button"
                className="inspector-close"
                onClick={() => setHowToOpen(false)}
                aria-label="Close how-to guide"
              >
                ×
              </button>
            </div>

            <h2>Singara Chennai — City Non-Sleeps</h2>
            <p>
              Explore an interactive 3D Glass Globe of Chennai (North ↑), moving
              in real time from Chennai Central &amp; Marina Beach to Kathipara,
              Guindy, TIDEL Park, and Tambaram Airport.
            </p>

            <div className="howto-steps">
              <div className="howto-step">
                <span className="howto-num">1</span>
                <div>
                  <strong>Navigate:</strong> Drag or swipe to orbit, scroll or
                  pinch to zoom, <span className="kbd">WASD</span> to roam,{' '}
                  <span className="kbd">G</span> for Glass Globe.
                </div>
              </div>
              <div className="howto-step">
                <span className="howto-num">2</span>
                <div>
                  <strong>Click &amp; Ride Along:</strong> Tap 15 landmarks (
                  <span className="kbd">1–9</span>) or any auto, bus, metro,
                  train, or plane and press <span className="kbd">F</span>.
                </div>
              </div>
              <div className="howto-step">
                <span className="howto-num">3</span>
                <div>
                  <strong>Time, Rain &amp; Sound:</strong> Scrub 24h sky (
                  <span className="kbd">N</span> / Live IST), trigger Monsoon (
                  <span className="kbd">M</span>), Tilt-Shift (
                  <span className="kbd">T</span>), or Spatial Audio (
                  <span className="kbd">U</span>).
                </div>
              </div>
            </div>

            <div className="shortcut-grid">
              <div className="shortcut-item">
                <span className="kbd">WASD</span>
                <span>Roam the streets</span>
              </div>
              <div className="shortcut-item">
                <span className="kbd">F</span>
                <span>Ride along vehicle / plane</span>
              </div>
              <div className="shortcut-item">
                <span className="kbd">U</span>
                <span>Spatial ambient audio</span>
              </div>
              <div className="shortcut-item">
                <span className="kbd">N</span>
                <span>Day / Night cycle</span>
              </div>
              <div className="shortcut-item">
                <span className="kbd">M</span>
                <span>Chennai Monsoon rain</span>
              </div>
              <div className="shortcut-item">
                <span className="kbd">T</span>
                <span>Miniature tilt-shift</span>
              </div>
              <div className="shortcut-item">
                <span className="kbd">G</span>
                <span>Toggle Glass Globe</span>
              </div>
              <div className="shortcut-item">
                <span className="kbd">R</span>
                <span>Reset globe view</span>
              </div>
              <div className="shortcut-item">
                <span className="kbd">1–9</span>
                <span>Fly to landmark</span>
              </div>
              <div className="shortcut-item">
                <span className="kbd">Esc</span>
                <span>Close / Unfollow</span>
              </div>
            </div>

            <button
              type="button"
              className="inspector-btn primary"
              style={{ width: '100%' }}
              onClick={() => setHowToOpen(false)}
            >
              Explore Singara Chennai
            </button>

            <div className="welcome-author-row">
              <span className="welcome-author-name">Built by Karthikeyan T</span>
              <span className="welcome-author-links">
                <a
                  href="https://github.com/carthworks"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  github.com/carthworks ↗
                </a>
                <span className="welcome-author-sep">&middot;</span>
                <a href="tel:9486772206">9486772206</a>
              </span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

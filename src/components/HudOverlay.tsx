import { useState } from 'react';
import { CATEGORY_META, CHENNAI_LANDMARKS } from '../data/chennaiLayout';
import type { AudioZoneName } from '../audio/chennaiSoundscape';
import type {
  LandmarkCategory,
  LandmarkDef,
  SelectedEntity,
  SimStats,
  TimeMode,
  TimePhase,
} from '../types';

interface HudOverlayProps {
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
  selected: SelectedEntity | null;
  onClearSelected: () => void;
  onSelectLandmark: (landmark: LandmarkDef) => void;
  followedEntityId: string | null;
  onFollowEntity: (entityId: string) => void;
  onStopFollow: () => void;
  activeCategory: LandmarkCategory | null;
  onToggleCategory: (cat: LandmarkCategory) => void;
  stats: SimStats;
  pinRefs: React.MutableRefObject<Record<number, HTMLButtonElement | null>>;
}

const TIME_PRESETS = [
  { label: 'Dawn', hour: 6.0 },
  { label: 'Day', hour: 10.5 },
  { label: 'Golden', hour: 17.75 },
  { label: 'Dusk', hour: 18.75 },
  { label: 'Night', hour: 21.5 },
];

function formatSimTime(hour: number): string {
  const normalized = ((hour % 24) + 24) % 24;
  const totalMins = Math.round(normalized * 60) % 1440;
  const hh = String(Math.floor(totalMins / 60)).padStart(2, '0');
  const mm = String(totalMins % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

function getTimePhase(hour: number): TimePhase {
  const h = ((hour % 24) + 24) % 24;
  if (h >= 5.25 && h < 6.75) return 'Dawn';
  if (h >= 6.75 && h < 11.0) return 'Morning';
  if (h >= 11.0 && h < 14.5) return 'Midday';
  if (h >= 14.5 && h < 17.0) return 'Afternoon';
  if (h >= 17.0 && h < 18.35) return 'Golden Hour';
  if (h >= 18.35 && h < 19.5) return 'Dusk';
  return 'Night';
}

function getPhaseIcon(phase: TimePhase): string {
  if (phase === 'Night') return '☾';
  if (phase === 'Dawn' || phase === 'Golden Hour' || phase === 'Dusk') return '◐';
  return '☀';
}

export function HudOverlay({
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
  selected,
  onClearSelected,
  onSelectLandmark,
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
  const [aboutOpen, setAboutOpen] = useState(false);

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
              {isMonsoon ? ' · MONSOON' : ''} &middot; N ↑ &middot;{' '}
              {stats.vehicleCount} VEHICLES &middot; {stats.metroCount} METROS
              &middot; {stats.pedestrianCount} PEOPLE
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
                className="pill-btn"
                onClick={() => {
                  setDropdownOpen(false);
                  setAtmosphereOpen(false);
                  setAboutOpen(true);
                }}
              >
                Guide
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
            <div className="controls-hint">
              DRAG &middot; ORBIT / WASD &middot; ROAM / CLICK &middot; PLACES
              &amp; CARS / F &middot; RIDE ALONG / G &middot; GLOBE / N &middot;
              DAY-NIGHT / M &middot; RAIN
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
      </div>

      {/* About Modal */}
      {aboutOpen && (
        <div className="modal-backdrop" onClick={() => setAboutOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h2>Singara Chennai — City Non-Sleeps</h2>
            <p>
              Explore an interactive 3D Glass Globe of Chennai (North ↑):
              Chennai Central &amp; Ripon Building north of the Cooum River,
              Napier Bridge &amp; Chepauk Stadium, curved CMRL Metro viaducts,
              Santhome Basilica, Kapaleeshwarar Temple &amp; LIC Building,
              Marina Beach waves &amp; stalls, Guindy National Park, TIDEL Park,
              flights from Tambaram Airport, and Spatial Sound.
            </p>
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
              onClick={() => setAboutOpen(false)}
            >
              Explore Singara Chennai
            </button>
          </div>
        </div>
      )}
    </>
  );
}

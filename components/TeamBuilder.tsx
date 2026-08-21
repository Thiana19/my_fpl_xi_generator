'use client';

import { useState } from 'react';
import {
  FplBootstrap,
  FplFixture,
  Player,
  Strategy,
  buildPlayerPool,
  pickSquad,
  pickStartingXI,
  getCurrentGwLabel,
  fdrColor,
  REQUIRED,
} from '@/lib/fpl';

interface BuiltTeam {
  xi: Player[];
  bench: Player[];
  formation: string;
  cost: number;
  remaining: number;
  captain: Player;
  vice: Player;
  gwLabel: string;
}

function Chip({ player, isCaptain, isVice }: { player: Player; isCaptain: boolean; isVice: boolean }) {
  const dotClass =
    player.pos === 'GKP' ? 'dot-gkp' : player.pos === 'DEF' ? 'dot-def' : player.pos === 'MID' ? 'dot-mid' : 'dot-fwd';
  return (
    <div className="chip">
      {isCaptain && <div className="armband">C</div>}
      {isVice && !isCaptain && (
        <div className="armband" style={{ background: '#c9cdd6', color: '#1a1a1a' }}>
          V
        </div>
      )}
      <div className={`pos-dot ${dotClass}`} />
      <div className="name">{player.name}</div>
      <div className="team">
        {player.teamShort} · £{player.cost.toFixed(1)}m
      </div>
      <div className="fdr">
        {player.fixtures.map((f, i) => (
          <span
            key={i}
            className="fdr-dot"
            style={{ background: fdrColor(f.diff) }}
            title={`${f.home ? 'vs' : '@'} ${f.opp} (FDR ${f.diff})`}
          />
        ))}
      </div>
    </div>
  );
}

export default function TeamBuilder() {
  const [strategy, setStrategy] = useState<Strategy>('fixtures');
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState('Ready — click "Build my team" to pull live FPL data.');
  const [statusError, setStatusError] = useState(false);
  const [cache, setCache] = useState<{ bootstrap: FplBootstrap; fixtures: FplFixture[] } | null>(null);
  const [team, setTeam] = useState<BuiltTeam | null>(null);

  async function loadData(): Promise<{ bootstrap: FplBootstrap; fixtures: FplFixture[] }> {
    setStatusMsg('Fetching live player, price and fixture data from the FPL API…');
    const res = await fetch('/api/fpl-data', { cache: 'no-store' });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data?.error || 'Failed to load FPL data');
    }
    return data;
  }

  function buildFrom(bootstrap: FplBootstrap, fixtures: FplFixture[], strat: Strategy) {
    const players = buildPlayerPool(bootstrap, fixtures, strat);
    const { squad, remaining } = pickSquad(players);
    const { xi, bench, formation } = pickStartingXI(squad);

    const sortedXi = [...xi].sort((a, b) => b.score - a.score);
    const captain = sortedXi[0];
    const vice = sortedXi[1];
    const cost = 100.0 - remaining;

    setTeam({
      xi,
      bench,
      formation,
      cost,
      remaining,
      captain,
      vice,
      gwLabel: getCurrentGwLabel(bootstrap),
    });
  }

  async function handleBuild() {
    setLoading(true);
    setStatusError(false);
    try {
      let data = cache;
      if (!data) {
        data = await loadData();
        setCache(data);
      }
      buildFrom(data.bootstrap, data.fixtures, strategy);
      setStatusMsg('Team built. Adjust strategy and rebuild any time, or refresh data for the latest prices.');
      setStatusError(false);
    } catch (e) {
      console.error(e);
      setStatusMsg('Could not reach the FPL data source right now. Try "Refresh data" or again in a minute.');
      setStatusError(true);
    } finally {
      setLoading(false);
    }
  }

  async function handleRefresh() {
    setCache(null);
    setTeam(null);
    await handleBuild();
  }

  function handleStrategyChange(next: Strategy) {
    setStrategy(next);
    if (cache) {
      buildFrom(cache.bootstrap, cache.fixtures, next);
    }
  }

  const groupByPos = (pos: Player['pos']) => (team ? team.xi.filter((p) => p.pos === pos) : []);
  const rows: Player['pos'][] = ['GKP', 'DEF', 'MID', 'FWD'];

  const strategyLabel: Record<Strategy, string> = {
    fixtures: 'weighted toward an easy run of fixtures',
    form: 'weighted toward form and projected points',
    balanced: 'balanced between form and fixtures',
  };

  return (
    <div className="wrap">
      <div className="masthead">
        <div>
          <h1>
            MATCHDAY <span>XI</span>
          </h1>
          <div className="sub">Your weekly FPL squad, built from live prices, fixtures &amp; projections</div>
        </div>
        <div className="gw-pill">{team ? team.gwLabel : 'Loading gameweek…'}</div>
      </div>

      <div className="controls">
        <span className="strategy-label">Strategy:</span>
        <select
          value={strategy}
          onChange={(e) => handleStrategyChange(e.target.value as Strategy)}
          disabled={loading}
        >
          <option value="fixtures">Fixture-proof (easy run of games)</option>
          <option value="form">Best form / value</option>
          <option value="balanced">Balanced</option>
        </select>
        <button className="primary" onClick={handleBuild} disabled={loading}>
          {loading ? 'Building…' : 'Build my team'}
        </button>
        <button onClick={handleRefresh} disabled={loading} title="Re-fetch latest FPL data">
          ↻ Refresh data
        </button>
      </div>

      <div id="status" className={statusError ? 'error' : ''}>
        {statusError ? (
          <span>⚠ {statusMsg}</span>
        ) : (
          <>
            {loading && <div className="spinner" />}
            <span>{loading ? statusMsg : team ? `✓ ${statusMsg}` : statusMsg}</span>
          </>
        )}
      </div>

      {team && (
        <>
          <div className="budget-row">
            <div className="budget-card">
              <div className="label">Squad cost</div>
              <div className="value">£{team.cost.toFixed(1)}m</div>
              <div className="bar-track">
                <div className="bar-fill" style={{ width: `${Math.min(100, (team.cost / 100) * 100)}%` }} />
              </div>
            </div>
            <div className="budget-card">
              <div className="label">In the bank</div>
              <div className="value good">£{team.remaining.toFixed(1)}m</div>
            </div>
            <div className="budget-card">
              <div className="label">Formation</div>
              <div className="value">{team.formation}</div>
            </div>
          </div>

          <div className="pitch">
            {rows.map((pos) => (
              <div className="pitch-row" key={pos}>
                {groupByPos(pos).map((p) => (
                  <Chip key={p.id} player={p} isCaptain={p.id === team.captain.id} isVice={p.id === team.vice.id} />
                ))}
              </div>
            ))}
          </div>

          <div className="bench-title">Bench</div>
          <div className="bench-row">
            {team.bench.map((p) => (
              <Chip key={p.id} player={p} isCaptain={false} isVice={false} />
            ))}
          </div>

          <div className="panel">
            <h2>Why this team</h2>
            <p>
              Built from live FPL prices and each player&apos;s projected points, {strategyLabel[strategy]}. Captain
              is <strong>{team.captain.name}</strong> ({team.captain.teamShort}), with{' '}
              <strong>{team.vice.name}</strong> as vice-captain. Squad uses £{team.cost.toFixed(1)}m of your
              £100.0m, leaving £{team.remaining.toFixed(1)}m in the bank for in-season transfers.
            </p>
            <p>
              Re-run this any gameweek — prices, projections and fixtures update automatically as the season
              progresses. Once players build up real match form (from GW3–4 onward), try switching to &ldquo;Best
              form / value&rdquo; or &ldquo;Balanced&rdquo;.
            </p>
            <div className="legend">
              <div className="legend-item">
                <span className="fdr-dot" style={{ background: '#3FCF7A' }} /> Easy fixture (FDR 1–2)
              </div>
              <div className="legend-item">
                <span className="fdr-dot" style={{ background: '#8B93A0' }} /> Average (FDR 3)
              </div>
              <div className="legend-item">
                <span className="fdr-dot" style={{ background: '#E8615D' }} /> Tough (FDR 4–5)
              </div>
            </div>
          </div>
        </>
      )}

      <footer>
        Squad rules: {REQUIRED.GKP} GK / {REQUIRED.DEF} DEF / {REQUIRED.MID} MID / {REQUIRED.FWD} FWD, max 3 per
        club, £100.0m budget. Data: official Fantasy Premier League API. Not affiliated with the Premier League.
      </footer>
    </div>
  );
}

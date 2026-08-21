// Types + pure logic for pulling FPL data into a valid, budget-respecting squad.
// No side effects here — everything is easy to unit test / tweak.

export interface FplTeam {
  id: number;
  name: string;
  short_name: string;
}

export interface FplElementType {
  id: number;
  singular_name_short: string; // "GKP" | "DEF" | "MID" | "FWD"
}

export interface FplElement {
  id: number;
  web_name: string;
  element_type: number;
  now_cost: number; // tenths of a million, e.g. 55 = £5.5m
  team: number;
  status: string; // 'a' available, 'i' injured, 'd' doubtful, 's' suspended, 'u' unavailable
  ep_next: string;
  ep_this: string;
}

export interface FplEvent {
  id: number;
  is_next: boolean;
  finished: boolean;
  deadline_time: string;
}

export interface FplBootstrap {
  elements: FplElement[];
  teams: FplTeam[];
  element_types: FplElementType[];
  events: FplEvent[];
}

export interface FplFixture {
  event: number | null;
  team_h: number;
  team_a: number;
  team_h_difficulty: number;
  team_a_difficulty: number;
}

export type Pos = 'GKP' | 'DEF' | 'MID' | 'FWD';
export type Strategy = 'fixtures' | 'form' | 'balanced';

export interface TeamFixture {
  opp: string;
  diff: number;
  home: boolean;
}

export interface Player {
  id: number;
  name: string;
  pos: Pos;
  cost: number;
  teamId: number;
  teamShort: string;
  epNext: number;
  fixtureEase: number;
  fixtures: TeamFixture[];
  availMult: number;
  score: number;
}

export interface SquadResult {
  squad: Player[];
  remaining: number;
}

export interface StartingXIResult {
  xi: Player[];
  bench: Player[];
  formation: string;
  total: number;
}

export const REQUIRED: Record<Pos, number> = { GKP: 2, DEF: 5, MID: 5, FWD: 3 };

// [DEF, MID, FWD] — GK is always 1
const FORMATIONS: [number, number, number][] = [
  [3, 4, 3],
  [3, 5, 2],
  [4, 4, 2],
  [4, 3, 3],
  [4, 5, 1],
  [5, 3, 2],
  [5, 4, 1],
];

export function getCurrentGwLabel(bootstrap: FplBootstrap): string {
  const events = bootstrap.events;
  const next = events.find((e) => e.is_next) || events.find((e) => !e.finished) || events[0];
  if (!next) return 'Gameweek —';
  const deadline = new Date(next.deadline_time);
  const dstr = deadline.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
  return `GW${next.id} · deadline ${dstr}`;
}

function computeTeamFixtures(teamId: number, fixtures: FplFixture[], teams: FplTeam[]): TeamFixture[] {
  const upcoming = fixtures
    .filter((f) => f.team_h === teamId || f.team_a === teamId)
    .sort((a, b) => (a.event ?? 999) - (b.event ?? 999))
    .slice(0, 5);

  return upcoming.map((f) => {
    const isHome = f.team_h === teamId;
    const oppId = isHome ? f.team_a : f.team_h;
    const diff = isHome ? f.team_h_difficulty : f.team_a_difficulty;
    const opp = teams.find((t) => t.id === oppId);
    return { opp: opp ? opp.short_name : '?', diff, home: isHome };
  });
}

export function fdrColor(diff: number): string {
  if (diff <= 2) return '#3FCF7A';
  if (diff === 3) return '#8B93A0';
  return '#E8615D';
}

export function buildPlayerPool(bootstrap: FplBootstrap, fixtures: FplFixture[], strategy: Strategy): Player[] {
  const posMap: Record<number, Pos> = {};
  bootstrap.element_types.forEach((et) => {
    posMap[et.id] = et.singular_name_short as Pos;
  });

  const teamFixtureCache: Record<number, { fixtures: TeamFixture[]; avgDiff: number }> = {};
  bootstrap.teams.forEach((t) => {
    const fx = computeTeamFixtures(t.id, fixtures, bootstrap.teams);
    const avgDiff = fx.length ? fx.reduce((s, f) => s + f.diff, 0) / fx.length : 3;
    teamFixtureCache[t.id] = { fixtures: fx, avgDiff };
  });

  let players: Player[] = bootstrap.elements
    .filter((p) => posMap[p.element_type] && p.status !== 'u')
    .map((p) => {
      const pos = posMap[p.element_type];
      const cost = p.now_cost / 10;
      const epNext = parseFloat(p.ep_next) || parseFloat(p.ep_this) || 0;
      const teamInfo = teamFixtureCache[p.team];
      const fixtureEase = 6 - teamInfo.avgDiff; // higher = easier run, roughly 1-5
      let availMult = 1;
      if (p.status === 'i') availMult = 0.25;
      else if (p.status === 'd') availMult = 0.65;
      else if (p.status === 's') availMult = 0.3;
      const teamMeta = bootstrap.teams.find((t) => t.id === p.team)!;
      return {
        id: p.id,
        name: p.web_name,
        pos,
        cost,
        teamId: p.team,
        teamShort: teamMeta.short_name,
        epNext,
        fixtureEase,
        fixtures: teamInfo.fixtures,
        availMult,
        score: 0,
      };
    });

  const epVals = players.map((p) => p.epNext);
  const fxVals = players.map((p) => p.fixtureEase);
  const epMax = Math.max(...epVals, 0.001);
  const epMin = Math.min(...epVals);
  const fxMax = Math.max(...fxVals, 0.001);
  const fxMin = Math.min(...fxVals);
  const norm = (v: number, min: number, max: number) => (max > min ? (v - min) / (max - min) : 0.5);

  let wForm = 0.5;
  let wFix = 0.5;
  if (strategy === 'fixtures') {
    wForm = 0.4;
    wFix = 0.6;
  } else if (strategy === 'form') {
    wForm = 0.75;
    wFix = 0.25;
  }

  players = players.map((p) => {
    const nEp = norm(p.epNext, epMin, epMax);
    const nFx = norm(p.fixtureEase, fxMin, fxMax);
    return { ...p, score: (wForm * nEp + wFix * nFx) * p.availMult };
  });

  return players;
}

export function pickSquad(players: Player[]): SquadResult {
  const order: Pos[] = ['GKP', 'DEF', 'MID', 'FWD'];
  const squad: Player[] = [];
  const teamCount: Record<number, number> = {};
  let remaining = 100.0;

  // Phase 1: guarantee a complete, valid 15-man squad by filling every slot
  // with the cheapest legal player for that position. This can never come up
  // short on player count — it only fails if there genuinely aren't enough
  // players at any price to satisfy the 2/5/5/3 + max-3-per-club rules.
  for (const pos of order) {
    const need = REQUIRED[pos];
    const cheap = players
      .filter((p) => p.pos === pos)
      .sort((a, b) => a.cost - b.cost || b.score - a.score);

    let picked = 0;
    for (const cand of cheap) {
      if (picked >= need) break;
      if ((teamCount[cand.teamId] || 0) >= 3) continue;
      squad.push(cand);
      teamCount[cand.teamId] = (teamCount[cand.teamId] || 0) + 1;
      remaining -= cand.cost;
      picked++;
    }
  }

  // Phase 2: spend the rest of the budget upgrading the weakest-scoring
  // squad member in each position for the best-scoring affordable player
  // not already in the squad, repeating until no upgrade is affordable.
  let improved = true;
  while (improved) {
    improved = false;
    for (const pos of order) {
      const inSquad = new Set(squad.map((s) => s.id));
      const upgrades = players
        .filter((p) => p.pos === pos && !inSquad.has(p.id))
        .sort((a, b) => b.score - a.score);
      if (upgrades.length === 0) continue;

      const slots = squad
        .map((p, i) => ({ p, i }))
        .filter((x) => x.p.pos === pos)
        .sort((a, b) => a.p.score - b.p.score);

      for (const { p: current, i: idx } of slots) {
        for (let u = 0; u < upgrades.length; u++) {
          const cand = upgrades[u];
          if (cand.score <= current.score) break;
          const costDelta = cand.cost - current.cost;
          if (costDelta > remaining) continue;
          if (cand.teamId !== current.teamId && (teamCount[cand.teamId] || 0) >= 3) continue;

          squad[idx] = cand;
          teamCount[current.teamId] -= 1;
          teamCount[cand.teamId] = (teamCount[cand.teamId] || 0) + 1;
          remaining -= costDelta;
          improved = true;
          upgrades.splice(u, 1);
          break;
        }
      }
    }
  }

  return { squad, remaining };
}

export function pickStartingXI(squad: Player[]): StartingXIResult {
  const byPos: Record<Pos, Player[]> = {
    GKP: squad.filter((p) => p.pos === 'GKP').sort((a, b) => b.score - a.score),
    DEF: squad.filter((p) => p.pos === 'DEF').sort((a, b) => b.score - a.score),
    MID: squad.filter((p) => p.pos === 'MID').sort((a, b) => b.score - a.score),
    FWD: squad.filter((p) => p.pos === 'FWD').sort((a, b) => b.score - a.score),
  };

  let best: StartingXIResult | null = null;

  for (const [d, m, f] of FORMATIONS) {
    const gk = byPos.GKP.slice(0, 1);
    const def = byPos.DEF.slice(0, d);
    const mid = byPos.MID.slice(0, m);
    const fwd = byPos.FWD.slice(0, f);
    if (def.length < d || mid.length < m || fwd.length < f || gk.length < 1) continue;

    const xi = [...gk, ...def, ...mid, ...fwd];
    const total = xi.reduce((s, p) => s + p.score, 0);
    if (!best || total > best.total) {
      const xiIds = new Set(xi.map((p) => p.id));
      const bench = squad
        .filter((p) => !xiIds.has(p.id))
        .sort((a, b) => {
          if (a.pos === 'GKP') return 1;
          if (b.pos === 'GKP') return -1;
          return b.score - a.score;
        });
      best = { xi, bench, formation: `${d}-${m}-${f}`, total };
    }
  }

  if (!best) {
    // Fallback — should not happen with a correctly filled 15-man squad
    const xi = squad.slice(0, 11);
    const bench = squad.slice(11);
    best = { xi, bench, formation: '—', total: xi.reduce((s, p) => s + p.score, 0) };
  }

  return best;
}

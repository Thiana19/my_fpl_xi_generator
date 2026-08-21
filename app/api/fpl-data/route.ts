import { NextResponse } from 'next/server';

// Always run this on request (not at build time) — caching of the actual
// upstream data is handled per-fetch below via `next: { revalidate }`.
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const [bootstrapRes, fixturesRes] = await Promise.all([
      fetch('https://fantasy.premierleague.com/api/bootstrap-static/', {
        next: { revalidate: 300 },
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; MatchdayXI/1.0)' },
      }),
      fetch('https://fantasy.premierleague.com/api/fixtures/?future=1', {
        next: { revalidate: 300 },
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; MatchdayXI/1.0)' },
      }),
    ]);

    if (!bootstrapRes.ok || !fixturesRes.ok) {
      throw new Error(`Upstream FPL API error (bootstrap: ${bootstrapRes.status}, fixtures: ${fixturesRes.status})`);
    }

    const bootstrap = await bootstrapRes.json();
    const fixtures = await fixturesRes.json();

    return NextResponse.json({ bootstrap, fixtures });
  } catch (err) {
    console.error('Failed to fetch FPL data', err);
    return NextResponse.json(
      { error: 'Could not reach the FPL API right now. Try again shortly.' },
      { status: 502 }
    );
  }
}

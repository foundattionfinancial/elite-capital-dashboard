// pages/api/agency.js — Elite Capital (single agency; tree/breakdown comes later)
import { parse } from 'cookie';
import { createClient } from '@supabase/supabase-js';
import { getDiscordData, memberDisplay, MEMBER_ROLE, OWNER_ROLE } from '../../lib/discord-cache';

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_ANON_KEY
);

// ---------- Eastern Time helpers (production Blueprint pattern) ----------
function easternPartsOf(utcDate) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
    hour12: false,
  }).formatToParts(utcDate);
  const m = {};
  parts.forEach(p => { if (p.type !== 'literal') m[p.type] = p.value; });
  return {
    year:  parseInt(m.year, 10),
    month: parseInt(m.month, 10),
    day:   parseInt(m.day, 10),
    hour:  parseInt(m.hour === '24' ? '0' : m.hour, 10),
    minute: parseInt(m.minute, 10),
    second: parseInt(m.second, 10),
  };
}
function easternOffsetMinutes(utcDate) {
  const e = easternPartsOf(utcDate);
  const eAsUtc = Date.UTC(e.year, e.month-1, e.day, e.hour, e.minute, e.second);
  return (eAsUtc - utcDate.getTime()) / 60000;
}
function easternToUtc(y,m,d,h=0,mi=0,s=0) {
  const guess = new Date(Date.UTC(y, m-1, d, h, mi, s));
  return new Date(guess.getTime() - easternOffsetMinutes(guess) * 60000);
}
function easternMidnightOfToday() { const e = easternPartsOf(new Date()); return easternToUtc(e.year, e.month, e.day); }
function easternMidnightOfWeek() {
  const e = easternPartsOf(new Date());
  const probe = new Date(Date.UTC(e.year, e.month-1, e.day));
  const startUtc = new Date(probe.getTime() - probe.getUTCDay() * 86400000);
  return easternToUtc(startUtc.getUTCFullYear(), startUtc.getUTCMonth()+1, startUtc.getUTCDate());
}
function easternMidnightOfMonth() { const e = easternPartsOf(new Date()); return easternToUtc(e.year, e.month, 1); }
function easternMidnightOfYear()  { const e = easternPartsOf(new Date()); return easternToUtc(e.year, 1, 1); }
function parseEasternYmd(ymd, endOfDay = false) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd || '');
  if (!m) return null;
  const [, y, mo, d] = m;
  return endOfDay ? easternToUtc(+y, +mo, +d, 23, 59, 59) : easternToUtc(+y, +mo, +d, 0, 0, 0);
}

// ============================================================================

export default async function handler(req, res) {
  const { session: raw } = parse(req.headers.cookie || '');
  if (!raw) return res.status(401).json({ error: 'Not logged in' });

  let session;
  try { session = JSON.parse(raw); } catch (e) { return res.status(401).json({ error: 'Bad session' }); }

  const isOwner = session.is_owner || (session.roles || []).includes(OWNER_ROLE);
  if (!isOwner) return res.status(403).json({ error: 'Not an agency owner' });

  const { period, start, end } = req.query;

  // ----- Period -> Eastern date range -----
  // Explicit start/end params ALWAYS take precedence over the period preset
  // (prev/next navigation sends start+end while period stays for the label).
  let startDate = null, endDate = null;
  if (start) startDate = parseEasternYmd(start, false);
  if (end)   endDate   = parseEasternYmd(end, true);
  if (!startDate && !endDate) {
    if (period === 'today')      startDate = easternMidnightOfToday();
    else if (period === 'week')  startDate = easternMidnightOfWeek();
    else if (period === 'month') startDate = easternMidnightOfMonth();
    else if (period === 'year')  startDate = easternMidnightOfYear();
    // 'all' -> no date filter
  }
  // Heatmap gets its own YTD-scoped fetch so month navigation always has
  // data no matter what period pill is selected.
  const heatmapFloor = easternToUtc(2026, 1, 1);
  const ytdStart = easternMidnightOfYear();
  const heatmapStart = ytdStart.getTime() < heatmapFloor.getTime() ? heatmapFloor : ytdStart;

  try {
    // ----- Roster: everyone with the Elite Capital role (incl. $0 producers) -----
    let roster = [];
    try {
      const { roleIdMap, allMembers } = await getDiscordData();
      const rid = roleIdMap[MEMBER_ROLE];
      if (rid) {
        roster = allMembers
          .filter(m => (m.roles || []).includes(rid) && !m.user.bot)
          .map(memberDisplay);
      }
    } catch (e) {
      console.error('Roster fetch failed, falling back to deal-based roster:', e.message);
    }

    async function fetchDeals(fromDate, toDate) {
      const out = [];
      let from = 0;
      const PAGE = 1000;
      while (true) {
        let q = supabase
          .from('deals')
          .select('discord_id, amount, posted_at')
          .range(from, from + PAGE - 1);
        if (fromDate) q = q.gte('posted_at', fromDate.toISOString());
        if (toDate)   q = q.lte('posted_at', toDate.toISOString());
        const { data, error } = await q;
        if (error || !data || !data.length) break;
        out.push(...data);
        if (data.length < PAGE) break;
        from += PAGE;
      }
      return out;
    }

    const [periodDeals, heatmapDeals] = await Promise.all([
      fetchDeals(startDate, endDate),
      fetchDeals(heatmapStart, null),
    ]);

    // Producers not in the roster fetch (role removed / left / Discord fetch
    // failed) still show — union of roster + anyone with a deal in period.
    const dealMap = {};
    periodDeals.forEach(d => {
      if (!dealMap[d.discord_id]) dealMap[d.discord_id] = { total: 0, count: 0 };
      dealMap[d.discord_id].total += parseFloat(d.amount);
      dealMap[d.discord_id].count++;
    });

    const rosterIds = new Set(roster.map(r => r.discord_id));
    const extraIds = Object.keys(dealMap).filter(id => !rosterIds.has(id));
    const allIds = [...rosterIds, ...extraIds];

    const { data: dbUsers } = allIds.length
      ? await supabase.from('users').select('discord_id, display_name, avatar').in('discord_id', allIds)
      : { data: [] };
    const dbUserMap = {};
    (dbUsers || []).forEach(u => { dbUserMap[u.discord_id] = u; });

    const rosterMap = {};
    roster.forEach(r => { rosterMap[r.discord_id] = r; });

    const leaderboard = allIds
      .map(id => {
        const m = rosterMap[id] || {};
        const db = dbUserMap[id];
        return {
          discord_id: id,
          display_name: db?.display_name || m.display_name || 'Unknown',
          avatar: db?.avatar || m.avatar || null,
          total: dealMap[id]?.total || 0,
          count: dealMap[id]?.count || 0,
        };
      })
      .sort((a, b) => b.total - a.total)
      .map((u, i) => ({ ...u, rank: i + 1 }));

    const summary = {
      total_production: leaderboard.reduce((s, u) => s + u.total, 0),
      total_deals: leaderboard.reduce((s, u) => s + u.count, 0),
      agent_count: leaderboard.length,
    };

    const dailyMap = {};
    heatmapDeals.forEach(d => {
      const e = easternPartsOf(new Date(d.posted_at));
      const key = `${e.year}-${String(e.month).padStart(2, '0')}-${String(e.day).padStart(2, '0')}`;
      dailyMap[key] = (dailyMap[key] || 0) + parseFloat(d.amount);
    });

    res.json({
      node: 'Elite Capital',
      node_label: 'Elite Capital',
      has_children: false,
      summary,
      leaderboard,
      daily_map: dailyMap,
      owner_role: OWNER_ROLE,
    });
  } catch (e) {
    console.error('Agency error:', e);
    res.status(500).json({ error: e.message });
  }
}

// pages/api/ticker.js — Elite Capital
// Live deal feed for the carousel. Visible to EVERYONE logged in;
// shows the 50 most recent deals across the whole agency.

import { parse } from 'cookie';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_ANON_KEY
);

const TICKER_LIMIT = 50;

export default async function handler(req, res) {
  const { session: raw } = parse(req.headers.cookie || '');
  if (!raw) return res.status(401).json({ error: 'Not logged in' });

  try {
    let { data: deals, error } = await supabase
      .from('deals')
      .select('discord_id, amount, posted_at, message_url')
      .order('posted_at', { ascending: false })
      .limit(TICKER_LIMIT);
    // Retry without message_url if the column doesn't exist.
    if (error && /message_url/.test(error.message || '')) {
      const retry = await supabase
        .from('deals')
        .select('discord_id, amount, posted_at')
        .order('posted_at', { ascending: false })
        .limit(TICKER_LIMIT);
      deals = retry.data;
      error = retry.error;
    }
    if (error) return res.status(500).json({ error: error.message });

    const dealIds = [...new Set((deals || []).map(d => d.discord_id))];
    const { data: dbUsers } = dealIds.length
      ? await supabase.from('users').select('discord_id, display_name, avatar').in('discord_id', dealIds)
      : { data: [] };
    const dbMap = {};
    (dbUsers || []).forEach(u => { dbMap[u.discord_id] = u; });

    const result = (deals || []).map(d => {
      const db = dbMap[d.discord_id];
      return {
        discord_id: d.discord_id,
        display_name: db?.display_name || 'Agent',
        avatar: db?.avatar || null,
        agency: null,
        amount: d.amount,
        posted_at: d.posted_at,
        message_url: d.message_url || null,
      };
    });

    res.setHeader('Cache-Control', 'private, max-age=15');
    res.json(result);
  } catch (e) {
    console.error('Ticker error:', e);
    res.status(500).json({ error: e.message });
  }
}

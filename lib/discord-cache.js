// lib/discord-cache.js — Elite Capital (single agency, tree comes later)
// Shared Discord roles + members cache so /api/agency and /api/ticker
// only hit Discord once per TTL window on a warm instance.

const GUILD_ID = process.env.DISCORD_GUILD_ID;
const BOT_TOKEN = process.env.DISCORD_BOT_TOKEN;

export const MEMBER_ROLE = 'Elite Capital';
export const OWNER_ROLE = 'Agency Owner- Elite Capital';

let DISCORD_CACHE = { at: 0, data: null, pending: null };
const DISCORD_CACHE_TTL_MS = 60 * 1000;

async function fetchAllDiscordData() {
  const rolesP = fetch(`https://discord.com/api/guilds/${GUILD_ID}/roles`, {
    headers: { Authorization: `Bot ${BOT_TOKEN}` },
  }).then(r => r.ok ? r.json() : null);

  const membersP = (async () => {
    let all = [];
    let after = '0';
    while (true) {
      const r = await fetch(
        `https://discord.com/api/guilds/${GUILD_ID}/members?limit=1000&after=${after}`,
        { headers: { Authorization: `Bot ${BOT_TOKEN}` } }
      );
      if (!r.ok) break;
      const m = await r.json();
      if (!m.length) break;
      all = all.concat(m);
      if (m.length < 1000) break;
      after = m[m.length - 1].user.id;
    }
    return all;
  })();

  const [allRoles, allMembers] = await Promise.all([rolesP, membersP]);
  if (!allRoles) throw new Error('Failed to fetch Discord roles');

  const roleIdMap = {};
  allRoles.forEach(r => { roleIdMap[r.name] = r.id; });
  return { allRoles, roleIdMap, allMembers };
}

export async function getDiscordData() {
  if (DISCORD_CACHE.data && Date.now() - DISCORD_CACHE.at < DISCORD_CACHE_TTL_MS) {
    return DISCORD_CACHE.data;
  }
  if (DISCORD_CACHE.pending) return DISCORD_CACHE.pending;
  DISCORD_CACHE.pending = (async () => {
    try {
      const data = await fetchAllDiscordData();
      DISCORD_CACHE = { at: Date.now(), data, pending: null };
      return data;
    } catch (e) {
      DISCORD_CACHE.pending = null;
      throw e;
    }
  })();
  return DISCORD_CACHE.pending;
}

export function memberDisplay(m) {
  return {
    discord_id: m.user.id,
    display_name: m.nick || m.user.global_name || m.user.username,
    avatar: m.avatar
      ? `https://cdn.discordapp.com/guilds/${GUILD_ID}/users/${m.user.id}/avatars/${m.avatar}.png`
      : m.user.avatar
        ? `https://cdn.discordapp.com/avatars/${m.user.id}/${m.user.avatar}.png`
        : null,
  };
}

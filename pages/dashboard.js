import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';

const OWNER_ROLE_LABEL = 'Agency Owner- Elite Capital';

const MONTHS_LONG  = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const MONTHS_SHORT = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const DAYS_SHORT   = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];

const fmt = n => '$' + Math.round(n).toLocaleString();
const fmtCompact = n => {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1) + 'M';
  if (n >= 1_000) return (n / 1_000).toFixed(n >= 10_000 ? 0 : 1) + 'k';
  return Math.round(n).toString();
};
const fmtDate = iso => new Date(iso).toLocaleDateString('en-US', { month:'short', day:'numeric', hour:'numeric', minute:'2-digit', timeZone:'America/New_York' });
const fmtMonth = iso => new Date(iso).toLocaleDateString('en-US', { month:'long', year:'numeric', timeZone:'America/New_York' });

function getEasternNow() {
  return new Date(new Date().toLocaleString('en-US', { timeZone: 'America/New_York' }));
}
function ymdLocal(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
function getPeriodRange(period, offset) {
  const now = getEasternNow();
  if (period === 'today') {
    const d = new Date(now); d.setDate(d.getDate() + offset);
    const ymd = ymdLocal(d);
    return { start: ymd, end: ymd, label: `${DAYS_SHORT[d.getDay()]}, ${MONTHS_SHORT[d.getMonth()]} ${d.getDate()}` };
  }
  if (period === 'week') {
    const d = new Date(now); d.setDate(d.getDate() + offset * 7);
    const start = new Date(d); start.setDate(start.getDate() - d.getDay());
    const end = new Date(start); end.setDate(end.getDate() + 6);
    return { start: ymdLocal(start), end: ymdLocal(end), label: `Week of ${MONTHS_SHORT[start.getMonth()]} ${start.getDate()}` };
  }
  if (period === 'month') {
    const cur = new Date(now);
    const d = new Date(cur.getFullYear(), cur.getMonth() + offset, 1);
    const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0);
    return { start: ymdLocal(d), end: ymdLocal(lastDay), label: `${MONTHS_LONG[d.getMonth()]} ${d.getFullYear()}` };
  }
  return { start: null, end: null, label: '' };
}

function filterDeals(deals, period) {
  if (period === 'all') return deals;
  const e = getEasternNow();
  const tzOff = new Date() - e;
  let start;
  if (period === 'today') { const s = new Date(e); s.setHours(0,0,0,0); start = new Date(s.getTime() + tzOff); }
  else if (period === 'week') { const s = new Date(e); s.setDate(s.getDate()-s.getDay()); s.setHours(0,0,0,0); start = new Date(s.getTime() + tzOff); }
  else if (period === 'month') { const s = new Date(e); s.setDate(1); s.setHours(0,0,0,0); start = new Date(s.getTime() + tzOff); }
  else if (period === 'year') { const s = new Date(e); s.setMonth(0); s.setDate(1); s.setHours(0,0,0,0); start = new Date(s.getTime() + tzOff); }
  if (!start) return deals;
  return deals.filter(d => new Date(d.posted_at) >= start);
}

function groupByMonth(deals) {
  const groups = {};
  deals.forEach(d => {
    const k = fmtMonth(d.posted_at);
    if (!groups[k]) groups[k] = [];
    groups[k].push(d);
  });
  return groups;
}

export default function Dashboard() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [deals, setDeals] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [tab, setTab] = useState('personal');
  const [period, setPeriod] = useState('month');
  const [lbPeriod, setLbPeriod] = useState('month');
  const [agencyData, setAgencyData] = useState(null);
  const [agencyPeriod, setAgencyPeriod] = useState('month');
  const [agencyLoading, setAgencyLoading] = useState(false);
  const [agencyCustomStart, setAgencyCustomStart] = useState('');
  const [agencyCustomEnd, setAgencyCustomEnd] = useState('');
  const [agencyDateOffset, setAgencyDateOffset] = useState(0);
  const [tooltip, setTooltip] = useState(null);
  const [showAllDeals, setShowAllDeals] = useState(false);
  const [tickerDeals, setTickerDeals] = useState([]);

  const isOwner = !!(user && ((user.roles||[]).includes(OWNER_ROLE_LABEL) || user.is_owner));

  useEffect(() => {
    if (!user) return;
    const fetchTicker = () => {
      fetch('/api/ticker').then(r => r.json()).then(d => {
        if (Array.isArray(d)) setTickerDeals(d);
      }).catch(()=>{});
    };
    fetchTicker();
    const interval = setInterval(fetchTicker, 10000);
    return () => clearInterval(interval);
  }, [user]);

  useEffect(() => {
    fetch('/api/me').then(r => { if (!r.ok) { router.push('/'); return null; } return r.json(); })
      .then(u => { if (u) setUser(u); });
    fetch('/api/deals').then(r => r.json()).then(d => setDeals(Array.isArray(d) ? d : []));
  }, []);

  useEffect(() => {
    fetch('/api/leaderboard?period=' + lbPeriod).then(r => r.json()).then(d => setLeaderboard(Array.isArray(d) ? d : []));
  }, [lbPeriod]);

  useEffect(() => { setAgencyDateOffset(0); }, [agencyPeriod]);

  useEffect(() => {
    if (tab !== 'agency' || !isOwner) return;
    if (agencyPeriod === 'custom' && (!agencyCustomStart || !agencyCustomEnd)) return;
    setAgencyLoading(true);

    const params = new URLSearchParams({ period: agencyPeriod });
    if (agencyPeriod === 'custom') {
      params.set('start', agencyCustomStart);
      params.set('end', agencyCustomEnd);
    } else if (agencyDateOffset !== 0 && ['today','week','month'].includes(agencyPeriod)) {
      const range = getPeriodRange(agencyPeriod, agencyDateOffset);
      params.set('start', range.start);
      params.set('end', range.end);
    }

    fetch('/api/agency?' + params).then(r => r.json()).then(d => { setAgencyData(d); setAgencyLoading(false); })
      .catch(() => setAgencyLoading(false));
  }, [tab, agencyPeriod, agencyCustomStart, agencyCustomEnd, agencyDateOffset, isOwner]);

  const filtered = filterDeals(deals, period);
  const total = filtered.reduce((s,d) => s + parseFloat(d.amount), 0);
  const count = filtered.length;
  const avg = count ? total/count : 0;
  const myRank = leaderboard.find(u => u.discord_id === user?.discord_id)?.rank;
  const dailyMap = {};
  deals.forEach(d => {
    const day = ymdLocal(new Date(new Date(d.posted_at).toLocaleString('en-US', { timeZone: 'America/New_York' })));
    dailyMap[day] = (dailyMap[day]||0) + parseFloat(d.amount);
  });
  const bestDay = Object.entries(dailyMap).sort((a,b) => b[1]-a[1])[0];
  const activeDays = Object.keys(dailyMap).length;
  const biggest = deals.reduce((m,d) => parseFloat(d.amount)>m?parseFloat(d.amount):m, 0);
  const allTimeTotal = deals.reduce((s,d) => s+parseFloat(d.amount), 0);

  // Selling streaks — consecutive calendar days with at least 1 deal
  const dealDaySet = new Set(Object.keys(dailyMap));
  let currentStreak = 0;
  {
    const cursor = new Date(getEasternNow());
    if (!dealDaySet.has(ymdLocal(cursor))) cursor.setDate(cursor.getDate() - 1);
    while (dealDaySet.has(ymdLocal(cursor))) { currentStreak++; cursor.setDate(cursor.getDate() - 1); }
  }
  let bestStreak = 0;
  {
    const sortedDays = Array.from(dealDaySet).sort();
    let run = 0;
    for (let i = 0; i < sortedDays.length; i++) {
      if (i === 0) { run = 1; }
      else {
        const prev = new Date(sortedDays[i-1] + 'T12:00:00');
        const curr = new Date(sortedDays[i] + 'T12:00:00');
        run = Math.round((curr - prev) / 86400000) === 1 ? run + 1 : 1;
      }
      if (run > bestStreak) bestStreak = run;
    }
  }

  const dealsToShow = showAllDeals ? deals : deals.slice(0,30);
  const groupedDeals = groupByMonth(dealsToShow);

  const agencyPeriodLabel = ['today','week','month'].includes(agencyPeriod)
    ? getPeriodRange(agencyPeriod, agencyDateOffset).label
    : null;
  const agencyDailyMap = agencyData?.daily_map || {};

  if (!user) return null;

  return (
    <>
      <Head>
        <title>Elite Capital — Agency Sales</title>
        <link rel="icon" type="image/png" href="/favicon.png" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400;0,500;1,400&family=DM+Sans:wght@300;400;500;600;700&family=DM+Mono:wght@400;500&display=swap" rel="stylesheet" />
      </Head>
      <style>{`
        *,*::before,*::after{margin:0;padding:0;box-sizing:border-box}
        body{background:radial-gradient(120% 90% at 50% 0%, #070f0a 0%, #030704 70%) fixed;color:#fff;font-family:'DM Sans',sans-serif;min-height:100vh}
        body::after{content:"";position:fixed;inset:0;pointer-events:none;opacity:.05;z-index:0;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='140' height='140'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2'/%3E%3C/filter%3E%3Crect width='140' height='140' filter='url(%23n)'/%3E%3C/svg%3E")}
        .header{display:flex;align-items:center;justify-content:space-between;padding:0 24px;height:60px;border-bottom:1px solid rgba(255,255,255,0.05);background:linear-gradient(180deg, rgba(16,31,21,0.98), rgba(11,23,16,0.98));position:sticky;top:0;z-index:200}
        .brand{display:flex;align-items:center;gap:10px}
        .brand-logo{width:34px;height:34px;flex-shrink:0;display:flex;align-items:center;justify-content:center}
        .brand-logo img{width:100%;height:auto;display:block}
        .brand-name{font-family:'Playfair Display',serif;font-size:15px;font-style:italic;color:#fff;letter-spacing:.5px}
        .nav-tabs{display:flex;gap:2px;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.05);border-radius:8px;padding:3px}
        .nav-tab{padding:5px 16px;border:none;background:transparent;color:rgba(255,255,255,.45);font-family:'DM Sans',sans-serif;font-size:11px;font-weight:700;cursor:pointer;border-radius:5px;transition:all .15s;letter-spacing:.5px;text-transform:uppercase}
        .nav-tab.active{background:rgba(212,175,55,.12);color:#e3c05c;border:1px solid rgba(212,175,55,.3)}
        .owner-gold{color:#d4af37}.owner-gold.active{background:rgba(212,175,55,.12);border-color:rgba(212,175,55,.35);color:#f0d478}
        .user-chip{display:flex;align-items:center;gap:8px;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.06);border-radius:20px;padding:4px 14px 4px 4px;font-size:12px;font-weight:600}
        .user-avatar{width:26px;height:26px;border-radius:50%;overflow:hidden;background:rgba(255,255,255,.08)}
        .user-avatar img{width:100%;height:100%;object-fit:cover;display:block}
        .refresh-btn{background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.07);border-radius:8px;color:rgba(255,255,255,.4);font-size:14px;width:32px;height:32px;cursor:pointer;display:flex;align-items:center;justify-content:center;transition:all .15s}
        .refresh-btn:hover{color:#fff;border-color:rgba(212,175,55,.35)}
        .content{padding:24px;max-width:1280px;margin:0 auto;position:relative;z-index:1}
        .period-row{display:flex;align-items:center;justify-content:space-between;margin-bottom:20px;flex-wrap:wrap;gap:12px}
        .page-title{font-family:'Playfair Display',serif;font-size:20px;font-style:italic;color:#fff}
        .pills{display:flex;gap:2px;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.05);border-radius:7px;padding:3px;flex-wrap:wrap}
        .pill{padding:4px 14px;border:none;background:transparent;color:rgba(255,255,255,.8);font-family:'DM Sans',sans-serif;font-size:11px;font-weight:700;cursor:pointer;border-radius:5px;transition:all .15s;text-transform:uppercase;letter-spacing:.5px}
        .pill.active{background:rgba(212,175,55,.12);color:#e3c05c;border:1px solid rgba(212,175,55,.3)}
        .stat-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:14px}
        .stat-card{background:rgba(236,252,240,.025);border:1px solid rgba(255,255,255,.05);border-radius:12px;padding:18px 20px}
        .stat-label{font-size:10px;font-weight:600;letter-spacing:1.5px;color:#fff;text-transform:uppercase;margin-bottom:10px;opacity:.7}
        .stat-value{font-family:'DM Mono',monospace;font-size:28px;color:#fff;line-height:1;margin-bottom:4px}
        .stat-value.gold{background:linear-gradient(135deg,#f0d478 0%,#e3c05c 40%,#d4af37 70%,#b8912e 100%);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;color:transparent}
        .stat-sub{font-size:11px;color:rgba(255,255,255,.7);font-family:'DM Mono',monospace}
        .card{background:rgba(236,252,240,.025);border:1px solid rgba(255,255,255,.05);border-radius:12px;padding:20px;margin-bottom:14px}
        .card-header{display:flex;align-items:center;justify-content:space-between;margin-bottom:16px}
        .card-title{font-size:10px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:#fff;opacity:.7}
        .chart-total{font-family:'DM Mono',monospace;font-size:13px;color:#e3c05c}
        .chart-total span{color:rgba(255,255,255,.45);font-size:11px}
        .bar-chart{position:relative;display:flex;align-items:flex-end;gap:8px;height:172px;padding:4px 2px 0}
        .bar-grid{position:absolute;left:0;right:0;top:22px;bottom:20px;display:flex;flex-direction:column;justify-content:space-between;pointer-events:none}
        .bar-grid div{height:1px;background:rgba(255,255,255,.045)}
        .bar-wrap{flex:1;display:flex;flex-direction:column;align-items:center;height:100%;justify-content:flex-end;cursor:pointer;position:relative;min-width:0}
        .bar-amt{font-family:'DM Mono',monospace;font-size:10px;font-weight:700;color:#e3c05c;height:16px;line-height:16px;white-space:nowrap}
        .bar{width:100%;max-width:34px;background:linear-gradient(180deg,#f0d478 0%,#d4af37 45%,rgba(143,114,35,.5) 100%);border-radius:6px 6px 2px 2px;box-shadow:0 0 14px rgba(212,175,55,.10);transition:filter .2s,box-shadow .2s}
        .bar.zero{background:rgba(255,255,255,.06);box-shadow:none;border-radius:2px}
        .bar-wrap:hover .bar{filter:brightness(1.18);box-shadow:0 0 22px rgba(212,175,55,.35)}
        .bar-lbl{font-size:9px;color:rgba(255,255,255,.5);font-family:'DM Mono',monospace;white-space:nowrap;margin-top:6px}
        .bar-wrap.today .bar-lbl{color:#e3c05c;font-weight:700}
        @media(max-width:768px){.bar-chart{gap:4px}.bar-lbl{font-size:7px}.bar-amt{font-size:8px}}
        .hm-nav{display:flex;align-items:center;justify-content:space-between;margin-bottom:14px}
        .hm-nav-btn{background:none;border:none;font-size:22px;cursor:pointer;padding:0 4px;line-height:1;width:32px}
        .hm-nav-center{text-align:center}
        .hm-nav-label{font-family:'DM Mono',monospace;font-size:12px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:#fff}
        .hm-nav-total{font-family:'DM Mono',monospace;font-size:20px;color:#e3c05c;font-weight:700;margin-top:2px}
        .hm-day-header{display:grid;grid-template-columns:repeat(7,1fr);gap:3px;margin-bottom:6px}
        .hm-day-lbl{text-align:center;font-family:'DM Mono',monospace;font-size:10px;color:rgba(255,255,255,.5);padding-bottom:4px}
        .hm-week{display:flex;align-items:center;gap:8px;margin-bottom:3px}
        .hm-days{display:grid;grid-template-columns:repeat(7,1fr);gap:3px;flex:1}
        .hm-cell{height:54px;border-radius:5px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;cursor:pointer}
        .hm-cell-num{font-family:'DM Mono',monospace;font-size:14px;font-weight:700;line-height:1}
        .hm-cell-amt{font-family:'DM Mono',monospace;font-size:13px;font-weight:800;color:#ffffff;line-height:1;letter-spacing:.3px;text-shadow:0 1px 2px rgba(0,0,0,.4)}
        .hm-week-total{width:64px;text-align:right;font-family:'DM Mono',monospace;font-size:12px;color:#fff;font-weight:600;cursor:pointer}
        .hm-stats{display:flex;gap:0;padding-top:16px;border-top:1px solid rgba(255,255,255,.04);justify-content:center;flex-wrap:wrap}
        .hm-stat{display:flex;flex-direction:column;align-items:center;padding:0 28px;border-right:1px solid rgba(255,255,255,.06)}
        .hm-stat:last-child{border-right:none}
        .hm-stat-label{font-size:9px;color:#fff;text-transform:uppercase;letter-spacing:1.5px;margin-bottom:6px;opacity:.55;font-weight:700;text-align:center}
        .hm-stat-value{font-family:'DM Mono',monospace;font-size:20px;color:#fff;text-align:center}
        .hm-stat-sub{font-size:10px;color:rgba(255,255,255,.55);text-align:center;margin-top:2px}
        .hm-stat-value.streak{font-family:'DM Mono',monospace;font-size:20px;background:linear-gradient(135deg,#d4af37 0%,#e3c05c 40%,#f0d478 70%,#e3c05c 100%);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;color:transparent;filter:drop-shadow(0 0 6px rgba(212,175,55,.4))}
        .hm-month-stats{display:flex;gap:0;padding:14px 0 4px;border-top:1px solid rgba(255,255,255,.04);margin-top:14px;justify-content:center;flex-wrap:wrap}
        .hm-month-stat{display:flex;flex-direction:column;align-items:center;padding:0 24px;border-right:1px solid rgba(255,255,255,.06)}
        .hm-month-stat:last-child{border-right:none}
        .hm-month-stat-label{font-size:9px;color:#fff;text-transform:uppercase;letter-spacing:1.5px;margin-bottom:5px;opacity:.45;font-weight:700;text-align:center}
        .hm-month-stat-value{font-family:'DM Mono',monospace;font-size:16px;color:#fff;text-align:center}
        .hm-month-stat-sub{font-size:10px;color:rgba(255,255,255,.45);text-align:center;margin-top:2px}
        @media(max-width:768px){.hm-stat{padding:0 14px}.hm-stats{gap:0}.hm-month-stat{padding:0 12px}}
        .records-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:14px}
        .rec-card{background:rgba(236,252,240,.025);border:1px solid rgba(255,255,255,.05);border-radius:12px;padding:16px 18px}
        .rec-label{font-size:10px;color:#fff;letter-spacing:1px;text-transform:uppercase;margin-bottom:4px;opacity:.7}
        .rec-badge{display:inline-block;font-size:9px;font-family:'DM Mono',monospace;background:rgba(212,175,55,.08);border:1px solid rgba(212,175,55,.2);color:rgba(255,255,255,.7);padding:2px 7px;border-radius:4px;margin-bottom:8px}
        .rec-value{font-family:'DM Mono',monospace;font-size:24px;color:#fff}
        .rec-sub{font-size:10px;color:rgba(255,255,255,.7);margin-top:3px}
        .section-label{font-size:10px;font-weight:700;letter-spacing:2px;color:#fff;text-transform:uppercase;margin-bottom:10px;opacity:.8}
        .month-header{display:flex;align-items:center;gap:12px;padding:14px 0 8px}
        .month-header-text{font-family:'DM Mono',monospace;font-size:10px;font-weight:600;letter-spacing:2px;text-transform:uppercase;color:#e3c05c;white-space:nowrap}
        .month-header-line{flex:1;height:1px;background:rgba(212,175,55,.2)}
        .month-total{font-family:'DM Mono',monospace;font-size:10px;color:rgba(255,255,255,.7);white-space:nowrap}
        .deal-row{display:flex;align-items:center;justify-content:space-between;padding:9px 0;border-bottom:1px solid rgba(255,255,255,.04)}
        .deal-row:last-child{border-bottom:none}
        .deal-date{font-size:12px;color:rgba(255,255,255,.8)}
        .deal-right{display:flex;align-items:center;gap:10px}
        .deal-amount{font-family:'DM Mono',monospace;font-size:13px;font-weight:500;color:#e3c05c}
        .deal-link{font-size:10px;color:rgba(227,192,92,.6);font-family:'DM Mono',monospace;letter-spacing:.5px;text-decoration:none;border:1px solid rgba(212,175,55,.2);border-radius:3px;padding:2px 7px;transition:all .15s}
        .deal-link:hover{color:#f0d478;border-color:rgba(212,175,55,.5)}
        .show-more-btn{width:100%;padding:12px;background:transparent;border:1px solid rgba(255,255,255,.07);border-radius:8px;color:rgba(255,255,255,.7);font-family:'DM Sans',sans-serif;font-size:12px;font-weight:600;cursor:pointer;margin-top:8px}
        .show-more-btn:hover{background:rgba(255,255,255,.03)}
        .lb-header-row{display:flex;align-items:center;padding:8px 20px;border-bottom:1px solid rgba(255,255,255,.05);gap:12px}
        .lb-header-text{font-size:9px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:rgba(255,255,255,.6)}
        .lb-row{display:flex;align-items:center;padding:11px 20px;border-bottom:1px solid rgba(255,255,255,.03);gap:12px;transition:background .15s}
        .lb-row:last-child{border-bottom:none}
        .lb-row:hover{background:rgba(212,175,55,.04)}
        .lb-row.you{background:rgba(212,175,55,.08);border-left:2px solid rgba(212,175,55,.55)}
        .lb-rank{font-family:'DM Mono',monospace;font-size:12px;color:rgba(255,255,255,.7);width:28px;text-align:center;flex-shrink:0}
        .lb-avatar{width:28px;height:28px;border-radius:50%;overflow:hidden;flex-shrink:0;background:rgba(255,255,255,.05);display:flex;align-items:center;justify-content:center;font-family:'DM Mono',monospace;font-size:11px;color:rgba(255,255,255,.5)}
        .lb-avatar img{width:100%;height:100%;object-fit:cover;display:block}
        .lb-name{flex:1;font-size:13px;font-weight:500;color:#fff}
        .you-badge{font-size:9px;font-weight:700;background:rgba(212,175,55,.14);color:#e3c05c;border:1px solid rgba(212,175,55,.3);padding:1px 6px;border-radius:3px;margin-left:8px;letter-spacing:.5px}
        .lb-deals{font-size:11px;color:rgba(255,255,255,.7);margin-right:12px;font-family:'DM Mono',monospace}
        .lb-total{font-family:'DM Mono',monospace;font-size:13px;color:#fff;font-weight:500}
        .agency-header{display:flex;align-items:flex-start;justify-content:space-between;margin-bottom:14px;flex-wrap:wrap;gap:12px}
        .agency-role-badge{font-size:10px;font-weight:700;padding:3px 10px;border-radius:4px;letter-spacing:1px;text-transform:uppercase;margin-top:6px;display:inline-block;background:rgba(212,175,55,.08);color:#f0d478;border:1px solid rgba(212,175,55,.3)}
        .agency-controls{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
        .agency-stat-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:14px}
        .date-range{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
        .date-input{background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.07);border-radius:7px;color:#fff;font-family:'DM Mono',monospace;font-size:11px;padding:6px 10px;outline:none;color-scheme:dark}
        .agency-header-logo{width:64px;height:64px;border-radius:12px;overflow:hidden;background:rgba(255,255,255,.03);border:1px solid rgba(212,175,55,.2);flex-shrink:0;display:flex;align-items:center;justify-content:center}
        .agency-header-logo img{width:100%;height:100%;object-fit:contain;padding:6px}
        .period-nav{display:flex;align-items:center;justify-content:center;gap:18px;margin-bottom:14px;padding:12px 18px;background:rgba(236,252,240,.02);border:1px solid rgba(255,255,255,.05);border-radius:10px}
        .period-nav-btn{background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.07);color:#fff;font-size:18px;cursor:pointer;width:32px;height:32px;line-height:1;border-radius:6px;display:flex;align-items:center;justify-content:center;transition:all .15s;padding:0}
        .period-nav-btn:hover:not(:disabled){background:rgba(212,175,55,.1);border-color:rgba(212,175,55,.3)}
        .period-nav-btn:disabled{cursor:default;opacity:.25}
        .period-nav-label{font-family:'DM Mono',monospace;font-size:12px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:#fff;min-width:200px;text-align:center}
        .period-nav-current{font-size:9px;color:#e3c05c;font-weight:700;letter-spacing:1.5px;margin-left:8px;padding:2px 6px;background:rgba(212,175,55,.12);border-radius:3px}
        .tooltip{position:fixed;background:#0b1710;border:1px solid rgba(212,175,55,.35);border-radius:8px;padding:8px 12px;font-size:11px;font-family:'DM Mono',monospace;color:#fff;pointer-events:none;z-index:9999;white-space:nowrap;box-shadow:0 4px 24px rgba(0,0,0,.6)}
        .tooltip-date{color:rgba(255,255,255,.6);font-size:10px;margin-bottom:3px}
        .tooltip-amount{color:#e3c05c;font-weight:500}
        @media(max-width:768px){
          html,body{overflow-x:hidden}
          .content{padding:12px;width:100%;max-width:100%}
          .header{padding:0 12px;gap:8px}
          .brand-name{display:none}
          .user-chip{padding:3px 10px 3px 3px;font-size:11px;max-width:130px}
          .user-chip span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
          .stat-grid{grid-template-columns:repeat(2,1fr);gap:8px}
          .stat-card{padding:14px 14px}
          .stat-value{font-size:22px}
          .records-grid{grid-template-columns:1fr}
          .agency-stat-grid{grid-template-columns:repeat(2,1fr);gap:8px}
          .period-nav-label{min-width:120px;font-size:10px}
          .agency-header-logo{width:48px;height:48px}
          .agency-header{margin-bottom:10px}
          .agency-controls{width:100%}
          .agency-controls .pills{width:100%;justify-content:flex-start}
          .hm-week{gap:0}
          .hm-days{gap:2px}
          .hm-day-header{gap:2px}
          .hm-cell{height:44px;border-radius:4px}
          .hm-cell-num{font-size:12px}
          .hm-cell-amt{font-size:10px}
          .hm-week-total{display:none}
          .ticker-item{padding:0 14px;gap:6px}
          .ticker-avatar{width:20px;height:20px}
          .card{padding:14px}
        }
        .ticker-wrap{width:100%;background:rgba(16,31,21,0.85);padding-left:76px;border-bottom:1px solid rgba(255,255,255,0.05);overflow:hidden;height:38px;display:flex;align-items:center;position:sticky;top:60px;z-index:190;backdrop-filter:blur(20px)}
        .ticker-track{display:flex;align-items:center;gap:0;white-space:nowrap;animation:ticker-scroll linear infinite}
        @keyframes ticker-scroll{0%{transform:translateX(0)}100%{transform:translateX(-50%)}}
        .ticker-live{position:absolute;left:0;top:0;bottom:0;z-index:3;display:flex;align-items:center;gap:7px;padding:0 18px 0 16px;background:linear-gradient(90deg,rgba(16,31,21,1) 68%,rgba(16,31,21,0));font-family:'DM Mono',monospace;font-size:10px;font-weight:700;letter-spacing:2.5px;color:#e3c05c}
        .live-dot{width:7px;height:7px;border-radius:50%;background:#e3c05c;animation:pulse-dot 1.6s ease-in-out infinite}
        .ticker-item{display:inline-flex;align-items:center;gap:8px;padding:0 22px;font-family:'DM Mono',monospace;font-size:11px;border-right:1px solid rgba(255,255,255,0.06);height:38px;transition:background .3s}
        .ticker-name{color:rgba(255,255,255,0.85);font-weight:500}
        .ticker-amount{font-weight:800;font-size:12px;letter-spacing:.3px;background:linear-gradient(135deg,#d4af37 0%,#e3c05c 35%,#f0d478 65%,#e3c05c 100%);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;color:transparent;filter:drop-shadow(0 0 1px rgba(212,175,55,.35))}
        .ticker-time{color:#ffffff;font-size:11px;font-weight:600;letter-spacing:.2px}
        .ticker-dot{width:6px;height:6px;border-radius:50%;background:#d4af37;opacity:0.45;flex-shrink:0;transition:all .3s}
        .ticker-avatar{width:22px;height:22px;border-radius:50%;object-fit:cover;flex-shrink:0;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.06)}
        .ticker-item.recent{background:radial-gradient(ellipse at center,rgba(212,175,55,0.14) 0%,transparent 75%)}
        .ticker-item.recent .ticker-amount{background:linear-gradient(135deg,#e3c05c 0%,#f0d478 50%,#faecc0 100%);-webkit-background-clip:text;background-clip:text;filter:drop-shadow(0 0 8px rgba(240,212,120,.7))}
        .ticker-item.recent .ticker-name{color:#fff}
        .ticker-item.recent .ticker-dot{background:#e3c05c;opacity:1;animation:pulse-dot 1.8s ease-in-out infinite}
        .ticker-item.recent .ticker-avatar{border-color:rgba(212,175,55,.55);box-shadow:0 0 10px rgba(212,175,55,.45)}
        @keyframes pulse-dot{0%,100%{box-shadow:0 0 4px rgba(212,175,55,.6);opacity:1}50%{box-shadow:0 0 14px rgba(240,212,120,.95);opacity:.7}}
      `}</style>

      {tooltip && (
        <div className="tooltip" style={{left:tooltip.x+14,top:tooltip.y-48}}>
          <div className="tooltip-date">{tooltip.date}</div>
          <div className="tooltip-amount">{tooltip.amount}</div>
        </div>
      )}

      <header className="header">
        <div className="brand">
          <div className="brand-logo"><img src="/logo.png" alt="Elite Capital" /></div>
          <span className="brand-name">Elite Capital Sales</span>
        </div>
        <div className="nav-tabs">
          <button className={`nav-tab ${tab==='personal'?'active':''}`} onClick={()=>setTab('personal')}>Personal</button>
          <button className={`nav-tab ${tab==='leaderboard'?'active':''}`} onClick={()=>setTab('leaderboard')}>Leaderboard</button>
          {isOwner && <button className={`nav-tab owner-gold ${tab==='agency'?'active':''}`} onClick={()=>setTab('agency')}>Agency</button>}
        </div>
        <div style={{display:'flex',alignItems:'center',gap:8}}>
          <button className="refresh-btn" title="Refresh roles" onClick={async()=>{await fetch('/api/auth/refresh',{method:'POST'});window.location.reload();}}>↻</button>
          <div className="user-chip">
            <div className="user-avatar"><img src={user.avatar} alt="" onError={e=>e.target.style.display='none'}/></div>
            <span>{user.display_name}</span>
          </div>
        </div>
      </header>

      {tickerDeals.length >= 10 && <DealTicker deals={tickerDeals} />}

      {tab==='personal' && (
        <div className="content">
          <div className="period-row">
            <div className="page-title">Your Production</div>
            <div className="pills">
              {['all','today','week','month','year'].map(p=>(
                <button key={p} className={`pill ${period===p?'active':''}`} onClick={()=>setPeriod(p)}>
                  {p==='year'?'YTD':p.charAt(0).toUpperCase()+p.slice(1)}
                </button>
              ))}
            </div>
          </div>
          <div className="stat-grid">
            <div className="stat-card"><div className="stat-label">Total Production</div><div className="stat-value gold">{fmt(total)}</div></div>
            <div className="stat-card"><div className="stat-label">Deals Written</div><div className="stat-value">{count}</div></div>
            <div className="stat-card"><div className="stat-label">Avg Deal Size</div><div className="stat-value">{fmt(avg)}</div></div>
            <div className="stat-card"><div className="stat-label">Your Rank</div><div className="stat-value">{myRank||'—'}</div><div className="stat-sub">of {leaderboard.length} agents</div></div>
          </div>
          <div className="card">
            <div className="card-header"><div className="card-title">Production Heatmap</div></div>
            <MonthHeatmap dailyMap={dailyMap} setTooltip={setTooltip} allTimeTotal={allTimeTotal} activeDays={activeDays} bestDay={bestDay} currentStreak={currentStreak} bestStreak={bestStreak}/>
          </div>
          <div className="card">
            <BarChart deals={filtered} setTooltip={setTooltip}/>
          </div>
          <div className="section-label">Records</div>
          <div className="records-grid">
            <div className="rec-card"><div className="rec-label">Biggest Deal</div><div className="rec-badge">ALL-TIME</div><div className="rec-value">{fmt(biggest)}</div></div>
            <div className="rec-card"><div className="rec-label">Best Day</div><div className="rec-badge">ALL-TIME</div><div className="rec-value">{bestDay?fmt(bestDay[1]):'$0'}</div><div className="rec-sub">{bestDay?new Date(bestDay[0]+'T12:00:00').toLocaleDateString('en-US',{weekday:'long',month:'short',day:'numeric'}):'—'}</div></div>
            <div className="rec-card"><div className="rec-label">Total All-Time</div><div className="rec-badge">ALL-TIME</div><div className="rec-value">{fmt(allTimeTotal)}</div><div className="rec-sub">{deals.length} deals</div></div>
          </div>
          <div className="section-label">Recent Deals</div>
          <div className="card" style={{padding:'0 20px'}}>
            {Object.entries(groupedDeals).map(([month,mDeals])=>{
              const mTotal=mDeals.reduce((s,d)=>s+parseFloat(d.amount),0);
              return (
                <div key={month}>
                  <div className="month-header">
                    <div className="month-header-text">{month}</div>
                    <div className="month-header-line"/>
                    <div className="month-total">{fmt(mTotal)} · {mDeals.length} deals</div>
                  </div>
                  {mDeals.map((d,i)=>(
                    <div key={i} className="deal-row">
                      <span className="deal-date">{fmtDate(d.posted_at)}</span>
                      <div className="deal-right">
                        <span className="deal-amount">{fmt(parseFloat(d.amount))}</span>
                        {d.message_url&&<a href={d.message_url.replace('https://discord.com','discord://discord.com')} onClick={e=>{e.preventDefault();const a=d.message_url.replace('https://discord.com','discord://discord.com');window.location.href=a;setTimeout(()=>window.open(d.message_url,'_blank'),1500);}} className="deal-link">VIEW ↗</a>}
                      </div>
                    </div>
                  ))}
                </div>
              );
            })}
            {deals.length===0&&<div style={{padding:'20px 0',textAlign:'center',color:'rgba(255,255,255,.5)',fontSize:13}}>No deals yet</div>}
            {deals.length>30&&<button className="show-more-btn" onClick={()=>setShowAllDeals(!showAllDeals)}>{showAllDeals?'Show Less':`Show All ${deals.length} Deals`}</button>}
          </div>
        </div>
      )}

      {tab==='leaderboard' && (
        <div className="content">
          <div className="period-row">
            <div className="page-title">The Elite Capital Leaderboard</div>
            <div className="pills">
              {['today','week','month','year','all'].map(p=>(
                <button key={p} className={`pill ${lbPeriod===p?'active':''}`} onClick={()=>setLbPeriod(p)}>
                  {p==='year'?'YTD':p.charAt(0).toUpperCase()+p.slice(1)}
                </button>
              ))}
            </div>
          </div>
          <div className="card" style={{padding:0}}>
            <div className="lb-header-row">
              <div style={{width:28}}/><div style={{width:28}}/>
              <div className="lb-header-text" style={{flex:1}}>Agent</div>
              <div className="lb-header-text" style={{marginRight:12}}>Deals</div>
              <div className="lb-header-text">Production</div>
            </div>
            <Leaderboard data={leaderboard} currentUser={user}/>
          </div>
        </div>
      )}

      {tab==='agency' && isOwner && (
        <div className="content">
          <div className="agency-header">
            <div style={{display:'flex',alignItems:'center',gap:16}}>
              <div className="agency-header-logo"><img src="/logo.png" alt=""/></div>
              <div>
                <div className="page-title">Elite Capital</div>
                <div className="agency-role-badge">{OWNER_ROLE_LABEL}</div>
              </div>
            </div>
            <div className="agency-controls">
              <div className="pills">
                {['today','week','month','year','all','custom'].map(p=>(
                  <button key={p} className={`pill ${agencyPeriod===p?'active':''}`} onClick={()=>setAgencyPeriod(p)}>
                    {p==='year'?'YTD':p.charAt(0).toUpperCase()+p.slice(1)}
                  </button>
                ))}
              </div>
              {agencyPeriod==='custom'&&(
                <div className="date-range">
                  <input type="date" className="date-input" value={agencyCustomStart} onChange={e=>setAgencyCustomStart(e.target.value)}/>
                  <span style={{color:'#fff',fontSize:12}}>to</span>
                  <input type="date" className="date-input" value={agencyCustomEnd} onChange={e=>setAgencyCustomEnd(e.target.value)}/>
                </div>
              )}
            </div>
          </div>

          {['today','week','month'].includes(agencyPeriod) && agencyPeriodLabel && (
            <div className="period-nav">
              <button className="period-nav-btn" onClick={() => setAgencyDateOffset(o => o - 1)} aria-label="Previous">‹</button>
              <div className="period-nav-label">
                {agencyPeriodLabel}
                {agencyDateOffset === 0 && <span className="period-nav-current">NOW</span>}
              </div>
              <button className="period-nav-btn" onClick={() => agencyDateOffset < 0 && setAgencyDateOffset(o => o + 1)} disabled={agencyDateOffset >= 0} aria-label="Next">›</button>
            </div>
          )}

          {agencyLoading?(
            <div style={{textAlign:'center',padding:'60px 0',color:'rgba(255,255,255,.5)',fontSize:13}}>Loading...</div>
          ):agencyData&&!agencyData.error?(
            <>
              <div className="agency-stat-grid">
                <div className="stat-card"><div className="stat-label">Total Production</div><div className="stat-value gold">{fmt(agencyData.summary?.total_production||0)}</div></div>
                <div className="stat-card"><div className="stat-label">Total Deals</div><div className="stat-value">{agencyData.summary?.total_deals||0}</div></div>
                <div className="stat-card"><div className="stat-label">Active Agents</div><div className="stat-value">{agencyData.summary?.agent_count||0}</div></div>
              </div>

              <div className="card">
                <div className="card-header"><div className="card-title">Production Heatmap</div></div>
                <MonthHeatmap key={`${agencyPeriod}-${agencyDateOffset}`} dailyMap={agencyDailyMap} setTooltip={setTooltip} defaultMo={agencyPeriod === 'month' ? agencyDateOffset : 0}/>
              </div>

              <div className="card" style={{padding:0}}>
                <div className="lb-header-row">
                  <div style={{width:28}}/><div style={{width:28}}/>
                  <div className="lb-header-text" style={{flex:1}}>Agent</div>
                  <div className="lb-header-text" style={{marginRight:12}}>Deals</div>
                  <div className="lb-header-text">Production</div>
                </div>
                <Leaderboard data={agencyData.leaderboard||[]} currentUser={user}/>
              </div>
            </>
          ):(
            <div style={{textAlign:'center',padding:'60px 0',color:'rgba(255,255,255,.5)',fontSize:13}}>
              {agencyData?.error==='Not an agency owner'?'Role not detected — refresh your session.':agencyData?.error||'No data available'}
            </div>
          )}
        </div>
      )}
    </>
  );
}

// Renamed vars to avoid Next.js minifier crash (m/h/d → diffMins/diffHrs/diffDays)
function timeAgo(iso) {
  const diffMs = Date.now() - new Date(iso).getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHrs = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHrs / 24);
  if (diffDays > 0) return diffDays + 'd ago';
  if (diffHrs > 0) return diffHrs + 'h ago';
  if (diffMins > 0) return diffMins + 'm ago';
  return 'just now';
}

function DealTicker({ deals }) {
  // Only mounts once 10+ deals are logged (see render gate above),
  // so it always scrolls and the seamless-loop doubling stays off-screen.
  const items = [...deals, ...deals];
  const speed = Math.max(deals.length * 3, 35);
  const now = Date.now();
  return (
    <div className="ticker-wrap">
      <div className="ticker-track" style={{animationDuration: `${speed}s`}}>
        {items.map((deal, i) => {
          const ageMs = now - new Date(deal.posted_at).getTime();
          const isRecent = ageMs >= 0 && ageMs < 3600 * 1000;
          const avatar = deal.avatar || null;
          return (
            <div key={i} className={`ticker-item ${isRecent ? 'recent' : ''}`}>
              <div className="ticker-dot" />
              {avatar && (
                <img className="ticker-avatar" src={avatar} alt="" onError={e=>{e.target.style.display='none';}}/>
              )}
              <span className="ticker-name">{deal.display_name || 'Agent'}</span>
              <span className="ticker-amount">{fmt(parseFloat(deal.amount))}</span>
              <span className="ticker-time">{timeAgo(deal.posted_at)}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function BarChart({ deals, setTooltip }) {
  // Fixed 14-day window ending today (ET), empty days included —
  // one deal renders as one proportionate gold bar, not a wall.
  const daily = {};
  deals.forEach(d => {
    const k = ymdLocal(new Date(new Date(d.posted_at).toLocaleString('en-US', { timeZone: 'America/New_York' })));
    if (!daily[k]) daily[k]={total:0,count:0};
    daily[k].total+=parseFloat(d.amount); daily[k].count++;
  });
  const anchor = getEasternNow(); anchor.setHours(12,0,0,0);
  const days = [];
  for (let i=13;i>=0;i--) {
    const d = new Date(anchor); d.setDate(d.getDate()-i);
    const key = ymdLocal(d);
    days.push({
      key,
      label: d.toLocaleDateString('en-US',{month:'short',day:'numeric'}),
      val: daily[key]?.total||0,
      count: daily[key]?.count||0,
      isToday: i===0,
    });
  }
  const max = Math.max(...days.map(d=>d.val), 1);
  const windowTotal = days.reduce((s,d)=>s+d.val,0);
  const windowDeals = days.reduce((s,d)=>s+d.count,0);

  return (
    <>
      <div className="card-header">
        <div className="card-title">Production — Last 14 Days</div>
        {windowTotal > 0 && <div className="chart-total">{fmt(windowTotal)} <span>· {windowDeals} deal{windowDeals!==1?'s':''}</span></div>}
      </div>
      <div className="bar-chart">
        <div className="bar-grid"><div/><div/><div/><div/></div>
        {days.map(day => (
          <div key={day.key} className={`bar-wrap ${day.isToday?'today':''}`}
            onMouseMove={e=>setTooltip({x:e.clientX,y:e.clientY,date:day.label,amount:day.val>0?fmt(day.val):'No sales',deals:day.count})}
            onMouseLeave={()=>setTooltip(null)}>
            <div className="bar-amt">{day.val>0?'$'+fmtCompact(day.val):''}</div>
            <div className={`bar ${day.val===0?'zero':''}`} style={{height:day.val>0?`${Math.max((day.val/max)*100,6)}%`:'3px'}}/>
            <div className="bar-lbl">{day.label}</div>
          </div>
        ))}
      </div>
    </>
  );
}

function MonthHeatmap({ dailyMap, setTooltip, defaultMo = 0, allTimeTotal, activeDays, bestDay, currentStreak, bestStreak }) {
  const [mo, setMo] = React.useState(defaultMo);
  const prevDefaultMo = React.useRef(defaultMo);
  React.useEffect(() => {
    if (prevDefaultMo.current !== defaultMo) {
      prevDefaultMo.current = defaultMo;
      setMo(defaultMo);
    }
  }, [defaultMo]);
  const e = new Date(new Date().toLocaleString('en-US',{timeZone:'America/New_York'}));
  const yr = e.getFullYear(); const em = e.getMonth();
  const tDate = new Date(yr, em+mo, 1);
  const ty = tDate.getFullYear(); const tm = tDate.getMonth();
  const canBack = new Date(ty,tm-1,1) >= new Date(2026,0,1);
  const canFwd = mo < 0;
  const dim = new Date(ty,tm+1,0).getDate();
  const fdow = new Date(ty,tm,1).getDay();
  const mKey = `${ty}-${String(tm+1).padStart(2,'0')}`;

  const mEntries = Object.entries(dailyMap||{}).filter(([k])=>k.startsWith(mKey));
  const mTotal = mEntries.reduce((s,[,v])=>s+v,0);
  const mMax = mEntries.reduce((m,[,v])=>v>m?v:m, 1);
  const mActiveDays = mEntries.filter(([,v])=>v>0).length;
  const mBestEntry = [...mEntries].sort((a,b)=>b[1]-a[1])[0];
  const mAvg = mActiveDays > 0 ? mTotal / mActiveDays : 0;

  const todayKey = `${e.getFullYear()}-${String(e.getMonth()+1).padStart(2,'0')}-${String(e.getDate()).padStart(2,'0')}`;
  const cells = [];
  for(let i=0;i<fdow;i++) cells.push(null);
  for(let d=1;d<=dim;d++){
    const key=`${ty}-${String(tm+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
    cells.push({d,key,val:(dailyMap||{})[key]||0,today:key===todayKey});
  }
  while(cells.length%7!==0) cells.push(null);
  const weeks=[];
  for(let i=0;i<cells.length;i+=7) weeks.push(cells.slice(i,i+7));

  return (
    <div>
      <div className="hm-nav">
        <button className="hm-nav-btn" style={{color:canBack?'#fff':'rgba(255,255,255,.2)'}} onClick={()=>canBack&&setMo(o=>o-1)}>‹</button>
        <div className="hm-nav-center">
          <div className="hm-nav-label">{tDate.toLocaleDateString('en-US',{month:'long',year:'numeric'})}</div>
          {mTotal>0&&<div className="hm-nav-total">{fmt(mTotal)}</div>}
        </div>
        <button className="hm-nav-btn" style={{color:canFwd?'#fff':'rgba(255,255,255,.2)'}} onClick={()=>canFwd&&setMo(o=>o+1)}>›</button>
      </div>
      <div className="hm-day-header">
        {['S','M','T','W','T','F','S'].map((d,i)=><div key={i} className="hm-day-lbl">{d}</div>)}
      </div>
      {weeks.map((week,wi)=>{
        const wTotal=week.reduce((s,c)=>s+(c?.val||0),0);
        return (
          <div key={wi} className="hm-week">
            <div className="hm-days">
              {week.map((cell,ci)=>{
                if(!cell) return <div key={ci} className="hm-cell" style={{background:'transparent',cursor:'default'}}/>;
                const r=cell.val/mMax;
                const bg=cell.val===0?'rgba(255,255,255,.03)':r<0.25?'rgba(74,222,128,.16)':r<0.5?'rgba(74,222,128,.34)':r<0.75?'rgba(74,222,128,.55)':'rgba(212,175,55,.85)';
                const dateStr=new Date(ty,tm,cell.d).toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'});
                return (
                  <div key={ci} className="hm-cell" style={{background:bg,outline:cell.today?'1.5px solid rgba(212,175,55,.55)':'none'}}
                    onMouseMove={e=>setTooltip({x:e.clientX,y:e.clientY,date:dateStr,amount:cell.val>0?fmt(cell.val):'No sales',deals:0})}
                    onMouseLeave={()=>setTooltip(null)}>
                    <span className="hm-cell-num" style={{color:cell.val>0?'#fff':'rgba(255,255,255,.4)'}}>{cell.d}</span>
                    {cell.val>0&&<span className="hm-cell-amt">{fmtCompact(cell.val)}</span>}
                  </div>
                );
              })}
            </div>
            {wTotal>0?<div className="hm-week-total">{fmt(wTotal)}</div>:<div className="hm-week-total"/>}
          </div>
        );
      })}
      {mTotal > 0 && (
        <div className="hm-month-stats">
          <div className="hm-month-stat">
            <div className="hm-month-stat-label">Month Total</div>
            <div className="hm-month-stat-value">{fmt(mTotal)}</div>
          </div>
          <div className="hm-month-stat">
            <div className="hm-month-stat-label">Active Days</div>
            <div className="hm-month-stat-value">{mActiveDays}</div>
          </div>
          <div className="hm-month-stat">
            <div className="hm-month-stat-label">Avg Day</div>
            <div className="hm-month-stat-value">{fmt(mAvg)}</div>
          </div>
          <div className="hm-month-stat">
            <div className="hm-month-stat-label">Best Day</div>
            <div className="hm-month-stat-value">{mBestEntry ? fmt(mBestEntry[1]) : '—'}</div>
            {mBestEntry && <div className="hm-month-stat-sub">{new Date(mBestEntry[0]+'T12:00:00').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'})}</div>}
          </div>
        </div>
      )}
      {allTimeTotal !== undefined && (
        <div className="hm-stats">
          <div className="hm-stat"><div className="hm-stat-label">All-Time</div><div className="hm-stat-value">{fmt(allTimeTotal)}</div></div>
          <div className="hm-stat"><div className="hm-stat-label">Active Days</div><div className="hm-stat-value">{activeDays}</div></div>
          <div className="hm-stat"><div className="hm-stat-label">Best Day</div><div className="hm-stat-value">{bestDay?fmt(bestDay[1]):'$0'}</div><div className="hm-stat-sub">{bestDay?new Date(bestDay[0]+'T12:00:00').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'}):'—'}</div></div>
          <div className="hm-stat"><div className="hm-stat-label">Current Streak</div><div className="hm-stat-value streak">{currentStreak > 0 ? `${currentStreak} ${currentStreak === 1 ? 'day' : 'days'} 🔥` : '—'}</div></div>
          <div className="hm-stat"><div className="hm-stat-label">Best Streak</div><div className="hm-stat-value streak">{bestStreak > 0 ? `${bestStreak} ${bestStreak === 1 ? 'day' : 'days'}` : '—'}</div></div>
        </div>
      )}
    </div>
  );
}

function Leaderboard({ data, currentUser }) {
  const [showAll, setShowAll] = React.useState(false);
  const medals = ['👑','🥈','🥉'];
  const myIdx = data.findIndex(u=>u.discord_id===currentUser?.discord_id);
  const top10 = data.slice(0,10);
  const showCtx = myIdx>=10;
  const ctxRows = showCtx?data.slice(Math.max(10,myIdx-1),myIdx+2):[];
  const hiddenBefore = showCtx&&myIdx>11?myIdx-1-10:0;
  const hiddenAfter = showCtx&&myIdx+2<data.length?data.length-(myIdx+2):0;
  const Row = ({u,medal})=>(
    <div className={`lb-row ${u.discord_id===currentUser?.discord_id?'you':''}`}>
      <div className="lb-rank">{medal||u.rank}</div>
      <div className="lb-avatar">{u.avatar?<img src={u.avatar} alt="" onError={e=>e.target.style.display='none'}/>:u.display_name?.[0]}</div>
      <div className="lb-name">{u.display_name}{u.discord_id===currentUser?.discord_id&&<span className="you-badge">YOU</span>}</div>
      <div className="lb-deals">{u.count||0} deals</div>
      <div className="lb-total">{fmt(u.total)}</div>
    </div>
  );
  const visible = showAll?data:top10;
  return (
    <>
      {visible.map((u,i)=><Row key={u.discord_id} u={u} medal={medals[i]}/>)}
      {!showAll&&showCtx&&hiddenBefore>0&&<div style={{textAlign:'center',padding:'8px',fontSize:11,color:'rgba(255,255,255,.4)',borderBottom:'1px solid rgba(255,255,255,.03)'}}>— {hiddenBefore} agents —</div>}
      {!showAll&&ctxRows.map(u=><Row key={u.discord_id} u={u}/>)}
      {!showAll&&showCtx&&hiddenAfter>0&&<div style={{textAlign:'center',padding:'8px',fontSize:11,color:'rgba(255,255,255,.4)'}}>— {hiddenAfter} more —</div>}
      {data.length>10&&<div style={{textAlign:'center',padding:'12px',borderTop:'1px solid rgba(255,255,255,.04)'}}>
        <button onClick={()=>setShowAll(!showAll)} style={{background:'transparent',border:'1px solid rgba(255,255,255,.1)',borderRadius:6,color:'rgba(255,255,255,.7)',fontFamily:"'DM Sans',sans-serif",fontSize:12,fontWeight:600,padding:'7px 20px',cursor:'pointer'}}>
          {showAll?'Show Less':`Show All ${data.length} Agents`}
        </button>
      </div>}
      {data.length===0&&<div style={{padding:'24px',textAlign:'center',color:'rgba(255,255,255,.5)',fontSize:13}}>No data yet</div>}
    </>
  );
}

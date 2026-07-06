import Head from 'next/head';
import { useRouter } from 'next/router';

export default function Home() {
  const router = useRouter();
  const error = router.query.error;
  return (
    <>
      <Head>
        <title>Elite Capital — Agency Sales</title>
        <link rel="icon" href="/favicon.png" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,500;0,600;0,700;1,500;1,600&family=DM+Sans:wght@300;400;500;600&family=DM+Mono:wght@400;500&display=swap" rel="stylesheet" />
      </Head>
      <style jsx global>{`
        * { margin:0; padding:0; box-sizing:border-box; }
        body {
          background: radial-gradient(120% 90% at 50% 20%, #0b1710 0%, #050b07 72%) fixed;
          color:#f4f6f4; font-family:'DM Sans',sans-serif; min-height:100vh;
          display:flex; align-items:center; justify-content:center; overflow:hidden;
        }
        body::before {
          content:""; position:fixed; inset:0; pointer-events:none; opacity:.05; z-index:0;
          background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='140' height='140'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2'/%3E%3C/filter%3E%3Crect width='140' height='140' filter='url(%23n)'/%3E%3C/svg%3E");
        }
        .glow { position:fixed; width:700px; height:700px; border-radius:50%;
          background:radial-gradient(circle, rgba(212,175,55,0.05) 0%, transparent 65%);
          pointer-events:none; top:50%; left:50%; transform:translate(-50%,-50%); }
        .container { text-align:center; position:relative; z-index:1; padding:40px 20px; }
        .logo { width:210px; height:auto; margin-bottom:10px;
          filter: drop-shadow(0 18px 50px rgba(0,0,0,.6)); }
        .eyebrow { font-family:'DM Mono',monospace; font-size:11px; letter-spacing:5px;
          color:#5a6a5e; text-transform:uppercase; margin:6px 0 18px; }
        h1 { font-family:'Playfair Display',serif; font-weight:600; font-size:52px;
          letter-spacing:2px; line-height:1.05;
          background:linear-gradient(135deg,#fff 0%,#a8b3aa 100%);
          -webkit-background-clip:text; -webkit-text-fill-color:transparent; }
        .subtitle { font-family:'Playfair Display',serif; font-style:italic; font-weight:600;
          font-size:52px; letter-spacing:2px; line-height:1.15; margin-bottom:22px;
          background:linear-gradient(160deg,#f0d478 0%,#d4af37 45%,#8f7223 100%);
          -webkit-background-clip:text; -webkit-text-fill-color:transparent; }
        .desc { color:#7c8b80; font-size:14px; line-height:1.7; max-width:360px; margin:0 auto 40px; }
        .btn { display:inline-flex; align-items:center; gap:12px;
          background:rgba(212,175,55,0.07); color:#f4f6f4;
          border:1px solid rgba(212,175,55,0.30); padding:15px 36px; border-radius:10px;
          font-family:'DM Sans',sans-serif; font-size:13px; font-weight:600; cursor:pointer;
          text-decoration:none; letter-spacing:2px; text-transform:uppercase; transition:all .2s; }
        .btn:hover { background:rgba(212,175,55,0.14); transform:translateY(-2px);
          box-shadow:0 12px 40px rgba(212,175,55,0.18); }
        .btn svg { fill:#d4af37; }
        .error { margin-top:20px; font-size:13px; color:#ef4444; font-family:'DM Mono',monospace; }
        .footer { position:fixed; bottom:24px; left:0; right:0; text-align:center;
          font-size:11px; color:#39443c; font-family:'DM Mono',monospace; letter-spacing:3px; }
      `}</style>
      <div className="glow" />
      <div className="container">
        <img src="/logo.png" alt="Elite Capital" className="logo" />
        <div className="eyebrow">Producer Dashboard</div>
        <h1>Elite Capital</h1>
        <div className="subtitle">Agency Sales</div>
        <p className="desc">Track your production, pace the month, and watch the leaderboard move. Sign in with your Elite Capital Discord.</p>
        <a href="/api/auth/discord" className="btn" target="_blank" rel="noopener noreferrer">
          <svg width="20" height="20" viewBox="0 0 71 55"><path d="M60.1 4.9A58.5 58.5 0 0 0 45.6.9a40.7 40.7 0 0 0-1.8 3.6 54.1 54.1 0 0 0-16.2 0A39.5 39.5 0 0 0 25.8.9 58.4 58.4 0 0 0 11.2 5C1.6 19.3-1 33.2.3 46.9a58.9 58.9 0 0 0 17.9 9 44 44 0 0 0 3.8-6.2 38.3 38.3 0 0 1-6-2.9l1.4-1.1a42 42 0 0 0 36.2 0l1.5 1.1a38.3 38.3 0 0 1-6 2.9 44 44 0 0 0 3.8 6.2 58.7 58.7 0 0 0 17.9-9C72.2 31 69 17.2 60.1 4.9ZM23.7 38.5c-3.5 0-6.4-3.2-6.4-7.2s2.8-7.2 6.4-7.2c3.5 0 6.4 3.2 6.3 7.2 0 4-2.8 7.2-6.3 7.2Zm23.6 0c-3.5 0-6.4-3.2-6.4-7.2s2.8-7.2 6.4-7.2c3.5 0 6.4 3.2 6.3 7.2 0 4-2.8 7.2-6.3 7.2Z"/></svg>
          Log in with Discord
        </a>
        {error && <div className="error">⚠ {error === 'not_member' ? 'You must be in the Elite Capital server' : 'Login failed — try again'}</div>}
      </div>
      <div className="footer">ELITE CAPITAL — PRODUCERS ONLY</div>
    </>
  );
}

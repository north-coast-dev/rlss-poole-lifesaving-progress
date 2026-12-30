import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./supabase";

type Role = "trainer" | "parent" | "admin";
type Child = { id: string; first_name: string; last_name: string; active_award?: string; completed?: number; attendance_rate?: number };

function statusFor(p: number) { return p < 40 ? "red" : p < 80 ? "amber" : "green"; }

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<Role | null>(null);
  const [children, setChildren] = useState<Child[]>([]);
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("Connect Supabase to enable secure accounts and live records.");

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    async function load() {
      if (!supabase || !session?.user) return;
      setBusy(true);
      const { data: profile, error: profileError } = await supabase
        .from("profiles").select("role").eq("id", session.user.id).single();
      if (profileError) { setMessage(profileError.message); setBusy(false); return; }
      setRole(profile.role as Role);
      const { data, error } = await supabase.from("child_progress_summary").select("*").order("last_name");
      if (error) setMessage(error.message);
      else setChildren((data ?? []) as Child[]);
      setBusy(false);
    }
    load();
  }, [session]);

  async function signIn(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) { setMessage("Add your Supabase project URL and public anon key to .env.local first."); return; }
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setMessage(error ? error.message : "Signed in.");
    setBusy(false);
  }

  async function signOut() { if (supabase) await supabase.auth.signOut(); setRole(null); setChildren([]); }

  if (!session) return <main className="login-wrap">
    <section className="login card">
      <div className="brand"><img src="/rlss-poole-logo.jpeg" alt="RLSS Poole Lifeguard logo" /><div><h1>RLSS Poole</h1><strong>Lifesaving Progress</strong><p>Learn · Achieve · Be Safe</p></div></div>
      <h2>Welcome</h2><p className="muted">Sign in with your trainer, parent or administrator account.</p>
      <form onSubmit={signIn}>
        <label>Email<input type="email" required value={email} onChange={e=>setEmail(e.target.value)} /></label>
        <label>Password<input type="password" required value={password} onChange={e=>setPassword(e.target.value)} /></label>
        <button disabled={busy}>{busy ? "Please wait…" : "Sign in"}</button>
      </form><p className="notice">{message}</p>
      <p className="tiny">Accounts are created by an authorised administrator. Public self-registration is disabled.</p>
    </section>
  </main>;

  return <main className="app-shell">
    <header className="topbar"><div className="brand small"><img src="/rlss-poole-logo.jpeg" alt="" /><div><h1>RLSS Poole</h1><strong>Lifesaving Progress</strong></div></div><div className="user">{session.user.email} · {role ?? "Loading role"} <button className="secondary" onClick={signOut}>Sign out</button></div></header>
    <section className="content"><div className="heading"><div><p className="eyebrow">{role?.toUpperCase()} DASHBOARD</p><h2>Child progress</h2><p className="muted">{role === "parent" ? "Only children linked to your parent account are shown." : "Authorised platform-wide child overview."}</p></div><span className="pill">{children.length} children</span></div>
      {busy && <p>Loading records…</p>}
      {!busy && children.length === 0 && <div className="card empty">No child records are currently available to this account.</div>}
      <div className="child-grid">{children.map(child => {
        const pct = Math.round(((child.completed ?? 0) / 20) * 100);
        return <article className="card child" key={child.id}><div className="child-head"><div><h3>{child.first_name} {child.last_name}</h3><p className="muted">{child.active_award ?? "No active award assigned"}</p></div><span className={`traffic ${statusFor(pct)}`}>{statusFor(pct).toUpperCase()}</span></div><div className="progress-label"><b>{pct}%</b><span>{child.completed ?? 0} of 20 sections complete</span></div><div className="bar"><i className={statusFor(pct)} style={{width:`${pct}%`}} /></div><div className="child-foot"><span>Attendance</span><b>{child.attendance_rate ?? 0}%</b></div></article>;
      })}</div>
      {role === "trainer" || role === "admin" ? <p className="notice">Trainer/admin editing screens for award sections and attendance are the next implementation step. Access is enforced by database policies, not just by hiding buttons.</p> : <p className="notice">Parent accounts are read-only and restricted to their linked child records.</p>}
    </section>
  </main>;
}

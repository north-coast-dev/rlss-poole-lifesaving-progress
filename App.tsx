
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./supabase";

type Role = "trainer" | "parent" | "admin";

type Child = {
  id: string;
  full_name: string;
  active_award: string | null;
  completed_sections: number;
  attendance_rate: number | null;
};

function statusFor(percent: number) {
  return percent < 40 ? "red" : percent < 80 ? "amber" : "green";
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<Role | null>(null);
  const [organisationId, setOrganisationId] = useState<string | null>(null);
  const [children, setChildren] = useState<Child[]>([]);
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newChildName, setNewChildName] = useState("");
  const [newChildDob, setNewChildDob] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!supabase) return;

    supabase.auth.getSession().then(({ data }) => setSession(data.session));

    const { data } = supabase.auth.onAuthStateChange(
      (_event, next) => setSession(next)
    );

    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    async function load() {
      if (!supabase || !session?.user) return;

      setBusy(true);

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role, organisation_id")
        .eq("id", session.user.id)
        .single();

      if (profileError) {
        setMessage(profileError.message);
        setBusy(false);
        return;
      }

      setRole(profile.role as Role);
      setOrganisationId(profile.organisation_id);

      const { data, error } = await supabase
        .from("child_progress_summary")
        .select("*")
        .order("full_name");

      if (error) {
        setMessage(error.message);
      } else {
        setChildren((data ?? []) as Child[]);
      }

      setBusy(false);
    }

    void load();
  }, [session]);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!supabase) {
      setMessage("Supabase is not connected.");
      return;
    }

    setBusy(true);

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password
    });

    setMessage(error ? error.message : "Signed in.");
    setBusy(false);
  }

  async function addChild(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!supabase || role !== "admin") return;

    if (!organisationId) {
      setMessage("Your Admin account is not linked to an organisation.");
      return;
    }

    if (!newChildName.trim()) {
      setMessage("Please enter the child's name.");
      return;
    }

    setAdding(true);
    setMessage("");

    const childData: {
      full_name: string;
      organisation_id: string;
      date_of_birth?: string;
    } = {
      full_name: newChildName.trim(),
      organisation_id: organisationId
    };

    if (newChildDob) {
      childData.date_of_birth = newChildDob;
    }

    const { error } = await supabase
      .from("children")
      .insert(childData);

    if (error) {
      setMessage(error.message);
      setAdding(false);
      return;
    }

    const { data, error: refreshError } = await supabase
      .from("child_progress_summary")
      .select("*")
      .order("full_name");

    if (refreshError) {
      setMessage("Child saved, but dashboard refresh failed: " + refreshError.message);
    } else {
      setChildren((data ?? []) as Child[]);
      setNewChildName("");
      setNewChildDob("");
      setMessage("Child record added successfully.");
    }

    setAdding(false);
  }

  async function signOut() {
    if (supabase) await supabase.auth.signOut();
    setRole(null);
    setOrganisationId(null);
    setChildren([]);
  }

  if (!session) {
    return (
      <main className="login-wrap">
        <section className="login card">
          <div className="brand">
            <img src="/rlss-poole-logo.jpeg" alt="RLSS Poole Lifeguard logo" />
            <div>
              <h1>RLSS Poole</h1>
              <strong>Lifesaving Progress</strong>
              <p>Learn · Achieve · Be Safe</p>
            </div>
          </div>

          <h2>Welcome</h2>
          <p className="muted">
            Sign in with your trainer, parent or administrator account.
          </p>

          <form onSubmit={signIn}>
            <label>
              Email
              <input
                type="email"
                required
                value={email}
                onChange={event => setEmail(event.target.value)}
              />
            </label>

            <label>
              Password
              <input
                type="password"
                required
                value={password}
                onChange={event => setPassword(event.target.value)}
              />
            </label>

            <button disabled={busy}>
              {busy ? "Please wait…" : "Sign in"}
            </button>
          </form>

          <p className="notice">{message}</p>
          <p className="tiny">
            Accounts must be created by an authorised administrator.
            Public self-registration is disabled.
          </p>
        </section>
      </main>
    );
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand small">
          <img src="/rlss-poole-logo.jpeg" alt="" />
          <div>
            <h1>RLSS Poole</h1>
            <strong>Lifesaving Progress</strong>
          </div>
        </div>

        <div className="user">
          {session.user.email} · {role ?? "Loading role"}
          <button className="secondary" onClick={signOut}>
            Sign out
          </button>
        </div>
      </header>

      <section className="content">
        <div className="heading">
          <div>
            <p className="eyebrow">{role?.toUpperCase()} DASHBOARD</p>
            <h2>Child progress</h2>
            <p className="muted">
              {role === "parent"
                ? "Only children linked to your parent account are shown."
                : "Authorised platform-wide child overview."}
            </p>
          </div>

          <span className="pill">{children.length} children</span>
        </div>

        {role === "admin" && (
          <section className="card">
            <h2>Add Child</h2>
            <p className="muted">
              Create a child record in the RLSS Poole organisation.
            </p>

            <form onSubmit={addChild}>
              <label>
                Child's name
                <input
                  type="text"
                  required
                  value={newChildName}
                  onChange={event => setNewChildName(event.target.value)}
                  placeholder="Enter test name"
                />
              </label>

              <label>
                Date of birth (optional)
                <input
                  type="date"
                  value={newChildDob}
                  onChange={event => setNewChildDob(event.target.value)}
                />
              </label>

              <button disabled={adding}>
                {adding ? "Adding…" : "Add Child"}
              </button>
            </form>
          </section>
        )}

        {message && <p className="notice">{message}</p>}

        {busy && <p>Loading records…</p>}

        {!busy && children.length === 0 && (
          <div className="card empty">
            No child records are currently available to this account.
          </div>
        )}

        <div className="child-grid">
          {children.map(child => {
            const completed = child.completed_sections ?? 0;
            const percent = Math.round((completed / 20) * 100);
            const status = statusFor(percent);

            return (
              <article className="card child" key={child.id}>
                <div className="child-head">
                  <div>
                    <h3>{child.full_name}</h3>
                    <p className="muted">
                      {child.active_award ?? "No active award assigned"}
                    </p>
                  </div>
                  <span className={`traffic ${status}`}>
                    {status.toUpperCase()}
                  </span>
                </div>

                <div className="progress-label">
                  <b>{percent}%</b>
                  <span>{completed} of 20 sections complete</span>
                </div>

                <div className="bar">
                  <i className={status} style={{ width: `${percent}%` }} />
                </div>

                <div className="child-foot">
                  <span>Attendance</span>
                  <b>{child.attendance_rate ?? 0}%</b>
                </div>
              </article>
            );
          })}
        </div>

        {role === "trainer" || role === "admin" ? (
          <p className="notice">
            Further trainer and administrator features are still being developed.
            Database permissions must be independently tested before launch.
          </p>
        ) : (
          <p className="notice">
            Parent accounts are read-only and restricted to linked child records.
          </p>
        )}
      </section>
    </main>
  );
}

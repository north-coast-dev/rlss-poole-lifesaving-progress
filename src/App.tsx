
import { useEffect, useState, type FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./supabase";

type Role = "admin" | "trainer" | "parent";

type Child = {
  id: string;
  full_name: string;
  active_award: string | null;
  completed_sections: number | null;
  attendance_rate: number | null;
};

function statusFor(percent: number) {
  if (percent < 40) return "Red";
  if (percent < 80) return "Amber";
  return "Green";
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

  async function loadChildren() {
    const { data, error } = await supabase
      .from("child_progress_summary")
      .select("*");

    if (error) {
      setMessage(error.message);
      return;
    }

    setChildren((data ?? []) as Child[]);
  }

  async function loadProfile(currentSession: Session) {
    setMessage("");

    const { data, error } = await supabase
      .from("profiles")
      .select("role, organisation_id")
      .eq("id", currentSession.user.id)
      .single();

    if (error || !data) {
      setRole(null);
      setMessage("Your user profile could not be loaded. Please check your administrator account setup.");
      return;
    }

    setRole(data.role as Role);
    setOrganisationId(data.organisation_id);

    await loadChildren();
  }

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      if (data.session) {
        loadProfile(data.session);
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, newSession) => {
        setSession(newSession);
        if (newSession) {
          loadProfile(newSession);
        } else {
          setRole(null);
          setOrganisationId(null);
          setChildren([]);
        }
      }
    );

    return () => listener.subscription.unsubscribe();
  }, []);

  async function signIn(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage("");

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) setMessage(error.message);
    setBusy(false);
  }

  async function addChild(event: FormEvent) {
    event.preventDefault();

    if (role !== "admin") {
      setMessage("Only an administrator can add children.");
      return;
    }

    if (!organisationId) {
      setMessage("Your administrator profile has no organisation assigned.");
      return;
    }

    if (!newChildName.trim()) {
      setMessage("Please enter the child's name.");
      return;
    }

    setAdding(true);
    setMessage("");

    const { error } = await supabase.from("children").insert({
      full_name: newChildName.trim(),
      organisation_id: organisationId,
      date_of_birth: newChildDob || null,
    });

    if (error) {
      setMessage(error.message);
    } else {
      setNewChildName("");
      setNewChildDob("");
      setMessage("Child added successfully.");
      await loadChildren();
    }

    setAdding(false);
  }

  async function signOut() {
    await supabase.auth.signOut();
  }

  const pageStyle = {
    maxWidth: "850px",
    margin: "0 auto",
    padding: "24px 16px",
    fontFamily: "Arial, sans-serif",
    color: "#172b4d",
  } as const;

  const cardStyle = {
    background: "#ffffff",
    border: "1px solid #d9e2ec",
    borderRadius: "12px",
    padding: "18px",
    marginBottom: "18px",
  } as const;

  const inputStyle = {
    display: "block",
    width: "100%",
    boxSizing: "border-box" as const,
    padding: "12px",
    marginTop: "6px",
    marginBottom: "14px",
    border: "1px solid #aab7c4",
    borderRadius: "7px",
    fontSize: "16px",
  };

  const buttonStyle = {
    background: "#123b66",
    color: "white",
    border: "0",
    borderRadius: "7px",
    padding: "12px 18px",
    fontSize: "16px",
    cursor: "pointer",
  };

  if (!session) {
    return (
      <main style={pageStyle}>
        <h1>RLSS Poole Lifesaving Progress</h1>
        <p>Sign in to view lifesaving progress.</p>

        <form onSubmit={signIn} style={cardStyle}>
          <label>
            Email address
            <input
              style={inputStyle}
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </label>

          <label>
            Password
            <input
              style={inputStyle}
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </label>

          <button style={buttonStyle} disabled={busy}>
            {busy ? "Signing in..." : "Sign in"}
          </button>

          {message && <p>{message}</p>}
        </form>
      </main>
    );
  }

  return (
    <main style={pageStyle}>
      <header style={{ ...cardStyle, background: "#123b66", color: "white" }}>
        <h1>RLSS Poole Lifesaving Progress</h1>
        <p>{role ? `${role.toUpperCase()} DASHBOARD` : "Loading account..."}</p>
        <button
          onClick={signOut}
          style={{ ...buttonStyle, background: "#f2c94c", color: "#172b4d" }}
        >
          Sign out
        </button>
      </header>

      {message && (
        <p style={{ ...cardStyle, background: "#fff8df" }}>{message}</p>
      )}

      {role === "admin" && (
        <section style={cardStyle}>
          <h2>Add Child</h2>
          <p>Add a child to your organisation.</p>

          <form onSubmit={addChild}>
            <label>
              Child's name
              <input
                style={inputStyle}
                value={newChildName}
                onChange={(event) => setNewChildName(event.target.value)}
                placeholder="Enter child's name"
                required
              />
            </label>

            <label>
              Date of birth (optional)
              <input
                style={inputStyle}
                type="date"
                value={newChildDob}
                onChange={(event) => setNewChildDob(event.target.value)}
              />
            </label>

            <button style={buttonStyle} disabled={adding}>
              {adding ? "Adding..." : "Add Child"}
            </button>
          </form>
        </section>
      )}

      <section style={cardStyle}>
        <h2>Child progress</h2>
        <p>Authorised platform-wide child overview.</p>
        <h3>{children.length} children</h3>

        {children.length === 0 ? (
          <p>No child records are currently available to this account.</p>
        ) : (
          children.map((child) => {
            const completed = child.completed_sections ?? 0;
            const percent = completed * 5;

            return (
              <article
                key={child.id}
                style={{
                  borderTop: "1px solid #d9e2ec",
                  padding: "14px 0",
                }}
              >
                <h3>{child.full_name}</h3>
                <p>Current award: {child.active_award ?? "Not assigned"}</p>
                <p>Completed sections: {completed} of 20</p>
                <p>Progress: {percent}%</p>
                <p>Status: {statusFor(percent)}</p>
                <p>
                  Attendance:{" "}
                  {child.attendance_rate == null
                    ? "Not available"
                    : `${child.attendance_rate}%`}
                </p>
              </article>
            );
          })
        )}
      </section>

      {role === "admin" || role === "trainer" ? (
        <p>Further trainer and administrator features are still being developed.</p>
      ) : role === "parent" ? (
        <p>Parent accounts are read-only and restricted to linked child records.</p>
      ) : null}
    </main>
  );
}

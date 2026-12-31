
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

type AwardSection = {
  id: string;
  section_id: string;
  section_number: number;
  award_id: string;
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
  const [selectedChild, setSelectedChild] = useState("");
  const [childAwardId, setChildAwardId] = useState("");
  const [sections, setSections] = useState<AwardSection[]>([]);
  const [completed, setCompleted] = useState<string[]>([]);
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

  async function loadChecklist(childId: string) {
    setMessage("");
    setSections([]);
    setCompleted([]);
    setChildAwardId("");

    const { data: childAward, error: awardError } = await supabase
      .from("child_awards")
      .select("id, award_id")
      .eq("child_id", childId)
      .limit(1)
      .maybeSingle();

    if (awardError) {
      setMessage(awardError.message);
      return;
    }

    if (!childAward) {
      setMessage("This child has no award assigned yet.");
      return;
    }

    setChildAwardId(childAward.id);

    const { data: sectionData, error: sectionError } = await supabase
      .from("award_sections")
      .select("id, section_id, section_number, award_id")
      .eq("award_id", childAward.award_id)
      .order("section_number");

    if (sectionError) {
      setMessage(sectionError.message);
      return;
    }

    setSections((sectionData ?? []) as AwardSection[]);

    const { data: completionData, error: completionError } =
      await supabase
        .from("section_completions")
        .select("id, section_id")
        .eq("child_award_id", childAward.id);

    if (completionError) {
      setMessage(completionError.message);
      return;
    }

    setCompleted(
      (completionData ?? []).map((item) => item.section_id)
    );
  }

  async function toggleSection(section: AwardSection) {
    if (!childAwardId) return;

    setBusy(true);
    setMessage("");

    const isComplete = completed.includes(section.id);

    if (isComplete) {
      const { error } = await supabase
        .from("section_completions")
        .delete()
        .eq("child_award_id", childAwardId)
        .eq("section_id", section.id);

      if (error) {
        setMessage(error.message);
      } else {
        setCompleted((previous) =>
          previous.filter((id) => id !== section.id)
        );
      }
    } else {
      const { error } = await supabase
        .from("section_completions")
        .insert({
          child_award_id: childAwardId,
          section_id: section.id,
        });

      if (error) {
        setMessage(error.message);
      } else {
        setCompleted((previous) => [...previous, section.id]);
      }
    }

    setBusy(false);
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
      setMessage("Your user profile could not be loaded.");
      return;
    }

    setRole(data.role as Role);
    setOrganisationId(data.organisation_id);
    await loadChildren();
  }

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      if (data.session) loadProfile(data.session);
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
          setSelectedChild("");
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

    if (role !== "admin" || !organisationId) return;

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

  const selected = children.find((child) => child.id === selectedChild);
  const percent = Math.round((completed.length / 20) * 100);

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
      <header style={{
        ...cardStyle,
        background: "#123b66",
        color: "white"
      }}>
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
          <form onSubmit={addChild}>
            <label>
              Child's name
              <input
                style={inputStyle}
                value={newChildName}
                onChange={(event) => setNewChildName(event.target.value)}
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
        <h3>{children.length} children</h3>

        <label>
          Select a child
          <select
            style={inputStyle}
            value={selectedChild}
            onChange={(event) => {
              setSelectedChild(event.target.value);
              if (event.target.value) loadChecklist(event.target.value);
            }}
          >
            <option value="">Choose a child</option>
            {children.map((child) => (
              <option key={child.id} value={child.id}>
                {child.full_name}
              </option>
            ))}
          </select>
        </label>

        {children.map((child) => (
          <div key={child.id} style={{ borderTop: "1px solid #d9e2ec", padding: "12px 0" }}>
            <strong>{child.full_name}</strong>
            <p>Current award: {child.active_award ?? "Not assigned"}</p>
          </div>
        ))}
      </section>

      {selected && (
        <section style={cardStyle}>
          <h2>Award checklist</h2>
          <h3>{selected.full_name}</h3>
          <p>Current award: {selected.active_award ?? "Not assigned"}</p>
          <h3>{completed.length} of 20 sections complete</h3>
          <h2>{percent}%</h2>
          <p>Status: {statusFor(percent)}</p>

          <div style={{
            background: "#e5eaf0",
            height: "14px",
            borderRadius: "10px",
            overflow: "hidden"
          }}>
            <div style={{
              width: `${percent}%`,
              height: "14px",
              background: percent < 40 ? "#d64545" : percent < 80 ? "#e6a23c" : "#26965b"
            }} />
          </div>

          <h3>Sections 1–20</h3>
          {sections.length === 0 && (
            <p>No sections were found for this award.</p>
          )}

          {sections.map((section) => (
            <label
              key={section.id}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "12px",
                padding: "12px 0",
                borderBottom: "1px solid #e5eaf0"
              }}
            >
              <input
                type="checkbox"
                checked={completed.includes(section.id)}
                disabled={busy || (role !== "admin" && role !== "trainer")}
                onChange={() => toggleSection(section)}
                style={{ width: "22px", height: "22px" }}
              />
              Section {section.section_number}
            </label>
          ))}
        </section>
      )}

      <p>Trainer and administrator features are being developed and tested.</p>
    </main>
  );
}

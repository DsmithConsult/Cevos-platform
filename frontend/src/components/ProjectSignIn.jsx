import React, { useState } from "react";
import { completeMfa, recoverMfa, signIn } from "../services/api";

export default function ProjectSignIn({ onSignIn, authenticated, onSignOut }) {
  const [userName, setUserName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [challenge, setChallenge] = useState(null);
  const [code, setCode] = useState("");
  const [recovering, setRecovering] = useState(false);
  const [completedSession, setCompletedSession] = useState(null);

  const acceptResponse = (result) => {
    if (result.status === "mfa_required" || result.status === "mfa_enrollment_required") {
      setChallenge(result);
      setRecovering(false);
    } else if (result.recoveryCodes?.length) {
      setChallenge(null);
      setCompletedSession(result);
    } else {
      setChallenge(null);
      onSignIn(result);
    }
  };

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    setPending(true);
    try {
      const session = await signIn(userName, password);
      setPassword("");
      acceptResponse(session);
    } catch (failure) {
      setPassword("");
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setPending(false);
    }
  };

  if (authenticated) return <button type="button" onClick={onSignOut}>Sign out of project storage</button>;
  if (completedSession) return (
    <section>
      <h2>Save your recovery codes</h2>
      <p>Store these one-time codes securely. They will not be shown again.</p>
      <ul>{completedSession.recoveryCodes.map((item) => <li key={item}><code>{item}</code></li>)}</ul>
      <button type="button" onClick={() => {
        const { recoveryCodes, ...session } = completedSession;
        setCompletedSession(null);
        onSignIn(session);
      }}>I have saved my recovery codes</button>
    </section>
  );
  if (challenge) {
    const enrolling = challenge.status === "mfa_enrollment_required";
    return (
      <form onSubmit={async (event) => {
        event.preventDefault();
        setError("");
        setPending(true);
        try {
          const result = recovering
            ? await recoverMfa(challenge.challengeToken, code.trim())
            : await completeMfa(challenge.challengeToken, code.trim());
          setCode("");
          acceptResponse(result);
        } catch (failure) {
          setCode("");
          setError(failure instanceof Error ? failure.message : String(failure));
        } finally {
          setPending(false);
        }
      }}>
        <h2>{enrolling ? "Set up an authenticator" : "Verify your identity"}</h2>
        {enrolling && <p>Add this setup key to your authenticator app: <code>{challenge.setupKey}</code></p>}
        <label>{recovering ? "Recovery code" : "Authenticator code"} <input
          autoComplete="one-time-code" value={code} onChange={(event) => setCode(event.target.value)} required
        /></label>
        <button type="submit" disabled={pending}>{pending ? "Verifying..." : "Continue"}</button>
        {!enrolling && <button type="button" onClick={() => { setRecovering(!recovering); setCode(""); setError(""); }}>
          {recovering ? "Use authenticator code" : "Use a recovery code"}
        </button>}
        <button type="button" onClick={() => { setChallenge(null); setCode(""); setRecovering(false); setError(""); }}>
          Start over
        </button>
        {error && <p role="alert">{error}</p>}
      </form>
    );
  }
  return (
    <form onSubmit={submit}>
      <h2>Sign in to project storage</h2>
      <p>Sessions expire after 15 minutes. Save your work before the session expires.</p>
      <label>Username <input autoComplete="username" value={userName} onChange={(e) => setUserName(e.target.value)} required /></label>
      <label>Password <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
      <button type="submit" disabled={pending}>{pending ? "Signing in..." : "Sign in"}</button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}

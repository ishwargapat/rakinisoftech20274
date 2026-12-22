import { useState } from "react";
import { KeyRound, LogOut, ShieldCheck } from "lucide-react";

export default function ClassroomAuth({ auth, expectedRole, requireLiveKit = true }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      await auth.signIn(email.trim(), password);
      setPassword("");
    } catch (error) {
      console.error("Could not sign in to the classroom.", error);
      setMessage(error.message || "Sign-in failed. Check your credentials and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    setMessage("");
    try {
      await auth.signOut();
    } catch (error) {
      console.error("Could not sign out of the classroom.", error);
      setMessage("Sign-out failed. Please try again.");
    }
  }

  if (!auth.configured || (requireLiveKit && !auth.liveKitReady)) {
    return <div className="classroom-auth-notice"><KeyRound size={15} /><span>LiveKit is not configured in this environment. The existing classroom preview remains available.</span></div>;
  }
  if (auth.loading) return <div className="classroom-auth-notice"><ShieldCheck size={15} /><span>Checking your classroom sign-in…</span></div>;
  if (auth.user) {
    const roleMatches = auth.role === expectedRole;
    return (
      <div className={`classroom-auth-notice${roleMatches ? "" : " classroom-auth-error"}`}>
        <ShieldCheck size={15} />
        <span>{roleMatches
          ? `Signed in as ${auth.user.user_metadata?.display_name || auth.user.email}.`
          : `This meeting requires a ${expectedRole} account. Your signed-in role is ${auth.role || "not assigned"}.`}</span>
        <button className="text-button" onClick={signOut}><LogOut size={13} />Sign out</button>
        {message && <small>{message}</small>}
      </div>
    );
  }
  return (
    <form className="classroom-auth-form" onSubmit={submit}>
      <div><KeyRound size={15} /><span><strong>{requireLiveKit ? "Sign in to the live classroom" : "Sign in to your assignment workspace"}</strong><small>Use your institution account to access private class work.</small></span></div>
      <label>Email<input type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
      <label>Password<input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
      <button className="primary-button" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      {message && <p role="alert">{message}</p>}
    </form>
  );
}

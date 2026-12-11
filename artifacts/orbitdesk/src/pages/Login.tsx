import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import {
  ArrowRight,
  Eye,
  EyeOff,
  ShieldCheck,
  Layers3,
  GitPullRequest,
  Loader2,
} from "lucide-react";
import { useAuthStore } from "@/lib/auth";
/** serve-me-now.dejoiy.com (or a /it link) signs in to serve-me-now; everything else to OrbitDesk. */
export const isItHost = () =>
  /^(serve-me-now|it)\./.test(window.location.hostname) || window.location.pathname.startsWith("/it");

export default function Login() {
  const it = isItHost();
  const cache = useQueryClient();
  const [, navigate] = useLocation();
  const setAuth = useAuthStore((s) => s.setAuth);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reset, setReset] = useState(false);
  const [message, setMessage] = useState("");
  // Already signed in (or just arrived via magistick SSO with only the cookie): skip the form.
  useEffect(() => {
    if (useAuthStore.getState().token) {
      // already signed in (e.g. arrived from magistick SSO): the guard re-checks the session there
      navigate(it ? "/it" : "/dashboard");
      return;
    }
    let live = true;
    fetch("/api/auth/me", { credentials: "same-origin" })
      .then((r) => (r.ok ? r.json() : null))
      .then((user) => {
        if (!live || !user?.id) return;
        setAuth("cookie-session", user);
        navigate(user.mustChangePassword ? "/change-password" : it ? "/it" : "/dashboard");
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [it, navigate, setAuth]);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const res = await fetch(
        reset ? "/api/auth/forgot-password" : "/api/auth/login",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ email, password }),
        },
      );
      const result = await res.json().catch(() => null);
      if (!result || typeof result !== "object")
        throw new Error("Sign-in service is temporarily unavailable. Please try again later.");
      if (!res.ok)
        throw new Error(
          result.message ||
            result.error ||
            "Unable to sign in. Please try again.",
        );
      if (reset) {
        setMessage(result.message);
        return;
      }
      cache.clear();
      setAuth(result.token, result.user);
      navigate(
        result.user.mustChangePassword ? "/change-password" : it ? "/it" : "/dashboard",
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to connect.");
    } finally {
      setBusy(false);
    }
  }
  const form = (
          <form onSubmit={submit}>
            <label htmlFor="work-email">Work email</label>
            <input
              id="work-email"
              type="email"
              autoComplete="username"
              required
              maxLength={254}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@dejoiy.com"
            />
            {!reset && (
              <>
                <div className="password-label">
                  <label htmlFor="work-password">Password</label>
                  <button
                    type="button"
                    onClick={() => {
                      setReset(true);
                      setError("");
                    }}
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="password-field">
                  <input
                    id="work-password"
                    type={visible ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    maxLength={1024}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    aria-label={visible ? "Hide password" : "Show password"}
                    onClick={() => setVisible((v) => !v)}
                  >
                    {visible ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </>
            )}
            {error && (
              <p className="login-error" role="alert">
                {error}
              </p>
            )}
            {message && (
              <p className="login-confirmation" role="status">
                {message}
              </p>
            )}
            <button className="primary-action login-submit" disabled={busy}>
              {busy ? (
                <Loader2 size={18} className="animate-spin" />
              ) : reset ? (
                "Request account help"
              ) : it ? (
                "Sign in"
              ) : (
                "Enter workspace"
              )}
              <ArrowRight size={18} />
            </button>
            {reset && (
              <button
                className="quiet-button"
                type="button"
                onClick={() => {
                  setReset(false);
                  setError("");
                  setMessage("");
                }}
              >
                Back to sign in
              </button>
            )}
          </form>
  );
  if (it) return <ServeMeNowLogin form={form} reset={reset} />;
  return (
    <main className="orbit-login">
      <section className="login-story">
        <div className="login-brand">
          <img src={it ? "/serve-me-now-mark.svg" : "/orbitdesk-mark.svg"} alt="" className="orbit-mark" />
          <span>
            {it ? "serve-me-now" : "OrbitDesk"}<span>{it ? "BY DEJOIY" : "SERVICE OPERATIONS"}</span>
          </span>
        </div>
        <div className="login-story-copy">
          <p className="eyebrow">{it ? "IT · ADMIN · HR · FINANCE, ONE PLACE" : "A CONNECTED WORKSPACE"}</p>
          {it ? (
            <h1>
              Ask once.
              <br />
              Get it sorted.
              <br />
              <em>Back to work.</em>
            </h1>
          ) : (
            <h1>
              Raise it.
              <br />
              Track it.
              <br />
              <em>Done.</em>
            </h1>
          )}
          <p>
            {it
              ? "Order laptops, headsets and software, get access, and report problems. Track every request to done."
              : "A clear path from the first request to the final resolution. Built for the people behind every experience."}
          </p>
          <div className="login-capabilities">
            <span>
              <Layers3 size={18} /> Connected queues
            </span>
            <span>
              <GitPullRequest size={18} /> Clear ownership
            </span>
            <span>
              <ShieldCheck size={18} /> Private evidence
            </span>
          </div>
        </div>
        <div className="login-orbits" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
        <footer>DEJOIY · People. Purpose. Possibility.</footer>
      </section>
      <section className="login-form-side">
        <div className="login-form-wrap">
          <span className="login-secure">
            <ShieldCheck size={15} /> TEAM WORKSPACE
          </span>
          <h2>{reset ? "Recover access" : "Hey, welcome back."}</h2>
          <p>
            {reset
              ? "Ask your administrator to help restore your account."
              : "Sign in to keep good work moving."}
          </p>
          {!reset && (
            <>
              <a className="orbit-sso" href={MAGISTICK_SSO_ORBITDESK}>
                Continue with magistick <ArrowRight size={18} />
              </a>
              <p className="orbit-or"><span>or sign in with email</span></p>
            </>
          )}
          {form}
          <p className="login-note">
            <ShieldCheck size={16} /> For authorised DEJOIY team members. Access
            is limited by role and department.
          </p>
        </div>
        <footer>
          © {new Date().getFullYear()} DEJOIY. All rights reserved.
        </footer>
      </section>
    </main>
  );
}

/* serve-me-now has its own sign-in: one clear way in (magistick), email as backup. */
const MAGISTICK_SSO_ORBITDESK = "https://magistick.dejoiy.com/api/sso/orbitdesk";
const MAGISTICK_SSO = `${MAGISTICK_SSO_ORBITDESK}?to=serve-me-now`;
const SAMPLE_REQUESTS = [
  ["IT", "New laptop"], ["Admin", "ID card"], ["HR", "Experience letter"], ["Finance", "Reimbursement"],
  ["Admin", "Night cab"], ["Facilities", "AC not cooling"], ["IT", "VPN access"], ["HR", "Salary slip"],
] as const;

function ServeMeNowLogin({ form, reset }: { form: React.ReactNode; reset: boolean }) {
  return (
    <main className="smn-login">
      <header className="smn-login-top">
        <span className="smn-login-brand">
          <img src="/serve-me-now-mark.svg" alt="" />
          <span>serve<b>-me-</b>now<i>.</i></span>
        </span>
        <span className="smn-login-by">by DEJOIY</span>
      </header>
      <section className="smn-login-grid">
        <div className="smn-login-pitch">
          <p className="smn-kicker"><span /> Self-service for every DEJOIY person</p>
          <h1>
            Need something?
            <br />
            <mark>Consider it handled.</mark>
          </h1>
          <p className="smn-lede">
            One place to ask IT, Admin, HR and Finance. Pick a request, track every reply, and know exactly who's on it.
          </p>
          <ul className="smn-requests" aria-label="Things you can ask for">
            {SAMPLE_REQUESTS.map(([team, name]) => (
              <li key={name}><small>{team}</small>{name}</li>
            ))}
          </ul>
          <dl className="smn-facts">
            <div><dt>43</dt><dd>ready-made requests</dd></div>
            <div><dt>5</dt><dd>teams, one inbox</dd></div>
            <div><dt>Live</dt><dd>status on every ticket</dd></div>
          </dl>
        </div>
        <div className="smn-login-card">
          <h2>{reset ? "Recover access" : "Sign in"}</h2>
          <p className="smn-muted">
            {reset ? "Tell us your work email and we'll help you back in." : "Use your magistick account. No new password to remember."}
          </p>
          {!reset && (
            <>
              <a className="smn-sso" href={MAGISTICK_SSO}>
                Continue with magistick <ArrowRight size={18} />
              </a>
              <p className="smn-or"><span>or sign in with email</span></p>
            </>
          )}
          {form}
          <p className="smn-note"><ShieldCheck size={15} /> For DEJOIY team members only.</p>
        </div>
      </section>
      <footer className="smn-login-foot">© {new Date().getFullYear()} DEJOIY India Private Limited</footer>
    </main>
  );
}

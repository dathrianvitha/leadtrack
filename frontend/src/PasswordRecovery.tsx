import { useState, type FormEvent } from "react";

export const recoveryToken = new URLSearchParams(location.hash.slice(1)).get(
  "reset",
);
if (recoveryToken !== null)
  history.replaceState(history.state, "", location.pathname + location.search);

export function PasswordRecovery({
  token,
  back,
}: {
  token?: string;
  back: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [complete, setComplete] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    if (token !== undefined && data.get("password") !== data.get("confirm")) {
      setMessage("Passwords must match.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(
        token === undefined ? "/api/forgot-password" : "/api/reset-password",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            token === undefined
              ? { email: data.get("email") }
              : {
                  tokenHash: token,
                  password: data.get("password"),
                },
          ),
        },
      );
      if (!response.ok) {
        setMessage(
          response.status === 503
            ? "Password recovery is temporarily unavailable. Try again later."
            : response.status === 400 && token !== undefined
              ? "This link may be expired or already used. Request a new reset link."
              : "Could not complete this request. Try again on the hosted LeadTrack site.",
        );
        return;
      }
      setComplete(true);
      setMessage(
        token === undefined
          ? "If the account can receive email, a reset link will arrive shortly."
          : "Password updated. Sign in with your new password.",
      );
    } catch {
      setMessage("Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <h1>{token === undefined ? "Forgot password?" : "Set a new password"}</h1>
      {!complete && (
        <form onSubmit={submit}>
          {token === undefined ? (
            <label>
              Email address
              <input
                name="email"
                type="email"
                autoComplete="email"
                maxLength={254}
                required
              />
            </label>
          ) : (
            <>
              <label>
                New password (12–128 characters)
                <input
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  minLength={12}
                  maxLength={128}
                  required
                />
              </label>
              <label>
                Confirm password
                <input
                  name="confirm"
                  type="password"
                  autoComplete="new-password"
                  minLength={12}
                  maxLength={128}
                  required
                />
              </label>
            </>
          )}
          <button disabled={busy}>
            {token === undefined ? "Send reset link" : "Update password"}
          </button>
        </form>
      )}
      <p role="status">{message}</p>
      <button className="light" onClick={back} disabled={busy}>
        Back to sign in
      </button>
    </>
  );
}

import { useState, type FormEvent } from "react";

export function takeRecoveryToken() {
  const token = new URLSearchParams(location.hash.slice(1)).get("reset");
  if (token !== null)
    history.replaceState(
      history.state,
      "",
      location.pathname + location.search,
    );
  return token;
}

export function PasswordRecovery({
  token,
  openLink,
  back,
}: {
  token?: string;
  openLink: (value: string) => void;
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
      {token === undefined && (
        <details>
          <summary>Reset link opened the sign-in page?</summary>
          <p>
            Copy the button link from your latest LeadTrack email. Paste it only
            here. Never share it.
          </p>
          <form
            autoComplete="off"
            onSubmit={(event) => {
              event.preventDefault();
              const field = event.currentTarget.elements.namedItem(
                "link",
              ) as HTMLInputElement;
              const raw = field.value.trim();
              field.value = "";
              const url = URL.canParse(raw) ? new URL(raw) : null;
              const value =
                url && new URLSearchParams(url.hash.slice(1)).get("reset");
              if (
                url?.origin !== location.origin ||
                url.pathname !== "/" ||
                !value ||
                !/^[A-Za-z0-9_-]{20,256}$/.test(value)
              ) {
                setMessage(
                  "Paste a valid LeadTrack link from your latest reset email.",
                );
                return;
              }
              openLink(value);
            }}
          >
            <label>
              Reset link
              <input name="link" type="password" autoComplete="off" required />
            </label>
            <button disabled={busy}>Open reset link</button>
          </form>
        </details>
      )}
      <button className="light" onClick={back} disabled={busy}>
        Back to sign in
      </button>
    </>
  );
}

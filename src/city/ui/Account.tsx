"use client";

import { type FormEvent, type ReactNode, useState } from "react";
import { lifeActions, useLife } from "../life/store";
import { PASSWORD_MAX, PASSWORD_MIN } from "../net/protocol";
import { card, chip } from "./styles";

const primary =
  "min-h-10 flex-1 rounded bg-[var(--terracotta)] px-4 py-1.5 font-[family-name:var(--display)] text-xs font-bold tracking-[0.14em] text-[var(--parchment)] touch:min-h-11";
const quiet =
  "text-xs text-[var(--ink-soft)] underline underline-offset-2 hover:text-[var(--terracotta)] touch:min-h-9";

function Dialog({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-[rgba(43,33,24,0.45)] p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="account-title"
        className={`${card} max-h-full w-full max-w-sm overflow-y-auto rounded-lg px-5 py-4 text-sm text-[var(--ink)]`}
      >
        <h2
          id="account-title"
          className="font-[family-name:var(--display)] text-base tracking-[0.14em]"
        >
          {title}
        </h2>
        {children}
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  ...input
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: "text" | "password";
  autoComplete: string;
  minLength?: number;
  maxLength: number;
}) {
  return (
    <label className="grid gap-1">
      <span className="font-[family-name:var(--display)] text-[0.65rem] tracking-[0.14em] text-[var(--terracotta)]">
        {label}
      </span>
      <input
        {...input}
        required
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoCapitalize="none"
        spellCheck={false}
        className="w-full min-w-0 rounded border border-[var(--line)] bg-[var(--parchment)]/70 px-2.5 py-1.5"
      />
    </label>
  );
}

type Mode = "save" | "signIn" | "recover";
const TITLES: Record<Mode, string> = {
  save: "SAVE YOUR LIFE",
  signIn: "SIGN IN",
  recover: "NEW PASSWORD",
};
const BUTTONS: Record<Mode, string> = {
  save: "SAVE",
  signIn: "SIGN IN",
  recover: "SET PASSWORD",
};

/** The recovery code: shown this once, as only its hash is kept. */
function Recovery({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Dialog title="KEEP THIS CODE">
      <p className="mt-2 leading-relaxed">
        This code is the only way back in if you forget your password. Keep it
        somewhere safe: it won’t be shown again.
      </p>
      <output className="mt-3 block select-all rounded border border-[var(--terracotta)]/50 bg-[var(--parchment)] px-3 py-3 text-center font-mono text-base font-semibold tracking-wider">
        {code}
      </output>
      <div className="mt-4 flex gap-2">
        <button
          type="button"
          className={chip}
          onClick={() => {
            navigator.clipboard?.writeText(code).then(
              () => setCopied(true),
              () => setCopied(false),
            );
          }}
        >
          {copied ? "Copied" : "Copy"}
        </button>
        <button
          type="button"
          className={primary}
          onClick={() => lifeActions.showAccount(null)}
        >
          I SAVED IT
        </button>
      </div>
    </Dialog>
  );
}

function AccountForm({ start }: { start: "save" | "signIn" }) {
  const [mode, setMode] = useState<Mode>(start);
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [recovery, setRecovery] = useState<string | null>(null);
  // A guest's life, which signing in to another account leaves behind.
  const guestLife = useLife((s) => s.life !== null && s.username === null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setProblem(null);
    const done = await (mode === "save"
      ? lifeActions.register(name, password)
      : mode === "signIn"
        ? lifeActions.signIn(name, password)
        : lifeActions.recover(name, code, password));
    setBusy(false);
    if ("problem" in done) setProblem(done.problem);
    else if (done.recovery) setRecovery(done.recovery);
    else lifeActions.showAccount(null);
  };
  const turnTo = (m: Mode) => {
    setMode(m);
    setPassword("");
    setProblem(null);
  };

  if (recovery) return <Recovery code={recovery} />;
  return (
    <Dialog title={TITLES[mode]}>
      <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-soft)]">
        {mode === "save"
          ? "Pick a name and password to play this life on any device. No email needed."
          : mode === "signIn"
            ? "Carry on a saved life."
            : "Enter your recovery code and a new password."}
      </p>
      {guestLife && mode !== "save" && (
        <p className="mt-2 rounded border border-[#8e2f25]/40 bg-[#8e2f25]/10 px-2.5 py-1.5 text-xs text-[#8e2f25]">
          The life on this device isn’t saved. Signing in loses it.
        </p>
      )}
      <form onSubmit={submit} className="mt-3 grid grid-cols-1 gap-3">
        <Field
          label="NAME"
          value={name}
          onChange={setName}
          autoComplete="username"
          minLength={3}
          maxLength={20}
        />
        {mode === "recover" && (
          <Field
            label="RECOVERY CODE"
            value={code}
            onChange={setCode}
            autoComplete="off"
            maxLength={40}
          />
        )}
        <Field
          label={mode === "recover" ? "NEW PASSWORD" : "PASSWORD"}
          type="password"
          value={password}
          onChange={setPassword}
          autoComplete={mode === "signIn" ? "current-password" : "new-password"}
          minLength={PASSWORD_MIN}
          maxLength={PASSWORD_MAX}
        />
        <p
          aria-live="polite"
          className={`text-xs text-[#8e2f25] ${problem ? "" : "hidden"}`}
        >
          {problem}
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            className={chip}
            onClick={() => lifeActions.showAccount(null)}
          >
            Not now
          </button>
          <button type="submit" disabled={busy} className={primary}>
            {busy ? "ONE MOMENT…" : BUTTONS[mode]}
          </button>
        </div>
      </form>
      {mode === "signIn" && (
        <button
          type="button"
          className={`${quiet} mt-3`}
          onClick={() => turnTo("recover")}
        >
          Forgot your password?
        </button>
      )}
      {mode === "recover" && (
        <button
          type="button"
          className={`${quiet} mt-3`}
          onClick={() => turnTo("signIn")}
        >
          Back to sign in
        </button>
      )}
    </Dialog>
  );
}

/** The account form, and the notice that another browser has taken over. */
export default function Account() {
  const form = useLife((s) => s.account);
  const replaced = useLife((s) => s.replaced);
  if (replaced)
    return (
      <Dialog title="PLAYING ELSEWHERE">
        <p className="mt-2 leading-relaxed">
          Your life is open in another tab or on another device. You can only
          play it in one place at a time.
        </p>
        <div className="mt-4 flex">
          <button
            type="button"
            className={primary}
            onClick={() => lifeActions.playHere()}
          >
            PLAY HERE
          </button>
        </div>
      </Dialog>
    );
  return form ? <AccountForm key={form} start={form} /> : null;
}

/** On the front page: who is signed in, or the way to do so. */
export function AccountLine() {
  const username = useLife((s) => s.username);
  const unsaved = useLife((s) => s.life !== null && s.username === null);
  return (
    <p className="mt-2 text-center text-xs text-[var(--ink-soft)]">
      {username ? (
        <>
          Signed in as <strong>{username}</strong> ·{" "}
          <button
            type="button"
            className={quiet}
            onClick={() => lifeActions.signOut()}
          >
            Sign out
          </button>
        </>
      ) : (
        <>
          {unsaved ? (
            <>
              This life is only on this device.{" "}
              <button
                type="button"
                className={quiet}
                onClick={() => lifeActions.showAccount("save")}
              >
                Save it
              </button>{" "}
              or{" "}
            </>
          ) : (
            "Saved a life before? "
          )}
          <button
            type="button"
            className={quiet}
            onClick={() => lifeActions.showAccount("signIn")}
          >
            {unsaved ? "sign in to another" : "Sign in"}
          </button>
        </>
      )}
    </p>
  );
}

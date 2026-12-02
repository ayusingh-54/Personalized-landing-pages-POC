"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

export async function postAction(action: string, payload: Record<string, unknown> = {}) {
  const res = await fetch("/api/agent/action", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action, ...payload }) });
  const data = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data.result;
}

/** A button that runs one owner action, then refreshes the server-rendered page. */
export function Act({
  action,
  payload,
  children,
  busy = "Working…",
  confirm,
  variant = "ghost",
  disabled,
  title,
  then,
}: {
  action: string;
  payload?: Record<string, unknown>;
  children: React.ReactNode;
  busy?: string;
  confirm?: string;
  variant?: "primary" | "ghost" | "danger" | "link";
  disabled?: boolean;
  title?: string;
  then?: string;
}) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "busy">("idle");
  const [err, setErr] = useState("");
  const cls = variant === "link" ? "ag-link" : `btn btn-small ${variant === "ghost" ? "btn-ghost" : variant === "danger" ? "ag-danger" : ""}`;
  return (
    <span className="ag-act">
      <button
        className={cls}
        title={title}
        disabled={disabled || state === "busy"}
        onClick={async () => {
          if (confirm && !window.confirm(confirm)) return;
          setErr("");
          setState("busy");
          try {
            await postAction(action, payload);
            if (then) router.push(then);
            else router.refresh();
          } catch (e) {
            setErr((e as Error).message);
          } finally {
            setState("idle");
          }
        }}
      >
        {state === "busy" ? busy : children}
      </button>
      {err && <span className="ag-err">{err}</span>}
    </span>
  );
}

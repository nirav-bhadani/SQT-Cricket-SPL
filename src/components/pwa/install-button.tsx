"use client";
import { useEffect, useState, useSyncExternalStore } from "react";

/** iPhone/iPad Safari, not already installed: there is no install prompt, so we show the steps. */
function iosNeedsSteps() {
  const ua = navigator.userAgent;
  const isIos = /iPhone|iPad|iPod/.test(ua) || (ua.includes("Mac") && "ontouchend" in document);
  const standalone =
    (navigator as Navigator & { standalone?: boolean }).standalone ||
    window.matchMedia("(display-mode: standalone)").matches;
  return isIos && !standalone;
}
const noSubscribe = () => () => {};

type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: string }>;
};

/**
 * "Install app": uses the browser's install prompt where there is one (Android / desktop Chrome, Edge).
 * On iPhone (no prompt) it shows the Share → Add to Home Screen steps instead. Hidden once installed.
 */
export function InstallButton() {
  const [evt, setEvt] = useState<InstallEvent | null>(null);
  const ios = useSyncExternalStore(noSubscribe, iosNeedsSteps, () => false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone;
    if (standalone) return;
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvt(e as InstallEvent);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    const onInstalled = () => setEvt(null);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (!evt && !ios) return null;

  const icon = (
    <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3v12" />
      <path d="m7 10 5 5 5-5" />
      <path d="M5 21h14" />
    </svg>
  );

  if (evt) {
    return (
      <button
        type="button"
        className="icon-btn install-btn"
        onClick={async () => {
          await evt.prompt();
          await evt.userChoice;
          setEvt(null);
        }}
      >
        {icon}
        <span>Install app</span>
      </button>
    );
  }

  return (
    <div className="install-ios">
      <button
        type="button"
        className="icon-btn install-btn"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        {icon}
        <span>Install app</span>
      </button>
      {open && (
        <p className="install-tip" role="note">
          Tap <b>Share</b> <span aria-hidden="true">⎋</span> in Safari, then{" "}
          <b>Add to Home Screen</b>.
        </p>
      )}
    </div>
  );
}

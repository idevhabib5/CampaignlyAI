"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type SignupSession = {
  wabaId: string;
  phoneNumberId: string;
};

type FacebookLoginResponse = {
  authResponse?: { code?: string } | null;
  status?: string;
};

declare global {
  interface Window {
    FB?: {
      init: (opts: {
        appId: string;
        autoLogAppEvents?: boolean;
        xfbml?: boolean;
        version: string;
      }) => void;
      login: (
        cb: (response: FacebookLoginResponse) => void,
        opts: Record<string, unknown>
      ) => void;
    };
    fbAsyncInit?: () => void;
  }
}

function loadFacebookSdk(appId: string, version: string) {
  return new Promise<void>((resolve, reject) => {
    if (typeof window === "undefined") {
      reject(new Error("Facebook SDK requires a browser."));
      return;
    }
    if (window.FB) {
      resolve();
      return;
    }
    window.fbAsyncInit = () => {
      window.FB?.init({
        appId,
        autoLogAppEvents: true,
        xfbml: true,
        version,
      });
      resolve();
    };
    if (document.getElementById("facebook-jssdk")) {
      const started = Date.now();
      const timer = window.setInterval(() => {
        if (window.FB) {
          window.clearInterval(timer);
          resolve();
        } else if (Date.now() - started > 12000) {
          window.clearInterval(timer);
          reject(new Error("Facebook SDK failed to load."));
        }
      }, 50);
      return;
    }
    const script = document.createElement("script");
    script.id = "facebook-jssdk";
    script.async = true;
    script.defer = true;
    script.crossOrigin = "anonymous";
    script.src = "https://connect.facebook.net/en_US/sdk.js";
    script.onerror = () => reject(new Error("Facebook SDK failed to load."));
    document.body.appendChild(script);
  });
}

export function WhatsAppEmbeddedSignupButton({
  appId,
  configId,
  graphVersion,
  disabled,
  onConnected,
  onError,
  className,
}: {
  appId: string;
  configId: string;
  graphVersion: string;
  disabled?: boolean;
  onConnected: (payload: { connection: unknown; message?: string }) => void;
  onError: (message: string) => void;
  className?: string;
}) {
  const sessionRef = useRef<SignupSession | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (event.origin !== "https://www.facebook.com" && event.origin !== "https://web.facebook.com") {
        return;
      }
      try {
        const data = typeof event.data === "string" ? JSON.parse(event.data) : event.data;
        if (data?.type !== "WA_EMBEDDED_SIGNUP") return;
        const wabaId = String(data.data?.waba_id || data.data?.wabaId || "");
        const phoneNumberId = String(
          data.data?.phone_number_id || data.data?.phoneNumberId || ""
        );
        if (wabaId && phoneNumberId) {
          sessionRef.current = { wabaId, phoneNumberId };
        }
      } catch {
        // Ignore non-JSON postMessage payloads from Facebook.
      }
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  const finishSignup = useCallback(
    async (code: string) => {
      const session = sessionRef.current;
      if (!session) {
        onError("Facebook did not return the WhatsApp account IDs. Try connecting again.");
        return;
      }
      const res = await fetch("/api/whatsapp/embedded-signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          wabaId: session.wabaId,
          phoneNumberId: session.phoneNumberId,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Could not finish WhatsApp signup.");
      }
      onConnected(data);
    },
    [onConnected, onError]
  );

  async function launch() {
    setBusy(true);
    onError("");
    try {
      await loadFacebookSdk(appId, graphVersion || "v27.0");
      if (!window.FB) throw new Error("Facebook SDK is unavailable.");
      window.FB.login(
        (response) => {
          const code = response.authResponse?.code;
          if (!code) {
            setBusy(false);
            onError("WhatsApp signup was cancelled or did not return a code.");
            return;
          }
          void finishSignup(code)
            .catch((err) => {
              onError(err instanceof Error ? err.message : "WhatsApp signup failed.");
            })
            .finally(() => setBusy(false));
        },
        {
          config_id: configId,
          response_type: "code",
          override_default_response_type: true,
          extras: { version: "v4" },
        }
      );
    } catch (err) {
      setBusy(false);
      onError(err instanceof Error ? err.message : "Could not open WhatsApp signup.");
    }
  }

  return (
    <button
      type="button"
      className={className}
      disabled={disabled || busy}
      onClick={() => void launch()}
    >
      {busy ? "Connecting…" : "Login with Facebook"}
    </button>
  );
}

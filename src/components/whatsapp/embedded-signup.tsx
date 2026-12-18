"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type SignupMode = "cloud_api" | "coexistence";
type SignupSession = {
  wabaId: string;
  phoneNumberId: string;
  event: string;
  isOnBusinessApp: boolean;
};
type SignupMessage = {
  type?: string;
  event?: string;
  data?: {
    waba_id?: string;
    messaging_account_ids?: string[];
    phone_number_id?: string;
    is_on_biz_app?: boolean;
    error_message?: string;
    error_code?: string | number;
    current_step?: string;
  };
};
type FacebookLoginResponse = {
  authResponse?: { code?: string } | null;
  status?: string;
};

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
      window.FB?.init({ appId, autoLogAppEvents: true, xfbml: true, version });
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

function signupError(message: SignupMessage) {
  if (message.event === "CANCEL") {
    return message.data?.current_step
      ? `WhatsApp signup was cancelled at ${message.data.current_step}.`
      : "WhatsApp signup was cancelled.";
  }
  return (
    message.data?.error_message ||
    (message.data?.error_code
      ? `Meta signup failed (error ${message.data.error_code}).`
      : "Meta could not complete WhatsApp signup.")
  );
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
  const resolveSessionRef = useRef<((session: SignupSession) => void) | null>(null);
  const rejectSessionRef = useRef<((error: Error) => void) | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (
        event.origin !== "https://www.facebook.com" &&
        event.origin !== "https://web.facebook.com"
      ) {
        return;
      }
      let message: SignupMessage;
      try {
        message =
          typeof event.data === "string" ? JSON.parse(event.data) : event.data;
      } catch {
        return;
      }
      if (message?.type !== "WA_EMBEDDED_SIGNUP") return;

      if (message.event === "CANCEL" || message.event === "ERROR") {
        rejectSessionRef.current?.(new Error(signupError(message)));
        return;
      }
      if (
        message.event !== "FINISH" &&
        message.event !== "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING" &&
        message.event !== "FINISH_ONLY_WABA"
      ) {
        return;
      }

      const wabaId = String(
        message.data?.waba_id || message.data?.messaging_account_ids?.[0] || ""
      );
      const phoneNumberId = String(message.data?.phone_number_id || "");
      if (!wabaId || !phoneNumberId) {
        rejectSessionRef.current?.(
          new Error("Meta completed signup without returning the WhatsApp account and phone IDs.")
        );
        return;
      }
      const session = {
        wabaId,
        phoneNumberId,
        event: message.event,
        isOnBusinessApp: Boolean(message.data?.is_on_biz_app),
      };
      sessionRef.current = session;
      resolveSessionRef.current?.(session);
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  const finishSignup = useCallback(
    async (code: string, mode: SignupMode, sessionPromise: Promise<SignupSession>) => {
      // Meta sends the authorization code in FB.login and account IDs in a
      // separate postMessage event. Wait for both, regardless of arrival order.
      const session = await sessionPromise;
      const res = await fetch("/api/whatsapp/embedded-signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          wabaId: session.wabaId,
          phoneNumberId: session.phoneNumberId,
          onboardingMode: mode,
          sessionEvent: session.event,
          isOnBusinessApp: session.isOnBusinessApp,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not finish WhatsApp signup.");
      onConnected(data);
    },
    [onConnected]
  );

  async function launch(mode: SignupMode) {
    setBusy(true);
    onError("");
    sessionRef.current = null;
    let timeout: number | undefined;
    const sessionPromise = new Promise<SignupSession>((resolve, reject) => {
      resolveSessionRef.current = resolve;
      rejectSessionRef.current = reject;
      timeout = window.setTimeout(
        () => reject(new Error("Meta did not return WhatsApp signup details. Please try again.")),
        30000
      );
    });
    // A CANCEL/ERROR postMessage can precede FB.login's callback.
    void sessionPromise.catch(() => {});
    try {
      await loadFacebookSdk(appId, graphVersion || "v27.0");
      if (!window.FB) throw new Error("Facebook SDK is unavailable.");
      window.FB.login(
        (response) => {
          const code = response.authResponse?.code;
          if (!code) {
            if (timeout) window.clearTimeout(timeout);
            resolveSessionRef.current = null;
            rejectSessionRef.current = null;
            setBusy(false);
            onError("WhatsApp signup was cancelled or did not return a code.");
            return;
          }
          void finishSignup(code, mode, sessionPromise)
            .catch((err) => onError(err instanceof Error ? err.message : "WhatsApp signup failed."))
            .finally(() => {
              if (timeout) window.clearTimeout(timeout);
              resolveSessionRef.current = null;
              rejectSessionRef.current = null;
              setBusy(false);
            });
        },
        {
          config_id: configId,
          response_type: "code",
          override_default_response_type: true,
          // v5 enables Business App coexistence by default. Standard Cloud API
          // onboarding opts out for this launch; v5 sends session logging for both.
          extras:
            mode === "coexistence"
              ? { version: "v5" }
              : {
                  version: "v5",
                  features: [
                    { name: "whatsapp_business_app_onboarding", enabled: false },
                  ],
                },
        }
      );
    } catch (err) {
      rejectSessionRef.current?.(
        err instanceof Error ? err : new Error("Could not open WhatsApp signup.")
      );
      if (timeout) window.clearTimeout(timeout);
      resolveSessionRef.current = null;
      rejectSessionRef.current = null;
      setBusy(false);
      onError(err instanceof Error ? err.message : "Could not open WhatsApp signup.");
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        className={className}
        disabled={disabled || busy}
        onClick={() => void launch("cloud_api")}
      >
        {busy ? "Connecting…" : "Connect with Cloud API"}
      </button>
      <button
        type="button"
        className={className}
        disabled={disabled || busy}
        onClick={() => void launch("coexistence")}
      >
        {busy ? "Connecting…" : "Connect with Business App"}
      </button>
    </div>
  );
}

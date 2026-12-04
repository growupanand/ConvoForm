"use client";

import { useGoogleAuth } from "@/contexts/GoogleAuthContext";
import { Button, toast } from "@convoform/ui";
import { FileSpreadsheet, Loader2 } from "lucide-react";
import Script from "next/script";
import { useEffect, useRef, useState } from "react";

interface GoogleSheetPickerProps {
  onSelect: (id: string, name: string, token: string) => void;
  disabled?: boolean;
  label?: string;
}

export function GoogleSheetPicker({
  onSelect,
  disabled,
  label = "Select Existing Sheet",
}: GoogleSheetPickerProps) {
  const { getAccessToken, isAuthenticating } = useGoogleAuth();
  const [googleApiLoaded, setGoogleApiLoaded] = useState(false);
  const pickerRef = useRef<any>(undefined);

  useEffect(() => {
    // @ts-ignore - gapi and google.picker are injected by the script below.
    if (window.gapi && window.google?.picker) {
      setGoogleApiLoaded(true);
      return;
    }

    // The script may already be on the page from another picker.
    // @ts-ignore - gapi is injected by the script.
    if (window.gapi && !window.google?.picker) {
      // @ts-ignore - gapi is injected by the script.
      window.gapi.load("picker", () => {
        setGoogleApiLoaded(true);
      });
    }
  }, []);

  useEffect(() => {
    return () => {
      pickerRef.current?.dispose();
      pickerRef.current = undefined;
    };
  }, []);

  const handleGoogleApiLoad = () => {
    // @ts-ignore - gapi is injected by the script.
    window.gapi.load("picker", () => {
      setGoogleApiLoaded(true);
    });
  };

  const handlePick = async () => {
    if (!googleApiLoaded) {
      toast.error("Google API is loading. Try again in a moment.");
      return;
    }

    try {
      const token = await getAccessToken();

      // Rebuild every time so a refreshed OAuth token is used. The Picker
      // cannot update its token in place.
      pickerRef.current?.dispose();

      const appId =
        process.env.NEXT_PUBLIC_GOOGLE_APP_ID ||
        process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.split("-")[0] ||
        "";
      const apiKey = process.env.NEXT_PUBLIC_GOOGLE_API_KEY || "";

      const view = new window.google.picker.DocsView(
        window.google.picker.ViewId.DOCS,
      )
        .setMimeTypes("application/vnd.google-apps.spreadsheet")
        .setIncludeFolders(true)
        .setSelectFolderEnabled(true);

      const builder = new window.google.picker.PickerBuilder()
        .addView(view)
        .setOAuthToken(token)
        .setAppId(appId)
        .setOrigin(`${window.location.protocol}//${window.location.host}`);

      if (apiKey) {
        builder.setDeveloperKey(apiKey);
      }

      pickerRef.current = builder
        .setCallback((data) => {
          if (
            data.action === window.google.picker.Action.PICKED &&
            data.docs?.[0]
          ) {
            const doc = data.docs[0];
            if (!doc.id) return;
            onSelect(doc.id, doc.name ?? "Google Sheet", token);
          }
        })
        .build();

      pickerRef.current.setVisible(true);
    } catch (error) {
      toast.error("Failed to open Google Picker", {
        description:
          error instanceof Error
            ? error.message
            : "Failed to authenticate with Google",
      });
    }
  };

  return (
    <div>
      <Script
        src="https://apis.google.com/js/api.js"
        strategy="lazyOnload"
        onLoad={handleGoogleApiLoad}
      />
      <Button
        type="button"
        variant="outline"
        className="cursor-pointer"
        onClick={handlePick}
        disabled={disabled || isAuthenticating || !googleApiLoaded}
      >
        {isAuthenticating ? (
          <Loader2 className="mr-2 size-4 animate-spin" />
        ) : (
          <FileSpreadsheet className="mr-2 size-4 text-green-600" />
        )}
        {label}
      </Button>
    </div>
  );
}

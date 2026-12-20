"use client";

import type { IScannerControls } from "@zxing/browser";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { admissionLabels } from "@/lib/admin";
import { scannerTitle, validQrToken, validationUnavailable, type ScanLookup, type ScanResult } from "@/lib/check-in";
import { ticketNumber } from "@/lib/premiere";

const time = new Intl.DateTimeFormat("nl-NL", {
  dateStyle: "medium", timeStyle: "medium", timeZone: "Europe/Amsterdam",
});
const sessionExpired = "Je beheersessie is verlopen of je toegang is gewijzigd. Log opnieuw in.";

function subscribeToConnection(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

async function requestScanner<T>(body: Record<string, string>): Promise<T> {
  if (!navigator.onLine) throw new Error(validationUnavailable);
  const abort = new AbortController();
  const timeout = window.setTimeout(() => abort.abort(), 9000);
  let response: Response;
  try {
    response = await fetch("/admin/scanner/check-in", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: abort.signal,
      cache: "no-store",
    });
    if (response.ok) return await response.json() as T;
  } catch {
    throw new Error(validationUnavailable);
  } finally {
    window.clearTimeout(timeout);
  }
  if (response.status === 401 || response.status === 403) throw new Error(sessionExpired);
  if (response.status === 429) throw new Error("Te veel check-inverzoeken. Wacht even en probeer het opnieuw.");
  if (response.status === 400) throw new Error("De aanvraag was ongeldig. Controleer de invoer en probeer opnieuw.");
  throw new Error(validationUnavailable);
}

function cameraMessage(error: unknown) {
  const name = error instanceof Error ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") {
    return "Geef deze site cameratoegang in je browserinstellingen, of zoek het ticket handmatig op.";
  }
  if (name === "NotFoundError") return "Er is geen camera gevonden. Zoek het ticket handmatig op.";
  if (name === "NotReadableError") return "De camera is niet beschikbaar. Sluit andere apps die de camera gebruiken.";
  return "De camera kon niet worden gestart. Probeer opnieuw of zoek het ticket handmatig op.";
}

export default function Scanner() {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream>(null);
  const controls = useRef<IScannerControls>(null);
  const cameraRun = useRef(0);
  const armed = useRef(false);
  const inFlight = useRef(false);
  const [camera, setCamera] = useState<"idle" | "starting" | "running">("idle");
  const [cameraError, setCameraError] = useState("");
  const [paused, setPaused] = useState(false);
  const [working, setWorking] = useState<"validation" | "lookup" | null>(null);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [requestError, setRequestError] = useState("");
  const [search, setSearch] = useState("");
  const [matches, setMatches] = useState<ScanLookup[] | null>(null);
  const online = useSyncExternalStore(subscribeToConnection, () => navigator.onLine, () => true);

  const releaseCamera = useCallback(() => {
    cameraRun.current++;
    armed.current = false;
    controls.current?.stop();
    controls.current = null;
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
  }, []);

  useEffect(() => {
    function stopOnPageHide() {
      releaseCamera();
      setCamera("idle");
    }
    window.addEventListener("pagehide", stopOnPageHide);
    return () => {
      window.removeEventListener("pagehide", stopOnPageHide);
      releaseCamera();
    };
  }, [releaseCamera]);

  async function submitCheckIn(input: { operation: "scan"; token: string } | { operation: "manual"; ticketId: string }) {
    if (inFlight.current) return;
    inFlight.current = true;
    armed.current = false;
    setPaused(true);
    setWorking("validation");
    setResult(null);
    setRequestError("");
    try {
      const outcome = await requestScanner<ScanResult>(input);
      setResult(outcome);
      if (outcome.outcome !== "invalid") {
        setMatches((current) => current?.map((row) => row.ticket_number === outcome.ticket_number
          ? { ...row, admission_status: "checked_in", checked_in_at: outcome.checked_in_at } : row) ?? null);
      }
    } catch (error) {
      setRequestError(error instanceof Error ? error.message : validationUnavailable);
    } finally {
      inFlight.current = false;
      setWorking(null);
    }
  }

  async function startCamera() {
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setCameraError("De camera heeft een beveiligde HTTPS-verbinding nodig. Gebruik deze site via HTTPS of zoek het ticket handmatig op.");
      return;
    }

    const preview = video.current;
    if (!preview) return;
    const run = ++cameraRun.current;
    setCamera("starting");
    setCameraError("");
    try {
      const capture = await navigator.mediaDevices.getUserMedia({
        audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      if (run !== cameraRun.current) {
        capture.getTracks().forEach((track) => track.stop());
        return;
      }
      stream.current = capture;
      for (const track of capture.getVideoTracks()) {
        track.addEventListener("ended", () => {
          if (run !== cameraRun.current) return;
          releaseCamera();
          setCamera("idle");
          setCameraError("De camera is uitgeschakeld. Start de camera opnieuw of zoek het ticket handmatig op.");
        }, { once: true });
      }
      const { BrowserQRCodeReader } = await import("@zxing/browser");
      if (run !== cameraRun.current) return;
      const reader = new BrowserQRCodeReader(undefined, { delayBetweenScanAttempts: 180, delayBetweenScanSuccess: 350 });
      const scanner = await reader.decodeFromStream(capture, preview, (decoded) => {
        if (run !== cameraRun.current || !decoded || !armed.current || inFlight.current) return;
        const text = decoded.getText();
        void submitCheckIn({ operation: "scan", token: validQrToken(text) ? text : "" });
      });
      if (run !== cameraRun.current) {
        scanner.stop();
        return;
      }
      controls.current = scanner;
      armed.current = true;
      setPaused(false);
      setCamera("running");
    } catch (error) {
      if (run !== cameraRun.current) return;
      releaseCamera();
      setCamera("idle");
      setCameraError(cameraMessage(error));
    }
  }

  async function searchTickets(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current || !search.trim()) return;
    inFlight.current = true;
    armed.current = false;
    setPaused(true);
    setWorking("lookup");
    setResult(null);
    setRequestError("");
    setMatches(null);
    try {
      setMatches(await requestScanner<ScanLookup[]>({ operation: "lookup", search: search.trim() }));
    } catch (error) {
      setRequestError(error instanceof Error ? error.message : validationUnavailable);
    } finally {
      inFlight.current = false;
      setWorking(null);
    }
  }

  return (
    <div className="scanner-layout">
      <section className="scanner-panel" aria-labelledby="camera-heading">
        <h2 id="camera-heading">Camera</h2>
        <div className="scanner-preview" data-active={camera !== "idle"}>
          <video ref={video} autoPlay muted playsInline aria-label="Camerabeeld voor het scannen van tickets" />
          {camera === "running" && <div className="scanner-target" aria-hidden="true" />}
          {camera === "idle" && <p>Richt de camera op de QR-code van het ticket.</p>}
        </div>
        <div className="scanner-actions">
          {camera === "idle" ? (
            <button type="button" className="booking-button" disabled={!online || Boolean(working)} onClick={() => void startCamera()}>Start camera</button>
          ) : (
            <button type="button" className="booking-secondary" onClick={() => { releaseCamera(); setCamera("idle"); }}>
              {camera === "starting" ? "Camera openen afbreken" : "Stop camera"}
            </button>
          )}
          {camera === "running" && paused && (
            <button type="button" className="booking-button" disabled={Boolean(working) || !online}
              onClick={() => {
                armed.current = true;
                setPaused(false);
                setResult(null);
                setRequestError("");
              }}>Volgende scan</button>
          )}
        </div>
        {cameraError && <p className="field-error" role="alert">{cameraError}</p>}
      </section>

      <div className="scanner-feedback" aria-live="polite">
        {!online && <p className="field-error">{validationUnavailable}</p>}
        {working && <p>{working === "lookup" ? "Tickets zoeken…" : "Ticket valideren…"}</p>}
        {online && requestError && <p className="field-error">
          {requestError}{requestError === sessionExpired && <> <Link href="/admin/login">Naar inloggen</Link></>}
        </p>}
        {online && result && (
          <div className="scan-result" data-result={result.outcome}>
            <p><strong>{scannerTitle[result.outcome]}</strong></p>
            {result.outcome !== "invalid" && (
              <p>{result.attendee_name} · {ticketNumber(result.ticket_number)}<br />
                <time dateTime={result.checked_in_at}>{time.format(new Date(result.checked_in_at))}</time>
              </p>
            )}
          </div>
        )}
      </div>

      <section className="scanner-panel" aria-labelledby="lookup-heading">
        <h2 id="lookup-heading">Ticket opzoeken</h2>
        <form className="scanner-actions scanner-search" onSubmit={(event) => void searchTickets(event)}>
          <div className="booking-field">
            <label htmlFor="scanner-search">Bezoekersnaam of ticketnummer</label>
            <input id="scanner-search" type="search" value={search} onChange={(event) => setSearch(event.target.value)} maxLength={100} required />
          </div>
          <button type="submit" className="booking-button" disabled={Boolean(working) || !online}>Zoeken</button>
        </form>
        {matches?.length ? (
          <ul className="admin-item-list">
            {matches.map((match) => (
              <li key={match.ticket_id} className="scanner-match">
                <div>
                  <strong>{match.attendee_name}</strong>
                  <span>{ticketNumber(match.ticket_number)} · {admissionLabels[match.admission_status]}</span>
                  {match.checked_in_at && <span>{time.format(new Date(match.checked_in_at))}</span>}
                </div>
                {match.admission_status === "valid" && (
                  <button type="button" className="booking-button" disabled={Boolean(working) || !online}
                    onClick={() => void submitCheckIn({ operation: "manual", ticketId: match.ticket_id })}>Check in</button>
                )}
              </li>
            ))}
          </ul>
        ) : matches && <p className="admin-empty">Geen tickets gevonden.</p>}
      </section>
    </div>
  );
}

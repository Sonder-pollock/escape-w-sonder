import type { EscapeProfile, SurveyAnswers, TripPreferences, TripResult } from "./types";
import { decodeTrip } from "./tripEncoding";

const STORAGE_KEY = "escape-w-sonder:reveal-draft:v1";

/** Answers + blanks needed to rebuild the three reveal options. */
export interface EscapeSessionDraft {
  answers: SurveyAnswers;
  preferences: TripPreferences;
  profile?: EscapeProfile;
  createdAt: number;
}

function isSurveyAnswers(value: unknown): value is SurveyAnswers {
  if (!value || typeof value !== "object") return false;
  const a = value as Partial<SurveyAnswers>;
  return (
    typeof a.socialInitiation === "number" &&
    typeof a.decisionMaking === "number" &&
    typeof a.openness === "number" &&
    !!a.groupRole &&
    !!a.socialRhythm &&
    Array.isArray(a.conversationStyles)
  );
}

function isDraft(value: unknown): value is EscapeSessionDraft {
  if (!value || typeof value !== "object") return false;
  const d = value as Partial<EscapeSessionDraft>;
  return isSurveyAnswers(d.answers) && !!d.preferences && typeof d.createdAt === "number";
}

export function saveSessionDraft(draft: EscapeSessionDraft): void {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(draft));
  } catch {
    // Quota / private mode — restore can still use the trip `d` param.
  }
}

export function loadSessionDraft(): EscapeSessionDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isDraft(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function clearSessionDraft(): void {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

/** Prefer an encoded trip URL payload; fall back to sessionStorage. */
export function resolveRevealDraft(encodedTrip: string | null): EscapeSessionDraft | null {
  if (encodedTrip) {
    const trip = decodeTrip(encodedTrip);
    if (trip) return draftFromTrip(trip);
  }
  return loadSessionDraft();
}

export function draftFromTrip(trip: TripResult): EscapeSessionDraft {
  return {
    answers: trip.answers,
    preferences: trip.preferences,
    profile: trip.profile,
    createdAt: trip.createdAt,
  };
}

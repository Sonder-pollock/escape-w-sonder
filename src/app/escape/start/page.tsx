"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import SurveyStep from "@/components/escape/SurveyStep";
import TripTypeStep from "@/components/escape/TripTypeStep";
import LoadingSequence from "@/components/escape/LoadingSequence";
import MysteryBagReveal from "@/components/escape/MysteryBagReveal";
import { scoreArchetype } from "@/lib/escape/archetypes";
import { recommend, preferencesToInput, type Recommendation } from "@/lib/escape/recommend";
import { encodeTrip } from "@/lib/escape/tripEncoding";
import {
  clearSessionDraft,
  resolveRevealDraft,
  saveSessionDraft,
  type EscapeSessionDraft,
} from "@/lib/escape/sessionDraft";
import type { EscapeProfile, SurveyAnswers, TripPreferences, TripResult } from "@/lib/escape/types";

type Stage = "survey" | "trip-type" | "loading" | "reveal";

function rebuildRecommendations(draft: EscapeSessionDraft): Recommendation[] {
  const archetypeId = scoreArchetype(draft.answers);
  return recommend(preferencesToInput(draft.preferences, archetypeId)).recommendations;
}

function EscapeStartContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const fromTrip = searchParams.get("from") === "trip";
  const encodedTrip = searchParams.get("d");

  const [stage, setStage] = useState<Stage>("survey");
  const [answers, setAnswers] = useState<SurveyAnswers | null>(null);
  const [profile, setProfile] = useState<EscapeProfile | null>(null);
  const [preferences, setPreferences] = useState<TripPreferences | null>(null);
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const [startAtOptions, setStartAtOptions] = useState(false);
  const [ready, setReady] = useState(!fromTrip);
  const restoredRef = useRef(false);

  useEffect(() => {
    if (!fromTrip) {
      setReady(true);
      return;
    }
    if (restoredRef.current) {
      setReady(true);
      return;
    }
    restoredRef.current = true;

    // URL is upgraded to ?from=trip after the first reveal in this tab —
    // keep the in-memory wizard (including the bag animation) intact.
    if (answers && preferences && recommendations.length > 0) {
      setReady(true);
      return;
    }

    const draft = resolveRevealDraft(encodedTrip);
    if (!draft) {
      // Stale back-link with nothing to restore — start clean.
      clearSessionDraft();
      router.replace("/escape/start");
      setReady(true);
      return;
    }

    saveSessionDraft(draft);
    setAnswers(draft.answers);
    setProfile(draft.profile ?? null);
    setPreferences(draft.preferences);
    setRecommendations(rebuildRecommendations(draft));
    setStartAtOptions(true);
    setStage("reveal");
    setReady(true);
    // Drop the bulky trip payload once the draft is in sessionStorage.
    if (encodedTrip) router.replace("/escape/start?from=trip");
  }, [fromTrip, encodedTrip, router, answers, preferences, recommendations.length]);

  // Keep history pointing at a restoreable reveal URL so browser-back from
  // the trip page lands on the three options instead of a blank survey.
  useEffect(() => {
    if (stage !== "reveal" || fromTrip) return;
    router.replace("/escape/start?from=trip");
  }, [stage, fromTrip, router]);

  const handleSurveyComplete = (finishedAnswers: SurveyAnswers, finishedProfile: EscapeProfile) => {
    clearSessionDraft();
    setStartAtOptions(false);
    setAnswers(finishedAnswers);
    setProfile(finishedProfile);
    setStage("trip-type");
  };

  const handleTripTypeComplete = (finishedPreferences: TripPreferences) => {
    if (!answers) return;
    setPreferences(finishedPreferences);
    const archetypeId = scoreArchetype(answers);
    const result = recommend(preferencesToInput(finishedPreferences, archetypeId));
    setRecommendations(result.recommendations);
    saveSessionDraft({
      answers,
      preferences: finishedPreferences,
      profile: profile ?? undefined,
      createdAt: Date.now(),
    });
    setStartAtOptions(false);
    setStage("loading");
  };

  const handlePick = (recommendation: Recommendation) => {
    if (!answers || !preferences) return;
    const trip: TripResult = {
      answers,
      preferences,
      destinationId: recommendation.destination.id,
      planId: recommendation.plan.id,
      hotelId: recommendation.hotel.id,
      profile: profile ?? undefined,
      createdAt: Date.now(),
    };
    saveSessionDraft({
      answers,
      preferences,
      profile: profile ?? undefined,
      createdAt: trip.createdAt,
    });
    router.push(`/escape/trip?d=${encodeTrip(trip)}`);
  };

  const handleAdjust = () => {
    setStartAtOptions(false);
    setStage("trip-type");
  };

  if (!ready) {
    return (
      <div className="min-h-screen bg-[#b7a58c] flex items-center justify-center">
        <div
          className="w-10 h-10 rounded-full border-2 animate-spin"
          style={{ borderColor: "#dcff73", borderTopColor: "transparent" }}
        />
      </div>
    );
  }

  const isWarmStage = stage === "survey" || stage === "trip-type";

  if (isWarmStage) {
    return (
      <div className="relative min-h-screen flex flex-col items-center justify-center p-4 sm:p-8 bg-[#b7a58c] overflow-hidden">
        <div
          className="absolute inset-0 bg-cover bg-center bg-fixed"
          style={{ backgroundImage: "url(/surveybg.png)" }}
          aria-hidden="true"
        />
        <div className="absolute inset-0 bg-black/50" />

        <motion.div
          key={stage}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.3 }}
          className="relative w-full flex justify-center"
        >
          {stage === "survey" && <SurveyStep onComplete={handleSurveyComplete} />}
          {stage === "trip-type" && answers && (
            <TripTypeStep answers={answers} onComplete={handleTripTypeComplete} />
          )}
        </motion.div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen bg-[#b7a58c] text-[#f5f5f4] flex flex-col items-center justify-center p-6 selection:bg-[#dcff73]/30 overflow-hidden">
      <div
        className="absolute inset-0 bg-cover bg-center bg-fixed"
        style={{ backgroundImage: "url(/surveybg.png)" }}
        aria-hidden="true"
      />
      <div className="absolute inset-0 bg-black/60" />

      <motion.div
        key={stage}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.3 }}
        className="relative w-full"
      >
        {stage === "loading" && <LoadingSequence onComplete={() => setStage("reveal")} />}
        {stage === "reveal" && preferences && (
          <MysteryBagReveal
            recommendations={recommendations}
            preferences={preferences}
            onPick={handlePick}
            onAdjust={handleAdjust}
            startAtOptions={startAtOptions}
          />
        )}
      </motion.div>
    </div>
  );
}

export default function EscapeStartPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#b7a58c] flex items-center justify-center">
          <div
            className="w-10 h-10 rounded-full border-2 animate-spin"
            style={{ borderColor: "#dcff73", borderTopColor: "transparent" }}
          />
        </div>
      }
    >
      <EscapeStartContent />
    </Suspense>
  );
}

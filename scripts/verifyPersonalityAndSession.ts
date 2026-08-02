/**
 * Verifies:
 * 1. Quiz personality (via archetype) changes destination rankings
 * 2. Session draft round-trips through trip encoding
 *
 * Run: npx tsx scripts/verifyPersonalityAndSession.ts
 */
import { scoreArchetype } from "../src/lib/escape/archetypes";
import { calculatePersonalityType, personalityToArchetype } from "../src/lib/escape/personalities";
import { preferencesToInput, recommend } from "../src/lib/escape/recommend";
import { draftFromTrip, resolveRevealDraft, type EscapeSessionDraft } from "../src/lib/escape/sessionDraft";
import { decodeTrip, encodeTrip } from "../src/lib/escape/tripEncoding";
import type { SurveyAnswers, TripPreferences, TripResult } from "../src/lib/escape/types";

let failures = 0;
function check(condition: boolean, label: string) {
  if (condition) console.log(`  ✓ ${label}`);
  else {
    failures++;
    console.log(`  ✗ FAIL: ${label}`);
  }
}

const basePreferences: TripPreferences = {
  tripStyle: "lightly planned",
  travelParty: "a mix of both",
  groupPersonality: "curious",
  budget: "$300–400",
  tripVibe: "cafés & art",
  pace: "balanced",
  availabilityStart: "Friday evening",
  availabilityEnd: "Sunday afternoon",
  companionship: "a mix of both",
  maxTravel: "3 hours away",
  accommodationStyle: "cozy and social",
  cravings: ["food-cafes", "art-culture"],
  structure: "loosely planned",
  groupSize: 4,
};

/** Survey fixtures engineered to land on distinct personalities / archetypes. */
const personalityFixtures: { label: string; answers: SurveyAnswers }[] = [
  {
    label: "socialCatalyst",
    answers: {
      socialInitiation: 90,
      groupRole: "organizer",
      conversationStyles: ["playful", "stories"],
      decisionMaking: 40,
      socialRhythm: "together",
      openness: 70,
    },
  },
  {
    label: "thoughtfulObserver",
    answers: {
      socialInitiation: 20,
      groupRole: "observer",
      conversationStyles: ["quiet", "deep"],
      decisionMaking: 60,
      socialRhythm: "smallGroups",
      openness: 30,
    },
  },
  {
    label: "steadyPlanner",
    answers: {
      socialInitiation: 50,
      groupRole: "organizer",
      conversationStyles: ["ideas", "debates"],
      decisionMaking: 85,
      socialRhythm: "balanced",
      openness: 45,
    },
  },
  {
    label: "spontaneousExplorer",
    answers: {
      socialInitiation: 85,
      groupRole: "energy",
      conversationStyles: ["playful", "variety"],
      decisionMaking: 20,
      socialRhythm: "together",
      openness: 90,
    },
  },
];

console.log("=== PERSONALITY → DESTINATION RANKINGS ===\n");

const rankingByKey: Record<string, string[]> = {};
const archetypeByLabel: Record<string, string> = {};

for (const { label, answers } of personalityFixtures) {
  const personality = calculatePersonalityType(answers);
  const archetype = personalityToArchetype(personality.id);
  const scored = scoreArchetype(answers);
  check(scored === archetype, `${label}: scoreArchetype matches personality bridge (${archetype})`);
  check(personality.id === label, `${label}: fixture resolves to expected personality (got ${personality.id})`);

  const result = recommend(preferencesToInput(basePreferences, scored));
  const ids = result.recommendations.map((r) => r.destination.id);
  rankingByKey[archetype] = ids;
  archetypeByLabel[label] = archetype;
  console.log(`  ${label} → ${personality.id} (${archetype}): ${ids.join(" → ")}`);
}

const cozy = rankingByKey["cozy-wanderer"]?.join(",");
const intentional = rankingByKey["intentional-adventurer"]?.join(",");
const social = rankingByKey["social-explorer"]?.join(",");
check(!!cozy && !!intentional && cozy !== intentional, "cozy-wanderer ranking differs from intentional-adventurer");
check(!!cozy && !!social && cozy !== social, "cozy-wanderer ranking differs from social-explorer");
check(!!intentional && !!social && intentional !== social, "intentional-adventurer ranking differs from social-explorer");

const tops = new Set(Object.values(rankingByKey).map((ids) => ids[0]));
check(tops.size >= 2, `at least 2 distinct top destinations across personalities (got ${[...tops].join(", ")})`);

console.log("\n=== SESSION DRAFT / TRIP ENCODING ===\n");

const observer = personalityFixtures.find((f) => f.label === "thoughtfulObserver")!;
const answers = observer.answers;
const prefs = basePreferences;
const recommendResult = recommend(preferencesToInput(prefs, scoreArchetype(answers)));
const pick = recommendResult.recommendations[0];
check(!!pick, "have a recommendation to encode");

const trip: TripResult = {
  answers,
  preferences: prefs,
  destinationId: pick.destination.id,
  planId: pick.plan.id,
  hotelId: pick.hotel.id,
  profile: { name: "Benny", pfp: "/pfp.png" },
  createdAt: 1_700_000_000_000,
};

const encoded = encodeTrip(trip);
const decoded = decodeTrip(encoded);
check(!!decoded, "trip encodes and decodes");
check(decoded?.destinationId === trip.destinationId, "decoded destination matches");
check(decoded?.answers.socialInitiation === answers.socialInitiation, "decoded answers preserved");

const draftFromEncoded = draftFromTrip(decoded!);
check(draftFromEncoded.preferences.budget === prefs.budget, "draftFromTrip keeps preferences");

// Simulate resolveRevealDraft with encoded trip (no window/sessionStorage in Node)
const resolved = resolveRevealDraft(encoded);
check(!!resolved, "resolveRevealDraft reads encoded trip");
check(
  JSON.stringify(resolved?.answers) === JSON.stringify(answers),
  "resolved draft answers match original survey",
);

const rebuilt = recommend(preferencesToInput(resolved!.preferences, scoreArchetype(resolved!.answers)));
const rebuiltIds = rebuilt.recommendations.map((r) => r.destination.id);
const observerArchetype = archetypeByLabel.thoughtfulObserver;
check(
  rebuiltIds.join(",") === rankingByKey[observerArchetype].join(","),
  "rebuilt recommendations from draft match original personality ranking",
);

const planner = personalityFixtures.find((f) => f.label === "steadyPlanner")!;
const otherDraft: EscapeSessionDraft = {
  answers: planner.answers,
  preferences: prefs,
  createdAt: Date.now(),
};
const otherIds = recommend(
  preferencesToInput(otherDraft.preferences, scoreArchetype(otherDraft.answers)),
).recommendations.map((r) => r.destination.id);
check(
  otherIds.join(",") !== rebuiltIds.join(","),
  "different personality draft rebuilds a different option set",
);

console.log(`\n${failures === 0 ? "ALL CHECKS PASSED" : `${failures} CHECK(S) FAILED`}`);
process.exit(failures === 0 ? 0 : 1);

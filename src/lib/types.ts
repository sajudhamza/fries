/**
 * A Location is one QR bucket: a venue or event. Attendees who join through its QR code can only
 * ever see other attendees of that same location. When the event ends every profile and video in
 * the bucket is deleted; the location itself stays so the venue can be reopened for the next event.
 */
export type EventType = "business" | "matchmaking" | "social";

export const EVENT_TYPES: Record<EventType, { label: string; blurb: string }> = {
  social: { label: "Social", blurb: "Everyone at the event can see every profile." },
  business: { label: "Business", blurb: "Networking. Everyone can see every profile, no dating preferences asked." },
  matchmaking: { label: "Matchmaking", blurb: "Guests say who they're interested in and only see matching profiles." },
};

export interface Location {
  id: string;
  /** Unguessable public code embedded in the QR URL (/l/<code>). */
  code: string;
  name: string;
  venue: string;
  /** Decides who sees whom. Locations created before event types existed are "social". */
  eventType: EventType;
  startsAt: string | null;
  endsAt: string;
  /** Set when the event was closed and its data purged. Null = open. */
  endedAt: string | null;
  createdAt: string;
}

export type ProfileStatus =
  | "awaiting_video" // joined (consented) but no video uploaded yet
  | "processing" //     video uploaded, extraction running
  | "review" //         extraction done, attendee checks the details
  | "live"; //          visible to others in the same location

export interface ProfileFields {
  name: string;
  age: number | null;
  height: string;
  pronouns: string;
  occupation: string;
  bio: string;
  hobbies: string[];
  lookingFor: string;
  /** Matchmaking events only: the guest's own gender and who they want to see. */
  gender: Gender | "";
  interestedIn: Interest | "";
  /** The guest chose to play their intro video on their profile. Off for anyone who joined before it was offered. */
  showVideo: boolean;
  /** Instagram username without the @ (optional). Never filled from the video. */
  instagram: string;
  /** Who sees the Instagram link: only people you matched with (default) or everyone at the event. */
  instagramVisibility: InstagramVisibility;
}

export type InstagramVisibility = "matches" | "everyone";

export type Gender = "man" | "woman" | "nonbinary";
export type Interest = "men" | "women" | "everyone";

export const GENDERS: Record<Gender, string> = { man: "Man", woman: "Woman", nonbinary: "Non-binary" };
export const INTERESTS: Record<Interest, string> = { men: "Men", women: "Women", everyone: "Everyone" };

export interface Profile {
  id: string;
  locationId: string;
  status: ProfileStatus;
  fields: ProfileFields;
  /** Fields that were filled from the video (shown as "from your video" on review). */
  extracted: (keyof ProfileFields)[];
  /** Small JPEG data URL grabbed from the intro video in the browser. */
  photo: string | null;
  videoKey: string | null;
  videoSeconds: number | null;
  /** Speech-to-text of the intro video. Null until transcribed; deleted with the profile. */
  transcript: string | null;
  /** Timed caption cues from the transcript, shown over the intro video. Null until transcribed. */
  captions: Caption[] | null;
  consentAt: string;
  createdAt: string;
  updatedAt: string;
}

/** One caption cue, in seconds from the start of the intro video. */
export interface Caption {
  start: number;
  end: number;
  text: string;
}

export const EMPTY_FIELDS: ProfileFields = {
  name: "",
  age: null,
  height: "",
  pronouns: "",
  occupation: "",
  bio: "",
  hobbies: [],
  lookingFor: "",
  gender: "",
  interestedIn: "",
  showVideo: false,
  instagram: "",
  instagramVisibility: "matches",
};

/**
 * Accepts "@name", "name", or an instagram.com profile link; returns the bare username, "" for
 * empty input, or null if it isn't a valid Instagram username (letters, numbers, . and _, max 30).
 */
export function parseInstagram(raw: string): string | null {
  let v = raw.trim();
  if (!v) return "";
  const link = /^(?:https?:\/\/)?(?:www\.|m\.)?instagram\.com\/([^/?#\s]+)\/?(?:[?#].*)?$/i.exec(v);
  if (link) v = link[1];
  v = v.replace(/^@/, "");
  if (!/^[A-Za-z0-9._]{1,30}$/.test(v) || v.startsWith(".") || v.endsWith(".") || v.includes("..")) return null;
  return v.toLowerCase();
}

/**
 * The profile fields guests are asked about, in form order. Drives the recording clues, the
 * "filled from your video" checklist and the review form, so all three always match.
 * Matchmaking events swap the free-text "looking for" for gender + interest dropdowns.
 */
export type FieldKey = keyof ProfileFields;

export interface FieldMeta {
  key: FieldKey;
  label: string;
  clue: string;
}

export function profileFieldsFor(eventType: EventType): FieldMeta[] {
  const matchmaking = eventType === "matchmaking";
  return [
    { key: "name", label: "Name", clue: "Your first name" },
    { key: "age", label: "Age", clue: "Your age" },
    { key: "height", label: "Height", clue: "Your height" },
    { key: "pronouns", label: "Pronouns", clue: "Your pronouns (optional)" },
    ...(matchmaking ? [{ key: "gender" as const, label: "I am", clue: "Whether you're a man, woman or non-binary" }] : []),
    { key: "occupation", label: "What you do", clue: "What you do for work" },
    { key: "bio", label: "About you", clue: "A little about yourself" },
    { key: "hobbies", label: "Hobbies", clue: "Your hobbies and interests" },
    matchmaking
      ? { key: "interestedIn", label: "Looking for", clue: "Who you're interested in: men, women or everyone" }
      : { key: "lookingFor", label: "Looking for", clue: "What you're looking for tonight" },
  ];
}

export const VIDEO_MIN_SECONDS = 15;
export const VIDEO_MAX_SECONDS = 60;
export const VIDEO_MAX_BYTES = 300 * 1024 * 1024;

// --- swiping, matching and chat ------------------------------------------------------------------

/** One person's decision about another. "block" also hides them from each other in both directions. */
export type SwipeDecision = "like" | "pass" | "block";

export interface Swipe {
  fromId: string;
  toId: string;
  locationId: string;
  decision: SwipeDecision;
  reported: boolean;
  reason: string | null;
  createdAt: string;
}

/** A mutual like. aId < bId so each pair has exactly one match. */
export interface Match {
  id: string;
  locationId: string;
  aId: string;
  bId: string;
  createdAt: string;
  /** When each side last opened the chat (null = hasn't seen the match yet). */
  aReadAt: string | null;
  bReadAt: string | null;
  lastMessageAt: string | null;
}

export type MessageKind = "text" | "meet";

export interface Message {
  id: string;
  matchId: string;
  locationId: string;
  fromId: string;
  kind: MessageKind;
  body: string;
  createdAt: string;
}

export const MESSAGE_MAX_LENGTH = 1000;

/** Wording per event type: dating language only at matchmaking events. */
export const SWIPE_COPY: Record<EventType, { deck: string; like: string; pass: string; matched: string; matches: string; empty: string }> = {
  matchmaking: { deck: "Discover", like: "Like", pass: "Pass", matched: "It's a match!", matches: "Matches", empty: "No matches yet. Keep swiping!" },
  social: { deck: "Discover", like: "Connect", pass: "Skip", matched: "You're connected!", matches: "Connections", empty: "No connections yet. Keep swiping!" },
  business: { deck: "Discover", like: "Connect", pass: "Skip", matched: "You're connected!", matches: "Connections", empty: "No connections yet. Keep swiping!" },
};

/** Quick picks for "Let's meet" (anyone can also type their own spot). */
export const MEET_SPOTS = ["At the bar", "By the entrance", "On the dance floor", "Outside / terrace", "Near the DJ / stage"];

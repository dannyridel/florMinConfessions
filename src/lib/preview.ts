import type { DailyEntry, DailyResponse } from "./supabase";

// The production build cannot enable the demo, even with this query parameter.
export const isMockPreview =
  import.meta.env.DEV && new URLSearchParams(window.location.search).get("preview") === "1";
export const PREVIEW_AUTHOR = "preview-author";
export const PREVIEW_PARTNER = "preview-partner";
export const previewNow = Date.now();
const day = 86_400_000;

export const previewEntries: Record<string, DailyEntry> = Object.fromEntries(
  [
    {
      date_slug: "dec-12",
      hoursAgo: 48,
      question: "What's one little thing that made you think of us today?",
    },
    {
      date_slug: "dec-13",
      hoursAgo: 1,
      question: "If we could spend tomorrow anywhere together, where would you choose?",
    },
  ].map(({ date_slug, hoursAgo, question }) => [
    date_slug,
    {
      date_slug,
      owner_id: PREVIEW_AUTHOR,
      video_path: "",
      spotify_url: null,
      daily_question: question,
      revealed_at: new Date(previewNow - (hoursAgo * day) / 24).toISOString(),
    },
  ]),
);

export const previewResponses: Record<string, DailyResponse> = {
  "dec-12": {
    date_slug: "dec-12",
    video_url: "https://www.loom.com/share/00000000000000000000000000000000",
    spotify_url: null,
    transcript:
      "I passed our favorite coffee shop today and wished we could stop in together. Here's a little return signal until we can.",
  },
  "dec-13": {
    date_slug: "dec-13",
    video_url: "https://www.loom.com/share/00000000000000000000000000000000",
    spotify_url: null,
    transcript:
      "I'd choose a quiet cabin, a big breakfast, and absolutely no plans. This reply is queued for tomorrow.",
  },
};

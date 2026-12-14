import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { createPortal } from "react-dom";
import type { Session } from "@supabase/supabase-js";
import { isSupabaseConfigured, supabase, type DailyEntry } from "./lib/supabase";
import ReturnTransmission from "./ReturnTransmission";
import PreviewMedia from "./PreviewMedia";
import {
  isMockPreview,
  PREVIEW_AUTHOR,
  PREVIEW_PARTNER,
  previewEntries,
  previewResponses,
  previewNow,
} from "./lib/preview";

const calendarDates = [
  ["DEC", "12", "SAT"],
  ["DEC", "13", "SUN"],
  ["DEC", "14", "MON"],
  ["DEC", "15", "TUE"],
  ["DEC", "16", "WED"],
  ["DEC", "17", "THU"],
  ["DEC", "18", "FRI"],
  ["DEC", "19", "SAT"],
  ["DEC", "20", "SUN"],
  ["DEC", "21", "MON"],
  ["DEC", "22", "TUE"],
  ["DEC", "23", "WED"],
  ["DEC", "24", "THU"],
  ["DEC", "25", "FRI"],
  ["DEC", "26", "SAT"],
  ["DEC", "27", "SUN"],
  ["DEC", "28", "MON"],
  ["DEC", "29", "TUE"],
  ["DEC", "30", "WED"],
  ["DEC", "31", "THU"],
  ["JAN", "01", "FRI"],
  ["JAN", "02", "SAT"],
  ["JAN", "03", "SUN"],
  ["JAN", "04", "MON"],
  ["JAN", "05", "TUE"],
  ["JAN", "06", "WED"],
  ["JAN", "07", "THU"],
  ["JAN", "08", "FRI"],
  ["JAN", "09", "SAT"],
  ["JAN", "10", "SUN"],
  ["JAN", "11", "MON"],
  ["JAN", "12", "TUE"],
  ["JAN", "13", "WED"],
  ["JAN", "14", "THU"],
  ["JAN", "15", "FRI"],
  ["JAN", "16", "SAT"],
] as const;

type CalendarDate = (typeof calendarDates)[number];
const VISITED_DATES_STORAGE_KEY = "flor-minute-confessions-visited-dates";

function getDateSlug([month, day]: CalendarDate) {
  return `${month.toLowerCase()}-${day}`;
}

function loadVisitedDates() {
  try {
    const savedDates = window.localStorage.getItem(VISITED_DATES_STORAGE_KEY);
    if (!savedDates) return new Set<string>();

    const parsed: unknown = JSON.parse(savedDates);
    if (Array.isArray(parsed) && parsed.every((date): date is string => typeof date === "string")) {
      return new Set(parsed);
    }

    console.error("Saved visited dates are not in the expected format.");
  } catch (error: unknown) {
    console.error("Could not load visited dates from local storage.", error);
  }

  return new Set<string>();
}

function getSpotifyTrackId(spotifyUrl: string) {
  try {
    const url = new URL(spotifyUrl);
    if (!["open.spotify.com", "spotify.com", "www.spotify.com"].includes(url.hostname)) {
      return null;
    }

    const match = url.pathname.match(
      /^\/(?:intl-[a-z]{2}(?:-[a-z]{2})?\/)?(?:embed\/)?track\/([a-zA-Z0-9]+)\/?$/,
    );
    return match?.[1] ?? null;
  } catch {
    return null;
  }
}

function getGoogleDrivePreviewUrl(sharedUrl: string) {
  try {
    const url = new URL(sharedUrl);
    if (url.protocol !== "https:" || url.hostname !== "drive.google.com") return null;

    const fileId = url.pathname.match(/^\/file\/d\/([^/]+)/)?.[1] ?? url.searchParams.get("id");
    if (!fileId || !/^[\w-]+$/.test(fileId)) return null;

    return `https://drive.google.com/file/d/${fileId}/preview`;
  } catch {
    return null;
  }
}

function HoldToRevealQuestion({ question }: { question: string }) {
  const [phase, setPhase] = useState<"idle" | "holding" | "revealed">("idle");
  const holdTimer = useRef<number | null>(null);
  const letterDelays = useRef<number[]>([]);
  const revealed = phase === "revealed";
  const letters = Array.from(question);

  const beginHold = () => {
    if (revealed || holdTimer.current !== null) return;

    letterDelays.current = letters.map(() => Math.random() * 3200);
    setPhase("holding");
    holdTimer.current = window.setTimeout(() => {
      holdTimer.current = null;
      setPhase("revealed");
    }, 4000);
  };

  const cancelHold = () => {
    if (holdTimer.current === null) return;

    window.clearTimeout(holdTimer.current);
    holdTimer.current = null;
    setPhase("idle");
  };

  useEffect(
    () => () => {
      if (holdTimer.current !== null) window.clearTimeout(holdTimer.current);
    },
    [],
  );

  return (
    <button
      type="button"
      className={`question-reveal mt-5${revealed ? " is-complete" : ""}`}
      aria-label={
        revealed
          ? undefined
          : phase === "holding"
            ? "Keep holding to form the question"
            : "Hold for 4 seconds to reveal the question"
      }
      aria-pressed={phase === "holding"}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        beginHold();
      }}
      onPointerUp={cancelHold}
      onPointerCancel={cancelHold}
      onLostPointerCapture={cancelHold}
      onBlur={cancelHold}
      onKeyDown={(event) => {
        if (event.key !== " " && event.key !== "Enter") return;
        event.preventDefault();
        if (!event.repeat) beginHold();
      }}
      onKeyUp={(event) => {
        if (event.key !== " " && event.key !== "Enter") return;
        event.preventDefault();
        cancelHold();
      }}
    >
      <span
        className={`question-reveal__answer${phase === "holding" ? " is-building" : ""}${revealed ? " is-revealed" : ""}`}
        aria-hidden={!revealed}
        aria-live="polite"
      >
        {letters.map((letter, index) => (
          <span
            key={index}
            className={`question-reveal__letter${phase === "holding" ? " is-fading" : ""}${revealed ? " is-visible" : ""}`}
            style={
              phase === "holding"
                ? { animationDelay: `${letterDelays.current[index]}ms` }
                : undefined
            }
          >
            {letter}
          </span>
        ))}
      </span>
      {revealed && (
        <span
          className="absolute right-4 top-4 h-1.5 w-1.5 rotate-45 bg-cyan-100 shadow-[0_0_9px_rgba(165,243,252,.9)]"
          aria-hidden="true"
        />
      )}
      {phase === "idle" && (
        <span className="question-reveal__prompt">Hold for 4 seconds to reveal</span>
      )}
    </button>
  );
}

type SpaceCatMode = "float" | "fly" | "roll" | "play" | "groom";
type SpaceCatPosition = { left: number; bottom: number };
type SpaceCatFacing = "left" | "right";

function SpaceCatHelmet({ petted, blinking }: { petted: boolean; blinking: boolean }) {
  return (
    <g>
      <path
        d="M21 2H24V3H27V4H29V6H30V8H31V10H32V13H31V16H30V18H29V20H27V21H24V22H21V21H18V20H16V18H15V16H14V13H13V10H14V8H15V6H16V4H18V3H21Z M21 4H24V5H27V6H28V8H29V10H30V13H29V16H28V18H27V19H24V20H21V19H18V18H17V16H16V13H15V10H16V8H17V6H18V5H21Z"
        fill="#514262"
        fillRule="evenodd"
      />
      <path d="M21 3H24V4H21ZM18 4H21V5H18ZM16 6H18V8H16ZM15 9H16V12H15Z" fill="#a5f3fc" />
      <path d="M17 6H18V5H20V4H22V5H20V6H18V7H17Z" fill="#e6fbff" />
      <path
        d="M18 12V8H19V6H20V4H21V6H22V8H23V12ZM24 12V8H25V6H26V4H27V6H28V8H29V12Z"
        fill="#514262"
      />
      <path d="M19 10V8H20V6H21V8H22V10ZM25 10V8H26V6H27V8H28V10Z" fill="#e68eb4" />
      <path
        d="M18 14V11H19V10H21V11H26V10H28V11H29V14H28V16H26V17H21V16H19V15H18Z"
        fill="#b8a5ce"
      />
      {petted ? (
        <path
          d="M20 14H21V13H22V14H23V15H22V14H21V15H20ZM25 14H26V13H27V14H28V15H27V14H26V15H25Z"
          fill="#30243f"
        />
      ) : blinking ? (
        <path d="M20 14H23V15H20ZM26 14H29V15H26Z" fill="#30243f" />
      ) : (
        <>
          <path d="M20 12H22V15H20ZM26 12H28V15H26Z" fill="#30243f" />
          <path d="M20 12H21V13H20ZM26 12H27V13H26Z" fill="#a5f3fc" />
          <path d="M21 14H22V15H21ZM27 14H28V15H27Z" fill="#fff" />
        </>
      )}
      <path d="M23 15H25V16H23Z" fill="#e68eb4" />
      <path
        d={petted ? "M22 17H26V18H22Z" : "M22 17H23V18H25V17H26V18H25V19H23V18H22Z"}
        fill="#493b5d"
      />
      <path d="M18 15H19V16H18ZM28 15H29V16H28Z" fill="#f2a9ce" />
      <path d="M16 12H17V13H18V14H17V13H16ZM29 12H30V13H31V14H29V13Z" fill="#30243f" />
      <path d="M21 3H22V-3H25V-2H24V1H23V3H22V4H21Z" fill="#514262" />
      <path d="M22 1V-2H23V-3H25V-2H24V-1H23V2H22Z" fill="#a5f3fc" />
      <path d="M23 -3H25V-2H23Z" fill="#e6fbff" />
      <path d="M17 8H18V9H17ZM28 7H29V8H28Z" fill="#e6fbff" />
    </g>
  );
}

function SpaceCat() {
  const [visible, setVisible] = useState(false);
  const [mode, setMode] = useState<SpaceCatMode>("float");
  const [position, setPosition] = useState<SpaceCatPosition>({ left: -170, bottom: 24 });
  const [facing, setFacing] = useState<SpaceCatFacing>("right");
  const [walkFrame, setWalkFrame] = useState(false);
  const [petted, setPetted] = useState(false);
  const [blinking, setBlinking] = useState(false);
  const positionRef = useRef(position);
  const appeared = useRef(false);
  const performingAction = useRef(false);
  const actionEndTimer = useRef<number | null>(null);
  const petTimer = useRef<number | null>(null);

  useEffect(() => {
    let idleTimer: number | null = null;
    const scheduleAppearance = () => {
      if (idleTimer !== null) window.clearTimeout(idleTimer);
      if (appeared.current) return;

      idleTimer = window.setTimeout(() => {
        appeared.current = true;
        setVisible(true);
      }, 16000);
    };
    const handleActivity = () => scheduleAppearance();

    scheduleAppearance();
    window.addEventListener("pointermove", handleActivity, { passive: true });
    window.addEventListener("pointerdown", handleActivity, { passive: true });
    window.addEventListener("keydown", handleActivity);
    window.addEventListener("scroll", handleActivity, { passive: true });
    window.addEventListener("touchstart", handleActivity, { passive: true });

    return () => {
      if (idleTimer !== null) window.clearTimeout(idleTimer);
      window.removeEventListener("pointermove", handleActivity);
      window.removeEventListener("pointerdown", handleActivity);
      window.removeEventListener("keydown", handleActivity);
      window.removeEventListener("scroll", handleActivity);
      window.removeEventListener("touchstart", handleActivity);
    };
  }, []);

  useEffect(() => {
    if (!visible) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const getRandomPosition = (): SpaceCatPosition => {
      const maxLeft = Math.max(0, window.innerWidth - 120);
      const maxBottom = Math.max(24, window.innerHeight * 0.28);
      return {
        left: Math.random() * maxLeft,
        bottom: 24 + Math.random() * (maxBottom - 24),
      };
    };
    const moveToRandomPosition = (initial = false) => {
      if (reducedMotion && !initial) return;

      const nextPosition = getRandomPosition();
      const previousPosition = positionRef.current;
      positionRef.current = nextPosition;
      setPosition(nextPosition);
      if (!initial) setFacing(nextPosition.left >= previousPosition.left ? "right" : "left");
    };
    const chooseIdleMode = () => (Math.random() < 0.55 ? "fly" : "float");

    moveToRandomPosition(true);

    const wanderTimer = window.setInterval(() => {
      if (performingAction.current) return;
      const nextMode = chooseIdleMode();
      setMode(nextMode);
      if (nextMode === "fly") moveToRandomPosition();
    }, 6500);

    const actionTimer = window.setInterval(() => {
      const actions: SpaceCatMode[] = ["roll", "play", "groom"];
      const nextAction = actions[Math.floor(Math.random() * actions.length)];
      performingAction.current = true;
      setMode(nextAction);
      moveToRandomPosition();

      if (actionEndTimer.current !== null) window.clearTimeout(actionEndTimer.current);
      actionEndTimer.current = window.setTimeout(() => {
        performingAction.current = false;
        const nextMode = chooseIdleMode();
        setMode(nextMode);
        if (nextMode === "fly") moveToRandomPosition();
        actionEndTimer.current = null;
      }, 3800);
    }, 16_000);

    return () => {
      window.clearInterval(wanderTimer);
      window.clearInterval(actionTimer);
      if (actionEndTimer.current !== null) {
        window.clearTimeout(actionEndTimer.current);
        actionEndTimer.current = null;
      }
    };
  }, [visible]);

  useEffect(() => {
    if (
      !visible ||
      (mode !== "fly" && mode !== "roll") ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      setWalkFrame(false);
      return;
    }

    const frameTimer = window.setInterval(() => {
      setWalkFrame((frame) => !frame);
    }, 260);

    return () => window.clearInterval(frameTimer);
  }, [mode, visible]);

  useEffect(() => {
    if (!visible) return;

    let blinkTimer: number;
    let blinkEndTimer: number | null = null;
    const scheduleBlink = () => {
      blinkTimer = window.setTimeout(
        () => {
          setBlinking(true);
          blinkEndTimer = window.setTimeout(() => {
            setBlinking(false);
            scheduleBlink();
          }, 140);
        },
        2600 + Math.random() * 2800,
      );
    };

    scheduleBlink();
    return () => {
      window.clearTimeout(blinkTimer);
      if (blinkEndTimer !== null) window.clearTimeout(blinkEndTimer);
    };
  }, [visible]);

  useEffect(
    () => () => {
      if (petTimer.current !== null) window.clearTimeout(petTimer.current);
    },
    [],
  );

  const petCat = () => {
    setPetted(true);
    if (petTimer.current !== null) window.clearTimeout(petTimer.current);
    petTimer.current = window.setTimeout(() => {
      setPetted(false);
      petTimer.current = null;
    }, 1200);
  };

  const directionTransform = facing === "left" ? "translate(32 0) scale(-1 1)" : undefined;
  if (!visible) return null;

  return createPortal(
    <div
      className={`space-cat-widget space-cat--${mode} is-facing-${facing}${petted ? " is-petted" : ""}`}
      style={{ left: `${position.left}px`, bottom: `${position.bottom}px` }}
    >
      {petted && (
        <span className="space-cat__speech" role="status">
          meow~!
        </span>
      )}
      <button
        type="button"
        className="space-cat__button"
        aria-label="Pet the space cat"
        onClick={petCat}
      >
        <span className="space-cat__planet" aria-hidden="true">
          <span className="space-cat__planet-ring" />
          <span className="space-cat__planet-core" />
        </span>
        <svg
          className="space-cat__art"
          viewBox="0 0 32 32"
          shapeRendering="crispEdges"
          aria-hidden="true"
        >
          <g transform={directionTransform}>
            <g className="space-cat__tail">
              <path d="M8 22H6V20H5V17H6V14H8V12H10V13H9V16H8V19H10V21H12V23H10Z" fill="#514262" />
              <path d="M7 18V15H8V13H10V14H9V17H8V19H10V20H8V19H7Z" fill="#c2b2d4" />
            </g>
            {walkFrame ? (
              <>
                <path
                  d="M8 19H10V23H9V26H7V25H6V23H8ZM11 19H13V22H14V26H12V25H10V22H11ZM18 18H20V22H21V25H19V24H17V21H18ZM22 17H24V21H25V24H23V23H21V20H22Z"
                  fill="#514262"
                />
                <path
                  d="M7 24H9V25H7ZM11 24H13V25H11ZM18 23H20V24H18ZM22 22H24V23H22Z"
                  fill="#d7c8e8"
                />
              </>
            ) : (
              <>
                <path
                  d="M8 19H10V22H11V25H9V26H7V25H6V23H8ZM11 19H13V22H12V25H14V27H12V26H10V22H11ZM18 18H20V21H19V24H21V26H19V25H17V21H18ZM22 17H24V20H25V23H23V24H21V20H22Z"
                  fill="#514262"
                />
                <path
                  d="M7 24H10V25H7ZM11 25H13V26H11ZM18 23H20V24H18ZM22 22H24V23H22Z"
                  fill="#d7c8e8"
                />
              </>
            )}
            <path
              d="M6 17H7V15H9V14H13V13H19V14H22V15H24V17H25V19H24V21H22V22H19V21H16V22H13V21H10V20H8V19H6Z"
              fill="#514262"
            />
            <path
              d="M8 17H9V15H13V14H19V15H22V16H23V18H24V19H22V20H19V19H16V20H13V19H10V18H8Z"
              fill="#9b88b8"
            />
            <path d="M10 15H12V17H11V18H9V16H10ZM14 14H15V16H14ZM18 14H19V16H18Z" fill="#6d5b86" />
            <path d="M13 18H16V19H19V20H17V21H14V20H12V19H13Z" fill="#d8cbed" />
            <path d="M16 17H18V19H16Z" fill="#a5f3fc" />
            <path d="M16 18H18V20H16Z" fill="#30243f" />
            <path d="M16 18H17V19H16Z" fill="#f1fbff" />
            <path d="M14 20H15V21H14Z" fill="#e68eb4" />
            <path d="M19 19H21V20H19Z" fill="#8ce5f2" />
            <path d="M17 21H18V22H17Z" fill="#a5f3fc" />
            <path
              className="space-cat__play-paw"
              d="M22 19H24V18H26V19H25V21H24V22H22V21Z"
              fill="#e0d2eb"
            />
            <path
              className="space-cat__groom-paw"
              d="M25 18H26V16H27V15H29V16H28V18H27V20H25Z"
              fill="#e6d9f1"
            />
            <path className="space-cat__tongue" d="M26 17H27V19H26V18H25V17Z" fill="#f091bd" />
            <SpaceCatHelmet petted={petted} blinking={blinking} />
          </g>
        </svg>
      </button>
    </div>,
    document.body,
  );
}

function getDateFromHash(): CalendarDate | null {
  const match = window.location.hash.match(/^#\/date\/(dec|jan)-(\d{2})$/);
  if (!match) return null;

  return calendarDates.find((date) => getDateSlug(date) === `${match[1]}-${match[2]}`) ?? null;
}

export default function App() {
  const [selectedDate, setSelectedDate] = useState<CalendarDate | null>(getDateFromHash);
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(!isMockPreview);
  const [previewRole, setPreviewRole] = useState<"author" | "partner">("author");
  const [previewLater, setPreviewLater] = useState(false);
  const [mockResponses, setMockResponses] = useState(previewResponses);
  const mockNow = previewNow + (previewLater ? 24 * 60 * 60 * 1000 : 0);
  const userId = isMockPreview
    ? previewRole === "author"
      ? PREVIEW_AUTHOR
      : PREVIEW_PARTNER
    : session?.user.id;
  const [authError, setAuthError] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [signInPending, setSignInPending] = useState(false);
  const [dailyEntries, setDailyEntries] = useState<Record<string, DailyEntry>>(
    isMockPreview ? previewEntries : {},
  );
  const [entriesLoading, setEntriesLoading] = useState(false);
  const [entriesError, setEntriesError] = useState<string | null>(null);
  const [visitedDates, setVisitedDates] = useState<Set<string>>(loadVisitedDates);

  useEffect(() => {
    const handleHashChange = () => setSelectedDate(getDateFromHash());
    window.addEventListener("hashchange", handleHashChange);
    return () => window.removeEventListener("hashchange", handleHashChange);
  }, []);

  useEffect(() => {
    if (isMockPreview) return;
    if (!supabase) {
      setAuthLoading(false);
      return;
    }

    let active = true;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setAuthLoading(false);
    });

    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) setAuthError(error.message);
        setSession(data.session);
        setAuthLoading(false);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setAuthError(error instanceof Error ? error.message : "Could not check your login.");
        setAuthLoading(false);
      });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (isMockPreview) return;
    const client = supabase;
    if (!client || !session) {
      setDailyEntries({});
      setEntriesLoading(false);
      setEntriesError(null);
      return;
    }

    let active = true;
    const loadEntries = async (showLoading = false) => {
      if (showLoading) setEntriesLoading(true);
      const { data, error } = await client
        .from("daily_entries")
        .select("date_slug, video_path, spotify_url, daily_question, revealed_at, owner_id");

      if (!active) return;
      if (error) {
        setEntriesError(error.message);
      } else {
        setEntriesError(null);
        setDailyEntries(Object.fromEntries(data.map((entry) => [entry.date_slug, entry])));
      }
      if (showLoading) setEntriesLoading(false);
    };

    void loadEntries(true).catch((error: unknown) => {
      if (!active) return;
      setEntriesError(error instanceof Error ? error.message : "Could not load daily entries.");
      setEntriesLoading(false);
    });
    const refreshTimer = window.setInterval(() => {
      void loadEntries().catch((error: unknown) => {
        if (!active) return;
        setEntriesError(error instanceof Error ? error.message : "Could not load daily entries.");
      });
    }, 60_000);

    return () => {
      active = false;
      window.clearInterval(refreshTimer);
    };
  }, [session]);

  const selectedEntry = selectedDate ? dailyEntries[getDateSlug(selectedDate)] : undefined;
  const videoPreviewUrl = selectedEntry ? getGoogleDrivePreviewUrl(selectedEntry.video_path) : null;
  const spotifyTrackId = selectedEntry?.spotify_url
    ? getSpotifyTrackId(selectedEntry.spotify_url)
    : null;

  useEffect(() => {
    if (authLoading || !userId || entriesLoading || entriesError || !selectedDate || !selectedEntry)
      return;

    const dateSlug = getDateSlug(selectedDate);
    setVisitedDates((previousDates) => {
      if (previousDates.has(dateSlug)) return previousDates;
      return new Set(previousDates).add(dateSlug);
    });
  }, [authLoading, userId, entriesLoading, entriesError, selectedDate, selectedEntry]);

  useEffect(() => {
    try {
      if (!isMockPreview)
        window.localStorage.setItem(VISITED_DATES_STORAGE_KEY, JSON.stringify([...visitedDates]));
    } catch (error: unknown) {
      console.error("Could not save visited dates to local storage.", error);
    }
  }, [visitedDates]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [selectedDate]);

  const handleSignIn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase) return;

    setSignInPending(true);
    setAuthError(null);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setAuthError(error.message);
      else setPassword("");
    } catch (error: unknown) {
      setAuthError(error instanceof Error ? error.message : "Could not sign in.");
    } finally {
      setSignInPending(false);
    }
  };

  const handleSignOut = async () => {
    if (!supabase) return;
    setAuthError(null);
    try {
      const { error } = await supabase.auth.signOut();
      if (error) setAuthError(error.message);
    } catch (error: unknown) {
      setAuthError(error instanceof Error ? error.message : "Could not sign out.");
    }
  };

  return (
    <div className="min-h-screen flex flex-col overflow-hidden bg-[#10021f] text-white selection:bg-violet-200 selection:text-[#140322]">
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_15%_8%,rgba(109,40,217,.34),transparent_34%),radial-gradient(ellipse_at_88%_38%,rgba(126,34,206,.24),transparent_30%),radial-gradient(ellipse_at_48%_90%,rgba(76,29,149,.32),transparent_42%),linear-gradient(180deg,#140326_0%,#0b0315_52%,#130323_100%)]" />
        <div className="absolute -left-48 top-24 h-[34rem] w-[34rem] rounded-full bg-fuchsia-500/10 blur-[56px] sm:blur-[130px]" />
        <div className="absolute -right-40 top-[35rem] h-[32rem] w-[32rem] rounded-full bg-violet-400/10 blur-[64px] sm:blur-[150px]" />
        <div className="absolute inset-0 opacity-55 [background-image:radial-gradient(circle_at_12%_18%,rgba(255,255,255,.9)_0_1px,transparent_1.5px),radial-gradient(circle_at_72%_28%,rgba(221,214,254,.8)_0_1px,transparent_1.4px),radial-gradient(circle_at_38%_74%,rgba(255,255,255,.75)_0_1px,transparent_1.3px),radial-gradient(circle_at_88%_84%,rgba(196,181,253,.8)_0_1px,transparent_1.5px)] [background-size:190px_170px,240px_210px,170px_230px,260px_190px]" />
        <div className="absolute left-1/2 top-72 h-[52rem] w-[52rem] -translate-x-1/2 rounded-full border border-violet-300/[0.06]" />
        <div className="absolute left-1/2 top-[25rem] h-[34rem] w-[72rem] -translate-x-1/2 rotate-[-12deg] rounded-[50%] border border-fuchsia-100/[0.055]" />
        <div className="absolute inset-0 opacity-[0.028] [background-image:linear-gradient(rgba(255,255,255,.7)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.7)_1px,transparent_1px)] [background-size:80px_80px]" />
      </div>

      <header className="relative z-10 border-b border-violet-200/15 bg-[#10021f]/60 shadow-[0_1px_35px_rgba(109,40,217,.12)] backdrop-blur-sm sm:backdrop-blur-2xl">
        <div className="mx-auto grid w-full max-w-7xl grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center px-5 py-5 sm:px-8 lg:px-12">
          <a
            href="#calendar"
            className="group col-start-1 flex items-center gap-3 justify-self-start"
            aria-label="The Daily Orbit home"
          >
            <span>
              <span className="block text-[0.6rem] font-medium uppercase tracking-[0.34em] text-violet-200/55">
                December 12 — January 16
              </span>
              <span className="block text-sm font-semibold tracking-[0.2em] text-white/95">
                Flor Minute Confessions
              </span>
            </span>
          </a>

          <div className="col-start-2 hidden items-center gap-3 rounded-full border border-violet-200/15 bg-violet-200/[0.04] px-4 py-2 text-[0.65rem] uppercase tracking-[0.2em] text-violet-100/60 md:flex">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full rounded-full bg-cyan-200 opacity-60 shadow-[0_0_12px_rgba(165,243,252,.85)]" />
              <span className="relative m-auto h-1 w-1 rounded-full bg-white" />
            </span>
            Reveals daily at 8:00 AM PST
          </div>
          {session && (
            <button
              type="button"
              onClick={handleSignOut}
              className="col-start-3 justify-self-end rounded-full border border-violet-200/20 px-4 py-2 text-[0.65rem] uppercase tracking-[0.16em] text-violet-100/65 transition-colors hover:border-cyan-100/50 hover:text-white"
            >
              Sign out
            </button>
          )}
        </div>
      </header>

      <main className="relative z-10 flex-1">
        {isMockPreview && (
          <aside
            className="mx-auto max-w-7xl border-b border-cyan-100/20 bg-cyan-100/[0.06] px-5 py-5 text-sm text-cyan-50 sm:px-8"
            aria-label="Mock preview controls"
          >
            <p className="font-medium">Local mock preview</p>
            <p className="mt-1 text-xs leading-5 text-violet-100/65">
              Sample content only. Edits reset on reload. No Supabase, Slack, or external media
              requests.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-4">
              <label>
                View as
                <select
                  className="ml-2 rounded border border-cyan-100/30 bg-[#140322] p-2"
                  value={previewRole}
                  onChange={(event) => setPreviewRole(event.target.value as "author" | "partner")}
                >
                  <option value="author">Me · reply author</option>
                  <option value="partner">Her · recipient</option>
                </select>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={previewLater}
                  onChange={(event) => setPreviewLater(event.target.checked)}
                />
                Advance time by 24 hours
              </label>
              <a className="underline underline-offset-4" href="#/date/dec-12">
                Delivered sample
              </a>
              <a className="underline underline-offset-4" href="#/date/dec-13">
                Queued sample
              </a>
              <a className="underline underline-offset-4" href="#calendar">
                Calendar
              </a>
            </div>
          </aside>
        )}
        {!isSupabaseConfigured && !isMockPreview && (
          <section className="mx-auto max-w-xl px-5 py-24 text-center">
            <h1 className="text-2xl font-light">Supabase setup needed</h1>
            <p className="mt-4 text-sm leading-6 text-violet-100/60">
              Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your local environment and GitHub
              Actions variables to enable sign-in.
            </p>
          </section>
        )}

        {isSupabaseConfigured && authLoading && (
          <p className="px-5 py-24 text-center text-sm text-violet-100/60">Checking your login…</p>
        )}

        {isSupabaseConfigured && !authLoading && !session && (
          <section className="mx-auto max-w-md px-5 py-24">
            <form
              onSubmit={handleSignIn}
              className="rounded-2xl border border-violet-200/20 bg-violet-200/[0.04] p-7 shadow-[0_24px_80px_rgba(5,0,14,.4)]"
            >
              <p className="text-[0.65rem] uppercase tracking-[0.24em] text-violet-100/50">
                Private access
              </p>
              <h1 className="mt-3 text-3xl font-light">Sign in</h1>
              <label className="mt-8 block text-sm text-violet-100/70" htmlFor="email">
                Email
              </label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="mt-2 w-full rounded-lg border border-violet-200/20 bg-[#0b0315] px-4 py-3 text-white outline-none focus:border-cyan-100/60"
              />
              <label className="mt-5 block text-sm text-violet-100/70" htmlFor="password">
                Password
              </label>
              <input
                id="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="mt-2 w-full rounded-lg border border-violet-200/20 bg-[#0b0315] px-4 py-3 text-white outline-none focus:border-cyan-100/60"
              />
              {authError && (
                <p className="mt-4 text-sm text-rose-200" role="alert">
                  {authError}
                </p>
              )}
              <button
                type="submit"
                disabled={signInPending}
                className="mt-7 w-full rounded-lg border border-cyan-100/40 bg-violet-200/[0.08] px-4 py-3 text-sm text-white transition-colors hover:bg-violet-200/[0.14] disabled:cursor-wait disabled:opacity-60"
              >
                {signInPending ? "Signing in…" : "Sign in"}
              </button>
            </form>
          </section>
        )}

        {userId && (
          <>
            {authError && (
              <p className="mx-auto max-w-7xl px-5 pt-6 text-sm text-rose-200" role="alert">
                {authError}
              </p>
            )}
            {entriesError && (
              <p className="mx-auto max-w-7xl px-5 pt-6 text-sm text-rose-200" role="alert">
                Could not load the reveal schedule: {entriesError}
              </p>
            )}
            {entriesLoading && (
              <p className="mx-auto max-w-7xl px-5 pt-6 text-sm text-violet-100/50">
                Checking the reveal schedule…
              </p>
            )}
            {!selectedDate && (
              <section
                id="calendar"
                className="mx-auto w-full max-w-7xl px-5 pb-24 pt-12 sm:px-8 lg:px-12 lg:pt-16"
              >
                <div className="relative mb-6 flex flex-wrap items-center justify-between gap-4 overflow-hidden border-y border-violet-200/15 bg-violet-200/[0.025] px-1 py-4">
                  <span className="absolute left-0 top-0 h-px w-24 bg-gradient-to-r from-violet-300/80 to-transparent shadow-[0_0_10px_rgba(196,181,253,.6)]" />
                  <p className="flex items-center gap-3 text-xs uppercase tracking-[0.26em] text-violet-100/55">
                    <span className="text-violet-300/80">⌖</span>
                    Choose a date
                  </p>
                  <aside
                    aria-label="Calendar status key"
                    className="flex items-center gap-5 text-[0.62rem] uppercase tracking-[0.2em] text-violet-100/60"
                  >
                    <span className="flex items-center gap-2">
                      <span className="h-2 w-2 rotate-45 border border-cyan-100 bg-cyan-100 shadow-[0_0_9px_rgba(165,243,252,.9)]" />
                      Visited
                    </span>
                    <span className="flex items-center gap-2">
                      <span className="h-2 w-2 rotate-45 border border-violet-200/35" />
                      Unvisited
                    </span>
                  </aside>
                </div>

                <div className="pb-8">
                  <div className="grid grid-cols-7 gap-1.5 sm:gap-3">
                    {["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"].map((weekday) => (
                      <div
                        key={weekday}
                        className="pb-1 text-center text-[0.5rem] font-medium tracking-[0.08em] text-violet-100/35 sm:text-[0.58rem] sm:tracking-[0.24em]"
                      >
                        {weekday}
                      </div>
                    ))}
                    {Array.from({ length: 6 }).map((_, index) => (
                      <div
                        key={`opening-space-${index}`}
                        className="min-h-24 rounded-lg border border-dashed border-violet-200/[0.045] bg-violet-200/[0.012] sm:min-h-40 sm:rounded-[0.85rem]"
                        aria-hidden="true"
                      />
                    ))}
                    {calendarDates.map((date, index) => {
                      const [month, day, weekday] = date;
                      const dateSlug = getDateSlug(date);
                      const revealed = Boolean(dailyEntries[dateSlug]);
                      const visited = revealed && visitedDates.has(dateSlug);
                      return (
                        <a
                          key={dateSlug}
                          href={revealed ? `#/date/${dateSlug}` : undefined}
                          aria-disabled={!revealed}
                          className={`group relative min-h-24 overflow-visible rounded-lg border p-2 transition-all duration-500 hover:z-20 sm:min-h-40 sm:rounded-[0.85rem] sm:p-4 ${
                            revealed
                              ? "date-card-shine border-violet-200/30 bg-[linear-gradient(145deg,rgba(139,92,246,.13),rgba(255,255,255,.025))] shadow-[inset_0_1px_0_rgba(255,255,255,.1),0_12px_35px_rgba(5,0,14,.25)] hover:-translate-y-1 hover:border-cyan-100/55 hover:bg-violet-200/[0.1] hover:shadow-[0_0_0_1px_rgba(165,243,252,.08),0_0_38px_rgba(139,92,246,.28)]"
                              : "cursor-default border-violet-200/10 bg-[#170728]/45 text-violet-100/30 grayscale-[.65]"
                          }`}
                        >
                          {revealed && (
                            <>
                              <span
                                className="date-orbit pointer-events-none absolute -inset-x-[12%] -inset-y-[18%] z-10 rounded-[50%] border border-cyan-100/0 opacity-0 transition-opacity duration-300 group-hover:border-cyan-100/10 group-hover:opacity-100"
                                aria-hidden="true"
                                style={
                                  { "--orbit-delay": `${Math.random() * -9}s` } as CSSProperties
                                }
                              >
                                <span className="date-electron-track absolute inset-0">
                                  <span className="date-electron absolute -top-1 left-1/2 h-2 w-2 -translate-x-1/2 rotate-45 bg-cyan-100 shadow-[0_0_8px_2px_rgba(165,243,252,.85)]" />
                                </span>
                                <span className="date-electron-track-opposite absolute inset-0">
                                  <span className="date-electron-opposite absolute -top-0.5 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-violet-100 shadow-[0_0_8px_2px_rgba(221,214,254,.7)]" />
                                </span>
                              </span>
                              <span
                                className="date-orbit-reverse pointer-events-none absolute -inset-x-[8%] -inset-y-[13%] z-10 rounded-[50%] border border-violet-200/0 opacity-0 transition-opacity duration-300 group-hover:border-violet-200/[0.08] group-hover:opacity-100"
                                aria-hidden="true"
                                style={
                                  { "--orbit-delay": `${Math.random() * -12}s` } as CSSProperties
                                }
                              >
                                <span className="date-electron-track-slow absolute inset-0">
                                  <span className="date-electron-slow absolute -top-0.5 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rotate-45 bg-white shadow-[0_0_7px_2px_rgba(255,255,255,.75)]" />
                                </span>
                                <span className="date-electron-track-slow-opposite absolute inset-0">
                                  <span className="date-electron-slow-opposite absolute -top-0.5 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-fuchsia-100 shadow-[0_0_6px_2px_rgba(250,232,255,.65)]" />
                                </span>
                              </span>
                            </>
                          )}
                          <span className="absolute right-3 top-10 h-10 w-10 rounded-full border border-violet-200/[0.06]" />
                          <span className="absolute right-6 top-[3.25rem] h-4 w-4 rounded-full border border-violet-200/[0.08]" />
                          <div className="flex items-start justify-between">
                            <span className="text-[0.5rem] font-medium tracking-[0.08em] text-violet-100/65 sm:text-[0.62rem] sm:tracking-[0.26em]">
                              {month}
                            </span>
                            {visited ? (
                              <span className="h-1.5 w-1.5 rotate-45 bg-cyan-100 shadow-[0_0_9px_rgba(165,243,252,.9)]" />
                            ) : !revealed ? (
                              <svg
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.4"
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              >
                                <rect x="5" y="10" width="14" height="10" rx="2" />
                                <path d="M8 10V7a4 4 0 0 1 8 0v3" />
                              </svg>
                            ) : (
                              <span className="h-2 w-2 rotate-45 border border-violet-200/35" />
                            )}
                          </div>
                          <span className="relative mt-4 block text-2xl font-light tracking-[-0.04em] text-white/95 sm:mt-6 sm:text-4xl">
                            {day}
                          </span>
                          <div className="absolute inset-x-2 bottom-2 flex items-end justify-between sm:inset-x-4 sm:bottom-4">
                            <span className="hidden text-[0.58rem] tracking-[0.22em] text-violet-100/35 sm:inline">
                              {weekday}
                            </span>
                            {revealed && (
                              <span className="translate-x-2 text-lg text-cyan-100/0 transition-all duration-300 group-hover:translate-x-0 group-hover:text-cyan-100/90">
                                →
                              </span>
                            )}
                          </div>
                          {revealed && (
                            <span className="absolute -bottom-10 -right-10 h-24 w-24 rounded-full bg-violet-300/0 blur-2xl transition-colors duration-500 group-hover:bg-violet-300/25" />
                          )}
                          <span className="sr-only">Day {index + 1}</span>
                        </a>
                      );
                    })}
                  </div>
                </div>
              </section>
            )}

            {selectedDate && (
              <section
                id="daily-page"
                className="relative border-y border-violet-200/10 bg-[#09010f]/35 px-5 pt-12 pb-24 shadow-[inset_0_30px_80px_rgba(7,0,14,.3)] sm:px-8 sm:pt-16 lg:px-12 lg:pt-20 lg:pb-32"
              >
                <div
                  className="pointer-events-none absolute inset-0 opacity-30 [background-image:radial-gradient(circle_at_20%_30%,rgba(255,255,255,.8)_0_1px,transparent_1.5px),radial-gradient(circle_at_75%_72%,rgba(196,181,253,.8)_0_1px,transparent_1.4px)] [background-size:220px_190px,280px_240px]"
                  aria-hidden="true"
                />
                <div className="mx-auto w-full max-w-7xl">
                  <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <p className="text-[0.65rem] uppercase tracking-[0.24em] text-cyan-100/60">
                        {selectedDate[2]} · {selectedDate[0]}
                      </p>
                      <h1 className="mt-1 text-3xl font-light tracking-wide text-white sm:text-5xl">
                        {selectedDate[0] === "DEC" ? "December" : "January"}{" "}
                        {Number(selectedDate[1])}
                      </h1>
                    </div>
                    <a
                      href="#calendar"
                      className="w-fit rounded-full border border-violet-200/25 bg-violet-200/[0.035] px-5 py-2.5 text-[0.65rem] uppercase tracking-[0.2em] text-violet-100/60 backdrop-blur-md transition-all duration-300 hover:border-cyan-100/60 hover:text-white hover:shadow-[0_0_26px_rgba(139,92,246,.3)]"
                    >
                      Back to calendar
                    </a>
                  </div>

                  {entriesError ? (
                    <p
                      className="rounded-xl border border-rose-200/20 bg-rose-200/[0.04] p-6 text-sm text-rose-100"
                      role="alert"
                    >
                      Could not load this date: {entriesError}
                    </p>
                  ) : entriesLoading ? (
                    <p className="rounded-xl border border-violet-200/15 bg-violet-200/[0.03] p-6 text-sm text-violet-100/60">
                      Checking this day’s reveal status…
                    </p>
                  ) : !selectedEntry ? (
                    <p className="rounded-xl border border-violet-200/15 bg-violet-200/[0.03] p-6 text-sm text-violet-100/60">
                      This day has not been revealed yet. Come back at its scheduled time.
                    </p>
                  ) : (
                    <>
                      <div className="grid gap-4 lg:grid-cols-[1.65fr_1fr]">
                        <article className="overflow-hidden rounded-2xl border border-violet-200/20 bg-violet-200/[0.04] p-3 shadow-[0_24px_80px_rgba(5,0,14,.4)] backdrop-blur-sm">
                          <div className="overflow-hidden rounded-xl border border-violet-200/10 bg-[#090111]">
                            {isMockPreview ? (
                              <PreviewMedia kind="video" title="Her original transmission" />
                            ) : videoPreviewUrl ? (
                              <iframe
                                className="aspect-video w-full"
                                title="Daily video on Google Drive"
                                src={videoPreviewUrl}
                                allow="autoplay; fullscreen"
                                allowFullScreen
                                loading="lazy"
                              />
                            ) : (
                              <p className="p-8 text-sm text-rose-100" role="alert">
                                Add a Google Drive share link with access set to “Anyone with the
                                link” for this video.
                              </p>
                            )}
                          </div>
                        </article>

                        <div className="grid gap-4">
                          <article className="rounded-2xl border border-violet-200/20 bg-violet-200/[0.04] p-6 shadow-[0_18px_55px_rgba(5,0,14,.28)]">
                            <p className="text-[0.65rem] uppercase tracking-[0.22em] text-white/45">
                              Listen
                            </p>
                            {isMockPreview ? (
                              <PreviewMedia kind="song" title="Her song of the day" />
                            ) : spotifyTrackId ? (
                              <iframe
                                className="mt-5 block w-full rounded-xl"
                                title="Daily song on Spotify"
                                src={`https://open.spotify.com/embed/track/${spotifyTrackId}?utm_source=generator`}
                                width="100%"
                                height="152"
                                style={{ border: 0 }}
                                allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                                loading="lazy"
                              />
                            ) : selectedEntry.spotify_url ? (
                              <p className="mt-5 text-sm text-white/45">
                                This Spotify link can’t be embedded. Add a Spotify track link.
                              </p>
                            ) : (
                              <p className="mt-5 text-sm text-white/45">
                                No song added for this date.
                              </p>
                            )}
                          </article>

                          <article className="rounded-2xl border border-violet-200/20 bg-violet-200/[0.04] p-6 shadow-[0_18px_55px_rgba(5,0,14,.28)]">
                            <p className="text-[0.65rem] uppercase tracking-[0.22em] text-white/45">
                              Question of the day
                            </p>
                            <HoldToRevealQuestion question={selectedEntry.daily_question} />
                          </article>
                        </div>
                      </div>
                      <ReturnTransmission
                        key={`${userId}:${selectedEntry.date_slug}:${isMockPreview ? previewLater : "live"}`}
                        entry={selectedEntry}
                        userId={userId}
                        getSpotifyTrackId={getSpotifyTrackId}
                        preview={
                          isMockPreview
                            ? {
                                now: mockNow,
                                response:
                                  userId === selectedEntry.owner_id ||
                                  mockNow >=
                                    new Date(selectedEntry.revealed_at).getTime() + 86400000
                                    ? (mockResponses[selectedEntry.date_slug] ?? null)
                                    : null,
                                onSave: (response) =>
                                  setMockResponses((previous) => ({
                                    ...previous,
                                    [response.date_slug]: response,
                                  })),
                              }
                            : undefined
                        }
                      />
                    </>
                  )}
                </div>
              </section>
            )}
          </>
        )}
      </main>

      <footer className="relative z-10 mx-auto flex w-full max-w-7xl flex-col gap-3 px-5 py-9 text-[0.65rem] uppercase tracking-[0.2em] text-violet-100/30 sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-12">
        <span>Flor Minute Confessions · A 36-day transmission</span>
        <span>meow meow meowowowowow</span>
      </footer>
      <SpaceCat key={selectedDate ? getDateSlug(selectedDate) : "calendar"} />
    </div>
  );
}

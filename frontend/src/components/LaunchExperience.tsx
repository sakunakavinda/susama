import { useState, useEffect, useRef } from 'react';
import { HiOutlineSpeakerWave, HiOutlineSpeakerXMark } from 'react-icons/hi2';
import { LaunchAudioEngine } from '../utils/launchAudio';

type LaunchStage =
  | 'idle'
  | 'countdown'
  | 'launching'
  | 'success'
  | 'transition'
  | 'welcome'
  | 'exiting';

export interface LaunchExperienceProps {
  onComplete?: () => void;
  domainLabel?: string;
}

const COUNTDOWN_START = 10;
const COUNTDOWN_STEP_MS = 1000;
const IDLE_ZOOM_EXIT_MS = 1200;
const FADE_OUT_MS = 480;
const ZOOM_TRANSITION_MS = 1500;
const PROGRESS_DURATION_MS = 4200;
const PROGRESS_COMPLETE_PAUSE_MS = 280;
const SUCCESS_HOLD_MS = 1800;
const TRANSITION_HOLD_MS = 1200;
const WELCOME_HOLD_MS = 2600;
const EXIT_DURATION_MS = 1900;

export default function LaunchExperience({
  onComplete,
  domainLabel = 'susama.lk',
}: LaunchExperienceProps) {
  const [stage, setStage] = useState<LaunchStage>('idle');
  const [stageVisible, setStageVisible] = useState<boolean>(false);
  const [isTransitionZooming, setIsTransitionZooming] = useState<boolean>(false);
  const [isLaunchingFromIdle, setIsLaunchingFromIdle] = useState<boolean>(false);
  const [countdown, setCountdown] = useState<number>(COUNTDOWN_START);
  const [progress, setProgress] = useState<number>(0);
  const [isProgressComplete, setIsProgressComplete] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);

  const onCompleteRef = useRef(onComplete);
  const audioRef = useRef<LaunchAudioEngine | null>(null);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  // Create and clean up Web Audio engine across mount/unmount lifecycle
  useEffect(() => {
    const audio = new LaunchAudioEngine();
    audioRef.current = audio;
    return () => {
      audio.dispose();
      audioRef.current = null;
    };
  }, []);

  // Lock document scrolling cleanly while launch experience is active
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  // Preload official brand and hero photography
  useEffect(() => {
    [
      '/images/branding/logo-emblem.png',
      '/images/branding/font.png',
      '/images/hero/home.jpg',
    ].forEach((src) => {
      const img = new Image();
      img.src = src;
    });
  }, []);

  // Coordinated fade-in, hold, and fade-out lifecycle per stage
  useEffect(() => {
    let cancelled = false;
    let enterRafId: number | null = null;
    let progressRafId: number | null = null;
    const timeouts: number[] = [];

    const addTimeout = (fn: () => void, ms: number) => {
      const id = window.setTimeout(() => {
        if (!cancelled) fn();
      }, ms);
      timeouts.push(id);
      return id;
    };

    const scheduleFadeInto = (next: LaunchStage) => {
      setStageVisible(false);
      addTimeout(() => {
        setStage(next);
      }, FADE_OUT_MS);
    };

    if (stage === 'idle') {
      if (!isLaunchingFromIdle) {
        enterRafId = window.requestAnimationFrame(() => {
          if (!cancelled) setStageVisible(true);
        });
      } else {
        addTimeout(() => {
          setCountdown(COUNTDOWN_START);
          setStage('countdown');
        }, IDLE_ZOOM_EXIT_MS);
      }
    } else if (stage === 'countdown') {
      enterRafId = window.requestAnimationFrame(() => {
        if (!cancelled) setStageVisible(true);
      });

      audioRef.current?.playCountdownBeat(COUNTDOWN_START);
      const startTime = performance.now();
      const scheduleStep = (stepIndex: number) => {
        const targetElapsed = stepIndex * COUNTDOWN_STEP_MS;
        const delay = Math.max(0, targetElapsed - (performance.now() - startTime));

        addTimeout(() => {
          if (stepIndex < COUNTDOWN_START) {
            const nextCount = COUNTDOWN_START - stepIndex;
            setCountdown(nextCount);
            audioRef.current?.playCountdownBeat(nextCount);
            scheduleStep(stepIndex + 1);
          } else {
            setStageVisible(false);
            addTimeout(() => {
              setProgress(0);
              setIsProgressComplete(false);
              setStage('launching');
            }, FADE_OUT_MS);
          }
        }, delay);
      };

      scheduleStep(1);
    } else if (stage === 'launching') {
      enterRafId = window.requestAnimationFrame(() => {
        if (!cancelled) setStageVisible(true);
      });

      const startTime = performance.now();
      const easeInOutCubic = (t: number) =>
        t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

      const tickProgress = (now: number) => {
        if (cancelled) return;
        const raw = Math.min(1, (now - startTime) / PROGRESS_DURATION_MS);
        setProgress(easeInOutCubic(raw) * 100);

        if (raw < 1) {
          progressRafId = window.requestAnimationFrame(tickProgress);
        } else {
          setProgress(100);
          setIsProgressComplete(true);
          addTimeout(() => {
            scheduleFadeInto('success');
          }, PROGRESS_COMPLETE_PAUSE_MS);
        }
      };

      progressRafId = window.requestAnimationFrame(tickProgress);
    } else if (stage === 'success') {
      enterRafId = window.requestAnimationFrame(() => {
        if (!cancelled) setStageVisible(true);
      });
      audioRef.current?.playSuccessChime();
      addTimeout(() => {
        scheduleFadeInto('transition');
      }, SUCCESS_HOLD_MS);
    } else if (stage === 'transition') {
      enterRafId = window.requestAnimationFrame(() => {
        if (!cancelled) {
          setIsTransitionZooming(false);
          setStageVisible(true);
        }
      });
      addTimeout(() => {
        setIsTransitionZooming(true);
        addTimeout(() => {
          setStageVisible(false);
          setIsTransitionZooming(false);
          setStage('welcome');
        }, ZOOM_TRANSITION_MS);
      }, TRANSITION_HOLD_MS);
    } else if (stage === 'welcome') {
      enterRafId = window.requestAnimationFrame(() => {
        if (!cancelled) setStageVisible(true);
      });
      audioRef.current?.playWelcomeResolve();
      addTimeout(() => {
        setStage('exiting');
      }, WELCOME_HOLD_MS);
    } else if (stage === 'exiting') {
      addTimeout(() => {
        onCompleteRef.current?.();
      }, EXIT_DURATION_MS);
    }

    return () => {
      cancelled = true;
      if (enterRafId !== null) window.cancelAnimationFrame(enterRafId);
      if (progressRafId !== null) window.cancelAnimationFrame(progressRafId);
      timeouts.forEach((id) => window.clearTimeout(id));
    };
  }, [stage, isLaunchingFromIdle]);

  const handleLaunchClick = () => {
    if (stage !== 'idle' || isLaunchingFromIdle) return;
    audioRef.current?.init();
    audioRef.current?.playLaunchStart();
    setIsLaunchingFromIdle(true);
    setStageVisible(false);
  };

  // Support Return/Enter key to start the initial launch from idle stage
  useEffect(() => {
    if (stage !== 'idle') return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) {
        return;
      }

      const activeEl = document.activeElement as HTMLElement | null;
      if (activeEl) {
        const tag = activeEl.tagName;
        if (
          tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          tag === 'BUTTON' ||
          tag === 'A' ||
          activeEl.isContentEditable
        ) {
          return;
        }
      }

      e.preventDefault();
      audioRef.current?.init();
      audioRef.current?.playLaunchStart();
      setIsLaunchingFromIdle(true);
      setStageVisible(false);
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [stage, isLaunchingFromIdle]);

  const handleToggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (!nextMuted) {
      audioRef.current?.init();
    }
    audioRef.current?.setMuted(nextMuted);
  };

  // Minimalist circular ring geometry for Countdown
  const ringRadius = 96;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const completedBeats = COUNTDOWN_START - countdown + 1;
  const ringOffset = ringCircumference * (1 - completedBeats / COUNTDOWN_START);

  const isExiting = stage === 'exiting';
  const roundedProgress = Math.round(progress);

  // Shared per-stage entrance/exit motion class
  const stageContainerClass = `w-full flex flex-col items-center justify-center transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
    stageVisible
      ? 'opacity-100 scale-100 translate-y-0'
      : 'opacity-0 scale-[0.985] translate-y-2'
  }`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="SUSÁMÁ Brand Launch Experience"
      className={`fixed inset-0 z-[100] flex items-center justify-center bg-[#090A0D] text-[#FAF6F0] overflow-hidden select-none transition-all duration-[1900ms] ease-[cubic-bezier(0.37,0,0.2,1)] ${
        isExiting
          ? 'opacity-0 scale-[1.18] pointer-events-none'
          : 'opacity-100 scale-100'
      }`}
    >
      {/* Sophisticated Luxury Background Treatment */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        {/* Softly veiled botanical hero photography */}
        <img
          src="/images/hero/home.jpg"
          alt=""
          onError={(e) => {
            const target = e.currentTarget;
            if (target.src.includes('/images/hero/home.jpg')) {
              target.src = '/images/hero/hero-bg.jpg';
            }
          }}
          className={`w-full h-full object-cover object-center grayscale-[35%] transition-all duration-[2400ms] ease-[cubic-bezier(0.37,0,0.2,1)] ${
            isExiting
              ? 'opacity-[0.35] scale-[1.2] brightness-90'
              : isTransitionZooming
              ? 'opacity-[0.26] scale-[1.12] brightness-85'
              : stage === 'idle' && isLaunchingFromIdle
              ? 'opacity-[0.18] scale-[1.06] brightness-65'
              : stage === 'welcome' || stage === 'transition'
              ? 'opacity-[0.22] scale-105 brightness-75'
              : 'opacity-[0.13] scale-100 brightness-50'
          }`}
        />

        {/* Silk obsidian gradient & deep radial vignette */}
        <div className="absolute inset-0 bg-gradient-to-b from-[#090A0D]/95 via-[#090A0D]/75 to-[#090A0D]" />
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse at center, transparent 10%, rgba(9, 10, 13, 0.78) 62%, #090A0D 96%)',
          }}
        />

        {/* Whisper-quiet champagne light bloom */}
        <div
          className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full blur-[150px] transition-all duration-[1600ms] animate-launch-aura ${
            stage === 'success' || stage === 'welcome'
              ? 'w-[30rem] h-[30rem] sm:w-[40rem] sm:h-[40rem] bg-[#C9935B]/[0.12]'
              : 'w-72 h-72 sm:w-[30rem] sm:h-[30rem] bg-[#C9935B]/[0.07]'
          }`}
        />
      </div>

      {/* Discreet Sound Toggle */}
      <button
        type="button"
        onClick={handleToggleMute}
        aria-label={isMuted ? 'Unmute launch sound effects' : 'Mute launch sound effects'}
        title={isMuted ? 'Sound Off' : 'Sound On'}
        className="fixed top-6 right-6 z-20 flex items-center gap-2 px-3 py-1.5 rounded-full border border-white/10 bg-white/[0.03] text-stone-400 hover:text-[#FAF6F0] hover:border-[#D4A36A]/45 transition-colors duration-300 text-[10px] font-body uppercase tracking-[0.25em] cursor-pointer"
      >
        {isMuted ? (
          <HiOutlineSpeakerXMark className="w-3.5 h-3.5" />
        ) : (
          <HiOutlineSpeakerWave className="w-3.5 h-3.5 text-[#D4A36A]" />
        )}
        <span className="hidden sm:inline">{isMuted ? 'Muted' : 'Sound'}</span>
      </button>

      {/* Centered Editorial Frame */}
      <div className="relative z-10 w-full max-w-2xl px-6 sm:px-10 py-12 flex flex-col items-center justify-center text-center">
        {/* STAGE 1 — INITIAL LAUNCH SCREEN */}
        {stage === 'idle' && (
          <div
            className={`w-full flex flex-col items-center justify-center transition-all ${
              isLaunchingFromIdle
                ? 'duration-[1200ms] ease-[cubic-bezier(0.37,0,0.2,1)] opacity-0 scale-[1.28] translate-y-0'
                : stageVisible
                ? 'duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] opacity-100 scale-100 translate-y-0'
                : 'duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] opacity-0 scale-[0.985] translate-y-2'
            }`}
          >
            {/* Brand Emblem & SUSÁMÁ Wordmark */}
            <div className="flex flex-col items-center mb-12">
              <img
                src="/images/branding/logo-emblem.png"
                alt="SUSÁMÁ Emblem"
                className="h-16 sm:h-20 md:h-24 w-auto object-contain mb-6 opacity-95 drop-shadow-[0_8px_24px_rgba(0,0,0,0.65)]"
              />
              <img
                src="/images/branding/font.png"
                alt="SUSÁMÁ"
                className="h-10 sm:h-13 md:h-16 w-auto max-w-[80vw] object-contain invert brightness-110 drop-shadow-[0_8px_28px_rgba(0,0,0,0.85)]"
              />
            </div>

            {/* Sculptural Initiate Launch Button */}
            <button
              type="button"
              onClick={handleLaunchClick}
              disabled={isLaunchingFromIdle}
              className="group relative overflow-hidden px-11 sm:px-14 py-4 rounded-full border border-[#D4A36A]/60 bg-[#D4A36A]/[0.08] text-[#FAF6F0] font-body font-medium text-xs sm:text-sm tracking-[0.34em] uppercase transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-[#D4A36A] hover:text-[#090A0D] hover:shadow-[0_12px_38px_rgba(201,147,91,0.22)] hover:-translate-y-0.5 active:scale-[0.985] disabled:opacity-60 cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-[#D4A36A] focus-visible:ring-offset-4 focus-visible:ring-offset-[#090A0D]"
            >
              <span
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-r from-[#D4A36A] via-[#E5BE8A] to-[#C9935B] opacity-0 group-hover:opacity-100 transition-opacity duration-500 ease-out"
              />
              <span className="relative z-10 pl-[0.34em]">Initiate launch</span>
            </button>
          </div>
        )}

        {/* STAGE 2 — COUNTDOWN (10 -> 1) */}
        {stage === 'countdown' && (
          <div className={stageContainerClass}>
            <img
              src="/images/branding/logo-emblem.png"
              alt="SUSÁMÁ"
              className="h-8 sm:h-10 w-auto object-contain opacity-65 mb-7"
            />

            <div className="relative w-52 h-52 sm:w-64 sm:h-64 flex items-center justify-center">
              <svg
                className="w-full h-full -rotate-90"
                viewBox="0 0 216 216"
                aria-hidden="true"
              >
                <circle
                  cx="108"
                  cy="108"
                  r={ringRadius}
                  fill="none"
                  stroke="rgba(255, 255, 255, 0.08)"
                  strokeWidth="1"
                />
                <circle
                  cx="108"
                  cy="108"
                  r={ringRadius}
                  fill="none"
                  stroke="url(#susamaLuxuryRing)"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  className="transition-[stroke-dashoffset] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
                />
                <defs>
                  <linearGradient id="susamaLuxuryRing" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#E5BE8A" />
                    <stop offset="100%" stopColor="#C9935B" />
                  </linearGradient>
                </defs>
              </svg>

              <div
                key={countdown}
                aria-live="polite"
                className="absolute inset-0 flex items-center justify-center animate-launch-digit"
              >
                <span className="font-heading text-7xl sm:text-8xl md:text-[6.25rem] font-normal tracking-tight text-transparent bg-clip-text bg-gradient-to-b from-[#FAF6F0] via-[#F2E5D5] to-[#D4A36A] tabular-nums">
                  {countdown}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* STAGE 3 — LAUNCHING + PROGRESS BAR (0% -> 100%) */}
        {stage === 'launching' && (
          <div className={`${stageContainerClass} max-w-sm sm:max-w-md mx-auto`}>
            <div className="relative mb-8 flex items-center justify-center">
              <div className="w-20 h-20 rounded-full border border-[#D4A36A]/30 flex items-center justify-center bg-white/[0.02]">
                <img
                  src="/images/branding/logo-emblem.png"
                  alt="SUSÁMÁ"
                  className="h-9 w-auto object-contain opacity-90"
                />
              </div>
            </div>

            <h2 className="font-body text-base sm:text-xl md:text-2xl font-light uppercase tracking-[0.48em] text-transparent bg-clip-text bg-gradient-to-r from-[#C9935B] via-[#FAF6F0] to-[#C9935B] animate-launch-shimmer mb-9 pl-[0.48em]">
              LAUNCHING...
            </h2>

            {/* Refined Thin Progress Track (0% -> 100%) */}
            <div className="w-full space-y-2.5">
              <div className="relative w-full h-[2px] rounded-full bg-white/10 overflow-hidden">
                <div
                  style={{ width: `${progress}%` }}
                  className={`h-full rounded-full bg-gradient-to-r from-[#B8824B] via-[#D4A36A] to-[#F2DFC2] transition-shadow duration-500 ${
                    isProgressComplete ? 'shadow-[0_0_14px_rgba(229,190,138,0.7)]' : ''
                  }`}
                />
              </div>

              <div className="flex justify-end">
                <span className="text-[11px] font-body tracking-[0.26em] text-[#D4A36A]/90 tabular-nums">
                  {roundedProgress}%
                </span>
              </div>
            </div>
          </div>
        )}

        {/* STAGE 4 — LAUNCH SUCCESSFUL (Displayed after 100% completion) */}
        {stage === 'success' && (
          <div className={`${stageContainerClass} max-w-sm sm:max-w-md mx-auto`}>
            {/* Animated Success Icon */}
            <div className="relative mb-7">
              <div className="absolute -inset-3 rounded-full bg-[#D4A36A]/22 blur-xl opacity-100 transition-opacity duration-700" />
              <div className="relative w-18 h-18 rounded-full border border-[#D4A36A] bg-[#D4A36A]/10 scale-105 shadow-[0_0_32px_rgba(212,163,106,0.25)] flex items-center justify-center transition-all duration-700 ease-out">
                <svg
                  className="w-8 h-8 text-[#E5BE8A]"
                  viewBox="0 0 40 40"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M11 20.5L17 26.5L29.5 14"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="animate-launch-check"
                  />
                </svg>
              </div>
            </div>

            <h2 className="font-body text-base sm:text-lg md:text-xl font-normal uppercase tracking-[0.34em] text-[#FAF6F0] mb-8 pl-[0.34em]">
              LAUNCHING SUCCESSFUL!
            </h2>

            {/* Completed 100% Accent Track */}
            <div className="w-full space-y-2.5">
              <div className="relative w-full h-[2px] rounded-full bg-white/10 overflow-hidden">
                <div className="w-full h-full rounded-full bg-gradient-to-r from-[#B8824B] via-[#D4A36A] to-[#F2DFC2] shadow-[0_0_12px_rgba(229,190,138,0.6)]" />
              </div>

              <div className="flex justify-end">
                <span className="text-[11px] font-body tracking-[0.26em] text-[#E5BE8A] tabular-nums">
                  100%
                </span>
              </div>
            </div>
          </div>
        )}

        {/* STAGE 5 — TRANSITION */}
        {stage === 'transition' && (
          <div
            className={`w-full flex flex-col items-center justify-center transition-all ${
              isTransitionZooming
                ? 'duration-[1500ms] ease-[cubic-bezier(0.37,0,0.2,1)] opacity-0 scale-[1.28] translate-y-0'
                : stageVisible
                ? 'duration-600 ease-[cubic-bezier(0.22,1,0.36,1)] opacity-100 scale-100 translate-y-0'
                : 'duration-600 ease-[cubic-bezier(0.22,1,0.36,1)] opacity-0 scale-[0.96] translate-y-2'
            }`}
          >
            <div className="w-20 sm:w-28 h-px bg-gradient-to-r from-transparent via-[#D4A36A]/65 to-transparent mb-7 animate-launch-line" />
            <h2 className="font-body text-base sm:text-xl md:text-2xl font-light uppercase tracking-[0.46em] text-[#FAF6F0]/95 pl-[0.46em]">
              TAKING YOU IN...
            </h2>
            <div className="w-20 sm:w-28 h-px bg-gradient-to-r from-transparent via-[#D4A36A]/65 to-transparent mt-7 animate-launch-line" />
          </div>
        )}

        {/* STAGE 6 — BRAND WELCOME */}
        {(stage === 'welcome' || stage === 'exiting') && (
          <div className={stageContainerClass}>
            <img
              src="/images/branding/logo-emblem.png"
              alt="SUSÁMÁ Emblem"
              className="h-12 sm:h-14 md:h-16 w-auto object-contain mb-3.5 opacity-95 drop-shadow-[0_8px_24px_rgba(0,0,0,0.65)]"
            />
            <img
              src="/images/branding/font.png"
              alt="SUSÁMÁ"
              className="h-7 sm:h-10 md:h-11 w-auto max-w-[78vw] object-contain mb-7 invert brightness-110 drop-shadow-[0_8px_28px_rgba(0,0,0,0.85)]"
            />

            <h2 className="font-heading text-xl sm:text-2xl md:text-3xl font-normal tracking-[0.18em] uppercase text-[#FAF6F0]/95 mb-4">
              WELCOME TO SUSÁMÁ
            </h2>

            <div className="flex items-center justify-center gap-4 sm:gap-6 w-full max-w-lg mb-6">
              <div className="w-10 sm:w-16 h-px bg-gradient-to-r from-transparent to-[#D4A36A]/60" />
              <p className="font-heading text-3xl sm:text-5xl md:text-[3.5rem] leading-none font-medium tracking-[0.08em] text-transparent bg-clip-text bg-gradient-to-r from-[#D4A36A] via-[#FAF6F0] to-[#E5BE8A] drop-shadow-[0_8px_28px_rgba(212,163,106,0.22)]">
                {domainLabel}
              </p>
              <div className="w-10 sm:w-16 h-px bg-gradient-to-l from-transparent to-[#D4A36A]/60" />
            </div>

            <p className="font-body text-xs sm:text-sm md:text-base font-light text-stone-300/90 tracking-wide max-w-md">
              Your journey to beautiful hair begins here.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

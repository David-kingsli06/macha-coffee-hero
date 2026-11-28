"use client";

import React, { useEffect, useRef, useState } from "react";
import { Shippori_Mincho } from "next/font/google";
import { createFrameStore, getDecodeWindowSize } from "../lib/frameStore";
import { drawCover, fitCanvas } from "../lib/canvas";

interface Stage {
  id: string;
  number: string;
  category: string;
  title: string;
  subtitle: string;
  description: string;
  stats: { value: string; label: string }[];
  position: "center" | "left" | "right";
  range: [number, number];
}

const STAGES: Stage[] = [
  {
    id: "origin",
    number: "01",
    category: "ORIGIN & HARVEST",
    title: "CEREMONIAL",
    subtitle: "UJI FIRST-FLUSH TENCHA",
    description:
      "Hand-harvested at dawn in Kyoto's misty hills. Shade-grown under straw reed mats for 28 days to maximize chlorophyll and L-theanine synthesis before granite stone-milling.",
    stats: [
      { value: "100%", label: "Uji Kyoto Origin" },
      { value: "28 Days", label: "Shade Canopy" },
      { value: "30μm", label: "Stone Milled" },
    ],
    position: "left",
    range: [0, 0.24],
  },
  {
    id: "extraction",
    number: "02",
    category: "SLOW EXTRACTION",
    title: "18-HOUR DRIP",
    subtitle: "ETHIOPIAN COLD EXTRACTION",
    description:
      "Micro-lot Ethiopian Yirgacheffe slow-dripped drop by drop through pure mountain ice water. Eliminates harsh tannins and unlocks notes of candied citrus and jasmine blossom.",
    stats: [
      { value: "18 hrs", label: "Percolation" },
      { value: "4°C", label: "Ice Melt Extraction" },
      { value: "Zero", label: "Acrid Bitterness" },
    ],
    position: "right",
    range: [0.25, 0.49],
  },
  {
    id: "fusion",
    number: "03",
    category: "MOLECULAR BALANCE",
    title: "EQUILIBRIUM",
    subtitle: "MICRO-AERATED OAT CREMA",
    description:
      "Steamed and flash-chilled organic Nordic oat milk suspended between vibrant ceremonial green tea and single-origin coffee, crafting silky micro-foam layers.",
    stats: [
      { value: "85mg", label: "Balanced Caffeine" },
      { value: "5 Hours", label: "Clean Flow State" },
      { value: "0g", label: "Added Sugars" },
    ],
    position: "left",
    range: [0.50, 0.74],
  },
  {
    id: "serve",
    number: "04",
    category: "THE PERFECT SERVE",
    title: "RESERVE NO. 04",
    subtitle: "CHILLED BOROSILICATE POUR",
    description:
      "The culmination of Japanese tea ceremony tradition and modern specialty third-wave coffee science. Poured over hand-carved crystal ice at 4°C.",
    stats: [
      { value: "4°C", label: "Optimal Chill" },
      { value: "190ml", label: "Reserve Bottle" },
      { value: "Batch 04", label: "Limited Release" },
    ],
    position: "center",
    range: [0.75, 1.0],
  },
];

const TOTAL_FRAMES = 190;
const brandFont = Shippori_Mincho({ weight: "600", subsets: ["latin"] });
// Time constant of the easing toward the input position, in seconds.
const SMOOTHING_SECONDS = 0.15;

const getFrameUrl = (_folder: string, frameNumber: number) =>
  `/frames/matcha/frame_${String(frameNumber).padStart(3, "0")}.webp`;

export default function MatchaScrollHero() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Restarts the playback loop after the target position changes.
  const wakeRef = useRef<() => void>(() => {});
  const [imagesLoaded, setImagesLoaded] = useState(false);
  const [loadProgress, setLoadProgress] = useState(0);

  // Virtual smooth scroll state
  const targetProgressRef = useRef(0);
  const currentProgressRef = useRef(0);

  const [activeStageIndex, setActiveStageIndex] = useState(0);

  // Frame loading, canvas drawing and smoothed playback
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d", { alpha: false });
    if (!canvas || !ctx) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let targetFrame = 0;
    let drawnBitmap: ImageBitmap | null = null;
    let drawRequest = 0;
    let loop = 0;
    let lastTime = 0;

    const store = createFrameStore({
      scenes: [{ folder: "matcha", frameCount: TOTAL_FRAMES }],
      getUrl: getFrameUrl,
      windowSize: getDecodeWindowSize(),
      // Decodes finish in bursts, so draw at most once per screen refresh.
      onDecoded: () => {
        if (drawRequest) return;
        drawRequest = requestAnimationFrame(() => {
          drawRequest = 0;
          draw();
        });
      },
      onProgress: (percent, ready) => {
        setLoadProgress(percent);
        if (ready) setImagesLoaded(true);
      },
    });

    // Draws the best available frame, skipping repeat draws.
    function draw() {
      if (!ctx) return;
      const nearest = store.getNearest(targetFrame);
      if (!nearest || nearest.bitmap === drawnBitmap) return;
      drawCover(ctx, nearest.bitmap);
      drawnBitmap = nearest.bitmap;
    }

    // Eases at the same speed on any refresh rate, and stops once caught up,
    // so the page is not re-rendered while nothing moves.
    const tick = (time: number) => {
      const elapsed = Math.min(0.1, lastTime ? (time - lastTime) / 1000 : 1 / 60);
      lastTime = time;
      const target = targetProgressRef.current;
      const ease = reduceMotion ? 1 : 1 - Math.exp(-elapsed / SMOOTHING_SECONDS);
      let progress = currentProgressRef.current;
      progress += (target - progress) * ease;
      const settled = Math.abs(target - progress) * TOTAL_FRAMES < 0.1;
      if (settled) progress = target;
      currentProgressRef.current = progress;

      const frame = Math.round(progress * (TOTAL_FRAMES - 1));
      if (frame !== targetFrame) {
        targetFrame = frame;
        store.setPlayhead(frame);
      }
      draw();

      // Stage ranges have small gaps between them, so pick the last one begun.
      const stageIdx = STAGES.reduce((found, s, i) => (progress >= s.range[0] ? i : found), 0);
      setActiveStageIndex(stageIdx);

      loop = settled ? 0 : requestAnimationFrame(tick);
      if (settled) lastTime = 0;
    };

    wakeRef.current = () => {
      if (!loop) loop = requestAnimationFrame(tick);
    };

    const resizeObserver = new ResizeObserver(() => {
      if (fitCanvas(canvas)) {
        drawnBitmap = null; // resizing clears the canvas
        draw();
      }
    });
    resizeObserver.observe(canvas);
    fitCanvas(canvas);
    store.start();

    return () => {
      wakeRef.current = () => {};
      resizeObserver.disconnect();
      cancelAnimationFrame(loop);
      cancelAnimationFrame(drawRequest);
      store.destroy();
    };
  }, []);

  // Virtual Inertia / Smooth Scroll Wheel & Touch Handler
  useEffect(() => {
    let touchStartY = 0;
    const moveTo = (progress: number) => {
      targetProgressRef.current = Math.max(0, Math.min(1, progress));
      wakeRef.current();
    };

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      // Some browsers report the wheel in lines or pages instead of pixels.
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? window.innerHeight : 1;
      moveTo(targetProgressRef.current + e.deltaY * unit * 0.00045);
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length > 0) {
        touchStartY = e.touches[0].clientY;
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      e.preventDefault();
      if (e.touches.length > 0) {
        const touchY = e.touches[0].clientY;
        const deltaY = touchStartY - touchY;
        touchStartY = touchY;
        moveTo(targetProgressRef.current + deltaY * 0.0012);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      // Leave Space to a focused button, so keyboard users can press it.
      if (e.key === " " && e.target instanceof HTMLButtonElement) return;
      if (e.key === "ArrowDown" || e.key === "PageDown" || e.key === " ") {
        e.preventDefault();
        moveTo(targetProgressRef.current + 0.08);
      } else if (e.key === "ArrowUp" || e.key === "PageUp") {
        e.preventDefault();
        moveTo(targetProgressRef.current - 0.08);
      }
    };

    window.addEventListener("wheel", handleWheel, { passive: false });
    window.addEventListener("touchstart", handleTouchStart, { passive: true });
    window.addEventListener("touchmove", handleTouchMove, { passive: false });
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("wheel", handleWheel);
      window.removeEventListener("touchstart", handleTouchStart);
      window.removeEventListener("touchmove", handleTouchMove);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  return (
    <div className="fixed inset-0 w-screen h-screen overflow-hidden bg-black text-white select-none touch-none">
      
      {/* Background ambient lighting vignette */}
      <div className="pointer-events-none absolute inset-0 z-0">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[700px] bg-emerald-600/10 blur-[180px] rounded-full pointer-events-none" />
              </div>

      {/* Floating Top Brand Mark: a seal for "kura" (storehouse) beside the name */}
      <div className="absolute top-7 left-6 md:top-10 md:left-14 z-30 flex items-center gap-3.5 pointer-events-none">
        <span
          lang="ja"
          aria-hidden="true"
          className={`${brandFont.className} grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-[#1f3d2a] text-[22px] leading-none text-[#f4ebdd] shadow-[0_6px_20px_rgba(0,0,0,0.35)] ring-1 ring-inset ring-[#f4ebdd]/30`}
        >
          蔵
        </span>
        <span className={`${brandFont.className} flex flex-col [text-shadow:0_1px_10px_rgba(0,0,0,0.7)]`}>
          <span className="text-[22px] md:text-[26px] leading-none tracking-[0.04em] text-white">
            Kura Labs
          </span>
          <span className="mt-2 flex items-center gap-2 text-[10px] uppercase leading-none tracking-[0.5em] text-emerald-100">
            <span aria-hidden="true" className="h-px w-5 bg-emerald-200/70" />
            Kyoto
          </span>
        </span>
      </div>

      {/* Center 60FPS Canvas */}
      <div className="relative w-full h-full flex items-center justify-center z-10">
        <canvas
          ref={canvasRef}
          className="w-full h-full object-cover transition-opacity duration-700 pointer-events-none"
        />
        {/* Darkens the bright footage enough for the white text to be read */}
        <div className="absolute inset-0 bg-black/35 pointer-events-none" />

        {/* Initial Loading Screen */}
        {!imagesLoaded && (
          <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-black">
            <div className="relative w-14 h-14 flex items-center justify-center mb-5">
              <div className="absolute inset-0 rounded-full border border-zinc-800" />
              <div className="absolute inset-0 rounded-full border border-emerald-400 border-t-transparent animate-spin" />
              <span className="font-mono text-xs text-white font-bold">{loadProgress}%</span>
            </div>
            <p className="font-mono text-[11px] uppercase tracking-[0.25em] text-zinc-500 mb-3">
              Buffering Experience
            </p>
            <div className="w-40 h-[2px] bg-zinc-900 rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-400 transition-all duration-150 ease-out"
                style={{ width: `${loadProgress}%` }}
              />
            </div>
          </div>
        )}

        {/* Stage Overlays */}
        <div className="absolute inset-0 pointer-events-none z-20 flex items-center px-8 md:px-16 lg:px-24 [text-shadow:0_1px_12px_rgba(0,0,0,0.75)]">
          {STAGES.map((stage, idx) => {
            const isActive = activeStageIndex === idx;

            return (
              <div
                key={stage.id}
                className={`absolute transition-[opacity,transform] duration-700 ease-out transform ${
                  stage.position === "center"
                    ? "inset-x-0 mx-auto max-w-3xl text-center items-center flex flex-col px-6"
                    : stage.position === "left"
                    ? "inset-x-6 md:right-auto md:left-16 lg:left-24 max-w-xl text-left"
                    : "inset-x-6 md:left-auto md:right-16 lg:right-24 max-w-xl text-left md:text-right"
                } ${
                  isActive
                    ? "opacity-100 translate-y-0 pointer-events-auto"
                    : "opacity-0 translate-y-8 pointer-events-none"
                }`}
              >
                {/* Category Pill Tag */}
                <div
                  className={`inline-flex items-center gap-2 mb-3 px-3 py-1 rounded-full font-mono text-[10px] tracking-[0.2em] uppercase border ${
                    stage.position === "right" ? "md:ml-auto" : ""
                  } ${
                    isActive
                      ? "bg-black/50 border-white/20 text-emerald-200 shadow-[0_0_20px_rgba(16,185,129,0.15)]"
                      : "bg-transparent border-white/10 text-zinc-500"
                  }`}
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  <span>{stage.number} {"//"} {stage.category}</span>
                </div>

                {/* Massive Bold Headline */}
                <h1 className="text-4xl sm:text-6xl md:text-7xl lg:text-8xl font-black tracking-tighter text-white uppercase leading-[0.92] mb-3">
                  {stage.title}
                </h1>

                {/* Subtitle */}
                <h2 className="text-xs sm:text-sm md:text-base font-mono font-medium tracking-[0.18em] uppercase text-emerald-200 mb-4">
                  {stage.subtitle}
                </h2>

                {/* Description */}
                <p className="text-white text-xs sm:text-sm md:text-base font-normal leading-relaxed max-w-md mb-8">
                  {stage.description}
                </p>

                {/* Technical Spec Metrics */}
                <div
                  className={`grid grid-cols-3 gap-3 pt-4 border-t border-white/10 w-full max-w-md ${
                    stage.position === "center"
                      ? "mx-auto"
                      : stage.position === "right"
                      ? "md:ml-auto"
                      : ""
                  }`}
                >
                  {stage.stats.map((stat) => (
                    <div
                      key={stat.label}
                      className="bg-zinc-950/80 border border-white/10 rounded-xl p-3 text-left"
                    >
                      <div className="text-base sm:text-lg font-bold tracking-tight text-white">
                        {stat.value}
                      </div>
                      <div className="font-mono text-[9px] text-zinc-400 uppercase tracking-widest mt-0.5">
                        {stat.label}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Stage 4 Final Action CTA */}
                {stage.position === "center" && (
                  <div className="mt-8 flex items-center justify-center gap-4">
                    <button className="px-7 py-3 rounded-full bg-white hover:bg-zinc-200 text-black text-xs font-semibold tracking-wider uppercase transition-all duration-200 shadow-[0_0_30px_rgba(255,255,255,0.25)] hover:scale-105 active:scale-95">
                      Order Reserve Batch
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Scroll Hint on Stage 1 */}
        {activeStageIndex === 0 && (
          <div className="absolute bottom-8 inset-x-0 mx-auto flex flex-col items-center justify-center pointer-events-none z-20 transition-opacity duration-500 animate-pulse">
            <span className="font-mono text-[10px] tracking-[0.25em] uppercase text-white mb-2 [text-shadow:0_1px_8px_rgba(0,0,0,0.8)]">
              SCROLL / DRAG TO ROTATE
            </span>
            <svg
              className="w-4 h-4 text-emerald-400 animate-bounce"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 14l-7 7m0 0l-7-7m7 7V3" />
            </svg>
          </div>
        )}
      </div>

    </div>
  );
}

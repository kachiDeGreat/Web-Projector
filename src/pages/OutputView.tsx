import { useEffect, useLayoutEffect, useRef } from "react";
import { useLive } from "../store/LiveContext";
import { AnimatedLyric } from "../components/AnimatedLyric";
import { motion, AnimatePresence } from "framer-motion";

const getRgba = (hex: string, opacity: number) => {
  if (!hex) return `rgba(0, 0, 0, ${opacity / 100})`;
  const r = parseInt(hex.slice(1, 3), 16) || 0;
  const g = parseInt(hex.slice(3, 5), 16) || 0;
  const b = parseInt(hex.slice(5, 7), 16) || 0;
  return `rgba(${r}, ${g}, ${b}, ${opacity / 100})`;
};

export const calculateAutoFitBibleFontSize = (text: string): number => {
  const len = (text || "").trim().length;

  let verseSize: number;
  if (len <= 45) {
    // Very short scripture: e.g. "Jesus wept." (11 chars) or "Pray without ceasing."
    verseSize = 7.2;
  } else if (len <= 85) {
    // Short scripture: ~45-85 chars
    verseSize = 6.4 - ((len - 45) / 40) * 0.9;
  } else if (len <= 130) {
    // Medium-short scripture: e.g. Matthew 28:18 (101 chars)
    verseSize = 5.5 - ((len - 85) / 45) * 0.8;
  } else if (len <= 190) {
    // Medium scripture: e.g. John 3:16 (143 chars)
    verseSize = 4.7 - ((len - 130) / 60) * 0.7;
  } else if (len <= 270) {
    // Medium-long scripture: ~190-270 chars
    verseSize = 4.0 - ((len - 190) / 80) * 0.7;
  } else if (len <= 380) {
    // Long scripture: e.g. Revelation 20:4 (374 chars)
    verseSize = 3.3 - ((len - 270) / 110) * 0.6;
  } else if (len <= 500) {
    // Very long scripture: ~380-500 chars
    verseSize = 2.7 - ((len - 380) / 120) * 0.45;
  } else {
    // Exceptionally long passage
    verseSize = Math.max(1.85, 2.25 - ((len - 500) / 250) * 0.4);
  }

  return Number(verseSize.toFixed(2));
};

/* =========================================================
   CHRISTMAS LOWER-THIRD GEOMETRY (precomputed once)
   ========================================================= */
const seeded = (i: number) => {
  const x = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
};

// Draped fairy lights (viewBox 0 0 1000 100, container 2.2cqi tall)
const XMAS_SWAGS = 8;
const XMAS_ANCHOR_Y = 12;
const XMAS_SAG_Y = 50;
const XMAS_WIRE_PATH = (() => {
  const c = 2 * XMAS_SAG_Y - XMAS_ANCHOR_Y;
  const seg = 1000 / XMAS_SWAGS;
  let d = `M0,${XMAS_ANCHOR_Y}`;
  for (let s = 0; s < XMAS_SWAGS; s++) {
    d += ` Q${seg * s + seg / 2},${c} ${seg * (s + 1)},${XMAS_ANCHOR_Y}`;
  }
  return d;
})();
const XMAS_BULB_COLORS = [
  { glass: "#ef4444", light: "#fecaca", glow: "rgba(239,68,68,0.75)" },
  { glass: "#f59e0b", light: "#fde68a", glow: "rgba(251,191,36,0.75)" },
  { glass: "#22c55e", light: "#bbf7d0", glow: "rgba(34,197,94,0.7)" },
  { glass: "#3b82f6", light: "#bfdbfe", glow: "rgba(96,165,250,0.7)" },
  { glass: "#fff7ed", light: "#ffffff", glow: "rgba(255,247,237,0.75)" },
];
const XMAS_BULBS = (() => {
  const out: { left: number; topCqi: number; color: (typeof XMAS_BULB_COLORS)[number]; delay: number }[] = [];
  const c = 2 * XMAS_SAG_Y - XMAS_ANCHOR_Y;
  let n = 0;
  for (let s = 0; s < XMAS_SWAGS; s++) {
    for (const t of [0.22, 0.5, 0.78]) {
      const y = XMAS_ANCHOR_Y + 2 * (c - XMAS_ANCHOR_Y) * t * (1 - t);
      out.push({
        left: ((s + t) / XMAS_SWAGS) * 100,
        topCqi: (y / 100) * 2.2 - 0.12,
        color: XMAS_BULB_COLORS[n % XMAS_BULB_COLORS.length],
        delay: -((n * 0.53) % 1.8),
      });
      n++;
    }
  }
  return out;
})();

// Falling snow particles
const XMAS_SNOW = Array.from({ length: 18 }, (_, i) => {
  const dur = 6 + seeded(i + 700) * 6;
  return {
    left: (i / 18) * 100 + seeded(i + 800) * 4,
    size: 0.22 + seeded(i + 900) * 0.32,
    dur,
    delay: -seeded(i + 1000) * dur,
    opacity: 0.45 + seeded(i + 1100) * 0.5,
  };
});

const OutputView = ({ isPreview = false }: { isPreview?: boolean }) => {
  const { liveState } = useLive();

  const wasLtActiveRef = useRef(false);
  const ltSessionIdRef = useRef(0);
  const ltBoxRef = useRef<HTMLDivElement>(null);
  const ltTextRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const boxEl = ltBoxRef.current;
    const textEl = ltTextRef.current;
    if (!boxEl || !textEl) return;
    if (liveState?.layout !== "LT" || liveState?.type === "clear") return;
    if (liveState?.type === "song" && liveState?.enableKineticTypography) return;

    const isSong = liveState.type === "song";
    if (isSong && liveState.introLowerThirdMode) {
      textEl.style.fontSize = "";
      textEl.style.transform = "";
      const boxHeight = boxEl.clientHeight;
      const maxH = boxHeight * 0.88;
      const overflowsH = maxH > 0 && textEl.scrollHeight > maxH + 1;
      const overflowsW = textEl.clientWidth > 0 && textEl.scrollWidth > textEl.clientWidth + 1;
      if (overflowsH || overflowsW) {
        const scaleH = overflowsH ? maxH / textEl.scrollHeight : 1;
        const scaleW = overflowsW ? textEl.clientWidth / textEl.scrollWidth : 1;
        const scale = Math.max(0.45, Math.min(scaleH, scaleW));
        const align = liveState.horizontalAlign || "center";
        textEl.style.transformOrigin =
          align === "left" ? "left center" : align === "right" ? "right center" : "center center";
        textEl.style.transform = `scale(${scale.toFixed(3)})`;
      }
      return;
    }

    textEl.style.transform = "";
    const baseCqi = isSong
      ? (liveState.songFontSize ?? 5.5) * 0.6
      : Math.max((liveState.bibleFontSize ?? 3) * 0.65, 2.25);

    textEl.style.fontSize = `${baseCqi}cqi`;

    const boxHeight = boxEl.clientHeight;
    const hasInlineRef =
      isSong || liveState.bibleLowerThirdStyle === "broadcast-inline";
    const maxH = hasInlineRef ? boxHeight * 0.86 : boxHeight * 0.72;
    const minCqi = isSong ? 1.05 : 1.0;

    let current = baseCqi;
    let guard = 0;
    while (guard < 30 && current > minCqi) {
      const overflowsHeight = maxH > 0 && textEl.scrollHeight > maxH + 1;
      const overflowsWidth = isSong && textEl.scrollWidth > textEl.clientWidth + 1;
      if (!overflowsHeight && !overflowsWidth) break;
      current = Math.max(minCqi, current - 0.1);
      textEl.style.fontSize = `${current.toFixed(2)}cqi`;
      guard++;
    }
  }, [
    liveState?.text,
    liveState?.title,
    liveState?.type,
    liveState?.layout,
    liveState?.bibleFontSize,
    liveState?.songFontSize,
    liveState?.bibleLowerThirdStyle,
    liveState?.lowerThirdWidth,
    liveState?.songBannerWidth,
    liveState?.linesMode,
    liveState?.enableKineticTypography,
    liveState?.songLowerThirdTheme,
    liveState?.bibleBannerPalette,
    liveState?.songFontFamily,
    liveState?.fontFamily,
    liveState?.introLowerThirdMode,
    liveState?.introTopFontSize,
    liveState?.introBottomFontSize,
    liveState?.introTopFontFamily,
    liveState?.introBottomFontFamily,
    liveState?.horizontalAlign,
  ]);
  const isLtActiveNow =
    !isPreview &&
    liveState?.type !== "clear" &&
    liveState?.layout === "LT" &&
    !(liveState?.type === "song" && liveState?.enableKineticTypography);
  if (isLtActiveNow && !wasLtActiveRef.current) {
    ltSessionIdRef.current += 1;
  }
  wasLtActiveRef.current = isLtActiveNow;

  const isExternalWindow = new URLSearchParams(window.location.search).get("autoFullscreen") === "true";

  useEffect(() => {
    if (isPreview) return;

    // Set document body background according to live settings
    if (liveState.transparentBackground) {
      document.body.style.backgroundColor = "transparent";
    } else if (liveState.backgroundMode === "solid") {
      document.body.style.backgroundColor = liveState.backgroundColor || "#000000";
    } else {
      document.body.style.backgroundColor = "#000000";
    }
    document.body.style.overflow = "hidden";

    // Check for auto-fullscreen parameter (triggered by Window Management API)
    if (isExternalWindow) {
      const elem = document.documentElement;

      // Attempt immediate fullscreen (might fail without user gesture in this window)
      const attemptFs = () => {
        if (elem.requestFullscreen) {
          elem.requestFullscreen().catch((err) => {
            console.warn(
              `Fullscreen auto-fail: ${err.message}. Waiting for click.`,
            );
          });
        }
      };

      // Try it immediately
      attemptFs();

      // Try again when the window gets focus
      window.addEventListener("focus", attemptFs, { once: true });
    }

    return () => {
      document.body.style.backgroundColor = "";
      document.body.style.overflow = "";
    };
  }, [
    isPreview,
    isExternalWindow,
    liveState.backgroundMode,
    liveState.backgroundColor,
    liveState.transparentBackground,
  ]);

  const handleFullscreenClick = () => {
    if (!document.fullscreenElement) {
      document.documentElement
        .requestFullscreen()
        .catch((err) => console.log(err));
    }
  };

  const dimValue =
    typeof liveState.backgroundDim === "number" ? liveState.backgroundDim : 25;

  const renderBackground = () => {
    if (liveState.backgroundMode === "image" && liveState.backgroundUrl) {
      return (
        <div
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            zIndex: 0,
            overflow: "hidden",
            pointerEvents: "none",
          }}
        >
          <img
            key={liveState.backgroundUrl}
            src={liveState.backgroundUrl}
            alt="stage background"
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              width: "100%",
              height: "100%",
              objectFit: "cover",
              display: "block",
            }}
          />
          {dimValue > 0 && (
            <div
              style={{
                position: "absolute",
                inset: 0,
                backgroundColor: `rgba(0, 0, 0, ${dimValue / 100})`,
                pointerEvents: "none",
              }}
            />
          )}
        </div>
      );
    }
    if (liveState.backgroundMode === "video" && liveState.backgroundUrl) {
      return (
        <div
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            zIndex: 0,
            overflow: "hidden",
            pointerEvents: "none",
          }}
        >
          <video
            key={liveState.backgroundUrl}
            src={liveState.backgroundUrl}
            autoPlay
            loop
            muted
            playsInline
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              width: "100%",
              height: "100%",
              objectFit: "cover",
              display: "block",
            }}
          />
          {dimValue > 0 && (
            <div
              style={{
                position: "absolute",
                inset: 0,
                backgroundColor: `rgba(0, 0, 0, ${dimValue / 100})`,
                pointerEvents: "none",
              }}
            />
          )}
        </div>
      );
    }
    return null;
  };

  const renderProjectedContent = (state: any) => {
    if (!state || state.type === "clear") return null;

    const isKinetic = state.type === "song" && state.enableKineticTypography;
    const songBannerTheme =
      state.type === "song" && state.layout === "LT" && !isKinetic
        ? state.songLowerThirdTheme || "none"
        : "none";
    const hasSongBanner = songBannerTheme !== "none" && !isKinetic;

    const isBgTransparent =
      state.type === "song"
        ? !hasSongBanner
        : state.layout === "LT"
          ? !state.enableLowerThirdBg
          : state.transparentBackground;

    let bgClass = isBgTransparent ? "transparent" : "normal";
    if (
      !isBgTransparent &&
      state.layout === "LT" &&
      state.type === "bible" &&
      state.bibleLowerThirdStyle === "torn-edge"
    ) {
      bgClass = "torn-edge";
    }

    const biblePalette =
      state.type === "bible" &&
      state.layout === "LT" &&
      !isBgTransparent &&
      state.bibleLowerThirdStyle !== "theme-5"
        ? state.bibleBannerPalette || "grace-gold"
        : "default";
    const hasBiblePalette = biblePalette !== "default";

    const activeBroadcastTheme = hasSongBanner
      ? songBannerTheme
      : hasBiblePalette
        ? biblePalette
        : "none";
    const activeBannerOpacity =
      state.type === "bible"
        ? state.lowerThirdBgOpacity ?? state.songBannerOpacity ?? 100
        : state.songBannerOpacity ?? 100;

    const themeParts = [
      state.layout === "LT" &&
      state.type === "bible" &&
      state.bibleLowerThirdStyle !== "none"
        ? state.bibleLowerThirdStyle
        : "",
      hasBiblePalette ? `bible-palette-${biblePalette} bible-palette-active` : "",
    ].filter(Boolean);
    const themeClass = themeParts.join(" ");

    const shadowIntensity = state.shadowIntensity ?? 80;
    const shadowVal =
      shadowIntensity > 0
        ? `0 ${shadowIntensity * 0.008}cqi ${Math.min(shadowIntensity * 0.016, 0.8)}cqi rgba(0,0,0,${Math.min(shadowIntensity * 0.012, 1)}), 0 ${shadowIntensity * 0.004}cqi ${Math.min(shadowIntensity * 0.008, 0.4)}cqi rgba(0,0,0,${Math.min(shadowIntensity * 0.008, 1)})`
        : "none";

    const hasOutline = (state.enableTextOutline ?? true) && (state.textOutlineWidth ?? 0.12) > 0;
    const outlineWidthCqi = (state.textOutlineWidth ?? 0.12) * (state.layout === "LT" ? 0.65 : 1);
    const outlineColor = state.textOutlineColor || "#000000";

    const outlineStyle: React.CSSProperties = hasOutline
      ? {
          WebkitTextStroke: `${outlineWidthCqi}cqi ${outlineColor}`,
          paintOrder: "stroke fill",
        }
      : {};

    // Dynamic Font Resizing / Auto-fit for Bible verse in Fullscreen Middle mode
    const isAutoFit =
      state.type === "bible" &&
      state.layout === "FS" &&
      state.verticalAlign === "middle" &&
      (state.bibleAutoFitFontSize ?? true);

    const autoVerseSize = isAutoFit
      ? calculateAutoFitBibleFontSize(state.text)
      : state.bibleFontSize ?? 4.5;

    const computedVerseFontSize = isAutoFit
      ? `${autoVerseSize}cqi`
      : `${(state.type === "bible" ? state.bibleFontSize : state.songFontSize) * (state.layout === "LT" ? 0.6 : 1)}cqi`;

    // Reference font size remains static / constant according to user's refFontSize setting
    const computedRefFontSize = `${state.refFontSize * (state.layout === "LT" ? 0.6 : 1)}cqi`;

    const hasAnimation =
      !isPreview &&
      (isKinetic || (state.animation && state.animation !== "none"));

    // Snappy GPU-optimized transitions (opacity and transforms only - no heavy layout/blur filters)
    const animDuration = state.animation === "fade" ? 0.2 : 0.25;
    const transition = { duration: animDuration, ease: [0.16, 1, 0.3, 1] };
    
    let variants = {};
    if (isKinetic) {
      if (state.animationTemplate === "zoom-in-bottom") {
        const tempoSec =
          state.kineticTempo === "slow"
            ? 0.85
            : state.kineticTempo === "medium"
              ? 0.55
              : 0.38;
        const exitSec = tempoSec * 0.82;

        variants = {
          initial: {
            opacity: 0,
            y: "7cqi",
            scale: 0.8,
            zIndex: 3,
          },
          animate: {
            opacity: 1,
            y: 0,
            scale: 1,
            zIndex: 3,
            transition: {
              duration: tempoSec,
              ease: [0.16, 1, 0.3, 1],
            },
          },
          exit: {
            opacity: 0,
            y: "-7cqi",
            scale: 1.05,
            zIndex: 2,
            transition: {
              duration: exitSec,
              ease: [0.25, 1, 0.5, 1],
            },
          },
        };
      } else {
        variants = {
          initial: { opacity: 1, zIndex: 3 },
          animate: { opacity: 1, zIndex: 3 },
          exit: {
            opacity: 0,
            y: "-3cqi",
            zIndex: 2,
            transition: { duration: 0.25, ease: [0.25, 1, 0.5, 1] },
          },
        };
      }
    } else if (state.animation === "zoom") {
      variants = {
        initial: { opacity: 0, scale: 0.96 },
        animate: { opacity: 1, scale: 1, transition },
        exit: { opacity: 0, scale: 1.04, transition }
      };
    } else if (state.animation === "slide") {
      variants = {
        initial: { opacity: 0, y: "2cqi" },
        animate: { opacity: 1, y: 0, transition },
        exit: { opacity: 0, y: "-2cqi", transition }
      };
    } else if (state.animation === "fade") {
      variants = {
        initial: { opacity: 0 },
        animate: { opacity: 1, transition },
        exit: { opacity: 0, transition }
      };
    } else {
      variants = {
        initial: { opacity: 1 },
        animate: { opacity: 1, transition: { duration: 0 } },
        exit: { opacity: 0, transition: { duration: 0 } }
      };
    }

    const isBibleInlineBroadcast =
      state.type === "bible" &&
      state.layout === "LT" &&
      state.bibleLowerThirdStyle === "broadcast-inline";

    const bannerWidth = state.songBannerWidth ?? 100;
    const isEdgeToEdgeSongBanner = hasSongBanner && bannerWidth >= 98;
    const isEdgeToEdgeBibleBanner =
      isBibleInlineBroadcast && (state.lowerThirdWidth ?? 100) >= 98;
    const showBannerLogo =
      (hasSongBanner && (state.songLogoEnabled ?? true)) ||
      (state.type === "bible" &&
        state.layout === "LT" &&
        !isBgTransparent &&
        (state.bibleLogoEnabled ?? isBibleInlineBroadcast));
    const bannerLogoPos =
      state.type === "bible"
        ? state.bibleLogoPosition || "right"
        : state.songLogoPosition || "left";
    const songLogoSrc = state.songLogoUrl || "/logos/grace-consulate.jpg";

    const effectiveFontFamily =
      state.type === "song" && state.songFontFamily
        ? state.songFontFamily
        : state.fontFamily;

    const contentStyle: React.CSSProperties = {
      position: "absolute",
      zIndex: 2,
      fontFamily: effectiveFontFamily,
      paddingLeft:
        isEdgeToEdgeSongBanner || isEdgeToEdgeBibleBanner
          ? "0%"
          : `${state.paddingLR}%`,
      paddingRight:
        isEdgeToEdgeSongBanner || isEdgeToEdgeBibleBanner
          ? "0%"
          : `${state.paddingLR}%`,
      paddingBottom: hasSongBanner
        ? `${state.songBannerBottomOffset ?? 1.5}cqi`
        : state.layout === "LT"
          ? "2cqi"
          : "0",
      inset: 0,
      background: "transparent",
      color: state.textColor || "#ffffff",
      willChange: hasAnimation ? "transform, opacity" : "auto",
    };

    const resolvedVerseNum =
      state.type === "bible"
        ? state.verseNumber ??
          (state.title?.match(/:(\d+)/)?.[1]
            ? parseInt(state.title.match(/:(\d+)/)![1], 10)
            : undefined)
        : undefined;
    const showBibleVerseNum =
      state.type === "bible" &&
      (state.showVerseNumber ?? true) &&
      resolvedVerseNum !== undefined &&
      typeof state.text === "string" &&
      !state.text.trimStart().startsWith(`${resolvedVerseNum}.`);

    const isFixedLtBox =
      state.layout === "LT" &&
      !isKinetic &&
      (hasSongBanner ||
        (state.type === "bible" &&
          !isBgTransparent &&
          state.bibleLowerThirdStyle !== "theme-5"));

    const isIntroLt =
      state.type === "song" &&
      state.layout === "LT" &&
      !isKinetic &&
      !!state.introLowerThirdMode;
    const introLines = isIntroLt
      ? String(state.text || "")
          .split("\n")
          .map((l) => l.trim())
          .filter(Boolean)
      : [];
    const introTopText = introLines[0] || "";
    const introBottomText = introLines.slice(1).join("  •  ");

    const lyricTextNode = (
      <div
        ref={ltTextRef}
        className="projected-text"
        style={{
          position: "relative",
          zIndex: 1,
          width:
            showBannerLogo || isBibleInlineBroadcast
              ? "auto"
              : "100%",
          flex: showBannerLogo || isBibleInlineBroadcast ? 1 : undefined,
          minWidth: 0,
          textAlign: isBibleInlineBroadcast
            ? "left"
            : (state.horizontalAlign as any),
          color: state.textColor,
          fontSize: isIntroLt ? undefined : computedVerseFontSize,
          fontFamily: effectiveFontFamily,
          whiteSpace:
            state.type === "song" && state.layout === "LT" ? "pre" : "pre-wrap",
          lineHeight: state.layout === "LT" ? 1.18 : 1.24,
          letterSpacing: hasSongBanner ? "0.02cqi" : undefined,
          textTransform:
            isIntroLt
              ? undefined
              : state.type === "song"
                ? state.songTextTransform !== "none"
                  ? (state.songTextTransform as any)
                  : hasSongBanner
                    ? "uppercase"
                    : undefined
                : state.bibleTextTransform !== "none"
                  ? (state.bibleTextTransform as any)
                  : undefined,
          fontWeight:
            isIntroLt
              ? undefined
              : state.type === "song"
                ? hasSongBanner
                  ? "900"
                  : state.songFontWeight
                : state.bibleFontWeight,
          ...outlineStyle,
        }}
      >
        {isIntroLt ? (
          <div style={{ display: "flex", flexDirection: "column", gap: "0.2cqi" }}>
            <div
              style={{
                color: state.introTopColor || "#FFFFFF",
                fontSize: `${state.introTopFontSize ?? 3.2}cqi`,
                fontWeight: state.introTopFontWeight || "900",
                fontFamily: state.introTopFontFamily || effectiveFontFamily,
                textTransform:
                  state.introTopTransform && state.introTopTransform !== "none"
                    ? (state.introTopTransform as any)
                    : undefined,
                lineHeight: 1.08,
                whiteSpace: "nowrap",
              }}
            >
              {introTopText}
            </div>
            {introBottomText && (
              <div
                style={{
                  color: state.introBottomColor || "#fbbf24",
                  fontSize: `${state.introBottomFontSize ?? 1.75}cqi`,
                  fontWeight: state.introBottomFontWeight || "700",
                  fontFamily: state.introBottomFontFamily || effectiveFontFamily,
                  textTransform:
                    state.introBottomTransform && state.introBottomTransform !== "none"
                      ? (state.introBottomTransform as any)
                      : undefined,
                  lineHeight: 1.18,
                  letterSpacing: "0.05em",
                  whiteSpace: "nowrap",
                }}
              >
                {introBottomText}
              </div>
            )}
          </div>
        ) : state.type === "song" && state.enableKineticTypography ? (
          <AnimatedLyric
            text={state.text}
            isEnabled={true}
            kineticTempo={state.kineticTempo}
            animationTemplate={state.animationTemplate}
            disableIntro={state.animationTemplate === "zoom-in-bottom"}
            lineColors={state.lineColors}
          />
        ) : state.type === "song" && state.lineColors && state.lineColors.length > 0 ? (
          state.text.split("\n").map((line: string, idx: number) => (
            <div
              key={idx}
              style={{
                color: state.lineColors![idx] || state.textColor || "#ffffff",
                whiteSpace: state.layout === "LT" ? "nowrap" : undefined,
              }}
            >
              {line || "\u00A0"}
            </div>
          ))
        ) : showBibleVerseNum ? (
          <>
            <span style={{ fontWeight: 800, marginRight: "0.3em" }}>
              {resolvedVerseNum}.
            </span>
            {state.text}
          </>
        ) : (
          state.text
        )}
      </div>
    );

    const isChristmasLt =
      (hasSongBanner || hasBiblePalette) && (state.christmasMode ?? true);

    const renderSantaHat = (className: string) => (
      <svg
        className={className}
        viewBox="0 0 200 145"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="santaVelvetMain" x1="35" y1="18" x2="155" y2="108" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#ef4444" />
            <stop offset="32%" stopColor="#dc2626" />
            <stop offset="72%" stopColor="#991b1b" />
            <stop offset="100%" stopColor="#6b1111" />
          </linearGradient>
          <linearGradient id="santaVelvetHighlight" x1="55" y1="22" x2="115" y2="95" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#fca5a5" stopOpacity="0.55" />
            <stop offset="55%" stopColor="#ef4444" stopOpacity="0.1" />
            <stop offset="100%" stopColor="#7f1d1d" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="santaTailGrad" x1="120" y1="25" x2="176" y2="85" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#b91c1c" />
            <stop offset="60%" stopColor="#991b1b" />
            <stop offset="100%" stopColor="#7f1d1d" />
          </linearGradient>
          <linearGradient id="santaBrimGrad" x1="80" y1="88" x2="80" y2="132" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="58%" stopColor="#f8fafc" />
            <stop offset="100%" stopColor="#cbd5e1" />
          </linearGradient>
          <radialGradient id="santaPomGrad" cx="38%" cy="32%" r="68%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="62%" stopColor="#f1f5f9" />
            <stop offset="100%" stopColor="#94a3b8" />
          </radialGradient>
        </defs>

        {/* Drooping Tail Curling Right */}
        <path
          d="M116 24 C146 24, 174 44, 176 76 C162 66, 146 65, 134 74 C132 52, 124 36, 110 28 Z"
          fill="url(#santaTailGrad)"
        />

        {/* Main Plush Red Velvet Crown */}
        <path
          d="M24 102 C30 50, 66 12, 116 18 C134 20, 148 34, 152 54 C136 46, 126 56, 128 96 C94 88, 56 90, 24 102 Z"
          fill="url(#santaVelvetMain)"
        />

        {/* Soft Velvet Highlight */}
        <path
          d="M40 94 C46 56, 74 24, 114 24 C96 34, 84 62, 84 90 C68 90, 52 91, 40 94 Z"
          fill="url(#santaVelvetHighlight)"
        />

        {/* Velvet Crease Shadow */}
        <path
          d="M106 32 C122 44, 128 66, 124 95 L110 93 C114 68, 110 48, 98 34 Z"
          fill="rgba(0,0,0,0.22)"
        />

        {/* Fluffy Pom-Pom at Tail Tip */}
        <circle cx="174" cy="78" r="16" fill="url(#santaPomGrad)" />
        <circle cx="166" cy="72" r="9" fill="#ffffff" opacity="0.7" />
        <circle cx="182" cy="82" r="8" fill="#e2e8f0" opacity="0.65" />

        {/* Curved Plush White Fur Brim (Hugs Top Arc of Globe) */}
        <path
          d="M14 106 C10 95, 22 86, 40 85 C68 82, 102 82, 130 88 C144 91, 150 100, 146 111 C142 121, 130 124, 114 120 C88 114, 58 114, 30 120 C19 122, 16 115, 14 106 Z"
          fill="url(#santaBrimGrad)"
        />
        {/* Subtle Fluffy Fur Scallop Highlights Along Brim */}
        <ellipse cx="32" cy="100" rx="14" ry="10" fill="#ffffff" opacity="0.65" />
        <ellipse cx="62" cy="96" rx="18" ry="10" fill="#ffffff" opacity="0.7" />
        <ellipse cx="96" cy="96" rx="18" ry="10" fill="#ffffff" opacity="0.7" />
        <ellipse cx="128" cy="101" rx="14" ry="10" fill="#ffffff" opacity="0.6" />
        {/* Soft Cast Shadow Under Brim Onto Globe */}
        <path
          d="M20 117 C54 111, 96 111, 138 119"
          stroke="rgba(0,0,0,0.38)"
          strokeWidth="4"
          strokeLinecap="round"
        />
      </svg>
    );

    const renderBauble = (
      id: string,
      base: string,
      light: string,
      dark: string,
      stringLen: number,
      style: React.CSSProperties,
    ) => (
      <svg
        className="xmas-bauble"
        style={style}
        viewBox={`0 0 40 ${stringLen + 40}`}
        aria-hidden="true"
      >
        <defs>
          <radialGradient id={`bauble-${id}`} cx="36%" cy="34%" r="70%">
            <stop offset="0%" stopColor={light} />
            <stop offset="45%" stopColor={base} />
            <stop offset="100%" stopColor={dark} />
          </radialGradient>
        </defs>
        <line x1="20" y1="0" x2="20" y2={stringLen} stroke="#fcd34d" strokeWidth="1.4" />
        <rect x="15" y={stringLen} width="10" height="6" rx="1.5" fill="#d4a017" />
        <circle cx="20" cy={stringLen + 21} r="15" fill={`url(#bauble-${id})`} />
        <path
          d={`M6,${stringLen + 19} Q20,${stringLen + 25} 34,${stringLen + 19}`}
          stroke="rgba(253,230,138,0.85)"
          strokeWidth="1.6"
          fill="none"
        />
        <ellipse cx="14" cy={stringLen + 14} rx="4" ry="2.6" fill="rgba(255,255,255,0.7)" transform={`rotate(-30 14 ${stringLen + 14})`} />
      </svg>
    );

    const hollyLeaf =
      "M0,0 Q8,-10 14,-6 Q18,-14 26,-9 Q32,-16 40,-10 Q46,-15 52,-7 Q58,-6 62,0 Q58,6 52,7 Q46,15 40,10 Q32,16 26,9 Q18,14 14,6 Q8,10 0,0 Z";

    const renderLogoBadge = () => (
      <div className="christmas-logo-wrap">
        {isChristmasLt && renderSantaHat("christmas-santa-hat-logo")}
        <div className="song-banner-logo-box">
          <img src={songLogoSrc} alt="Ministry Logo" />
        </div>
      </div>
    );

    const innerBox = (
      <div
        ref={ltBoxRef}
        className={`projected-box bg-${bgClass}${
          hasSongBanner
            ? ` song-banner-box song-banner-${songBannerTheme} has-banner-bg-layer`
            : ""
        }${isChristmasLt ? " christmas-lt" : ""}`}
        style={{
          width: hasSongBanner
            ? `${bannerWidth}%`
            : state.layout === "LT"
              ? `${state.lowerThirdWidth}%`
              : "100%",
          height: isFixedLtBox
            ? "11.8cqi"
            : state.layout === "FS"
              ? "100%"
              : "auto",
          minHeight: isFixedLtBox ? "11.8cqi" : undefined,
          maxHeight: isFixedLtBox
            ? "11.8cqi"
            : state.layout === "FS" && state.verticalAlign === "middle"
              ? "92%"
              : "auto",
          padding: hasSongBanner || isBibleInlineBroadcast
            ? isChristmasLt
              ? "2cqi 13.5cqi 1.3cqi 2.5cqi"
              : "1.1cqi 13.5cqi 1.1cqi 2.5cqi"
            : state.layout === "FS"
              ? state.transparentBackground
                ? "4cqi"
                : "6cqi"
              : hasBiblePalette
                ? isChristmasLt
                  ? "2cqi 13.5cqi 1.3cqi 4cqi"
                  : `1.2cqi 13.5cqi 1.2cqi 4cqi`
                : `${state.lowerThirdPadding ?? 3}cqi 4cqi`,
          background:
            hasSongBanner || hasBiblePalette
              ? "transparent"
              : state.layout === "LT"
                ? bgClass === "transparent"
                  ? "transparent"
                  : getRgba(
                      state.lowerThirdBgColor || "#000000",
                      state.lowerThirdBgOpacity ?? 50,
                    )
                : "transparent",
          textShadow: shadowVal,
          display: "flex",
          flexDirection: "column",
          alignItems:
            state.horizontalAlign === "left"
              ? "flex-start"
              : state.horizontalAlign === "right"
                ? "flex-end"
                : "center",
          justifyContent:
            state.layout === "FS"
              ? state.verticalAlign === "top"
                ? "flex-start"
                : state.verticalAlign === "bottom"
                  ? "flex-end"
                  : "center"
              : "center",
          gap: "1cqi",
          position: "relative",
        }}
      >
        {(hasSongBanner || hasBiblePalette) && (
          <>
            <div
              className={`banner-bg-layer banner-bg-${activeBroadcastTheme}`}
              style={{ opacity: Math.max(0, Math.min(100, activeBannerOpacity)) / 100 }}
              aria-hidden="true"
            />
            {isChristmasLt && (
              <>
                {/* Warm Festive Bokeh Glow */}
                <div className="xmas-bokeh" aria-hidden="true" />

                {/* Warm Golden Celebration Sparkles (No Snow) */}
                <div className="xmas-sparkles" aria-hidden="true">
                  {XMAS_SNOW.map((s, idx) => (
                    <span
                      key={idx}
                      className="xmas-sparkle-dot"
                      style={{
                        left: `${s.left}%`,
                        width: `${s.size}cqi`,
                        height: `${s.size}cqi`,
                        animationDuration: `${s.dur}s`,
                        animationDelay: `${s.delay}s`,
                      }}
                    />
                  ))}
                </div>

                {/* Golden Broadcast Light Sweep */}
                <div className="xmas-sweep" aria-hidden="true" />

                {/* Festive Evergreen & Gold Tinsel Top Trim */}
                <div className="xmas-tinsel-top" aria-hidden="true" />

                {/* Candy-Cane Ribbon Along Bottom Edge */}
                <div className="xmas-candy-trim" aria-hidden="true" />

                {/* Draped Glowing Fairy Lights */}
                <div className="xmas-lights" aria-hidden="true">
                  <svg
                    className="xmas-lights-wire"
                    viewBox="0 0 1000 100"
                    preserveAspectRatio="none"
                    xmlns="http://www.w3.org/2000/svg"
                  >
                    <path
                      d={XMAS_WIRE_PATH}
                      fill="none"
                      stroke="rgba(15, 23, 42, 0.85)"
                      strokeWidth="4.5"
                    />
                  </svg>
                  {XMAS_BULBS.map((b, idx) => (
                    <span
                      key={idx}
                      className="xmas-bulb"
                      style={{ left: `${b.left}%`, top: `${b.topCqi}cqi` }}
                    >
                      <span
                        className="xmas-bulb-glow"
                        style={{
                          background: `radial-gradient(circle, ${b.color.glow} 0%, transparent 70%)`,
                          animationDelay: `${b.delay}s`,
                        }}
                      />
                      <span className="xmas-bulb-socket" />
                      <span
                        className="xmas-bulb-glass"
                        style={{
                          background: `radial-gradient(circle at 35% 30%, ${b.color.light}, ${b.color.glass})`,
                        }}
                      />
                    </span>
                  ))}
                </div>

                {/* Top-Left Holly Sprig & Berries */}
                <svg
                  className="xmas-holly"
                  viewBox="0 0 140 85"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient id="hollyLeafGrad" x1="0" y1="0" x2="62" y2="12" gradientUnits="userSpaceOnUse">
                      <stop offset="0%" stopColor="#15803d" />
                      <stop offset="55%" stopColor="#166534" />
                      <stop offset="100%" stopColor="#052e16" />
                    </linearGradient>
                    <radialGradient id="hollyBerryGrad" cx="35%" cy="30%" r="65%">
                      <stop offset="0%" stopColor="#fca5a5" />
                      <stop offset="45%" stopColor="#dc2626" />
                      <stop offset="100%" stopColor="#7f1d1d" />
                    </radialGradient>
                  </defs>
                  <g transform="translate(52 40) rotate(-155)">
                    <path d={hollyLeaf} fill="url(#hollyLeafGrad)" stroke="#4ade80" strokeWidth="0.9" strokeOpacity="0.45" />
                  </g>
                  <g transform="translate(56 44) rotate(-22)">
                    <path d={hollyLeaf} fill="url(#hollyLeafGrad)" stroke="#4ade80" strokeWidth="0.9" strokeOpacity="0.45" />
                  </g>
                  <g transform="translate(54 46) rotate(35) scale(0.88)">
                    <path d={hollyLeaf} fill="url(#hollyLeafGrad)" stroke="#4ade80" strokeWidth="0.9" strokeOpacity="0.45" />
                  </g>
                  <circle cx="52" cy="41" r="7.5" fill="url(#hollyBerryGrad)" />
                  <circle cx="62" cy="45" r="7" fill="url(#hollyBerryGrad)" />
                  <circle cx="55" cy="52" r="6.5" fill="url(#hollyBerryGrad)" />
                </svg>

                {/* Swinging Christmas Baubles */}
                {renderBauble("left-red", "#dc2626", "#fca5a5", "#7f1d1d", 18, {
                  left: "1.1cqi",
                  width: "1.9cqi",
                  height: "2.8cqi",
                  animationDelay: "-0.4s",
                })}
                {renderBauble("right-gold", "#d97706", "#fef08a", "#78350f", 24, {
                  right: "11.4cqi",
                  width: "1.75cqi",
                  height: "2.9cqi",
                  animationDelay: "-1.6s",
                })}

                {/* Twinkling Golden Stars Near G Mark */}
                <svg
                  className="xmas-star"
                  style={{ right: "9.8cqi", top: "1.6cqi", width: "1.5cqi", height: "1.5cqi" }}
                  viewBox="0 0 24 24"
                  fill="#fde68a"
                  aria-hidden="true"
                >
                  <path d="M12 0 L14.8 9.2 L24 12 L14.8 14.8 L12 24 L9.2 14.8 L0 12 L9.2 9.2 Z" />
                </svg>
                <svg
                  className="xmas-star"
                  style={{ right: "10.3cqi", bottom: "1.4cqi", width: "1.05cqi", height: "1.05cqi", animationDelay: "1.1s" }}
                  viewBox="0 0 24 24"
                  fill="#fbbf24"
                  aria-hidden="true"
                >
                  <path d="M12 0 L14.8 9.2 L24 12 L14.8 14.8 L12 24 L9.2 14.8 L0 12 L9.2 9.2 Z" />
                </svg>
              </>
            )}
            <div className="banner-edge-watermark-wrap" aria-hidden="true">
              <div className="banner-edge-g-mark" />
            </div>
            {isChristmasLt && renderSantaHat("christmas-santa-hat-g")}
          </>
        )}
        {isBibleInlineBroadcast ? (
          <div className="broadcast-inline-row">
            {showBannerLogo && bannerLogoPos === "left" && renderLogoBadge()}
            {state.title && (
              <div
                className="broadcast-inline-ref"
                style={{
                  color:
                    state.refColor && state.refColor.toUpperCase() !== "#FFFFFF"
                      ? state.refColor
                      : "#fbbf24",
                  fontSize: computedRefFontSize,
                  fontFamily: state.fontFamily,
                  textTransform:
                    state.refTextTransform !== "none"
                      ? (state.refTextTransform as any)
                      : undefined,
                  fontWeight: state.refFontWeight || "700",
                  ...outlineStyle,
                }}
              >
                {state.title}
              </div>
            )}
            {lyricTextNode}
            {showBannerLogo && bannerLogoPos === "right" && renderLogoBadge()}
          </div>
        ) : (
          <>
            {state.title &&
              state.type === "bible" &&
              state.refPosition === "top" && (
                <div
                  className="projected-title"
                  style={{
                    width: "100%",
                    textAlign: state.refAlign as any,
                    color: state.refColor,
                    fontSize: computedRefFontSize,
                    fontFamily: state.fontFamily,
                    margin: 0,
                    marginBottom: "0.5cqi",
                    textTransform:
                      state.refTextTransform !== "none"
                        ? (state.refTextTransform as any)
                        : undefined,
                    fontWeight: state.refFontWeight,
                    ...outlineStyle,
                  }}
                >
                  {state.title}
                </div>
              )}

            {showBannerLogo ? (
              <div className="song-banner-inner">
                {bannerLogoPos === "left" && renderLogoBadge()}
                {bannerLogoPos === "right" && state.horizontalAlign === "center" && (
                  <div className="song-banner-logo-spacer" />
                )}
                {lyricTextNode}
                {bannerLogoPos === "left" && state.horizontalAlign === "center" && (
                  <div className="song-banner-logo-spacer" />
                )}
                {bannerLogoPos === "right" && renderLogoBadge()}
              </div>
            ) : (
              lyricTextNode
            )}

            {state.title &&
              state.type === "bible" &&
              state.refPosition === "bottom" && (
                <div
                  className="projected-title"
                  style={{
                    width: "100%",
                    textAlign: state.refAlign as any,
                    color: state.refColor,
                    fontSize: computedRefFontSize,
                    fontFamily: state.fontFamily,
                    margin: 0,
                    marginTop: "0.5cqi",
                    textTransform:
                      state.refTextTransform !== "none"
                        ? (state.refTextTransform as any)
                        : undefined,
                    fontWeight: state.refFontWeight,
                    ...outlineStyle,
                  }}
                >
                  {state.title}
                </div>
              )}
          </>
        )}
      </div>
    );

    if (hasAnimation) {
      return (
        <motion.div
          key={"display-" + state.text + (state.title || "")}
          className={`projected-content layout-${state.layout} valign-${state.verticalAlign} halign-${state.horizontalAlign} ${themeClass}`}
          style={contentStyle}
          initial="initial"
          animate="animate"
          exit="exit"
          variants={variants}
        >
          {innerBox}
        </motion.div>
      );
    }

    const ltEntryAnim =
      state.type === "bible"
        ? state.bibleLtEntryAnimation || "slide-up"
        : state.songLtEntryAnimation || "slide-up";

    if (!hasAnimation && isLtActiveNow && ltEntryAnim !== "none") {
      const entryVariants: Record<string, { initial: any; animate: any }> = {
        "slide-up": {
          initial: { opacity: 0, y: "4cqi" },
          animate: {
            opacity: 1,
            y: 0,
            transition: { duration: 0.38, ease: [0.16, 1, 0.3, 1] },
          },
        },
        "wipe-left": {
          initial: { opacity: 0, x: "-4cqi", clipPath: "inset(0 100% 0 0)" },
          animate: {
            opacity: 1,
            x: 0,
            clipPath: "inset(0 0% 0 0)",
            transition: { duration: 0.44, ease: [0.16, 1, 0.3, 1] },
          },
        },
        "zoom-pop": {
          initial: { opacity: 0, scale: 0.94, y: "1.5cqi" },
          animate: {
            opacity: 1,
            scale: 1,
            y: 0,
            transition: { duration: 0.32, ease: [0.16, 1, 0.3, 1] },
          },
        },
        fade: {
          initial: { opacity: 0 },
          animate: { opacity: 1, transition: { duration: 0.3 } },
        },
      };
      const chosenEntry = entryVariants[ltEntryAnim] || entryVariants["slide-up"];

      return (
        <motion.div
          key={`lt-entry-${ltSessionIdRef.current}`}
          className={`projected-content layout-${state.layout} valign-${state.verticalAlign} halign-${state.horizontalAlign} ${themeClass}`}
          style={{ ...contentStyle, willChange: "transform, opacity" }}
          initial={chosenEntry.initial}
          animate={chosenEntry.animate}
        >
          {innerBox}
        </motion.div>
      );
    }

    return (
      <div
        className={`projected-content layout-${state.layout} valign-${state.verticalAlign} halign-${state.horizontalAlign} ${themeClass}`}
        style={contentStyle}
      >
        {innerBox}
      </div>
    );
  };

  const isKinetic = liveState?.type === "song" && liveState?.enableKineticTypography;
  const hasLiveAnimation =
    !isPreview &&
    (isKinetic || (liveState?.animation && liveState?.animation !== "none"));

  return (
    <div
      className="output-view"
      onClick={!isPreview ? handleFullscreenClick : undefined}
      style={{
        cursor: !isPreview ? "pointer" : "default",
        height: isPreview ? "100%" : "100vh",
        width: isPreview ? "100%" : "100cqi",
        containerType: "inline-size",
        overflow: "hidden",
        position: "relative",
        backgroundColor:
          liveState.backgroundMode === "solid"
            ? liveState.transparentBackground
              ? "transparent"
              : liveState.backgroundColor || "#050505"
            : liveState.backgroundUrl
              ? "#000000"
              : liveState.backgroundColor || "#050505",
      }}
    >
      {renderBackground()}
      <div
        style={{
          position: "relative",
          zIndex: 1,
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
        }}
      >
        {hasLiveAnimation ? (
          <AnimatePresence mode="popLayout">
            {renderProjectedContent(liveState)}
          </AnimatePresence>
        ) : (
          renderProjectedContent(liveState)
        )}
      </div>
      {!document.fullscreenElement && !isPreview && (
        <div
          style={{
            position: "absolute",
            bottom: "10px",
            right: "10px",
            color: "rgba(255,255,255,0.3)",
            fontSize: "12px",
            pointerEvents: "none",
            zIndex: 2,
          }}
        >
          {/* Click to enter fullscreen */}
        </div>
      )}
    </div>
  );
};

export default OutputView;

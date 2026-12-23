import { Canvas } from "@react-three/fiber";
import HomeText from "../components/HomeText";
import ParallaxBackground from "../components/ParallaxBackground";
import LandingScene from "../components/landing/LandingScene";
import { useMediaQuery } from "react-responsive";
import { useEffect, useRef, useState } from "react";
import { SiReact, SiVite, SiTailwindcss, SiNodedotjs, SiFramer, SiThreedotjs } from "react-icons/si";
import { FaGithub, FaInstagram, FaLinkedin, FaRegCopy } from "react-icons/fa";
import profileImage from "../assets/Profile.webp";
import SocialIcon from "../components/SocialIcon";
import {
  motion,
  useMotionValue,
  useMotionValueEvent,
  useSpring,
  useTransform,
} from "motion/react";

const Home = () => {
  const isMobile = useMediaQuery({ maxWidth: 853 });

  const sectionRef = useRef(null);
  const touchStartY = useRef(0);
  const copyTimeoutRef = useRef(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [progressPct, setProgressPct] = useState(0);
  const [isCopied, setIsCopied] = useState(false);
  const targetProgress = useMotionValue(0);
  const smoothProgress = useSpring(targetProgress, {
    stiffness: 90,
    damping: 22,
    mass: 0.8,
  });

  const progressWidth = useTransform(smoothProgress, [0, 1], ["0%", "100%"]);
  const steps = [
    "About Me",
    "Build With",
    "Social Links",
    "Contact Me",
  ];
  const handleCopyEmail = () => {
    navigator.clipboard.writeText("dash.bumchin@gmail.com");
    setIsCopied(true);
    if (copyTimeoutRef.current) {
      clearTimeout(copyTimeoutRef.current);
    }
    copyTimeoutRef.current = setTimeout(() => {
      setIsCopied(false);
    }, 1400);
  };
  const stepDescriptions = [
    <div className="flex items-center gap-4">
      <img
        className="hidden w-20 shrink-0 rounded-full sm:block lg:w-28"
        src={profileImage}
        alt="Dash Bumchin"
      />
      <div className="flex flex-col">
        <h4 className="text-base sm:text-lg">Dashzevge Bumchin</h4>
        <p className="mt-1 text-xs font-thin sm:mt-2 sm:text-sm">
          <strong>Full-stack developer</strong> for <strong>8+ years</strong>,
          developing reliable <strong>web and enterprise applications</strong> from idea to production.
        </p>
      </div>
    </div>,
      <div className="py-2">
                  <div className="flex flex-wrap items-center justify-center gap-5 text-2xl sm:gap-8 sm:text-3xl">
                  <SiReact className="text-cyan-300" title="React" aria-label="React" />
                  <SiVite className="text-purple-300" title="Vite" aria-label="Vite" />
                  <SiTailwindcss className="text-sky-300" title="Tailwind CSS" aria-label="Tailwind CSS" />
                  <SiFramer className="text-yellow-300" title="Framer Motion" aria-label="Framer Motion" />
                  <SiNodedotjs className="text-green-300" title="Node.js" aria-label="Node.js" />
                  <SiThreedotjs className="text-red-400" title="Three.js" aria-label="Three.js" />
                </div>
      </div>,
      <div className="py-2">
                  <div className="flex items-center justify-center gap-12 text-2xl sm:gap-16 sm:text-3xl">
                    <SocialIcon
                      href="https://github.com/Dashzevge"
                      Icon={FaGithub}
                      label="GitHub"
                      className="text-blue-500 hover:text-blue-700"
                    />
                    <SocialIcon
                      href="https://www.instagram.com/dashzevgebumchin/"
                      Icon={FaInstagram}
                      label="Instagram"
                      className="text-pink-500 hover:text-pink-700"
                    />
                    <SocialIcon
                      href="https://www.linkedin.com/in/dash-bumchin"
                      Icon={FaLinkedin}
                      label="LinkedIn"
                      className="text-[#0A66C2] hover:text-blue-900"
                    />
                  </div>
        </div>,
    <div className="flex flex-col gap-1 text-sm text-neutral-200">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex flex-wrap items-center gap-2">
          <span className="text-white/70">Email:</span>{" "}
          <a
            href="mailto:dash.bumchin@gmail.com"
            target="_self"
            rel="noreferrer"
            className="text-white hover:text-white/80 underline-offset-2 hover:underline"
          >
            dash.bumchin@gmail.com
          </a>
        </span>
        <span className="relative inline-flex items-center">
          {isCopied && (
            <span className="pointer-events-none absolute -top-6 right-0 rounded-md bg-white/90 px-2 py-0.5 text-[10px] font-semibold text-black shadow">
              Copied!
            </span>
          )}
          <button
            type="button"
            onClick={handleCopyEmail}
            className="rounded-md border border-white/20 bg-white/10 p-1 text-white/90 transition hover:bg-white/20"
            aria-label="Copy email"
            title="Copy email"
          >
            <FaRegCopy className="text-sm" />
          </button>
        </span>
      </div>
      <div>
        <span className="text-white/70">Cell Phone:</span>{" "}
        <a
          href="tel:+12524585472"
          className="text-white hover:text-white/80 underline-offset-2 hover:underline"
        >
          +1 (252) 458-5472
        </a>
      </div>
    </div>,
  ];

  useMotionValueEvent(smoothProgress, "change", (latest) => {
    const nextIndex = Math.min(
      steps.length - 1,
      Math.floor(latest * steps.length)
    );
    setStepIndex(nextIndex);
    setProgressPct(Math.round(latest * 100));
  });

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const clamp = (value) => Math.min(1, Math.max(0, value));

    const handleWheel = (event) => {
      event.preventDefault();
      const clampedDelta = Math.max(-60, Math.min(60, event.deltaY));
      const next = clamp(targetProgress.get() + clampedDelta * 0.0006);
      targetProgress.set(next);
    };

    const handleTouchStart = (event) => {
      touchStartY.current = event.touches?.[0]?.clientY ?? 0;
    };

    const handleTouchMove = (event) => {
      event.preventDefault();
      const currentY = event.touches?.[0]?.clientY ?? 0;
      const delta = touchStartY.current - currentY;
      const next = clamp(targetProgress.get() + delta * 0.002);
      targetProgress.set(next);
      touchStartY.current = currentY;
    };

    window.addEventListener("wheel", handleWheel, { passive: false });
    window.addEventListener("touchstart", handleTouchStart, { passive: false });
    window.addEventListener("touchmove", handleTouchMove, { passive: false });

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("wheel", handleWheel);
      window.removeEventListener("touchstart", handleTouchStart);
      window.removeEventListener("touchmove", handleTouchMove);
    };
  }, [targetProgress]);

  return (
    <section
      id="home"
      ref={sectionRef}
      className="fixed inset-0 flex items-start justify-center min-h-screen overflow-hidden md:items-start md:justify-start c-space select-none"
    >
      <HomeText />
      <ParallaxBackground scrollProgress={smoothProgress} />
      <div className="absolute inset-x-0 bottom-0 z-20 flex flex-col gap-3 p-4 sm:p-6 md:flex-row md:items-end md:justify-between md:gap-6 md:p-10">
      <div className="flex w-full flex-col gap-3 md:w-72 md:shrink-0">
        <div className="relative w-full overflow-hidden rounded-full bg-white/10 px-4 py-2.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-white backdrop-blur sm:px-6 sm:py-3">
          <motion.div
            className="pointer-events-none absolute inset-0 rounded-full bg-white/20"
            style={{ width: progressWidth }}
          />
          <span className="relative z-10 flex items-center justify-between gap-3 font-semibold">
            <span className="inline-flex items-center gap-2">
              <span className="relative inline-flex h-5 w-5 items-center justify-center">
                <span
                  className={`absolute inline-flex h-full w-full rounded-full ${
                    progressPct >= 100
                      ? "animate-ping bg-yellow-400 opacity-75"
                      : "animate-ping bg-green-400 opacity-75"
                  }`}
                ></span>
                <span className="relative z-10">
                  {progressPct >= 100 ? "🏁" : "🚀"}
                </span>
              </span>
              <span className="whitespace-nowrap">
                {progressPct >= 100 ? "Arrived Destination" : "Scroll to launch"}
              </span>
            </span>
            <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-semibold tracking-[0.2em] text-white">
              {progressPct}%
            </span>
          </span>
        </div>
        <div className="relative h-1 w-full rounded-full bg-white/20">
          <motion.div
            className="absolute left-0 top-0 h-full rounded-full bg-white"
            style={{ width: progressWidth }}
          />
        </div>
      </div>
      <div className="w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-neutral-200 backdrop-blur md:max-w-md">
        <div className="flex items-baseline justify-between gap-3 sm:block">
          <div className="text-[10px] font-semibold uppercase tracking-[0.25em] text-white/60">
            Step {stepIndex + 1} / {steps.length}
          </div>
          <div className="text-base font-semibold text-white sm:mt-1 sm:text-lg">
            {steps[stepIndex]}
          </div>
        </div>
        <div className="mt-2">{stepDescriptions[stepIndex]}</div>
      </div>
      </div>
      <figure
        className="absolute inset-0"
        style={{ width: "100vw", height: "100vh" }}
      >
        <Canvas>
          <LandingScene
            progress={smoothProgress}
            flightScale={isMobile ? 0.002 : 0.005}
          />
        </Canvas>
      </figure>
    </section>
  );
};

export default Home;

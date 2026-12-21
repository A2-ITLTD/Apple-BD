"use client";

import { useEffect, useRef, useState } from "react";
import { FaArrowUp } from "react-icons/fa";

const RADIUS = 20;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

const ScrollToTop = () => {
  const [isVisible, setIsVisible] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);
  const rafRef = useRef(0);

  useEffect(() => {
    const update = () => {
      rafRef.current = 0;
      setIsVisible(window.scrollY > 300);

      const totalScroll =
        document.documentElement.scrollHeight - window.innerHeight;
      const currentProgress =
        totalScroll > 0 ? (window.scrollY / totalScroll) * 100 : 0;
      setScrollProgress(Math.min(Math.max(currentProgress, 0), 100));
    };

    const onScroll = () => {
      if (!rafRef.current) rafRef.current = requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const scrollToTop = () => {
    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };

  return (
    <div
      className={`fixed bottom-4 right-4 z-50 transition-[opacity,transform] duration-200 ease-out ${
        isVisible
          ? "pointer-events-auto scale-100 opacity-100"
          : "pointer-events-none scale-50 opacity-0"
      }`}
      aria-hidden={!isVisible}
    >
      {/* Progress ring */}
      <div className="absolute inset-0">
        <svg className="w-11 h-11 -rotate-90" viewBox="0 0 50 50">
          <circle
            cx="25"
            cy="25"
            r={RADIUS}
            fill="none"
            stroke="rgba(20, 184, 166, 0.2)"
            strokeWidth="3"
          />
          <circle
            cx="25"
            cy="25"
            r={RADIUS}
            fill="none"
            stroke="rgb(20, 184, 166)"
            strokeWidth="3"
            strokeLinecap="round"
            strokeDasharray={CIRCUMFERENCE}
            strokeDashoffset={CIRCUMFERENCE * (1 - scrollProgress / 100)}
            style={{ transition: "stroke-dashoffset 150ms linear" }}
          />
        </svg>
      </div>

      {/* Main button */}
      <button
        type="button"
        onClick={scrollToTop}
        tabIndex={isVisible ? 0 : -1}
        className="relative flex items-center justify-center
                   w-11 h-11 rounded-full
                   bg-[#1D1D1F]
                   text-white shadow-2xl
                   hover:shadow-primary/30
                   transition-transform duration-200
                   group hover:scale-105 active:scale-95"
        aria-label="Scroll to top"
      >
        {/* Glow effect */}
        <div
          className="absolute inset-0 rounded-full
                     bg-secondary blur-md opacity-0
                     group-hover:opacity-40 transition-opacity"
        />

        {/* Inner glow */}
        <div
          className="absolute inset-2 rounded-full
                     bg-gradient-to-br from-secondary/30 to-transparent"
        />

        {/* Arrow */}
        <span className="relative z-10 transition-transform duration-200 group-hover:-translate-y-0.5">
          <FaArrowUp className="text-sm text-white" />
        </span>

        {/* Tooltip */}
        <span
          className="absolute right-full mr-2 px-2 py-1
                     bg-white text-black text-xs rounded-lg
                     opacity-0 group-hover:opacity-100
                     transition-opacity duration-200 whitespace-nowrap"
        >
          Back to top
        </span>
      </button>
    </div>
  );
};

export default ScrollToTop;

import React, { useId } from "react";
import { Link } from "react-router-dom";

export interface LogoProps {
  url?: string;
  className?: string;
  showText?: boolean;
  size?: "sm" | "md" | "lg";
  theme?: "dark" | "light" | "auto";
  asLink?: boolean;
}

export const Logo: React.FC<LogoProps> = ({
  url = "/",
  className = "",
  showText = true,
  size = "md",
  theme = "auto",
  asLink = true,
}) => {
  const uniqueId = useId().replace(/:/g, "");
  const orbGradientId = `orbGrad-${uniqueId}`;
  const orbGlowId = `orbGlow-${uniqueId}`;
  const bottomShadowId = `bottomShadow-${uniqueId}`;

  const iconSizes = {
    sm: "w-7 h-7",
    md: "w-9 h-9",
    lg: "w-11 h-11",
  };

  const textSizes = {
    sm: "text-sm",
    md: "text-base",
    lg: "text-xl",
  };

  const getTextColor = () => {
    if (theme === "dark") return "text-white";
    if (theme === "light") return "text-[#172554]";
    return "text-[#172554] dark:text-white";
  };

  const getSubtitleColor = () => {
    if (theme === "dark") return "text-slate-400";
    if (theme === "light") return "text-slate-500";
    return "text-slate-500 dark:text-slate-400";
  };

  const getBadgeStyle = () => {
    if (theme === "dark") {
      return "bg-[#635BFF]/20 text-[#C7D2FE] border-[#635BFF]/40";
    }
    if (theme === "light") {
      return "bg-[#EEF2FF] text-[#172554] border-[#C7D2FE]";
    }
    return "bg-[#EEF2FF] dark:bg-[#635BFF]/20 text-[#172554] dark:text-[#C7D2FE] border-[#C7D2FE] dark:border-[#635BFF]/40";
  };

  const content = (
    <>
      {/* 3D Luminous Fintech Orb in Navy & Indigo */}
      <div
        className={`${iconSizes[size]} rounded-full relative p-0.5 shrink-0 group-hover:scale-105 transition-transform duration-200 shadow-md shadow-[#635BFF]/25`}
      >
        <svg
          viewBox="0 0 40 40"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-full h-full drop-shadow-xs"
        >
          <defs>
            <linearGradient id={orbGradientId} x1="4" y1="4" x2="36" y2="36" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#8B7CFF" />
              <stop offset="48%" stopColor="#635BFF" />
              <stop offset="100%" stopColor="#172554" />
            </linearGradient>

            <radialGradient id={orbGlowId} cx="14" cy="14" r="18" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.85" />
              <stop offset="50%" stopColor="#C7D2FE" stopOpacity="0.3" />
              <stop offset="100%" stopColor="#172554" stopOpacity="0" />
            </radialGradient>

            <linearGradient id={bottomShadowId} x1="20" y1="20" x2="20" y2="38" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#172554" stopOpacity="0" />
              <stop offset="100%" stopColor="#101827" stopOpacity="0.75" />
            </linearGradient>
          </defs>

          <circle cx="20" cy="20" r="18" fill={`url(#${orbGradientId})`} />
          <circle cx="20" cy="20" r="18" fill={`url(#${bottomShadowId})`} />
          <circle cx="16" cy="16" r="14" fill={`url(#${orbGlowId})`} opacity="0.65" />

          <path
            d="M20 10 C20 15 15 20 10 20 C15 20 20 25 20 30 C20 25 25 20 30 20 C25 20 20 15 20 10 Z"
            fill="#FFFFFF"
            opacity="0.95"
          />
          <circle cx="20" cy="20" r="2" fill="#635BFF" />
        </svg>
      </div>

      {showText && (
        <div className="flex flex-col">
          <div className="flex items-center gap-1.5">
            <span className={`${textSizes[size]} font-extrabold tracking-tight ${getTextColor()}`}>
              TaxGenie
            </span>
            <span className={`text-[10px] font-bold px-1.5 py-0.2 rounded-md border uppercase tracking-wide ${getBadgeStyle()}`}>
              AI
            </span>
          </div>
          <span className={`text-[10px] font-medium tracking-tight ${getSubtitleColor()}`}>
            Indian Tax & GST Workspace
          </span>
        </div>
      )}
    </>
  );

  const containerClasses = `flex items-center gap-2.5 group select-none ${className}`;

  if (asLink && url) {
    return (
      <Link to={url} className={containerClasses}>
        {content}
      </Link>
    );
  }

  return <div className={containerClasses}>{content}</div>;
};

export default Logo;

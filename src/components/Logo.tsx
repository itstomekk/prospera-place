/**
 * Logo.tsx — Two-layer .Place logo.
 *
 * Layer 1 (static): isometric blue/green platform.
 * Layer 2 (hovers): red chevron arrows. Shadow appears slightly BELOW
 * the lifted arrows (offset down on the y-axis), not behind them.
 */

import { cn } from "@/lib/utils";
import arrowsImg from "@/assets/logo-arrows.png";
import platformImg from "@/assets/logo-platform.png";

interface LogoProps {
  className?: string;
}

export function Logo({ className }: LogoProps) {
  return (
    <div className={cn("relative inline-block h-12 aspect-square", className)}>
      {/* Platform — static, fills the box */}
      <img
        src={platformImg}
        alt=""
        aria-hidden="true"
        className="absolute inset-0 w-full h-full object-contain select-none pointer-events-none"
        draggable={false}
      />
      {/* Arrows — lift on hover. Shadow only appears on hover, offset below to suggest lift. */}
      <img
        src={arrowsImg}
        alt=".Place logo"
        className="absolute inset-0 w-full h-full object-contain select-none transition-all duration-200 [filter:drop-shadow(0_0_0_rgba(0,0,0,0))] group-hover:-translate-y-1.5 group-hover:[filter:drop-shadow(0_8px_5px_rgba(0,0,0,0.35))]"
        draggable={false}
      />
    </div>
  );
}

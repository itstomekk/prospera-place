/**
 * @deprecated Use the PNG logo from @/assets/logo.png instead.
 * Kept temporarily for any remaining SVG references.
 */
import { cn } from "@/lib/utils";

interface AgoraLogoProps {
  className?: string;
  showGradient?: boolean;
}

export function AgoraLogo({ className, showGradient = false }: AgoraLogoProps) {
  const gradientId = "agora-category-gradient";
  
  return (
    <svg
      viewBox="0 0 190 180"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("h-12 w-auto", className)}
    >
      {/* Gradient definition for ALL category */}
      {showGradient && (
        <defs>
          <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ed0c0c" />
            <stop offset="20%" stopColor="#eb940c" />
            <stop offset="40%" stopColor="#e9ed0c" />
            <stop offset="60%" stopColor="#79c93c" />
            <stop offset="80%" stopColor="#19afea" />
            <stop offset="100%" stopColor="#b74df6" />
          </linearGradient>
        </defs>
      )}
      
      {/* Accent path - uses gradient when ALL, otherwise currentColor for theming */}
      <path
        d="m47.5 57.7c-24.8 31.2-45.1 57.5-45.3 58.5-0.2 1.7 0.8 1.8 13 1.5l13.2-0.2c50.1-63.6 65-82.1 65.4-82.2 0.4-0.1 15.3 18.5 33.2 41.2l32.5 41.5c20.4-0.4 26-0.9 26.2-1.5 0.2-0.6-20.1-26.6-45-58-24.9-31.4-45.9-57.1-46.7-57.3-0.9-0.1-19.1 21.9-46.5 56.5z"
        fill={showGradient ? `url(#${gradientId})` : "currentColor"}
      />
      {/* Complex path - always black/white based on theme */}
      <path
        fillRule="evenodd"
        d="m94 60.2c0.8 0.2 10.9 12 22.3 26.3 11.4 14.3 21.2 26.7 21.7 27.5 0.6 1 2.8 1.6 6.7 1.7 3.2 0.2 13 0.3 21.8 0.4 8.8 0 16.8 0.5 17.8 1 0.9 0.5 1.7 1.3 1.7 1.9 0 0.5-3.5 5.5-15.5 20.9l-5.3 0.1c-2.8 0-5.2 0.3-5.2 0.7 0 0.5 5.9 8.2 13 17.3 7.2 9.1 12.9 17.2 12.8 18-0.3 1.2-2.6 1.5-26.3 1.5l-12.7-16c-7-8.8-13.6-17.1-16.3-20.7h-73l-29.5 37.2h-13c-12.8 0-13 0-13-2.3 0.1-1.3 5.2-8.6 13-18.2 7.1-8.8 12.9-16.3 13-16.8 0-0.4-2.8-0.7-12.5-0.8l-7.8-9.9c-4.2-5.5-7.7-10.5-7.7-11 0-0.6 0.8-1.4 1.7-1.9 1-0.5 9-1 17.8-1.1 8.8 0 18.7-0.2 22-0.4 3.3-0.2 6.3-0.4 6.7-0.5 0.5 0 10.6-12.5 22.5-27.6 13.7-17.4 22.3-27.4 23.3-27.3zm-16 54.8c0 0.3 6.9 0.5 15.4 0.5 8.5 0 15.6-0.2 15.9-0.5 0.3-0.3-2.9-4.8-7-10-4.2-5.2-7.9-9.6-8.3-9.8-0.4-0.1-4.1 4.1-8.3 9.5-4.2 5.4-7.7 10-7.7 10.3z"
        className="fill-black dark:fill-white"
      />
    </svg>
  );
}

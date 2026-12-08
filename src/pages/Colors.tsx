/**
 * /colors — Admin page for customizing category colors.
 * Each category has a color picker; "Save & Apply" persists to localStorage
 * and updates CSS custom properties so the palette takes effect site-wide.
 */
import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CATEGORIES, CATEGORY_ORDER } from "@/config/categories";
import { ListingCategory } from "@/types/listing";
import { toast } from "@/hooks/use-toast";
import { Link } from "react-router-dom";
import { ArrowLeft, Palette, RotateCcw } from "lucide-react";

/** localStorage key for persisted overrides */
const STORAGE_KEY = "agora-color-overrides";

/** Extract hex from an iconColor like "text-[#ed0c0c]" */
function extractHex(iconColor: string): string {
  const match = iconColor.match(/#[0-9a-fA-F]{6}/);
  return match ? match[0] : "#888888";
}

/** Default hex values derived from config */
const DEFAULT_COLORS: Record<string, string> = {};
for (const cat of CATEGORY_ORDER) {
  DEFAULT_COLORS[cat] = extractHex(CATEGORIES[cat].iconColor);
}

/** Read saved overrides from localStorage */
function loadOverrides(): Record<string, string> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

/** Apply color overrides as CSS custom properties on :root */
export function applyColorOverrides() {
  const overrides = loadOverrides();
  const root = document.documentElement;
  for (const cat of CATEGORY_ORDER) {
    const hex = overrides[cat] || DEFAULT_COLORS[cat];
    root.style.setProperty(`--cat-${cat}`, hex);
  }
}

export default function Colors() {
  const [colors, setColors] = useState<Record<string, string>>(() => {
    const overrides = loadOverrides();
    const merged: Record<string, string> = {};
    for (const cat of CATEGORY_ORDER) {
      merged[cat] = overrides[cat] || DEFAULT_COLORS[cat];
    }
    return merged;
  });

  // Apply on mount so preview reflects current state
  useEffect(() => {
    applyColorOverrides();
  }, []);

  const handleChange = (cat: string, hex: string) => {
    setColors((prev) => ({ ...prev, [cat]: hex }));
  };

  const handleSave = () => {
    // Only save overrides that differ from defaults
    const overrides: Record<string, string> = {};
    for (const cat of CATEGORY_ORDER) {
      if (colors[cat] !== DEFAULT_COLORS[cat]) {
        overrides[cat] = colors[cat];
      }
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(overrides));

    // Apply immediately
    const root = document.documentElement;
    for (const cat of CATEGORY_ORDER) {
      root.style.setProperty(`--cat-${cat}`, colors[cat]);
    }

    toast({ title: "Colors saved", description: "Your palette has been applied." });
  };

  const handleReset = () => {
    setColors({ ...DEFAULT_COLORS });
    localStorage.removeItem(STORAGE_KEY);
    const root = document.documentElement;
    for (const cat of CATEGORY_ORDER) {
      root.style.setProperty(`--cat-${cat}`, DEFAULT_COLORS[cat]);
    }
    toast({ title: "Colors reset", description: "Defaults restored." });
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Header */}
      <header className="border-b border-border bg-card">
        <div className="container mx-auto px-4 py-4 flex items-center gap-4">
          <Button asChild variant="ghost" size="icon" aria-label="Back to marketplace">
            <Link to="/"><ArrowLeft className="h-5 w-5" /></Link>
          </Button>
          <Palette className="h-6 w-6 text-primary" />
          <h1 className="text-xl font-bold">Color Palette Editor</h1>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8 max-w-2xl space-y-8">
        <p className="text-muted-foreground text-sm">
          Customize category accent colors. Changes apply to backgrounds, icons, buttons, and card shadows across the site.
        </p>

        {/* Color pickers */}
        <div className="grid gap-4">
          {CATEGORY_ORDER.map((cat) => {
            const config = CATEGORIES[cat];
            const hex = colors[cat];
            return (
              <div
                key={cat}
                className="flex items-center gap-4 p-4 rounded-lg border border-border bg-card"
              >
                {/* Color swatch + picker */}
                <label className="relative flex-shrink-0 cursor-pointer">
                  <div
                    className="h-10 w-10 rounded-md border border-border"
                    style={{ backgroundColor: hex }}
                  />
                  <input
                    type="color"
                    value={hex}
                    onChange={(e) => handleChange(cat, e.target.value)}
                    className="absolute inset-0 opacity-0 cursor-pointer"
                  />
                </label>

                {/* Label */}
                <div className="flex-1">
                  <Label className="font-medium text-sm">
                    {(() => { const Icon = config.icon; return <Icon className="inline h-4 w-4 mr-1.5" style={{ color: hex }} />; })()}
                    {config.label}
                  </Label>
                </div>

                {/* Hex input */}
                <Input
                  value={hex}
                  onChange={(e) => handleChange(cat, e.target.value)}
                  className="w-28 font-mono text-sm"
                  maxLength={7}
                />

                {/* Preview chips */}
                <div className="hidden sm:flex gap-1">
                  <span className="text-xs px-2 py-1 rounded" style={{ backgroundColor: hex, color: "#fff" }}>
                    Active
                  </span>
                  <span className="text-xs px-2 py-1 rounded" style={{ backgroundColor: hex + "20", color: hex }}>
                    Tag
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Actions */}
        <div className="flex gap-3 sticky bottom-4">
          <Button onClick={handleSave} className="flex-1">
            Save & Apply
          </Button>
          <Button onClick={handleReset} variant="outline">
            <RotateCcw className="h-4 w-4 mr-1" />
            Reset
          </Button>
        </div>
      </main>
    </div>
  );
}

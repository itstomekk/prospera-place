import { ShoppingBag, Wrench, CalendarDays, Briefcase, Megaphone, MessageSquare, LayoutGrid } from "lucide-react";
import { ListingCategory } from "@/types/listing";

export interface CategoryConfig {
  label: string;
  icon: React.ElementType;
  bgColor: string;
  textColor: string;
  iconColor: string;
  activeBg: string;
  sortActive: string;
  tagColor: string;
  shadowColor: string; // RGB values for shadow, e.g., "239,68,68"
  formColors: { bg: string; border: string; text: string };
  // Centralized color tokens
  pageBg: string;           // Page background color (hex)
  modalBackdrop: string;    // Modal backdrop rgba
  thumbColor: string;       // Tailwind text class for thumb icon
  cardShadow: string;       // Tailwind shadow class for card hover
  dotColor: string;         // Tailwind bg class for activity dot
  hoverText: string;        // Tailwind hover:text class
  activeText: string;       // Tailwind text class when active
  footerGradient: string;   // CSS gradient for footer text
  borderColor: string;      // Tailwind border class for card hover border
}

export const CATEGORY_ORDER: (ListingCategory | "all")[] = [
  "all",
  "goods",
  "services",
  "jobs",
  "events",
  "announcements",
  "forum",
];

export const CATEGORIES: Record<ListingCategory | "all", CategoryConfig> = {
  all: {
    label: "ALL",
    icon: LayoutGrid,
    bgColor: "bg-gray-100",
    textColor: "text-gray-700",
    iconColor: "text-gray-600",
    activeBg: "bg-gray-800 text-white",
    sortActive: "bg-gray-800 text-white border-gray-800 hover:bg-gray-700 hover:text-white",
    tagColor: "bg-accent text-accent-foreground",
    shadowColor: "128,128,128",
    formColors: { bg: "bg-accent/30", border: "", text: "" },
    pageBg: "#faf8f4",
    modalBackdrop: "rgba(0, 0, 0, 0.75)",
    thumbColor: "text-muted-foreground",
    cardShadow: "",
    dotColor: "bg-primary",
    hoverText: "hover:text-primary",
    activeText: "text-primary",
    footerGradient: "linear-gradient(90deg, hsl(161, 93%, 30%), hsl(158, 64%, 51%))",
    borderColor: "border-foreground/30",
  },
  goods: {
    label: "Goods",
    icon: ShoppingBag,
    bgColor: "bg-red-100",
    textColor: "text-red-700",
    iconColor: "text-[#ed0c0c]",
    activeBg: "bg-[#ed0c0c] text-white",
    sortActive: "bg-[#ed0c0c] text-white border-[#ed0c0c] hover:bg-[#d40b0b] hover:text-white",
    tagColor: "bg-red-100 text-red-700",
    shadowColor: "237,12,12",
    formColors: { bg: "bg-red-50", border: "border-red-300 hover:border-red-400", text: "text-red-700" },
    pageBg: "#f8d9d6",
    modalBackdrop: "rgba(127, 29, 29, 0.75)",
    thumbColor: "text-[#ed0c0c]",
    cardShadow: "shadow-[2px_3px_0px_0px_rgba(237,12,12,0.7)]",
    dotColor: "bg-[#ed0c0c]",
    hoverText: "hover:text-[#ed0c0c]",
    activeText: "text-[#ed0c0c]",
    footerGradient: "linear-gradient(90deg, #ed0c0c, #f54040)",
    borderColor: "border-[rgba(237,12,12,0.7)]",
  },
  services: {
    label: "Services",
    icon: Wrench,
    bgColor: "bg-orange-100",
    textColor: "text-orange-700",
    iconColor: "text-[#eb940c]",
    activeBg: "bg-[#eb940c] text-white",
    sortActive: "bg-[#eb940c] text-white border-[#eb940c] hover:bg-[#d4850b] hover:text-white",
    tagColor: "bg-orange-100 text-orange-700",
    shadowColor: "235,148,12",
    formColors: { bg: "bg-orange-50", border: "border-orange-300 hover:border-orange-400", text: "text-orange-700" },
    pageBg: "#f8ebd6",
    modalBackdrop: "rgba(124, 45, 18, 0.75)",
    thumbColor: "text-[#eb940c]",
    cardShadow: "shadow-[2px_3px_0px_0px_rgba(235,148,12,0.7)]",
    dotColor: "bg-[#eb940c]",
    hoverText: "hover:text-[#eb940c]",
    activeText: "text-[#eb940c]",
    footerGradient: "linear-gradient(90deg, #eb940c, #f5ab3a)",
    borderColor: "border-[rgba(235,148,12,0.7)]",
  },
  events: {
    label: "Events",
    icon: CalendarDays,
    bgColor: "bg-green-100",
    textColor: "text-green-700",
    iconColor: "text-[#79c93c]",
    activeBg: "bg-[#79c93c] text-white",
    sortActive: "bg-[#79c93c] text-white border-[#79c93c] hover:bg-[#6ab535] hover:text-white",
    tagColor: "bg-green-100 text-green-700",
    shadowColor: "121,201,60",
    formColors: { bg: "bg-green-50", border: "border-green-300 hover:border-green-400", text: "text-green-700" },
    pageBg: "#e9f2dc",
    modalBackdrop: "rgba(20, 83, 45, 0.75)",
    thumbColor: "text-[#79c93c]",
    cardShadow: "shadow-[2px_3px_0px_0px_rgba(121,201,60,0.7)]",
    dotColor: "bg-[#79c93c]",
    hoverText: "hover:text-[#79c93c]",
    activeText: "text-[#79c93c]",
    footerGradient: "linear-gradient(90deg, #79c93c, #93d65e)",
    borderColor: "border-[rgba(121,201,60,0.7)]",
  },
  jobs: {
    label: "Jobs",
    icon: Briefcase,
    bgColor: "bg-yellow-100",
    textColor: "text-yellow-700",
    iconColor: "text-[#c8cb0b]",
    activeBg: "bg-[#c8cb0b] text-white",
    sortActive: "bg-[#c8cb0b] text-white border-[#c8cb0b] hover:bg-[#b0b30a] hover:text-white",
    tagColor: "bg-yellow-100 text-yellow-700",
    shadowColor: "233,237,12",
    formColors: { bg: "bg-yellow-50", border: "border-yellow-300 hover:border-yellow-400", text: "text-yellow-700" },
    pageBg: "#f3f2d6",
    modalBackdrop: "rgba(113, 63, 18, 0.75)",
    thumbColor: "text-[#c8cb0b]",
    cardShadow: "shadow-[2px_3px_0px_0px_rgba(233,237,12,0.7)]",
    dotColor: "bg-[#c8cb0b]",
    hoverText: "hover:text-[#c8cb0b]",
    activeText: "text-[#c8cb0b]",
    footerGradient: "linear-gradient(90deg, #c8cb0b, #e9ed0c)",
    borderColor: "border-[rgba(233,237,12,0.7)]",
  },
  announcements: {
    label: "Announcements",
    icon: Megaphone,
    bgColor: "bg-sky-100",
    textColor: "text-sky-700",
    iconColor: "text-[#19afea]",
    activeBg: "bg-[#19afea] text-white",
    sortActive: "bg-[#19afea] text-white border-[#19afea] hover:bg-[#149dd3] hover:text-white",
    tagColor: "bg-sky-100 text-sky-700",
    shadowColor: "25,175,234",
    formColors: { bg: "bg-sky-50", border: "border-sky-300 hover:border-sky-400", text: "text-sky-700" },
    pageBg: "#dceff3",
    modalBackdrop: "rgba(12, 74, 110, 0.75)",
    thumbColor: "text-[#19afea]",
    cardShadow: "shadow-[2px_3px_0px_0px_rgba(25,175,234,0.7)]",
    dotColor: "bg-[#19afea]",
    hoverText: "hover:text-[#19afea]",
    activeText: "text-[#19afea]",
    footerGradient: "linear-gradient(90deg, #19afea, #4dc4f0)",
    borderColor: "border-[rgba(25,175,234,0.7)]",
  },
  forum: {
    label: "Forum",
    icon: MessageSquare,
    bgColor: "bg-purple-100",
    textColor: "text-purple-700",
    iconColor: "text-[#b74df6]",
    activeBg: "bg-[#b74df6] text-white",
    sortActive: "bg-[#b74df6] text-white border-[#b74df6] hover:bg-[#a43de0] hover:text-white",
    tagColor: "bg-purple-100 text-purple-700",
    shadowColor: "183,77,246",
    formColors: { bg: "bg-purple-50", border: "border-purple-300 hover:border-purple-400", text: "text-purple-700" },
    pageBg: "#f1e2f4",
    modalBackdrop: "rgba(88, 28, 135, 0.75)",
    thumbColor: "text-[#b74df6]",
    cardShadow: "shadow-[2px_3px_0px_0px_rgba(183,77,246,0.7)]",
    dotColor: "bg-[#b74df6]",
    hoverText: "hover:text-[#b74df6]",
    activeText: "text-[#b74df6]",
    footerGradient: "linear-gradient(90deg, #b74df6, #cc7af8)",
    borderColor: "border-[rgba(183,77,246,0.7)]",
  },
};

// Helper to get button styles for Header based on icon color
export const getButtonStylesFromIconColor = (iconColorClass: string): { bg: string; hover: string; ghost: string } => {
  const colorMap: Record<string, { bg: string; hover: string; ghost: string }> = {
    "text-[#ed0c0c]": { bg: "bg-[#ed0c0c]", hover: "hover:bg-[#d40b0b]", ghost: "hover:text-[#ed0c0c]" },
    "text-[#eb940c]": { bg: "bg-[#eb940c]", hover: "hover:bg-[#d4850b]", ghost: "hover:text-[#eb940c]" },
    "text-[#e9ed0c]": { bg: "bg-[#c8cb0b]", hover: "hover:bg-[#b0b30a]", ghost: "hover:text-[#c8cb0b]" },
    "text-[#79c93c]": { bg: "bg-[#79c93c]", hover: "hover:bg-[#6ab535]", ghost: "hover:text-[#79c93c]" },
    "text-[#19afea]": { bg: "bg-[#19afea]", hover: "hover:bg-[#149dd3]", ghost: "hover:text-[#19afea]" },
    "text-[#b74df6]": { bg: "bg-[#b74df6]", hover: "hover:bg-[#a43de0]", ghost: "hover:text-[#b74df6]" },
    "text-gray-600": { bg: "bg-gray-700", hover: "hover:bg-gray-800", ghost: "hover:text-gray-700" },
    "text-primary": { bg: "bg-primary", hover: "hover:bg-primary/90", ghost: "hover:text-primary" },
  };
  return colorMap[iconColorClass] || colorMap["text-primary"];
};

/** Shared BTC rate and sats calculator */
export const BTC_USD_RATE = 90000;

export function calculateSats(usd: number): number {
  return Math.round((usd / BTC_USD_RATE) * 100_000_000);
}

/** Shared modal shadow style */
export const MODAL_SHADOW_STYLE: React.CSSProperties = {
  boxShadow: "12px 12px 0px 0px rgba(0, 0, 0, 0.5)",
};

/** Get page background color for a category filter */
export function getCategoryPageBg(category: ListingCategory | "all"): string {
  return CATEGORIES[category]?.pageBg || "#faf8f4";
}

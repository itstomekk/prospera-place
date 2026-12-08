import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Plus, Info } from "lucide-react";
import { ListingCategory } from "@/types/listing";
import { CATEGORIES, getButtonStylesFromIconColor } from "@/config/categories";
import logoImg from "@/assets/logo.png";

interface HeaderProps {
  categoryFilter?: ListingCategory | "all";
  iconColorClass?: string;
  activeCategory?: ListingCategory;
  onQuickPost?: () => void;
}

export function Header({ categoryFilter, iconColorClass, activeCategory, onQuickPost }: HeaderProps) {
  const derivedIconColor = activeCategory 
    ? CATEGORIES[activeCategory].iconColor
    : (iconColorClass || "text-primary");
  
  const buttonStyles = getButtonStylesFromIconColor(derivedIconColor);

  return (
    <>
      <header className="border-b border-border bg-card">
        <div className="container mx-auto px-4 py-3">
          <div className="flex flex-col items-center gap-2">
            <Link to="/" className="flex flex-col items-center gap-2">
              <img src={logoImg} alt=".Place logo" className="h-14 w-auto" />
              <div className="flex flex-col items-center">
                <span className="text-2xl font-bold text-foreground">
                  .Place
                </span>
                <span className="text-sm text-muted-foreground hidden sm:block">
                  Goods, services, events, jobs &amp; forum in Próspera
                </span>
              </div>
            </Link>
            <nav className="hidden sm:flex items-center gap-2">
              <Button asChild variant="ghost" size="sm" className={`transition-colors ${buttonStyles.ghost}`}>
                <Link to="/about">
                  <Info className="mr-1 h-4 w-4" />
                  About
                </Link>
              </Button>
              <Button
                size="sm"
                className={`${buttonStyles.bg} text-white ${buttonStyles.hover} transition-colors`}
                onClick={onQuickPost}
              >
                <Plus className="mr-1 h-4 w-4" />
                Note
              </Button>
            </nav>
          </div>
        </div>
      </header>
      
      <div className="sm:hidden fixed bottom-6 right-6 z-50">
        <button
          onClick={onQuickPost}
          aria-label="Create new note"
          className={`h-14 w-14 rounded-full ${buttonStyles.bg} text-white shadow-lg flex items-center justify-center ${buttonStyles.hover} transition-colors`}
        >
          <Plus className="h-6 w-6" />
        </button>
      </div>
    </>
  );
}

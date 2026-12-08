import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { AuthProvider } from "@/contexts/AuthContext";
import GoatCounter from "@/components/GoatCounter";

import Index from "./pages/Index";
import Submit from "./pages/Submit";
import Admin from "./pages/Admin";
import About from "./pages/About";
import Colors from "./pages/Colors";
import BulkSubmit from "./pages/BulkSubmit";
import NotFound from "./pages/NotFound";
import TV from "./pages/TV";
import TVMulti from "./pages/TVMulti";
import Profile from "./pages/Profile";
import Privacy from "./pages/Privacy";
import DesignGallery from "./pages/DesignGallery";
import DesignNoir from "./pages/DesignNoir";
import DesignGlasshouse from "./pages/DesignGlasshouse";
const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <GoatCounter />
          <ErrorBoundary>
          <Routes>
              <Route path="/" element={<Index />} />
              <Route path="/listing/:id" element={<Index />} />
              <Route path="/submit" element={<Submit />} />
              <Route path="/bulksubmit" element={<BulkSubmit />} />
              <Route path="/about" element={<About />} />
              <Route path="/privacy" element={<Privacy />} />
              <Route path="/colors" element={<Colors />} />
              <Route path="/admin" element={<Admin />} />
              <Route path="/manage" element={<Admin />} />
              <Route path="/profile" element={<Profile />} />
              <Route path="/tv" element={<TV />} />
              <Route path="/tvmulti" element={<TVMulti />} />
              <Route path="/design" element={<DesignGallery />} />
              <Route path="/design/noir-board" element={<DesignNoir />} />
              <Route path="/design/noir-paper" element={<DesignNoir />} />
              <Route path="/design/noir-directory" element={<DesignNoir />} />
              <Route path="/design/glasshouse-landing" element={<DesignGlasshouse />} />
              <Route path="/design/glasshouse-browse" element={<DesignGlasshouse />} />

              <Route path="*" element={<NotFound />} />
            </Routes>
          </ErrorBoundary>
        </BrowserRouter>
      </TooltipProvider>
    </AuthProvider>
  </QueryClientProvider>
);

export default App;

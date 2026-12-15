"use client";

import { Button } from "@/components/ui/button";
import { Menu, X, Palette } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Option from "./Option";
import { toast } from "sonner";

interface NavButtonsProps {
  onNavigate: (path: string) => void;
}

function NavButtons({ onNavigate }: NavButtonsProps) {
  return (
    <>
      <Button
        variant="outline"
        className="border-gray-700 text-black cursor-pointer hover:bg-gray-200"
        onClick={() => onNavigate("login")}
      >
        Sign In
      </Button>
      <Button
        className="bg-white text-black cursor-pointer hover:bg-gray-200"
        onClick={() => onNavigate("signup")}
      >
        Get Started
      </Button>
    </>
  );
}

interface SignoutButtonProps {
  onSignout: () => void;
}

function SignoutButton({ onSignout }: SignoutButtonProps) {
  return (
    <div>
      <Button
        variant="outline"
        className="border-gray-700 text-black cursor-pointer hover:bg-gray-200"
        onClick={onSignout}
      >
        Signout
      </Button>
    </div>
  );
}

const Header = () => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [hasToken, setHasToken] = useState(false);

  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    const token = localStorage.getItem("token");
    setHasToken(Boolean(token));
  }, [pathname]);

  const handleNavigate = (path: string) => {
    setIsMenuOpen(false);
    const cleanPath = path.replace(/^\/+/, "");
    router.push(cleanPath ? `/${cleanPath}` : "/");
  };

  const handleSignout = () => {
    setIsMenuOpen(false);
    setHasToken(false);
    localStorage.removeItem("token");
    toast.success("Logged out successfully");
    router.push("/");
  };

  const shouldShowOption = pathname
    ? !pathname.includes("/login") && !pathname.includes("/signup")
    : true;

  return (
    <header className="fixed top-0 w-full bg-black/90 backdrop-blur-md z-50 border-b border-gray-800">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center py-4">
          <button
            type="button"
            onClick={() => handleNavigate("")}
            className="flex items-center cursor-pointer space-x-2"
          >
            <div className="w-8 h-8 bg-white rounded-lg flex items-center justify-center">
              <Palette className="w-5 h-5 text-black" />
            </div>
            <span className="text-xl font-bold text-white">CanvasDraw</span>
          </button>

          <nav className="hidden md:flex items-center space-x-6">
            {shouldShowOption && <Option />}
            {hasToken ? (
              <SignoutButton onSignout={handleSignout} />
            ) : (
              <NavButtons onNavigate={handleNavigate} />
            )}
          </nav>

          <button
            type="button"
            aria-label="Toggle menu"
            className="md:hidden cursor-pointer text-white"
            onClick={() => setIsMenuOpen((prev) => !prev)}
          >
            {isMenuOpen ? (
              <X className="w-6 h-6" />
            ) : (
              <Menu className="w-6 h-6" />
            )}
          </button>
        </div>

        {isMenuOpen && (
          <div className="md:hidden pb-4">
            <nav className="flex flex-col space-y-4">
              {shouldShowOption && <Option />}
              <div className="flex flex-col space-y-2 pt-4">
                {hasToken ? (
                  <SignoutButton onSignout={handleSignout} />
                ) : (
                  <NavButtons onNavigate={handleNavigate} />
                )}
              </div>
            </nav>
          </div>
        )}
      </div>
    </header>
  );
};

export default Header;

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Logo from "./Logo";
import { Container } from "@/components/ds";

// Sticky header that gains a hairline and soft blur once the page scrolls.
export default function SiteHeader() {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header className={`sticky top-0 z-40 transition-[background-color,box-shadow,border-color] duration-300 ${
      scrolled ? "border-b border-gray-200/70 bg-surface/80 backdrop-blur-md" : "border-b border-transparent bg-surface"
    }`}>
      <Container className="flex h-16 items-center justify-between">
        <Logo />
        <nav className="flex items-center gap-2 sm:gap-4">
          <Link href="/login" className="rounded-lg px-3 py-2 text-sm font-medium text-gray-600 transition-colors hover:text-gray-900">
            Sign in
          </Link>
          <Link
            href="/signup"
            className="hidden rounded-lg bg-gray-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-gray-800 dark:bg-blue-600 dark:hover:bg-blue-500 sm:inline-flex"
          >
            Create your institution
          </Link>
        </nav>
      </Container>
    </header>
  );
}

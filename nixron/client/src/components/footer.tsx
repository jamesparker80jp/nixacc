import { Link } from "wouter";
import logoPng from "@assets/nixron-logo.png";

export default function Footer() {
  return (
    <footer className="border-t border-border/50 bg-gradient-to-b from-muted/20 to-muted/40 mt-auto" data-testid="footer">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-12 md:gap-16 mb-12">
          <div>
            <img src={logoPng} alt="Nixron" className="h-8 w-auto mb-6 rounded-sm" width={120} height={28} loading="lazy" />
            <p className="text-sm text-muted-foreground max-w-xs leading-relaxed">
              Nixron is your go-to directory for discovering, comparing, and upvoting the best AI tools across every category.
            </p>
          </div>
          <div>
            <h3 className="font-semibold text-base mb-6 text-foreground">Quick Links</h3>
            <ul className="space-y-3 text-sm">
              <li><Link href="/" className="text-muted-foreground transition-colors hover:text-foreground duration-200" data-testid="link-footer-home">Home</Link></li>
              <li><Link href="/categories" className="text-muted-foreground transition-colors hover:text-foreground duration-200" data-testid="link-footer-categories">Categories</Link></li>
              <li><Link href="/privacy-policy" className="text-muted-foreground transition-colors hover:text-foreground duration-200" data-testid="link-footer-privacy">Privacy Policy</Link></li>
            </ul>
          </div>
          <div>
            <h3 className="font-semibold text-base mb-6 text-foreground">Categories</h3>
            <ul className="space-y-3 text-sm">
              <li><Link href="/category/productivity" className="text-muted-foreground transition-colors hover:text-foreground duration-200" data-testid="link-footer-productivity">Productivity</Link></li>
              <li><Link href="/category/generative-art" className="text-muted-foreground transition-colors hover:text-foreground duration-200" data-testid="link-footer-art">Generative Art</Link></li>
              <li><Link href="/category/marketing" className="text-muted-foreground transition-colors hover:text-foreground duration-200" data-testid="link-footer-marketing">Marketing</Link></li>
              <li><Link href="/category/chat" className="text-muted-foreground transition-colors hover:text-foreground duration-200" data-testid="link-footer-chat">Chat</Link></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-border/40 pt-8 text-center text-xs text-muted-foreground/70">
          &copy; {new Date().getFullYear()} Nixron. All rights reserved.
        </div>
      </div>
    </footer>
  );
}

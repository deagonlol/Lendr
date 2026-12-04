import { ScrollViewStyleReset, useServerDocumentContext } from 'expo-router/html';
import { type PropsWithChildren } from 'react';

import { Colors } from '@/constants/theme';

/**
 * The HTML around every web page (web only, runs in Node during export). Adds the home screen icon,
 * app name, and dark browser bars so "Add to Home Screen" on a phone looks like an app.
 * The icons and manifest live in public/.
 */
/**
 * - Dark behind the app, so no white shows around the edges or in the browser's top bar.
 * - The floating tab bar's frosted glass (app/(tabs)/_layout.web.tsx): React Native styles can't blur.
 * - Keyboard focus: a lime ring, only when you're using the keyboard (not on every click), instead of
 *   the browser's default blue outline.
 */
const globalCss = `
html, body { background-color: ${Colors.background}; }
:focus { outline: none; }
:focus-visible { outline: 2px solid ${Colors.accent}; outline-offset: 2px; }
#tab-glass { -webkit-backdrop-filter: blur(24px) saturate(160%); backdrop-filter: blur(24px) saturate(160%); }
@media (prefers-reduced-transparency: reduce) { #tab-glass { -webkit-backdrop-filter: none; backdrop-filter: none; background-color: ${Colors.backgroundCard} !important; } }
`;

/**
 * Saved to the home screen, iOS sizes the page as if the status bar still took space, leaving a black
 * strip under the tab bar about that tall. Stretch the page to the whole screen, but only when it
 * comes up short by about a status bar's height, so a keyboard or a future iOS fix changes nothing.
 */
const fitStandalone = `(function () {
  if (!navigator.standalone) return;
  function fit() {
    var portrait = innerHeight >= innerWidth;
    var full = portrait ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height);
    var short = full - innerHeight;
    document.documentElement.style.height = short > 0 && short <= 80 ? full + 'px' : '';
  }
  fit();
  addEventListener('orientationchange', function () { setTimeout(fit, 300); });
})();`;

export default function Root({ children }: PropsWithChildren) {
  const { headNodes, bodyNodes, htmlAttributes, bodyAttributes } = useServerDocumentContext();

  return (
    <html lang="en" {...htmlAttributes}>
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no, viewport-fit=cover" />

        <meta name="theme-color" content={Colors.background} />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-title" content="Lendr" />
        {/*
          From the home screen, iOS 26 draws the page under the clock whatever this says, so say so:
          "black-translucent" makes iOS report the top inset, and the header moves below the clock.
          (With "black" the inset reads 0 and the logo sat under the clock.) fitStandalone below
          fills the gap this used to leave at the bottom.
        */}
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <link rel="manifest" href="/manifest.webmanifest" />

        <ScrollViewStyleReset />
        <script dangerouslySetInnerHTML={{ __html: fitStandalone }} />
        <style dangerouslySetInnerHTML={{ __html: globalCss }} />
        {headNodes}
      </head>
      <body {...bodyAttributes}>
        {children}
        {bodyNodes}
      </body>
    </html>
  );
}

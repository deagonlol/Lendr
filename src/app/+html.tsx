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
 * - Keyboard focus: a lime ring, only when you're using the keyboard (not on every click), instead of
 *   the browser's default blue outline.
 */
const globalCss = `
html, body { background-color: ${Colors.background}; }
:focus { outline: none; }
:focus-visible { outline: 2px solid ${Colors.accent}; outline-offset: 2px; }
`;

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
          Solid black status bar from the home screen. "black-translucent" draws the page under the clock
          but iOS still sizes it as if the bar took space, leaving a gap at the bottom. viewport-fit=cover
          above still gives the tab bar padding for the home bar.
        */}
        <meta name="apple-mobile-web-app-status-bar-style" content="black" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <link rel="manifest" href="/manifest.webmanifest" />

        <ScrollViewStyleReset />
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

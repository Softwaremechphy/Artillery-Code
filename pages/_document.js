// pages/_document.js
import { Html, Head, Main, NextScript } from "next/document";

export default function Document() {
  return (
    <Html lang="en">
      <Head>
        {/* Load Leaflet CSS from public/leaflet/ */}
        <link rel="stylesheet" href="/leaflet/leaflet.css" />
        {/* Load Leaflet JavaScript from public/leaflet/ */}
        <script src="/leaflet/leaflet.js" defer></script>
        {/* Load SQL.js from public/sqljs/ */}
        <script src="/sqljs/sql-wasm.js" defer></script>
      </Head>
      <body>
        <Main />
        <NextScript />
      </body>
    </Html>
  );
}
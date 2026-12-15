const SOURCE = "https://raw.githubusercontent.com/K-21O2O9/Scoundrel/main/";
const MAX_HTML_BYTES = 2 * 1024 * 1024;

const FILES = new Map([
  ["/", { file: "Index.html", type: "text/html; charset=utf-8" }],
  ["/index.html", { file: "Index.html", type: "text/html; charset=utf-8" }],
  ["/Index.html", { file: "Index.html", type: "text/html; charset=utf-8" }],
  ["/Style.css", { file: "Style.css", type: "text/css; charset=utf-8" }],
  ["/Game.js", { file: "Game.js", type: "application/javascript; charset=utf-8" }],
  ["/False_Sympathy_(No_Mercy).mp3", { file: "False_Sympathy_(No_Mercy).mp3", type: "audio/mpeg" }]
]);

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  "Cache-Control": "no-store",
  "Content-Security-Policy": [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data:",
    "img-src 'self' data: blob:",
    "connect-src 'self'",
    "media-src 'self' data: blob:",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors https://k210209-studios.online https://www.k210209-studios.online"
  ].join("; ")
};

function secure(response, type) {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) headers.set(key, value);
  if (type) headers.set("Content-Type", type);
  headers.delete("X-Frame-Options");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (request.method !== "GET" && request.method !== "HEAD") {
      return secure(new Response("Method not allowed", { status: 405 }), "text/plain; charset=utf-8");
    }

    const entry = FILES.get(url.pathname);
    if (!entry) return secure(new Response("Not found", { status: 404 }), "text/plain; charset=utf-8");

    const upstreamUrl = new URL(entry.file, SOURCE);
    upstreamUrl.search = url.search;
    const headers = new Headers();
    const range = request.headers.get("range");
    if (range) headers.set("Range", range);

    let upstream;
    try {
      upstream = await fetch(upstreamUrl, {
        method: request.method,
        headers,
        redirect: "follow",
        signal: AbortSignal.timeout(12000)
      });
    } catch (error) {
      console.error("[Scoundrel] Source fetch failed:", error);
      return secure(new Response("Game temporarily unavailable", { status: 502 }), "text/plain; charset=utf-8");
    }

    if (!upstream.ok) {
      console.error("[Scoundrel] Source returned:", upstream.status, entry.file);
      return secure(new Response("Game source unavailable", { status: upstream.status }), "text/plain; charset=utf-8");
    }

    if (entry.type.startsWith("text/html")) {
      if (request.method === "HEAD") {
        return secure(new Response(null, { status: 200 }), entry.type);
      }
      const declared = Number(upstream.headers.get("content-length") || 0);
      if (declared > MAX_HTML_BYTES) {
        return secure(new Response("Game document too large", { status: 502 }), "text/plain; charset=utf-8");
      }
      const html = await upstream.text();
      if (html.length > MAX_HTML_BYTES || !/<head(?:\s[^>]*)?>/i.test(html)) {
        return secure(new Response("Invalid game document", { status: 502 }), "text/plain; charset=utf-8");
      }
      return secure(new Response(html, { status: 200 }), entry.type);
    }

    if (request.method === "HEAD") {
      return secure(new Response(null, { status: upstream.status }), entry.type);
    }
    return secure(new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: upstream.headers
    }), entry.type);
  }
};

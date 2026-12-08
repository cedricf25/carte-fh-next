import { NextResponse } from "next/server";
import { recordVisit } from "./src/services/visitLog.js";

// Deux rôles : protéger /admin par une authentification HTTP Basic (ADMIN_USER,
// ADMIN_PASS ; sans eux, /admin reste fermé) et journaliser les pages vues.

const ADMIN_USER = process.env.ADMIN_USER || "";
const ADMIN_PASS = process.env.ADMIN_PASS || "";

export default function proxy(req) {
    const { pathname } = req.nextUrl;

    if (pathname === "/admin" || pathname.startsWith("/admin/")) {
        return isAdmin(req.headers.get("authorization")) ? NextResponse.next() : unauthorized();
    }

    // Préchargements de next/link : la page n'est pas (encore) vue.
    const prefetch = req.headers.get("next-router-prefetch") || /prefetch/i.test(req.headers.get("sec-purpose") || req.headers.get("purpose") || "");
    if (req.method === "GET" && !prefetch) recordVisit(pathname, req.headers);

    return NextResponse.next();
}

function isAdmin(auth) {
    if (!ADMIN_USER || !ADMIN_PASS || !auth?.startsWith("Basic ")) return false;
    let decoded;
    try {
        decoded = atob(auth.slice(6));
    } catch {
        return false;
    }
    const sep = decoded.indexOf(":");
    if (sep < 0) return false;
    const userOk = safeEqual(decoded.slice(0, sep), ADMIN_USER);
    const passOk = safeEqual(decoded.slice(sep + 1), ADMIN_PASS);
    return userOk && passOk;
}

// Comparaison en temps constant : la durée ne trahit pas le nombre de caractères justes.
function safeEqual(a, b) {
    if (a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return diff === 0;
}

function unauthorized() {
    return new NextResponse("Authentification requise", {
        status: 401,
        headers: { "WWW-Authenticate": 'Basic realm="carte-fh-admin", charset="UTF-8"' },
    });
}

export const config = {
    // Pages seulement : ni API, ni fichiers statiques, ni flux RSS (relevé par les lecteurs de flux).
    matcher: ["/((?!api/|_next/|flux|.*\\..*).*)"],
};

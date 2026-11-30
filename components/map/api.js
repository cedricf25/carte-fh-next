"use client";

import { useEffect, useRef, useState } from "react";

export async function getJson(url, signal) {
    const r = await fetch(url, { signal });
    if (!r.ok) throw new Error(`${url} : ${r.status}`);
    return r.json();
}

/**
 * JSON d'une URL (null = rien à charger). Une réponse arrivée après un changement
 * d'URL est ignorée. Renvoie { data, error, loading } ; data garde la dernière
 * réponse pendant le chargement de la suivante (et après une erreur) si keep vaut
 * true. Avec cacheSize, les dernières réponses sont gardées : revenir sur une URL
 * récente ne redemande rien.
 */
export function useJson(url, { keep = false, cacheSize = 0 } = {}) {
    const cache = useRef(new Map());
    const [state, setState] = useState({ url: null, data: null, error: false });
    useEffect(() => {
        if (!url) return;
        if (cache.current.has(url)) {
            setState({ url, data: cache.current.get(url), error: false });
            return;
        }
        const ctrl = new AbortController();
        getJson(url, ctrl.signal)
            .then((data) => {
                if (cacheSize > 0) {
                    cache.current.set(url, data);
                    if (cache.current.size > cacheSize) cache.current.delete(cache.current.keys().next().value);
                }
                setState({ url, data, error: false });
            })
            .catch((err) => {
                if (err.name !== "AbortError") setState((s) => ({ url, data: keep ? s.data : null, error: true }));
            });
        return () => ctrl.abort();
    }, [url, keep, cacheSize]);
    if (!url) return { data: null, error: false, loading: false };
    const fresh = state.url === url;
    return { data: fresh || keep ? state.data : null, error: fresh && state.error, loading: !fresh };
}

// Fiches de supports sans antennes (sites mobiles des extrémités d'une liaison), par mois.
const supportCache = new Map();
export function supportSummary(noSup, date) {
    const key = `${date}:${noSup}`;
    if (!supportCache.has(key)) {
        supportCache.set(
            key,
            getJson(`/api/supports?no_sup=${encodeURIComponent(noSup)}&liste_ant=0&date=${date}`)
                .then((d) => (d.no_sup == noSup ? d : null))
                .catch(() => {
                    supportCache.delete(key);
                    return null;
                }),
        );
    }
    return supportCache.get(key);
}

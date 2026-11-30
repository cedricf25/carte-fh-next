"use client";

import { useEffect, useState } from "react";

export async function getJson(url, signal) {
    const r = await fetch(url, { signal });
    if (!r.ok) throw new Error(`${url} : ${r.status}`);
    return r.json();
}

/**
 * JSON d'une URL (null = rien à charger). Une réponse arrivée après un changement
 * d'URL est ignorée. Renvoie { data, error, loading } ; data garde la dernière
 * réponse pendant le chargement de la suivante si keep vaut true.
 */
export function useJson(url, { keep = false } = {}) {
    const [state, setState] = useState({ url: null, data: null, error: false });
    useEffect(() => {
        if (!url) return;
        const ctrl = new AbortController();
        getJson(url, ctrl.signal)
            .then((data) => setState({ url, data, error: false }))
            .catch((err) => {
                if (err.name !== "AbortError") setState({ url, data: null, error: true });
            });
        return () => ctrl.abort();
    }, [url]);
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

export const formatNumber = (n, decimals = 0) => Number(n).toLocaleString("fr-FR", { maximumFractionDigits: decimals });

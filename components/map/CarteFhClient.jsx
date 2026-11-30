"use client";

import { useEffect, useState } from "react";

// Scripts de l'interface d'origine, dans leur ordre de chargement : ce sont des
// scripts classiques qui partagent des variables globales (L, map, ajax…).
const LEGACY_SCRIPTS = [
    "leaflet.js",
    "oms_cm.js",
    "leaflet-measure.min.js",
    "leaflet.rrose-src.mod.js",
    "leaflet-geosearch.js",
    "d3.min.js",
    "leaflet.elevation-0.0.4.mod.js",
    "ope_zones.js",
    "le_script.js",
    "fh_mobile.js",
    "fh_reseau.js",
    "fh_fresnel.js",
    "fh_nouveautes.js",
];

function loadScript(src) {
    return new Promise((resolve, reject) => {
        const el = document.createElement("script");
        el.src = src;
        el.async = false;
        el.onload = resolve;
        el.onerror = () => reject(new Error(`Échec du chargement de ${src}`));
        document.body.appendChild(el);
    });
}

export function CarteFhClient({ markup, config, init }) {
    // Le balisage est figé au premier rendu : les scripts le modifient ensuite
    // (listes d'opérateurs, fiches), et un nouveau rendu serveur (rafraîchissement,
    // Fast Refresh) l'écraserait sinon en plein usage.
    const [html] = useState(markup);
    useEffect(() => {
        // Les scripts posent des globales et des écouteurs sur la carte : ils ne se
        // chargent qu'une fois par page, même quand React rejoue l'effet en dev.
        if (window.__carteFhLoaded) return;
        window.__carteFhLoaded = true;
        window.CARTE_FH = config;

        // Crédits à la première visite seulement : ensuite, le bouton ⓘ les rouvre.
        try {
            if (localStorage.getItem("carteFh.creditsSeen")) document.getElementById("credits").style.display = "none";
            else localStorage.setItem("carteFh.creditsSeen", "1");
        } catch {
            // Stockage indisponible (navigation privée stricte) : crédits affichés comme à l'origine.
        }

        // Sur téléphone, le panneau (tiroir en bas d'écran) démarre replié sur son en-tête.
        if (window.matchMedia("(max-width: 767px)").matches) {
            document.getElementById("controle_left").classList.add("replie");
        }

        const onKeyDown = (e) => window.touche_clavier?.(e);
        document.addEventListener("keydown", onKeyDown);

        (async () => {
            for (const name of LEGACY_SCRIPTS) await loadScript(`/legacy/${name}`);
            if (init.date) window.change_date(0, init.date);
            // Une vue partagée remplace le cadrage sur la zone.
            const fit = !init.view;
            if (init.opInit) window.build_interface(fit, init.zone, init.opInit);
            else window.build_interface(fit, init.zone);
            if (init.view) window.map.setView(init.view.slice(0, 2), init.view[2]);
            if (init.noSupInit) window.recherche_sup(init.noSupInit);

            // Sur téléphone, le tiroir se replie dès que la carte bouge (choix de zone,
            // recherche, déplacement) : il cacherait sinon ce qu'on vient de demander.
            const phone = window.matchMedia("(max-width: 767px)");
            window.map.on("movestart", () => {
                if (phone.matches) document.getElementById("controle_left").classList.add("replie");
            });
        })().catch((err) => console.error(err));
    }, [config, init]);

    return <div id="carte_fh_root" className="h-full" dangerouslySetInnerHTML={{ __html: html }} />;
}

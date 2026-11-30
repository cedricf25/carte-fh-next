import { STAT } from "./fhPairing.js";
import { mobileSitesDetail } from "./mobileSites.js";

// Portage de `supports.php` : fiche d'un support et de ses antennes FH, au format
// attendu par l'interface d'origine (antenne = tableau positionnel).
export function supportDetail(snapshot, supId, { ops, bandCode, status, withAntennas }) {
    const s = snapshot.supports[supId];
    if (!s) return null;
    const refs = snapshot.refs;
    const detail = {
        no_sup: supId,
        coords: [s.lat, s.lon],
        adresse: s.adr,
        c_post: s.cp,
        commune: snapshot.communes[s.insee] || s.insee,
        prop: s.tpo,
        type: s.nat,
        nom_prop: refs.proprietaires[s.tpo] || "Inconnu",
        hauteur: s.h,
        url_photo_small: "",
        url_photo_det: "",
        url_cat_photo: "",
        date_found: snapshot.month,
        sites_mobiles: mobileSitesDetail(s.mob, refs.exploitants),
        antennes: [],
    };
    if (!withAntennas) return detail;
    for (const a of snapshot.antennasBySupport.get(supId) || []) {
        const stat = a.active ? STAT.ACTIVE : STAT.INACTIVE;
        if (ops && !ops.has(a.adm)) continue;
        if (status !== null && (stat & status & 12) === 0) continue;
        if (bandCode !== null && (a.bands & bandCode) === 0) continue;
        detail.antennes.push([a.id, supId, a.az, a.syst, a.adm, a.h, a.bands, stat, refs.typesAntenne[a.tae] || "", a.dim]);
    }
    return detail;
}

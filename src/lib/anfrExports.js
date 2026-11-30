// Exports ANFR publiés sur data.gouv.fr, un par mois depuis 2015, tous conservés
// dans le même jeu de données. Le nommage a changé de nombreuses fois :
//   20150602_DATA.zip + 20150602_Tables_de_reference.zip           (2015-2017)
//   Export_Etalab_Data_22122017.zip, 31052018_Export_Etalab_Ref.zip (2018)
//   20180831-export-etalab.zip                (données seules, sans tables de référence)
//   tables-supports-antennes-emetteurs-bandes-janvier-2020.zip      (2020-2024, par endroits)
//   20261031-export-etalab-data.zip + 20261031-export-etalab-ref.zip (depuis 2018)
// D'où une reconnaissance par motifs plutôt que par nom exact.

export const DATASET_API =
    "https://www.data.gouv.fr/api/1/datasets/donnees-sur-les-installations-radioelectriques-de-plus-de-5-watts-1/";

// Seules les archives de ce jeu de données sont téléchargées : le script ne suit
// pas une URL quelconque que renverrait l'API.
export const ALLOWED_PREFIX =
    "https://static.data.gouv.fr/resources/donnees-sur-les-installations-radioelectriques-de-plus-de-5-watts-1/";

const DAY = 24 * 3600 * 1000;
// Un export daté des tout premiers jours d'un mois décrit le mois précédent
// (20150602 → mai 2015), comme une publication début de mois.
const MONTH_SHIFT_DAYS = 10;

const iso = (t) => new Date(t).toISOString().slice(0, 10);

function validDate(y, m, d) {
    const t = Date.UTC(y, m - 1, d);
    const back = new Date(t);
    return y >= 2010 && y <= 2100 && back.getUTCMonth() === m - 1 && back.getUTCDate() === d ? t : null;
}

// Date de l'export lue dans le nom de fichier (AAAAMMJJ ou JJMMAAAA), sinon null.
function fileDate(name) {
    for (const [, digits] of name.matchAll(/(?:^|[^\d])(\d{8})(?=[^\d]|$)/g)) {
        const ymd = validDate(+digits.slice(0, 4), +digits.slice(4, 6), +digits.slice(6, 8));
        if (ymd !== null) return ymd;
        const dmy = validDate(+digits.slice(4, 8), +digits.slice(2, 4), +digits.slice(0, 2));
        if (dmy !== null) return dmy;
    }
    return null;
}

// Date de mise en ligne, dans le dossier de la ressource (`AAAAMMJJ-HHMMSS/`).
function uploadDate(url) {
    const m = /\/(\d{4})(\d{2})(\d{2})-\d{6}\/[^/]+$/.exec(url);
    return m ? validDate(+m[1], +m[2], +m[3]) : null;
}

/**
 * Nature d'une ressource : "data", "ref", ou null si ce n'est pas une archive d'export.
 * La taille tranche d'abord : les tables de référence pèsent quelques Ko, les données
 * des dizaines de Mo, et les noms mentent parfois (mars 2018 : les données sont
 * publiées sous le nom `…_Export_Etalab_Ref.zip`).
 */
export function resourceKind(url, title = "", filesize = null) {
    const name = decodeURIComponent(url.split("/").pop() || "");
    if (!/\.zip$/i.test(name)) return null;
    if (Number.isFinite(filesize) && filesize > 0) return filesize > 1_000_000 ? "data" : "ref";
    const text = `${name} ${title}`;
    if (/r[ée]f[ée]?rence|[-_]ref\b|_ref[_.]|-ref[-.]/i.test(text)) return "ref";
    if (/data|supports[\s_-]*antennes|export[-_]etalab/i.test(text)) return "data";
    return null;
}

/** Mois (AAAAMM) décrit par un export d'après sa date. */
export function exportMonth(time) {
    return iso(time - MONTH_SHIFT_DAYS * DAY).slice(0, 7).replace("-", "");
}

/**
 * Un export par mois, du plus récent au plus ancien :
 * { month, date, dataUrl, refUrl, refMonth }. Quand un mois a été publié deux fois,
 * la mise en ligne la plus récente l'emporte. Un mois sans tables de référence
 * reprend celles du mois le plus proche : elles ne portent que des libellés.
 */
export function listExports(resources) {
    const data = new Map();
    const refs = new Map();
    for (const r of resources || []) {
        const url = String(r.url || "");
        if (!url.startsWith(ALLOWED_PREFIX)) continue;
        const kind = resourceKind(url, r.title, r.filesize);
        if (!kind) continue;
        const uploaded = uploadDate(url) ?? (Date.parse(r.last_modified) || null);
        const exported = fileDate(decodeURIComponent(url.split("/").pop())) ?? uploaded;
        if (exported === null) continue;
        const month = exportMonth(exported);
        const target = kind === "data" ? data : refs;
        const prev = target.get(month);
        if (!prev || uploaded > prev.uploaded) target.set(month, { url, exported, uploaded });
    }
    const refMonths = [...refs.keys()].sort();
    const index = (m) => Number(m.slice(0, 4)) * 12 + Number(m.slice(4, 6));
    const gap = (a, b) => Math.abs(index(a) - index(b));
    const nearestRef = (month) =>
        refs.has(month) ? month : refMonths.reduce((best, m) => (best === null || gap(m, month) < gap(best, month) ? m : best), null);
    return [...data.entries()]
        .map(([month, d]) => {
            const refMonth = nearestRef(month);
            return { month, date: iso(d.exported), dataUrl: d.url, refUrl: refMonth ? refs.get(refMonth).url : null, refMonth };
        })
        .filter((e) => e.refUrl)
        .sort((a, b) => b.month.localeCompare(a.month));
}

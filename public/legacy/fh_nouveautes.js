// Ajout carte-fh.fr, chargé après le_script.js dont il utilise les globales (map, L,
// build_url_liens, liste_ope, tab_ope_ID, current_zone…) :
// - « Nouveautés du mois » : surimpression des liaisons ajoutées, démontées et
//   modifiées depuis le mois importé précédent (API /api/nouveautes) ;
// - lien vers le flux Atom (/flux) avec les exploitants et la zone choisis ;
// - historique des antennes dans la fiche support (API /api/historique).
// Points d'accroche dans le_script.js : ajax(), maj_url() et build_detail_2().

var fh_nouv = {
	url: null,
	req: 0,
	couche: L.layerGroup().addTo(map),
	hist_sup: null,
	hist_req: 0,
	hist_ouvert: false
};

// Au-dessus des liaisons (même z-index, déclaré après), sous les supports.
map.createPane("nouveautesPane").style.zIndex = 201;

if (/[?&]nouveautes=1(&|$)/.test(window.location.search)) {
	document.getElementById("check_nouveautes").checked = true;
}

var FH_NOUV_STYLES = {
	added: { color: "#1a9641", dashArray: null },
	removed: { color: "#d7191c", dashArray: "6,6" },
	modified: { color: "#f07c00", dashArray: null }
};

// Départements des zones d'outre-mer, pour le flux (?dep=).
var FH_NOUV_DEP_ZONES = {
	fr_971: "971", fr_972: "972", fr_973: "973", fr_974: "974", fr_975: "975", fr_976: "976",
	fr_9778: "977|978", fr_986: "986", fr_987: "987", fr_988: "988"
};

function fh_echapper(s) {
	return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
		return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
	});
}

function fh_mois_texte(m) {
	return m ? m.substr(4, 2) + "/" + m.substr(0, 4) : "";
}

// Exploitants cochés (tous les ADM_ID d'un groupe), ou null s'ils le sont tous.
function fh_exploitants_coches() {
	var z = liste_ope_zones[current_zone];
	var autres = document.getElementById("check_op_autres").checked;
	var ops = [];
	var tous = true;
	z.main.concat(z.other).forEach(function (id, k) {
		if (document.getElementById("check_op_" + id).checked && (k < z.main.length || autres)) {
			ops = ops.concat(liste_ope[id].no_expl);
		} else {
			tous = false;
		}
	});
	return tous ? null : ops;
}

function fh_maj_lien_flux() {
	var p = [];
	var ops = fh_exploitants_coches();
	if (ops && ops.length) { p.push("op=" + ops.join("|")); }
	if (FH_NOUV_DEP_ZONES[current_zone]) { p.push("dep=" + FH_NOUV_DEP_ZONES[current_zone]); }
	document.getElementById("lien_flux").href = "/flux" + (p.length ? "?" + p.join("&") : "");
}

function fh_nouveautes_bascule() {
	fh_nouv.url = null;
	ajax();
}

// Appelée par ajax() à chaque changement d'affichage (déplacement, date, filtres).
function fh_nouveautes_maj() {
	if (typeof current_zone == "undefined" || !current_zone) { return; }
	fh_maj_lien_flux();
	var resume = document.getElementById("nouveautes_resume");
	// Vert, rouge et orange sont aussi des couleurs d'exploitants (Autres, SFR,
	// Orange) : les liaisons ordinaires s'estompent pour ne pas s'y confondre.
	map.getContainer().classList.toggle("fh_nouveautes_actif", document.getElementById("check_nouveautes").checked);
	if (!document.getElementById("check_nouveautes").checked) {
		fh_nouv.couche.clearLayers();
		fh_nouv.url = null;
		resume.style.display = "none";
		return;
	}
	// Mêmes filtres et même emprise que les liaisons affichées.
	var url = build_url_liens().replace(base_url + "liens?", base_url + "nouveautes?");
	if (url == fh_nouv.url) { return; }
	fh_nouv.url = url;
	var req = ++fh_nouv.req;
	resume.style.display = "";
	resume.innerHTML = "Chargement…";
	var xhr = new XMLHttpRequest();
	xhr.onreadystatechange = function () {
		if (xhr.readyState != 4 || req != fh_nouv.req) { return; }
		if (xhr.status != 200) {
			resume.innerHTML = "Nouveautés indisponibles";
			fh_nouv.url = null;
			return;
		}
		fh_nouveautes_trace(JSON.parse(xhr.responseText));
	};
	xhr.open("GET", url, true);
	xhr.send(null);
}

function fh_nouveautes_trace(r) {
	var resume = document.getElementById("nouveautes_resume");
	fh_nouv.couche.clearLayers();
	if (!r.totals) {
		resume.innerHTML = "Pas de mois importé avant " + fh_mois_texte(r.month) + " : rien à comparer.";
		return;
	}
	r.liens.forEach(function (l) {
		var st = FH_NOUV_STYLES[l.kind];
		var poly = L.polyline(l.coords, {
			pane: "nouveautesPane",
			color: st.color,
			dashArray: st.dashArray,
			weight: 4,
			opacity: 0.9
		});
		poly.bindTooltip(l.texte.map(fh_echapper).join("<br>"), { sticky: true, className: "nouveautes_infobulle" });
		fh_nouv.couche.addLayer(poly);
	});
	var t = r.totals;
	resume.innerHTML =
		"<div>" + fh_mois_texte(r.month) + " comparé à " + fh_mois_texte(r.prev) + "</div>" +
		"<div class=\"nouveautes_legende\">" +
		"<span class=\"nv_added\">" + t.added + " ajoutée" + (t.added > 1 ? "s" : "") + "</span>" +
		"<span class=\"nv_removed\">" + t.removed + " démontée" + (t.removed > 1 ? "s" : "") + "</span>" +
		"<span class=\"nv_modified\">" + t.modified + " modifiée" + (t.modified > 1 ? "s" : "") + "</span>" +
		"</div>" +
		(r.limited ? "<div class=\"nouveautes_limite\">Trop de changements dans la vue : affichage partiel, zoomez.</div>" : "");
}

// Appelée par build_detail_2() à chaque affichage de la fiche support.
function fh_historique_support(no_sup) {
	no_sup = parseInt(no_sup);
	var div = document.getElementById("d_historique");
	if (no_sup == fh_nouv.hist_sup) { return; }
	fh_nouv.hist_sup = no_sup;
	var req = ++fh_nouv.hist_req;
	div.innerHTML = "";
	var xhr = new XMLHttpRequest();
	xhr.onreadystatechange = function () {
		if (xhr.readyState != 4 || req != fh_nouv.hist_req) { return; }
		if (xhr.status != 200) { fh_nouv.hist_sup = null; return; }
		fh_historique_affiche(JSON.parse(xhr.responseText));
	};
	xhr.open("GET", base_url + "historique?no_sup=" + no_sup, true);
	xhr.send(null);
}

function fh_historique_antenne(a, premier_import) {
	var groupe = liste_ope[tab_ope_ID[a.adm]];
	var couleur = groupe ? groupe.color : "#6A6A6A";
	var nom = groupe ? groupe.name : a.exploitant;
	var periode = a.presente
		? "vue depuis " + fh_mois_texte(a.premier_mois) + (a.premier_mois == premier_import ? " (premier export importé)" : "")
		: "vue de " + fh_mois_texte(a.premier_mois) + " à " + fh_mois_texte(a.dernier_mois);
	if (!a.sur_ce_support) { periode += ", déplacée vers un autre support"; }
	var chg = a.changements.map(function (c) {
		return "<li>" + fh_mois_texte(c.mois) + " : " + fh_echapper(c.texte) + "</li>";
	}).join("");
	return "<div class=\"h_ant" + (a.presente ? "" : " h_absente") + "\" style=\"border-left-color:" + couleur + "\">" +
		"<div><b style=\"color:" + couleur + "\">" + fh_echapper(nom) + "</b> " + fh_echapper(a.systeme) +
		", " + fh_echapper(a.az) + "°, " + fh_echapper(a.h) + " m</div>" +
		"<div class=\"h_periode\">" + periode + "</div>" +
		(chg ? "<ul>" + chg + "</ul>" : "") +
		"</div>";
}

function fh_historique_affiche(h) {
	var div = document.getElementById("d_historique");
	if (!h.antennes || h.antennes.length == 0) { div.innerHTML = ""; return; }
	var presentes = h.antennes.filter(function (a) { return a.presente; });
	var absentes = h.antennes.filter(function (a) { return !a.presente; });
	var nb_chg = h.antennes.reduce(function (n, a) { return n + a.changements.length; }, 0);
	var html = "<div class=\"d_titre\">Historique</div>" +
		"<div class=\"h_resume\">" + fh_echapper(h.texte_depuis) + " ; " +
		presentes.length + " antenne" + (presentes.length > 1 ? "s" : "") + " en " + fh_mois_texte(h.dernier_import) +
		(absentes.length ? ", " + absentes.length + " disparue" + (absentes.length > 1 ? "s" : "") : "") +
		", " + nb_chg + " changement" + (nb_chg > 1 ? "s" : "") + " daté" + (nb_chg > 1 ? "s" : "") + ".</div>" +
		"<details id=\"h_details\"" + (fh_nouv.hist_ouvert ? " open" : "") + "><summary>Détail par antenne</summary>" +
		presentes.map(function (a) { return fh_historique_antenne(a, h.premier_import); }).join("") +
		(absentes.length ? "<div class=\"h_sous_titre\">Antennes disparues</div>" +
			absentes.map(function (a) { return fh_historique_antenne(a, h.premier_import); }).join("") : "") +
		"</details>";
	div.innerHTML = html;
	div.className = "p_div";
	document.getElementById("h_details").addEventListener("toggle", function (e) {
		fh_nouv.hist_ouvert = e.target.open;
	});
}

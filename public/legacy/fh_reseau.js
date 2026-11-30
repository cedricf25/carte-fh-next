// Ajouts de carte-fh.fr, chargés après le_script.js : réseau connexe d'un exploitant,
// vis-à-vis probables des antennes sans vis-à-vis et export GeoJSON.
// Plutôt que de modifier le script d'origine, on enveloppe ici ses fonctions globales
// build_popup_link (bulle d'une liaison), build_detail_2 (fiche support) et
// change_date : le_script.js les appelle par leur nom, il appelle donc ces versions.

var fh_pane = map.createPane('reseauPane');
// Même plan que polylinesPane mais créé après : au-dessus des liaisons, sous les supports.
fh_pane.style.zIndex = 201;
var fh_reseau_layer = L.layerGroup().addTo(map);
var fh_hypo_layer = L.layerGroup().addTo(map);
var fh_reseau_req = 0;
var fh_vav = null; // { popup, antenne, candidats }

function fh_esc(s){
	return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){
		return {"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c];
	});
}
function fh_nombre(n, dec){
	return Number(n).toLocaleString("fr-FR", {maximumFractionDigits: dec || 0});
}
function fh_date(){
	var d = document.getElementById("date_select").innerHTML.split("/");
	return d[1] + d[0];
}
function fh_nom_ope(ope, defaut){
	return (typeof nom_exploit != "undefined" && nom_exploit[ope]) || defaut || String(ope);
}
function fh_couleur_ope(ope){
	var o = liste_ope[tab_ope_ID[ope]];
	return o && o.color && o.color.toUpperCase() != "#FFFFFF" ? o.color : "#7c3aed";
}
function fh_get(url, ok, erreur){
	fetch(url).then(function(r){
		if(!r.ok){throw new Error(r.status);}
		return r.json();
	}).then(ok).catch(erreur || function(e){console.error(e);});
}

/* ---------- Réseau connexe ---------- */

function fh_resume(html){
	var div = document.getElementById("fh_reseau_resume");
	if(!div){
		div = document.createElement("div");
		div.id = "fh_reseau_resume";
		document.getElementById("map_global").appendChild(div);
	}
	div.innerHTML = html;
	div.style.display = html ? "" : "none";
}

function efface_reseau(){
	fh_reseau_req++;
	fh_reseau_layer.clearLayers();
	fh_resume("");
}

// ops : identifiants d'exploitants ANFR (no_expl) ; vide = le plus présent sur le support.
function reseau_connexe(no_sup, ops){
	var req = ++fh_reseau_req;
	fh_reseau_layer.clearLayers();
	fh_resume("<b>Réseau connexe</b> · calcul…");
	var url = base_url + "reseau?no_sup=" + no_sup + "&op=" + (ops || []).join("|") + "&date=" + fh_date();
	fh_get(url, function(r){
		if(req == fh_reseau_req){fh_affiche_reseau(r);}
	}, function(){
		if(req == fh_reseau_req){fh_resume("<b>Réseau connexe</b> · erreur <button type='button' class='fh_bouton' onclick='efface_reseau()'>Effacer</button>");}
	});
}

function fh_affiche_reseau(r){
	var noms = [];
	r.ops.forEach(function(o){
		var n = fh_nom_ope(o);
		if(noms.indexOf(n) < 0){noms.push(n);}
	});
	var effacer = " <button type='button' class='fh_bouton' onclick='efface_reseau()' title='Effacer le réseau de la carte'>Effacer</button>";
	if(r.nb_liens == 0){
		fh_resume("<b>Réseau connexe</b> · aucun bond apparié" + (noms.length ? " pour " + fh_esc(noms.join(", ")) : "") + " sur ce support" + effacer);
		return;
	}
	var couleur = fh_couleur_ope(r.ops[0]);
	var bornes = L.latLngBounds([]);
	var depart = null;
	r.liens.forEach(function(l){
		L.polyline(l.coords, {pane: 'reseauPane', interactive: false, color: "#ffffff", weight: 8, opacity: 0.9}).addTo(fh_reseau_layer);
		L.polyline(l.coords, {pane: 'reseauPane', interactive: false, color: couleur, weight: 4, opacity: 1}).addTo(fh_reseau_layer);
		bornes.extend(l.coords);
		var i = l.nos_sup.indexOf(r.no_sup);
		if(i > -1){depart = l.coords[i];}
	});
	if(depart){
		L.circleMarker(depart, {pane: 'reseauPane', interactive: false, radius: 8, color: "#111827", weight: 2, fillColor: "#facc15", fillOpacity: 1}).addTo(fh_reseau_layer);
	}
	fh_resume("<b>Réseau connexe</b> · " + fh_esc(noms.join(", ")) + "<br>"
		+ fh_nombre(r.nb_supports) + " supports · " + fh_nombre(r.nb_liens) + " bonds · " + fh_nombre(r.km, 1) + " km"
		+ (r.tronque ? "<br><span class='fh_alerte'>Limité aux " + fh_nombre(r.limite) + " bonds les plus proches du support</span>" : "")
		+ effacer);
	if(!map.getBounds().contains(bornes)){
		map.fitBounds(bornes, {padding: [40, 40], maxZoom: 14});
	}
}

/* ---------- Vis-à-vis probables d'une antenne sans vis-à-vis ---------- */

function fh_penalite(d){
	return d.penalite ? " (−" + fh_nombre(d.penalite, 1) + ")" : "";
}

function fh_vav_html(candidats, actif){
	if(!candidats.length){
		return "<div class='fh_vide'>Aucune antenne compatible ne pointe vers celle-ci, même à 12° près.</div>";
	}
	return candidats.map(function(c, i){
		var titre = c.details.map(function(d){return d.critere + " : " + d.valeur + fh_penalite(d);}).join("\n");
		var detail = i != actif ? "" : "<div class='fh_detail'>" + c.details.map(function(d){
			return fh_esc(d.critere + " : " + d.valeur) + (d.penalite ? " <b>" + fh_esc(fh_penalite(d)) + "</b>" : "");
		}).join("<br>") + "</div>";
		return "<div class='fh_cand" + (i == actif ? " fh_actif" : "") + "' onclick='trace_vis_a_vis(" + i + ")' title='" + fh_esc(titre) + "'>"
			+ "<span class='fh_score'>" + c.score + "</span>"
			+ "<span><b>" + fh_esc(fh_nom_ope(c.ope, c.exploitant)) + "</b> · " + fh_nombre(c.dist_km, 1) + " km<br>"
			+ "<small>visées " + fh_nombre(c.ecart_az[0], 1) + "° / " + fh_nombre(c.ecart_az[1], 1) + "° · "
			+ (c.appariee ? "déjà apparié" : "sans vis-à-vis") + " · support " + c.no_sup + "</small>" + detail + "</span></div>";
	}).join("");
}

// Le contenu de la bulle est réécrit en entier : Leaflet le régénère depuis sa
// chaîne à chaque update(), une modification du DOM serait perdue.
function fh_vav_rendu(liste){
	fh_vav.popup.setContent(fh_vav.base + "<div class='fh_vav'><div class='fh_vav_titre'>Vis-à-vis probables</div>" + liste + "</div>");
}

function fh_charge_vav(popup, id){
	var vav = fh_vav = {popup: popup, base: popup.getContent(), antenne: null, candidats: []};
	fh_vav_rendu("<div class='fh_vide'>Recherche…</div>");
	fh_get(base_url + "orphelines?id=" + id + "&date=" + fh_date(), function(r){
		if(fh_vav != vav){return;}
		vav.antenne = r.antenne;
		vav.candidats = r.candidats;
		fh_vav_rendu(fh_vav_html(r.candidats, -1));
	}, function(){
		if(fh_vav == vav){fh_vav_rendu("<div class='fh_vide'>Recherche impossible.</div>");}
	});
}

function trace_vis_a_vis(i){
	if(!fh_vav || !fh_vav.antenne){return;}
	var a = fh_vav.antenne;
	var c = fh_vav.candidats[i];
	fh_vav_rendu(fh_vav_html(fh_vav.candidats, i));
	fh_hypo_layer.clearLayers();
	var couleur = fh_couleur_ope(a.ope);
	L.polyline([a.coords, c.coords], {pane: 'reseauPane', interactive: false, color: "#ffffff", weight: 6, opacity: 0.8}).addTo(fh_hypo_layer);
	L.polyline([a.coords, c.coords], {pane: 'reseauPane', interactive: false, color: couleur, weight: 3, opacity: 1, dashArray: "8,8"}).addTo(fh_hypo_layer);
	L.circleMarker(c.coords, {pane: 'reseauPane', interactive: false, radius: 6, color: "#111827", weight: 2, fillColor: couleur, fillOpacity: 1}).addTo(fh_hypo_layer);
	map.fitBounds(L.latLngBounds([a.coords, c.coords]), {padding: [60, 60], maxZoom: 14});
}

map.on("popupclose", function(e){
	if(fh_vav && e.popup == fh_vav.popup){
		fh_vav = null;
		fh_hypo_layer.clearLayers();
	}
});

/* ---------- Accroches dans le script d'origine ---------- */

var fh_build_popup_link_orig = build_popup_link;
build_popup_link = function(event){
	fh_build_popup_link_orig(event);
	var dat = event.target.dat;
	var popup = event.target.getPopup();
	if(!popup){return;}
	var ope = liste_ope[tab_ope_ID[dat.ope]];
	var ops = ope ? ope.no_expl : [dat.ope];
	var html = "<div class='fh_actions'><button type='button' class='fh_bouton' onclick='reseau_connexe("
		+ dat.nos_sup[0] + ",[" + ops.join(",") + "])' title='Liaisons de cet exploitant reliées de proche en proche à ce support'>Réseau connexe</button></div>";
	popup.setContent(popup.getContent() + html);
	if(dat.stat & 2){fh_charge_vav(popup, dat.nos_ant[0]);}
};

var fh_build_detail_2_orig = build_detail_2;
build_detail_2 = function(d_supports_t, isopen){
	fh_build_detail_2_orig(d_supports_t, isopen);
	var z = liste_ope_zones[current_zone];
	z.main.concat(z.other).forEach(function(id){
		if(!d_rows_ope[id] || !d_rows_ope[id].length){return;}
		var titre = d_divs_ope[id].querySelector(".d_titre");
		if(!titre){return;}
		var b = document.createElement("button");
		b.type = "button";
		b.className = "fh_bouton";
		b.textContent = "Réseau connexe";
		b.title = "Liaisons de " + liste_ope[id].name + " reliées de proche en proche à ce support";
		b.onclick = function(){reseau_connexe(d_div.no_sup, liste_ope[id].no_expl);};
		titre.appendChild(b);
	});
};

// Le réseau affiché appartient au mois affiché.
var fh_change_date_orig = change_date;
change_date = function(act, target){
	fh_change_date_orig(act, target);
	efface_reseau();
	fh_hypo_layer.clearLayers();
};

/* ---------- Export GeoJSON ---------- */

// Le lien prend, au moment du clic, l'adresse de la requête qui a produit l'affichage
// courant : mêmes exploitants, filtres, emprise et limitation.
function export_geojson(lien){
	lien.href = build_url_liens() + "&format=geojson";
	return true;
}

import { FH_BANDS } from "../../src/lib/fhBands.js";

// Balisage de l'interface d'origine (index.php de carte-fh.lafibre.info). Le script
// historique (public/legacy/le_script.js) s'appuie sur ces identifiants et sur les
// gestionnaires `onclick` en attribut : ils sont tous conservés. Les blocs ont en
// revanche été regroupés dans un seul panneau à gauche, les compteurs dans une barre
// d'état et la géolocalisation dans un bouton de carte (déplacé par le script).

export const escapeHtml = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const checkboxRow = (prefix, id, label) =>
    `<tr><td><input type="checkbox" id="${prefix}${id}" onclick="ajax()" checked></td><td>${escapeHtml(label)}</td></tr>`;

const icon = (paths) =>
    `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;

const ICONS = {
    link: icon('<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>'),
    camera: icon('<path d="M3 8a2 2 0 0 1 2-2h2.5l1.5-2h6l1.5 2H19a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><circle cx="12" cy="13" r="3.5"/>'),
    center: icon('<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="1.5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>'),
    close: icon('<path d="M18 6 6 18M6 6l12 12"/>'),
    globe: icon('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>'),
    info: icon('<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>'),
    locate: icon('<path d="M3 11l18-8-8 18-2-8z"/>'),
    collapse: icon('<path d="m18 15-6-6-6 6"/>'),
    share: icon('<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>'),
    check: icon('<path d="M20 6 9 17l-5-5"/>'),
    chart: icon('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'),
    feed: icon('<path d="M4 11a9 9 0 0 1 9 9M4 4a16 16 0 0 1 16 16"/><circle cx="5" cy="19" r="1"/>'),
};

const CREDITS = `<div style="text-align:center"><h3>Carte des Faisceaux Hertziens</h3><a style="display:inline-block" rel="license" href="https://creativecommons.org/licenses/by-sa/4.0/"><img alt="Licence Creative Commons" style="border-width:0" src="/legacy/88x31.png" /></a></div>
<p><b>carte-fh.fr</b> est un fork de la <a href="https://carte-fh.lafibre.info/">Carte des Faisceaux Hertziens</a> créée par <a href="https://twitter.com/buchanan_">@buchanan_</a> et hébergée par <a href="https://lafibre.info/">lafibre.info</a> (code source d'origine : <a href="https://github.com/buchanan-fh/carte-fh">github.com/buchanan-fh/carte-fh</a>).</p>
<p>Ce site est mis à disposition selon les termes de la <a rel="license" href="https://creativecommons.org/licenses/by-sa/4.0/">licence Creative Commons Attribution - Partage dans les Mêmes Conditions 4.0 International</a>, comme la carte d'origine.</p>
<p>Données : <a href="https://www.data.gouv.fr/fr/datasets/donnees-sur-les-installations-radioelectriques-de-plus-de-5-watts-1/">installations radioélectriques de plus de 5 watts</a> publiées par l'ANFR sur data.gouv.fr (voir aussi <a href="https://www.cartoradio.fr">Cartoradio</a>), données d'export du {{date}}. L'ANFR ne publie que des antennes : les liaisons sont reconstituées en appariant les antennes d'un même exploitant qui pointent l'une vers l'autre. Profils altimétriques et recherche de lieu : <a href="https://geoservices.ign.fr/">IGN Géoplateforme</a>.</p>
<p>Remerciements de l'auteur d'origine à <a href="https://twitter.com/MarinMoulinier">Marin</a>, <a href="https://twitter.com/_GaLaK_">Nicolas</a>, <a href="https://twitter.com/Network_Addict">Thomas</a>, <a href="https://twitter.com/lafibreinfo">Vivien</a>, <a href="https://twitter.com/Chairdan">Vince</a> et fkin007 pour leur collaboration.</p>`;

/**
 * props / natures : [[id, libellé], …] dans l'ordre d'affichage.
 */
export function legacyMarkup({ props, natures, date }) {
    const bandRows = FH_BANDS.map((b) => checkboxRow("check_bande_", b.bit, b.label)).join("");
    const propRows = props.map(([id, label]) => checkboxRow("check_prop_sup_", id, label)).join("");
    const natRows = natures.map(([id, label]) => checkboxRow("check_nat_sup_", id, label)).join("");
    const credits = CREDITS.replace("{{date}}", escapeHtml(date));
    return `	<div id="detail_sup">
		<div id="d_sup">
			<div id="d_header">
				<a target="_blank" id="d_link_to_sup" class="d_header_nogrow bouton_icone" title="Lien vers ce support">${ICONS.link}</a>
				<a target="_blank" id="d_link_cartoradio" class="d_header_nogrow"><img class="img_click" src="/legacy/logo_anfr.png" alt="lien" title="Lien vers Cartoradio"></a>
				<a target="_blank" id="d_link_osm" class="d_header_nogrow"><img class="img_click" src="/legacy/logo_osm.png" alt="lien" title="Lien vers OpenStreetMap"></a>
				<a target="_blank" id="d_link_gmaps" class="d_header_nogrow"><img class="img_click" src="/legacy/logo_gmaps.png" alt="lien" title="Lien vers Google Maps"></a>
				<a target="_blank" id="d_img_galerie" class="d_header_nogrow bouton_icone" title="Voir la galerie photo">${ICONS.camera}</a>
				<a id="d_header_spacer"></a>
				<button type="button" class="bouton_icone" id="d_img_center" onclick="recherche_sup(d_div.no_sup)" title="Centrer sur ce support">${ICONS.center}</button>
				<button type="button" class="bouton_icone" id="d_img_close" onclick="close_detail()" title="Fermer">${ICONS.close}</button>
			</div>
			<div id="d_descr">
				<div id="d_titre" class="p_titre"></div>
				<div id="d_adresse"></div>
				<div id="div_photo_large">
					<a target="_blank" id="d_link_galerie_2" href=""><img id="photo_large"></a>
				</div>
				<div id="d_ant"></div>
				<div id="d_historique"></div>
				<div id="d_num_sup" class="p_num_sup"></div>
			</div>
		</div>
	</div>
	<div id="map_global">
		<div id="map_canvas"></div>
		<div id="controle_left">
			<div id="panel_head">
				<span id="panel_titre" class="clickable" onclick="document.getElementById('controle_left').classList.toggle('replie')">Faisceaux hertziens</span>
				<button type="button" class="bouton_icone" id="copier_lien" onclick="copier_lien()" title="Copier le lien de cette vue">${ICONS.share}${ICONS.check}</button>
				<a class="bouton_icone" id="lien_stats" href="/stats" title="Statistiques">${ICONS.chart}</a>
				<button type="button" class="bouton_icone" id="info" onclick="affichage_credits();" title="À propos">${ICONS.info}</button>
				<button type="button" class="bouton_icone" id="panel_replier" onclick="document.getElementById('controle_left').classList.toggle('replie')" title="Replier le panneau">${ICONS.collapse}</button>
			</div>
			<div id="panel_corps">
			<div class="box clickable" onclick="choix_zone();" id="b_zone" title="Choix d'une zone">
				<span id="nom_zone"></span>
				<span class="zone_icone">${ICONS.globe}</span>
			</div>
			<div class="box" id="b_date">
				<table class="tab_col">
					<tr>
						<td class="ligne_plus"><input id="button_moins_moins" type="button" value="«" onclick="change_date(-12)" title="Année précédente"></td>
						<td class="ligne_plus"><input id="button_moins" type="button" value="‹" onclick="change_date(-1)" title="Mois précédent (flèche gauche)"></td>
						<td class="ligne_plus" id="date_select"></td>
						<td class="ligne_plus"><input id="button_plus" type="button" value="›" onclick="change_date(1)" title="Mois suivant (flèche droite)" disabled></td>
						<td class="ligne_plus"><input id="button_plus_plus" type="button" value="»" onclick="change_date(12)" title="Année suivante" disabled></td>
					</tr>
					<tr>
						<td colspan="5" class="ligne_simple"><a id="lien_dl_kml" href="" style="display:none">Télécharger les fichiers kml</a><a id="lien_dl_geojson" href="#" download onclick="export_geojson(this)" title="Liaisons affichées, avec les filtres en cours">Exporter en GeoJSON</a></td>
					</tr>
				</table>
			</div>
			<div class="box" id="b_nouveautes">
				<div id="nouveautes_tete">
					<label title="Liaisons ajoutées, démontées ou modifiées depuis le mois importé précédent"><input type="checkbox" id="check_nouveautes" onclick="fh_nouveautes_bascule()">Nouveautés du mois</label>
					<a id="lien_flux" class="bouton_icone" href="/flux" target="_blank" title="Flux Atom des nouveautés (exploitants et zone choisis)">${ICONS.feed}</a>
				</div>
				<div id="nouveautes_resume"></div>
			</div>
			<div class="box" id="b_ope">
				<table class="tab_col" id="tab_ope_main"></table>
				<table class="tab_col">
					<tr>
						<td class="check_cell"><input type="checkbox" id="check_op_autres" onclick="click_autres_ope()" checked></td>
						<td class="clickable color_cell" onclick="toggle_autres_ope()"><table class="tab_col" cellpadding="5"><tr><td id="leg_autres"></td></tr></table></td>
						<td class="clickable" onclick="toggle_autres_ope()">Autres</td>
						<td class="toggle" id="toggle_autres_op" onclick="toggle_autres_ope()">▸</td>
					</tr>
				</table>
				<table class="tab_col tab_cache tab_niv2" id="shortcut_autres_ope">
					<tr >
						<td class="ligne_plus"><input type="button" id="check_all_autres_op" value="Tous" onclick="check_all_autres_op()"></td>
						<td class="ligne_plus"><input type="button" id="check_no_autre_op" value="Aucun" onclick="check_no_autre_op()"></td>
					</tr>
				</table>
				<table class="tab_col tab_cache tab_niv2" id="tab_autres_ope"></table>
			</div>
			<div class="box" id="b_filtre">
				<table class="tab_col">
					<tr class="clickable" onclick="toggle_filtres()">
						<td class="ligne_plus">Filtrage</td>
						<td class="toggle" id="toggle_filtres">▸</td>
					</tr>
				</table>
				<table class="tab_col tab_cache tab_niv2" id="tab_status">
					<tr>
						<td colspan="3" style="text-align:center">Liens activés<td>
					</tr>
					<tr class="border_bottom">
						<td><input type="radio" name="radio_actifs" id="check_act" onclick="ajax()">Oui</td>
						<td><input type="radio" name="radio_actifs" id="check_non_act" onclick="ajax()">Non</td>
						<td><input type="radio" name="radio_actifs" id="check_any_act" onclick="ajax()" checked>Tout</td>
					</tr>
					<tr>
						<td colspan="3" style="text-align:center">Liens résolus<td>
					</tr>
					<tr class="border_bottom">
						<td><input type="radio" name="radio_resolus" id="check_res" onclick="ajax()">Oui</td>
						<td><input type="radio" name="radio_resolus" id="check_non_res" onclick="ajax()">Non</td>
						<td><input type="radio" name="radio_resolus" id="check_any_res" onclick="ajax()" checked>Tout</td>
					</tr>
					<tr style="display:none">
						<td colspan="3" style="text-align:center">Supports avec photo<td>
					</tr>
					<tr class="border_bottom" style="display:none">
						<td><input type="radio" name="radio_photo" id="check_avec_photo" onclick="ajax()">Oui</td>
						<td><input type="radio" name="radio_photo" id="check_sans_photo" onclick="ajax()">Non</td>
						<td><input type="radio" name="radio_photo" id="check_any_photo" onclick="ajax()" checked>Tout</td>
					</tr>
				</table>
				<table class="tab_col tab_cache tab_niv2" id="shortcut_bandes">
					<tr class="clickable" onclick="toggle_filtres_bandes()">
						<td class="ligne_plus">Bandes de fréquences</td>
						<td class="toggle" id="toggle_filtres_bandes">▸</td>
					</tr>
				</table>
				<table class="tab_col tab_cache tab_niv3" id="tab_bandes">
					<tr>
						<td class="ligne_plus"><input type="button" id="check_all_bandes" value="Toutes" onclick="check_all_bandes()"></td>
						<td class="ligne_plus"><input type="button" id="check_no_bande" value="Aucune" onclick="check_no_bande()"></td>
					</tr>${bandRows}</table>
				<table class="tab_col tab_cache tab_niv2" id="shortcut_prop_sup">
					<tr class="clickable" onclick="toggle_filtres_prop_sup()">
						<td class="ligne_plus">Propriétaires des supports</td>
						<td class="toggle" id="toggle_filtres_prop_sup">▸</td>
					</tr>
				</table>
				<table class="tab_col tab_cache tab_niv3" id="tab_prop_sup">
					<tr>
						<td class="ligne_plus"><input type="button" id="check_all_prop_sup" value="Tous" onclick="check_all_prop_sup()"></td>
						<td class="ligne_plus"><input type="button" id="check_no_prop_sup" value="Aucun" onclick="check_no_prop_sup()"></td>
					</tr>
				</table>
				<table class="tab_col tab_cache tab_niv3" id="tab_prop_sup2">${propRows}</table>
				<table class="tab_col tab_cache tab_niv2" id="shortcut_nat_sup">
					<tr class="clickable" onclick="toggle_filtres_nat_sup()">
						<td class="ligne_plus">Nature des supports</td>
						<td class="toggle" id="toggle_filtres_nat_sup">▸</td>
					</tr>
				</table>
				<table class="tab_col tab_cache tab_niv3" id="tab_nat_sup">
					<tr>
						<td class="ligne_plus"><input type="button" id="check_all_nat_sup" value="Toutes" onclick="check_all_nat_sup()"></td>
						<td class="ligne_plus"><input type="button" id="check_no_nat_sup" value="Aucune" onclick="check_no_nat_sup()"></td>
					</tr>
				</table>
				<table class="tab_col tab_cache tab_niv3" id="tab_nat_sup2">${natRows}</table>
			</div>
			<div class="box" id="b_sum">
				<table class="tab_col">
					<tr class="clickable" onclick="toggle_lim_aff()">
						<td class="ligne_plus">Affichage</td>
						<td class="toggle" id="toggle_lim_aff">▸</td>
					</tr>
				</table>
				<table class="tab_col tab_niv2" id="tab_lim_aff" style="display:none">
					<tr>
						<td class="radio_limit"><input type="radio" name="nb_limit" id="limit_150" onclick="current_lim=150;ajax();"></td>
						<td>Jusqu'à 150 supports</td>
					</tr>
					<tr>
						<td class="radio_limit"><input type="radio" name="nb_limit" id="limit_300" onclick="current_lim=300;ajax();" checked></td>
						<td>Jusqu'à 300 supports</td>
					</tr>
					<tr>
						<td class="radio_limit"><input type="radio" name="nb_limit" id="limit_600" onclick="current_lim=600;ajax();"></td>
						<td>Jusqu'à 600 supports</td>
					</tr>
					<tr>
						<td class="radio_limit"><input type="radio" name="nb_limit" id="limit_0" onclick="shure_all()"></td>
						<td>Pas de limite</td>
					</tr>
					<tr class="border_top">
						<td><input type="checkbox" id="check_supports" onclick="redraw()" checked></td>
						<td>Afficher les supports</td>
					</tr>
				</table>
			</div>
			</div>
		</div>
		<div id="barre_etat">
			<span id="aff_restreint"></span>
			<span id="aff_nb_liens">liens affichés</span>
			<span id="aff_nb_supports">supports affichés</span>
		</div>
		<div id="b_geoloc" class="leaflet-bar">
			<label title="Me géolocaliser"><input type="checkbox" id="check_geoloc" onclick="geoloc()">${ICONS.locate}</label>
		</div>
		<div id="credits">${credits}
			<div class="Xquit" onclick="affichage_credits();">✕</div>
		</div>
		<div id="choix_zone">
			<span class="clickable" id="text_fr_metro" onclick="build_interface(true,'fr_metro')">France métropolitaine</span><br>
			<span class="clickable" id="text_fr_971" onclick="build_interface(true,'fr_971')">Guadeloupe (971)</span><br>
			<span class="clickable" id="text_fr_972" onclick="build_interface(true,'fr_972')">Martinique (972)</span><br>
			<span class="clickable" id="text_fr_973" onclick="build_interface(true,'fr_973')">Guyane (973)</span><br>
			<span class="clickable" id="text_fr_974" onclick="build_interface(true,'fr_974')">La Réunion (974)</span><br>
			<span class="clickable" id="text_fr_975" onclick="build_interface(true,'fr_975')">Saint-Pierre-et-Miquelon (975)</span><br>
			<span class="clickable" id="text_fr_976" onclick="build_interface(true,'fr_976')">Mayotte (976)</span><br>
			<span class="clickable" id="text_fr_9778" onclick="build_interface(true,'fr_9778')">Saint-Barthélemy (977)/Saint-Martin (978)</span><br>
			<span class="clickable" id="text_fr_986" onclick="build_interface(true,'fr_986')">Wallis-et-Futuna (986)</span><br>
			<span class="clickable" id="text_fr_987" onclick="build_interface(true,'fr_987')">Polynésie française (987)</span><br>
			<span class="clickable" id="text_fr_988" onclick="build_interface(true,'fr_988')">Nouvelle-Calédonie (988)</span>
			<div class="Xquit" onclick="document.getElementById('choix_zone').style.display='none';">✕</div>
		</div>
	</div>`;
}

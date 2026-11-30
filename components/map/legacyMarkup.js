import { FH_BANDS } from "../../src/lib/fhBands.js";

// Balisage de l'interface d'origine (index.php de carte-fh.lafibre.info), repris à
// l'identique : le script historique (public/legacy/le_script.js) s'appuie sur ces
// identifiants et sur les gestionnaires `onclick` en attribut. Seules les listes
// tirées des données (bandes, propriétaires, natures) et les crédits sont générés.

export const escapeHtml = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const checkboxRow = (prefix, id, label) =>
    `<tr><td><input type="checkbox" id="${prefix}${id}" onclick="ajax()" checked></td><td>${escapeHtml(label)}</td></tr>`;

const CREDITS = `<div style="text-align:center"><h3>Carte des Faisceaux Hertziens</h3><a style="display:inline-block" rel="license" href="https://creativecommons.org/licenses/by-sa/4.0/"><img alt="Licence Creative Commons" style="border-width:0" src="/legacy/88x31.png" /></a></div>
<p><b>carte-fh.fr</b> est un fork de la <a href="https://carte-fh.lafibre.info/">Carte des Faisceaux Hertziens</a> créée par <a href="https://twitter.com/buchanan_">@buchanan_</a> et hébergée par <a href="https://lafibre.info/">lafibre.info</a> (code source d'origine : <a href="https://github.com/buchanan-fh/carte-fh">github.com/buchanan-fh/carte-fh</a>).</p>
<p>Ce site est mis à disposition selon les termes de la <a rel="license" href="https://creativecommons.org/licenses/by-sa/4.0/">licence Creative Commons Attribution - Partage dans les Mêmes Conditions 4.0 International</a>, comme la carte d'origine.</p>
<p>Données : <a href="https://www.data.gouv.fr/fr/datasets/donnees-sur-les-installations-radioelectriques-de-plus-de-5-watts-1/">installations radioélectriques de plus de 5 watts</a> publiées par l'ANFR sur data.gouv.fr (voir aussi <a href="https://www.cartoradio.fr">Cartoradio</a>), données d'export du {{date}}. L'ANFR ne publie que des antennes : les liaisons sont reconstituées en appariant les antennes d'un même exploitant qui pointent l'une vers l'autre. Profils altimétriques : <a href="https://geoservices.ign.fr/">IGN Géoplateforme</a>.</p>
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
				<a target="_blank" id="d_link_to_sup" class="d_header_nogrow"><img class="img_click" src="/legacy/link_to_support.png" alt="lien" title="Lien vers ce support"></a>
				<a target="_blank" id="d_link_cartoradio" class="d_header_nogrow"><img class="img_click" src="/legacy/logo_anfr.png" alt="lien" title="Lien vers Cartoradio"></a>
				<a target="_blank" id="d_link_osm" class="d_header_nogrow"><img class="img_click" src="/legacy/logo_osm.png" alt="lien" title="Lien vers OpenStreetMap"></a>
				<a target="_blank" id="d_link_gmaps" class="d_header_nogrow"><img class="img_click" src="/legacy/logo_gmaps.png" alt="lien" title="Lien vers Google Maps"></a>
				<a target="_blank" id="d_img_galerie" class="d_header_nogrow"><img class="img_click" src="/legacy/camera.png" alt="camera" title="Voir la galerie photo"></a>
				<a id="d_header_spacer"></a>
				<img class="img_click" id="d_img_center" onclick="recherche_sup(d_div.no_sup)" src="/legacy/center.png" alt="center" title="Centrer sur ce support">
				<img class="img_click" id="d_img_close" onclick="close_detail()" src="/legacy/close.png" alt="close" title="Fermer">
			</div>
			<div id="d_descr">
				<div id="d_titre" class="p_titre"></div>
				<div id="d_adresse"></div>
				<div id="div_photo_large">
					<a target="_blank" id="d_link_galerie_2" href=""><img id="photo_large"></a>
				</div>
				<div id="d_ant"></div>
				<div id="d_num_sup" class="p_num_sup"></div>
			</div>
		</div>
	</div>
	<div id="map_global">
		<div id="map_canvas"></div>
		<div id="controle_right">
			<div class="box" id="b_geoloc">
				<table class="tab_col">
					<tr>
						<td class="ligne_simple"><input type="checkbox" id="check_geoloc" onclick="geoloc()"></td>
						<td class="ligne_simple">Géolocalisation</td>
					</tr>
				</table>
			</div>
			<div class="box" id="b_date"> 
				<table class="tab_col">
					<tr>
						<td class="ligne_plus"><input id="button_moins_moins" type="button" value="<<" onclick="change_date(-12)" title="Année précédente" style="font-size:11px;"></td>
						<td class="ligne_plus"><input id="button_moins" type="button" value="<" onclick="change_date(-1)" title="Mois précédent" style="font-size:11px;"></td>
						<td class="ligne_plus" id="date_select"></td>
						<td class="ligne_plus"><input id="button_plus" type="button" value=">" onclick="change_date(1)" title="Mois suivant" style="font-size:11px;" disabled></td>
						<td class="ligne_plus"><input id="button_plus_plus" type="button" value=">>" onclick="change_date(12)" title="Année suivante" style="font-size:11px;" disabled></td>
					</tr>
					<tr>
						<td colspan="5" class="ligne_simple" style="display:none"><a id="lien_dl_kml" href="">Télécharger les fichiers kml</a></td>
					</tr>
				</table>
			</div>
			<div class="box clickable" onclick="choix_zone();" id="b_zone" title="Choix d'une zone">
				<table class="tab_col">
					<tr>
						<td class="ligne_simple" width="80%" id="nom_zone"></td>
						<td class="ligne_simple" width="20%" align="center"><img class="img_click" src="/legacy/world.png" alt="w"></td>
					</tr>
				</table>
			</div>
			<div class="box" id="b_recherche">
				<table class="tab_col">
					<tr class="clickable" onclick="toggle_search()">
						<td class="ligne_plus">Recherche</td>
						<td class="toggle" id="toggle_search">+</td>
					</tr>
				</table>
				<table class="tab_col tab_cache tab_niv2" id="tab_search">
					<tr>
						<td colspan="2" class="ligne_simple">Par n° de support:</td>
					</tr>
					<tr>
						<td><input type="text" class="champ_recherche" id="no_sup_rech" onkeydown="if(event.keyCode==13){recherche_sup();}"></td>
						<td onclick="recherche_sup()"><img class="img_click" src="/legacy/loupe.png" alt="l" title="Rechercher"></td>
					</tr>
				</table>
			</div>
			<div class="box" id="b_filtre">
				<table class="tab_col">
					<tr class="clickable" onclick="toggle_filtres()">
						<td class="ligne_plus">Filtrage</td>
						<td class="toggle" id="toggle_filtres">+</td>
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
						<td class="toggle" id="toggle_filtres_bandes">+</td>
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
						<td class="toggle" id="toggle_filtres_prop_sup">+</td>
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
						<td class="toggle" id="toggle_filtres_nat_sup">+</td>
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
		</div>
		<div id="controle_left"> 
			<div class="box" id="b_sum">
				<table class="tab_col">
					<tr class="clickable" onclick="toggle_lim_aff()">
						<td class="ligne_plus">Limitation d'affichage</td>
						<td class="toggle" id="toggle_lim_aff">–</td>
					</tr>
				</table>
				<table class="tab_col tab_niv2" id="tab_lim_aff">
					<tr>
						<td class="radio_limit"><input type="radio" name="nb_limit" id="limit_150" onclick="current_lim=150;ajax();"></td>
						<td>Après 150 supports</td>
					</tr>
					<tr>
						<td class="radio_limit"><input type="radio" name="nb_limit" id="limit_300" onclick="current_lim=300;ajax();" checked></td>
						<td>Après 300 supports</td>
					</tr>
					<tr>
						<td class="radio_limit"><input type="radio" name="nb_limit" id="limit_600" onclick="current_lim=600;ajax();"></td>
						<td>Après 600 supports</td>
					</tr>
					<tr>
						<td class="radio_limit"><input type="radio" name="nb_limit" id="limit_0" onclick="shure_all()"></td>
						<td>Pas de limite</td>
					</tr>
					<tr>
						<td><input type="checkbox" id="check_supports" onclick="redraw()" checked></td>
						<td>Supports</td>
					</tr>
				</table>
				<table class="tab_col">
					<tr>
						<td colspan="2" class="ligne_plus" id="aff_restreint"></td>
					</tr>
					<tr>
						<td class="ligne_left" id="aff_nb_liens" width="80%">liens affichés</td>
						<td rowspan="2" width="20%" id="info" align="center" onclick="affichage_credits();"><img class="img_click" src="/legacy/info.png" alt="i" title="A propos"></td>
					</tr>
					<tr>
						<td class="ligne_left" id="aff_nb_supports">supports affichés</td>
					</tr>
				</table>
			</div>
			<div class="box" id="b_ope">
				<table class="tab_col" id="tab_ope_main"></table>
				<table class="tab_col">
					<tr>
						<td class="check_cell"><input type="checkbox" id="check_op_autres" onclick="click_autres_ope()" checked></td>
						<td class="clickable color_cell" onclick="toggle_autres_ope()"><table class="tab_col" cellpadding="5"><tr><td id="leg_autres"></td></tr></table></td>
						<td class="clickable" onclick="toggle_autres_ope()">Autres</td>
						<td class="toggle" id="toggle_autres_op" onclick="toggle_autres_ope()">+</td>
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
		</div>
		<div id="credits">${credits}
			<div class="Xquit" onclick="affichage_credits();">X</div>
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
			<div class="Xquit" onclick="document.getElementById('choix_zone').style.display='none';">X</div>
		</div>
	</div>`;
}

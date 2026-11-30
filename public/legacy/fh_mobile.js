// Ajout carte-fh.fr : sites mobiles (2G à 5G) portés par les supports FH.
// - ligne « Site mobile : … » dans la bulle et la fiche d'un support ;
// - dans la bulle d'une liaison, mention des sites mobiles aux extrémités, mise en
//   avant quand l'opérateur mobile est l'exploitant du FH (collecte probable) ;
// - filtre « Extrémité sur un site mobile », ajouté au bloc Filtrage.
// Script classique chargé après le_script.js, dont il reprend les globales
// (base_url, liste_ope, tab_ope_ID, nom_exploit, build_url_liens, ajax).

function fh_mobile_escape(s){
	return String(s).replace(/[&<>"']/g,function(c){return "&#"+c.charCodeAt(0)+";";});
}

// Groupe d'exploitants de l'interface : Orange réunit ses ADM_ID 21 et 23, Free 158 et 240.
function fh_mobile_group(adm){
	return tab_ope_ID[adm]!==undefined ? tab_ope_ID[adm] : String(adm);
}

function fh_mobile_op_name(site){
	var id=tab_ope_ID[site.adm];
	if(id!==undefined && liste_ope[id]){return liste_ope[id].name;}
	return nom_exploit[site.adm] || site.nom;
}

// [{adm, nom, techs}] → [{group, name, techs}], fusionné par groupe d'exploitants.
function fh_mobile_by_operator(sites){
	var out=[];
	var index={};
	for(var i=0;i<sites.length;i++){
		var g=fh_mobile_group(sites[i].adm);
		if(!(g in index)){
			index[g]=out.length;
			var color=tab_ope_ID[sites[i].adm]!==undefined && liste_ope[tab_ope_ID[sites[i].adm]] ? liste_ope[tab_ope_ID[sites[i].adm]].color : "#6A6A6A";
			out.push({group:g, name:fh_mobile_op_name(sites[i]), color:color, techs:[]});
		}
		var o=out[index[g]];
		for(var j=0;j<sites[i].techs.length;j++){
			if(o.techs.indexOf(sites[i].techs[j])==-1){o.techs.push(sites[i].techs[j]);}
		}
		o.techs.sort();
	}
	return out;
}

// Une pastille par opérateur : nom à la couleur de l'exploitant, puis ses technologies.
function fh_mobile_chips(ops){
	return ops.map(function(o){
		return "<span class='fh_mob_chip' style='border-left-color:"+fh_mobile_escape(o.color)+"'>"+
			fh_mobile_escape(o.name)+" <span class='fh_mob_techs'>"+fh_mobile_escape(o.techs.join(" · "))+"</span></span>";
	}).join("");
}

// Ligne « Site mobile » juste après `after` (adresse de la bulle ou de la fiche).
function fh_mobile_support(s_result, after){
	var div=after.nextSibling;
	if(!div || div.className!="fh_mobile"){
		div=document.createElement("div");
		div.className="fh_mobile";
		after.parentNode.insertBefore(div, after.nextSibling);
	}
	var ops=fh_mobile_by_operator(s_result.sites_mobiles || []);
	div.style.display=ops.length ? "" : "none";
	div.innerHTML=ops.length ? "<div class='fh_mob_titre'>Site mobile</div><div class='fh_mob_chips'>"+fh_mobile_chips(ops)+"</div>" : "";
}

function fh_mobile_date(){
	var d=document.getElementById("date_select").innerHTML.split("/");
	return d[1]+d[0];
}

// Sites mobiles d'un support, par mois : une même extrémité revient souvent.
var fh_mobile_cache={};
function fh_mobile_fetch(no_sup, date){
	var key=date+":"+no_sup;
	if(!(key in fh_mobile_cache)){
		fh_mobile_cache[key]=fetch(base_url+"supports?no_sup="+encodeURIComponent(no_sup)+"&liste_ant=0&date="+date)
			.then(function(r){return r.json();})
			.then(function(d){return d.no_sup==no_sup ? d : null;})
			.catch(function(){delete fh_mobile_cache[key]; return null;});
	}
	return fh_mobile_cache[key];
}

// Appelée par build_popup_link une fois la bulle de la liaison ouverte.
function fh_mobile_link(poly){
	var popup=poly.getPopup();
	var dat=poly.dat;
	if(!popup || !dat || !dat.nos_sup){return;}
	var date=fh_mobile_date();
	Promise.all(dat.nos_sup.map(function(no_sup){return fh_mobile_fetch(no_sup, date);})).then(function(ends){
		if(poly.getPopup()!==popup || !popup.isOpen()){return;}
		var fh_group=fh_mobile_group(dat.ope);
		var blocks=[];
		ends.forEach(function(d){
			if(!d){return;}
			var ops=fh_mobile_by_operator(d.sites_mobiles || []);
			if(!ops.length){return;}
			var own=ops.filter(function(o){return o.group==fh_group;});
			var others=ops.filter(function(o){return o.group!=fh_group;});
			var html="<div class='fh_mob_end'><div class='fh_mob_lieu'>"+fh_mobile_escape(d.commune || ("Support "+d.no_sup))+"</div>";
			if(own.length){
				html+="<div class='fh_mob_collecte'>Collecte probable du site "+fh_mobile_escape(own[0].name)+
					" <span class='fh_mob_techs'>"+fh_mobile_escape(own[0].techs.join(" · "))+"</span></div>";
				if(others.length){html+="<div class='fh_mob_aussi'>Aussi sur le support</div><div class='fh_mob_chips'>"+fh_mobile_chips(others)+"</div>";}
			}else{
				html+="<div class='fh_mob_aussi'>Site mobile sur le support</div><div class='fh_mob_chips'>"+fh_mobile_chips(others)+"</div>";
			}
			blocks.push(html+"</div>");
		});
		if(!blocks.length){return;}
		popup.setContent(popup.getContent()+"<div class='fh_mobile_link'>"+blocks.join("")+"</div>");
	});
}

// Filtre : seules les liaisons dont une extrémité porte un site mobile.
(function(){
	var table=document.getElementById("tab_status");
	if(!table){return;}
	var tr=document.createElement("tr");
	tr.className="border_bottom";
	tr.innerHTML='<td colspan="3"><label><input type="checkbox" id="check_site_mobile" onclick="ajax()"> Extrémité sur un site mobile</label></td>';
	(table.tBodies[0] || table).appendChild(tr);
	var build_url_liens_origine=build_url_liens;
	build_url_liens=function(){
		var url=build_url_liens_origine();
		return document.getElementById("check_site_mobile").checked ? url+"&site_mobile=1" : url;
	};
})();

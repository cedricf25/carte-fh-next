// Analyse radio du profil altimétrique : première zone de Fresnel (F1), ligne de
// visée et verdict, calculés par /api/profil (src/lib/fresnel.js) et tracés ici
// sur le graphique du contrôle elevation ; réglages du profil libre de l'outil de
// mesure (hauteurs d'antenne et fréquence d'un bond hypothétique).
// Chargé après le_script.js, dont il utilise les globales `el` et `base_url`.
(function () {
	var Elevation = L.Control.Elevation.prototype;

	var VERDICTS = {
		clear: { text: "Dégagé", color: "#2e7d32" },
		partial: { text: "Partiellement obstrué", color: "#e67e00" },
		obstructed: { text: "À vue obstruée", color: "#c62828" },
		visible: { text: "À vue dégagée", color: "#2e7d32" },
	};

	// Centres des bandes de FH_BANDS (src/lib/fhBands.js) : la fréquence que l'API
	// retient pour une liaison réelle de la même bande.
	var BANDS = [
		["150 MHz", 0.2], ["450 MHz", 0.45], ["1,4 GHz", 1.45], ["4 GHz", 4.2],
		["6 GHz", 6.5125], ["8 GHz", 7.8125], ["11 GHz", 10.85], ["13 GHz", 13],
		["14 GHz", 14.8], ["18 GHz", 18.7], ["23 GHz", 22.4], ["26 GHz", 25.85],
		["32 GHz", 32.2], ["38 GHz", 38.25], ["70/80 GHz", 78.5],
	];

	// Réglages du profil libre, gardés d'une mesure à l'autre.
	var free = { h1: 10, h2: 10, freq: 18.7, lon: null, lat: null, seq: 0, timer: null };

	function num(v, decimals) {
		return String(Math.round(v * Math.pow(10, decimals)) / Math.pow(10, decimals)).replace(".", ",");
	}
	function km(m) {
		return m < 1000 ? Math.round(m) + " m" : num(m / 1000, 1) + " km";
	}
	function freqText(ghz) {
		return ghz < 1 ? Math.round(ghz * 1000) + " MHz" : num(ghz, 2) + " GHz";
	}

	function freeUrl() {
		var url = base_url + "profil?lon=" + free.lon + "&lat=" + free.lat + "&h1=" + free.h1 + "&h2=" + free.h2;
		return free.freq > 0 ? url + "&freq=" + free.freq : url;
	}

	window.fh_fresnel = {
		// Fréquence (Hz) retenue par l'API pour l'analyse, sinon `fallback`.
		freq_hz: function (obj, fallback) {
			var f = obj && obj.elevation && obj.elevation.freq_ghz;
			return f > 0 ? f * 1e9 : fallback;
		},

		// URL du profil libre entre deux points de l'outil de mesure, avec les
		// derniers réglages. L'API lit le profil d'ouest en est : h1 est à l'ouest.
		free_url: function (points) {
			var p = points[0].lng <= points[1].lng ? [points[0], points[1]] : [points[1], points[0]];
			free.lon = p[0].lng + "|" + p[1].lng;
			free.lat = p[0].lat + "|" + p[1].lat;
			free.seq++;
			clearTimeout(free.timer);
			return freeUrl();
		},

		// Nouveaux réglages du profil libre : l'analyse affichée est périmée jusqu'à
		// la réponse de l'API (le relief est en cache côté serveur).
		refresh: function (obj, h1, h2, freqHz) {
			free.h1 = h1;
			free.h2 = h2;
			free.freq = freqHz > 0 ? freqHz / 1e9 : null;
			var feature = obj.elevation;
			feature.analysis = null;
			feature.analysis_pending = true;
			var seq = ++free.seq;
			clearTimeout(free.timer);
			free.timer = setTimeout(function () {
				var xhr = new XMLHttpRequest();
				xhr.onload = function () {
					if (seq !== free.seq) return;
					var res;
					try {
						res = JSON.parse(xhr.responseText);
					} catch (e) {
						return;
					}
					feature.analysis_pending = false;
					feature.analysis = res.elevation ? res.elevation.analysis : null;
					if (el._fhFeature === feature && el._data) el._applyData();
				};
				xhr.open("GET", freeUrl(), true);
				xhr.send(null);
			}, 300);
		},
	};

	// --- Tracé sur le graphique du profil ---

	var addData = Elevation._addData;
	Elevation._addData = function (d) {
		if (d && d.type === "Feature") this._fhFeature = d;
		return addData.apply(this, arguments);
	};

	var clear = Elevation.clear;
	Elevation.clear = function () {
		this._fhFeature = null;
		var r = clear.apply(this, arguments);
		draw(this, null);
		return r;
	};

	var applyData = Elevation._applyData;
	Elevation._applyData = function () {
		var a = this._fhFeature && this._fhFeature.analysis;
		var s = a && a.series;
		// L'ellipse de F1 dépasse le relief et les supports : l'axe Y doit la contenir.
		this.options.yAxisMin = s && s.f1Lower ? d3.min(s.f1Lower) : undefined;
		this.options.yAxisMax = s && s.f1Upper ? d3.max(s.f1Upper) : undefined;
		var r = applyData.apply(this, arguments);
		draw(this, a);
		return r;
	};

	function layers(ctl) {
		if (ctl._fh) return ctl._fh;
		var g = d3.select(ctl._container).select("svg").select("g");
		// Sous le rectangle qui capte la souris, pour garder le survol du relief.
		var before = ctl._background.node();
		function add(name) {
			var node = g.append(name);
			g.node().insertBefore(node.node(), before);
			return node.attr("pointer-events", "none");
		}
		var summary = L.DomUtil.create("div", "background", ctl._container);
		summary.className = "fh_profil_resume";
		ctl._fh = {
			band: add("path").attr("fill", "rgba(25,118,210,0.13)").attr("stroke", "rgba(25,118,210,0.5)").attr("stroke-width", 0.5),
			lower: add("path").attr("fill", "none").attr("stroke", "#1976d2").attr("stroke-width", 1.2).attr("stroke-dasharray", "5,3"),
			gap: add("line").attr("stroke-width", 1.5).attr("stroke-dasharray", "2,2"),
			obstacle: add("circle").attr("r", 4).attr("stroke", "#fff").attr("stroke-width", 1),
			summary: summary,
		};
		return ctl._fh;
	}

	function draw(ctl, a) {
		if (!ctl._container) return;
		var fh = layers(ctl);
		var pending = ctl._fhFeature && ctl._fhFeature.analysis_pending;
		syncBandSelect();
		if (!a || !ctl._data) {
			fh.band.attr("d", null);
			fh.lower.attr("d", null);
			fh.gap.style("display", "none");
			fh.obstacle.style("display", "none");
			ctl._1stfresn.style("display", null);
			fh.summary.innerHTML = pending ? "Analyse en cours…" : "";
			return;
		}
		var s = a.series;
		var xd = ctl._x.domain();
		// Abscisses de l'API rapportées à l'axe du graphique (distances Leaflet).
		var x = function (i) {
			return ctl._x(xd[0] + ((xd[1] - xd[0]) * s.dist[i]) / a.distanceM);
		};
		var y = ctl._y;
		var idx = d3.range(s.dist.length);
		if (s.f1Lower) {
			fh.band.attr("d", d3.svg.area().x(x).y0(function (i) { return y(s.f1Lower[i]); }).y1(function (i) { return y(s.f1Upper[i]); })(idx));
			fh.lower.attr("d", d3.svg.line().x(x).y(function (i) { return y(s.f1Lower[i]); })(idx));
		} else {
			fh.band.attr("d", null);
			fh.lower.attr("d", null);
		}
		// L'ellipse d'origine, approchée, cède la place à F1 calculée.
		ctl._1stfresn.style("display", s.f1Lower ? "none" : null);
		var verdict = VERDICTS[a.verdict] || VERDICTS.visible;
		var i = s.dist.indexOf(a.obstacleM);
		fh.gap.style("display", i >= 0 ? null : "none");
		fh.obstacle.style("display", i >= 0 ? null : "none");
		if (i >= 0) {
			fh.gap.attr("x1", x(i)).attr("x2", x(i)).attr("y1", y(s.ground[i])).attr("y2", y(s.los[i])).attr("stroke", verdict.color);
			fh.obstacle.attr("cx", x(i)).attr("cy", y(s.ground[i])).attr("fill", verdict.color);
		}

		// Une case par grandeur (libellé au-dessus, valeur en gras), puis le verdict.
		function cell(label, value) {
			return "<div><span>" + label + "</span><b>" + value + "</b></div>";
		}
		var cells = [cell("Bond", km(a.distanceM))];
		if (a.freqGhz) cells.push(cell("Fréquence", freqText(a.freqGhz)));
		if (a.clearanceM < 0) cells.push(cell("Relief au-dessus de la visée", num(-a.clearanceM, 1) + " m"));
		else if (a.freqGhz) cells.push(cell("Dégagement mini de F1", a.clearancePct + " % <small>(" + num(a.clearanceM, 1) + " m)</small>"));
		else cells.push(cell("Visée au-dessus du relief", num(a.clearanceM, 1) + " m"));
		cells.push(cell("Point critique", "à " + km(a.obstacleM)));
		var text = "<div class='fh_profil_grille'>" + cells.join("") +
			"<div class='fh_profil_verdict' style='background:" + verdict.color + "'>" + verdict.text + "</div></div>" +
			"<div class='fh_profil_note'>" + (a.freqGhz ? "" : "Sans fréquence, F1 non évaluée. ") +
			"Relief corrigé de la courbure terrestre (k = " + num(a.k, 2) + ") ; dégagé si 60 % de F1 sont libres.</div>";
		fh.summary.innerHTML = pending ? "Analyse en cours…" : text;
	}

	// --- Choix de la bande du profil libre ---

	var input_freq = document.getElementById("input_freq");
	var select = L.DomUtil.create("select", "background", el._container);
	select.id = "select_band_fresnel";
	select.title = "Bande FH du bond étudié";
	select.style.cssText = "position:absolute;margin-left:475px;margin-top:9px;font-size:12px;display:none";
	select.innerHTML = "<option value=''>Bande…</option>" + BANDS.map(function (b) {
		return "<option value='" + b[1] + "'>" + b[0] + "</option>";
	}).join("");
	select.onchange = function () {
		if (!select.value) return;
		input_freq.value = select.value;
		profile_input_change();
	};

	// Sélecteur visible pour le profil libre seulement, celui d'une liaison étant figé.
	function syncBandSelect() {
		select.style.display = input_freq.readOnly ? "none" : "";
		var f = parseFloat(String(input_freq.value).replace(",", "."));
		var match = BANDS.filter(function (b) { return Math.abs(b[1] - f) < 0.05; })[0];
		select.value = match ? String(match[1]) : "";
	}
})();

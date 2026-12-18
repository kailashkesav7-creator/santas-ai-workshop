/* Layered SVG character. Original artwork drawn in code, one SVG group per layer, so each
   item can be swapped independently and instantly (no network). Output is built only from
   fixed strings keyed by catalogue ids: visitor text never reaches this markup. */
(function (root) {
  "use strict";
  var SKIN = "#f6c9a0";

  var tree = function (x, y, s, c) {
    return '<polygon points="' + x + ',' + y + ' ' + (x - 22 * s) + ',' + (y + 50 * s) + ' ' + (x + 22 * s) + ',' + (y + 50 * s) + '" fill="' + c + '"/>' +
      '<polygon points="' + x + ',' + (y + 22 * s) + ' ' + (x - 30 * s) + ',' + (y + 80 * s) + ' ' + (x + 30 * s) + ',' + (y + 80 * s) + '" fill="' + c + '"/>' +
      '<rect x="' + (x - 4 * s) + '" y="' + (y + 80 * s) + '" width="' + 8 * s + '" height="' + 14 * s + '" fill="#5b3a1e"/>';
  };
  var house = function (x, y, w, h, wall, roof) {
    return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + wall + '"/>' +
      '<polygon points="' + (x - 6) + ',' + y + ' ' + (x + w / 2) + ',' + (y - 28) + ' ' + (x + w + 6) + ',' + y + '" fill="' + roof + '"/>' +
      '<polygon points="' + (x - 6) + ',' + y + ' ' + (x + w / 2) + ',' + (y - 28) + ' ' + (x + w + 6) + ',' + y + '" fill="#fff" opacity=".35"/>' +
      '<rect x="' + (x + w / 2 - 7) + '" y="' + (y + h - 24) + '" width="14" height="24" fill="#5b3a1e"/>' +
      '<rect x="' + (x + 8) + '" y="' + (y + 10) + '" width="14" height="14" fill="#ffd54a"/>';
  };
  var stars = function () {
    var s = "", pts = [[30, 30], [80, 60], [140, 24], [210, 52], [262, 28], [250, 110], [40, 120], [180, 100], [110, 90]];
    pts.forEach(function (p) { s += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="1.8" fill="#fff" opacity=".9"/>'; });
    return s;
  };

  var BACKGROUNDS = {
    north_pole:
      '<rect width="300" height="420" fill="#10245c"/>' + stars() +
      '<ellipse cx="90" cy="110" rx="130" ry="28" fill="#3ddc97" opacity=".25"/><ellipse cx="200" cy="90" rx="110" ry="22" fill="#7b61ff" opacity=".25"/>' +
      '<rect y="330" width="300" height="90" fill="#e8f3ff"/><ellipse cx="150" cy="332" rx="200" ry="22" fill="#e8f3ff"/>' +
      '<rect x="248" y="190" width="10" height="150" fill="#fff"/><rect x="248" y="204" width="10" height="12" fill="#d62828"/><rect x="248" y="232" width="10" height="12" fill="#d62828"/><rect x="248" y="260" width="10" height="12" fill="#d62828"/><rect x="248" y="288" width="10" height="12" fill="#d62828"/>' +
      '<rect x="218" y="176" width="70" height="24" rx="4" fill="#8b5a2b"/><text x="253" y="193" font-size="11" text-anchor="middle" fill="#fff" font-family="sans-serif" font-weight="bold">NORTH POLE</text>',
    workshop:
      '<rect width="300" height="420" fill="#8b5a2b"/>' +
      '<g stroke="#6e4520" stroke-width="2"><line x1="0" y1="60" x2="300" y2="60"/><line x1="0" y1="120" x2="300" y2="120"/><line x1="0" y1="180" x2="300" y2="180"/><line x1="0" y1="240" x2="300" y2="240"/><line x1="0" y1="300" x2="300" y2="300"/></g>' +
      '<rect x="190" y="50" width="80" height="90" rx="6" fill="#a9d6ff" stroke="#5b3a1e" stroke-width="6"/><line x1="230" y1="50" x2="230" y2="140" stroke="#5b3a1e" stroke-width="4"/><circle cx="210" cy="80" r="2" fill="#fff"/><circle cx="250" cy="110" r="2" fill="#fff"/>' +
      '<rect x="20" y="150" width="100" height="8" fill="#5b3a1e"/><rect x="28" y="120" width="26" height="30" fill="#d62828"/><rect x="60" y="126" width="22" height="24" fill="#2a9d4a"/><circle cx="102" cy="138" r="12" fill="#f4c430"/>' +
      '<rect x="20" y="80" width="100" height="8" fill="#5b3a1e"/><rect x="30" y="52" width="28" height="28" fill="#3a7bd5"/><polygon points="82,80 98,52 114,80" fill="#d62828"/>' +
      '<rect y="340" width="300" height="80" fill="#5a3a1a"/><line x1="0" y1="340" x2="300" y2="340" stroke="#3e2711" stroke-width="3"/>',
    village:
      '<rect width="300" height="420" fill="#9ec9ff"/><circle cx="230" cy="64" r="26" fill="#fff6c8"/><circle cx="240" cy="58" r="24" fill="#9ec9ff"/>' +
      house(14, 230, 70, 70, "#c0392b", "#7b2d26") + house(206, 214, 80, 86, "#d4a373", "#5b3a1e") + house(100, 250, 56, 60, "#3a7bd5", "#2c3e50") +
      '<rect y="330" width="300" height="90" fill="#fff"/><ellipse cx="150" cy="332" rx="190" ry="20" fill="#fff"/>' +
      '<circle cx="40" cy="130" r="2" fill="#fff"/><circle cx="120" cy="90" r="2" fill="#fff"/><circle cx="170" cy="150" r="2" fill="#fff"/>',
    forest:
      '<rect width="300" height="420" fill="#17394a"/>' + stars() +
      tree(40, 170, 1.1, "#1f6f4a") + tree(250, 150, 1.2, "#1f6f4a") + tree(110, 200, 0.9, "#2a8a5c") + tree(195, 210, 1, "#2a8a5c") +
      '<g opacity=".9">' + tree(20, 250, 0.8, "#195a3d") + tree(280, 255, 0.8, "#195a3d") + '</g>' +
      '<rect y="335" width="300" height="85" fill="#eef6ff"/><ellipse cx="150" cy="337" rx="190" ry="18" fill="#eef6ff"/>'
  };

  // ---- body / clothing --------------------------------------------------
  function body(torso, arm, pants) {
    return '<rect x="118" y="278" width="28" height="96" rx="8" fill="' + pants + '"/><rect x="154" y="278" width="28" height="96" rx="8" fill="' + pants + '"/>' +
      '<rect x="108" y="150" width="84" height="138" rx="20" fill="' + torso + '"/>' +
      '<rect x="82" y="156" width="28" height="104" rx="14" fill="' + arm + '"/><rect x="190" y="156" width="28" height="104" rx="14" fill="' + arm + '"/>' +
      '<circle cx="96" cy="266" r="13" fill="' + SKIN + '"/><circle cx="204" cy="266" r="13" fill="' + SKIN + '"/>';
  }
  var CLOTHING = {
    none: body("#cfd8dc", "#cfd8dc", "#90a4ae"),
    santa_suit: body("#d62828", "#d62828", "#d62828") +
      '<rect x="146" y="150" width="8" height="138" fill="#fff"/><rect x="108" y="236" width="84" height="16" fill="#1c1c1c"/><rect x="141" y="233" width="18" height="22" rx="3" fill="#f4c430"/><rect x="146" y="238" width="8" height="12" fill="#1c1c1c"/>' +
      '<rect x="82" y="244" width="28" height="12" rx="4" fill="#fff"/><rect x="190" y="244" width="28" height="12" rx="4" fill="#fff"/>',
    elf_suit: body("#2a9d4a", "#2a9d4a", "#2a9d4a") +
      '<polygon points="108,150 192,150 178,176 164,156 150,178 136,156 122,176" fill="#d62828"/>' +
      '<rect x="118" y="300" width="28" height="10" fill="#d62828"/><rect x="154" y="300" width="28" height="10" fill="#d62828"/><rect x="118" y="330" width="28" height="10" fill="#d62828"/><rect x="154" y="330" width="28" height="10" fill="#d62828"/>' +
      '<rect x="108" y="238" width="84" height="12" fill="#8b5a2b"/><rect x="142" y="236" width="16" height="16" rx="2" fill="#f4c430"/>',
    reindeer_costume: body("#8b5a2b", "#8b5a2b", "#7a4a21") +
      '<ellipse cx="150" cy="226" rx="30" ry="40" fill="#e2c28f"/><circle cx="150" cy="190" r="3" fill="#5b3a1e"/>' +
      '<rect x="82" y="248" width="28" height="10" rx="4" fill="#e2c28f"/><rect x="190" y="248" width="28" height="10" rx="4" fill="#e2c28f"/>',
    snowman_outfit: body("#f8fbff", "#f8fbff", "#eef4fb") +
      '<circle cx="150" cy="186" r="5" fill="#222"/><circle cx="150" cy="214" r="5" fill="#222"/><circle cx="150" cy="242" r="5" fill="#222"/>' +
      '<path d="M108 170 Q150 190 192 170" stroke="#d9e6f5" stroke-width="3" fill="none"/>',
    christmas_sweater: body("#c1121f", "#c1121f", "#2f5d9f") +
      '<rect x="108" y="196" width="84" height="26" fill="#fff" opacity=".9"/>' +
      '<g stroke="#c1121f" stroke-width="2.5" stroke-linecap="round"><path d="M122 209h12M128 203v12M123 204l10 10M133 204l-10 10"/><path d="M144 209h12M150 203v12M145 204l10 10M155 204l-10 10"/><path d="M166 209h12M172 203v12M167 204l10 10M177 204l-10 10"/></g>' +
      '<rect x="108" y="282" width="84" height="8" fill="#fff"/><rect x="82" y="250" width="28" height="8" fill="#fff"/><rect x="190" y="250" width="28" height="8" fill="#fff"/>',
    winter_jacket: body("#2f7fd8", "#2f7fd8", "#2b3a4a") +
      '<g stroke="#1f5fa8" stroke-width="3"><line x1="108" y1="190" x2="192" y2="190"/><line x1="108" y1="222" x2="192" y2="222"/><line x1="108" y1="254" x2="192" y2="254"/><line x1="82" y1="190" x2="110" y2="190"/><line x1="190" y1="190" x2="218" y2="190"/></g>' +
      '<rect x="147" y="150" width="6" height="138" fill="#cfd8dc"/><rect x="108" y="146" width="84" height="12" rx="6" fill="#1f5fa8"/>'
  };

  // ---- footwear ----------------------------------------------------------
  function feet(f) { return f(114, false) + f(186, true); }
  var FOOTWEAR = {
    santa_boots: feet(function (x, m) {
      var cx = m ? x - 36 : x; // left foot spans x..x+36
      var dx = m ? 150 : 114;
      return '<rect x="' + dx + '" y="344" width="36" height="42" rx="8" fill="#1c1c1c"/><ellipse cx="' + (dx + (m ? 20 : 16)) + '" cy="388" rx="26" ry="10" fill="#1c1c1c"/><rect x="' + (dx - 2) + '" y="338" width="40" height="13" rx="6" fill="#fff"/>';
    }),
    elf_shoes:
      '<path d="M116 362 h30 v22 h-36 q-18 -2 -22 -16 q10 4 20 -2 q6 -4 8 -4z" fill="#2a9d4a"/><circle cx="90" cy="364" r="6" fill="#f4c430"/><rect x="116" y="360" width="30" height="8" fill="#d62828"/>' +
      '<path d="M154 362 h30 v-4 q2 0 8 4 q10 6 20 2 q-4 14 -22 16 h-36z" fill="#2a9d4a"/><circle cx="210" cy="364" r="6" fill="#f4c430"/><rect x="154" y="360" width="30" height="8" fill="#d62828"/>',
    snow_boots:
      '<rect x="114" y="346" width="36" height="40" rx="8" fill="#8b5a2b"/><ellipse cx="128" cy="388" rx="26" ry="10" fill="#6e4520"/><rect x="112" y="340" width="40" height="12" rx="6" fill="#d9d9d9"/><path d="M122 360h20M122 368h20M122 376h20" stroke="#fff" stroke-width="2"/>' +
      '<rect x="150" y="346" width="36" height="40" rx="8" fill="#8b5a2b"/><ellipse cx="172" cy="388" rx="26" ry="10" fill="#6e4520"/><rect x="148" y="340" width="40" height="12" rx="6" fill="#d9d9d9"/><path d="M158 360h20M158 368h20M158 376h20" stroke="#fff" stroke-width="2"/>'
  };
  var DEFAULT_SHOES = '<ellipse cx="132" cy="382" rx="22" ry="11" fill="#455a64"/><ellipse cx="168" cy="382" rx="22" ry="11" fill="#455a64"/>';

  // ---- head & face ---------------------------------------------------------
  var HEAD =
    '<circle cx="106" cy="108" r="8" fill="' + SKIN + '"/><circle cx="194" cy="108" r="8" fill="' + SKIN + '"/>' +
    '<rect x="138" y="136" width="24" height="20" fill="' + SKIN + '"/>' +
    '<circle cx="150" cy="104" r="44" fill="' + SKIN + '"/>' +
    '<path d="M106 100 Q108 56 150 54 Q192 56 194 100 Q176 80 150 80 Q124 80 106 100Z" fill="#5b3a1e"/>' +
    '<circle cx="134" cy="106" r="5" fill="#222"/><circle cx="166" cy="106" r="5" fill="#222"/><circle cx="136" cy="104" r="1.6" fill="#fff"/><circle cx="168" cy="104" r="1.6" fill="#fff"/>' +
    '<circle cx="124" cy="122" r="7" fill="#ff9aa2" opacity=".55"/><circle cx="176" cy="122" r="7" fill="#ff9aa2" opacity=".55"/>' +
    '<path d="M136 126 Q150 140 164 126" stroke="#a0453a" stroke-width="3.5" fill="none" stroke-linecap="round"/>';

  // ---- headwear -----------------------------------------------------------
  var HEADWEAR = {
    santa_hat: '<path d="M104 80 Q108 26 158 22 Q182 22 194 54 L196 80Z" fill="#d62828"/><rect x="98" y="70" width="104" height="18" rx="9" fill="#fff"/><circle cx="194" cy="52" r="11" fill="#fff"/>',
    elf_hat: '<path d="M106 82 Q120 40 156 6 Q150 40 196 82Z" fill="#2a9d4a"/><rect x="102" y="72" width="96" height="14" rx="7" fill="#d62828"/><circle cx="156" cy="6" r="8" fill="#f4c430"/><path d="M152 6h8" stroke="#b8860b" stroke-width="2"/>',
    antlers: '<g stroke="#7a4a21" stroke-width="7" fill="none" stroke-linecap="round"><path d="M122 66 Q104 44 108 16 M110 40 Q94 38 88 26 M114 54 Q128 44 130 32"/><path d="M178 66 Q196 44 192 16 M190 40 Q206 38 212 26 M186 54 Q172 44 170 32"/></g><circle cx="150" cy="116" r="9" fill="#e63946"/><circle cx="147" cy="113" r="3" fill="#fff" opacity=".6"/>',
    snowman_hat: '<rect x="112" y="34" width="76" height="46" fill="#1c1c1c"/><rect x="94" y="76" width="112" height="12" rx="6" fill="#1c1c1c"/><rect x="112" y="62" width="76" height="10" fill="#d62828"/><circle cx="178" cy="62" r="4" fill="#2a9d4a"/><circle cx="186" cy="62" r="3" fill="#d62828"/>',
    christmas_crown: '<path d="M108 80 L112 40 L132 60 L150 32 L168 60 L188 40 L192 80Z" fill="#f4c430" stroke="#c9961a" stroke-width="3" stroke-linejoin="round"/><circle cx="150" cy="62" r="5" fill="#d62828"/><circle cx="130" cy="70" r="4" fill="#3a7bd5"/><circle cx="170" cy="70" r="4" fill="#2a9d4a"/><circle cx="112" cy="40" r="4" fill="#fff"/><circle cx="188" cy="40" r="4" fill="#fff"/><circle cx="150" cy="32" r="4" fill="#fff"/>'
  };

  // ---- accessories ---------------------------------------------------------
  var ACCESSORIES = {
    glasses: '<g fill="#fff" fill-opacity=".2" stroke="#2b2b2b" stroke-width="3.5"><circle cx="134" cy="106" r="14"/><circle cx="166" cy="106" r="14"/></g><path d="M148 106h4M120 104l-12-4M180 104l12-4" stroke="#2b2b2b" stroke-width="3.5"/>',
    sunglasses: '<rect x="118" y="96" width="30" height="20" rx="8" fill="#111"/><rect x="152" y="96" width="30" height="20" rx="8" fill="#111"/><path d="M148 102h4M118 100l-12-3M182 100l12-3" stroke="#111" stroke-width="4"/><path d="M123 100l8 0M157 100l8 0" stroke="#fff" stroke-width="2" opacity=".5"/>',
    scarf: '<rect x="110" y="142" width="80" height="22" rx="11" fill="#d62828"/><rect x="128" y="142" width="9" height="22" fill="#fff"/><rect x="152" y="142" width="9" height="22" fill="#fff"/><rect x="174" y="142" width="9" height="22" fill="#fff"/>' +
      '<rect x="160" y="156" width="24" height="70" rx="8" fill="#d62828"/><rect x="160" y="176" width="24" height="9" fill="#fff"/><rect x="160" y="200" width="24" height="9" fill="#fff"/><path d="M164 226v10M172 226v10M180 226v10" stroke="#fff" stroke-width="3" stroke-linecap="round"/>',
    bells: '<g fill="#f4c430" stroke="#b8860b" stroke-width="1.5"><circle cx="96" cy="250" r="8"/><circle cx="204" cy="250" r="8"/><circle cx="150" cy="176" r="9"/></g><g stroke="#b8860b" stroke-width="2"><path d="M91 252h10M199 252h10M145 178h10"/></g><path d="M110 164 Q150 186 190 164" stroke="#2a9d4a" stroke-width="3" fill="none"/>',
    gloves: '<g fill="#c1121f"><circle cx="96" cy="268" r="16"/><circle cx="204" cy="268" r="16"/></g><g fill="#fff"><rect x="82" y="250" width="28" height="9" rx="4"/><rect x="190" y="250" width="28" height="9" rx="4"/></g>',
    ornaments: '<g stroke="#f4c430" stroke-width="1.5"><path d="M126 178v10M150 200v12M174 182v10"/></g><circle cx="126" cy="198" r="10" fill="#d62828"/><circle cx="150" cy="222" r="11" fill="#3a7bd5"/><circle cx="174" cy="202" r="10" fill="#f4c430"/><circle cx="122" cy="194" r="3" fill="#fff" opacity=".6"/><circle cx="146" cy="218" r="3" fill="#fff" opacity=".6"/><circle cx="170" cy="198" r="3" fill="#fff" opacity=".6"/>'
  };

  var ACC_ORDER = ["scarf", "bells", "ornaments", "gloves", "glasses", "sunglasses"];

  function pick(map, id, fallback) { return Object.prototype.hasOwnProperty.call(map, id) ? map[id] : (fallback || ""); }

  /** Returns a complete <svg> string for the outfit. Unknown ids are ignored. */
  function render(o) {
    o = o || {};
    var acc = Array.isArray(o.accessories) ? o.accessories : [];
    var layers =
      '<g data-layer="background">' + pick(BACKGROUNDS, o.backgrounds, BACKGROUNDS.north_pole) + '</g>' +
      '<g data-layer="clothing">' + pick(CLOTHING, o.clothing, CLOTHING.none) + '</g>' +
      '<g data-layer="footwear">' + pick(FOOTWEAR, o.footwear, DEFAULT_SHOES) + '</g>' +
      '<g data-layer="head">' + HEAD + '</g>' +
      '<g data-layer="accessories">' + ACC_ORDER.filter(function (a) { return acc.indexOf(a) !== -1; }).map(function (a) { return pick(ACCESSORIES, a); }).join("") + '</g>' +
      '<g data-layer="headwear">' + pick(HEADWEAR, o.headwear) + '</g>';
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 420" role="img" aria-label="Your Christmas character">' + layers + '</svg>';
  }

  root.Avatar = { render: render, layerNames: ["background", "clothing", "footwear", "head", "accessories", "headwear"] };
})(typeof window !== "undefined" ? window : globalThis);

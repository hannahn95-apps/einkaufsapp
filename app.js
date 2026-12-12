/* Einkaufsliste – App-Code. Liegt bewusst in einer eigenen Datei: So kann die Seite per Content-Security-Policy
   jedes eingeschleuste Skript blockieren (nur Skripte von dieser Adresse laufen). */
(function(){
"use strict";

/* ---------- Sprache ----------
   Deutsch ist die Grundsprache im Code. Für Englisch liefert lang/en.js Wörterbuch, Artikel-Wortschatz,
   Mengenangaben und Supermarktketten. Die Oberfläche wird beim Anzeigen übersetzt (Texte in Elementen mit
   translate="no", z. B. Artikelnamen, bleiben unverändert). Umschalten in den Einstellungen lädt die App neu. */
const LANG_SET = (()=>{ try{ const v = JSON.parse(localStorage.getItem("ezettel.v1.lang") || "null"); return v === "de" || v === "en" ? v : ""; }catch(e){ return ""; } })();
const EN = ((LANG_SET || (/^de\b/i.test(navigator.language || "de") ? "de" : "en")) === "en" && window.I18N_EN) ? window.I18N_EN : null;
const LANG = EN ? "en" : "de";
const LOCALE = EN ? (/^en-us/i.test(navigator.language || "") ? "en-US" : "en-GB") : "de-DE";
const CURRENCY = EN ? (LOCALE === "en-US" ? "USD" : (/^en-(ie|mt|cy)/i.test(navigator.language || "") ? "EUR" : "GBP")) : "EUR";
const DEC = EN ? "." : ",";
document.documentElement.lang = LANG;
/* Übersetzen: genaue Treffer im Wörterbuch, sonst Muster (für Texte mit Zahlen/Namen) */
const TR_CACHE = new Map();
function tr(s){
  if (!EN || s == null) return s;
  s = String(s);
  const k = s.replace(/\s+/g, " ").trim();
  if (!k || !/[A-Za-zÄÖÜäöüß]/.test(k)) return s;
  let out = TR_CACHE.get(k);
  if (out === undefined){
    out = trOne(k);
    // Zusammengesetzt mit „ · “ (z. B. „Aktiv · verbunden“): Teile einzeln übersetzen
    if (out === undefined && k.includes(" · ")){
      const parts = k.split(" · "), tp = parts.map(x=>trOne(x));
      if (tp.some(x=>x !== undefined)) out = parts.map((x, i)=>tp[i] !== undefined ? tp[i] : x).join(" · ");
    }
    if (out === undefined){ out = null; if (window.__trMiss) window.__trMiss.add(k); }
    TR_CACHE.set(k, out);
  }
  if (out == null) return s;
  return s.match(/^\s*/)[0] + out + s.match(/\s*$/)[0];
}
function trOne(k){
  let out = EN.dict[k];
  if (out !== undefined) return out;
  for (const [re, rp] of EN.re){ re.lastIndex = 0; if (re.test(k)){ re.lastIndex = 0; return k.replace(re, rp); } }
  return undefined;
}
const TR_ATTRS = ["placeholder", "aria-label", "title"];
function trEl(el){
  if (!EN || !el || (el.closest && el.closest('[translate="no"]'))) return;
  for (const a of TR_ATTRS) if (el.hasAttribute && el.hasAttribute(a)){ const v = el.getAttribute(a), t = tr(v); if (t !== v) el.setAttribute(a, t); }
}
function trTree(root){
  if (!EN || !root) return;
  if (root.nodeType === 3){ const p = root.parentElement; if (p && !p.closest('[translate="no"]') && !/^(SCRIPT|STYLE|TEXTAREA)$/.test(p.tagName)){ const t = tr(root.nodeValue); if (t !== root.nodeValue) root.nodeValue = t; } return; }
  if (root.nodeType !== 1 || /^(SCRIPT|STYLE)$/.test(root.tagName) || root.getAttribute("translate") === "no") return;
  if (root.tagName === "TEXTAREA"){ trEl(root); return; }
  trEl(root);
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {acceptNode: n=>{
    if (n.nodeType === 1){
      if (n.tagName === "TEXTAREA"){ trEl(n); return NodeFilter.FILTER_REJECT; }   // Platzhalter ja, Inhalt nein
      return (n.getAttribute("translate") === "no" || /^(SCRIPT|STYLE)$/.test(n.tagName)) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
    }
    return NodeFilter.FILTER_ACCEPT;
  }});
  let n; while ((n = w.nextNode())){
    if (n.nodeType === 1) trEl(n);
    else { const t = tr(n.nodeValue); if (t !== n.nodeValue) n.nodeValue = t; }
  }
}
if (EN){
  const mf = document.querySelector('link[rel="manifest"]'); if (mf) mf.setAttribute("href", "manifest-en.webmanifest");
  const at = document.querySelector('meta[name="apple-mobile-web-app-title"]'); if (at) at.setAttribute("content", "Shopping List");
  trTree(document.body); document.title = tr(document.title);
  new MutationObserver(ms=>{
    for (const m of ms){
      if (m.type === "childList") m.addedNodes.forEach(trTree);
      else if (m.type === "characterData") trTree(m.target);
      else if (m.type === "attributes") trEl(m.target);
    }
  }).observe(document.body, {childList:true, subtree:true, characterData:true, attributes:true, attributeFilter:TR_ATTRS});
}

/* ---------- Kategorien & Märkte ----------
   Drei Markt-Arten mit eigenen Kategorien: Supermarkt (lm), Drogerie (drog), Baumarkt (bau).
   "sonst" (Sonstiges) gibt es in allen. Artikel merken sich ihre Kategorie; passt sie nicht zur
   Art des gewählten Markts, wird sie für die Anzeige neu erkannt. */
const TYPES = {"lm": "Supermärkte", "drog": "Drogerien", "bau": "Baumärkte", "getr": "Getränkemärkte", "apo": "Apotheken", "tierb": "Tierbedarf", "moebel": "Möbel & Wohnen", "elek": "Elektronik", "rest": "Restposten & Kaufhaus", "intl": "Asia & international", "garten": "Gartencenter", "wmarkt": "Wochenmarkt & Fachgeschäfte"};
const CATS = {
  // Supermarkt
  obst:{l:"Obst & Gemüse",t:"lm"}, brot:{l:"Brot & Backwaren",t:"lm"}, kuehl:{l:"Milch, Käse & Eier",t:"lm"},
  feinkost:{l:"Kühlregal & Feinkost",t:"lm"}, fleisch:{l:"Fleisch, Wurst & Fisch",t:"lm"}, tk:{l:"Tiefkühl",t:"lm"},
  nudeln:{l:"Nudeln, Reis & Beilagen",t:"lm"}, backen:{l:"Backen & Mehl",t:"lm"}, gewuerz:{l:"Gewürze, Öl & Essig",t:"lm"},
  konserven:{l:"Konserven & Saucen",t:"lm"}, international:{l:"Asia & International",t:"lm"},
  fruehstueck:{l:"Frühstück, Kaffee & Tee",t:"lm"}, suess:{l:"Süßigkeiten & Kekse",t:"lm"}, knabber:{l:"Chips, Nüsse & Knabbereien",t:"lm"},
  getraenke:{l:"Getränke",t:"lm"}, alkohol:{l:"Bier, Wein & Spirituosen",t:"lm"},
  drogerie:{l:"Drogerie",t:"lm"}, haushalt:{l:"Haushalt",t:"lm"}, nonfood:{l:"Non-Food & Saison",t:"lm"},
  baby:{l:"Baby & Kind",t:"lm"}, tier:{l:"Tierbedarf",t:"lm"},
  // Drogerie
  d_gesicht:{l:"Gesicht & Make-up",t:"drog"}, d_haar:{l:"Haarpflege",t:"drog"}, d_koerper:{l:"Körperpflege & Dusche",t:"drog"},
  d_zahn:{l:"Zahnpflege",t:"drog"}, d_rasur:{l:"Rasur & Enthaarung",t:"drog"}, d_hyg:{l:"Damenhygiene",t:"drog"},
  d_gesund:{l:"Gesundheit & Vitamine",t:"drog"}, d_baby:{l:"Babypflege & Windeln",t:"drog"}, d_haushalt:{l:"Waschen & Putzen",t:"drog"},
  d_papier:{l:"Papierwaren",t:"drog"}, d_food:{l:"Lebensmittel & Getränke",t:"drog"}, d_tier:{l:"Tiernahrung & -pflege",t:"drog"},
  d_foto:{l:"Foto, Geschenke & Saison",t:"drog"},
  // Baumarkt
  b_garten:{l:"Garten & Pflanzen",t:"bau"}, b_werkzeug:{l:"Werkzeug",t:"bau"}, b_befest:{l:"Schrauben, Dübel & Kleber",t:"bau"},
  b_elektro:{l:"Elektro & Licht",t:"bau"}, b_farbe:{l:"Farben, Lacke & Malerbedarf",t:"bau"}, b_sanitaer:{l:"Sanitär & Bad",t:"bau"},
  b_holz:{l:"Holz & Platten",t:"bau"}, b_bau:{l:"Baustoffe",t:"bau"}, b_boden:{l:"Boden & Fliesen",t:"bau"},
  b_tuer:{l:"Beschläge, Türen & Fenster",t:"bau"}, b_haushalt:{l:"Haushalt & Aufbewahrung",t:"bau"}, b_auto:{l:"Auto & Fahrrad",t:"bau"},
  // Getränkemärkte
  g_leergut:{l:"Leergut & Pfand",t:"getr"}, g_wasser:{l:"Wasser",t:"getr"}, g_saft:{l:"Saft & Schorle",t:"getr"}, g_soft:{l:"Softdrinks & Energy",t:"getr"}, g_bier:{l:"Bier",t:"getr"}, g_bierfrei:{l:"Alkoholfreies & Radler",t:"getr"}, g_wein:{l:"Wein & Sekt",t:"getr"}, g_spirit:{l:"Spirituosen & Likör",t:"getr"}, g_mixer:{l:"Sirup & Mixgetränke",t:"getr"}, g_zub:{l:"Eis, Becher & Knabbern",t:"getr"},
  // Apotheken
  a_rezept:{l:"Rezepte & Bestellungen",t:"apo"}, a_schmerz:{l:"Schmerz & Fieber",t:"apo"}, a_erkaelt:{l:"Erkältung & Husten",t:"apo"}, a_magen:{l:"Magen & Verdauung",t:"apo"}, a_allergie:{l:"Allergie & Augen",t:"apo"}, a_haut:{l:"Haut & Wunden",t:"apo"}, a_verband:{l:"Verbandsmaterial & Pflaster",t:"apo"}, a_vit:{l:"Vitamine & Nahrungsergänzung",t:"apo"}, a_baby:{l:"Baby, Kind & Schwangerschaft",t:"apo"}, a_geraete:{l:"Messgeräte & Hilfsmittel",t:"apo"}, a_pflege:{l:"Pflege & Kosmetik",t:"apo"},
  // Tierbedarf
  t_hund:{l:"Hund – Futter & Snacks",t:"tierb"}, t_hundzub:{l:"Hund – Zubehör & Spielzeug",t:"tierb"}, t_katze:{l:"Katze – Futter & Snacks",t:"tierb"}, t_katzezub:{l:"Katze – Streu & Zubehör",t:"tierb"}, t_klein:{l:"Kleintier",t:"tierb"}, t_vogel:{l:"Vogel",t:"tierb"}, t_aqua:{l:"Aquarium & Terrarium",t:"tierb"}, t_pflege:{l:"Pflege & Gesundheit",t:"tierb"},
  // Möbel & Wohnen
  m_wohnen:{l:"Wohnzimmer & Sofas",t:"moebel"}, m_buero:{l:"Arbeitszimmer",t:"moebel"}, m_kueche:{l:"Küche & Essen",t:"moebel"}, m_schlaf:{l:"Schlafzimmer & Matratzen",t:"moebel"}, m_kinder:{l:"Kinderzimmer",t:"moebel"}, m_kochen:{l:"Kochen & Tisch",t:"moebel"}, m_textil:{l:"Textilien & Teppiche",t:"moebel"}, m_bad:{l:"Bad",t:"moebel"}, m_aufbew:{l:"Aufbewahrung & Ordnung",t:"moebel"}, m_licht:{l:"Lampen & Beleuchtung",t:"moebel"}, m_deko:{l:"Deko, Bilder & Rahmen",t:"moebel"}, m_pflanzen:{l:"Pflanzen & Töpfe",t:"moebel"}, m_food:{l:"Bistro & Lebensmittel",t:"moebel"},
  // Elektronik
  e_handy:{l:"Handy & Zubehör",t:"elek"}, e_pc:{l:"Computer & Zubehör",t:"elek"}, e_tv:{l:"TV & Audio",t:"elek"}, e_foto:{l:"Kamera & Foto",t:"elek"}, e_gaming:{l:"Gaming",t:"elek"}, e_gross:{l:"Haushalts-Großgeräte",t:"elek"}, e_klein:{l:"Küchen-Kleingeräte",t:"elek"}, e_pflege:{l:"Körperpflege-Geräte",t:"elek"}, e_kabel:{l:"Kabel, Batterien & Speicher",t:"elek"}, e_smart:{l:"Smart Home",t:"elek"}, e_medien:{l:"Filme, Musik & Software",t:"elek"},
  // Restposten & Kaufhaus
  r_deko:{l:"Deko & Wohnen",t:"rest"}, r_haushalt:{l:"Haushalt & Küche",t:"rest"}, r_schreib:{l:"Schreibwaren & Basteln",t:"rest"}, r_spiel:{l:"Spielzeug",t:"rest"}, r_party:{l:"Party & Geschenke",t:"rest"}, r_drog:{l:"Drogerie & Kosmetik",t:"rest"}, r_food:{l:"Süßes & Snacks",t:"rest"}, r_textil:{l:"Textilien",t:"rest"}, r_elek:{l:"Elektro & Batterien",t:"rest"}, r_garten:{l:"Garten & Saison",t:"rest"},
  // Asia & international
  i_frisch:{l:"Obst, Gemüse & Kräuter",t:"intl"}, i_reis:{l:"Reis & Nudeln",t:"intl"}, i_sauce:{l:"Saucen & Pasten",t:"intl"}, i_gewuerz:{l:"Gewürze",t:"intl"}, i_konserv:{l:"Konserven & Hülsenfrüchte",t:"intl"}, i_kuehl:{l:"Kühlregal",t:"intl"}, i_tk:{l:"Tiefkühl & Dumplings",t:"intl"}, i_fleisch:{l:"Fleisch & Fisch",t:"intl"}, i_brot:{l:"Brot & Teig",t:"intl"}, i_snack:{l:"Snacks & Süßes",t:"intl"}, i_getr:{l:"Getränke & Tee",t:"intl"},
  // Gartencenter
  gc_zimmer:{l:"Zimmerpflanzen",t:"garten"}, gc_balkon:{l:"Balkon- & Beetpflanzen",t:"garten"}, gc_kraeuter:{l:"Kräuter & Gemüsepflanzen",t:"garten"}, gc_baum:{l:"Bäume, Sträucher & Hecken",t:"garten"}, gc_saat:{l:"Saatgut & Blumenzwiebeln",t:"garten"}, gc_erde:{l:"Erde, Dünger & Pflanzenschutz",t:"garten"}, gc_topf:{l:"Töpfe & Kübel",t:"garten"}, gc_geraet:{l:"Gartengeräte & Bewässerung",t:"garten"}, gc_teich:{l:"Teich",t:"garten"}, gc_deko:{l:"Deko & Saison",t:"garten"}, gc_tier:{l:"Tier & Vogel",t:"garten"},
  // Wochenmarkt & Fachgeschäfte
  w_gemuese:{l:"Gemüsestand",t:"wmarkt"}, w_obst:{l:"Obststand",t:"wmarkt"}, w_baecker:{l:"Bäcker",t:"wmarkt"}, w_metzger:{l:"Metzger",t:"wmarkt"}, w_kaese:{l:"Käse & Molkerei",t:"wmarkt"}, w_fisch:{l:"Fisch",t:"wmarkt"}, w_eier:{l:"Eier & Geflügel",t:"wmarkt"}, w_blumen:{l:"Blumen",t:"wmarkt"}, w_feinkost:{l:"Oliven & Feinkost",t:"wmarkt"}, w_hof:{l:"Honig, Marmelade & Hofladen",t:"wmarkt"},
  sonst:{l:"Sonstiges",t:"*"}
};
const DE_CAT_LABELS = {}; for (const c in CATS) DE_CAT_LABELS[c] = CATS[c].l;
if (EN){ for (const c in EN.cats) if (CATS[c]) CATS[c].l = EN.cats[c]; Object.assign(TYPES, EN.types); }
const catsOf = type => Object.keys(CATS).filter(c=>CATS[c].t === type);
/* Grobe Bereiche für die Standard-Ansicht „Bereiche“: Jede Einkaufsliste ist in Supermarkt, Drogerie und Baumarkt aufgeteilt.
   Im Supermarkt gibt es nur wenige, grobe Bereiche – so landet kaum noch etwas „falsch“. Drogerie und Baumarkt sind nicht unterteilt.
   Die feinen Kategorien werden weiter im Hintergrund erkannt und nur auf diese Bereiche abgebildet;
   die genaue Reihenfolge im Laden lernt die App über die einzelnen Artikel (Abhaken, „Einzelne Artikel anpassen“). */
const GROUPS = {
  lm: [["g_obst","Obst & Gemüse",["obst"]], ["g_brot","Brot & Backwaren",["brot"]],
       ["g_kuehl","Kühlregal, Fleisch & Wurst",["kuehl","feinkost","fleisch"]],
       ["g_vorrat","Vorrat (Nudeln, Konserven, Backen, Frühstück)",["nudeln","backen","gewuerz","konserven","international","fruehstueck"]],
       ["g_suess","Süßes & Snacks",["suess","knabber"]], ["g_getr","Getränke",["getraenke","alkohol"]],
       ["g_tk","Tiefkühl",["tk"]], ["g_haus","Haushalt & Sonstiges",["haushalt","drogerie","nonfood","baby","tier","sonst"]]],
  drog: [["g_drog","Drogerie",null]],
  bau:  [["g_bau","Baumarkt",null]]
};
const GROB_TYPES = Object.keys(GROUPS);
const GROUP_OF = {};
for (const t in GROUPS){
  GROUP_OF[t] = {};
  for (const g of GROUPS[t]){
    CATS[g[0]] = {l:(EN && EN.cats[g[0]]) || g[1], t:t + "_g"}; DE_CAT_LABELS[g[0]] = g[1];
    for (const c of (g[2] || catsOf(t).concat("sonst"))) GROUP_OF[t][c] = g[0];
  }
}
const BUILTIN = [
  {id:"standard",name:"Supermarkt (Standard)",type:"lm",order:["obst", "brot", "kuehl", "feinkost", "fleisch", "nudeln", "backen", "gewuerz", "konserven", "international", "fruehstueck", "suess", "knabber", "getraenke", "alkohol", "drogerie", "haushalt", "baby", "tier", "nonfood", "tk", "sonst"]},
  {id:"aldi",name:"Aldi",type:"lm",order:["obst", "brot", "nudeln", "backen", "gewuerz", "konserven", "international", "fruehstueck", "suess", "knabber", "drogerie", "haushalt", "baby", "tier", "nonfood", "getraenke", "alkohol", "kuehl", "feinkost", "fleisch", "tk", "sonst"]},
  {id:"lidl",name:"Lidl",type:"lm",order:["obst", "brot", "kuehl", "feinkost", "fleisch", "nudeln", "backen", "gewuerz", "konserven", "international", "fruehstueck", "suess", "knabber", "getraenke", "alkohol", "drogerie", "haushalt", "baby", "tier", "nonfood", "tk", "sonst"]},
  {id:"rewe",name:"Rewe",type:"lm",order:["obst", "brot", "fleisch", "kuehl", "feinkost", "nudeln", "backen", "gewuerz", "konserven", "international", "fruehstueck", "suess", "knabber", "drogerie", "haushalt", "baby", "tier", "nonfood", "getraenke", "alkohol", "tk", "sonst"]},
  {id:"edeka",name:"Edeka",type:"lm",order:["obst", "fleisch", "kuehl", "feinkost", "nudeln", "backen", "gewuerz", "konserven", "international", "fruehstueck", "suess", "knabber", "baby", "tier", "drogerie", "haushalt", "nonfood", "getraenke", "alkohol", "tk", "brot", "sonst"]},
  {id:"kaufland",name:"Kaufland",type:"lm",order:["obst", "kuehl", "feinkost", "fleisch", "brot", "nudeln", "backen", "gewuerz", "konserven", "international", "fruehstueck", "suess", "knabber", "getraenke", "alkohol", "drogerie", "haushalt", "baby", "tier", "nonfood", "tk", "sonst"]},
  {id:"penny",name:"Penny",type:"lm",order:["obst", "brot", "kuehl", "feinkost", "fleisch", "nudeln", "backen", "gewuerz", "konserven", "international", "fruehstueck", "suess", "knabber", "drogerie", "haushalt", "getraenke", "alkohol", "baby", "tier", "nonfood", "tk", "sonst"]},
  {id:"netto",name:"Netto",type:"lm",order:["obst", "brot", "nudeln", "backen", "gewuerz", "konserven", "international", "fruehstueck", "suess", "knabber", "getraenke", "alkohol", "drogerie", "haushalt", "baby", "tier", "nonfood", "kuehl", "feinkost", "fleisch", "tk", "sonst"]},
  {id:"norma",name:"Norma",type:"lm",order:["obst", "brot", "nudeln", "backen", "gewuerz", "konserven", "international", "fruehstueck", "suess", "knabber", "drogerie", "haushalt", "baby", "tier", "nonfood", "getraenke", "alkohol", "kuehl", "feinkost", "fleisch", "tk", "sonst"]},
  {id:"globus",name:"Globus",type:"lm",order:["obst", "brot", "fleisch", "kuehl", "feinkost", "tk", "nudeln", "backen", "gewuerz", "konserven", "international", "fruehstueck", "suess", "knabber", "getraenke", "alkohol", "drogerie", "haushalt", "baby", "tier", "nonfood", "sonst"]},
  {id:"marktkauf",name:"Marktkauf",type:"lm",order:["obst", "brot", "kuehl", "feinkost", "fleisch", "nudeln", "backen", "gewuerz", "konserven", "international", "fruehstueck", "suess", "knabber", "getraenke", "alkohol", "drogerie", "haushalt", "baby", "tier", "nonfood", "tk", "sonst"]},
  {id:"tegut",name:"tegut",type:"lm",order:["obst", "brot", "kuehl", "feinkost", "fleisch", "nudeln", "backen", "gewuerz", "konserven", "international", "fruehstueck", "suess", "knabber", "drogerie", "haushalt", "baby", "tier", "getraenke", "alkohol", "nonfood", "tk", "sonst"]},
  {id:"hit",name:"HIT",type:"lm",order:["obst", "brot", "fleisch", "kuehl", "feinkost", "nudeln", "backen", "gewuerz", "konserven", "international", "fruehstueck", "suess", "knabber", "drogerie", "haushalt", "baby", "tier", "nonfood", "getraenke", "alkohol", "tk", "sonst"]},
  {id:"famila",name:"famila",type:"lm",order:["obst", "brot", "kuehl", "feinkost", "fleisch", "nudeln", "backen", "gewuerz", "konserven", "international", "fruehstueck", "suess", "knabber", "getraenke", "alkohol", "drogerie", "haushalt", "baby", "tier", "nonfood", "tk", "sonst"]},
  {id:"alnatura",name:"Alnatura",type:"lm",order:["obst", "brot", "kuehl", "feinkost", "nudeln", "backen", "gewuerz", "konserven", "international", "fruehstueck", "suess", "knabber", "getraenke", "alkohol", "drogerie", "haushalt", "baby", "tk", "fleisch", "tier", "nonfood", "sonst"]},
  {id:"denns",name:"denn's Biomarkt",type:"lm",order:["obst", "brot", "kuehl", "feinkost", "fleisch", "nudeln", "backen", "gewuerz", "konserven", "international", "fruehstueck", "suess", "knabber", "getraenke", "alkohol", "drogerie", "haushalt", "baby", "tier", "tk", "nonfood", "sonst"]},
  {id:"drog_std",name:"Drogerie (Standard)",type:"drog",order:["d_foto","d_gesicht","d_haar","d_koerper","d_rasur","d_zahn","d_hyg","d_gesund","d_baby","d_haushalt","d_papier","d_food","d_tier","sonst"]},
  {id:"dm",name:"dm",type:"drog",order:["d_foto","d_gesicht","d_haar","d_koerper","d_rasur","d_zahn","d_hyg","d_gesund","d_food","d_baby","d_haushalt","d_papier","d_tier","sonst"]},
  {id:"rossmann",name:"Rossmann",type:"drog",order:["d_foto","d_gesicht","d_haar","d_koerper","d_zahn","d_rasur","d_hyg","d_gesund","d_baby","d_food","d_tier","d_haushalt","d_papier","sonst"]},
  {id:"mueller",name:"Müller",type:"drog",order:["d_gesicht","d_haar","d_koerper","d_rasur","d_zahn","d_hyg","d_gesund","d_baby","d_haushalt","d_papier","d_food","d_tier","d_foto","sonst"]},
  {id:"bau_std",name:"Baumarkt (Standard)",type:"bau",order:["b_garten","b_haushalt","b_farbe","b_werkzeug","b_befest","b_tuer","b_elektro","b_sanitaer","b_boden","b_holz","b_bau","b_auto","sonst"]},
  {id:"obi",name:"OBI",type:"bau",order:["b_garten","b_haushalt","b_farbe","b_werkzeug","b_befest","b_tuer","b_elektro","b_sanitaer","b_boden","b_holz","b_bau","b_auto","sonst"]},
  {id:"hornbach",name:"Hornbach",type:"bau",order:["b_werkzeug","b_befest","b_tuer","b_elektro","b_farbe","b_sanitaer","b_boden","b_haushalt","b_auto","b_holz","b_bau","b_garten","sonst"]},
  {id:"bauhaus",name:"Bauhaus",type:"bau",order:["b_haushalt","b_elektro","b_werkzeug","b_befest","b_tuer","b_farbe","b_sanitaer","b_boden","b_auto","b_holz","b_bau","b_garten","sonst"]},
  {id:"toom",name:"toom",type:"bau",order:["b_garten","b_haushalt","b_farbe","b_werkzeug","b_befest","b_tuer","b_elektro","b_sanitaer","b_boden","b_holz","b_bau","b_auto","sonst"]},
  {id:"hagebau",name:"Hagebau",type:"bau",order:["b_garten","b_farbe","b_haushalt","b_werkzeug","b_befest","b_tuer","b_elektro","b_sanitaer","b_boden","b_holz","b_bau","b_auto","sonst"]},
  {id:"getr_std",name:"Getränkemarkt (Standard)",type:"getr",order:["g_leergut", "g_wasser", "g_saft", "g_soft", "g_bierfrei", "g_bier", "g_wein", "g_spirit", "g_mixer", "g_zub", "sonst"]},
  {id:"hoffmann",name:"Getränke Hoffmann",type:"getr",order:["g_leergut", "g_wasser", "g_saft", "g_soft", "g_bier", "g_bierfrei", "g_wein", "g_spirit", "g_mixer", "g_zub", "sonst"]},
  {id:"trinkgut",name:"trinkgut",type:"getr",order:["g_leergut", "g_bier", "g_bierfrei", "g_wasser", "g_saft", "g_soft", "g_wein", "g_spirit", "g_mixer", "g_zub", "sonst"]},
  {id:"fristo",name:"Fristo",type:"getr",order:["g_leergut", "g_wasser", "g_saft", "g_soft", "g_bier", "g_bierfrei", "g_wein", "g_spirit", "g_mixer", "g_zub", "sonst"]},
  {id:"apo_std",name:"Apotheke",type:"apo",order:["a_rezept", "a_schmerz", "a_erkaelt", "a_magen", "a_allergie", "a_haut", "a_verband", "a_vit", "a_baby", "a_geraete", "a_pflege", "sonst"]},
  {id:"tier_std",name:"Tierbedarf (Standard)",type:"tierb",order:["t_hund", "t_hundzub", "t_katze", "t_katzezub", "t_klein", "t_vogel", "t_aqua", "t_pflege", "sonst"]},
  {id:"fressnapf",name:"Fressnapf",type:"tierb",order:["t_hund", "t_hundzub", "t_katze", "t_katzezub", "t_klein", "t_vogel", "t_aqua", "t_pflege", "sonst"]},
  {id:"futterhaus",name:"Das Futterhaus",type:"tierb",order:["t_katze", "t_katzezub", "t_hund", "t_hundzub", "t_klein", "t_vogel", "t_aqua", "t_pflege", "sonst"]},
  {id:"ikea",name:"IKEA",type:"moebel",order:["m_wohnen", "m_buero", "m_kueche", "m_schlaf", "m_kinder", "m_kochen", "m_textil", "m_bad", "m_aufbew", "m_licht", "m_deko", "m_pflanzen", "m_food", "sonst"]},
  {id:"moebel_std",name:"Möbelhaus (Standard)",type:"moebel",order:["m_wohnen", "m_buero", "m_kueche", "m_schlaf", "m_kinder", "m_kochen", "m_textil", "m_bad", "m_aufbew", "m_licht", "m_deko", "m_pflanzen", "m_food", "sonst"]},
  {id:"jysk",name:"JYSK",type:"moebel",order:["m_textil", "m_schlaf", "m_aufbew", "m_wohnen", "m_kueche", "m_bad", "m_deko", "m_licht", "m_pflanzen", "m_buero", "m_kinder", "m_kochen", "m_food", "sonst"]},
  {id:"mediamarkt",name:"MediaMarkt",type:"elek",order:["e_handy", "e_pc", "e_tv", "e_foto", "e_gaming", "e_medien", "e_kabel", "e_smart", "e_pflege", "e_klein", "e_gross", "sonst"]},
  {id:"saturn",name:"Saturn",type:"elek",order:["e_tv", "e_gaming", "e_medien", "e_handy", "e_pc", "e_foto", "e_kabel", "e_smart", "e_pflege", "e_klein", "e_gross", "sonst"]},
  {id:"elek_std",name:"Elektronikmarkt (Standard)",type:"elek",order:["e_handy", "e_pc", "e_tv", "e_foto", "e_gaming", "e_gross", "e_klein", "e_pflege", "e_kabel", "e_smart", "e_medien", "sonst"]},
  {id:"action",name:"Action",type:"rest",order:["r_deko", "r_haushalt", "r_schreib", "r_party", "r_spiel", "r_drog", "r_food", "r_textil", "r_elek", "r_garten", "sonst"]},
  {id:"tedi",name:"TEDi",type:"rest",order:["r_party", "r_schreib", "r_deko", "r_haushalt", "r_spiel", "r_drog", "r_food", "r_textil", "r_elek", "r_garten", "sonst"]},
  {id:"woolworth",name:"Woolworth",type:"rest",order:["r_textil", "r_deko", "r_haushalt", "r_schreib", "r_spiel", "r_party", "r_drog", "r_food", "r_elek", "r_garten", "sonst"]},
  {id:"asia",name:"Asia-Markt",type:"intl",order:["i_frisch", "i_reis", "i_sauce", "i_gewuerz", "i_konserv", "i_snack", "i_getr", "i_kuehl", "i_tk", "i_fleisch", "i_brot", "sonst"]},
  {id:"tuerk",name:"Türkischer Supermarkt",type:"intl",order:["i_frisch", "i_brot", "i_kuehl", "i_fleisch", "i_reis", "i_konserv", "i_gewuerz", "i_sauce", "i_snack", "i_getr", "i_tk", "sonst"]},
  {id:"intl_std",name:"Internationaler Markt (Standard)",type:"intl",order:["i_frisch", "i_reis", "i_sauce", "i_gewuerz", "i_konserv", "i_kuehl", "i_tk", "i_fleisch", "i_brot", "i_snack", "i_getr", "sonst"]},
  {id:"dehner",name:"Dehner",type:"garten",order:["gc_deko", "gc_zimmer", "gc_topf", "gc_balkon", "gc_kraeuter", "gc_saat", "gc_erde", "gc_geraet", "gc_baum", "gc_teich", "gc_tier", "sonst"]},
  {id:"koelle",name:"Pflanzen-Kölle",type:"garten",order:["gc_zimmer", "gc_deko", "gc_topf", "gc_balkon", "gc_kraeuter", "gc_baum", "gc_saat", "gc_erde", "gc_geraet", "gc_teich", "gc_tier", "sonst"]},
  {id:"garten_std",name:"Gartencenter (Standard)",type:"garten",order:["gc_zimmer", "gc_balkon", "gc_kraeuter", "gc_baum", "gc_saat", "gc_erde", "gc_topf", "gc_geraet", "gc_teich", "gc_deko", "gc_tier", "sonst"]},
  {id:"wochenmarkt",name:"Wochenmarkt",type:"wmarkt",order:["w_gemuese", "w_obst", "w_baecker", "w_metzger", "w_kaese", "w_fisch", "w_eier", "w_blumen", "w_feinkost", "w_hof", "sonst"]},
  {id:"baecker",name:"Bäcker",type:"wmarkt",order:["w_baecker", "w_kaese", "w_eier", "w_hof", "w_gemuese", "w_obst", "w_metzger", "w_fisch", "w_feinkost", "w_blumen", "sonst"]},
  {id:"metzger",name:"Metzger",type:"wmarkt",order:["w_metzger", "w_eier", "w_kaese", "w_feinkost", "w_gemuese", "w_obst", "w_baecker", "w_fisch", "w_hof", "w_blumen", "sonst"]}
];

const KW_DE = {
  lm: {
    obst:"obst gemüse apfel äpfel banane bananen birne birnen orange orangen apfelsine apfelsinen mandarine mandarinen clementine clementinen grapefruit pampelmuse zitrone zitronen limette limetten trauben weintrauben beeren erdbeeren himbeeren heidelbeeren blaubeeren brombeeren johannisbeeren stachelbeeren cranberries kirschen sauerkirschen kiwi kiwis mango mangos ananas melone melonen wassermelone honigmelone cantaloupe pfirsich pfirsiche nektarine nektarinen aprikose aprikosen pflaume pflaumen zwetschgen zwetschen mirabellen feige feigen datteln granatapfel papaya maracuja passionsfrucht litschi litschis physalis kaki rhabarber avocado avocados kokosnuss quitte quitten salat salatkopf eisbergsalat kopfsalat rucola feldsalat römersalat lollo radicchio chicorée chicoree endivie babyspinat blattspinat spinat mangold gurke gurken salatgurke salatgurken minigurken tomate tomaten cherrytomaten kirschtomaten rispentomaten strauchtomaten fleischtomaten paprika paprikaschote paprikaschoten spitzpaprika peperoni chili chilis chilischoten zwiebel zwiebeln gemüsezwiebel schalotte schalotten frühlingszwiebel frühlingszwiebeln lauchzwiebeln knoblauch knoblauchzehen ingwer kurkumawurzel kartoffel kartoffeln speisekartoffeln drillinge süßkartoffel süßkartoffeln karotte karotten möhre möhren pastinake pastinaken petersilienwurzel petersilienwurzeln rote-bete sellerie knollensellerie staudensellerie stangensellerie fenchel brokkoli broccoli blumenkohl romanesco zucchini zucchinis aubergine auberginen kürbis hokkaido butternut butternutkürbis pilze champignons kräuterseitlinge pfifferlinge austernpilze shiitake steinpilze lauch porree kohl weißkohl rotkohl blaukraut wirsing spitzkohl rosenkohl grünkohl chinakohl pak-choi kohlrabi radieschen rettich meerrettich spargel grüner-spargel weißer-spargel grüne-bohnen buschbohnen stangenbohnen zuckerschoten zuckererbsen maiskolben okra artischocke artischocken topinambur kresse sprossen kräuter petersilie basilikum schnittlauch dill koriander suppengrün minze pfefferminze rosmarin thymian salbei estragon kerbel bärlauch obstsalat",
    brot:"brot brote brötchen semmel semmeln schrippe schrippen weckle wecken toast toastbrot vollkorntoast vollkornbrot roggenbrot mischbrot bauernbrot dinkelbrot sauerteigbrot weißbrot schwarzbrot graubrot körnerbrot eiweißbrot baguette baguettes ciabatta focaccia fladenbrot pita pitabrot bagel bagels croissant croissants laugenbrezel brezel brezeln brezn laugenstange laugenstangen laugenbrötchen laugenecken kuchen torte blechkuchen muffin muffins donut donuts berliner krapfen pfannkuchen plunder zimtschnecke zimtschnecken streuselkuchen bienenstich hefezopf stuten rosinenbrot rosinenbrötchen zwieback knäckebrot knäcke wrap wraps tortillas tortilla aufbackbrötchen toastbrötchen burgerbrötchen burgerbuns buns hotdogbrötchen pumpernickel brioche milchbrötchen sandwichbrot zopf",
    kuehl:"milch vollmilch h-milch frischmilch fettarme-milch laktosefreie-milch hafermilch haferdrink sojamilch sojadrink mandelmilch mandeldrink reisdrink buttermilch kefir ayran joghurt joghurts naturjoghurt fruchtjoghurt griechischer-joghurt trinkjoghurt skyr quark magerquark speisequark sahne schlagsahne schmand saure-sahne creme-fraiche crème-fraîche kochsahne sprühsahne butter süßrahmbutter margarine halbfettbutter kräuterbutter streichfett käse gouda emmentaler edamer tilsiter bergkäse butterkäse leerdammer cheddar mozzarella burrata parmesan grana pecorino feta hirtenkäse schafskäse halloumi frischkäse hüttenkäse körniger-frischkäse camembert brie gorgonzola ziegenkäse reibekäse streukäse scheibenkäse käsescheiben schmelzkäse mascarpone ricotta raclettekäse eier ei bioeier freilandeier pudding grießpudding milchreis dessert desserts sahnepudding götterspeise milchschnitte kinderriegel-kühl",
    feinkost:"frischhefe hefe teig blätterteig pizzateig quicheteig strudelteig flammkuchenteig mürbeteig hefeteig tortellini frische-pasta gnocchi schupfnudeln spätzle maultaschen tofu räuchertofu tempeh seitan hummus brotaufstrich tzatziki krautsalat kartoffelsalat nudelsalat fleischsalat eiersalat heringssalat thunfischsalat feinkostsalat veggie-burger veggieburger vegane-würstchen falafel fertigsalat salatmix salatschale antipasti grillkäse kräuterquark dips dip frühlingsquark obatzda",
    fleisch:"fleisch hack hackfleisch rinderhack gemischtes-hack hähnchen hähnchenbrust hähnchenbrustfilet hähnchenschenkel hähnchenkeulen hähnchenflügel chickenwings hühnchen huhn suppenhuhn pute putenbrust putenschnitzel putenhack schnitzel schweineschnitzel kalbsschnitzel steak steaks rumpsteak entrecote ribeye filet rinderfilet schweinefilet gulasch rindergulasch braten rinderbraten schweinebraten rouladen rinderrouladen nackensteak nackensteaks kotelett koteletts rippchen spareribs schweinebauch bauchfleisch geschnetzeltes lamm lammkeule lammkoteletts ente entenbrust gans wild reh hirsch bratwurst bratwürste grillwurst grillwürste würstchen würste wiener frankfurter bockwurst weißwurst weißwürste currywurst wiener-würstchen leberkäse fleischkäse frikadellen buletten fleischpflanzerl cevapcici wurst aufschnitt salami schinken kochschinken rohschinken parmaschinken serranoschinken speck bacon schinkenwürfel speckwürfel mortadella lyoner fleischwurst leberwurst teewurst mettwurst mett bierschinken cabanossi chorizo pastrami roastbeef sülze blutwurst fisch lachs räucherlachs lachsfilet forelle forellenfilet hering matjes bismarckhering makrele räuchermakrele kabeljau seelachs pangasius zander dorade wolfsbarsch thunfischsteak garnelen shrimps krabben scampi muscheln miesmuscheln tintenfisch calamari fischfilet backfisch rotbarsch scholle",
    tk:"tiefkühl tk tiefkühlpizza pizza pommes pommes-frites kroketten rösti wedges fischstäbchen schlemmerfilet eis eiscreme speiseeis eis-am-stiel stieleis eisbecher tiefkühlgemüse rahmspinat erbsen-möhren gemüsemischung kaisergemüse tiefkühlbeeren beerenmischung tiefkühlobst lasagne flammkuchen aufbackbaguette kräuterbaguette frühlingsrollen nuggets chicken-nuggets backcamembert blätterteigtaschen eiswürfel tiefkühlkräuter tk-kräuter fertigpizza tiefkühlbrötchen germknödel kaiserschmarrn",
    nudeln:"nudeln pasta spaghetti spaghettini penne fusilli farfalle rigatoni tagliatelle linguine makkaroni maccaroni lasagneplatten lasagneblätter cannelloni tortiglioni conchiglie orecchiette suppennudeln eiernudeln bandnudeln vollkornnudeln hörnchennudeln spirelli reis basmatireis jasminreis langkornreis risottoreis wildreis vollkornreis parboiled-reis kochbeutelreis couscous bulgur quinoa hirse polenta grieß hartweizengrieß linsen rote-linsen berglinsen kartoffelpüree püree kartoffelknödel semmelknödel klöße knödel instant-nudeln fertignudeln buchweizen amaranth graupen",
    backen:"mehl weizenmehl dinkelmehl roggenmehl vollkornmehl zucker puderzucker rohrzucker brauner-zucker vanillezucker gelierzucker hagelzucker kandiszucker backpulver natron trockenhefe speisestärke stärke maisstärke vanille vanilleschote vanilleextrakt backaroma bittermandelaroma backmischung kuchenmischung tortenguss gelatine agar-agar kakaopulver backkakao kuvertüre schokotropfen schokostreusel zuckerstreusel streusel mandeln gemahlene-mandeln mandelblättchen haselnüsse gemahlene-haselnüsse kokosraspeln rosinen sultaninen korinthen marzipan fondant lebensmittelfarbe muffinförmchen zitronat orangeat puddingpulver sahnesteif",
    gewuerz:"salz meersalz jodsalz pfeffer pfefferkörner gewürz gewürze paprikapulver edelsüß rosenscharf currypulver curry zimt muskat muskatnuss kreuzkümmel kümmel chiliflocken cayennepfeffer kurkuma lorbeer lorbeerblätter nelken knoblauchpulver zwiebelpulver oregano kräuter-der-provence italienische-kräuter brühe gemüsebrühe hühnerbrühe rinderbrühe fond bouillon würze flüssigwürze maggi gewürzmischung grillgewürz pizzagewürz gyrosgewürz öl olivenöl rapsöl sonnenblumenöl kokosöl sesamöl leinöl walnussöl kürbiskernöl bratöl speiseöl essig balsamico balsamessig apfelessig weißweinessig kräuteressig essigessenz zitronensaft",
    konserven:"dose dosen konserve konserven mais bohnen kidneybohnen weiße-bohnen baked-beans kichererbsen erbsen passata tomatenmark gehackte-tomaten passierte-tomaten geschälte-tomaten tomaten-dose tomaten-aus-der-dose dosentomaten pizzatomaten stückige-tomaten tomatensauce tomatensoße soße sauce saucen bratensoße bratensauce hollandaise sauce-hollandaise ketchup tomatenketchup mayo mayonnaise remoulade senf mostrich grillsauce barbecuesauce bbq-sauce currysauce knoblauchsauce pesto thunfisch sardinen ölsardinen fischkonserve heringsfilets fertiggericht fertiggerichte suppe suppen eintopf ravioli sauerkraut gewürzgurken essiggurken cornichons oliven kapern rote-bete-glas apfelmus kompott fruchtcocktail champignons-dose fix tütensuppe instantsuppe kartoffelsuppe tomatensuppe gulaschsuppe linsensuppe erbsensuppe würstchen-im-glas dosenbrot ajvar salatsauce dressing salatdressing",
    international:"sojasauce sojasoße teriyaki sriracha sweet-chili chilisauce fischsauce austernsauce hoisin kokosmilch kokoscreme currypaste reisnudeln mie-nudeln mienudeln udon ramen sushireis nori noriblätter wasabi sushi-ingwer tortilla-chips taco tacos taco-schalen salsa guacamole jalapeños enchilada fajita tahini erdnusssauce frühlingsrollenteig reispapier glasnudeln kimchi miso misopaste",
    fruehstueck:"müsli knuspermüsli granola cornflakes frühstücksflocken cerealien haferflocken porridge marmelade konfitüre erdbeermarmelade aprikosenmarmelade gelee honig nutella nussnougatcreme schokocreme erdnussbutter ahornsirup agavendicksaft kaffee kaffeebohnen bohnenkaffee espresso espressobohnen cappuccino kaffeepads pads kaffeekapseln kapseln instantkaffee löslicher-kaffee filterkaffee tee schwarztee grüntee pfefferminztee kamillentee früchtetee kräutertee teebeutel rooibos chai kakao trinkschokolade kaffeesahne kondensmilch kaffeeweißer milchpulver",
    suess:"schokolade schoki tafelschokolade vollmilchschokolade zartbitterschokolade pralinen schokoriegel riegel müsliriegel kinderschokolade gummibärchen fruchtgummi weingummi lakritz bonbons kaubonbons lutscher kaugummi süßigkeiten süßes kekse plätzchen butterkekse leibniz waffeln löffelbiskuit spekulatius lebkuchen dominosteine marshmallows schaumküsse dickmanns smarties haribo ostereier schokohasen schokoweihnachtsmann adventskalender oreo prinzenrolle cookies biskuits",
    knabber:"chips kartoffelchips tortillachips nachos flips erdnussflips salzstangen salzbrezeln laugenbrezeln-salz cracker popcorn nüsse erdnüsse cashews cashewkerne pistazien walnüsse macadamia studentenfutter nussmischung trockenobst getrocknete-früchte trockenfrüchte reiswaffeln maiswaffeln knabbereien knabberzeug snacks erdnusslocken pringles gemüsechips",
    getraenke:"wasser mineralwasser sprudel sprudelwasser stilles-wasser saft säfte apfelsaft orangensaft o-saft multivitaminsaft traubensaft kirschsaft gemüsesaft tomatensaft nektar direktsaft schorle apfelschorle cola cola-zero fanta sprite limo limonade brause eistee energydrink energy red-bull malzbier bionade tonic tonic-water ginger-ale bitter-lemon sirup smoothie smoothies isotonisch kokoswasser spezi mezzo-mix",
    alkohol:"bier biere pils pilsener helles weizen weißbier weizenbier hefeweizen radler alster export bockbier alkoholfreies-bier craftbeer wein rotwein weißwein rosé roséwein sekt prosecco champagner glühwein secco cidre apfelwein spirituosen schnaps wodka vodka gin rum whisky whiskey korn likör eierlikör aperol campari jägermeister ouzo sambuca tequila cognac weinbrand obstler mixgetränke",
    drogerie:"shampoo duschgel duschbad zahnpasta zahncreme zahnbürste zahnbürsten deo deodorant seife flüssigseife handseife creme handcreme bodylotion sonnencreme rasierer rasierklingen rasierschaum tampons binden slipeinlagen wattepads wattestäbchen taschentücher toilettenpapier klopapier pflaster lippenpflege haarspray haargel spülung conditioner mundspülung zahnseide nagellackentferner abschminktücher",
    haushalt:"spülmittel handspülmittel waschmittel colorwaschmittel vollwaschmittel waschpulver waschgel weichspüler fleckenentferner müllbeutel müllsäcke mülltüten alufolie frischhaltefolie backpapier gefrierbeutel gefrierdosen küchenrolle küchentücher schwamm schwämme spülschwamm spültücher putztücher mikrofasertuch lappen putzmittel reiniger allzweckreiniger glasreiniger badreiniger wc-reiniger klostein kalkentferner entkalker spülmaschinentabs spülmaschinensalz klarspüler tabs scheuermilch desinfektionsmittel gummihandschuhe kaffeefilter filtertüten servietten pappteller pappbecher strohhalme zahnstocher grillkohle anzünder grillanzünder streichhölzer feuerzeug butterbrotpapier brotdose",
    nonfood:"batterien glühbirne glühbirnen leuchtmittel kerzen teelichter blumen blumenstrauß tulpen rosen topfpflanze geschenkpapier geschenk glückwunschkarte geburtstagskarte zeitung zeitschrift zeitschriften briefmarken socken strumpfhose klebeband tesafilm stifte kugelschreiber hefte schulhefte grillzubehör spielzeug luftballons deko",
    baby:"windeln feuchttücher babybrei brei gläschen babygläschen quetschie quetschies babymilch folgemilch pre-milch anfangsmilch schnuller babykekse kinderkekse babyöl wundcreme wundschutzcreme babyshampoo trinkbecher hipp",
    tier:"hundefutter katzenfutter nassfutter trockenfutter leckerli leckerlis hundeleckerli kauknochen kaustangen katzenstreu streu vogelfutter fischfutter kleintierfutter heu einstreu futter katzenmilch"
  },
  drog: {
    d_gesicht:"make-up makeup mascara wimperntusche lippenstift lipgloss nagellack nagellackentferner puder concealer foundation tagescreme nachtcreme gesichtscreme reinigungsgel abschminktücher abschminkpads wattepads wattestäbchen gesichtsmaske maske serum parfum parfüm eyeliner kajal rouge augencreme",
    d_haar:"shampoo spülung haarspülung conditioner haarkur haarspray haargel haarwachs haarfarbe haarfärbemittel trockenshampoo haarbürste kamm haargummis haargummi haaröl",
    d_koerper:"duschgel duschbad seife flüssigseife bodylotion creme handcreme deo deodorant badezusatz badesalz badekugel sonnencreme sonnenspray sonnenmilch fußcreme lippenpflege labello waschlotion körperöl peeling",
    d_zahn:"zahnpasta zahncreme zahnbürste zahnbürsten zahnseide mundspülung aufsteckbürsten interdentalbürsten zahnbürstenköpfe zahnpflegekaugummi",
    d_rasur:"rasierer rasierklingen klingen rasierschaum rasiergel aftershave enthaarungscreme wachsstreifen",
    d_hyg:"tampons binden slipeinlagen menstruationstasse",
    d_gesund:"pflaster vitamine vitamin magnesium zink tabletten kopfschmerztabletten nasenspray hustenbonbons halsbonbons fieberthermometer desinfektionsmittel kondome schwangerschaftstest wärmepflaster",
    d_baby:"windeln feuchttücher babybrei gläschen babymilch schnuller babyöl wundschutzcreme quetschie quetschies babyshampoo",
    d_haushalt:"waschmittel weichspüler spülmittel spülmaschinentabs tabs putzmittel reiniger allzweckreiniger glasreiniger wc-reiniger entkalker müllbeutel schwamm schwämme lappen fleckenentferner",
    d_papier:"toilettenpapier klopapier küchenrolle taschentücher servietten",
    d_food:"tee kaffee müsli nüsse riegel snacks schokolade chips saft wasser kekse smoothie",
    d_tier:"katzenfutter hundefutter leckerli katzenstreu kauknochen",
    d_foto:"fotos foto fotobuch geschenkpapier karte karten glückwunschkarte geschenk batterien kerzen deko"
  },
  bau: {
    b_garten:"rattengift mausefalle mäusefalle rattenfalle schneckenkorn unkrautvernichter rasendünger erde blumenerde pflanzerde pflanze pflanzen dünger samen rasensamen saatgut gartenschlauch schlauch blumentopf topf töpfe übertopf rasenmäher spaten schaufel harke rechen gartenschere vogelfutter rindenmulch kies blumen",
    b_werkzeug:"werkzeug hammer schraubendreher schraubenzieher zange säge bohrer bohrmaschine akkuschrauber bit bits wasserwaage zollstock maßband cuttermesser cutter spachtel werkzeugkasten schleifpapier schleifer stichsäge inbus ratsche",
    b_befest:"holzleim weißleim leim sekundenkleber schrauben schraube dübel nägel nagel muttern mutter unterlegscheiben haken kabelbinder winkel montagekleber kleber klebeband panzertape silikon kartusche schellen gewindestange heißkleber",
    b_elektro:"mehrfachstecker zeitschaltuhr bewegungsmelder kabel verlängerungskabel steckdosenleiste mehrfachsteckdose lampe lampen leuchte leuchtmittel glühbirne led birne schalter steckdose sicherung lichterkette bewegungsmelder zeitschaltuhr",
    b_farbe:"farbe wandfarbe lack lasur grundierung pinsel farbrolle abdeckfolie malerkrepp kreppband abklebeband spachtelmasse acryl tapete tapetenkleister kleister",
    b_sanitaer:"duschkopf brausekopf wasserhahn armatur siphon dichtung dichtungen rohr abfluss spülkasten wc-sitz klobrille duschvorhang",
    b_holz:"holz latten latte bretter brett leisten leiste spanplatte osb mdf sperrholz kantholz dachlatte",
    b_bau:"zement mörtel beton gips putz fliesenkleber sand estrich rigips gipskarton dämmung dämmwolle",
    b_boden:"fliesen laminat teppich vinyl fugenmasse fußleisten trittschalldämmung",
    b_tuer:"türgriff scharnier schloss vorhängeschloss beschläge fenstergriff türstopper briefkasten",
    b_haushalt:"streusalz aufbewahrungsbox box regal mülleimer putzeimer eimer besen wischmopp handschuhe arbeitshandschuhe leiter tritt batterien",
    b_auto:"wd40 kriechöl schmieröl scheibenwischer frostschutz motoröl fahrradschlauch luftpumpe fahrradschloss eiskratzer"
  },
  getr: {
    g_leergut:"leergut pfand pfandbon kasten-zurück leere-kisten flaschen-zurück",
    g_wasser:"wasser mineralwasser sprudel sprudelwasser stilles-wasser medium heilwasser gerolsteiner volvic",
    g_saft:"saft säfte apfelsaft orangensaft o-saft multivitaminsaft traubensaft kirschsaft gemüsesaft nektar direktsaft schorle apfelschorle johannisbeerschorle rhabarberschorle",
    g_soft:"cola cola-zero fanta sprite limo limonade brause eistee energydrink energy red-bull malzbier bionade spezi mezzo-mix club-mate mate fassbrause tonic tonic-water ginger-ale bitter-lemon",
    g_bier:"bier biere pils pilsener helles weizen weißbier weizenbier hefeweizen export bockbier craftbeer kasten-bier kiste-bier dunkles kölsch alt altbier",
    g_bierfrei:"alkoholfreies-bier alkoholfrei radler alster alkoholfreies-weizen",
    g_wein:"wein rotwein weißwein rosé roséwein sekt prosecco champagner secco cidre glühwein federweißer",
    g_spirit:"spirituosen schnaps wodka vodka gin rum whisky whiskey korn likör eierlikör aperol campari jägermeister ouzo tequila cognac weinbrand obstler",
    g_mixer:"sirup mixgetränke mixer grenadine limettensaft",
    g_zub:"eiswürfel crushed-ice becher partybecher strohhalme chips erdnüsse salzstangen kohlensäure co2 sodastream zylinder"
  },
  apo: {
    a_rezept:"rezept rezepte e-rezept bestellung abholung privatrezept",
    a_schmerz:"schmerzmittel schmerztabletten kopfschmerztabletten ibuprofen paracetamol aspirin thomapyrin diclofenac voltaren fieberzäpfchen fiebersaft nurofen",
    a_erkaelt:"nasenspray nasentropfen hustensaft hustenbonbons halstabletten halsbonbons lutschtabletten erkältungstee meditonsin grippostad sinupret gelomyrtol bronchicum wick erkältungsbad inhalator",
    a_magen:"iberogast magentabletten sodbrennen rennie kohletabletten durchfall abführmittel elotrans perenterol lefax probiotika",
    a_allergie:"allergietabletten cetirizin loratadin augentropfen heuschnupfen antihistaminikum",
    a_haut:"wundsalbe bepanthen fenistil kühlgel narbengel herpes zinksalbe salbe sonnenbrand",
    a_verband:"pflaster verband mullbinde kompressen tape blasenpflaster wundpflaster desinfektion desinfektionsspray",
    a_vit:"vitamine vitamin magnesium zink eisen calcium omega-3 vitamin-d multivitamin folsäure",
    a_baby:"schwangerschaftstest ovulationstest stilleinlagen kinderzahnpaste zahnungsgel fieberthermometer-baby",
    a_geraete:"fieberthermometer blutdruckmessgerät blutzucker teststreifen ffp2 masken schnelltest coronatest kompressionsstrümpfe",
    a_pflege:"eucerin la-roche-posay vichy avène handcreme lippenpflege sonnenschutz"
  },
  tierb: {
    t_hund:"hundefutter nassfutter-hund trockenfutter-hund welpenfutter hundesnacks hundeleckerli kauknochen kaustangen kauartikel ochsenziemer pansen",
    t_hundzub:"leine halsband geschirr hundekorb hundebett hundespielzeug ball kotbeutel hundekotbeutel napf maulkorb",
    t_katze:"katzenfutter nassfutter trockenfutter katzensnacks katzenleckerli katzenmilch katzengras",
    t_katzezub:"katzenstreu streu klumpstreu katzenklo kratzbaum katzenspielzeug transportbox",
    t_klein:"kaninchenfutter meerschweinchenfutter hamsterfutter heu einstreu kleintierstreu nagerfutter käfig",
    t_vogel:"vogelfutter vogelsand körnerfutter knabberstange meisenknödel wildvogelfutter vogelhaus",
    t_aqua:"fischfutter flockenfutter aquarium filter wasseraufbereiter terrarium heimchen schildkrötenfutter",
    t_pflege:"flohmittel zeckenmittel zeckenzange wurmkur fellpflege bürste shampoo-hund krallenschere"
  },
  moebel: {
    m_wohnen:"sofa couch sessel couchtisch tv-bank tv-möbel regal bücherregal vitrine",
    m_buero:"schreibtisch bürostuhl schreibtischstuhl aktenschrank rollcontainer",
    m_kueche:"küche esstisch stuhl stühle küchenschrank arbeitsplatte spüle barhocker",
    m_schlaf:"bett betten bettgestell matratze matratzen lattenrost kleiderschrank kommode nachttisch spiegel",
    m_kinder:"kinderbett hochbett kindertisch spielzeugkiste wickelkommode",
    m_kochen:"töpfe topf pfanne pfannen besteck teller gläser tassen becher schüsseln messer schneidebrett backform frischhaltedosen vorratsdosen",
    m_textil:"bettwäsche kissen kopfkissen decke bettdecke vorhang vorhänge gardinen teppich handtücher handtuch tischdecke",
    m_bad:"badezimmer badmöbel duschvorhang badematte seifenspender handtuchhalter",
    m_aufbew:"aufbewahrung box boxen kisten körbe korb kleiderbügel schubladeneinsatz skubb kallax-einsatz",
    m_licht:"lampe lampen stehlampe deckenleuchte tischlampe leuchtmittel glühbirne lichterkette",
    m_deko:"deko bilderrahmen rahmen bild bilder kerzen teelichter duftkerze vase uhr",
    m_pflanzen:"pflanze pflanzen blumentopf übertopf kunstpflanze",
    m_food:"köttbullar hotdog schwedenshop knäckebrot elchkekse"
  },
  elek: {
    e_handy:"handy smartphone iphone handyhülle hülle schutzglas panzerglas ladekabel ladegerät powerbank",
    e_pc:"laptop notebook computer pc tablet ipad monitor tastatur maus drucker druckerpatronen toner router",
    e_tv:"fernseher tv soundbar lautsprecher kopfhörer earbuds bluetooth-box radio receiver",
    e_foto:"kamera objektiv speicherkarte stativ",
    e_gaming:"playstation xbox nintendo switch konsole controller spiel videospiel",
    e_gross:"kühlschrank waschmaschine trockner spülmaschine geschirrspüler herd backofen gefrierschrank",
    e_klein:"kaffeemaschine kaffeevollautomat wasserkocher toaster mixer standmixer airfryer heißluftfritteuse mikrowelle staubsauger saugroboter bügeleisen",
    e_pflege:"föhn haartrockner glätteisen rasierapparat elektrische-zahnbürste epilierer",
    e_kabel:"kabel hdmi hdmi-kabel usb usb-stick festplatte ssd batterien akku adapter verlängerungskabel mehrfachsteckdose",
    e_smart:"smart-home alexa echo smarte-steckdose überwachungskamera türklingel thermostat",
    e_medien:"dvd blu-ray cd schallplatte software"
  },
  rest: {
    r_deko:"deko kerzen teelichter vase bilderrahmen kunstblumen duftkerze lichterkette kissen",
    r_haushalt:"aufbewahrung dosen geschirrtuch topflappen schwamm putzzeug kleiderbügel wäscheklammern",
    r_schreib:"stifte buntstifte filzstifte heft hefte block papier kleber schere bastelzeug tonpapier washi-tape klebeband",
    r_spiel:"spielzeug puzzle knete seifenblasen kuscheltier",
    r_party:"luftballons geschenkpapier geschenktüte servietten partygeschirr girlande karte konfetti",
    r_drog:"shampoo duschgel zahnpasta nagellack makeup",
    r_food:"süßigkeiten chips schokolade kekse getränke",
    r_textil:"socken handtücher decke strumpfhose",
    r_elek:"batterien kabel ladekabel glühbirne led",
    r_garten:"blumentopf samen gartendeko solarleuchte"
  },
  intl: {
    i_frisch:"pak-choi koriander zitronengras thai-basilikum ingwer okra auberginen chilis frühlingszwiebeln granatapfel minze petersilie",
    i_reis:"reis jasminreis basmatireis klebreis sushireis reisnudeln glasnudeln udon ramen mie-nudeln bulgur couscous",
    i_sauce:"sojasauce fischsauce austernsauce hoisin sriracha currypaste misopaste gochujang sambal tahini ajvar harissa sweet-chili",
    i_gewuerz:"kreuzkümmel kurkuma garam-masala sumach pul-biber chiliflocken fünf-gewürze-pulver",
    i_konserv:"kokosmilch kichererbsen linsen bohnen weinblätter oliven bambussprossen",
    i_kuehl:"tofu kimchi sucuk weißkäse ayran joghurt halloumi",
    i_tk:"dumplings gyoza frühlingsrollen garnelen tk-fisch edamame",
    i_fleisch:"lammfleisch hähnchen rinderhack sucuk-wurst fisch",
    i_brot:"fladenbrot lavash yufka teigblätter pita reispapier",
    i_snack:"baklava lokum sesamriegel algensnack nori-snack pocky reiscracker",
    i_getr:"grüner-tee jasmintee schwarzer-tee kokoswasser bubble-tea ayran-getränk"
  },
  garten: {
    gc_zimmer:"zimmerpflanze zimmerpflanzen orchidee monstera kaktus sukkulenten grünlilie",
    gc_balkon:"geranien petunien balkonblumen beetpflanzen stauden lavendel",
    gc_kraeuter:"kräuterpflanzen tomatenpflanze gemüsepflanzen erdbeerpflanzen basilikumpflanze",
    gc_baum:"baum bäume obstbaum strauch sträucher hecke heckenpflanzen rosenstock",
    gc_saat:"samen saatgut rasensamen blumenzwiebeln tulpenzwiebeln",
    gc_erde:"erde blumenerde pflanzerde kübelpflanzenerde dünger flüssigdünger rindenmulch schneckenkorn pflanzenschutz",
    gc_topf:"blumentopf übertopf kübel pflanzkübel balkonkasten untersetzer",
    gc_geraet:"gartenschere spaten schaufel harke rechen gießkanne gartenschlauch rasensprenger handschuhe",
    gc_teich:"teichfolie teichpumpe teichpflanzen",
    gc_deko:"gartendeko solarleuchte kerzen kranz weihnachtsbaum",
    gc_tier:"vogelfutter meisenknödel vogelhaus insektenhotel"
  },
  wmarkt: {
    w_gemuese:"gemüse kartoffeln tomaten salat gurken zwiebeln karotten paprika kräuter spargel pilze",
    w_obst:"obst äpfel birnen erdbeeren kirschen trauben beeren pflaumen",
    w_baecker:"brot brötchen brezel brezeln kuchen torte croissant laugengebäck",
    w_metzger:"fleisch wurst aufschnitt schinken hack bratwurst steak leberkäse",
    w_kaese:"käse milch butter joghurt quark",
    w_fisch:"fisch lachs forelle matjes fischbrötchen",
    w_eier:"eier hähnchen huhn",
    w_blumen:"blumen blumenstrauß tulpen rosen",
    w_feinkost:"oliven antipasti feta hummus",
    w_hof:"honig marmelade säfte"
  }
};
const KW_ALL = EN ? EN.kw : KW_DE;
// Englische Ketten dazu; Märkte bekommen eine Region, damit die Auswahl nur passende zeigt
if (EN){ for (const b of BUILTIN) if (EN.stores[b.id]) b.name = EN.stores[b.id]; }
for (const x of (window.I18N_EN && window.I18N_EN.extraStores) || []){
  const tpl = BUILTIN.find(b=>b.id === x.like) || BUILTIN[0];
  BUILTIN.push({id:x.id, name:x.name, type:tpl.type, order:tpl.order.slice(), region:x.region});
}
const DE_ONLY = new Set("rewe edeka kaufland penny netto norma globus marktkauf tegut hit famila alnatura denns dm rossmann mueller obi hornbach bauhaus toom hagebau hoffmann trinkgut fristo fressnapf futterhaus mediamarkt saturn dehner koelle tedi woolworth".split(" "));
for (const b of BUILTIN) if (DE_ONLY.has(b.id)) b.region = "de";
const REGION = EN ? (LOCALE === "en-US" ? "us" : "uk") : "de";
const regionOk = s => !s.region || s.region === REGION || !s.builtin;
const KWMAPS = {}, PHRASEMAPS = {};
for (const ty in KW_ALL){
  KWMAPS[ty] = []; PHRASEMAPS[ty] = [];
  for (const c in KW_ALL[ty]) for (const w of KW_ALL[ty][c].split(" ")){
    if (w.includes("-") && (EN || !/^[a-zäöü]{1,2}-/.test(w))) PHRASEMAPS[ty].push([w.replace(/-/g, " "), c]);   // "rote-bete" → "rote bete"
    else KWMAPS[ty].push([w, c]);
  }
  PHRASEMAPS[ty].sort((x,y)=>y[0].length - x[0].length);
}
const ALL_PHRASES = new Set(Object.values(PHRASEMAPS).flat().map(([ph])=>ph));
/* Zusätze, die zum nächsten Wort gehören: "TK Erbsen", "Bio Bananen", "rote Paprika" */
const MODIFIERS = EN ? new Set(EN.modifiers.split(" ")) : new Set(("tk bio frisch frische frischer frisches rote roter rotes grüne grüner grünes weiße weißer weißes gelbe gelber " +
  "schwarze schwarzer braune brauner kleine kleiner große großer griechischer griechische saure geriebener geriebene gemahlene gemahlener " +
  "gehackte getrocknete getrocknet alkoholfreies alkoholfreie laktosefreie laktosefrei vegane veganer veganes vegetarische glutenfreie " +
  "light zero gefrorene gefrorener junge junger italienische italienischer milde scharfe").split(" "));
const KWMAP = Object.values(KWMAPS).flat();   // alle Wörter (für das Trennen bekannter Produkte)


function enForms(t){ const f = [t, enSingular(t)]; if (t.length > 4 && t.endsWith("ies")) f.push(t.slice(0, -1)); return f; }   // cookies → cooky / cookie
function enSingular(t){
  if (t.length > 4 && t.endsWith("ies")) return t.slice(0, -3) + "y";
  if (t.length > 4 && /(oes|ches|shes|sses|xes)$/.test(t)) return t.slice(0, -2);
  if (t.length > 3 && t.endsWith("s") && !/(ss|us|is)$/.test(t)) return t.slice(0, -1);
  return t;
}
function currentType(){ try{ return currentStore().type || "lm"; }catch(e){ return "lm"; } }
function guessCat(name, type){ return scoreCat(name, type)[0] || "sonst"; }
/* Ladenkette im Artikelnamen („Zahnpasta dm“, „Shampoo Rossmann“): bestimmt den Laden, zählt aber nicht für die Kategorie */
const CHAINS = EN ? {drog:["boots","superdrug","cvs","walgreens"]}
  : {drog:["dm","rossmann","budni"], bau:["obi","hornbach","bauhaus","toom","hagebau"], lm:["aldi","lidl","rewe","edeka","kaufland","penny"]};
const CHAIN_WORDS = [].concat(...Object.values(CHAINS));
const wordsOf = t=>String(t || "").toLowerCase().split(/[^a-z0-9äöüß&]+/).filter(Boolean);
function chainIn(name){
  const w = wordsOf(name);
  for (const t in CHAINS) for (const c of CHAINS[t]) if (w.includes(c)) return {type:t, w:c};
  return null;
}
function stripChain(n){
  if (!chainIn(n)) return n;
  const out = n.split(/(\s+)/).filter(x=>!CHAIN_WORDS.includes(x.toLowerCase().replace(/[^a-z0-9äöüß&]/g, ""))).join("").replace(/\s+/g, " ").replace(/^[\s,–-]+|[\s,–-]+$/g, "");
  return out || n;
}
/* Kategorie + Trefferwert (0 = unbekannt). Wird auch genutzt, um bei „Nach Läden“ den passenden Laden zu finden. */
function scoreCat(name, type, ignoreLearned){
  type = type || currentType();
  let n = name.toLowerCase().trim();
  const f = ignoreLearned ? null : state.freq[n];
  if (f && f.cats && f.cats[type] && CATS[f.cats[type]]) return [f.cats[type], 1000];   // so hast du es in dieser Markt-Art einsortiert
  if (f && f.cat && CATS[f.cat] && (CATS[f.cat].t === type)) return [f.cat, 900];
  n = stripChain(n);                                                                   // „Zahnpasta dm“ → wie „Zahnpasta“ einsortieren
  if (type === "lm" && (EN ? /(^|[\s-])(frozen)([\s-]|$)/ : /(^|[\s-])(tk|tiefkühl\S*|gefroren\S*)([\s-]|$)/).test(n)) return ["tk", 300];   // "TK Erbsen", "Tiefkühl-Himbeeren"
  // Wortgruppen wie "rote bete", "eis am stiel", "saure sahne"
  const spaced = " " + n.replace(/[-\/]+/g, " ") + " ";
  for (const [ph,c] of PHRASEMAPS[type] || []) if (spaced.includes(" " + ph + " ")) return [c, 200 + ph.length];
  const toks = n.split(/[\s\-\/]+/).filter(Boolean);
  let best = null, score = 0;
  if (EN){
    // Englisch: Mehrzahl/Einzahl, und das letzte Wort entscheidet ("orange juice" → Saft)
    const sp = " " + toks.map(enSingular).join(" ") + " ";
    for (const [ph,c] of PHRASEMAPS[type] || []) if (sp.includes(" " + ph + " ")) return [c, 200 + ph.length];
    toks.forEach((t, ix)=>{
      const forms = enForms(t);
      for (const [w,c] of KWMAPS[type] || KWMAPS.lm){
        let s = 0;
        if (forms.includes(w)) s = 100 + w.length + (ix === toks.length - 1 ? 30 : 0);
        else if (w.length >= 4 && forms.some(f=>f.endsWith(w))) s = 20 + w.length;
        if (s > score){ score = s; best = c; }
      }
    });
    return [best, score];
  }
  for (const t of toks) for (const [w,c] of KWMAPS[type] || KWMAPS.lm){
    let s = 0;
    if (t === w) s = 100 + w.length;                                   // genau das Wort
    else if (w.length >= 3 && t.endsWith(w)) s = 20 + w.length;        // Zusammensetzung: hinten entscheidet ("Erdbeer|marmelade")
    else if (w.length >= 5 && t.startsWith(w)) s = w.length - 1;       // vorne ("Tomaten|…") zählt weniger
    if (s > score){ score = s; best = c; }
  }
  return [best, score];
}

/* Mengen – alles optional, Groß-/Kleinschreibung egal:
   "2 Milch", "500 g Hack", "2x 500 g Hack", "Hack 500g", "Kaffee 2 x 500 g",
   "zwei Eier", "eine Gurke", "ein halbes Kilo Hack", "3 Tafeln Schokolade",
   "Eier x10", "Eier 10x", "10x Eier", "Eier (10)", "Eier 10" */
const UNITS = (EN ? EN.units : [
  "stück","stk","st",
  "kilogramm","kilo","kg","gramm","gr","g","milliliter","ml","liter","l",
  "packungen","packung","pck","pkg","pack","pakete","paket",
  "bund","bündel","dosen","dose","flaschen","flasche","becher","gläser","glas",
  "kisten","kiste","kästen","kasten","träger","kartons","karton","tüten","tüte","beutel","netze","netz","säcke","sack",
  "tafeln","tafel","rollen","rolle","schalen","schale","tuben","tube","stangen","stange",
  "köpfe","kopf","scheiben","scheibe","zehen","zehe","portionen","portion","prisen","prise","el","tl",
  "mm","cm","m","meter","qm","m²"
]).join("|");
const NUM = "(\\d+(?:[.,]\\d+)?)";
const U = "(" + UNITS + ")";
const RE_LEAD_FULL  = new RegExp("^" + NUM + "\\s*[x×]\\s*" + NUM + "\\s*" + U + "\\.?\\s+(.+)$","i");
const RE_LEAD       = new RegExp("^" + NUM + "\\s*(?:" + U + "\\.?|[x×])?\\s+(.+)$","i");
const RE_LEAD_X     = new RegExp("^[x×]\\s*" + NUM + "\\s+(.+)$","i");
const RE_TRAIL_FULL = new RegExp("^(.+?)\\s+" + NUM + "\\s*[x×]\\s*" + NUM + "\\s*" + U + "\\.?$","i");
const RE_TRAIL      = new RegExp("^(.+?)\\s+" + NUM + "\\s*" + U + "\\.?$","i");
const RE_TRAIL_CNT  = new RegExp("^(.+?)\\s+(?:[x×]\\s*(\\d+)|(\\d+)\\s*[x×]|\\((\\d+)\\)|(\\d{1,2}))$","i");
const UNIT_CHOICES = EN ? EN.unitChoices : ["","Stück","g","kg","ml","l","Pck","Dose","Flasche","Becher","Glas","Bund","Netz","Tafel","Rolle","Kasten","Sack"];

/* Zahlwörter am Anfang: "zwei Eier" → 2 Eier, "ein Liter Milch" → 1 l Milch, "eine Gurke" → Gurke */
const NUMW = EN ? EN.numw : {eins:"1",zwei:"2",drei:"3",vier:"4","fünf":"5",sechs:"6",sieben:"7",acht:"8",neun:"9",zehn:"10",elf:"11","zwölf":"12",
  zwanzig:"20","dreißig":"30","vierzig":"40","fünfzig":"50",hundert:"100",dutzend:"12",
  halbes:"0,5",halbe:"0,5",halben:"0,5",halber:"0,5",anderthalb:"1,5",eineinhalb:"1,5"};
const ARTICLES = new Set(EN ? ["a","an","one","some"] : ["ein","eine","einen","einer","eins"]);
const UNIT_WORD = new RegExp("^(" + UNITS + ")\\.?$","i");
function normWords(s){
  if (EN) s = s.replace(/^half an?\s+/i, "0.5 ").replace(/^a\s+(couple|dozen)\s+of\s+/i, "$1 ");   // "half a kilo", "a dozen of"
  s = s.replace(/½/g," 0" + DEC + "5 ").replace(/(^|\s)1\/2(?=\s)/g,"$1 0" + DEC + "5").replace(/\s+/g," ").trim();
  const w = s.split(" ");
  if (w.length > 1 && ARTICLES.has(w[0].toLowerCase())){
    if (UNIT_WORD.test(w[1])) w[0] = "1";   // "ein Liter Milch"
    else w.shift();                          // "eine Gurke", "ein halbes Kilo …"
  }
  if (w.length > 1 && NUMW[w[0].toLowerCase()]) w[0] = NUMW[w[0].toLowerCase()];
  return w.join(" ");
}

function normUnit(u){
  if (!u) return "";
  const k = u.toLowerCase();
  if (EN) return EN.normUnit[k] || k;
  if (k==="g"||k==="gr"||k==="gramm") return "g";
  if (k==="kg"||k==="kilo"||k==="kilogramm") return "kg";
  if (k==="ml"||k==="milliliter") return "ml";
  if (k==="l"||k==="liter") return "l";
  if (k==="stk"||k==="stück"||k==="st") return "Stück";
  if (["pck","pkg","packung","packungen","pack","paket","pakete"].includes(k)) return "Pck";
  if (k==="el") return "EL";
  if (k==="mm"||k==="cm"||k==="m"||k==="qm") return k;
  if (k==="meter") return "m";
  if (k==="m²") return "m²";
  if (k==="tl") return "TL";
  return cap(k);
}
/* Einheiten in passender Einzahl/Mehrzahl: 1 Dose, 2 Dosen */
const UNIT_FORMS = EN ? EN.unitForms : [["Dose","Dosen"],["Flasche","Flaschen"],["Tafel","Tafeln"],["Rolle","Rollen"],["Glas","Gläser"],["Netz","Netze"],
  ["Kiste","Kisten"],["Tüte","Tüten"],["Sack","Säcke"],["Schale","Schalen"],["Tube","Tuben"],["Stange","Stangen"],["Kopf","Köpfe"],
  ["Scheibe","Scheiben"],["Zehe","Zehen"],["Portion","Portionen"],["Prise","Prisen"],["Kasten","Kästen"],["Karton","Kartons"],["Packung","Packungen"]];
function unitForm(unit, amount){
  const n = parseFloat(String(amount).replace(",", "."));
  const u = String(unit).toLowerCase();
  for (const [sg, pl] of UNIT_FORMS) if (u === sg.toLowerCase() || u === pl.toLowerCase()) return n === 1 ? sg : pl;
  return unit;
}
/* 1000 g → 1 kg, 1500 ml → 1,5 l */
function tidyMeasure(amount, unit){
  const n = parseFloat(String(amount).replace(",", "."));
  const u = String(unit).toLowerCase();
  if (isFinite(n) && n >= 1000 && (u === "g" || u === "ml")) return [String(Math.round(n)/1000).replace(".", DEC), u === "g" ? "kg" : "l"];
  return [amount, unit];
}
function formatQty(count, amount, unit){
  count = String(count||"").trim(); amount = String(amount||"").trim(); unit = String(unit||"").trim();
  if (amount && unit){ [amount, unit] = tidyMeasure(amount, unit); unit = unitForm(unit, count ? 1 : amount); }
  if (amount){
    const s = unit ? amount + " " + unit : amount;
    return count ? count + " × " + s : s;
  }
  if (count) return unit ? count + " " + unit : count;
  return "";
}
function splitQty(q){
  q = String(q||"").trim();
  let m = q.match(/^(\d+(?:[.,]\d+)?)\s*×\s*(\d+(?:[.,]\d+)?)\s*(.*)$/);
  if (m) return {count:m[1], amount:m[2], unit:m[3].trim()};
  m = q.match(/^(\d+(?:[.,]\d+)?)\s*×?\s*(.*)$/);
  if (m){
    const unit = m[2].trim();
    return unit ? {count:"", amount:m[1], unit} : {count:m[1], amount:"", unit:""};
  }
  return {count:"", amount:"", unit:q};
}
/* Preise: "Milch 1,29 €", "Milch 1,29€", "Kaffee 4,99 Euro" → price 1.29 (pro Stück/Packung) */
const RE_PRICE = /(?:^|\s)(?:[$£€]\s?(\d+(?:[.,]\d{1,2})?)|(\d+(?:[.,]\d{1,2})?)\s*(?:€|\$|£|eur\b|euro\b|usd\b|gbp\b))/i;
function isPriceTok(w){ return /^(?:[$£€]\d+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?(?:€|\$|£|eur|euro|usd|gbp))$/i.test(w); }
function parse(raw){
  let price = null;
  const text = String(raw).replace(RE_PRICE, (m, a, b)=>{ price = toNum(a || b); return " "; });
  const r = parseCore(text);
  if (r && price != null) r.price = price;
  return r;
}
function fmtEUR(n){ return (Math.round(n*100)/100).toLocaleString(LOCALE, {style:"currency", currency:CURRENCY}); }
function fmtPrice(n){ const v = (Math.round(n*100)/100).toFixed(2); return EN ? ({USD:"$", GBP:"£", EUR:"€"}[CURRENCY]) + v : v.replace(".", ",") + " €"; }
/* Preis gilt pro Stück/Packung. Wie viele Packungen? "2" → 2, "2 × 500 g" → 2, "3 Dosen" → 3, "500 g" / "1,5 l" → 1 */
function packs(qty){
  const q = splitQty(qty);
  if (q.count) return toNum(q.count) || 1;
  if (q.amount && q.unit && !MEASURE.has(q.unit.toLowerCase())) return toNum(q.amount) || 1;
  if (q.amount && !q.unit) return toNum(q.amount) || 1;
  return 1;
}
/* Preise: in den Einstellungen an- und ausschaltbar, standardmäßig aus. Eingegebene Preise bleiben gespeichert, werden aber nur bei „an“ gezeigt. */
let showPrices = false, showIcons = true;   // wird nach dem Laden des Speichers gesetzt (siehe unten)
function lineTotal(i){ return (showPrices && typeof i.price === "number" && i.price > 0) ? i.price * packs(i.qty) : 0; }
function parseCore(raw){
  const s = normWords(String(raw).replace(/^[\s•\-*–]+|[\s.!]+$/g,""));
  if (!s) return null;
  let m;
  if ((m = s.match(RE_LEAD_FULL)))  return {name:cap(m[4]), qty:formatQty(m[1], m[2], normUnit(m[3]))};
  if ((m = s.match(RE_TRAIL_FULL))) return {name:cap(m[1]), qty:formatQty(m[2], m[3], normUnit(m[4]))};
  if ((m = s.match(RE_LEAD))){
    const unit = normUnit(m[2]);
    return {name:cap(m[3]), qty: unit ? formatQty("", m[1], unit) : formatQty(m[1], "", "")};
  }
  if ((m = s.match(RE_LEAD_X)))     return {name:cap(m[2]), qty:formatQty(m[1], "", "")};
  if ((m = s.match(RE_TRAIL)))      return {name:cap(m[1]), qty:formatQty("", m[2], normUnit(m[3]))};
  if ((m = s.match(RE_TRAIL_CNT)))  return {name:cap(m[1]), qty:formatQty(m[2]||m[3]||m[4]||m[5], "", "")};
  return {name:cap(s), qty:""};
}
function cap(s){ if (EN) s = s.replace(/^of\s+/i, ""); return s.charAt(0).toUpperCase()+s.slice(1); }
function esc(s){ return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }

/* ---------- Zustand & Speicher ---------- */
const state = { items:{}, stores:{}, freq:{}, freqExists:false };
const db = null; // Diese Version speichert nur auf dem Gerät (localStorage)
const LS = "ezettel.v1";
function lsGet(k,d){ try{ const v = localStorage.getItem(LS+"."+k); return v ? JSON.parse(v) : d; }catch(e){ return d; } }

/* ---------- Sicherheit: Daten von außen prüfen ----------
   Alles, was nicht von dieser App auf diesem Gerät stammt – Änderungen aus geteilten Listen, Sicherungsdateien,
   Einladungslinks –, wird beim Laden und beim Empfang auf erlaubte Felder, Typen und Längen geprüft.
   Unbekanntes wird verworfen. So kann niemand Code oder kaputte Daten in die App schmuggeln. */
const BAD_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const okKey = k=>typeof k === "string" && k.length > 0 && k.length <= 120 && !BAD_KEYS.has(k);
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const SID_RE = /^[A-Za-z0-9_.-]{1,64}$/;                     // Markt-IDs (z. B. „g.rewe“, „m-abc“)
const DEV_RE = /^[A-Za-z0-9_-]{6,32}$/;
const hasOwn = (o, k)=>Object.prototype.hasOwnProperty.call(o, k);
const isObj = v=>!!v && typeof v === "object" && !Array.isArray(v);
const cStr = max=>v=>typeof v === "string" ? v.slice(0, max) : undefined;
const cNum = (lo, hi)=>v=>typeof v === "number" && isFinite(v) && v >= lo && v <= hi ? v : undefined;
const cBool = v=>typeof v === "boolean" ? v : undefined;
const cCat = v=>typeof v === "string" && hasOwn(CATS, v) ? v : undefined;
/* Felder eines Artikels bzw. einer Aufgabe. Reihenfolge der Felder bleibt erhalten (wichtig für den Abgleich). */
const ITEM_FIELDS = {
  name:cStr(200), qty:cStr(60), note:cStr(300), cat:cCat, done:cBool,
  t:cNum(0, 1e14), dt:cNum(0, 1e14), m:cNum(0, 1e14), price:cNum(0, 1e6),
  shop:v=>typeof v === "string" && SID_RE.test(v) ? v : undefined,
  by:cStr(30), who:cStr(30), due:v=>typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined
};
function cleanItem(r){
  if (!isObj(r) || typeof r.name !== "string" || !r.name.trim()) return null;
  const o = {};
  for (const k of Object.keys(r)){ if (!hasOwn(ITEM_FIELDS, k)) continue; const v = ITEM_FIELDS[k](r[k]); if (v !== undefined) o[k] = v; }
  return o;
}
const MAX_ITEMS = 3000;
function cleanItems(obj){
  const out = {};
  if (!isObj(obj)) return out;
  let n = 0;
  for (const [id, r] of Object.entries(obj)){
    if (n >= MAX_ITEMS) break;
    if (!ID_RE.test(id)) continue;
    const c = cleanItem(r); if (c){ out[id] = c; n++; }
  }
  return out;
}
/* Nur verschlüsselte HTTPS-Server für gemeinsame Listen */
function validServer(u){ return typeof u === "string" && u.length <= 200 && /^https:\/\/[A-Za-z0-9.-]+(:\d{1,5})?(\/[A-Za-z0-9._~\/-]*)?$/.test(u) ? u.replace(/\/+$/, "") : ""; }
function validKey(k){ try{ return typeof k === "string" && /^[A-Za-z0-9_-]{43}$/.test(k); }catch(e){ return false; } }
function cleanShare(sh){
  if (!isObj(sh) || typeof sh.t !== "string" || !/^[A-Za-z0-9_-]{8,64}$/.test(sh.t) || !validKey(sh.k)) return undefined;
  const o = {t:sh.t, k:sh.k}; const sv = validServer(sh.s); if (sv) o.s = sv;
  return o;
}
function cleanList(l){
  if (!isObj(l) || typeof l.id !== "string" || !ID_RE.test(l.id)) return null;
  const o = {id:l.id, name:(cStr(40)(l.name) || "Liste").trim() || "Liste"};
  if (typeof l.store === "string" && SID_RE.test(l.store)) o.store = l.store;
  if (["cat", "multi", "simple"].includes(l.view)) o.view = l.view;
  for (const b of ["simple", "grob", "todo"]) if (l[b] === true) o[b] = true;
  if (Array.isArray(l.shops)) o.shops = l.shops.filter(x=>typeof x === "string" && SID_RE.test(x)).slice(0, 12);
  const sh = cleanShare(l.share); if (sh) o.share = sh;
  return o;
}
function cleanLists(arr){
  if (!Array.isArray(arr)) return null;
  const seen = new Set(), out = [];
  for (const l of arr.slice(0, 100)){ const c = cleanList(l); if (c && !seen.has(c.id)){ seen.add(c.id); out.push(c); } }
  return out;
}
function cleanFreq(obj){
  const out = {}; if (!isObj(obj)) return out;
  let n = 0;
  for (const [k, v] of Object.entries(obj)){
    if (n >= 5000) break;
    if (!okKey(k) || !isObj(v)) continue;
    const o = {n:cNum(0, 1e7)(v.n) || 0, name:cStr(200)(v.name) || k};
    const c = cCat(v.cat); if (c) o.cat = c;
    if (isObj(v.cats)){ o.cats = {}; for (const [t, cc] of Object.entries(v.cats)) if (/^[a-z_]{1,16}$/.test(t) && cCat(cc)) o.cats[t] = cc; }
    const pr = cNum(0, 1e6)(v.price); if (pr !== undefined) o.price = pr;
    if (typeof v.shop === "string" && SID_RE.test(v.shop)) o.shop = v.shop;
    if (typeof v.shopType === "string" && /^[a-z_]{1,16}$/.test(v.shopType)) o.shopType = v.shopType;
    out[k] = o; n++;
  }
  return out;
}
function cleanStores(obj){
  const out = {}; if (!isObj(obj)) return out;
  for (const [id, v] of Object.entries(obj)){
    if (!SID_RE.test(id) || BAD_KEYS.has(id) || !isObj(v)) continue;
    const order = Array.isArray(v.order) ? v.order.filter(c=>cCat(c)).slice(0, 200) : [];
    if (v.custom === true) out[id] = {custom:true, name:(cStr(40)(v.name) || "Mein Markt"), type:(typeof v.type === "string" && /^[a-z_]{1,16}$/.test(v.type) ? v.type : "lm"), order};
    else out[id] = {order};
  }
  return out;
}
function cleanPos(obj){
  const out = {}; if (!isObj(obj)) return out;
  for (const [sid, m] of Object.entries(obj)){
    if (!SID_RE.test(sid) || BAD_KEYS.has(sid) || !isObj(m)) continue;
    const mm = {};
    for (const [n, v] of Object.entries(m)){
      if (!okKey(n)) continue;
      if (typeof v === "number" && isFinite(v) && Math.abs(v) < 1000) mm[n] = v;
      else if (isObj(v) && typeof v.f === "number" && isFinite(v.f) && Math.abs(v.f) < 10 && (v.a === null || v.a === undefined || cCat(v.a))) mm[n] = {a: v.a == null ? null : v.a, f:v.f};
    }
    out[sid] = mm;
  }
  return out;
}
function cleanDishes(arr){
  if (!Array.isArray(arr)) return [];
  const out = [];
  for (const d of arr.slice(0, 500)){
    if (!isObj(d) || typeof d.id !== "string" || !ID_RE.test(d.id) || typeof d.name !== "string") continue;
    const items = (Array.isArray(d.items) ? d.items : []).slice(0, 300).map(i=>{
      if (!isObj(i) || typeof i.name !== "string" || !i.name.trim()) return null;
      const o = {name:i.name.slice(0, 200)}; if (typeof i.qty === "string") o.qty = i.qty.slice(0, 60); if (typeof i.note === "string") o.note = i.note.slice(0, 300); if (cCat(i.cat)) o.cat = i.cat;
      return o;
    }).filter(Boolean);
    const o = {id:d.id, name:d.name.slice(0, 60), items, servings: Math.round(cNum(1, 999)(d.servings) || 2)};
    if (d.tpl === true) o.tpl = true;
    out.push(o);
  }
  return out;
}
function cleanCodes(obj){
  const out = {}; if (!isObj(obj)) return out;
  for (const [code, v] of Object.entries(obj)){
    if (!/^[0-9]{6,14}$/.test(code) || !isObj(v) || typeof v.name !== "string") continue;
    const o = {name:v.name.slice(0, 200), qty:cStr(60)(v.qty) || "", note:cStr(300)(v.note) || ""}; if (cCat(v.cat)) o.cat = v.cat;
    out[code] = o;
  }
  return out;
}
function getItems(lid){ return cleanItems(lsGet(itemsKey(lid), {})); }
function lsSet(k,v){
  try{ localStorage.setItem(LS+"."+k, JSON.stringify(v)); }catch(e){}
  if (k === "items" || k.startsWith("items.")) try{ syncTouched(k === "items" ? "main" : k.slice(6)); }catch(e){}   // gemeinsame Liste: Änderung weitergeben
}
showPrices = lsGet("prices", false) === true;
showIcons = lsGet("icons", false) === true;   // standardmäßig aus

let storeId = (v=>typeof v === "string" && SID_RE.test(v) ? v : "standard")(lsGet("store","standard"));
let itemPos = cleanPos(lsGet("itempos", {}));                      // {marktId: {artikelname: {a: Bereich davor, f: Anteil}}}

/* ---------- Mehrere Listen ----------
   Jede Liste hat eigene Artikel und merkt sich ihren Markt. Die erste Liste ("main")
   nutzt den alten Speicherplatz "items", damit bestehende Listen erhalten bleiben. */
let lists = cleanLists(lsGet("lists", null));
if (!Array.isArray(lists) || !lists.length) lists = [{id:"main", name: EN ? "Shopping list" : "Einkaufsliste", store:storeId}];
let listId = String(lsGet("listId", "main") || "main");
if (!lists.find(l=>l.id===listId)) listId = lists[0].id;
function itemsKey(id){ return id === "main" ? "items" : "items." + id; }
function curList(){ return lists.find(l=>l.id===listId) || lists[0]; }
/* Ansicht einer Liste: "cat" = mit Kategorien (ein Markt), "multi" = nach Läden, "simple" = einfach untereinander */
function viewOf(l){ l = l || curList(); return l.view || (l.simple ? "simple" : "cat"); }
function saveLists(){ lsSet("lists", lists); lsSet("listId", listId); }
if (curList().store) storeId = curList().store;
state.items = getItems(listId);
state.stores = cleanStores(lsGet("stores",{}));
state.freq = cleanFreq(lsGet("freq",{}));

function persistLocal(){ lsSet(itemsKey(listId), state.items); lsSet("stores",state.stores); lsSet("freq",state.freq); }

const queues = new Map();
function queued(key, fn){
  const prev = queues.get(key) || Promise.resolve();
  const next = prev.catch(()=>{}).then(fn);
  queues.set(key, next);
  return next.catch(e => { toast(e && e.code==="quota_exceeded" ? "Speicher voll: bitte erledigte Artikel entfernen." : "Konnte nicht speichern. Bitte nochmal versuchen."); });
}
function newId(){ return Date.now().toString(36)+Math.random().toString(36).slice(2,7); }

const api = {
  setItem(id, data){
    const c = ID_RE.test(id) ? cleanItem(data) : null; if (!c) return;      // nur geprüfte Artikel speichern
    if (db) return queued("i/"+id, ()=>db.doc("items/"+id).set(c));
    state.items[id] = c; persistLocal(); render();
  },
  updateItem(id, patch){
    if (db) return queued("i/"+id, ()=>db.doc("items/"+id).update(patch));
    if (state.items[id]){ const c = cleanItem(Object.assign({}, state.items[id], patch)); if (c){ for (const k of Object.keys(state.items[id])) if (!(k in c)) delete state.items[id][k]; Object.assign(state.items[id], c); } }
    persistLocal(); render();
  },
  removeItem(id){
    if (db) return queued("i/"+id, ()=>db.doc("items/"+id).delete());
    delete state.items[id]; persistLocal(); render();
  },
  saveStore(id, data){
    if (db) return queued("s/"+id, ()=>db.doc("stores/"+id).set(data));
    state.stores[id] = data; persistLocal(); render();
  },
  removeStore(id){
    if (db) return queued("s/"+id, ()=>db.doc("stores/"+id).delete());
    delete state.stores[id]; persistLocal(); render();
  },
  learn(entries){ // [{name,cat}]
    const patch = {};
    for (const e of entries){
      const k = e.name.toLowerCase().trim(); if (!okKey(k)) continue;
      const old = state.freq[k] || {n:0};
      patch[k] = Object.assign({}, old, {n:(old.n||0)+(e.count?1:0), cat:e.cat || old.cat, name:e.name});
      if (e.cat && CATS[e.cat] && CATS[e.cat].t !== "*") patch[k].cats = Object.assign({}, old.cats || {}, {[CATS[e.cat].t]: e.cat});
      if (e.cat === "sonst" && e.explicit) patch[k].cats = Object.assign({}, old.cats || {}, {[e.type || currentType()]: "sonst"});   // bewusst „Sonstiges“
      if (typeof e.price === "number") patch[k].price = e.price;
    }
    if (!Object.keys(patch).length) return;
    if (db) return queued("freq", ()=> state.freqExists ? db.doc("meta/freq").update({items:patch}) : db.doc("meta/freq").set({items:Object.assign({},state.freq,patch)}));
    Object.assign(state.freq, patch); persistLocal(); render();
  }
};

/* ---------- Märkte ---------- */
/* Die Marktliste wird nur neu aufgebaut, wenn sich etwas an deinen Märkten geändert hat (spart beim Abhaken und Umschalten viel Rechenzeit) */
let storeMemo = {key:null, list:null};
function storeList(){
  const key = JSON.stringify(state.stores);
  if (storeMemo.key === key) return storeMemo.list;
  storeMemo = {key, list:buildStoreList()};
  return storeMemo.list;
}
function buildStoreList(){
  const list = BUILTIN.map(b => {
    const o = state.stores[b.id];
    return {id:b.id, name:b.name, type:b.type, order:fixOrder(o && o.order ? o.order : b.order, b.type), builtin:true, edited:!!o, region:b.region};
  });
  for (const id in state.stores){
    const s = state.stores[id];
    if (s && s.custom){ const ty = TYPES[s.type] ? s.type : "lm"; list.push({id, name:s.name||"Mein Markt", type:ty, order:fixOrder(s.order, ty), builtin:false}); }
  }
  return list;
}
const SPLIT = {grund:["nudeln","backen","gewuerz"], kuehl:["feinkost"], suess:["knabber"], getraenke:["alkohol"], konserven:["international"], haushalt:["nonfood"]};
function fixOrder(o, type){
  const ok = c=>CATS[c] && (CATS[c].t === type || c === "sonst");
  const out = [];
  for (const c of (o||[])){
    if (ok(c) && !out.includes(c)) out.push(c);
    for (const e of SPLIT[c] || []) if (ok(e) && !out.includes(e) && !(o||[]).includes(e)) out.push(e);   // aufgeteilte Kategorien
  }
  for (const c of catsOf(type).concat("sonst")) if (!out.includes(c)) out.push(c);
  return out;
}
function storeById(id){
  if (typeof id === "string" && id.startsWith("g.")){ const b = storeList().find(s=>s.id === id.slice(2)); return b ? coarseOf(b) : null; }
  return storeList().find(s=>s.id===id) || null;
}
/* Grobe Fassung eines Markts („g.rewe“): gleiche Art, aber nur die groben Bereiche. Ihre Reihenfolge ergibt sich
   aus der Reihenfolge der feinen Kategorien dieses Markts (bei Aldi z. B. Kühlregal hinten) und lässt sich eigens ändern. */
let coarseMemo = {key:null, map:new Map()};
function grobOrder(base){
  const pos = g=>{ let m = 999; for (const c of (g[2] || catsOf(base.type))){ const ix = base.order.indexOf(c); if (ix >= 0 && ix < m) m = ix; } return m; };
  return GROUPS[base.type].slice().sort((a, b)=>pos(a) - pos(b)).map(g=>g[0]);
}
function coarseOf(base){
  if (!base || base.coarse || !GROUPS[base.type]) return base;
  storeList();
  if (coarseMemo.key !== storeMemo.key) coarseMemo = {key:storeMemo.key, map:new Map()};
  let c = coarseMemo.map.get(base.id); if (c) return c;
  const id = "g." + base.id, saved = state.stores[id], def = grobOrder(base);
  let order = def;
  if (saved && Array.isArray(saved.order)){ order = saved.order.filter(k=>def.includes(k)); for (const k of def) if (!order.includes(k)) order.push(k); }
  c = {id, base:base.id, name:base.name, type:base.type, coarse:true, builtin:true, edited:!!saved, order};
  coarseMemo.map.set(base.id, c);
  return c;
}
/* Läden einer Liste „Nach Läden“:
   - selbst gewählte Läden (z. B. Rewe, OBI) in deiner Reihenfolge
   - dazu automatisch je Markt-Art ein allgemeiner Laden („Supermarkt“, „Baumarkt“ …), solange du für diese Art keinen gewählt hast.
   So landen „20 Eier“ und „Hammer“ ohne Einstellen bei Supermarkt und Baumarkt. */
const AUTO_TYPES = ["lm","drog","bau","getr","apo","tierb","moebel","elek","garten"];
const AUTO_STD = {lm:"standard", drog:"drog_std", bau:"bau_std", getr:"getr_std", apo:"apo_std", tierb:"tier_std", moebel:"moebel_std", elek:"elek_std", garten:"garten_std"};
const TYPE_ONE = EN ? EN.typeOne : {lm:"Supermarkt", drog:"Drogerie", bau:"Baumarkt", getr:"Getränkemarkt", apo:"Apotheke", tierb:"Tierbedarf", moebel:"Möbelhaus", elek:"Elektronikmarkt", rest:"Restposten", intl:"Asia-Markt", garten:"Gartencenter", wmarkt:"Wochenmarkt"};
function routeShops(){
  if (viewOf() === "multi" && curList().grob){         // Bereiche: gewählte Märkte und Abschnitte, in denen gerade etwas steht
    const ls = listShops(), u = new Set(usedShops().map(x=>x.id)), out = ls.filter(x=>!x.auto || u.has(x.id));
    return out.length ? out : [ls[0]];
  }
  const c = chosenShops(), u = usedShops(); const out = c.concat(u.filter(s=>!c.some(x=>x.id === s.id))); return out.length ? out : [listShops()[0]]; }
function chosenShops(l){ l = l || curList(); return (l.shops || []).map(storeById).filter(Boolean); }
function listShops(l){
  l = l || curList();
  const chosen = chosenShops(l);
  if (viewOf(l) !== "multi") return chosen.length ? chosen : [currentStore()];
  if (l.grob){
    // Bereiche: immer Supermarkt, Drogerie, Baumarkt (gewählte Märkte dieser Arten ersetzen die allgemeinen), dazu weitere gewählte Läden
    const out = GROB_TYPES.map(t=>{
      const c = chosen.find(s=>s.type === t);
      const g = coarseOf(c || storeById(AUTO_STD[t]));
      return c ? g : Object.assign({}, g, {name:TYPE_ONE[t], auto:true});
    });
    return out.concat(chosen.filter(s=>!GROB_TYPES.includes(s.type)));
  }
  const have = new Set(chosen.map(s=>s.type));
  const autos = AUTO_TYPES.filter(t=>!have.has(t)).map(t=>{ const b = storeById(AUTO_STD[t]); return b && Object.assign({}, b, {name:TYPE_ONE[t], auto:true}); }).filter(Boolean);
  return chosen.concat(autos);
}
/* Läden, in denen gerade etwas offen ist (für Kopfzeile und Übersichten) */
function usedShops(l){
  l = l || curList();
  const its = Object.values(l.id === listId ? state.items : getItems(l.id)).filter(i=>!i.done);
  const shops = listShops(l), used = new Set(its.map(i=>shopFor(i, shops).id));
  return shops.filter(s=>used.has(s.id));
}
function shortShops(l){ const p = shopsText(l).split(" · "); return p.length > 3 ? p.slice(0, 3).join(", ") + ` +${p.length - 3}` : p.join(", "); }
function shopsText(l){
  l = l || curList();
  const u = usedShops(l);
  if (u.length) return u.map(x=>x.name).join(" · ");
  const c = chosenShops(l);
  return c.length ? c.map(x=>x.name).join(" · ") + " · automatisch" : "automatisch";
}
/* Welcher Laden passt zu einem Artikel? Eigene Wahl > gemerkte Wahl > Erkennung.
   Bei Gleichstand gewinnt der Fachmarkt (Shampoo → Drogerie statt Supermarkt-Regal „Drogerie“). */
/* Nebensortimente: Gibt es einen Laden, der darauf spezialisiert ist, gewinnt der (Katzenfutter → Fressnapf statt dm) */
const SIDE = new Set(["drogerie","haushalt","baby","tier","nonfood","getraenke","alkohol","international",   // Supermarkt
  "d_tier","d_food","d_foto", "b_garten","b_haushalt", "gc_tier", "m_food","m_pflanzen","m_licht","m_kochen", "g_zub", "i_getr"]);
const TYPE_BIAS = {rest:-4, wmarkt:1};
function shopFor(i, stores){
  stores = stores || listShops();
  if (stores.length === 1) return stores[0];
  if (i.shop){ const s = stores.find(x=>x.id === i.shop); if (s) return s; }
  const ch = chainIn(i.name);                            // „… dm“ / „… Rossmann“: passender Laden der Liste
  if (ch){
    const s = stores.find(x=>!x.auto && wordsOf(x.name).includes(ch.w)) || stores.find(x=>x.type === ch.type && !x.auto) || stores.find(x=>x.type === ch.type);
    if (s) return s;
  }
  const f = state.freq[i.name.toLowerCase()];
  if (f && f.shop){ const s = stores.find(x=>x.id === f.shop) || stores.find(x=>x.type === f.shopType); if (s) return s; }
  // Ohne Treffer: in den Supermarkt (falls dabei), sonst in den ersten Laden
  let best = stores.find(s=>s.type === "lm") || stores[0], bestV = 0;
  // Automatische Fachmärkte nur für Dinge, die es im Supermarkt nicht gibt (Hammer → Baumarkt).
  // Ausnahme Drogerie-Artikel: Shampoo, Zahnpasta & Co. kommen in die Drogerie (der Supermarkt bekommt dafür keine eigene Rubrik).
  // Selbst gewählte Läden (z. B. dm) bekommen ohnehin alles aus ihrem Sortiment.
  const lmc = stores.some(s=>s.auto && s.type !== "lm") ? scoreCat(i.name, "lm", true) : [null, 0];
  const drogOnly = lmc[0] === "drogerie" || lmc[0] === "baby";      // Drogerie- und Baby-Artikel (Windeln, Babybrei …) gibt es nicht im Supermarkt-Abschnitt
  const lmKnows = lmc[1] > 0 && !drogOnly;
  if (drogOnly){ const d = stores.find(x=>x.type === "drog"); if (d) return d; }
  // Haushalts-/Non-Food-Sachen, die der Baumarkt kennt (Glühbirne, Holzleim, Gartenschlauch, Mausefalle …), gehören in den Baumarkt
  if (lmc[0] === "haushalt" || lmc[0] === "nonfood"){ const bs = stores.find(x=>x.type === "bau"); if (bs && scoreCat(i.name, "bau", true)[1] > 0) return bs; }
  for (const s of stores){
    // Kennt der Supermarkt den Artikel, bleibt er dort – außer ein Fachmarkt kennt ihn deutlich besser
    // (z. B. „Gartenschlauch“: Baumarkt genau, Supermarkt nur über „…lauch“)
    if (s.auto && s.type !== "lm" && lmKnows && scoreCat(i.name, s.type, true)[1] <= lmc[1] + 40) continue;
    if (s.auto && drogOnly && s.type !== "lm" && s.type !== "drog") continue;   // Drogerie-Artikel nicht in Apotheke & Co.
    const [c, sc] = scoreCat(i.name, s.type, true);      // Ladenwahl nach Wortschatz; gemerkte Kategorien zählen hier nicht
    if (!sc) continue;
    const v = sc + (TYPE_BIAS[s.type] || 0) - (SIDE.has(c) ? 5 : 0) - (s.auto ? 1 : 0);   // bei Gleichstand gewinnt der selbst gewählte Laden
    if (v > bestV){ bestV = v; best = s; }
  }
  return best;
}

/* Kategorie eines Artikels im aktuellen Markt (passt die gespeicherte nicht zur Markt-Art, neu erkennen) */
function catIn(i, st){
  st = st || currentStore();
  if (st.coarse){                                     // grober Bereich: selbst gewählter Bereich > gelernter > aus der feinen Kategorie
    const gt = st.type + "_g";
    if (CATS[i.cat] && CATS[i.cat].t === gt) return i.cat;
    const f = state.freq[String(i.name).toLowerCase()];
    if (f && f.cats && f.cats[gt] && CATS[f.cats[gt]]) return f.cats[gt];
    const fine = (CATS[i.cat] && i.cat !== "sonst" && CATS[i.cat].t === st.type) ? i.cat : guessCat(i.name, st.type);
    return GROUP_OF[st.type][fine] || st.order[st.order.length - 1];
  }
  return (CATS[i.cat] && i.cat !== "sonst" && CATS[i.cat].t === st.type) ? i.cat : guessCat(i.name, st.type);   // „Sonstiges“ je Laden neu prüfen
}
function currentStore(){ const l = storeList(); return l.find(s=>s.id===storeId) || l[0]; }
function setStore(id){
  if (!storeById(id)) return;
  storeId = id; lsSet("store", storeId); curList().store = id; saveLists();
  noteRecent(id); render();
}
function noteRecent(id){ lsSet("recentStores", [id].concat(lsGet("recentStores", []).filter(x=>x!==id)).slice(0, 6)); }

/* Art einer Liste: "grob" = Bereiche (Standard), "cat" = feine Kategorien eines Markts, "multi" = nach Läden (fein),
   "simple" = einfach untereinander, "todo" = To-do-Liste */
function kindOf(l){ l = l || curList(); if (l.todo) return "todo"; const v = viewOf(l); return v === "multi" && l.grob ? "grob" : v; }
function setKind(l, k){
  delete l.simple;
  if (k === "grob" || k === "multi"){
    if (!l.shops){ const st = l.store && storeById(l.store); l.shops = st && l.store !== "standard" && (k === "multi" || st.type === "lm") ? [l.store] : []; }
    l.view = "multi";
    if (k === "grob") l.grob = true; else delete l.grob;
  } else { l.view = k; delete l.grob; }
}
/* Neue Struktur (v41): Einkaufslisten einmalig auf „Bereiche“ umstellen. Gelernte Plätze einzelner Artikel ziehen mit um.
   Zurückstellen geht jederzeit unter Einstellungen → Ansicht. */
if (!lsGet("grobMig", false)){
  for (const l of lists){
    if (l.todo || l.grob) continue;
    const v = viewOf(l), st = l.store && storeById(l.store);
    if (v === "multi" || (v === "cat" && (!st || st.type === "lm"))) setKind(l, "grob");
  }
  for (const sid of Object.keys(itemPos)){
    const b = storeById(sid); if (!b || !GROUPS[b.type] || itemPos["g." + sid]) continue;
    const m = {};
    for (const [n, v] of Object.entries(itemPos[sid])){
      if (v && typeof v === "object" && typeof v.f === "number") m[n] = {a: v.a == null ? null : (GROUP_OF[b.type][v.a] || null), f:v.f};
    }
    if (Object.keys(m).length) itemPos["g." + sid] = m;
  }
  lsSet("itempos", itemPos); lsSet("grobMig", true); saveLists();
}

/* ---------- Marktwahl: erst die Art, dann der Name ----------
   Gängige Arten und Ketten stehen oben, der Rest klappt bei Bedarf auf. */
const MAIN_TYPES = ["lm","drog","bau","getr"];
const TYPE_ICON = {lm:"🛒", drog:"🧴", bau:"🔨", getr:"🥤", apo:"💊", tierb:"🐾", moebel:"🛋️", elek:"📺", rest:"🏷️", intl:"🥢", garten:"🌱", wmarkt:"🧺"};
const POPULAR = EN ? (LOCALE === "en-US" ? EN.popularUS : EN.popularUK) : {lm:["aldi","lidl","rewe","edeka","kaufland","penny","netto"], bau:["obi","hornbach","bauhaus","toom"], getr:["hoffmann","trinkgut"]};
function openStorePicker(opt){
  opt = opt || {};
  const ex = new Set(opt.exclude || []);
  const all = storeList().filter(s=>!ex.has(s.id) && (regionOk(s) || s.id === (opt.current !== undefined ? opt.current : storeId)));
  const cur = opt.current !== undefined ? opt.current : storeId;
  const curSt = all.find(s=>s.id===cur);
  let type = opt.type || (curSt && curSt.type) || "lm";
  if (!all.some(s=>s.type===type)) type = (MAIN_TYPES.concat(Object.keys(TYPES))).find(t=>all.some(s=>s.type===t)) || "lm";
  let moreTypes = !MAIN_TYPES.includes(type), moreNames = false;
  const recent = lsGet("recentStores", []).map(id=>all.find(s=>s.id===id)).filter(Boolean).slice(0, 4);
  const check = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  openSheet(`<h3>${esc(opt.title || "Markt wählen")}</h3>
    ${recent.length ? `<div class="pk-sec">Zuletzt</div><div class="pk-recent" id="pkRecent">${recent.map(s=>`<button class="chip${s.id===cur?" on":""}" type="button" data-pick="${esc(s.id)}"><span translate="no">${esc(s.name)}</span></button>`).join("")}</div>` : ""}
    <div class="pk-sec">1. Art des Markts</div>
    <div class="pk-types" id="pkTypes"></div>
    <button class="pk-more" type="button" id="pkMoreTypes"></button>
    <div class="pk-sec" id="pkNameHead">2. Name</div>
    <div class="menu-card pk-names" id="pkNames"></div>
    <button class="pk-more" type="button" id="pkMore" hidden></button>
    <button class="btn ghost" type="button" data-close>Abbrechen</button>`);
  const drawTypes = ()=>{
    const tys = Object.keys(TYPES).filter(t=>all.some(s=>s.type===t));
    const shown = moreTypes ? tys : tys.filter(t=>MAIN_TYPES.includes(t) || t===type);
    $("pkTypes").innerHTML = shown.map(t=>`<button class="pk-type" type="button" data-ptype="${t}" aria-pressed="${t===type}"><i aria-hidden="true">${TYPE_ICON[t]||"🏪"}</i><span>${esc(TYPES[t])}</span></button>`).join("");
    const rest = tys.length - shown.length;
    $("pkMoreTypes").textContent = moreTypes ? "Weniger Arten ▴" : `Weitere Arten (${rest}) ▾`;
    $("pkMoreTypes").hidden = !moreTypes && !rest;
  };
  const drawNames = ()=>{
    const list = all.filter(s=>s.type===type);
    const pop = POPULAR[type];
    const isMain = s => !s.builtin || !pop || pop.includes(s.id) || s.id.endsWith("_std") || s.id==="standard" || s.id===cur;
    const rank = s => !s.builtin ? 0 : (pop && pop.includes(s.id)) ? 1 + pop.indexOf(s.id) : (s.id.endsWith("_std") || s.id==="standard") ? 90 : 50;
    list.sort((a,b)=>rank(a)-rank(b));
    const main = list.filter(isMain), extra = list.filter(s=>!isMain(s));
    const row = s=>`<button class="pk-name${s.id===cur?" on":""}" type="button" data-pick="${esc(s.id)}"><b><span translate="no">${esc(s.name)}</span></b>${!s.builtin?"<small>eigener</small>":""}${s.id===cur?check:""}</button>`;
    $("pkNameHead").textContent = `2. ${TYPES[type]}`;
    $("pkNames").innerHTML = main.map(row).join("") + (moreNames ? extra.map(row).join("") : "");
    $("pkMore").hidden = !extra.length;
    $("pkMore").textContent = moreNames ? "Weniger anzeigen ▴" : `Weitere anzeigen (${extra.length}) ▾`;
  };
  drawTypes(); drawNames();
  document.querySelector(".sheet").addEventListener("click", e=>{
    const t = e.target.closest("[data-ptype]"), p = e.target.closest("[data-pick]");
    if (p){ opt.onPick && opt.onPick(p.dataset.pick); return; }
    if (t){ type = t.dataset.ptype; moreNames = false; drawTypes(); drawNames(); return; }
    if (e.target.closest("#pkMoreTypes")){ moreTypes = !moreTypes; drawTypes(); return; }
    if (e.target.closest("#pkMore")){ moreNames = !moreNames; drawNames(); }
  });
}

/* Laufweg aus der Abhak-Reihenfolge lernen:
   Die Gänge, in denen heute etwas abgehakt wurde, bekommen die Reihenfolge,
   in der du sie tatsächlich besucht hast. Alle anderen Gänge bleiben an ihrem Platz. */
/* ---------- Einzelne Artikel im Laufweg ----------
   Grundlage sind die Bereiche (Kategorien): Bereich Nr. k belegt die Plätze k bis k+1, seine Artikel stehen bei k+0,5.
   Einzelne Artikel können je Markt einen eigenen Platz bekommen (z. B. Eier gleich nach Obst, obwohl Milch ganz hinten steht). */
/* itemPos: {marktId: {artikelname: {a: Bereich davor, f: Anteil}}} – weiter oben geladen */
function posMap(st){ return (st && itemPos[st.id]) || {}; }
function savePos(st, map){ for (const k of Object.keys(map)) if (!okKey(k)) delete map[k]; if (Object.keys(map).length) itemPos[st.id] = map; else delete itemPos[st.id]; lsSet("itempos", itemPos); }
/* Platz relativ zu einem Bereich speichern – so bleibt er richtig, auch wenn du die Bereiche später umsortierst */
function pinAbs(st, v){
  if (typeof v === "number") return v;                                   // ältere Version: fester Platz
  if (!v || typeof v.f !== "number") return undefined;
  if (v.a == null) return -1 + v.f;
  const k = st.order.indexOf(v.a); return k < 0 ? undefined : k + v.f;
}
function pinRel(st, p){
  let k = Math.floor(p);
  if (k < 0) return {a:null, f:Math.max(0, Math.min(0.999, p + 1))};
  if (k >= st.order.length) k = st.order.length - 1;
  return {a:st.order[k], f:Math.max(0, Math.min(0.999, p - k))};
}
function effPos(i, st){
  const p = pinAbs(st, posMap(st)[i.name.toLowerCase()]);
  if (typeof p === "number") return p;
  const k = st.order.indexOf(catIn(i, st));
  if (k >= 0 && st.coarse){
    // grober Bereich: ungelernte Artikel nach der feinen Reihenfolge des Markts verteilen (Fleisch, Milch & Käse … stehen im Laden ja nicht am selben Fleck).
    // Gelernte Plätze einzelner Artikel (Abhaken → „Einzelne Artikel anpassen“) gehen immer vor.
    const base = storeById(st.base);
    if (base){
      const fine = (CATS[i.cat] && CATS[i.cat].t === st.type && i.cat !== "sonst") ? i.cat : guessCat(i.name, st.type);
      const ix = base.order.indexOf(fine);
      if (ix >= 0) return k + 0.05 + 0.9 * ix / base.order.length;
    }
  }
  return (k < 0 ? st.order.length : k) + 0.5;
}
function sortForStore(list, st){ return list.map(i=>[effPos(i, st), i]).sort((a, b)=>a[0] - b[0] || (a[1].t || 0) - (b[1].t || 0)).map(x=>x[1]); }
/* Liste in Laufweg-Reihenfolge; eine Überschrift, sobald der Bereich wechselt. Im Einkaufsmodus ohne Überschriften. */
function sectionsHtml(items, st){
  const sorted = sortForStore(items, st);
  if (st.order.length < 2) return sorted.length ? `<ul class="items${shopOn ? " flat" : ""}">${sorted.map(i=>rowHtml(i, catIn(i, st))).join("")}</ul>` : "";   // Drogerie/Baumarkt: ohne Unterteilung
  if (shopOn) return sorted.length ? `<ul class="items flat">${sorted.map(i=>rowHtml(i, catIn(i, st))).join("")}</ul>` : "";
  let html = "", run = [], rc = null;
  const flush = ()=>{ if (run.length) html += `<section class="aisle"><div class="sign"><div class="name">${esc(CATS[rc].l)}</div><div class="count">${run.length}</div></div><ul class="items">${run.map(i=>rowHtml(i, rc)).join("")}</ul></section>`; run = []; };
  for (const i of sorted){ const c = catIn(i, st); if (c !== rc){ flush(); rc = c; } run.push(i); }
  flush();
  return html;
}

/* ---------- Nach dem Einkauf: Weg vergleichen ----------
   Weg = abgehakte Artikel in der Reihenfolge der Häkchen (bei „Nach Läden“ nur die des jeweiligen Ladens). */
/* Ein Einkauf = Häkchen ohne längere Pause (3 Std.). Ältere Häkchen (z. B. vom letzten Mal nicht entfernt) zählen nicht mit. */
const TRIP_GAP = 3 * 3600e3;
function tripDone(st){
  const done = Object.values(state.items).filter(i=>i.done && i.dt > 0);
  const mine = (st && viewOf() === "multi") ? done.filter(i=>shopFor(i, listShops()).id === st.id) : done;
  return mine.sort((a, b)=>a.dt - b.dt);
}
function tripWalk(st){
  const all = tripDone(st);
  let k = all.length - 1; while (k > 0 && all[k].dt - all[k - 1].dt <= TRIP_GAP) k--;
  return all.slice(Math.max(0, k));
}
function tripOlder(st){ const all = tripDone(st), w = tripWalk(st); return all.slice(0, all.length - w.length); }
/* „heute“, „gestern“ oder „Mo., 20.10.“ – und die Uhrzeit */
function dayLabel(ts){
  const d = new Date(ts), t = new Date(), s0 = x=>new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((s0(t) - s0(d)) / 864e5);
  if (diff === 0) return EN ? "today" : "heute";
  if (diff === 1) return EN ? "yesterday" : "gestern";
  return d.toLocaleDateString(LOCALE, {weekday:"short", day:"2-digit", month:"2-digit"});
}
function timeLabel(ts){ return new Date(ts).toLocaleTimeString(LOCALE, {hour:"2-digit", minute:"2-digit"}); }
function whenLabel(ts){ return `${dayLabel(ts)}, ${timeLabel(ts)}`; }
function tripSpan(walk){
  const a = walk[0].dt, b = walk[walk.length - 1].dt;
  if (dayLabel(a) !== dayLabel(b)) return `${whenLabel(a)} – ${whenLabel(b)}`;
  return timeLabel(a) === timeLabel(b) ? whenLabel(a) : `${dayLabel(a)}, ${timeLabel(a)}–${timeLabel(b)}`;
}
function tripKey(st){ return Math.max(0, ...tripWalk(st).map(i=>i.dt || 0)); }
function learnDeclined(st){
  const n = lsGet("learnNo", null);
  if (n && n.store !== undefined) return n.store === st.id && n.trip === tripKey(st);   // ältere Speicherform
  return !!(n && n[st.id] === tripKey(st));
}
function markTripDone(st){ const n = lsGet("learnNo", null); const m = (n && n.store === undefined) ? n : {}; m[st.id] = tripKey(st); lsSet("learnNo", m); }
/* Bereiche in anderer Reihenfolge als gespeichert? (Artikel mit eigenem Platz zählen hier nicht) */
function learnedOrder(st, walk){
  const pins = posMap(st);
  walk = (walk || tripWalk(st)).filter(i=>pinAbs(st, pins[i.name.toLowerCase()]) === undefined);
  const seen = [];
  for (const i of walk){ const c = catIn(i, st); if (!seen.includes(c)) seen.push(c); }
  if (seen.length < 2) return null;
  const slots = seen.map(c=>st.order.indexOf(c)).sort((a, b)=>a - b);
  const next = st.order.slice();
  slots.forEach((slot, ix)=>{ next[slot] = seen[ix]; });
  return next.join() === st.order.join() ? null : next;
}
/* Artikel, die heute nicht zur angezeigten Reihenfolge passten – auch innerhalb eines Bereichs (z. B. Milch und Eier).
   Es bleibt die längste Folge, die zur Anzeige passt; der Rest gilt als „heute woanders“. */
function tripOutliers(st, walk){
  walk = walk || tripWalk(st); if (walk.length < 2) return [];
  const disp = sortForStore(walk, st), rank = new Map(disp.map((i, ix)=>[i, ix]));
  const r = walk.map(i=>rank.get(i)), n = r.length, prev = Array(n).fill(-1);
  const cats = walk.map(i=>catIn(i, st)), cnt = {}; cats.forEach(c=>{ cnt[c] = (cnt[c] || 0) + 1; });
  const wt = cats.map(c=>1 + (cnt[c] === 1 ? 0.01 : 0)), len = wt.slice();   // allein stehende Bereiche eher behalten
  for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) if (r[j] < r[i] && len[j] + wt[i] > len[i] + 1e-9){ len[i] = len[j] + wt[i]; prev[i] = j; }
  let best = 0; for (let i = 1; i < n; i++) if (len[i] > len[best]) best = i;
  const keep = new Set(); for (let i = best; i >= 0; i = prev[i]) keep.add(i);
  return walk.filter((_, i)=>!keep.has(i));
}
/* Ausgewählte Artikel bekommen ihren Platz zwischen den Nachbarn von heute – wenn möglich im eigenen Bereich */
function applyTripPositions(st, walk, sel){
  const map = Object.assign({}, posMap(st)), n = walk.length;
  const e = walk.map(i=>effPos(i, st)), fin = e.slice(), changed = new Set();
  const catk = ix=>{ const k = st.order.indexOf(catIn(walk[ix], st)); return k < 0 ? st.order.length : k; };
  for (let i = 0; i < n; ){
    if (!sel[i]){ i++; continue; }
    let j = i; while (j < n && sel[j]) j++;
    let a = i > 0 ? fin[i - 1] : null, b = j < n ? fin[j] : null;
    if (a == null && b == null){ i = j; continue; }
    if (a == null) a = b - 0.2;
    if (b == null) b = a + 0.2;
    if (b <= a) b = a + 0.01 * (j - i + 1);                              // gleicher Platz: knapp dahinter
    const k0 = catk(i), same = Array.from({length:j - i}, (_, x)=>catk(i + x)).every(k=>k === k0);
    const lo = same ? Math.max(a, k0) : a, hi = same ? Math.min(b, k0 + 1) : b;
    const A = hi > lo ? lo : a, B = hi > lo ? hi : b;
    for (let x = 0; x < j - i; x++){ fin[i + x] = A + (B - A) * (x + 1) / (j - i + 1); changed.add(i + x); }
    i = j;
  }
  // Gleichstand im selben Bereich: die heutige Reihenfolge festhalten (nur, wo es nötig ist)
  for (let ix = 1; ix < n; ix++){
    if (!changed.has(ix) && Math.abs(fin[ix] - e[ix]) < 1e-9 && fin[ix] <= fin[ix - 1] && catk(ix) === catk(ix - 1) && changed.has(ix - 1)){
      fin[ix] = fin[ix - 1] + 0.005; changed.add(ix);
    }
  }
  for (const ix of changed) map[walk[ix].name.toLowerCase()] = pinRel(st, fin[ix]);
  savePos(st, map);
  return [...changed].filter(ix=>sel[ix]).length;
}
/* Weicht der heutige Weg ab? (null = passt / schon beantwortet). Nicht abgehakte Artikel zählen nicht –
   so lässt sich der Weg auch anpassen, wenn es etwas nicht gab. */
function tripDeviation(st){
  if (!st) return null;
  const walk = tripWalk(st);
  if (walk.length < 2 || learnDeclined(st)) return null;
  const lo = learnedOrder(st, walk), outl = tripOutliers(st, walk);
  return (lo || outl.length) ? {walk, lo, outl} : null;
}
function tripStores(){ const v = viewOf(); return v === "multi" ? listShops() : v === "simple" ? [] : [currentStore()]; }
function pendingTrips(){ return tripStores().filter(st=>tripDeviation(st)); }
function storeHasOpen(st){
  const open = Object.values(state.items).filter(i=>!i.done);
  return viewOf() === "multi" ? open.some(i=>shopFor(i, listShops()).id === st.id) : open.length > 0;
}
function tripAskHtml(st, d, open){
  const sid = esc(st.id), out = new Set(d.outl), older = tripOlder(st);
  const meta = `<div class="tripmeta"><span>Gilt für:</span> <b translate="no">${esc(st.name)}</b><br><span>Einkauf</span> <span translate="no">${esc(tripSpan(d.walk))}</span></div>`;
  const items = `<details class="tripitems"${open ? " open" : ""}><summary><span>So hast du abgehakt</span> <span translate="no">(${d.walk.length})</span></summary><ol>${d.walk.map(i=>
      `<li><span translate="no">${esc(i.name)}</span> <small translate="no">${esc(whenLabel(i.dt))}</small>${out.has(i) ? ` <em>an anderer Stelle</em>` : ""}</li>`).join("")}</ol>${older.length
      ? `<p class="tripold"><span>Nicht berücksichtigt, weil früher abgehakt:</span> <span translate="no">${older.map(i=>`${esc(i.name)} (${esc(dayLabel(i.dt))})`).join(", ")}</span></p>` : ""}</details>`;
  return `${meta}${d.lo
      ? `<p>Du bist heute anders gelaufen als gespeichert. Soll <span translate="no">${esc(st.name)}</span> sich diese Reihenfolge merken?</p>`
      : `<p>Einige Artikel standen heute an anderer Stelle. Willst du ihnen einen eigenen Platz geben?</p>`}
    <div class="learnrow">${d.lo ? `<button class="btn tag" type="button" data-act="learn" data-store="${sid}">Ganze Reihenfolge übernehmen</button>` : ""}<button class="btn ${d.lo ? "learnno" : "tag"}" type="button" data-act="learnitems" data-store="${sid}">Einzelne Artikel anpassen</button><button class="btn learnno" type="button" data-act="learnno" data-store="${sid}">Nein, danke</button></div>${items}`;
}
/* Hinweis nach dem Einkauf (für einen Markt bzw. einen Laden der Liste) */
function tripPromptHtml(st, title){
  const d = tripDeviation(st);
  if (!d) return title ? "" : `<div class="allgood"><span>Alles im Wagen. Ab zur Kasse!</span></div>`;
  return `<div class="allgood"><span>${title ? `<span translate="no">${esc(st.name)}</span>: <span>alles im Wagen.</span>` : "Alles im Wagen. Ab zur Kasse!"}</span>${tripAskHtml(st, d)}</div>`;
}
function storeForAct(b){ const id = b.dataset.store; return (viewOf() === "multi" ? listShops().find(s=>s.id === id) : null) || storeById(id) || currentStore(); }
/* Antwort auf die Frage – aus der Liste oder aus dem Fenster „Laufweg anpassen?“ */
function tripAct(act, st, then){
  if (act === "learn"){
    const lo = learnedOrder(st);
    if (lo){ saveOrder(st, lo); toast(`Reihenfolge für ${st.name} gespeichert.`); }
    markTripDone(st); then(); return;
  }
  if (act === "learnitems"){ openTripAdjust(st, then); return; }
  if (act === "learnno"){ markTripDone(st); toast("Okay, die gespeicherte Reihenfolge bleibt."); then(); }
}
/* Fenster „Laufweg anpassen?“ – nach dem Einkaufsmodus, über „Weg anpassen“ im Wagen
   oder vor „Erledigte entfernen“. Auch wenn noch nicht alles abgehakt ist. */
function openTripReview(opt){
  opt = opt || {};
  let handoff = false, finished = false;
  const finish = ()=>{ if (finished) return; finished = true; render(); if (opt.after) opt.after(); };
  let first = true;
  const draw = ()=>{
    if (!first) render();                 // beim ersten Öffnen ist die Liste schon aktuell
    first = false;
    const ps = pendingTrips();
    if (!ps.length){ handoff = false; if (sheetCleanup) closeSheet(); else finish(); return; }
    handoff = true;
    openSheet(`<h3>Laufweg anpassen?</h3>
      <p class="note"><span>${opt.intro || "Du bist heute anders gelaufen, als die Liste sortiert ist."}</span> <span>Was du nicht abgehakt hast (z. B. weil es das nicht gab), bleibt an seinem Platz.</span></p>
      ${ps.map(st=>{ const d = tripDeviation(st); return `<div class="allgood trip">${tripAskHtml(st, d, true)}</div>`; }).join("")}
      <button class="btn ghost" type="button" id="trSkip">${opt.after ? "Überspringen" : "Später"}</button>`, ()=>{ if (!handoff) finish(); });
    handoff = false;
    $("trSkip").onclick = closeSheet;
    document.querySelector(".sheet").addEventListener("click", e=>{
      const b = e.target.closest("[data-act]"); if (!b) return;
      const act = b.dataset.act; if (act === "learnitems") handoff = true;
      tripAct(act, storeForAct(b), draw);
    });
  };
  draw();
}
function openTripAdjust(st, then){
  st = st || currentStore();
  const walk = tripWalk(st);
  const out = new Set(tripOutliers(st, walk));
  const sel = walk.map(i=>out.has(i));
  openSheet(`<h3>Einzelne Artikel einsortieren</h3>
    <div class="tripmeta sheetmeta"><span>Gilt für:</span> <b translate="no">${esc(st.name)}</b>${walk.length ? ` · <span>Einkauf</span> <span translate="no">${esc(tripSpan(walk))}</span>` : ""}</div>
    <p class="note">So bist du gelaufen, von oben nach unten. Markiere die Artikel, die in deinem Markt an einer anderen Stelle stehen – sie bekommen einen eigenen Platz. Die Bereiche bleiben, wie sie sind.</p>
    <div class="imprev"><ul id="taList">${walk.map((i, ix)=>`<li class="mrow"><label class="mcheck"><input type="checkbox" data-tix="${ix}" ${sel[ix] ? "checked" : ""}>
      <span><span class="mname" translate="no">${esc(i.name)}</span><small><span>${esc(CATS[catIn(i, st)].l)}</span> · <span translate="no">${esc(whenLabel(i.dt))}</span>${out.has(i) ? " · <b>heute woanders</b>" : ""}</small></span></label></li>`).join("")}</ul></div>
    <button class="btn" type="button" id="taSave">Plätze speichern</button>
    <button class="btn ghost" type="button" data-close>Abbrechen</button>`);
  $("taList").addEventListener("change", e=>{ const cb = e.target.closest("[data-tix]"); if (cb) sel[+cb.dataset.tix] = cb.checked; });
  $("taSave").onclick = ()=>{
    const n = applyTripPositions(st, walk, sel);
    markTripDone(st);
    closeSheet(); render();
    toast(n ? `${n} Artikel einzeln einsortiert.` : "Nichts geändert.");
    if (then) then();
  };
}
function saveOrder(st, order){
  if (st.builtin) return api.saveStore(st.id, {order});
  return api.saveStore(st.id, {custom:true, name:st.name, type:st.type, order});
}

/* ---------- Oft gekauft ----------
   Zählt, wie oft du etwas eingetragen hast. Einstellbar im Menü: anzeigen, Anzahl, einzelne entfernen, alles zurücksetzen.
   Entfernen setzt nur den Zähler zurück – die gelernte Kategorie bleibt erhalten. */
let freqCfg = (c=>({show: c.show !== false, max: [6, 12, 20].includes(c.max) ? c.max : 12}))(isObj(lsGet("freqcfg", {})) ? lsGet("freqcfg", {}) : {});
function freqTop(){ return Object.entries(state.freq).filter(([k,v])=>v && v.n>0).sort((a,b)=>b[1].n-a[1].n); }

/* ---------- Render ---------- */
const $ = id => document.getElementById(id);
const CHECK = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
let justToggled = null;

function render(){
  // Markt-Knopf
  const st = currentStore(); $("storeTxt").textContent = st.name;

  const items = Object.entries(state.items).map(([id,v])=>Object.assign({id},v));
  let open = items.filter(i=>!i.done); const done = items.filter(i=>i.done);
  const total = items.length;
  $("progText").textContent = total ? `${done.length} von ${total}` : "leer";
  $("hint").hidden = !!total; $("hintPrice").hidden = !showPrices;
  document.querySelector(".sub .progress").style.visibility = total ? "" : "hidden";                            // Tipps nur bei leerer Liste
  $("listTitle").textContent = curList().name;
  syncStatusChanged();
  // Summe (nur wenn Preise eingetragen sind)
  const priced = items.filter(i=>lineTotal(i) > 0);
  if (priced.length){
    const sumAll = items.reduce((a,i)=>a+lineTotal(i), 0), sumCart = done.reduce((a,i)=>a+lineTotal(i), 0);
    const missing = items.length - priced.length;
    $("sumLine").innerHTML = `Im Wagen <b>${fmtEUR(sumCart)}</b> · Gesamt <b>${fmtEUR(sumAll)}</b>${missing ? ` <span>(${missing} ohne Preis)</span>` : ""}`;
    $("sumLine").hidden = false;
  } else $("sumLine").hidden = true;
  $("progBar").style.width = total ? (done.length/total*100)+"%" : "0";

  applyMode();
  let html = "";
  const todo = isTodo();
  $("hint").hidden = todo || !!total; $("hintTodo").hidden = !todo || !!total;
  const wf = $("whoFilter"); wf.hidden = !(todo && curList().share && myName() && total);
  if (!wf.hidden) wf.querySelectorAll("[data-wf]").forEach(b=>b.setAttribute("aria-pressed", b.dataset.wf === whoFilter ? "true" : "false"));
  const view = viewOf(), simple = view === "simple", multi = view === "multi";
  // „Weg anpassen“ im Wagen: wenn der Weg abweicht, die Frage aber noch nicht in der Liste steht (noch nicht alles abgehakt)
  const tripBtn = (!simple && done.length > 1 && pendingTrips().some(storeHasOpen)) ? `<button class="btn ghost" type="button" data-act="tripreview">Weg anpassen</button>` : "";
  $("storeChip").hidden = simple || multi || todo;               // einfache Liste: kein Markt nötig
  $("shopsChip").hidden = !multi;
  if (multi) $("shopsTxt").textContent = shopsText();
  if (!total && todo){
    html = `<div class="empty"><strong>Keine Aufgaben</strong>Tippe oben ein, was zu tun ist – mit Termin z. B. „Reifen wechseln morgen“.</div>`;
  } else if (todo){
    // Geteilte Liste: „Meine“ zeigt nur, was mir zugeteilt ist
    if (whoFilter === "mine" && curList().share && myName()){
      const me = myName().toLowerCase();
      const keep = i=>(i.who || "").toLowerCase() === me;
      const hid = open.filter(i=>!keep(i)).length;
      open = open.filter(keep);
      if (hid) html += `<p class="note" style="margin:10px 2px 0">${EN ? `${hid} more ${hid === 1 ? "task is" : "tasks are"} assigned to others or nobody.` : `${hid} weitere ${hid === 1 ? "Aufgabe ist" : "Aufgaben sind"} anderen oder niemandem zugeteilt.`}</p>`;
    }
    // To-dos: nach Fälligkeit gruppiert; ohne Termine einfach untereinander
    const bucket = i=>{ if (!i.due) return "none"; const n = dueDiff(i.due); return n < 0 ? "over" : n === 0 ? "today" : n === 1 ? "tom" : n < 7 ? "week" : "later"; };
    const B = [["over", "Überfällig"], ["today", "Heute"], ["tom", "Morgen"], ["week", "Diese Woche"], ["later", "Später"], ["none", "Ohne Termin"]];
    const sorted = open.sort((a, b)=>(a.due || "9999").localeCompare(b.due || "9999") || (a.t || 0) - (b.t || 0));
    const used = B.filter(([k])=>sorted.some(i=>bucket(i) === k));
    if (used.length === 1 && used[0][0] === "none") html += `<ul class="items">${sorted.map(rowHtml).join("")}</ul>`;
    else for (const [k, lbl] of used){ const g = sorted.filter(i=>bucket(i) === k); html += `<section class="aisle todo-sec ${k}"><div class="sign"><div class="name">${lbl}</div><div class="count">${g.length}</div></div><ul class="items">${g.map(rowHtml).join("")}</ul></section>`; }
    if (!open.length) html += `<div class="allgood"><span>Alles erledigt!</span></div>`;
    if (done.length){
      done.sort((a,b)=>(b.dt||0)-(a.dt||0));
      html += `<section class="cart"><div class="cart-head"><h2>Erledigt · ${done.length}</h2><div class="cart-btns"><button class="btn ghost" type="button" data-act="cleardone">Erledigte entfernen</button></div></div><ul class="items" style="margin-top:8px">${done.map(rowHtml).join("")}</ul></section>`;
    }
  } else if (!total){
    html = `<div class="empty"><strong>Noch nichts auf dem Zettel</strong>${simple
      ? "Tippe oben ein, was fehlt. Alles steht einfach untereinander."
      : curList().grob ? "Tippe oben ein, was fehlt – die Artikel landen automatisch bei Supermarkt, Drogerie oder Baumarkt. Oder tippe unten beim Laden auf +."
      : "Tippe oben ein, was fehlt. Die Artikel sortieren sich automatisch nach Kategorie."}</div>`;
    if (multi && curList().grob && !shopOn) for (const sh of listShops()) html += `<section class="shop noitems">${shopHead(sh, 0)}</section>`;
  } else if (multi){
    // Nach Läden: erst der Laden, darin die Kategorien in dessen Reihenfolge
    const shops = listShops();
    const by = new Map(shops.map(x=>[x.id, []]));
    for (const i of open) by.get(shopFor(i, shops).id).push(i);
    for (const sh of shops){
      const its = by.get(sh.id);
      if (!its.length){
        html += tripPromptHtml(sh, true);                                  // Laden fertig: ggf. nach dem Weg fragen
        if (curList().grob && !shopOn) html += `<section class="shop noitems">${shopHead(sh, 0)}</section>`;   // Bereiche: Laden bleibt sichtbar, zum Eintragen per +
        continue;
      }
      html += `<section class="shop">${shopHead(sh, its.length)}`;
      html += sectionsHtml(its, sh);
      html += `</section>`;
    }
    if (!open.length) html += `<div class="allgood"><span>Alles erledigt!</span></div>`;
    if (done.length){
      done.sort((a,b)=>(b.dt||0)-(a.dt||0));
      html += `<section class="cart"><div class="cart-head"><h2>Erledigt · ${done.length}</h2><div class="cart-btns">${tripBtn}<button class="btn ghost" type="button" data-act="cleardone">Erledigte entfernen</button></div></div><ul class="items" style="margin-top:8px">${done.map(rowHtml).join("")}</ul></section>`;
    }
  } else if (simple){
    // Einfache Liste: alles untereinander in der Reihenfolge, in der es eingetragen wurde
    if (open.length) html += `<ul class="items">${open.sort((a,b)=>(a.t||0)-(b.t||0)).map(rowHtml).join("")}</ul>`;
    else html += `<div class="allgood"><span>Alles erledigt!</span></div>`;
    if (done.length){
      done.sort((a,b)=>(b.dt||0)-(a.dt||0));
      html += `<section class="cart"><div class="cart-head"><h2>Erledigt · ${done.length}</h2><div class="cart-btns">${tripBtn}<button class="btn ghost" type="button" data-act="cleardone">Erledigte entfernen</button></div></div><ul class="items" style="margin-top:8px">${done.map(rowHtml).join("")}</ul></section>`;
    }
  } else {
    html += sectionsHtml(open, st);
    if (!open.length) html += tripPromptHtml(st, false);
    if (done.length){
      done.sort((a,b)=>(b.dt||0)-(a.dt||0));
      html += `<section class="cart"><div class="cart-head"><h2>Im Wagen · ${done.length}</h2><div class="cart-btns">${tripBtn}<button class="btn ghost" type="button" data-act="cleardone">Erledigte entfernen</button></div></div><ul class="items" style="margin-top:8px">${done.map(rowHtml).join("")}</ul></section>`;
    }
  }
  $("list").innerHTML = html;
  justToggled = null;

  // Oft gekauft
  const onList = new Set(items.map(i=>i.name.toLowerCase()));
  // nur Vorschläge, die zur Markt-Art passen (Supermarkt / Drogerie / Baumarkt)
  const fitsType = v=> simple || multi || (v.cats && v.cats[st.type]) || (v.cat && CATS[v.cat] && CATS[v.cat].t === st.type) || (!v.cat && !v.cats);
  const top = freqCfg.show ? freqTop().filter(([k,v])=>!onList.has(k) && fitsType(v)).slice(0, freqCfg.max) : [];
  $("freqWrap").hidden = !top.length;
  $("chips").innerHTML = top.map(([k,v])=>`<button class="chip" type="button" translate="no" data-add="${esc(v.name||k)}"><b>+</b>${esc(v.name||k)}</button>`).join("");
}
/* ---------- Symbole vor den Artikeln (in den Einstellungen abschaltbar) ----------
   Erst bekannte Artikel (Milch 🥛), sonst das Symbol der Kategorie. */
const ITEM_ICON = EN ? EN.itemIcons : [
  [/milch|sahne|joghurt|skyr|quark|kefir|buttermilch/,"🥛"],[/^eier|^ei$|eier$/,"🥚"],[/käse|gouda|mozzarella|parmesan|feta|camembert/,"🧀"],[/butter|margarine/,"🧈"],
  [/brötchen|baguette|croissant|brezel|laugen/,"🥖"],[/brot|toast/,"🍞"],[/kuchen|torte|muffin/,"🍰"],
  [/apfel|äpfel/,"🍎"],[/banane/,"🍌"],[/zitrone|limette/,"🍋"],[/orange|mandarine|clementine/,"🍊"],[/erdbeer/,"🍓"],[/traube/,"🍇"],[/birne/,"🍐"],[/kirsch/,"🍒"],[/melone/,"🍉"],[/ananas/,"🍍"],[/pfirsich|nektarine/,"🍑"],[/heidelbeer|blaubeer/,"🫐"],[/avocado/,"🥑"],
  [/tomate|passata/,"🍅"],[/kartoffel|pommes/,"🥔"],[/karotte|möhre/,"🥕"],[/zwiebel/,"🧅"],[/knoblauch/,"🧄"],[/gurke/,"🥒"],[/paprika|chili/,"🫑"],[/brokkoli|kohl/,"🥦"],[/salat|spinat|rucola/,"🥬"],[/mais/,"🌽"],[/pilz|champignon/,"🍄"],
  [/hähnchen|huhn|pute|chicken/,"🍗"],[/speck|bacon/,"🥓"],[/hack|steak|rind|schwein|schnitzel|gulasch|fleisch/,"🥩"],[/wurst|salami|schinken|würstchen/,"🌭"],[/lachs|fisch|thunfisch|garnele|forelle/,"🐟"],
  [/nudel|spaghetti|penne|(^|\s)pasta|lasagne|tortellini/,"🍝"],[/reis/,"🍚"],[/mehl|backpulver|hefe/,"🌾"],[/zucker|honig/,"🍯"],[/salz|pfeffer|gewürz/,"🧂"],[/öl$|olivenöl|rapsöl/,"🫒"],
  [/schokolade|nutella/,"🍫"],[/keks|cookie/,"🍪"],[/bonbon|gummibär|lakritz|süßigkeit/,"🍬"],[/chips|flips|popcorn/,"🍿"],[/nüsse|erdnuss|mandel|cashew/,"🥜"],[/eis$|eiscreme/,"🍨"],[/pizza/,"🍕"],
  [/kaffee|espresso/,"☕"],[/tee$|tee /,"🍵"],[/bier|pils|radler|weizen/,"🍺"],[/wein|sekt|prosecco/,"🍷"],[/wasser|sprudel/,"💧"],[/saft|schorle|smoothie/,"🧃"],[/cola|limo|spezi|fanta/,"🥤"],[/wodka|gin|rum|whisky|likör|schnaps/,"🥃"],
  [/toilettenpapier|klopapier|küchenrolle|taschentücher/,"🧻"],[/seife|duschgel|shampoo/,"🧴"],[/zahnpasta|zahnbürste|zahnseide/,"🪥"],[/windel/,"👶"],[/waschmittel|weichspüler/,"🧺"],[/spülmittel|schwamm|reiniger|putz/,"🧽"],[/müllbeutel|mülltüte/,"🗑️"],
  [/batterie/,"🔋"],[/kerze|teelicht/,"🕯️"],[/blume|strauß|tulpe|rose/,"💐"],[/katze/,"🐈"],[/hund/,"🐕"],[/medikament|tablette|ibuprofen|paracetamol|aspirin/,"💊"],[/pflaster|verband/,"🩹"],
  [/hammer/,"🔨"],[/schraube|dübel|nagel/,"🔩"],[/säge/,"🪚"],[/farbe|lack|pinsel/,"🖌️"],[/lampe|glühbirne|leuchtmittel/,"💡"],[/kabel|ladekabel/,"🔌"]
];
const CAT_ICON = {obst:"🥦",brot:"🍞",kuehl:"🧀",feinkost:"🥗",fleisch:"🥩",tk:"🧊",nudeln:"🍝",backen:"🌾",gewuerz:"🧂",konserven:"🥫",international:"🥢",fruehstueck:"☕",suess:"🍫",knabber:"🍿",getraenke:"🥤",alkohol:"🍷",drogerie:"🧴",haushalt:"🧽",nonfood:"🎁",baby:"👶",tier:"🐾",
  d_gesicht:"💄",d_haar:"🧴",d_koerper:"🧼",d_zahn:"🪥",d_rasur:"🪒",d_hyg:"🌸",d_gesund:"💊",d_baby:"👶",d_haushalt:"🧽",d_papier:"🧻",d_food:"🥜",d_tier:"🐾",d_foto:"🎁",
  b_garten:"🌱",b_werkzeug:"🔨",b_befest:"🔩",b_elektro:"💡",b_farbe:"🖌️",b_sanitaer:"🚿",b_holz:"🪵",b_bau:"🧱",b_boden:"🟫",b_tuer:"🚪",b_haushalt:"📦",b_auto:"🚲",
  g_leergut:"♻️",g_wasser:"💧",g_saft:"🧃",g_soft:"🥤",g_bier:"🍺",g_bierfrei:"🍺",g_wein:"🍷",g_spirit:"🥃",g_mixer:"🍹",g_zub:"🧊",
  a_rezept:"📄",a_schmerz:"💊",a_erkaelt:"🤧",a_magen:"💊",a_allergie:"👁️",a_haut:"🧴",a_verband:"🩹",a_vit:"💊",a_baby:"👶",a_geraete:"🌡️",a_pflege:"🧴",
  t_hund:"🐕",t_hundzub:"🦴",t_katze:"🐈",t_katzezub:"🐈",t_klein:"🐇",t_vogel:"🐦",t_aqua:"🐠",t_pflege:"🐾",
  m_wohnen:"🛋️",m_buero:"🪑",m_kueche:"🍽️",m_schlaf:"🛏️",m_kinder:"🧸",m_kochen:"🍳",m_textil:"🧶",m_bad:"🛁",m_aufbew:"📦",m_licht:"💡",m_deko:"🖼️",m_pflanzen:"🪴",m_food:"🍽️",
  e_handy:"📱",e_pc:"💻",e_tv:"📺",e_foto:"📷",e_gaming:"🎮",e_gross:"🧺",e_klein:"☕",e_pflege:"🪒",e_kabel:"🔌",e_smart:"🏠",e_medien:"💿",
  r_deko:"🖼️",r_haushalt:"🍽️",r_schreib:"✏️",r_spiel:"🧸",r_party:"🎉",r_drog:"🧴",r_food:"🍬",r_textil:"🧦",r_elek:"🔋",r_garten:"🌷",
  i_frisch:"🥬",i_reis:"🍚",i_sauce:"🥢",i_gewuerz:"🌶️",i_konserv:"🥫",i_kuehl:"🧊",i_tk:"🥟",i_fleisch:"🍤",i_brot:"🫓",i_snack:"🍘",i_getr:"🍵",
  gc_zimmer:"🪴",gc_balkon:"🌼",gc_kraeuter:"🌿",gc_baum:"🌳",gc_saat:"🌱",gc_erde:"🪣",gc_topf:"🏺",gc_geraet:"🚿",gc_teich:"🐟",gc_deko:"🎃",gc_tier:"🐦",
  w_gemuese:"🥕",w_obst:"🍎",w_baecker:"🥖",w_metzger:"🥩",w_kaese:"🧀",w_fisch:"🐟",w_eier:"🥚",w_blumen:"💐",w_feinkost:"🫒",w_hof:"🍯",sonst:"🛒"};
function itemIcon(i, cat){
  const n = String(i.name || "").toLowerCase();
  for (const [re, e] of ITEM_ICON) if (re.test(n)) return e;
  return CAT_ICON[typeof cat === "string" ? cat : i.cat] || CAT_ICON.sonst;
}
function rowHtml(i, cat){
  const lt = lineTotal(i);
  const icon = showIcons && !i.due && !curList().todo ? `<span class="iico" aria-hidden="true">${itemIcon(i, cat)}</span>` : "";
  return `<li class="${i.done?"done":""}${justToggled===i.id?" pop":""}" data-id="${esc(i.id)}">
    <div class="sw-bg" aria-hidden="true"><span class="sw-l">${CHECK}${i.done ? "Zurück" : "Abhaken"}</span><span class="sw-r">Löschen<svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12.5A1.5 1.5 0 0 0 8.5 21h7a1.5 1.5 0 0 0 1.5-1.5L18 7M9 7V4h6v3"/></svg></span></div>
    <div class="rowin"><button class="tick" type="button" data-act="toggle" aria-pressed="${i.done?"true":"false"}"><span class="box">${CHECK}</span>${icon}<span class="label" translate="no"><span translate="no">${esc(i.name)}</span>${i.by && curList().share && i.by !== myName() ? `<small class="iby">${esc(i.by)}</small>` : ""}${i.note?`<small class="inote">${esc(i.note)}</small>`:""}</span>${i.qty?`<span class="qty">${esc(i.qty)}</span>`:""}${i.due ? dueChip(i) : ""}${i.who ? whoChip(i) : ""}${lt?`<span class="price">${fmtEUR(lt)}</span>`:""}</button><button class="more" type="button" data-act="edit" aria-label="${esc(i.name)} bearbeiten">⋯</button></div>
  </li>`;
}

/* ---------- To-dos ----------
   Eigene Listen (Liste mit todo:true, intern eine einfache Liste). Aufgaben haben optional ein Fälligkeitsdatum (due: "JJJJ-MM-TT").
   Ein Termin kann gleich mit eingetippt werden: „Reifen wechseln morgen“, „Müll Freitag“, „Steuer bis 31.5.“, „in 3 Tagen“. */
const isTodo = ()=>!!curList().todo;
const pad2 = n=>String(n).padStart(2, "0");
const ymd = d=>`${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const dayStart = d=>new Date(d.getFullYear(), d.getMonth(), d.getDate());
function inDays(n){ const d = dayStart(new Date()); d.setDate(d.getDate() + n); return ymd(d); }
function dueDiff(due){ const [y, m, d] = String(due).split("-").map(Number); return Math.round((new Date(y, m - 1, d) - dayStart(new Date())) / 864e5); }
function dueDate(due){ const [y, m, d] = String(due).split("-").map(Number); return new Date(y, m - 1, d); }
function dueText(due){
  const n = dueDiff(due);
  if (n === 0) return EN ? "today" : "heute";
  if (n === 1) return EN ? "tomorrow" : "morgen";
  if (n === -1) return EN ? "yesterday" : "gestern";
  if (n < -1) return EN ? `${-n} days overdue` : `seit ${-n} Tagen`;
  const d = dueDate(due);
  return d.toLocaleDateString(LOCALE, n < 7 ? {weekday:"short", day:"numeric", month:"numeric"} : {day:"numeric", month:"numeric", year: d.getFullYear() !== new Date().getFullYear() ? "2-digit" : undefined});
}
function dueChip(i){ const n = dueDiff(i.due); return `<span class="due${i.done ? "" : n < 0 ? " over" : n === 0 ? " today" : ""}" translate="no">${esc(dueText(i.due))}</span>`; }
const WEEKDAYS = EN ? ["sunday","monday","tuesday","wednesday","thursday","friday","saturday"] : ["sonntag","montag","dienstag","mittwoch","donnerstag","freitag","samstag"];
const nextWeekday = wd=>{ const n = (wd - new Date().getDay() + 7) % 7; return n === 0 ? 7 : n; };
function parseDue(raw){
  const W = src=>new RegExp("(?:^|\\s)(?:" + src + ")(?=$|[\\s.,!?])", "i");
  const rules = EN ? [
    [W("(?:by |on )?(?:the )?day after tomorrow"), ()=>2], [W("(?:by |due )?today|tonight"), ()=>0], [W("(?:by |due )?tomorrow"), ()=>1],
    [W("next week"), ()=>nextWeekday(1)], [W("in (\\d{1,3}) days?"), m=>+m[1]], [W("in a week"), ()=>7],
    [W("(?:by |on |next )?(" + WEEKDAYS.join("|") + ")"), m=>nextWeekday(WEEKDAYS.indexOf(m[1].toLowerCase()))],
    [W("(?:by |on )?(\\d{4})-(\\d{1,2})-(\\d{1,2})"), m=>[+m[1], +m[2], +m[3]]]
  ] : [
    [W("(?:bis )?übermorgen"), ()=>2], [W("(?:bis )?heute(?: abend)?"), ()=>0], [W("(?:bis )?morgen"), ()=>1],
    [W("(?:bis )?nächste woche"), ()=>nextWeekday(1)], [W("in (\\d{1,3}) tagen?"), m=>+m[1]], [W("in einer woche"), ()=>7],
    [W("(?:am |bis |bis zum |nächsten |kommenden )?(" + WEEKDAYS.join("|") + ")"), m=>nextWeekday(WEEKDAYS.indexOf(m[1].toLowerCase()))],
    [W("(?:am |bis |bis zum |zum )?(\\d{1,2})\\.(\\d{1,2})\\.(\\d{2,4})?"), m=>{
      const now = new Date(); let y = m[3] ? +m[3] : now.getFullYear(); if (y < 100) y += 2000;
      if (!m[3] && new Date(y, +m[2] - 1, +m[1]) < dayStart(now)) y++;          // „31.1.“ im Februar → nächstes Jahr
      return [y, +m[2], +m[1]];
    }]
  ];
  for (const [re, f] of rules){
    const m = raw.match(re); if (!m) continue;
    const v = f(m);
    let due;
    if (Array.isArray(v)){ const d = new Date(v[0], v[1] - 1, v[2]); if (isNaN(d) || d.getDate() !== v[2]) continue; due = ymd(d); }
    else due = inDays(v);
    const text = (raw.slice(0, m.index) + " " + raw.slice(m.index + m[0].length)).replace(/\s+/g, " ").replace(/^[\s,–-]+|[\s,–-]+$/g, "");
    return {text: text || raw.trim(), due};
  }
  return {text:raw.trim(), due:null};
}
/* Wer macht's? Nur in geteilten To-do-Listen: ich + alle, die der Liste beigetreten sind */
function todoPeople(){
  const l = curList(); if (!l.todo || !l.share) return [];
  const me = myName(), st = syncState(l.id), out = [];
  if (me) out.push(me);
  for (const m of (st ? st.members : [])) if (m.name && !out.some(x=>x.toLowerCase() === m.name.toLowerCase())) out.push(m.name);
  return out;
}
function whoChip(i){
  if (!i.who || !curList().share) return "";
  const mine = myName() && i.who.toLowerCase() === myName().toLowerCase();
  return `<span class="who${mine ? "" : " other"}" translate="no">${esc(mine ? (EN ? "Me" : "Ich") : i.who)}</span>`;
}
let whoFilter = lsGet("todoFilter", "all") === "mine" ? "mine" : "all";
$("whoFilter").addEventListener("click", e=>{
  const b = e.target.closest("[data-wf]"); if (!b) return;
  whoFilter = b.dataset.wf; lsSet("todoFilter", whoFilter); render();
});
/* Schnell zuteilen (gedrückt halten auf einer Aufgabe in einer geteilten Liste) */
function openAssign(id){
  const it = state.items[id]; if (!it) return;
  const ppl = todoPeople();
  if (!ppl.length){ openTodoEdit(id); return; }
  openSheet(`<h3>Wer macht's?</h3>
    <p class="note"><span translate="no">${esc(it.name)}</span></p>
    <div class="mvgrid" id="asGrid">${ppl.map(n=>`<button type="button" class="mvbtn" data-who="${esc(n)}" aria-pressed="${(it.who || "").toLowerCase() === n.toLowerCase()}"><span translate="no">${esc(n)}</span>${n === myName() ? "<small>du</small>" : ""}</button>`).join("")}
      <button type="button" class="mvbtn" data-who="" aria-pressed="${!it.who}">Niemand<small>noch offen</small></button></div>
    <button class="btn ghost" type="button" id="asEdit">Aufgabe bearbeiten</button>`);
  $("asGrid").onclick = e=>{
    const b = e.target.closest("[data-who]"); if (!b) return;
    const w = b.dataset.who;
    if (w) api.updateItem(id, {who:w}); else { delete it.who; api.updateItem(id, {}); }
    closeSheet();
    toast(w ? (EN ? `${it.name}: ${w}` : `${it.name}: macht ${w}`) : (EN ? `${it.name}: unassigned` : `${it.name}: niemand zugeteilt`));
  };
  $("asEdit").onclick = ()=>openTodoEdit(id);
}
function addTodos(text){
  const parts = String(text).split(/[;\n]+/).map(x=>x.trim()).filter(Boolean);
  const now = Date.now(), msgs = [];
  parts.forEach((raw, ix)=>{
    let {text:t, due} = parseDue(raw);
    // „@Anna Müll rausbringen“ → Anna zuteilen (in geteilten Listen)
    let who = "";
    const at = t.match(/(?:^|\s)@(\S+)/);
    if (at && curList().share){
      const ppl = todoPeople(), w = at[1].toLowerCase();
      who = ppl.find(n=>n.toLowerCase() === w) || ppl.find(n=>n.toLowerCase().startsWith(w)) || (at[1].charAt(0).toUpperCase() + at[1].slice(1));
      t = (t.slice(0, at.index) + " " + t.slice(at.index + at[0].length)).replace(/\s+/g, " ").trim() || t;
    }
    const name = t.charAt(0).toUpperCase() + t.slice(1);
    const ex = Object.values(state.items).find(v=>!v.done && v.name.toLowerCase() === name.toLowerCase());
    if (ex){ msgs.push(EN ? `“${name}” is already on the list` : `„${name}“ steht schon drauf`); return; }
    const item = {name, done:false, t:now + ix};
    if (due) item.due = due;
    if (who) item.who = who.slice(0, 30);
    if (curList().share && myName()) item.by = myName().slice(0, 30);
    api.setItem(newId(), item);
    if (due) msgs.push(EN ? `${name}: due ${dueText(due)}` : `${name}: fällig ${dueText(due)}`);
  });
  if (msgs.length){ const t = msgs.join(" · "); toast(/[.!?]$/.test(t) ? t : t + "."); }
}
/* fällige (heute oder überfällige) offene Aufgaben einer To-do-Liste */
function todoDueCount(lid){ return Object.values(itemsOf(lid)).filter(i=>!i.done && i.due && dueDiff(i.due) <= 0).length; }
/* Umschalten oben: Einkauf ↔ To-dos. Öffnet die zuletzt benutzte Liste des Bereichs (legt beim ersten Mal „To-dos“ an). */
function switchMode(m){
  const want = m === "todo";
  if (isTodo() === want) return;
  const last = lsGet(want ? "lastTodo" : "lastShop", "");
  let l = lists.find(x=>x.id === last && !!x.todo === want) || lists.find(x=>!!x.todo === want);
  if (!l){
    l = want ? {id:"l" + newId(), name:"To-dos", view:"simple", todo:true} : {id:"l" + newId(), name:EN ? "Shopping list" : "Einkaufsliste", store:"standard"};
    if (!want) setKind(l, "grob");
    lists.push(l); saveLists();
    if (want) toast("Deine To-do-Liste ist angelegt. Tippe oben ein, was zu tun ist.");
  }
  if (shopOn) setShopMode(false, true);
  const sg = $("sugg"); sg.hidden = true; sg.innerHTML = "";
  switchList(l.id);
}
$("modeTabs").addEventListener("click", e=>{ const b = e.target.closest("[data-mode]"); if (b) switchMode(b.dataset.mode); });
function applyMode(){
  const td = isTodo();
  document.body.classList.toggle("todo", td);
  document.querySelectorAll("#modeTabs [data-mode]").forEach(b=>b.setAttribute("aria-selected", (b.dataset.mode === "todo") === td ? "true" : "false"));
  const inp = $("addInput");
  if (!inp.classList.contains("listening")){
    const ph = td ? "Aufgabe hinzufügen" : "Artikel hinzufügen";
    if (inp.dataset.ph !== ph){ inp.dataset.ph = ph; inp.placeholder = ph; inp.setAttribute("aria-label", td ? "Aufgabe hinzufügen" : "Artikel hinzufügen oder suchen"); }
  }
  const due = lists.filter(l=>l.todo).reduce((a, l)=>a + todoDueCount(l.id), 0);
  const bd = $("todoBadge"); bd.hidden = !due; bd.textContent = due;
  bd.title = due ? (EN ? `${due} due today or overdue` : `${due} heute fällig oder überfällig`) : "";
}
function openTodoEdit(id){
  const it = state.items[id]; if (!it) return;
  openSheet(`<h3>Aufgabe bearbeiten</h3>
    <div class="field"><label for="tName">Aufgabe</label><input id="tName" type="text" value="${esc(it.name)}" enterkeyhint="done"></div>
    <div class="field"><label for="tDue">Fällig am (optional)</label><input id="tDue" type="date" value="${esc(it.due || "")}"></div>
    <div class="chips duechips" id="tQuick">
      <button class="chip" type="button" data-q="0">Heute</button><button class="chip" type="button" data-q="1">Morgen</button>
      <button class="chip" type="button" data-q="w">Nächste Woche</button><button class="chip" type="button" data-q="x">Kein Datum</button>
    </div>
    <div class="field"><label for="tNote">Notiz (optional)</label><input id="tNote" type="text" value="${esc(it.note || "")}" enterkeyhint="done" placeholder="z. B. Telefonnummer, Details"></div>
    ${todoPeople().length ? `<p class="design-label">Wer macht's?</p>
    <div class="chips duechips" id="tWho">${todoPeople().map(n=>`<button class="chip${(it.who || "").toLowerCase() === n.toLowerCase() ? " on" : ""}" type="button" data-who="${esc(n)}"><span translate="no">${esc(n)}</span></button>`).join("")}<button class="chip${it.who ? "" : " on"}" type="button" data-who="">Niemand</button></div>` : ""}
    ${it.by && curList().share ? `<p class="note">Eingetragen von <span translate="no">${esc(it.by)}</span></p>` : ""}
    <div class="row"><button class="btn" type="button" id="tSave" data-enter>Speichern</button><button class="btn danger" type="button" id="tDel">Löschen</button></div>`);
  $("tQuick").onclick = e=>{
    const b = e.target.closest("[data-q]"); if (!b) return;
    const q = b.dataset.q;
    $("tDue").value = q === "x" ? "" : q === "w" ? inDays(nextWeekday(1)) : inDays(+q);
  };
  let who = it.who || "";
  if ($("tWho")) $("tWho").onclick = e=>{
    const b = e.target.closest("[data-who]"); if (!b) return;
    who = b.dataset.who;
    $("tWho").querySelectorAll(".chip").forEach(c=>c.classList.toggle("on", c === b));
  };
  $("tSave").onclick = ()=>{
    const name = $("tName").value.trim() || it.name;
    const patch = {name, note:$("tNote").value.trim()};
    if (who) patch.who = who; else delete it.who;
    const d = $("tDue").value;
    if (/^\d{4}-\d{2}-\d{2}$/.test(d)) patch.due = d; else delete it.due;
    api.updateItem(id, patch);
    closeSheet();
  };
  $("tDel").onclick = ()=>{ closeSheet(); deleteItem(id); };
}

/* ---------- Mengen zusammenzählen ----------
   Kommt ein Artikel nochmal dazu, wird die Menge erhöht statt doppelt eingetragen:
   Milch + Milch = 2 · 2 Milch + 3 Milch = 5 · 500 g Hack + 250 g Hack = 750 g
   2 Dosen + Dosen = 3 Dosen · 500 g Hack + Hack = 2 × 500 g · 2 × 500 g + Hack = 3 × 500 g */
const MEASURE = new Set(["g","kg","ml","l","oz","lb","fl oz","gal","pt","qt"]);
function toNum(x){ const n = parseFloat(String(x).replace(",", ".")); return isFinite(n) ? n : null; }
function fmtNum(n){ return String(Math.round(n*1000)/1000).replace(".", DEC); }
function mergeQty(oldQ, addQ){
  const o = splitQty(oldQ), a = splitQty(addQ);
  const oEmpty = !String(oldQ||"").trim(), aEmpty = !String(addQ||"").trim();
  const isCount = q => q.count && !q.amount && !q.unit;     // "3"
  const oCnt = oEmpty ? 1 : (isCount(o) ? toNum(o.count) : null);
  const aCnt = aEmpty ? 1 : (isCount(a) ? toNum(a.count) : null);
  // nur Stückzahlen (oder gar keine Angabe): addieren
  if (oCnt !== null && aCnt !== null) return fmtNum(oCnt + aCnt);
  // bisher ohne Angabe, jetzt mit Gewicht/Einheit: die neue Angabe übernehmen
  if (oEmpty) return addQ;
  const oUnit = (o.unit||"").toLowerCase(), aUnit = (a.unit||"").toLowerCase();
  // gleiche Packung ("500 g") nochmal: Anzahl hochzählen → "2 × 500 g"
  const samePack = !aEmpty && o.amount && a.amount && toNum(o.amount) === toNum(a.amount) && oUnit === aUnit;
  if (aEmpty || samePack){
    const add = aEmpty ? 1 : (toNum(a.count) || 1);
    if (o.count && o.amount) return formatQty(fmtNum((toNum(o.count)||1) + add), o.amount, o.unit);      // 2 × 500 g → 3 × 500 g
    if (o.amount && o.unit && !MEASURE.has(oUnit)) return formatQty("", fmtNum(toNum(o.amount) + add), o.unit); // 2 Dosen → 3 Dosen
    if (o.amount) return formatQty(fmtNum(1 + add), o.amount, o.unit);                                       // 500 g → 2 × 500 g
  }
  // gleiche Einheit, verschiedene Mengen: zusammenrechnen ("500 g" + "250 g" = "750 g", "2 Dosen" + "3 Dosen")
  if (o.amount && a.amount && !o.count && !a.count && oUnit === aUnit) return formatQty("", fmtNum(toNum(o.amount) + toNum(a.amount)), o.unit);
  // passt nicht zusammen (z. B. 1 l und 6 Flaschen): neue Angabe gilt
  return addQ;
}

/* ---------- Aktionen ---------- */
/* ---------- Artikel trennen, auch ohne Komma ----------
   "Milch 1 liter wasser 15 eier" → Milch | 1 liter wasser | 15 eier
   "Kaffee 1 kg Zucker eine Gurke" → Kaffee | 1 kg Zucker | eine Gurke
   "Eier 10" / "Hack 2 x 500 g" bleiben ein Artikel (Menge steht am Ende)
   "Milch Brot Butter" → drei Artikel, wenn jedes Wort ein bekanntes Produkt ist */
const KWSET = new Set(KWMAP.map(([w])=>w));
const RE_NUMTOK  = /^(\d+(?:[.,]\d+)?[x×]?|[x×]\d+|½|\d+(?:[.,]\d+)?(?:g|gr|kg|ml|l)\.?)$/i;
function isNumTok(w){ return RE_NUMTOK.test(w) || !!NUMW[w.toLowerCase()]; }
function isQtyTok(w){ return isNumTok(w) || isPriceTok(w) || UNIT_WORD.test(w) || ARTICLES.has(w.toLowerCase()) || /^[x×]$/i.test(w); }
function segmentByQuantity(part){
  const raw = part.trim().split(/\s+/).filter(Boolean);
  // "1,29 €" → ein Token "1,29€", damit der Preis beim Artikel bleibt
  const w = [];
  for (const t of raw){
    if (/^(€|\$|£|eur|euro|usd|gbp)$/i.test(t) && w.length && /^\d+(?:[.,]\d{1,2})?$/.test(w[w.length-1])) w[w.length-1] += "€";
    else w.push(t);
  }
  const segs = []; let cur = []; let afterPrice = false;
  const hasName = arr => arr.some(t=>!isQtyTok(t));
  for (let i = 0; i < w.length; i++){
    const t = w[i];
    if (isPriceTok(t)){ cur.push(t); afterPrice = true; continue; }   // Preis gehört zum Artikel davor …
    if (afterPrice && hasName(cur)){ segs.push(cur.join(" ")); cur = []; }   // … und schließt ihn ab
    afterPrice = false;
    const startsQty = isNumTok(t) || ARTICLES.has(t.toLowerCase());
    if (startsQty && hasName(cur)){
      // nur trennen, wenn nach der Mengenangabe noch ein Name folgt
      let j = i; while (j < w.length && isQtyTok(w[j])) j++;
      if (j < w.length){ segs.push(cur.join(" ")); cur = []; }
    }
    cur.push(t);
  }
  if (cur.length) segs.push(cur.join(" "));
  return segs;
}
/* Englisch: Diese Wörter stehen fast nie allein, sondern hinter einem anderen ("orange juice", "cat food") */
const EN_HEADS = new Set("juice sauce paste powder oil soup spread food litter paper flakes syrup vinegar sticks fingers wash spray drink drinks mix seasoning stock cubes chunks fillet fillets breast breasts thigh thighs wings mince puree sheets noodles cakes".split(" "));
/* … und diese stehen meist vor einem anderen Wort ("strawberry yogurt", "basmati rice", "cinnamon rolls") */
const EN_MODNOUNS = new Set("strawberry raspberry blueberry cherry chocolate vanilla cinnamon caramel hazelnut peanut almond coconut oat soy soya pitta pita basmati jasmine risotto arborio lasagne lasagna sushi egg ramen udon sirloin ribeye rump".split(" "));
function splitKnownWords(seg){
  const w = seg.trim().split(/\s+/);
  // Mengenangabe vorne abtrennen: "3 Brötchen Butter" → Menge "3", Namen "Brötchen Butter"
  let q = 0; while (q < w.length && isQtyTok(w[q])) q++;
  const names = w.slice(q);
  if (names.length < 2 || names.some(x=>/\d/.test(x))) return [seg];
  if (state.freq[names.join(" ").toLowerCase()]) return [seg];   // so schon mal eingetragen → zusammenlassen
  if (ALL_PHRASES.has(names.join(" ").toLowerCase())) return [seg];                   // "Wiener Würstchen", "Tortilla Chips"
  const known = x => KWSET.has(x.toLowerCase()) || !!state.freq[x.toLowerCase()];
  // Zusätze an das folgende Wort hängen, Wortgruppen zusammenhalten
  const merged = [];
  for (let i = 0; i < names.length; i++){
    const two = i + 1 < names.length ? (names[i] + " " + names[i+1]).toLowerCase() : "";
    if (EN && i + 2 < names.length && ALL_PHRASES.has((two + " " + names[i+2]).toLowerCase())){ merged.push(names.slice(i, i + 3).join(" ")); i += 2; continue; }
    if (EN && two && ALL_PHRASES.has(two)){ merged.push(names[i] + " " + names[i+1]); i++; continue; }   // "apple juice milk" → "apple juice", "milk"
    if (two && ALL_PHRASES.has(two)) return [seg];                      // enthält eine Wortgruppe ("Sweet Chili Sauce") → nicht trennen
    if (two && (MODIFIERS.has(names[i].toLowerCase()) || (EN && (EN_HEADS.has(names[i+1].toLowerCase()) || EN_MODNOUNS.has(names[i].toLowerCase()))))){ merged.push(names[i] + " " + names[i+1]); i++; }
    else merged.push(names[i]);
  }
  if (merged.length < 2) return [seg];
  if (!merged.every(m=>known(m.split(" ").pop()))) return [seg];
  // die Menge gehört zum ersten Produkt, die anderen kommen ohne Menge dazu
  return [w.slice(0, q).concat(merged[0]).join(" "), ...merged.slice(1)];
}
function splitItems(text){
  return String(text)
    .split(EN ? /,(?!\d)|[;\n]|\s+and\s+|\s+&\s+/i : /,(?!\d)|[;\n]|\s+und\s+|\s+&\s+/i)              // Komma (nicht in "1,5 l"), Semikolon, Zeile, "und", "&"
    .flatMap(segmentByQuantity)
    .flatMap(splitKnownWords)
    .map(x=>x.trim()).filter(Boolean);
}

/* Ein Artikel kommt auf die aktuelle Liste: steht er schon drauf, wird die Menge erhöht.
   p = {name, qty, note?, cat?, price?}. Gibt eine Meldung zurück, wenn zusammengezählt wurde. */
function addEntry(p, t, learn){
  const existing = Object.entries(state.items).find(([id,v])=>!v.done && v.name.toLowerCase()===p.name.toLowerCase());
  const known = state.freq[p.name.toLowerCase()] || {};
  if (existing){
    const [id, v] = existing;
    const patch = {qty: mergeQty(v.qty, p.qty)};
    if (typeof p.price === "number") patch.price = p.price;
    if (p.note && !v.note) patch.note = p.note;
    api.updateItem(id, patch);
    learn.push({name:v.name, cat:v.cat, count:true, price:p.price});   // zählt für „Oft gekauft“ mit
    return `${v.name}: jetzt ${patch.qty}`;
  }
  const cat = p.cat && CATS[p.cat] && (p.cat === "sonst" || CATS[p.cat].t === currentType()) ? p.cat : guessCat(p.name);
  const item = {name:p.name, qty:p.qty || "", cat, done:false, t};
  if (p.note) item.note = p.note;
  if (curList().share && myName()) item.by = myName().slice(0, 30);   // gemeinsame Liste: die anderen sehen, von wem es ist
  const price = typeof p.price === "number" ? p.price : (typeof known.price === "number" ? known.price : null);  // gemerkter Preis
  if (price != null) item.price = price;
  api.setItem(newId(), item);
  learn.push({name:p.name, cat, count:true, price:p.price});
  return "";
}
function addEntries(list){
  const now = Date.now(); const learn = []; const msgs = [];
  list.forEach((p,ix)=>{ const m = addEntry(p, now+ix, learn); if (m) msgs.push(m); });
  if (learn.length) api.learn(learn);
  return msgs;
}
/* „Zahnpasta dm“ in einer Supermarkt-Liste: Gibt es eine eigene Liste für die Drogerie, kommt der Artikel dorthin.
   (In Listen „Nach Läden“ landet er stattdessen im Laden-Abschnitt Drogerie.) */
function chainTargetList(p){
  const ch = chainIn(p.name); if (!ch) return null;
  if (viewOf() !== "cat" || currentStore().type === ch.type) return null;
  let best = null, bestV = 0;
  for (const l of lists){
    if (l.id === listId) continue;
    const st = l.store && storeById(l.store), lw = wordsOf(l.name);
    let v = 0;
    if (lw.includes(ch.w)) v += 3;
    if (viewOf(l) === "cat" && st && st.type === ch.type) v += 2;
    if (wordsOf(TYPE_ONE[ch.type]).some(w=>lw.includes(w))) v += 2;
    if (viewOf(l) === "multi") v += 1;
    if (v > bestV){ bestV = v; best = l; }
  }
  return best;
}
/* Kopf eines Laden-Abschnitts mit „+“: direkt in diesen Laden eintragen */
function shopHead(sh, n){
  return `<div class="shophead"><span><span translate="no">${esc(sh.name)}</span></span><small>${n ? n : (EN ? "empty" : "leer")}</small><button type="button" class="shopadd" data-act="shopadd" data-store="${esc(sh.id)}" aria-label="${esc((EN ? "Add to " : "Hinzufügen: ") + sh.name)}">+</button></div>`;
}
function addToShop(text, sh){
  const parts = splitItems(text).map(parse).filter(p=>p && p.name);
  if (!parts.length) return;
  const msgs = addEntries(parts);
  const names = new Set(parts.map(p=>p.name.toLowerCase()));
  for (const [id, it] of Object.entries(state.items)){
    if (it.done || !names.has(it.name.toLowerCase())) continue;
    const k = it.name.toLowerCase();
    if (okKey(k)) state.freq[k] = Object.assign({name:it.name, n:0}, state.freq[k] || {}, {shop:sh.id, shopType:sh.type});   // merken: gehört hierher
    if (it.shop !== sh.id) api.updateItem(id, {shop:sh.id});
  }
  persistLocal(); render();
  toast(`${parts.map(p=>p.name).join(", ")} → ${sh.name}` + (msgs.length ? " · " + msgs.join(" · ") : ""));
}
function openShopAdd(sid){
  const sh = listShops().find(x=>x.id === sid); if (!sh) return;
  openSheet(`<h3><span>Hinzufügen:</span> <span translate="no">${esc(sh.name)}</span></h3>
    <div class="field"><input id="saInput" type="text" enterkeyhint="done" autocomplete="off" placeholder="z. B. ${sh.type === "bau" ? "Schrauben, Dübel" : sh.type === "drog" ? "Shampoo, Zahnpasta" : "Milch, Brot"}"></div>
    <p class="note">Mehrere mit Komma trennen. Die App merkt sich, dass diese Artikel hierher gehören.</p>
    <div class="row"><button class="btn" type="button" id="saAdd" data-enter>Hinzufügen</button><button class="btn ghost" type="button" data-close>Fertig</button></div>`);
  setTimeout(()=>{ const i = $("saInput"); if (i) i.focus(); }, 60);
  $("saAdd").onclick = ()=>{
    const i = $("saInput"), v = i.value;
    if (!v.trim()){ i.focus(); return; }
    i.value = ""; addToShop(v, sh); i.focus();
  };
}
function addFromText(text){
  if (isTodo()) return addTodos(text);
  const parts = splitItems(text).map(parse).filter(p=>p && p.name);
  if (!parts.length) return;
  const away = new Map(), here = [];
  for (const p of parts){ const l = chainTargetList(p); if (l){ if (!away.has(l.id)) away.set(l.id, []); away.get(l.id).push(p); } else here.push(p); }
  const msgs = here.length ? addEntries(here) : [];
  const moved = [];
  if (away.size){
    const back = listId;
    for (const [id, ps] of away){ switchList(id); addEntries(ps); moved.push(`${ps.map(p=>p.name).join(", ")} → ${curList().name}`); }
    switchList(back);
  }
  const all = moved.concat(msgs);
  if (all.length) toast(all.join(" · ") + ".");
}

$("addForm").addEventListener("submit", e=>{
  e.preventDefault();
  const inp = $("addInput"); const v = inp.value; inp.value = "";
  showSugg();
  if (!v.trim()){ inp.focus(); return; }
  addFromText(v); inp.focus();
});

/* Suchfeld: zeigt beim Tippen bekannte Artikel (früher eingetragen oder gescannt).
   Gesucht wird mit dem letzten Wort bzw. Teil nach einem Komma. Antippen übernimmt den Vorschlag. */
function suggQuery(){
  const v = $("addInput").value;
  const last = v.split(/,(?!\d)|;/).pop();
  const words = last.trim().split(/\s+/);
  let q = 0; while (q < words.length - 1 && isQtyTok(words[q])) q++;     // "2 Mi" → "Mi"
  return {v, last, query: words.slice(q).join(" ").toLowerCase(), qty: words.slice(0, q).join(" ")};
}
function showSugg(){
  const box = $("sugg");
  const {query} = suggQuery();
  if (query.length < 2 || isTodo()){ box.hidden = true; box.innerHTML = ""; return; }
  const onList = new Set(Object.values(state.items).filter(i=>!i.done).map(i=>i.name.toLowerCase()));
  const known = new Map();
  for (const [k,v] of Object.entries(state.freq)) known.set(k, {name: v.name || cap(k), n: v.n || 0});
  for (const c of Object.values(state.codes || {})) if (c && c.name && !known.has(c.name.toLowerCase())) known.set(c.name.toLowerCase(), {name:c.name, n:0});
  const hits = [...known.entries()]
    .filter(([k])=>k.includes(query) && k !== query)
    .map(([k,v])=>({k, ...v, score: (k.startsWith(query) ? 1000 : 0) + v.n}))
    .sort((a,b)=>b.score - a.score).slice(0, 8);
  const dishHits = (state.dishes || []).filter(d=>d.name.toLowerCase().includes(query)).slice(0, 3);
  box.hidden = !hits.length && !dishHits.length;
  box.innerHTML = dishHits.map(d=>`<button class="chip dishchip" type="button" data-sdish="${esc(d.id)}"><svg viewBox="0 0 24 24" aria-hidden="true">${d.tpl ? ICONS.tpl : ICONS.dish}</svg><span translate="no">${esc(d.name)}</span><small>${d.tpl ? "Vorlage" : "Gericht"}</small></button>`).join("")
    + hits.map(h=>`<button class="chip" type="button" data-sugg="${esc(h.name)}"><b>+</b><span translate="no">${esc(h.name)}</span>${onList.has(h.k) ? "<small>schon drauf</small>" : ""}</button>`).join("");
}
$("addInput").addEventListener("input", showSugg);
$("sugg").addEventListener("click", e=>{
  const dsh = e.target.closest("[data-sdish]");
  if (dsh){ $("addInput").value = ""; showSugg(); openDishAdd(dsh.dataset.sdish); return; }
  const b = e.target.closest("[data-sugg]"); if (!b) return;
  const {v, last, qty} = suggQuery();
  const before = v.slice(0, v.length - last.length);
  $("addInput").value = "";
  showSugg();
  addFromText(before + (qty ? qty + " " : "") + b.dataset.sugg);
  $("addInput").focus();
});
$("chips").addEventListener("click", e=>{
  const b = e.target.closest("[data-add]"); if (b) addFromText(b.dataset.add);
});
$("storeChip").addEventListener("click", ()=>openStorePicker({onPick: id=>{ setStore(id); closeSheet(); toast(`Markt: ${storeById(id).name}`); }}));

$("list").addEventListener("click", e=>{
  const b = e.target.closest("[data-act]"); if (!b) return;
  const act = b.dataset.act;
  if (act==="shopadd"){ openShopAdd(b.dataset.store); return; }
  if (act==="learn" || act==="learnitems" || act==="learnno"){ tripAct(act, storeForAct(b), render); return; }
  if (act==="tripreview"){ openTripReview({intro:"Bis hierher bist du anders gelaufen, als die Liste sortiert ist."}); return; }
  if (act==="cleardone"){ clearDone(); return; }
  if (swipeJustEnded) return;
  if (lpFired){ lpFired = false; return; }                 // nach dem Gedrückthalten kein Abhaken/Bearbeiten
  const li = b.closest("li"); const id = li && li.dataset.id; const it = state.items[id]; if (!it) return;
  if (act==="toggle"){
    // Normal: nur das Kästchen (und der Rand davor) hakt ab, Tippen auf den Namen öffnet „Bearbeiten“.
    // Einkaufsmodus: jedes Tippen auf die Zeile hakt ab. Tastatur (Enter/Leertaste) hakt immer ab.
    const box = b.querySelector(".box"), r = box && box.getBoundingClientRect();
    const onBox = !e.detail || !r || e.clientX <= r.right + 12;
    if (shopOn || onBox) toggleItem(id); else openEdit(id);
  }
  if (act==="edit") openEdit(id);
});
/* Verschieben: Laden (Supermarkt / Drogerie / Baumarkt …) und Bereich antippen – die App merkt sich das für das nächste Mal */
function openMove(id){
  const it = state.items[id]; if (!it) return;
  const v = viewOf();
  if (v === "simple"){ openEdit(id); return; }
  const multi = v === "multi", shops = multi ? listShops() : [currentStore()];
  const cur = multi ? shopFor(it, shops) : currentStore();
  let st = cur;
  const save = (toShop, cat)=>{
    const patch = {}, msg = [];
    if (multi && toShop.id !== cur.id){
      patch.shop = toShop.id;
      const k = it.name.toLowerCase(), base = storeById(toShop.id) || toShop;
      if (okKey(k)) state.freq[k] = Object.assign({name:it.name, n:0}, state.freq[k] || {}, {shop:base.id, shopType:toShop.type});
      msg.push(toShop.name);
    }
    if (cat && cat !== catIn(it, toShop)){ patch.cat = cat; api.learn([{name:it.name, cat, count:false, explicit:true, type:toShop.type}]); msg.push(CATS[cat].l); }
    if (Object.keys(patch).length) api.updateItem(id, patch); else render();
    closeSheet();
    if (msg.length) toast(`${it.name} → ${msg.join(" · ")}`);
  };
  const catsHtml = ()=>st.order.length < 2 ? "" : `<p class="design-label">${st.coarse ? "Bereich" : "Kategorie"}</p>
    <div class="mvgrid" id="mvCat">${st.order.map(c=>`<button type="button" class="mvbtn" data-cat="${c}" aria-pressed="${st.id === cur.id && c === catIn(it, st)}">${esc(CATS[c].l)}</button>`).join("")}</div>`;
  openSheet(`<h3>Verschieben</h3>
    <p class="note"><b translate="no">${esc(it.name)}</b> – <span>wohin gehört der Artikel? Die App merkt sich das.</span></p>
    ${shops.length > 1 ? `<p class="design-label">Laden</p><div class="mvgrid" id="mvShop">${shops.map(x=>`<button type="button" class="mvbtn" data-shop="${esc(x.id)}" aria-pressed="${x.id === cur.id}"><span translate="no">${esc(x.name)}</span></button>`).join("")}</div>` : ""}
    <div id="mvCats">${catsHtml()}</div>
    <div class="row"><button class="btn" type="button" id="mvSave">Fertig</button><button class="btn ghost" type="button" id="mvEdit">Bearbeiten …</button></div>`);
  let pick = null;
  if ($("mvShop")) $("mvShop").onclick = e=>{
    const b = e.target.closest("[data-shop]"); if (!b) return;
    st = shops.find(x=>x.id === b.dataset.shop) || cur; pick = null;
    $("mvShop").querySelectorAll("[data-shop]").forEach(x=>x.setAttribute("aria-pressed", x === b ? "true" : "false"));
    if (st.order.length < 2){ save(st, null); return; }                     // Drogerie/Baumarkt: ein Tippen genügt
    $("mvCats").innerHTML = catsHtml();
    const pre = catIn(it, st);
    $("mvCats").querySelectorAll("[data-cat]").forEach(x=>x.setAttribute("aria-pressed", x.dataset.cat === pre ? "true" : "false"));
  };
  $("mvCats").onclick = e=>{ const b = e.target.closest("[data-cat]"); if (b) save(st, b.dataset.cat); };
  $("mvSave").onclick = ()=>save(st, pick);
  $("mvEdit").onclick = ()=>openEdit(id);
}
function toggleItem(id){
  const it = state.items[id]; if (!it) return;
  justToggled = id;
  const done = !it.done;
  it.done = done; it.dt = done ? Date.now() : 0;
  persistLocal(); render();
  if (navigator.vibrate) try{ navigator.vibrate(12); }catch(_){}
}
function deleteItem(id){
  const it = state.items[id]; if (!it) return;
  const copy = Object.assign({}, it);
  api.removeItem(id);
  toast(`${copy.name} gelöscht.`, ()=>api.setItem(id, copy));
}

/* ---------- Wischen: nach rechts = abhaken, nach links = löschen ---------- */
let swipe = null, swipeJustEnded = false;
const SWIPE_GO = 90;
/* Gedrückt halten (0,5 s): Artikel in einen anderen Laden / Bereich verschieben; bei To-dos: zuteilen bzw. bearbeiten */
let lpTimer = null, lpFired = false;
function lpCancel(){ if (lpTimer){ clearTimeout(lpTimer); lpTimer = null; } document.querySelectorAll("#list li.lp").forEach(x=>x.classList.remove("lp")); }
$("list").addEventListener("pointerdown", e=>{
  const row = e.target.closest(".rowin");
  if (!row || e.target.closest(".more") || (e.pointerType === "mouse" && e.button !== 0)) return;
  swipe = {row, li: row.closest("li"), id: row.closest("li").dataset.id, x: e.clientX, y: e.clientY, pid: e.pointerId, active:false, dx:0};
  lpCancel(); lpFired = false;
  const li = swipe.li, id = swipe.id;
  li.classList.add("lp");
  lpTimer = setTimeout(()=>{
    lpTimer = null; li.classList.remove("lp");
    if (!state.items[id]) return;
    lpFired = true; swipe = null;
    if (navigator.vibrate) try{ navigator.vibrate(25); }catch(_){}
    if (isTodo()) openAssign(id); else openMove(id);
  }, 500);
});
$("list").addEventListener("contextmenu", e=>{ if (e.target.closest("ul.items li")) e.preventDefault(); });
window.addEventListener("pointermove", e=>{
  if (!swipe || e.pointerId !== swipe.pid) return;
  const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
  if (lpTimer && Math.hypot(dx, dy) > 10) lpCancel();
  if (!swipe.active){
    if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)){ swipe = null; return; }  // senkrecht = scrollen
    if (Math.abs(dx) < 12 || Math.abs(dx) < Math.abs(dy) * 1.3) return;
    swipe.active = true;
    try{ swipe.row.setPointerCapture(e.pointerId); }catch(_){}
  }
  e.preventDefault();
  swipe.dx = dx;
  const shown = Math.sign(dx) * Math.min(Math.abs(dx), 160 + (Math.abs(dx) - 160) * 0.3 * (Math.abs(dx) > 160));
  swipe.row.style.transform = `translateX(${shown}px)`;
  swipe.li.classList.toggle("sw-right", dx > 0);
  swipe.li.classList.toggle("sw-left", dx < 0);
  swipe.li.classList.toggle("sw-go", Math.abs(dx) >= SWIPE_GO);
}, {passive:false});
function endSwipe(e){
  lpCancel();
  if (!swipe || (e && e.pointerId !== swipe.pid)) return;
  const s = swipe; swipe = null;
  if (!s.active) return;
  swipeJustEnded = true; setTimeout(()=>{ swipeJustEnded = false; }, 60);
  if (s.dx >= SWIPE_GO){ toggleItem(s.id); return; }
  if (s.dx <= -SWIPE_GO){
    s.row.classList.add("snap"); s.row.style.transform = "translateX(-110%)";
    setTimeout(()=>deleteItem(s.id), 160);
    return;
  }
  s.row.classList.add("snap"); s.row.style.transform = "";
  setTimeout(()=>{ s.row.classList.remove("snap"); s.li.classList.remove("sw-right","sw-left","sw-go"); }, 220);
}
window.addEventListener("pointerup", endSwipe);
window.addEventListener("pointercancel", endSwipe);

/* ---------- Export / Import ---------- */
const EXPORT_HEAD = EN ? "🛒 Shopping list" : "🛒 Einkaufsliste";
function buildExport(){
  const st = currentStore();
  const open = Object.values(state.items).filter(i=>!i.done);
  const d = new Date();
  const line = i=>`• ${i.qty?i.qty+" ":""}${i.name}${showPrices && typeof i.price === "number" ? " " + fmtPrice(i.price) : ""}${i.note?" ("+i.note+")":""}`;
  if (isTodo()){
    const out = `${EN ? "✅ To-dos" : "✅ To-dos"} (${curList().name}) · ${d.toLocaleDateString(LOCALE)}\n\n` + open.sort((a,b)=>(a.due || "9999").localeCompare(b.due || "9999") || (a.t||0)-(b.t||0)).map(i=>`• ${i.name}${i.due ? ` (${dueDate(i.due).toLocaleDateString(LOCALE)})` : ""}${i.note ? " – " + i.note : ""}`).join("\n");
    return {text:out.trim(), count:open.length};
  }
  if (viewOf() === "simple"){
    const out = `${EXPORT_HEAD} (${curList().name}) · ${d.toLocaleDateString(LOCALE)}\n\n` + open.sort((a,b)=>(a.t||0)-(b.t||0)).map(line).join("\n");
    return {text:out.trim(), count:open.length};
  }
  if (viewOf() === "multi"){
    const shops = listShops();
    let out = `${EXPORT_HEAD} (${curList().name}) · ${d.toLocaleDateString(LOCALE)}\n`;
    for (const sh of shops){
      const its = open.filter(i=>shopFor(i, shops).id === sh.id); if (!its.length) continue;
      out += `\n🏪 ${sh.name}\n`;
      for (const c of sh.order){
        const g = its.filter(i=>catIn(i, sh)===c).sort((a,b)=>(a.t||0)-(b.t||0));
        if (g.length) out += `\n${CATS[c].l}\n` + g.map(line).join("\n") + "\n";
      }
    }
    return {text:out.trim(), count:open.length};
  }
  let out = `${EXPORT_HEAD} (${st.name}) · ${d.toLocaleDateString(LOCALE)}\n`;
  for (const c of st.order){
    const g = open.filter(i=>catIn(i, st)===c).sort((a,b)=>(a.t||0)-(b.t||0));
    if (!g.length) continue;
    out += `\n${CATS[c].l}\n` + g.map(i=>`• ${i.qty?i.qty+" ":""}${i.name}${showPrices && typeof i.price === "number" ? " " + fmtPrice(i.price) : ""}${i.note?" ("+i.note+")":""}`).join("\n") + "\n";
  }
  return {text:out.trim(), count:open.length};
}

/* Dateiformat: Einkaufsliste-JJJJ-MM-TT.txt
   Lesbarer Text (Gänge als Überschriften, Artikel mit •), den die App beim Einfügen
   wieder vollständig einliest: Menge, Notiz in Klammern und Kategorie bleiben erhalten.
   .txt statt .json, weil Android nur bestimmte Dateitypen über das Teilen-Menü erlaubt
   und weil jeder die Datei auch ohne App lesen kann. */
const FILE_APP = "einkaufszettel";
function fileName(){
  const d = new Date(); const p = n=>String(n).padStart(2,"0");
  return `${EN ? "Shopping-list" : "Einkaufsliste"}-${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}.txt`;
}

/* Liste senden: Fenster mit kurzer Anleitung, dann Teilen-Menü (oder Datei speichern) */
const HOWTO_RECEIVE = `<div class="howto-box">
    <p class="design-label">So übernimmt die andere Person die Liste</p>
    <ul class="howto plat">
      <li><b>Android:</b> In WhatsApp die Datei gedrückt halten → Teilen-Symbol → <b>Einkaufsliste</b>. Die App öffnet sich mit der Liste.</li>
      <li><b>iPhone:</b> Datei in WhatsApp antippen → Teilen → <b>In Dateien sichern</b>. Dann in der App Menü → <b>Liste empfangen</b> → Datei auswählen.</li>
    </ul>
    <p class="note">Dafür muss die App auf dem anderen Handy installiert sein. Ohne App lässt sich die Datei trotzdem lesen.</p>
  </div>`;
function doSend(){
  const ex = buildExport();
  if (!ex.count){ toast("Auf der Liste ist nichts offen zum Senden."); return; }
  const name = fileName();
  let file = null;
  try{ file = new File([ex.text + "\n"], name, {type:"text/plain"}); }catch(e){ file = null; }
  const canShare = !!(file && navigator.canShare && navigator.canShare({files:[file]}));
  const url = canShare ? "" : URL.createObjectURL(new Blob([ex.text + "\n"], {type:"text/plain;charset=utf-8"}));
  const wa = "https://wa.me/?text=" + encodeURIComponent(ex.text);
  openSheet(`<h3>Liste senden</h3>
    <p class="note">${ex.count} offene ${ex.count === 1 ? "Artikel wird" : "Artikel werden"} als Datei <b>${esc(name)}</b> verschickt.</p>
    <ol class="howto">
      ${canShare
        ? `<li>Auf <b>Teilen</b> tippen und <b>WhatsApp</b> wählen.</li><li>Chat auswählen und senden.</li>`
        : `<li>Auf <b>Datei speichern</b> tippen.</li><li>In WhatsApp im Chat auf die Büroklammer → <b>Dokument</b> und die Datei auswählen.</li>`}
    </ol>
    ${canShare
      ? `<button class="btn" type="button" id="exShare">Teilen</button>`
      : `<a class="btn filebtn" id="exDl" href="${url}" download="${esc(name)}">Datei speichern</a>`}
    ${HOWTO_RECEIVE}
    <details class="alt"><summary>Stattdessen als Text senden</summary>
      <textarea id="exText" class="ta" readonly aria-label="Text der Liste">${esc(ex.text)}</textarea>
      <div class="row">
        <a class="btn wa" href="${esc(wa)}" target="_blank" rel="noopener">In WhatsApp öffnen</a>
        <button class="btn ghost" type="button" id="exCopy">Text kopieren</button>
      </div>
    </details>`, ()=>{ if (url) URL.revokeObjectURL(url); });
  if ($("exShare")) $("exShare").onclick = async ()=>{
    try{ await navigator.share({files:[file], title:tr("Einkaufsliste")}); closeSheet(); toast("Liste geteilt."); }
    catch(e){ if (!(e && e.name === "AbortError")) toast("Teilen hat nicht geklappt. Nutze „Stattdessen als Text senden“."); }
  };
  if ($("exDl")) $("exDl").addEventListener("click", ()=>setTimeout(()=>{ closeSheet(); toast("Datei gespeichert. Jetzt in WhatsApp anhängen."); }, 300));
  $("exCopy").onclick = ()=>{
    const ta = $("exText");
    const fallback = ()=>{ ta.focus(); ta.select(); toast("Text ist markiert. Jetzt kopieren."); };
    try{ navigator.clipboard.writeText(ex.text).then(()=>toast("Liste kopiert. Jetzt im Chat einfügen."), fallback); }
    catch(e){ fallback(); }
  };
}

/* Erkennt exportierte Listen und auch frei getippte Nachrichten wie "Milch, Eier und 2 Gurken" */
const CAT_BY_LABEL = {"nudeln, reis & backzutaten":null, "süßes & snacks":null};   // ältere, gröbere Überschriften: Artikel neu einsortieren
for (const c in CATS){ if (/_g$/.test(CATS[c].t)) continue; CAT_BY_LABEL[CATS[c].l.toLowerCase()] = c; CAT_BY_LABEL[DE_CAT_LABELS[c].toLowerCase()] = c; }
if (window.I18N_EN) for (const c in window.I18N_EN.cats) if (CATS[c]) CAT_BY_LABEL[window.I18N_EN.cats[c].toLowerCase()] = c;   // Listen aus der jeweils anderen Sprache verstehen
function parseImport(text){
  const out = []; const seen = new Set();
  let cat = null, shopId = null;
  for (let line of String(text).split(/\r?\n/)){
    line = line.replace(/^\[\d{1,2}[.\/]\d{1,2}[.\/]\d{2,4},? \d{1,2}:\d{2}(?::\d{2})?\] [^:]{1,40}: /, ""); // WhatsApp-Zeitstempel beim Kopieren mehrerer Nachrichten
    line = line.trim();
    if (!line) continue;
    if (line.startsWith("🏪")){ const nm = line.replace(/^🏪\s*/, "").toLowerCase(); const found = storeList().find(x=>x.name.toLowerCase() === nm); const ty = Object.keys(TYPE_ONE).find(t=>TYPE_ONE[t].toLowerCase() === nm); shopId = found ? found.id : (ty && AUTO_STD[ty]) || null; cat = null; continue; }
    if (line.startsWith("🛒") || /^(einkauf(szettel|sliste)?|laufzettel|korbvoll|shopping list|grocery list)\b/i.test(line)) continue;
    const asLabel = line.replace(/[:*_]/g,"").trim().toLowerCase();
    if (asLabel in CAT_BY_LABEL){ cat = CAT_BY_LABEL[asLabel]; continue; }
    const bullet = /^([•\-*–·▪◦]|☐|\[ ?\]|\d+[.)](?=\s))\s*/.test(line);
    line = line.replace(/^([•\-*–·▪◦]|☐|\[ ?\]|\d+[.)](?=\s))\s*/, "");
    const parts = bullet ? [line] : splitItems(line);
    for (let p of parts){
      p = p.trim().replace(/[.!]+$/,"");
      if (!p) continue;
      let note = "";
      const nm = p.match(/^(.*?)\s*\(([^)]{1,80})\)$/);
      if (nm){ p = nm[1]; note = nm[2].trim(); }
      const r = parse(p); if (!r || !r.name) continue;
      const key = r.name.toLowerCase();
      if (seen.has(key)) continue; seen.add(key);
      const o = {name:r.name, qty:r.qty, note, cat: cat || guessCat(r.name)};
      if (shopId) o.shop = shopId;
      if (typeof r.price === "number") o.price = r.price;
      out.push(o);
    }
    if (!bullet) cat = null;
  }
  return out;
}
/* Einfügen: neue Artikel kommen dazu. Bei Artikeln, die schon drauf stehen,
   wird die Menge erhöht (abwählbar), fehlende Notizen werden ergänzt. */
function planImport(list){
  const openByName = {};
  for (const [id,v] of Object.entries(state.items)) if (!v.done) openByName[v.name.toLowerCase()] = {id, v};
  const add = [], merge = [];
  for (const it of list){
    const ex = openByName[it.name.toLowerCase()];
    if (!ex) add.push(it);
    else merge.push({id:ex.id, it, ex:ex.v, newQty: mergeQty(ex.v.qty, it.qty), on:true});
  }
  return {add, merge};
}

function readFileList(text){
  let obj = null;
  try{ obj = JSON.parse(text); }catch(e){ obj = null; }
  if (obj && obj.app===FILE_APP && Array.isArray(obj.items)){
    const seen = new Set(); const out = [];
    for (const r of obj.items.slice(0,500)){
      if (!r || typeof r.name!=="string") continue;
      const name = cap(r.name.trim().slice(0,120)); if (!name) continue;
      const key = name.toLowerCase(); if (seen.has(key)) continue; seen.add(key);
      out.push({
        name,
        qty: typeof r.qty==="string" ? r.qty.trim().slice(0,40) : "",
        note: typeof r.note==="string" ? r.note.trim().slice(0,80) : "",
        cat: CATS[r.cat] ? r.cat : guessCat(name)
      });
    }
    return {list:out, from: typeof obj.store==="string" ? obj.store.slice(0,60) : ""};
  }
  if (obj) return null; // JSON, aber keine Einkaufsliste-Datei
  const m = String(text).match(/^\s*🛒[^(\n]*\(([^)\n]{1,60})\)/);
  return {list:parseImport(text), from: m ? m[1] : ""};
}

function openImport(preset){
  openSheet(`<h3>Liste empfangen</h3>
    <p class="note">Deine Liste wird nur ergänzt. Was schon drauf steht, bekommt auf Wunsch eine höhere Menge.</p>
    <div class="howto-box">
      <p class="design-label">So kommt die Datei aus WhatsApp hierher</p>
      <ul class="howto plat">
        <li><b>Android, am schnellsten:</b> In WhatsApp die Datei gedrückt halten → Teilen-Symbol → <b>Einkaufsliste</b>. Dieses Fenster öffnet sich dann von selbst.</li>
        <li><b>iPhone:</b> Datei in WhatsApp antippen → Teilen → <b>In Dateien sichern</b>. Dann hier auf <b>Datei auswählen</b> tippen.</li>
      </ul>
    </div>
    <label class="btn filebtn" for="imFile">Datei auswählen</label>
    <input id="imFile" type="file" accept=".json,application/json,.txt,text/plain" class="visually-hidden">
    <p class="note" id="imSrc"></p>
    <div id="imPrev" class="imprev" aria-live="polite"></div>
    <details class="alt"><summary>Stattdessen Text einfügen</summary>
      <textarea id="imText" class="ta" placeholder="Text aus WhatsApp hier einfügen" aria-label="Text zum Einfügen"></textarea>
    </details>
    <div class="row"><button class="btn" type="button" id="imGo" disabled>Hinzufügen</button><button class="btn ghost" type="button" data-close>Abbrechen</button></div>`);
  const ta = $("imText");
  let plan = null;
  $("imFile").addEventListener("change", e=>{
    const f = e.target.files && e.target.files[0]; if (!f) return;
    if (f.size > 1024*1024){ $("imSrc").textContent = "Die Datei ist zu groß für eine Einkaufsliste."; return; }
    const rd = new FileReader();
    rd.onload = ()=>handleText(String(rd.result||""), f.name);
    rd.onerror = ()=>{ $("imSrc").textContent = "Die Datei konnte nicht gelesen werden. Bitte nochmal auswählen."; };
    rd.readAsText(f);
  });
  function handleText(text, name){
    try{ const o = JSON.parse(text); if (o && o.app === BACKUP_APP){ openBackup({obj:o, name}); return; } }catch(_){}
    const res = readFileList(text);
    if (!res){ $("imSrc").textContent = `„${name}“ ist keine Einkaufsliste-Datei.`; showPlan([]); return; }
    $("imSrc").textContent = `„${name}“${res.from ? " · erstellt für " + res.from : ""}`;
    showPlan(res.list);
  }
  ta.addEventListener("input", ()=>showPlan(parseImport(ta.value), true));
  function updateGo(){
    const nAdd = plan ? plan.add.length : 0, nUp = plan ? plan.merge.filter(m=>m.on).length : 0;
    const go = $("imGo");
    go.disabled = !(nAdd + nUp);
    go.textContent = (nAdd + nUp) ? [nAdd ? `${nAdd} hinzufügen` : "", nUp ? `${nUp} erhöhen` : ""].filter(Boolean).join(", ") : "Hinzufügen";
  }
  function showPlan(list, fromText){
    plan = planImport(list);
    updateGo();
    if (!list.length){ $("imPrev").innerHTML = (!fromText || ta.value.trim()) ? `<p class="note">Darin wurden keine Artikel gefunden.</p>` : ""; return; }
    const label = it=>`${it.qty?`<b>${esc(it.qty)}</b> `:""}<span translate="no">${esc(it.name)}</span>${it.note?` <i>(${esc(it.note)})</i>`:""}`;
    const newRows = plan.add.map(it=>`<li><span>${label(it)}</span><em class="pill new">${esc(CATS[catIn(it)].l)}</em></li>`).join("");
    const mergeRows = plan.merge.map((m,ix)=>`<li class="mrow">
      <label class="mcheck"><input type="checkbox" data-mix="${ix}" checked>
        <span><span class="mname">${esc(m.ex.name)}</span><small>Steht schon drauf · Menge erhöhen: ${esc(m.ex.qty || "1")} → <b>${esc(m.newQty || "1")}</b></small></span>
      </label></li>`).join("");
    $("imPrev").innerHTML = `${plan.merge.length ? `<p class="note">${plan.merge.length === 1 ? "1 Artikel steht" : plan.merge.length + " Artikel stehen"} schon auf deiner Liste. Abgehakt wird die Menge erhöht, sonst bleibt er wie er ist.</p>` : ""}<ul>${newRows}${mergeRows}</ul>`;
    $("imPrev").querySelectorAll("[data-mix]").forEach(cb=>cb.addEventListener("change", ()=>{ plan.merge[+cb.dataset.mix].on = cb.checked; updateGo(); }));
  }
  $("imGo").onclick = ()=>{
    if (!plan) return;
    const now = Date.now();
    plan.add.forEach((it,ix)=>{ const o = {name:it.name, qty:it.qty, note:it.note, cat:it.cat, done:false, t:now+ix}; if (typeof it.price === "number") o.price = it.price; if (it.shop) o.shop = it.shop; api.setItem(newId(), o); });
    let up = 0;
    plan.merge.forEach(m=>{
      const patch = {};
      if (m.on && m.newQty !== (m.ex.qty || "")){ patch.qty = m.newQty; up++; }
      if (m.it.note && !m.ex.note) patch.note = m.it.note;
      if (typeof m.it.price === "number" && m.it.price !== m.ex.price) patch.price = m.it.price;
      if (Object.keys(patch).length) api.updateItem(m.id, patch);
    });
    if (plan.add.length) api.learn(plan.add.map(it=>({name:it.name, cat:it.cat, count:false})));
    const kept = plan.merge.filter(m=>!m.on).length;
    const msg = [plan.add.length ? `${plan.add.length} neu` : "", up ? `${up} Mengen erhöht` : "", kept ? `${kept} unverändert` : ""].filter(Boolean).join(", ");
    closeSheet(); toast(`Eingefügt: ${msg}.`);
  };
  if (preset) handleText(preset.text, preset.name);
}

function clearAll(){
  const all = Object.entries(state.items);
  if (!all.length) return;
  all.forEach(([id])=>api.removeItem(id));
  toast(`${all.length} Artikel gelöscht.`, ()=>all.forEach(([id,v])=>api.setItem(id,Object.assign({},v))));
}
function clearDone(force){
  const done = Object.entries(state.items).filter(([id,v])=>v.done);
  if (!done.length) return;
  if (!force && pendingTrips().length){                 // erst fragen, sonst geht der heutige Weg verloren
    openTripReview({intro:"Bevor die erledigten Artikel verschwinden: Du bist heute anders gelaufen, als die Liste sortiert ist.", after:()=>clearDone(true)});
    return;
  }
  done.forEach(([id])=>api.removeItem(id));
  toast(`${done.length} erledigte entfernt.`, ()=>done.forEach(([id,v])=>api.setItem(id, Object.assign({},v))));
}

/* Display wach halten */
let wake = null, wantWake = false;
async function reqWake(){
  try{ wake = await navigator.wakeLock.request("screen"); wake.addEventListener("release",()=>{ wake=null; }); return true; }
  catch(e){ return false; }
}
async function toggleWake(){
  if (wantWake){ wantWake = false; if (wake) try{ await wake.release(); }catch(_){} return false; }
  if (!("wakeLock" in navigator)){ toast("Dein Browser kann das Display nicht anlassen."); return false; }
  const ok = await reqWake();
  if (ok){ wantWake = true; toast("Das Display bleibt an, solange die Liste offen ist."); return true; }
  toast("Display anlassen wurde hier nicht erlaubt."); return false;
}
document.addEventListener("visibilitychange", ()=>{ if (wantWake && !wake && document.visibilityState==="visible") reqWake(); });

/* ---------- Einkaufsmodus (Knopf standardmäßig da, in den Einstellungen abschaltbar) ----------
   Ein Knopf oben schaltet um: größere Schrift, Suchfeld und Vorschläge weg, nur die offenen Artikel,
   Display bleibt an. „Beenden“ oder der Knopf schalten zurück. */
let shopCfg = lsGet("shopmodeBtn", true) !== false;            // Knopf standardmäßig sichtbar, in den Einstellungen abschaltbar
let shopOn = false, shopWake = false;
function applyShopBtn(){ $("shopBtn").classList.toggle("show", shopCfg); }
async function setShopMode(on, quiet){
  shopOn = on; if (!quiet) lsSet("shopmode", on);
  document.body.classList.toggle("shopmode", on);
  render();
  $("shopBtn").setAttribute("aria-pressed", on ? "true" : "false");
  if (on && !quiet && !wantWake && "wakeLock" in navigator){ if (await reqWake()){ wantWake = true; shopWake = true; } }
  if (!on && shopWake){ shopWake = false; wantWake = false; if (wake) try{ await wake.release(); }catch(_){} }
  window.scrollTo(0, 0);
}
/* Beenden: Ist der Weg anders gelaufen, fragt die App gleich nach – auch wenn noch nicht alles abgehakt ist */
async function endShopMode(){
  if (!shopOn) return;
  await setShopMode(false);
  if (!tourOn && pendingTrips().length) openTripReview({intro:"Du bist heute anders gelaufen, als die Liste sortiert war."});
}
$("shopBtn").addEventListener("click", ()=>shopOn ? endShopMode() : setShopMode(true));
$("shopEnd").addEventListener("click", endShopMode);
applyShopBtn();
if (shopCfg && lsGet("shopmode", false) === true && !isTodo()) setShopMode(true);   // war beim Schließen an: weiter einkaufen

/* ---------- Sheets ---------- */
let sheetCleanup = null; // läuft bei jedem Schließen (z. B. Kamera ausschalten)
/* Zurück-Taste (Handy): Ein offenes Fenster bekommt einen eigenen Eintrag im Verlauf.
   „Zurück“ schließt dann nur das Fenster statt der App. Wird das Fenster anders geschlossen, verschwindet der Eintrag wieder. */
let sheetHist = false, ignorePop = 0, leaving = false;
function reloadApp(){ leaving = true; location.reload(); }      // beim Neuladen den Verlauf nicht mehr anfassen
const sheetIsOpen = ()=>!!$("sheetRoot").firstChild;
window.addEventListener("popstate", ()=>{
  if (ignorePop){ ignorePop--; return; }
  if (sheetHist){ sheetHist = false; if (sheetIsOpen()) closeSheet(); }
});
function openSheet(inner, onClose){
  runSheetCleanup();
  $("sheetRoot").innerHTML = `<div class="backdrop" data-close></div><div class="sheet" role="dialog" aria-modal="true"><div class="in">${inner}</div></div>`;
  sheetCleanup = onClose || null;
  const root = $("sheetRoot");
  root.onclick = e=>{ if (e.target.closest("[data-close]")) closeSheet(); };
  // Enter in einem Eingabefeld = Speichern (Knopf mit data-enter), statt in die nächste Zeile zu springen
  root.querySelector(".sheet").addEventListener("keydown", e=>{
    if (e.key !== "Enter" || e.isComposing || e.target.tagName !== "INPUT") return;
    const b = root.querySelector("[data-enter]"); if (!b) return;
    e.preventDefault(); b.click();
  });
  document.addEventListener("keydown", escClose);
  if (!sheetHist){ try{ history.pushState({sheet:1}, ""); sheetHist = true; }catch(e){} }
}
function runSheetCleanup(){ const f = sheetCleanup; sheetCleanup = null; if (f) try{ f(); }catch(e){} }
function escClose(e){ if (e.key==="Escape") closeSheet(); }
function closeSheet(){
  runSheetCleanup(); $("sheetRoot").innerHTML = ""; document.removeEventListener("keydown", escClose);
  // per Knopf geschlossen: Verlaufseintrag wieder entfernen – außer gleich danach öffnet sich das nächste Fenster
  setTimeout(()=>{ if (sheetHist && !leaving && !sheetIsOpen()){ sheetHist = false; ignorePop++; history.back(); } }, 0);
}

/* ---------- Spracheingabe ---------- */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
/* "ich brauche zwei Kilo Kartoffeln und ein Liter Milch dann Brot" → "zwei kilo kartoffeln, ein liter milch, brot"
   Zahlwörter und Mengen erkennt danach parse() – genauso wie beim Tippen. */
function speechToList(t){
  let s = " " + String(t).toLowerCase().replace(/[.!?]/g," ") + " ";
  if (EN){
    s = s.replace(/\s(i need|we need|i want|please|also need|buy|get|to the list|on the list|add|put)(?=\s)/g, " ");
    s = s.replace(/\s(and|then|also|plus|as well as)(?=\s)/g, ",");
  } else {
    s = s.replace(/\s(ich brauche|wir brauchen|brauchen wir|bitte|noch|kaufen|auf die liste|schreib|schreibe)(?=\s)/g, " ");
    s = s.replace(/\s(und|dann|außerdem|sowie|plus)(?=\s)/g, ",");
  }
  return s.split(/,(?!\d)/).map(x=>x.trim()).filter(Boolean).join(", ");
}
if (SR){
  const mic = $("micBtn"); mic.hidden = false;
  const inp = $("addInput");
  let rec = null;
  mic.addEventListener("click", ()=>{
    if (rec){ try{ rec.stop(); }catch(e){} return; }
    rec = new SR();
    rec.lang = LOCALE; rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 1;
    const before = inp.value; let finalText = ""; let failed = false;
    rec.onresult = e=>{
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++){
        const r = e.results[i];
        if (r.isFinal) finalText += r[0].transcript + " "; else interim += r[0].transcript;
      }
      inp.value = (finalText + interim).trim();
    };
    rec.onerror = e=>{
      failed = true;
      const m = {"not-allowed":"Das Mikrofon ist nicht erlaubt. Gib es in den Browser-Einstellungen für diese Seite frei.",
                 "service-not-allowed":"Spracheingabe ist auf diesem Gerät nicht verfügbar.",
                 "no-speech":"Nichts gehört. Tippe nochmal aufs Mikrofon.",
                 "network":"Die Spracheingabe braucht Internet.",
                 "audio-capture":"Kein Mikrofon gefunden."}[e.error];
      if (m) toast(m);
    };
    rec.onend = ()=>{
      mic.classList.remove("on"); mic.setAttribute("aria-pressed","false"); inp.classList.remove("listening"); inp.placeholder = inp.dataset.ph || "Artikel hinzufügen";
      rec = null;
      const txt = finalText.trim();
      if (txt){ inp.value = before; const before2 = Object.keys(state.items).length; addFromText(isTodo() ? txt : speechToList(txt)); if (Object.keys(state.items).length > before2) toast(`Gehört: „${txt}“`); }
      else { inp.value = before; if (!failed) toast("Nichts verstanden. Tippe nochmal aufs Mikrofon."); }
    };
    try{ rec.start(); mic.classList.add("on"); mic.setAttribute("aria-pressed","true"); inp.classList.add("listening"); inp.placeholder = "Ich höre zu …"; }
    catch(e){ rec = null; toast("Die Spracheingabe konnte nicht starten."); }
  });
}

/* ---------- Barcode-Scanner ---------- */
// Produktdaten: Open Food Facts (freie Datenbank, ohne Anmeldung). Gescannte Produkte merkt sich die App, auch offline.
state.codes = cleanCodes(lsGet("codes", {}));
const OFF_CAT = [
  [/baby/,"baby"], [/pet-food|dog-food|cat-food|petfood/,"tier"], [/frozen/,"tk"],
  [/beers|wines|spirits|alcoholic|liqueurs|ciders/,"alkohol"],
  [/beverages$|drinks|waters|juices|sodas|nectars/,"getraenke"],
  [/dairies|dairy|cheeses|yogurts|milks|eggs|butters|creams|quarks/,"kuehl"],
  [/tofu|hummus|fresh-pasta|meat-analogues|doughs/,"feinkost"],
  [/meats|sausages|hams|fishes|seafood|poultry|salami/,"fleisch"],
  [/breads|bakery|pastries|rolls/,"brot"],
  [/fruits|vegetables|salads/,"obst"],
  [/breakfast|cereals|mueslis|coffees|teas|spreads|jams|honeys|cocoa/,"fruehstueck"],
  [/pastas|rices|noodles|grains|couscous|legumes/,"nudeln"],
  [/flours|sugars|baking|yeasts/,"backen"],
  [/oils|vinegars|spices|salts|condiments-salt|broths|bouillon/,"gewuerz"],
  [/asian|mexican|soy-sauces|coconut-milks/,"international"],
  [/canned|sauces|soups|condiments|ketchup|mustards|pickles|meals/,"konserven"],
  [/crisps|chips|nuts|salty-snacks|crackers|popcorn/,"knabber"],
  [/sweets|chocolates|biscuits|candies|confectioner|cookies|snacks/,"suess"],
  [/hygiene|cosmetics|shampoo|toothpaste|soaps|deodorants/,"drogerie"],
  [/cleaning|household|detergents|dishwashing/,"haushalt"]
];
function catFromOff(tags){
  const list = Array.isArray(tags) ? tags.slice().reverse() : []; // die genaueste Kategorie steht hinten
  for (const t of list){
    if (/plant-based-foods-and-beverages|beverages-and-beverages-preparations/.test(t)) continue;
    for (const [re,c] of OFF_CAT) if (re.test(t)) return c;
  }
  return null;
}
function normQty(q){
  const s = String(q||"").trim().slice(0,30); if (!s) return "";
  const r = parse(s + " _");
  return r && r.name === "_" ? r.qty : "";
}
function loadScript(src){
  return new Promise((res,rej)=>{ const el = document.createElement("script"); el.src = src; el.onload = res; el.onerror = rej; document.head.appendChild(el); });
}
let detectorP = null;
function getDetector(){
  if (detectorP) return detectorP;
  detectorP = (async ()=>{
    const formats = ["ean_13","ean_8","upc_a","upc_e","qr_code"];
    if ("BarcodeDetector" in window){   // eingebaut: Chrome unter Android
      try{
        const sup = await window.BarcodeDetector.getSupportedFormats();
        const use = formats.filter(f=>sup.includes(f));
        if (use.length){
          const bd = new window.BarcodeDetector({formats:use});
          return async v=>{ const r = await bd.detect(v); return r && r[0] ? r[0].rawValue : null; };
        }
      }catch(e){}
    }
    await loadScript("vendor/zxing.min.js"); // Ersatz für iPhone & andere Browser
    const Z = window.ZXing;
    const reader = new Z.MultiFormatReader();
    const hints = new Map();
    hints.set(Z.DecodeHintType.POSSIBLE_FORMATS, [Z.BarcodeFormat.EAN_13, Z.BarcodeFormat.EAN_8, Z.BarcodeFormat.UPC_A, Z.BarcodeFormat.UPC_E, Z.BarcodeFormat.QR_CODE]);
    hints.set(Z.DecodeHintType.TRY_HARDER, true);
    reader.setHints(hints);
    const cv = document.createElement("canvas");
    const ctx = cv.getContext("2d", {willReadFrequently:true});
    return async v=>{
      const w = v.videoWidth, h = v.videoHeight; if (!w || !h) return null;
      const cw = Math.round(w*0.8), ch = Math.round(h*0.45); // nur der Bereich im Rahmen
      cv.width = cw; cv.height = ch;
      ctx.drawImage(v, (w-cw)/2, (h-ch)/2, cw, ch, 0, 0, cw, ch);
      try{ return reader.decodeWithState(new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.HTMLCanvasElementLuminanceSource(cv)))).getText(); }
      catch(e){ return null; }
    };
  })().catch(()=>{ detectorP = null; return null; });
  return detectorP;
}

let scan = null;
$("scanBtn").addEventListener("click", openScanner);
function openScanner(e){
  if (e && e.type === "click") joinScan = false;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia){ toast("Dieser Browser kann die Kamera nicht nutzen."); return; }
  openSheet(`<h3>${joinScan ? "QR-Code scannen" : "Barcode scannen"}</h3>
    <div class="scanbox"><video id="scVideo" playsinline muted autoplay></video><div class="frame"></div><div class="laser"></div></div>
    <p class="note" id="scStatus" aria-live="polite">Kamera wird gestartet …</p>
    <div id="scResult"></div>
    <div class="row"><button class="btn ghost" type="button" data-close>Fertig</button></div>`, stopScan);
  startScan();
}
async function startScan(){
  let stream;
  try{
    stream = await navigator.mediaDevices.getUserMedia({audio:false, video:{facingMode:{ideal:"environment"}, width:{ideal:1280}, height:{ideal:720}}});
  }catch(e){
    if ($("scStatus")) $("scStatus").textContent = e && e.name==="NotAllowedError"
      ? "Die Kamera ist nicht erlaubt. Gib sie in den Browser-Einstellungen für diese Seite frei."
      : "Die Kamera konnte nicht gestartet werden.";
    return;
  }
  const v = $("scVideo");
  if (!v){ stream.getTracks().forEach(t=>t.stop()); return; } // Fenster wurde schon geschlossen
  scan = {stream, alive:true, paused:false, timer:0, ignore:"", ignoreUntil:0};
  v.srcObject = stream;
  try{ await v.play(); }catch(e){}
  const detect = await getDetector();
  if (!scan) return;
  if (!detect){ $("scStatus").textContent = "Die Barcode-Erkennung konnte nicht geladen werden. Bitte einmal mit Internet öffnen."; return; }
  $("scStatus").textContent = joinScan ? "Halte den QR-Code der Einladung in den Rahmen." : "Halte den Barcode in den gelben Rahmen.";
  const tick = async ()=>{
    if (!scan || !scan.alive) return;
    if (!scan.paused && v.readyState >= 2){
      let code = null;
      try{ code = await detect(v); }catch(e){ code = null; }
      if (code && scan && !scan.paused && !(code === scan.ignore && Date.now() < scan.ignoreUntil)) onCode(code);
    }
    if (scan && scan.alive) scan.timer = setTimeout(tick, 160);
  };
  tick();
}
function stopScan(){
  if (!scan) return;
  scan.alive = false; clearTimeout(scan.timer);
  scan.stream.getTracks().forEach(t=>t.stop());
  scan = null;
}
async function onCode(code){
  if (String(code).includes("#join=")){                // QR-Code einer gemeinsamen Liste
    const inv = parseInvite(code); joinScan = false;
    closeSheet();
    if (inv) openJoin(inv); else toast("Dieser QR-Code ist keine gültige Einladung.");
    return;
  }
  if (joinScan){ scan.paused = false; scan.ignore = code; scan.ignoreUntil = Date.now() + 3000; $("scStatus").textContent = "Das ist kein Einladungs-QR-Code."; return; }
  scan.paused = true;
  if (navigator.vibrate) try{ navigator.vibrate(40); }catch(_){}
  const known = state.codes[code];
  if (known){ showFound(code, known, "Kennt der Zettel schon von einem früheren Scan."); return; }
  $("scStatus").textContent = `Barcode ${code} erkannt. Suche das Produkt …`;
  let prod = null, offline = false;
  try{
    const ctl = new AbortController(); const t = setTimeout(()=>ctl.abort(), 7000);
    const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=product_name,product_name_de,generic_name_de,brands,quantity,categories_tags`, {signal:ctl.signal});
    clearTimeout(t);
    if (r.ok){ const j = await r.json(); if (j && j.status === 1 && j.product) prod = j.product; }
  }catch(e){ offline = true; }
  if (!$("scResult")) return;
  if (prod){
    const name = String(prod.product_name_de || prod.product_name || prod.generic_name_de || "").trim();
    const brand = String(prod.brands || "").split(",")[0].trim();
    showFound(code, {name: name ? cap(name) : "", qty: normQty(prod.quantity), note: brand, cat: catFromOff(prod.categories_tags) || ""},
      name ? "Gefunden. Du kannst den Namen noch ändern, z. B. kürzer." : "Gefunden, aber ohne Namen. Bitte selbst eintragen.");
  } else {
    showFound(code, {name:"", qty:"", note:"", cat:""}, offline
      ? "Keine Verbindung. Trag den Namen selbst ein, der Zettel merkt ihn sich für den nächsten Scan."
      : "Dieses Produkt kennt die Datenbank nicht. Trag den Namen selbst ein, der Zettel merkt ihn sich für den nächsten Scan.");
  }
}
function showFound(code, p, msg){
  $("scStatus").textContent = msg;
  const meta = [p.note, p.qty].filter(Boolean).join(" · ");
  $("scResult").innerHTML = `<div class="found">
    <div class="field"><label for="fName">Artikel</label><input id="fName" type="text" value="${esc(p.name)}" placeholder="z. B. Haferdrink"></div>
    ${meta ? `<div class="meta">${esc(meta)}</div>` : ""}
    <div class="row"><button class="btn" type="button" id="fAdd">Auf die Liste</button><button class="btn ghost" type="button" id="fAgain">Weiter scannen</button></div>
  </div>`;
  if (!p.name) $("fName").focus();
  const resume = ()=>{
    if (!$("scResult")) return;
    $("scResult").innerHTML = ""; $("scStatus").textContent = "Halte den Barcode in den gelben Rahmen.";
    if (scan){ scan.ignore = code; scan.ignoreUntil = Date.now() + 2500; scan.paused = false; }
  };
  $("fAdd").onclick = ()=>{
    const name = cap($("fName").value.trim());
    if (!name){ $("fName").focus(); return; }
    const cat = CATS[p.cat] && p.cat !== "sonst" && CATS[p.cat].t === currentType() ? p.cat : guessCat(name);
    state.codes[code] = {name, qty:p.qty || "", note:p.note || "", cat};
    lsSet("codes", state.codes);
    const dupEntry = Object.entries(state.items).find(([id,v])=>!v.done && v.name.toLowerCase() === name.toLowerCase());
    if (dupEntry){
      const [dupId, dupItem] = dupEntry;
      const qty = mergeQty(dupItem.qty, p.qty || "");
      api.updateItem(dupId, {qty});
      toast(`${dupItem.name}: jetzt ${qty}`);
    }
    else {
      api.setItem(newId(), {name, qty:p.qty || "", note:p.note || "", cat, done:false, t:Date.now()});
      api.learn([{name, cat, count:true}]);
      toast(`${name} steht jetzt auf der Liste.`);
    }
    resume();
  };
  $("fAgain").onclick = resume;
  $("fName").addEventListener("keydown", e=>{ if (e.key === "Enter"){ e.preventDefault(); $("fAdd").click(); } });
}

function openEdit(id){
  if (isTodo()) return openTodoEdit(id);
  const it = state.items[id]; if (!it) return;
  const multi = viewOf() === "multi", shops = listShops();
  let st = multi ? shopFor(it, shops) : currentStore();
  const q = splitQty(it.qty);
  const units = UNIT_CHOICES.includes(q.unit) ? UNIT_CHOICES : UNIT_CHOICES.concat([q.unit]);
  openSheet(`<h3>Artikel bearbeiten</h3>
    <div class="field"><label for="eName">Name</label><input id="eName" type="text" enterkeyhint="done" value="${esc(it.name)}"></div>
    <div class="qgrid">
      <div class="field"><label for="eCount">Anzahl</label><input id="eCount" type="text" enterkeyhint="done" inputmode="decimal" value="${esc(q.count)}" placeholder="2"></div>
      <span class="times" aria-hidden="true">×</span>
      <div class="field"><label for="eAmount">Gewicht / Größe</label><input id="eAmount" type="text" enterkeyhint="done" inputmode="decimal" value="${esc(q.amount)}" placeholder="500"></div>
      <div class="field"><label for="eUnit">Einheit</label><select id="eUnit">${units.map(u=>`<option value="${esc(u)}"${u===q.unit?" selected":""}>${u?esc(u):"–"}</option>`).join("")}</select></div>
    </div>
    <p class="note" id="ePreview"></p>
    <div class="field"${showPrices ? "" : " hidden"}><label for="ePrice">Preis pro Stück/Packung (optional)</label><div class="eurwrap"><input id="ePrice" type="text" enterkeyhint="done" inputmode="decimal" value="${typeof it.price === "number" ? esc(String(it.price.toFixed(2)).replace(".", ",")) : ""}" placeholder="z. B. 1,29"><span>€</span></div></div>
    <div class="field"><label for="eNote">Notiz (optional)</label><input id="eNote" type="text" enterkeyhint="done" value="${esc(it.note||"")}" placeholder="z. B. Bio, die rote Packung, nur wenn im Angebot"></div>
    ${multi && shops.length > 1 ? `<div class="field"><label for="eShop">Laden</label><select id="eShop">${shops.map(x=>`<option value="${esc(x.id)}"${x.id === st.id ? " selected" : ""}><span translate="no">${esc(x.name)}</span>${x.auto ? "" : " ✓"}</option>`).join("")}</select></div>` : ""}
    <div class="field"${st.order.length < 2 ? " hidden" : ""}><label for="eCat">${st.coarse ? "Bereich" : "Kategorie"}</label><select id="eCat">${st.order.map((c,ix)=>`<option value="${c}"${c===catIn(it, st)?" selected":""}>${esc(CATS[c].l)}</option>`).join("")}</select></div>
    ${viewOf() !== "simple" ? `<button class="btn ghost" type="button" id="ePin">${pinAbs(st, posMap(st)[it.name.toLowerCase()]) !== undefined ? "Eigener Platz im Markt – ändern" : "Eigenen Platz im Markt geben"}</button>` : ""}
    <p class="note">Alle Mengenfelder sind optional. Wenn du die Kategorie änderst, merkt sich der Zettel das für das nächste Mal.</p>
    <div class="row"><button class="btn" type="button" id="eSave" data-enter>Speichern</button><button class="btn danger" type="button" id="eDel">Löschen</button></div>`);
  const readQty = ()=>formatQty($("eCount").value, $("eAmount").value, $("eUnit").value);
  if ($("ePin")) $("ePin").onclick = ()=>openRoute(st.id, it.name);
  if ($("eShop")) $("eShop").onchange = ()=>{               // anderer Laden → dessen Kategorien anbieten
    st = shops.find(x=>x.id === $("eShop").value) || storeById($("eShop").value);
    $("eCat").closest(".field").hidden = st.order.length < 2;
    const cur = catIn(it, st);
    $("eCat").innerHTML = st.order.map(c=>`<option value="${c}"${c===cur?" selected":""}>${esc(CATS[c].l)}</option>`).join("");
  };
  const preview = ()=>{
    const v = readQty(); const pr = toNum($("ePrice").value);
    $("ePreview").textContent = (v ? "Auf dem Zettel: " + v : "Ohne Mengenangabe") + (pr ? ` · zusammen ${fmtEUR(pr * packs(v))}` : "");
  };
  ["eCount","eAmount","eUnit","ePrice"].forEach(k=>$(k).addEventListener("input", preview));
  preview();
  $("eSave").onclick = ()=>{
    const name = cap($("eName").value.trim()) || it.name;
    const qty = readQty(); const cat = $("eCat").value;
    const note = $("eNote").value.trim();
    const pr = toNum($("ePrice").value.replace("€", ""));
    const changedCat = cat !== catIn(it, st);
    const patch = {name, qty, note};
    if (changedCat) patch.cat = cat;
    let shopLearn = null;
    if ($("eShop") && $("eShop").value !== shopFor(it, shops).id){ patch.shop = $("eShop").value; shopLearn = storeById(patch.shop); }
    if (pr != null && pr > 0) patch.price = Math.round(pr*100)/100; else delete it.price;
    api.updateItem(id, patch);
    if (changedCat || name !== it.name || patch.price !== undefined) api.learn([{name, cat, count:false, price: patch.price, explicit: changedCat, type: st.type}]);
    if (shopLearn && okKey(name.toLowerCase())){ const k = name.toLowerCase(); state.freq[k] = Object.assign({name, n:0}, state.freq[k] || {}, {shop: shopLearn.id, shopType: shopLearn.type}); persistLocal(); render(); }
    closeSheet();
  };
  $("eDel").onclick = ()=>{ closeSheet(); deleteItem(id); };
}

function openRouteChooser(){
  openSheet(`<h3>Reihenfolge im Markt</h3><p class="note">Für welchen Laden?</p>
    <div class="menu-card">${routeShops().map(x=>`<button class="menu-row" type="button" data-rt="${esc(x.id)}">${ico("order")}<span class="mt"><b><span translate="no">${esc(x.name)}</span></b><small>${esc(TYPES[x.type])}</small></span><span class="chev">›</span></button>`).join("")}</div>
    <button class="btn ghost" type="button" data-close>Schließen</button>`);
  document.querySelector(".sheet").addEventListener("click", e=>{ const b = e.target.closest("[data-rt]"); if (b) openRoute(b.dataset.rt); });
}
function openRoute(forStore, pinName){
  const st = (forStore && storeById(forStore)) || currentStore();
  const inMulti = viewOf() === "multi";
  let order = st.order.slice();
  // Zeilen: Bereiche ({c}) und einzelne Artikel mit eigenem Platz ({n}); ein Artikel steht nach dem Bereich, in dessen Platz er fällt
  // Eigene Plätze: in dieser Liste erscheinen nur Artikel, die in einem anderen Bereich stehen als ihrem eigenen.
  // Feinheiten innerhalb eines Bereichs (aus „Einzelne Artikel anpassen“) bleiben unsichtbar erhalten.
  const pins0 = posMap(st), hidden = {};
  const ownCat = key=>{ const it = Object.values(state.items).find(i=>i.name.toLowerCase() === key) || {name:key}; return catIn(it, st); };
  const slotOf = p=>Math.min(order.length - 1, Math.floor(p));      // Bereich, hinter dem der Artikel steht (-1 = ganz vorn)
  const pinRows = [];
  Object.entries(pins0).forEach(([n, v])=>{
    const p = pinAbs(st, v); if (p === undefined) return;
    const k = slotOf(p);
    if (k >= 0 && order[k] === ownCat(n) && n !== (pinName || "").toLowerCase()) hidden[n] = v; else pinRows.push([n, p]);
  });
  pinRows.sort((a, b)=>a[1] - b[1]);
  let rows = [];
  pinRows.filter(([n, p])=>slotOf(p) < 0).forEach(([n])=>rows.push({n}));
  order.forEach((c, k)=>{ rows.push({c}); pinRows.filter(([n, p])=>slotOf(p) === k).forEach(([n])=>rows.push({n})); });
  const anchorOf = (rs, ix)=>{ for (let i = ix - 1; i >= 0; i--) if (rs[i].c) return rs[i].c; return null; };
  const anchor0 = {}; rows.forEach((r, ix)=>{ if (r.n) anchor0[r.n] = anchorOf(rows, ix); });
  let flash = null;
  if (pinName){
    const key = pinName.toLowerCase();
    if (!rows.some(r=>r.n === key)){
      const it = Object.values(state.items).find(i=>i.name.toLowerCase() === key) || {name:pinName};
      const c = catIn(it, st), at = rows.findIndex(r=>r.c === c);
      rows.splice(at + 1, 0, {n:key, fresh:true});
    }
    flash = key;
  }
  const nameOf = key=>{ const it = Object.values(state.items).find(i=>i.name.toLowerCase() === key); return it ? it.name : cap(key); };
  let delArm = false;
  // Das Fenster wird nur einmal aufgebaut. Danach ändert sich nur die Liste, damit nichts nach oben springt.
  const firstTime = !lsGet("tourRoute", 0);
  openSheet(`<h3>Reihenfolge: <span translate="no">${esc(st.name)}</span></h3>
    ${firstTime ? `<div class="introbar" id="rIntro"><span>Zum ersten Mal hier? Ich zeige dir kurz, wie es geht.</span><div class="row"><button class="btn tag" type="button" id="rIntroGo">Kurz zeigen</button><button class="tour-skip" type="button" id="rIntroNo">Nein, danke</button></div></div>` : ""}
    <p class="note">Sortiere die Bereiche so, wie du durch deinen Markt läufst – oben der Eingang. Gelb hinterlegt: einzelne Artikel mit eigenem Platz. <button class="linkbtn" type="button" id="rHelp">Kurz erklären</button></p>
    <div id="rLearnWrap"></div>
    <ol class="route" id="routeList"></ol>
    <div class="row"><button class="btn" type="button" id="rSave">Reihenfolge speichern</button><span id="rExtra"></span></div>
    <div class="field" id="rNewField" style="margin-top:6px"><label for="rNew">Eigenen Markt anlegen</label>
      <div class="row"><input id="rNew" type="text" placeholder="z. B. Rewe Lister Meile" style="flex:3 1 180px"><button class="btn tag" type="button" id="rAdd" style="flex:1 1 auto">Anlegen</button></div>
      <p class="note">Startet mit der Reihenfolge oben, danach kannst du sie anpassen.</p></div>`);
  const list = $("routeList");
  if (st.coarse) $("rNewField").hidden = true;          // grobe Bereiche: eigener Markt wird über „Läden festlegen“ gewählt
  const sheet = document.querySelector(".sheet");
  const routeTour = ()=>{ lsSet("tourRoute", 1); const bar = $("rIntro"); if (bar) bar.remove(); startTour(ROUTE_STEPS); };
  $("rHelp").onclick = routeTour;
  if (firstTime){
    $("rIntroGo").onclick = routeTour;
    $("rIntroNo").onclick = ()=>{ lsSet("tourRoute", 1); $("rIntro").remove(); };
  }

  function drawList(focus){
    order = rows.filter(r=>r.c).map(r=>r.c);
    list.innerHTML = rows.map((r, ix)=>{
      const label = r.c ? esc(CATS[r.c].l) : esc(nameOf(r.n));
      return `<li ${r.c ? `data-cat="${r.c}"` : `data-item="${esc(r.n)}" class="pin${r.n === flash ? " flash" : ""}"`}>
      <span class="grip" aria-hidden="true">⠿</span>
      <span class="nm">${r.c ? label : `<b translate="no">${label}</b><small>einzelner Artikel</small>`}</span>
      <button type="button" data-mv="${ix}" data-d="-1" aria-label="${label} nach oben" ${ix===0?"disabled":""}>↑</button>
      <button type="button" data-mv="${ix}" data-d="1" aria-label="${label} nach unten" ${ix===rows.length-1?"disabled":""}>↓</button>
      ${r.n ? `<button type="button" data-unpin="${ix}" aria-label="${label} zurück in den Bereich" title="Zurück in den Bereich">✕</button>` : ""}
    </li>`; }).join("");
    const stNow = Object.assign({}, st, {order});
    $("rLearnWrap").innerHTML = learnedOrder(stNow) ? `<button class="btn tag" type="button" id="rLearn">Reihenfolge aus deinen Häkchen übernehmen</button>` : "";
    if ($("rLearn")) $("rLearn").onclick = ()=>{
      const lo = learnedOrder(stNow);
      if (lo){ const pinsOnly = rows.filter(r=>r.n); rows = lo.map(c=>({c})).concat(pinsOnly); drawList(); toast("Reihenfolge übernommen. Zum Behalten speichern."); }
    };
    if (focus){
      const b = list.querySelector(`[data-mv="${focus.ix}"][data-d="${focus.d}"]:not([disabled])`) || list.querySelector(`[data-mv="${focus.ix}"]:not([disabled])`);
      if (b) b.focus({preventScroll:true});
    }
  }
  function drawExtra(){
    $("rExtra").innerHTML = st.builtin
      ? (st.edited ? `<button class="btn ghost" type="button" id="rReset">Auf Vorgabe zurück</button>` : "")
      : `<button class="btn danger" type="button" id="rDel">${delArm ? "Wirklich löschen?" : "Markt löschen"}</button>`;
    if ($("rReset")) $("rReset").onclick = ()=>{ api.removeStore(st.id); closeSheet(); toast("Vorgabe wiederhergestellt."); };
    if ($("rDel")) $("rDel").onclick = ()=>{
      if (!delArm){ delArm = true; drawExtra(); return; }
      api.removeStore(st.id);
      if (inMulti){ const l = curList(); l.shops = (l.shops||[]).filter(x=>x !== st.id); saveLists(); }
      else { storeId = "standard"; lsSet("store",storeId); }
      closeSheet(); render(); toast("Markt gelöscht.");
    };
  }
  drawList(); drawExtra();
  if (flash){ const fl = list.querySelector("li.flash"); if (fl) setTimeout(()=>fl.scrollIntoView({block:"center"}), 50); toast(`Schieb „${nameOf(flash)}“ an die richtige Stelle und speichere.`); }

  // Pfeile, Artikel zurück in den Bereich
  list.addEventListener("click", e=>{
    const u = e.target.closest("[data-unpin]");
    if (u){ rows.splice(+u.dataset.unpin, 1); drawList(); return; }
    const b = e.target.closest("[data-mv]"); if (!b) return;
    const i = +b.dataset.mv, j = i + (+b.dataset.d);
    if (j<0 || j>=rows.length) return;
    [rows[i], rows[j]] = [rows[j], rows[i]];
    drawList({ix:j, d:b.dataset.d});
  });

  // Ziehen: Zeile gedrückt halten (oder sofort am Griff ⠿) und beliebig weit nach oben oder unten ziehen.
  // Wichtig: Die gezogene Zeile bleibt im Seitenaufbau stehen, verschoben werden nur die Nachbarn.
  let drag = null;
  list.addEventListener("contextmenu", e=>e.preventDefault());
  // während des Ziehens darf die Seite nicht scrollen (sonst bricht der Browser das Ziehen ab)
  const blockScroll = e=>{ if (drag) e.preventDefault(); };
  document.addEventListener("touchmove", blockScroll, {passive:false});
  list.addEventListener("pointerdown", e=>{
    const li = e.target.closest("li[data-cat],li[data-item]");
    if (!li || drag || e.target.closest("button") || (e.pointerType === "mouse" && e.button !== 0)) return;
    const sx = e.clientX, sy = e.clientY, pid = e.pointerId;
    const begin = ()=>{
      drag = {li, pid, startY: sy};
      li.classList.add("dragging");
      list.classList.add("sorting");
      if (navigator.vibrate) try{ navigator.vibrate(15); }catch(_){}
    };
    if (e.target.closest(".grip") || e.pointerType === "mouse"){ e.preventDefault(); begin(); return; }
    // Finger: erst nach kurzem Halten, damit normales Scrollen weiter geht
    const timer = setTimeout(begin, 300);
    const early = ev=>{ if (ev.pointerId === pid && !drag && Math.hypot(ev.clientX-sx, ev.clientY-sy) > 10) stop(); };
    const stop = ()=>{ clearTimeout(timer); window.removeEventListener("pointermove", early); window.removeEventListener("pointerup", stop); window.removeEventListener("pointercancel", stop); };
    window.addEventListener("pointermove", early);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
  });
  let autoScroll = 0, lastY = 0;
  function moveTo(y){
    lastY = y;
    const li = drag.li;
    li.style.transform = `translateY(${y - drag.startY}px)`;
    // so lange tauschen, bis die Zeile an der richtigen Stelle ist – auch mehrere Plätze auf einmal
    for (let guard = 0; guard < 30; guard++){
      const r = li.getBoundingClientRect(), mid = r.top + r.height/2;
      const prev = li.previousElementSibling, next = li.nextElementSibling;
      let move = null;
      if (next && mid > next.getBoundingClientRect().top + next.offsetHeight/2) move = ()=>list.insertBefore(next, li);               // Nachbar unten nach oben
      else if (prev && mid < prev.getBoundingClientRect().top + prev.offsetHeight/2) move = ()=>list.insertBefore(prev, li.nextSibling); // Nachbar oben nach unten
      if (!move) break;
      const before = li.offsetTop; move(); const after = li.offsetTop;
      drag.startY += (after - before);
      li.style.transform = `translateY(${y - drag.startY}px)`;
    }
  }
  // am oberen/unteren Rand des Fensters mitscrollen
  function edgeScroll(){
    if (!drag){ autoScroll = 0; return; }
    const sr = sheet.getBoundingClientRect();
    const d = lastY < sr.top + 80 ? -10 : lastY > sr.bottom - 80 ? 10 : 0;
    if (d){
      const before = sheet.scrollTop; sheet.scrollTop += d;
      const moved = sheet.scrollTop - before;
      if (moved){ drag.startY -= moved; moveTo(lastY); }
    }
    autoScroll = requestAnimationFrame(edgeScroll);
  }
  window.addEventListener("pointermove", e=>{
    if (!drag || e.pointerId !== drag.pid) return;
    e.preventDefault();
    moveTo(e.clientY);
    if (!autoScroll) autoScroll = requestAnimationFrame(edgeScroll);
  }, {passive:false});
  const endDrag = e=>{
    if (!drag || (e && e.pointerId !== drag.pid)) return;
    cancelAnimationFrame(autoScroll); autoScroll = 0;
    drag.li.classList.remove("dragging");
    drag.li.style.transform = "";
    list.classList.remove("sorting");
    drag = null;
    rows = [...list.children].map(li=>li.dataset.cat ? {c:li.dataset.cat} : {n:li.dataset.item});
    drawList();
  };
  window.addEventListener("pointerup", endDrag);
  window.addEventListener("pointercancel", endDrag);
  sheetCleanup = ()=>{ document.removeEventListener("touchmove", blockScroll); window.removeEventListener("pointerup", endDrag); window.removeEventListener("pointercancel", endDrag); };

  // Speichern: Bereiche in neuer Reihenfolge; Artikel bekommen ihren Platz nach dem Bereich, unter dem sie stehen
  const pinsFromRows = ()=>{
    const map = {}; let k = -1, j = 0;
    rows.forEach(r=>{ if (r.n) delete hidden[r.n]; });
    Object.assign(map, hidden);
    rows.forEach((r, ix)=>{
      if (r.c){ k++; j = 0; return; }
      const old = pins0[r.n], a = anchorOf(rows, ix);
      if (old !== undefined && anchor0[r.n] === a) map[r.n] = typeof old === "number" ? pinRel(st, old) : old;   // nicht bewegt
      else map[r.n] = {a, f:Math.min(0.99, 0.9 + j * 0.01)};
      j++;
    });
    return map;
  };
  $("rSave").onclick = ()=>{ saveOrder(st, order); savePos(st, pinsFromRows()); closeSheet(); render(); toast("Reihenfolge gespeichert."); };
  $("rAdd").onclick = ()=>{
    const name = $("rNew").value.trim(); if (!name){ $("rNew").focus(); return; }
    const id = "m-"+newId();
    api.saveStore(id, {custom:true, name, type:st.type, order});
    savePos({id}, pinsFromRows());
    if (inMulti){ const l = curList(); l.shops = l.shops || []; if (l.shops.includes(st.id)) l.shops = l.shops.map(x=>x === st.id ? id : x); else l.shops.push(id); saveLists(); }   // eigenen Markt statt Vorlage verwenden
    else { storeId = id; lsSet("store",storeId); curList().store = id; saveLists(); }
    closeSheet(); render(); toast(`${name} angelegt.`);
  };
}

/* ---------- Menü ---------- */
const ICONS = {
  send:   '<path d="M21 3 3 10.5l7 2.5 2.5 7L21 3z"/><path d="m10 13 4.5-4.5"/>',
  inbox:  '<path d="M12 3v11M7.5 9.5 12 14l4.5-4.5"/><path d="M4 14v4.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V14"/>',
  sun:    '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>',
  order:  '<path d="M7 4v16M3.5 7.5 7 4l3.5 3.5M17 20V4M13.5 16.5 17 20l3.5-3.5"/>',
  palette:'<path d="M12 3a9 9 0 1 0 0 18c1.2 0 1.7-1 1.2-1.9-.6-1.1.2-2.3 1.4-2.3H17a4 4 0 0 0 4-4C21 7.3 17 3 12 3z"/><circle cx="7.5" cy="11.5" r="1.2"/><circle cx="10" cy="7.5" r="1.2"/><circle cx="15" cy="7.5" r="1.2"/>',
  check:  '<path d="M4 12.5 9 17.5 20 6.5"/>',
  shops:  '<path d="M4 10h16l-1.5-5h-13zM5 10v9h14v-9M10 19v-5h4v5"/>',
  plain:  '<rect x="4" y="4" width="16" height="16" rx="2.5"/><path d="M8 9h8M8 12.5h8M8 16h5"/>',
  lists:  '<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6h.01M4 12h.01M4 18h.01" stroke-width="3"/>',
  dish:   '<path d="M3 13h18a9 9 0 0 1-18 0z"/><path d="M12 4v3M8 5.5l1 2M16 5.5l-1 2"/>',
  shield: '<path d="M12 3 5 6v5c0 4.5 3 8.3 7 10 4-1.7 7-5.5 7-10V6l-7-3z"/><path d="m9 12 2 2 4-4"/>',
  star:   '<path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/>',
  refresh:'<path d="M20 11a8 8 0 0 0-14.5-4.5L4 8M4 4v4h4M4 13a8 8 0 0 0 14.5 4.5L20 16M20 20v-4h-4"/>',
  trash:  '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12.5A1.5 1.5 0 0 0 8.5 21h7a1.5 1.5 0 0 0 1.5-1.5L18 7M9 7V4h6v3"/>',
  globe:  '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"/>',
  smile:  '<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5c1 1.3 2.2 2 3.5 2s2.5-.7 3.5-2M9 9.5h.01M15 9.5h.01"/>',
  scale:  '<path d="M12 3v18M5 7h14M7 7l-3 7a3 3 0 0 0 6 0zM17 7l-3 7a3 3 0 0 0 6 0z"/>',
  idcard: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="11" r="2.2"/><path d="M6 16c.6-1.5 1.7-2.2 3-2.2s2.4.7 3 2.2M15 10h3M15 13.5h3"/>',
  tpl:    '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 3v3h6V3M8.5 11h7M8.5 15h5"/>',
  people: '<circle cx="9" cy="8" r="3.2"/><path d="M3 19.5c.6-3.2 3-5 6-5s5.4 1.8 6 5"/><circle cx="17" cy="9" r="2.6"/><path d="M16 14.6c2.6-.3 4.6 1.3 5 4.4"/>',
  cart:   '<path d="M3 4h2.5l2.2 10.5a1.5 1.5 0 0 0 1.5 1.2h8.3a1.5 1.5 0 0 0 1.5-1.1L21 8H6.3"/><circle cx="9.5" cy="19.5" r="1.3"/><circle cx="17" cy="19.5" r="1.3"/>',
  euro:   '<path d="M17.5 6.5A7 7 0 1 0 17.5 17.5M4 10h9M4 14h9"/>',
  help:   '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h.01"/>',
  heart:  '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  gear:   '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'
};
const ico = n => `<span class="mi"><svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg></span>`;
function menuRow(id, icon, title, sub, extra){
  const o = extra || {};
  return `<button class="menu-row${o.danger ? " danger" : ""}" type="button" data-menu="${id}"${o.role ? ` role="${o.role}" aria-checked="${o.checked ? "true" : "false"}"` : ""}${o.disabled ? " disabled" : ""}>
    ${ico(icon)}<span class="mt"><b>${title}</b><small id="ms-${id}">${sub}</small></span>${o.role === "switch" ? '<span class="switch" aria-hidden="true"></span>' : '<span class="chev" aria-hidden="true">›</span>'}
  </button>`;
}
$("menuBtn").addEventListener("click", openMenu);
function openMenu(){
  const items = Object.values(state.items);
  const open = items.filter(i=>!i.done).length, done = items.length - open;
  const dishes = state.dishes.length, td = isTodo();
  openSheet(`<h3>Menü</h3>
    <div class="menu-stack">
      <div class="menu-card">
        ${menuRow("lists", "lists", td ? "To-do-Listen" : "Einkaufslisten", `${esc(curList().name)}${lists.filter(l=>!!l.todo === td).length > 1 ? ` · ${lists.filter(l=>!!l.todo === td).length} Listen` : ""}`)}
        ${menuRow("share", "people", "Gemeinsame Liste", curList().share ? (syncState().ok ? "Aktiv · verbunden" : "Aktiv · gerade offline") : "Zusammen mit anderen nutzen")}
        ${td ? "" : menuRow("dishes", "tpl", "Vorlagen & Gerichte", dishes ? `${dishes} gespeichert` : "Wocheneinkauf, Lieblingsrezepte …")}
      </div>
      <div class="menu-card">
        ${menuRow("send", "send", "Liste senden", open ? "" : "Nichts offen", {disabled: !open})}
        ${td ? "" : menuRow("import", "inbox", "Liste empfangen", "")}
      </div>
      <div class="menu-card">
        ${menuRow("cleardone", "check", "Erledigte entfernen", done ? (td ? `${done} erledigt` : `${done} im Wagen`) : "Nichts abgehakt", {disabled: !done})}
        ${menuRow("clear", "trash", "Liste leeren", items.length ? (td ? `${items.length} Aufgaben` : `${items.length} Artikel`) : "Schon leer", {danger:true, disabled: !items.length})}
      </div>
      <div class="menu-card">
        ${menuRow("settings", "gear", "Einstellungen", "Ansicht, Reihenfolge, Design, Sicherung …")}
      </div>
    </div>
    <button class="btn ghost" type="button" data-close>Schließen</button>`);
  let clearArmed = false, armTimer = 0;
  document.querySelector(".sheet").addEventListener("click", e=>{
    const b = e.target.closest("[data-menu]"); if (!b || b.disabled) return;
    const m = b.dataset.menu;
    if (m === "send"){ doSend(); }
    else if (m === "import"){ openImport(); }
    else if (m === "lists"){ openLists(); }
    else if (m === "share"){ openShare(); }
    else if (m === "dishes"){ openDishes(); }
    else if (m === "settings"){ openSettings(); }
    else if (m === "cleardone"){ closeSheet(); clearDone(); }
    else if (m === "clear"){
      if (!clearArmed){
        clearArmed = true;
        $("ms-clear").textContent = "Nochmal tippen, dann ist die Liste leer";
        clearTimeout(armTimer);
        armTimer = setTimeout(()=>{ clearArmed = false; const el = $("ms-clear"); if (el) el.textContent = `${Object.keys(state.items).length} Artikel`; }, 3500);
        return;
      }
      clearTimeout(armTimer); closeSheet(); clearAll();
    }
  });
}

/* ---------- Einstellungen: alles, was man selten braucht ---------- */
function openSettings(){
  const st = currentStore();
  const pal = (PALETTES.find(p=>p.id===design.palette) || PALETTES[0]).name;
  const modeTxt = {auto:"automatisch", light:"hell", dark:"dunkel"}[design.mode] || "automatisch";
  const lb = lsGet("lastbackup", 0);
  const lbDays = lb ? Math.floor((Date.now() - lb) / 864e5) : null;
  const v = viewOf();
  openSheet(`<h3>Einstellungen</h3>
    <div class="menu-group"><p class="menu-title">Diese Liste</p><div class="menu-card">
      ${menuRow("view", "plain", "Ansicht", esc(viewText()))}
      ${menuRow("order", "order", "Reihenfolge im Markt", isTodo() ? "Nur bei Einkaufslisten" : v === "simple" ? "Nur bei Listen mit Kategorien" : v === "multi" ? "Je Laden" : esc(st.name), {disabled: v === "simple"})}
      ${menuRow("freq", "star", "Oft gekauft", freqCfg.show ? `${Math.min(freqTop().length, freqCfg.max)} Vorschläge` : "Ausgeblendet")}
    </div></div>
    <div class="menu-group"><p class="menu-title">Allgemein</p><div class="menu-card">
      ${menuRow("wake", "sun", "Display anlassen", "Beim Einkaufen", {role:"switch", checked: wantWake})}
      ${menuRow("lang", "globe", "Sprache · Language", EN ? "English" : "Deutsch")}
      ${menuRow("shopmode", "cart", "Einkaufsmodus", "Knopf oben: große Schrift, nur offene Artikel", {role:"switch", checked: shopCfg})}
      ${menuRow("prices", "euro", "Preise", "Preise eintragen und Summe zeigen", {role:"switch", checked: showPrices})}
      ${menuRow("design", "palette", "Design & Schrift", `${esc(pal)} · ${modeTxt} · ${design.shape === "rund" ? "rund" : "eckig"} · Schrift ${({gross:"groß", sehrgross:"sehr groß"})[design.font] || "normal"}${showIcons ? " · Symbole an" : ""}`)}
      ${menuRow("updates", "refresh", "Updates", `${updMode === "manual" ? "Auf Nachfrage" : "Automatisch"}${appVersion ? " · Version " + appVersion : ""}${updateReady ? " · neue Version bereit" : ""}`)}
    </div></div>
    <div class="menu-group"><p class="menu-title">Daten</p><div class="menu-card">
      ${menuRow("backup", "shield", "Sicherung", lb ? (lbDays === 0 ? "Heute gesichert" : `Vor ${lbDays} ${lbDays === 1 ? "Tag" : "Tagen"}`) + (lbDays > 30 ? " – Zeit für eine neue" : "") : "Noch nie gesichert")}
      ${menuRow("wipe", "trash", "Alle Daten löschen", "App auf Anfang zurücksetzen", {danger:true})}
    </div></div>
    <div class="menu-group"><p class="menu-title">Über die App</p><div class="menu-card">
      ${menuRow("tour", "help", "Tipps zur Bedienung", "Kurz in ein paar Schritten gezeigt")}
      ${menuRow("support", "heart", "App unterstützen", "Kostenlos und ohne Werbung – freiwillig")}
      ${menuRow("privacy", "scale", "Datenschutz", "Was mit deinen Daten passiert")}
      ${menuRow("impressum", "idcard", "Impressum", "")}
    </div></div>
    <p class="menu-info">Deine Listen bleiben auf diesem Gerät (außer bei gemeinsamen Listen) und funktionieren auch ohne Internet. Beim Abhaken lernt die App die Reihenfolge in deinem Markt. Produktnamen beim Scannen kommen aus <a href="https://de.openfoodfacts.org" target="_blank" rel="noopener">Open Food Facts</a>.</p>
    <div class="row"><button class="btn ghost" type="button" id="setBack">‹ Menü</button><button class="btn ghost" type="button" data-close>Schließen</button></div>`);
  $("setBack").onclick = openMenu;
  document.querySelector(".sheet").addEventListener("click", async e=>{
    const b = e.target.closest("[data-menu]"); if (!b || b.disabled) return;
    const m = b.dataset.menu;
    if (m === "order"){ if (viewOf() === "multi" && routeShops().length > 1) openRouteChooser(); else openRoute(viewOf() === "multi" ? routeShops()[0].id : null); }
    else if (m === "design"){ openDesign(); }
    else if (m === "updates"){ openUpdates(); }
    else if (m === "freq"){ openFreq(); }
    else if (m === "view"){ openView(); }
    else if (m === "backup"){ openBackup(); }
    else if (m === "wipe"){ openWipe(); }
    else if (m === "tour"){ closeSheet(); startTour(); }
    else if (m === "support"){ openSupport(); }
    else if (m === "privacy"){ openPrivacy(); }
    else if (m === "impressum"){ openImpressum(); }
    else if (m === "wake"){ const on = await toggleWake(); b.setAttribute("aria-checked", on ? "true" : "false"); }
    else if (m === "shopmode"){ shopCfg = !shopCfg; lsSet("shopmodeBtn", shopCfg); if (!shopCfg && shopOn) await endShopMode(); b.setAttribute("aria-checked", shopCfg ? "true" : "false"); applyShopBtn(); if (shopCfg) toast("Oben rechts ist jetzt der Knopf für den Einkaufsmodus."); }
    else if (m === "lang"){ openLang(); }
    else if (m === "prices"){ showPrices = !showPrices; lsSet("prices", showPrices); b.setAttribute("aria-checked", showPrices ? "true" : "false"); render(); }
  });
}

/* ---------- Sprache wählen ---------- */
function openLang(){
  const opt = (id, t, d)=>`<button type="button" class="menu-row" data-lang="${id}" role="radio" aria-checked="${LANG === id}" translate="no"><span class="mt"><b>${t}</b><small>${d}</small></span><span class="radio" aria-hidden="true"></span></button>`;
  openSheet(`<h3 translate="no">Sprache · Language</h3>
    <div class="menu-card">
      ${opt("de", "Deutsch", "Deutsche Oberfläche und deutsche Artikel")}
      ${opt("en", "English", "English interface, items and stores (UK & US)")}
    </div>
    <p class="note" translate="no">Die App startet danach neu. Deine Listen bleiben erhalten. · The app restarts. Your lists are kept.</p>
    <button class="btn ghost" type="button" data-close>Schließen</button>`);
  document.querySelector(".sheet").addEventListener("click", e=>{
    const b = e.target.closest("[data-lang]"); if (!b) return;
    if (b.dataset.lang === LANG){ closeSheet(); return; }
    lsSet("lang", b.dataset.lang); reloadApp();
  });
}

/* ---------- Alle Daten löschen ---------- */
function openWipe(){
  const lb = lsGet("lastbackup", 0);
  const nItems = lists.reduce((a,l)=>a + Object.keys(l.id === listId ? state.items : getItems(l.id)).length, 0);
  openSheet(`<h3>Alle Daten löschen</h3>
    <p class="note" style="color:var(--fg)">Löscht auf diesem Gerät:</p>
    <ul class="note wipe-list">
      <li>${lists.length === 1 ? "1 Liste" : lists.length + " Listen"} mit ${nItems} Artikeln</li>
      <li>${state.dishes.length === 1 ? "1 Gericht" : state.dishes.length + " Gerichte"}</li>
      <li>eigene Märkte und gelernte Reihenfolgen</li>
      <li>„Oft gekauft“, gelernte Kategorien und Barcodes</li>
      <li>Design und Einstellungen</li>
    </ul>
    <p class="note">Die App bleibt installiert und startet danach wie neu. ${lb ? "" : "Du hast noch keine Sicherung – mach am besten vorher eine."}</p>
    <button class="btn ghost" type="button" id="wpSave">Vorher sichern</button>
    <button class="btn danger" type="button" id="wpGo">Alles löschen</button>
    <button class="btn ghost" type="button" data-close>Abbrechen</button>`);
  $("wpSave").onclick = ()=>saveBackup(()=>{ toast("Sicherung gespeichert."); openWipe(); });
  let armed = false, t = 0;
  $("wpGo").onclick = async ()=>{
    if (!armed){
      armed = true; $("wpGo").textContent = "Wirklich? Nochmal tippen";
      clearTimeout(t); t = setTimeout(()=>{ armed = false; const el = $("wpGo"); if (el) el.textContent = "Alles löschen"; }, 4000);
      return;
    }
    clearTimeout(t);
    await wipeAll();
  };
}
async function wipeAll(){
  try{
    const keys = []; for (let i = 0; i < localStorage.length; i++){ const k = localStorage.key(i); if (k && k.startsWith(LS + ".")) keys.push(k); }
    keys.forEach(k=>localStorage.removeItem(k));
  }catch(e){}
  try{ await caches.delete("einkaufszettel-inbox"); await caches.delete("einkaufsliste-settings"); }catch(e){}
  leaving = true; location.replace(location.pathname);
}

/* ---------- Design ---------- */
const PALETTES = [
  {id:"gruen",    name:"Grün",     dots:["#1E5A44","#F4C430","#EEF2EE"]},
  {id:"blau",     name:"Blau",     dots:["#1F4E8C","#F4C430","#EEF2F7"]},
  {id:"beere",    name:"Beere",    dots:["#8A2851","#F7C5D3","#F7EFF2"]},
  {id:"sonne",    name:"Sonne",    dots:["#B4501A","#FFD25E","#FBF4EC"]},
  {id:"lavendel", name:"Lavendel", dots:["#5B4A9E","#C9F07A","#F2F0F8"]},
  {id:"graphit",  name:"Graphit",  dots:["#2E3440","#F4C430","#F1F2F4"]}
];
let design = (d=>({palette: typeof d.palette === "string" && /^[a-z]{1,20}$/.test(d.palette) ? d.palette : "gruen", mode: ["auto", "light", "dark"].includes(d.mode) ? d.mode : "auto", shape: d.shape === "rund" ? "rund" : "eckig", font: ["normal", "gross", "sehrgross"].includes(d.font) ? d.font : "normal"}))(isObj(lsGet("design", {})) ? lsGet("design", {}) : {});
function applyDesign(){
  const r = document.documentElement;
  if (design.palette && design.palette !== "gruen") r.setAttribute("data-palette", design.palette); else r.removeAttribute("data-palette");
  if (design.mode === "light" || design.mode === "dark") r.setAttribute("data-theme", design.mode); else r.removeAttribute("data-theme");
  if (design.shape === "rund") r.setAttribute("data-shape", "rund"); else r.removeAttribute("data-shape");
  if (design.font === "gross" || design.font === "sehrgross") r.setAttribute("data-font", design.font); else r.removeAttribute("data-font");
  // Farbe der Statusleiste an das Design anpassen
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", getComputedStyle(r).getPropertyValue("--bg").trim() || "#1E5A44");
}
applyDesign();
try{ matchMedia("(prefers-color-scheme: dark)").addEventListener("change", applyDesign); }catch(e){}

function openDesign(){
  const pressed = (a,b)=> a===b ? "true" : "false";
  openSheet(`<h3>Design & Schrift</h3>
    <p class="design-label">Farben</p>
    <div class="swatches" id="dsPal">${PALETTES.map(p=>`<button type="button" class="swatch" data-pal="${p.id}" aria-pressed="${pressed(design.palette,p.id)}"><span class="dots">${p.dots.map(c=>`<i style="background:${c}"></i>`).join("")}</span><span><span translate="no">${esc(p.name)}</span></span></button>`).join("")}</div>
    <p class="design-label">Hell oder dunkel</p>
    <div class="seg" id="dsMode">
      <button type="button" data-mode="auto" aria-pressed="${pressed(design.mode,"auto")}">Automatisch</button>
      <button type="button" data-mode="light" aria-pressed="${pressed(design.mode,"light")}">Hell</button>
      <button type="button" data-mode="dark" aria-pressed="${pressed(design.mode,"dark")}">Dunkel</button>
    </div>
    <p class="design-label">Form</p>
    <div class="seg two" id="dsShape">
      <button type="button" data-shape="eckig" aria-pressed="${pressed(design.shape,"eckig")}"><i class="shape-demo" aria-hidden="true"></i>Eckig</button>
      <button type="button" data-shape="rund" aria-pressed="${pressed(design.shape,"rund")}"><i class="shape-demo round" aria-hidden="true"></i>Rund</button>
    </div>
    <p class="design-label">Schriftgröße</p>
    <div class="seg" id="dsFont">
      <button type="button" data-font="normal" aria-pressed="${pressed(design.font || "normal","normal")}">Normal</button>
      <button type="button" data-font="gross" aria-pressed="${pressed(design.font,"gross")}" style="font-size:calc(17px*1.15)">Groß</button>
      <button type="button" data-font="sehrgross" aria-pressed="${pressed(design.font,"sehrgross")}" style="font-size:calc(17px*1.3)">Sehr groß</button>
    </div>
    <p class="design-label">Symbole vor den Artikeln</p>
    <div class="seg two" id="dsIcons">
      <button type="button" data-icons="0" aria-pressed="${!showIcons}">Aus</button>
      <button type="button" data-icons="1" aria-pressed="${showIcons}">An <span aria-hidden="true">🥛🍞</span></button>
    </div>
    <p class="note">„Automatisch“ folgt der Einstellung deines Handys. Das Design gilt nur auf diesem Gerät.</p>
    <button class="btn" type="button" data-close>Fertig</button>`);
  const set = (key, val, groupId, attr)=>{
    design[key] = val; lsSet("design", design); applyDesign();
    document.querySelectorAll(`#${groupId} [${attr}]`).forEach(b=>b.setAttribute("aria-pressed", b.getAttribute(attr)===val ? "true" : "false"));
  };
  $("dsPal").onclick   = e=>{ const b = e.target.closest("[data-pal]");   if (b) set("palette", b.dataset.pal, "dsPal", "data-pal"); };
  $("dsMode").onclick  = e=>{ const b = e.target.closest("[data-mode]");  if (b) set("mode", b.dataset.mode, "dsMode", "data-mode"); };
  $("dsShape").onclick = e=>{ const b = e.target.closest("[data-shape]"); if (b) set("shape", b.dataset.shape, "dsShape", "data-shape"); };
  $("dsIcons").onclick = e=>{
    const b = e.target.closest("[data-icons]"); if (!b) return;
    showIcons = b.dataset.icons === "1"; lsSet("icons", showIcons); render();
    document.querySelectorAll("#dsIcons [data-icons]").forEach(x=>x.setAttribute("aria-pressed", x === b ? "true" : "false"));
  };
  $("dsFont").onclick  = e=>{ const b = e.target.closest("[data-font]");  if (b) set("font", b.dataset.font, "dsFont", "data-font"); };
}

/* ---------- Toast ---------- */
let toastT = 0;
function toast(msg, undo){
  clearTimeout(toastT);
  $("toastRoot").innerHTML = `<div class="toast" role="status"><span>${esc(msg)}</span>${undo?'<button type="button" id="undoBtn">Rückgängig</button>':""}</div>`;
  if (undo) $("undoBtn").onclick = ()=>{ undo(); $("toastRoot").innerHTML=""; };
  toastT = setTimeout(()=>{ $("toastRoot").innerHTML=""; }, undo?6000:2600);
}

/* ---------- Kopfzeile ein-/ausblenden ---------- */
(function(){
  let lastY = window.scrollY, ticking = false;
  const head = document.querySelector("header"), bar = $("addBar");
  window.addEventListener("scroll", ()=>{
    if (ticking) return; ticking = true;
    requestAnimationFrame(()=>{
      const y = window.scrollY, dy = y - lastY;
      const typing = document.activeElement === $("addInput");
      if (y < head.offsetHeight){ head.classList.remove("away"); bar.classList.remove("away"); }   // Kopfzeile erst ganz oben wieder
      else if (dy > 6){ head.classList.add("away"); if (!typing) bar.classList.add("away"); }      // runter → beides weg
      else if (dy < -6) bar.classList.remove("away");                                             // hoch → Eingabefeld sofort wieder da
      bar.classList.toggle("peek", y > head.offsetHeight + 10 && !bar.classList.contains("away"));
      if (Math.abs(dy) > 6) lastY = y;
      ticking = false;
    });
  }, {passive:true});
  // Kopfzeile zeigen, wenn eine neue Version bereit ist oder ins Eingabefeld getippt wird
  $("addInput").addEventListener("focus", ()=>{ bar.classList.remove("away"); if (window.scrollY < head.offsetHeight) head.classList.remove("away"); });
})();

/* ---------- Gemeinsame Listen ----------
   Mehrere Handys teilen eine Liste. Änderungen laufen verschlüsselt über einen öffentlichen ntfy-Server
   (Standard: ntfy.sh – kostenlos, ohne Konto). Der Schlüssel steckt nur im Einladungslink, der Server sieht nur Zeichensalat.
   Abgleich: Jeder Artikel hat einen Zeitstempel (m). Die neueste Änderung gewinnt, gelöschte Artikel merkt sich die Liste eine Weile.
   Der Server hebt Nachrichten nur einige Stunden auf. Wer länger offline war, fragt beim Öffnen die anderen nach dem aktuellen Stand. */
const SYNC_DEFAULT = "https://ntfy.sh";
const SYNC_CHUNK = 2400;                 // Zeichen pro Nachricht (ntfy erlaubt 4096 inkl. Verschlüsselung)
const SYNC_DEAD_DAYS = 30;
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
const unb64u = s => { s = s.replace(/-/g,"+").replace(/_/g,"/"); while (s.length % 4) s += "="; return Uint8Array.from(atob(s), c=>c.charCodeAt(0)); };
const rndB64 = n => b64u(crypto.getRandomValues(new Uint8Array(n)));
const DEVICE = (d=>typeof d === "string" && DEV_RE.test(d) ? d : "")(lsGet("device", "")) || (()=>{ const d = rndB64(9); lsSet("device", d); return d; })();
const syncs = new Map();                 // listId → {es, ok, key, timer, retry}
function myName(){ const v = lsGet("myName", ""); return typeof v === "string" ? v.trim().slice(0, 30) : ""; }
function syncServer(){ return validServer(lsGet("syncServer", "")) || SYNC_DEFAULT; }
function listById(id){ return lists.find(l=>l.id === id); }
function itemsOf(lid){ return lid === listId ? state.items : getItems(lid); }
function smeta(lid){
  const m = Object.assign({base:{}, dead:{}, pend:{}, last:"", seen:{}, lastOk:0}, isObj(lsGet("sync." + lid, {})) ? lsGet("sync." + lid, {}) : {});
  for (const k of ["base", "dead", "pend", "seen", "names"]) if (m[k] !== undefined && !isObj(m[k])) m[k] = {};
  if (typeof m.last !== "string") m.last = "";
  return m;
}
function ssave(lid, m){ lsSet("sync." + lid, m); }
const itemSig = it => { const o = Object.assign({}, it); delete o.m; return JSON.stringify(o); };

async function syncKey(l){
  const s = syncs.get(l.id) || {};
  if (s.key) return s.key;
  const key = await crypto.subtle.importKey("raw", unb64u(l.share.k), "AES-GCM", false, ["encrypt","decrypt"]);
  s.key = key; syncs.set(l.id, s); return key;
}
async function seal(l, obj){
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({name:"AES-GCM", iv}, await syncKey(l), new TextEncoder().encode(JSON.stringify(obj)));
  const out = new Uint8Array(12 + ct.byteLength); out.set(iv); out.set(new Uint8Array(ct), 12);
  return "e1." + b64u(out);
}
async function unseal(l, txt){
  if (typeof txt !== "string" || !txt.startsWith("e1.")) return null;
  try{
    const b = unb64u(txt.slice(3));
    const pt = await crypto.subtle.decrypt({name:"AES-GCM", iv:b.slice(0,12)}, await syncKey(l), b.slice(12));
    return JSON.parse(new TextDecoder().decode(pt));
  }catch(e){ return null; }       // falscher Schlüssel oder fremde Nachricht: ignorieren
}

/* Lokale Änderungen finden: Vergleich mit dem zuletzt abgeglichenen Stand */
let syncHold = false;                     // z. B. während der Tipps-Tour
function syncCheck(lid){
  const l = listById(lid); if (!l || !l.share || syncHold) return;
  const items = itemsOf(lid), m = smeta(lid), now = Date.now();
  let ch = false;
  for (const [id, it] of Object.entries(items)){
    const sig = itemSig(it);
    if (m.base[id] !== sig){ it.m = now; m.base[id] = sig; m.pend[id] = now; delete m.dead[id]; ch = true; }
  }
  for (const id of Object.keys(m.base)) if (!items[id]){ delete m.base[id]; m.dead[id] = now; m.pend[id] = now; ch = true; }
  if (!ch) return;
  try{ localStorage.setItem(LS + "." + itemsKey(lid), JSON.stringify(items)); }catch(e){}   // Zeitstempel mitspeichern
  ssave(lid, m); syncPublishSoon(lid);
}
const syncTimers = {};
function syncTouched(lid){
  if (!window.__syncReady) return;
  const l = listById(lid); if (!l || !l.share) return;
  clearTimeout(syncTimers[lid]); syncTimers[lid] = setTimeout(()=>syncCheck(lid), 500);
}

/* Senden */
const pubTimers = {};
function syncPublishSoon(lid, ms){ clearTimeout(pubTimers[lid]); pubTimers[lid] = setTimeout(()=>syncPublish(lid), ms == null ? 900 : ms); }
async function syncSend(l, obj){
  if (myName()) obj.nm = myName().slice(0, 30);
  const L = listById(l.id); if (L && L.todo) obj.lt = "todo";        // Art der Liste mitschicken: To-do-Liste bleibt bei allen eine To-do-Liste
  const body = await seal(l, obj);
  const r = await fetch(`${l.share.s || syncServer()}/${l.share.t}`, {method:"POST", body});
  if (!r.ok) throw new Error("http " + r.status);
}
async function syncPublish(lid){
  const l = listById(lid); if (!l || !l.share) return;
  const s = syncs.get(lid) || {}; if (s.busy){ syncPublishSoon(lid, 1500); return; }
  const m = smeta(lid), snap = Object.assign({}, m.pend), ids = Object.keys(snap);
  if (!ids.length) return;
  const items = itemsOf(lid);
  const msgs = []; let cur = {k:"ops", d:DEVICE, i:{}, x:{}}, size = 0;
  for (const id of ids){
    const part = items[id] ? ["i", items[id]] : (m.dead[id] ? ["x", m.dead[id]] : null);
    if (!part) continue;
    const len = JSON.stringify(part[1]).length + id.length + 6;
    if (size + len > SYNC_CHUNK && size){ msgs.push(cur); cur = {k:"ops", d:DEVICE, i:{}, x:{}}; size = 0; }
    cur[part[0]][id] = part[1]; size += len;
  }
  if (size) msgs.push(cur);
  s.busy = true; syncs.set(lid, s);
  try{
    for (const msg of msgs) await syncSend(l, msg);
    const m2 = smeta(lid);
    for (const id of ids) if (m2.pend[id] === snap[id]) delete m2.pend[id];   // nur, was sich seitdem nicht wieder geändert hat
    ssave(lid, m2); s.retry = 0;
  }catch(e){
    s.retry = Math.min((s.retry || 0) + 1, 6);
    syncPublishSoon(lid, 5000 * Math.pow(2, s.retry - 1));                    // später nochmal (5 s, 10 s, 20 s …)
  }finally{ s.busy = false; syncStatusChanged(); }
}
function syncSendAll(lid){            // allen kompletten Stand schicken (z. B. für ein neues Gerät)
  const items = itemsOf(lid), m = smeta(lid), now = Date.now();
  for (const id of Object.keys(items)) m.pend[id] = now;
  for (const id of Object.keys(m.dead)) m.pend[id] = now;
  ssave(lid, m); syncPublishSoon(lid, 300 + Math.random() * 1500);
}

/* Empfangen */
async function syncApply(lid, obj){
  syncCheck(lid);                                   // eigene, noch nicht erfasste Änderungen zuerst sichern
  const items = itemsOf(lid), m = smeta(lid);
  let changed = false;
  const now = Date.now();
  let count = Object.keys(items).length;
  for (const [id, raw] of Object.entries(isObj(obj.i) ? obj.i : {})){
    if (!ID_RE.test(id)) continue;
    const r = cleanItem(raw); if (!r) continue;
    if (r.m > now + 10 * 6e4) r.m = now;                      // Zeitstempel aus der Zukunft: auf jetzt begrenzen
    if (!items[id] && count >= MAX_ITEMS) continue;           // Schutz vor Überflutung
    const rm = +r.m || 0;
    if ((m.dead[id] || 0) >= rm) continue;
    const L = items[id], lm = L ? (+L.m || 0) : -1;
    if (!L || rm > lm || (rm === lm && obj.d > DEVICE && itemSig(L) !== itemSig(r))){
      if (!L) count++;
      items[id] = r; m.base[id] = itemSig(r); delete m.pend[id]; changed = true;
    }
  }
  for (const [id, ts] of Object.entries(isObj(obj.x) ? obj.x : {})){
    if (!ID_RE.test(id)) continue;
    const t = Math.min(typeof ts === "number" && isFinite(ts) ? ts : 0, now + 10 * 6e4);
    if (items[id] && (+items[id].m || 0) > t) continue;      // hier neuer bearbeitet: bleibt
    if (items[id]){ delete items[id]; changed = true; }
    delete m.base[id]; delete m.pend[id];
    m.dead[id] = Math.max(m.dead[id] || 0, t);
  }
  ssave(lid, m);
  if (!changed) return;
  if (lid === listId){ state.items = items; try{ localStorage.setItem(LS + "." + itemsKey(lid), JSON.stringify(items)); }catch(e){} render(); }
  else { try{ localStorage.setItem(LS + "." + itemsKey(lid), JSON.stringify(items)); }catch(e){} }
}
function syncConnect(lid, since){
  const l = listById(lid); if (!l || !l.share) return;
  syncStop(lid, true);
  const m = smeta(lid);
  const s = syncs.get(lid) || {}; syncs.set(lid, s);
  const q = since || (m.last ? m.last : "");
  const url = `${l.share.s || syncServer()}/${l.share.t}/sse${q ? "?since=" + encodeURIComponent(q) : ""}`;
  let es;
  try{ es = new EventSource(url); }catch(e){ return; }
  s.es = es; s.ok = false;
  // Verbunden: ggf. die anderen nach dem Stand fragen und Liegengebliebenes senden
  const onOpen = ()=>{
    if (s.es !== es) return;
    const first = !s.ok; s.ok = true;
    const mm = smeta(lid); mm.lastOk = Date.now(); ssave(lid, mm);
    if (s.hello){ s.hello = false; mm.lastHi = Date.now(); ssave(lid, mm); syncSend(l, {k:"hello", d:DEVICE, ts:Date.now()}).catch(()=>{ s.hello = true; }); }
    else if (!mm.lastHi || Date.now() - mm.lastHi > 6 * 36e5){ mm.lastHi = Date.now(); ssave(lid, mm); syncSend(l, {k:"hi", d:DEVICE}).catch(()=>{}); }
    if (first && Object.keys(mm.pend).length) syncPublishSoon(lid, 200);
    if (first) syncStatusChanged();
  };
  const onData = async ev=>{
    let d; try{ d = JSON.parse(ev.data); }catch(e){ return; }
    const mm = smeta(lid);
    if (d.event === "open" || d.event === "keepalive"){ onOpen(); return; }
    if (d.event !== "message") return;
    if (typeof d.id === "string" && /^[A-Za-z0-9]{1,40}$/.test(d.id)) mm.last = d.id; mm.lastOk = Date.now(); ssave(lid, mm);
    const obj = await unseal(l, d.message);
    if (!isObj(obj) || typeof obj.d !== "string" || !DEV_RE.test(obj.d) || obj.d === DEVICE || typeof obj.k !== "string") return;
    const m3 = smeta(lid); m3.names = m3.names || {};
    // Die anderen führen diese Liste als To-do-Liste (z. B. weil sie mit einer älteren App-Version beigetreten sind): hier genauso
    if (obj.lt === "todo"){
      const L = listById(lid);
      if (L && !L.todo){
        L.todo = true; L.view = "simple"; delete L.grob; delete L.simple; delete L.shops; delete L.store;
        saveLists();
        if (lid === listId){ lsSet("lastTodo", lid); render(); }
        toast(`„${L.name}“ ist eine gemeinsame To-do-Liste und steht jetzt bei den To-dos.`);
      }
    }
    if (obj.k === "bye"){ delete m3.seen[obj.d]; delete m3.names[obj.d]; ssave(lid, m3); syncStatusChanged(); return; }   // hat die Liste verlassen
    m3.seen[obj.d] = Date.now(); if (typeof obj.nm === "string" && obj.nm.trim()) m3.names[obj.d] = obj.nm.trim().slice(0, 30); ssave(lid, m3);
    if (obj.k === "hi"){ syncStatusChanged(); return; }
    if (obj.k === "hello"){ if (Date.now() - (+obj.ts || 0) < 12 * 36e5) syncSendAll(lid); }
    else if (obj.k === "ops") await syncApply(lid, obj);
    syncStatusChanged();
  };
  es.onmessage = onData;
  es.addEventListener("open", onOpen);
  es.addEventListener("keepalive", onData);
  es.onerror = ()=>{
    s.ok = false; syncStatusChanged();
    if (es.readyState === 2){ clearTimeout(s.timer); s.timer = setTimeout(()=>syncConnect(lid), 8000); }
  };
}
function syncStop(lid, keep){
  const s = syncs.get(lid); if (!s) return;
  if (s.es) try{ s.es.close(); }catch(e){}
  clearTimeout(s.timer); s.es = null; s.ok = false;
  if (!keep) syncs.delete(lid);
}
function syncStart(lid, opts){
  const l = listById(lid); if (!l || !l.share) return;
  opts = opts || {};
  const m = smeta(lid);
  // Abgelaufene Löschmarken aufräumen
  const cut = Date.now() - SYNC_DEAD_DAYS * 864e5;
  for (const [id, ts] of Object.entries(m.dead)) if (ts < cut && !m.pend[id]) delete m.dead[id];
  ssave(lid, m);
  const s = syncs.get(lid) || {}; syncs.set(lid, s);
  // Lange nichts gehört (Server hebt nur Stunden auf) oder neu beigetreten: die anderen nach dem Stand fragen
  s.hello = opts.join || !m.lastOk || Date.now() - m.lastOk > 10 * 36e5;
  syncCheck(lid);
  syncConnect(lid, opts.join ? "all" : "");
}
function syncAll(){ for (const l of lists) if (l.share) syncStart(l.id); }
function syncState(lid){
  const l = listById(lid || listId); if (!l || !l.share) return null;
  const s = syncs.get(l.id) || {}, m = smeta(l.id);
  const names = m.names || {};
  const members = Object.entries(m.seen).filter(([d, t])=>DEV_RE.test(d) && typeof t === "number" && Date.now() - t < 60 * 864e5).sort((a, b)=>b[1] - a[1]).map(([d, t])=>({dev:d, name: typeof names[d] === "string" ? names[d].slice(0, 30) : "", t}));
  return {ok: !!s.ok, pending: Object.keys(m.pend).length, devices: members.length + 1, members, lastOk: m.lastOk};
}
function memberNames(st){ return st.members.map(x=>x.name || tr("Unbekannt")); }
function syncStatusChanged(){
  const st = syncState(); const ico = $("shareIco");
  if (ico){ ico.hidden = !st; if (st) ico.classList.toggle("off", !st.ok); }
  const bar = $("syncBar");
  if (bar){
    bar.hidden = !st;
    if (st){
      $("syncDot").classList.toggle("off", !st.ok);
      const n = memberNames(st);
      $("syncTxt").innerHTML = n.length ? `<span>Geteilt mit</span> <b translate="no">${esc(n.join(", "))}</b>${st.ok ? "" : " · <span>offline</span>"}`
                                         : `<span>Gemeinsame Liste – noch niemand beigetreten</span>${st.ok ? "" : " · <span>offline</span>"}`;
    }
  }
  const box = $("shStatus"); if (box && st) box.innerHTML = syncStatusHtml(st);
  const mb = $("shMembers"); if (mb && st) mb.innerHTML = membersHtml(st);
}
function agoText(t){
  const m = Math.round((Date.now() - t) / 6e4);
  if (m < 2) return "gerade eben";
  if (m < 60) return `vor ${m} Min.`;
  const h = Math.round(m / 60); if (h < 24) return `vor ${h} Std.`;
  const d = Math.round(h / 24); return d === 1 ? "vor 1 Tag" : `vor ${d} Tagen`;
}
function membersHtml(st){
  const me = myName();
  return `<div class="memb"><span class="dot"></span><b>${me ? `<span translate="no">${esc(me)}</span> ` : ""}<span>(du)</span></b><small>dieses Gerät</small></div>`
    + st.members.map(x=>`<div class="memb"><span class="dot${Date.now() - x.t > 7 * 864e5 ? " old" : ""}"></span><b>${x.name ? `<span translate="no">${esc(x.name)}</span>` : "<span>Unbekannt</span>"}</b><small>${agoText(x.t)}</small></div>`).join("");
}
function syncStatusHtml(st){
  return `<span class="dot${st.ok ? "" : " off"}"></span>${st.ok ? "Verbunden" : "Gerade offline – Änderungen werden nachgeholt"}${st.devices > 1 ? "" : " · noch niemand beigetreten"}${st.pending && st.ok ? " · sendet …" : ""}`;
}
window.addEventListener("online", ()=>{ for (const l of lists) if (l.share){ syncConnect(l.id); syncPublishSoon(l.id, 500); } });
document.addEventListener("visibilitychange", ()=>{
  if (document.visibilityState !== "visible") return;
  for (const l of lists) if (l.share){ const s = syncs.get(l.id); if (!s || !s.es || s.es.readyState === 2) syncStart(l.id); }
});

/* Einladung: Link mit #join=… (Thema, Schlüssel, Name, Server) */
function inviteUrl(l){
  const p = {t:l.share.t, k:l.share.k, n:l.name}; if (l.share.s) p.s = l.share.s; if (l.todo) p.d = 1;
  return location.origin + location.pathname + "#join=" + b64u(new TextEncoder().encode(JSON.stringify(p)));
}
function parseInvite(txt){
  const mm = String(txt || "").match(/#join=([A-Za-z0-9_-]+)/); if (!mm) return null;
  try{
    const p = JSON.parse(new TextDecoder().decode(unb64u(mm[1])));
    if (!/^[A-Za-z0-9_-]{8,64}$/.test(p.t) || typeof p.k !== "string" || unb64u(p.k).length !== 32) return null;
    if (!validKey(p.k)) return null;
    if (p.s && !validServer(p.s)) return null;                 // nur verschlüsselte HTTPS-Server
    return {t:p.t, k:p.k, n:String(typeof p.n === "string" && p.n.trim() ? p.n : "Gemeinsame Liste").trim().slice(0, 40), s:p.s ? validServer(p.s) : "", d:p.d === 1};
  }catch(e){ return null; }
}
function openJoin(inv){
  const have = lists.find(l=>l.share && l.share.t === inv.t);
  if (have){ switchList(have.id); toast(`„${have.name}“ ist schon gemeinsam auf diesem Gerät.`); return; }
  openSheet(`<div class="welcome-ico" aria-hidden="true">👥</div>
    <h3>„${esc(inv.n)}“ beitreten?</h3>
    <p class="note" style="color:var(--fg)"><span>${inv.d ? "Du wurdest zu einer gemeinsamen To-do-Liste eingeladen." : "Du wurdest zu einer gemeinsamen Einkaufsliste eingeladen."}</span> <span>Danach seht ihr alle dieselbe Liste – was einer einträgt oder abhakt, sehen die anderen sofort.</span></p>
    <p class="note">Die Liste kommt als neue Liste dazu, deine anderen Listen bleiben, wie sie sind.</p>
    ${inv.s && inv.s !== SYNC_DEFAULT ? `<p class="note warnnote"><span>Achtung: Diese Liste nutzt einen eigenen Server:</span> <b translate="no">${esc(inv.s)}</b>. <span>Tritt nur bei, wenn du die Person kennst, die dich eingeladen hat.</span></p>` : ""}
    <div class="field"><label for="jnName">Dein Name (sehen die anderen)</label><input id="jnName" type="text" maxlength="30" autocomplete="given-name" value="${esc(myName())}" placeholder="z. B. Anna"></div>
    <button class="btn" type="button" id="jnGo">Beitreten</button>
    <button class="btn ghost" type="button" data-close>Abbrechen</button>`);
  $("jnGo").onclick = ()=>{
    const nm = $("jnName").value.trim();
    if (!nm){ $("jnName").focus(); toast("Bitte gib deinen Namen ein – so sehen die anderen, wer dabei ist."); return; }
    lsSet("myName", nm.slice(0, 30));
    const id = "l" + newId();
    const nl = inv.d ? {id, name:inv.n, view:"simple", todo:true} : {id, name:inv.n, store:storeId};
    if (!inv.d) setKind(nl, "grob");
    nl.share = {t:inv.t, k:inv.k, s:inv.s || undefined};
    lists.push(nl);
    saveLists(); switchList(id); closeSheet();
    syncStart(id, {join:true});
    toast(`Beigetreten. Die Liste „${inv.n}“ wird geladen …`);
  };
}
function checkInviteHash(){
  if (!location.hash.startsWith("#join=")) return;
  const inv = parseInvite(location.hash);
  try{ history.replaceState(null, "", location.pathname + location.search); }catch(e){}
  if (inv) openJoin(inv); else toast("Der Einladungslink ist unvollständig oder ungültig.");
}
window.addEventListener("hashchange", checkInviteHash);

/* Teilen-Fenster */
async function qrSvg(text){
  if (!window.qrcode) await loadScript("vendor/qrcode.js");
  const qr = window.qrcode(0, "M"); qr.addData(text); qr.make();
  return qr.createSvgTag({cellSize:4, margin:2, scalable:true});
}
function openShare(){
  const l = curList();
  if (!l.share){
    openSheet(`<h3>Gemeinsame Liste</h3>
      <p class="note" style="color:var(--fg)">Nutze „<span translate="no">${esc(l.name)}</span>“ zusammen mit anderen, z. B. in der Familie. Alle sehen dieselbe Liste, Änderungen erscheinen sofort bei allen.</p>
      <div class="field"><label for="shName">Dein Name (sehen die anderen)</label><input id="shName" type="text" maxlength="30" autocomplete="given-name" value="${esc(myName())}" placeholder="z. B. Anna"></div>
      <button class="btn" type="button" id="shStart">„${esc(l.name)}“ gemeinsam nutzen</button>
      <p class="design-label" style="margin-top:6px">Einladung bekommen?</p>
      <div class="row"><input id="shJoinTxt" type="url" placeholder="Einladungslink hier einfügen" style="flex:3 1 180px;border:2px solid var(--line);background:var(--bg);border-radius:var(--r);padding:11px 12px"><button class="btn tag" type="button" id="shJoin" style="flex:1 1 auto">Beitreten</button></div>
      <button class="btn ghost" type="button" id="shScan">QR-Code scannen</button>
      <details class="adv"><summary>So funktioniert es</summary>
        <p class="note">Die Änderungen laufen über einen kostenlosen, öffentlichen Vermittlungsdienst (ntfy.sh). Sie werden vorher auf dem Handy verschlüsselt – der Schlüssel steckt nur in eurem Einladungslink. Kein Konto, keine Anmeldung.</p>
        <div class="field" style="margin-top:8px"><label for="shSrv">Server (nur ändern, wenn du einen eigenen hast)</label><input id="shSrv" type="url" value="${esc(syncServer())}"></div>
      </details>
      <button class="btn ghost" type="button" data-close>Schließen</button>`);
    $("shStart").onclick = ()=>{
      const nm = $("shName").value.trim();
      if (!nm){ $("shName").focus(); toast("Bitte gib deinen Namen ein – so sehen die anderen, wer dabei ist."); return; }
      lsSet("myName", nm.slice(0, 30));
      const srv = ($("shSrv").value || "").trim().replace(/\/+$/, "");
      if (srv && srv !== syncServer()){ if (validServer(srv)) lsSet("syncServer", validServer(srv)); else { toast("Bitte eine https-Adresse angeben, z. B. https://ntfy.example.de"); return; } }
      l.share = {t:"ezl_" + rndB64(18), k:rndB64(32), s: syncServer() !== SYNC_DEFAULT ? syncServer() : undefined};
      saveLists(); syncStart(l.id); render(); openShare();
    };
    $("shJoin").onclick = ()=>{ if ($("shName").value.trim()) lsSet("myName", $("shName").value.trim().slice(0, 30)); const inv = parseInvite($("shJoinTxt").value); if (inv) openJoin(inv); else toast("Das ist kein gültiger Einladungslink."); };
    $("shScan").onclick = ()=>{ joinScan = true; openScanner(); };
    return;
  }
  const url = inviteUrl(l);
  const st = syncState(l.id);
  openSheet(`<h3>Gemeinsame Liste</h3>
    <p class="note sync-status" id="shStatus">${syncStatusHtml(st)}</p>
    <p class="design-label">Dabei</p>
    <div class="menu-card" id="shMembers">${membersHtml(st)}</div>
    <div class="field"><label for="shMyName">Dein Name</label><div class="row"><input id="shMyName" type="text" maxlength="30" value="${esc(myName())}" placeholder="z. B. Anna" style="flex:3 1 160px;border:2px solid var(--line);background:var(--bg);border-radius:var(--r);padding:11px 12px"><button class="btn ghost" type="button" id="shNameSave" style="flex:1 1 auto">Ändern</button></div></div>
    <p class="note" style="color:var(--fg)">Lade andere zu „<span translate="no">${esc(l.name)}</span>“ ein: QR-Code mit der Kamera scannen lassen oder den Link schicken.</p>
    <div class="qrbox" id="shQr" aria-label="QR-Code der Einladung"></div>
    <div class="row"><button class="btn" type="button" id="shSend">Einladung senden</button><button class="btn ghost" type="button" id="shCopy">Link kopieren</button></div>
    <p class="note">Tipp fürs iPhone: Ist die App auf dem Home-Bildschirm, dort unter Menü → „Gemeinsame Liste“ → „QR-Code scannen“ beitreten – ein Link öffnet sich sonst in Safari.</p>
    <p class="note">Wer den Link hat, kann die Liste lesen und ändern. Abhaken, Löschen und „Liste leeren“ gelten für alle.</p>
    <button class="btn ghost" type="button" id="shRekey">Neuen Link erzeugen (alte Einladungen ungültig)</button>
    <p class="note">Hilft, wenn der Link in falsche Hände geraten ist oder jemand nicht mehr dabei sein soll: Danach braucht jeder, der weiter mitmachen soll, den neuen Link.</p>
    <button class="btn danger" type="button" id="shLeave">Auf diesem Gerät nicht mehr teilen</button>
    <button class="btn ghost" type="button" data-close>Schließen</button>`);
  qrSvg(url).then(svg=>{ const b = $("shQr"); if (b) b.innerHTML = svg; }).catch(()=>{ const b = $("shQr"); if (b) b.innerHTML = `<p class="note">QR-Code braucht einmal Internet.</p>`; });
  $("shSend").onclick = async ()=>{
    const text = `Hier ist unsere gemeinsame Einkaufsliste „${l.name}“:`;
    if (navigator.share){ try{ await navigator.share({title:tr("Einkaufsliste"), text:tr(text), url}); return; }catch(e){ if (e && e.name === "AbortError") return; } }
    leaving = true; setTimeout(()=>{ leaving = false; }, 2000); location.href = "https://wa.me/?text=" + encodeURIComponent(tr(text) + " " + url);
  };
  $("shNameSave").onclick = ()=>{
    const nm = $("shMyName").value.trim(); if (!nm){ $("shMyName").focus(); return; }
    lsSet("myName", nm.slice(0, 30));
    for (const x of lists) if (x.share){ const m = smeta(x.id); m.lastHi = Date.now(); ssave(x.id, m); syncSend(x, {k:"hi", d:DEVICE}).catch(()=>{}); }
    syncStatusChanged(); toast("Name gespeichert.");
  };
  $("shCopy").onclick = async ()=>{ try{ await navigator.clipboard.writeText(url); toast("Link kopiert."); }catch(e){ prompt("Link kopieren:", url); } };
  let rekeyArmed = false;
  $("shRekey").onclick = ()=>{
    if (!rekeyArmed){ rekeyArmed = true; $("shRekey").textContent = "Wirklich? Alle anderen müssen neu beitreten"; return; }
    syncStop(l.id);
    l.share = {t:"ezl_" + rndB64(18), k:rndB64(32), s:l.share.s};          // neues Thema, neuer Schlüssel – der alte Link führt ins Leere
    saveLists();
    try{ localStorage.removeItem(LS + ".sync." + l.id); }catch(e){}
    for (const it of Object.values(state.items)) delete it.m;
    persistLocal();
    syncStart(l.id);
    openShare();
    toast("Neuer Link erstellt. Schick ihn allen, die weiter dabei sein sollen.");
  };
  let armed = false;
  $("shLeave").onclick = ()=>{
    if (!armed){ armed = true; $("shLeave").textContent = "Wirklich? Nochmal tippen"; return; }
    syncSend({id:l.id, share:Object.assign({}, l.share)}, {k:"bye", d:DEVICE}).catch(()=>{});   // Kopie: share wird gleich gelöscht
    syncStop(l.id); delete l.share; saveLists();
    try{ localStorage.removeItem(LS + ".sync." + l.id); }catch(e){}
    for (const it of Object.values(state.items)) delete it.m;
    persistLocal(); render(); closeSheet();
    toast("Die Liste ist jetzt nur noch auf diesem Gerät. Die anderen behalten ihre Liste.");
  };
}
let joinScan = false;

/* ---------- Impressum & Datenschutz ----------
   HIER DEINE ANGABEN EINTRAGEN. Leere Felder erscheinen in der App als „[bitte eintragen]“.
   Anschrift: eine „ladungsfähige“ Adresse, kein Postfach (siehe README). */
const LEGAL = {
  name:   "",          // z. B. "Max Mustermann" bzw. Name des Gewerbes + Inhaber
  street: "",          // z. B. "Musterstraße 1"
  city:   "",          // z. B. "12345 Musterstadt"
  email:  "",          // z. B. "kontakt@example.de"
  phone:  "",          // optional
  updated: "Oktober 2026"
};
const legalVal = k => LEGAL[k] ? `<span translate="no">${esc(LEGAL[k])}</span>` : `<span class="ph">[${({name:"Name", street:"Straße und Hausnummer", city:"PLZ und Ort", email:"E-Mail-Adresse"})[k] || k} bitte eintragen]</span>`;
function legalWho(){ return `${legalVal("name")}<br>${legalVal("street")}<br>${legalVal("city")}<br>E-Mail: ${LEGAL.email ? `<a href="mailto:${esc(LEGAL.email)}">${esc(LEGAL.email)}</a>` : legalVal("email")}${LEGAL.phone ? `<br>Telefon: ${esc(LEGAL.phone)}` : ""}`; }
function openImpressum(){
  openSheet(`<h3>Impressum</h3>
    ${EN ? EN.impressum(legalWho()) : ""}<div class="legal"${EN ? " hidden" : ""}>
      <p><b>Angaben gemäß § 5 DDG</b></p>
      <p>${legalWho()}</p>
      <p><b>Hinweis</b><br>Die Einkaufsliste ist kostenlos und werbefrei. Für Inhalte externer Links (z. B. Unterstützungs-Seiten) sind deren Betreiber verantwortlich.</p>
      <p><b>Schriften und Bibliotheken</b><br>Atkinson Hyperlegible und Barlow Condensed (SIL Open Font License), ZXing (Apache-Lizenz 2.0), QR-Code-Generator von Kazuhiko Arase (MIT-Lizenz). Produktdaten beim Scannen: Open Food Facts (Open Database License).</p>
    </div>
    <div class="row"><button class="btn ghost" type="button" id="lgBack">‹ Einstellungen</button><button class="btn ghost" type="button" data-close>Schließen</button></div>`);
  if (EN){ const g = document.querySelector(".sheet .legal[hidden]"); if (g) g.remove(); }
  $("lgBack").onclick = openSettings;
}
function openPrivacy(){
  openSheet(`<h3>Datenschutz</h3>
    ${EN ? EN.privacy(legalWho(), LEGAL.updated) : ""}<div class="legal"${EN ? " hidden" : ""}>
      <p><b>Kurz gesagt:</b> Kein Konto, keine Werbung, kein Tracking, keine Analyse. Deine Listen bleiben auf deinem Gerät. Daten gehen nur dann an andere Dienste, wenn du eine der unten genannten Funktionen selbst benutzt.</p>
      <p><b>1. Verantwortlich</b><br>${legalWho()}</p>
      <p><b>2. Speicherung auf deinem Gerät</b><br>Listen, Artikel, Gerichte, Vorlagen, Märkte, Reihenfolgen und Einstellungen werden ausschließlich im Speicher deines Browsers bzw. der App auf deinem Gerät abgelegt (localStorage). Sie werden nicht an mich übertragen. Löschen kannst du alles unter Einstellungen → „Alle Daten löschen“ oder indem du die Website-Daten bzw. die App löschst.</p>
      <p><b>3. Bereitstellung der App (Hosting)</b><br>Die App wird über GitHub Pages (GitHub Inc., USA) ausgeliefert. Beim Aufruf verarbeitet GitHub technisch notwendige Daten wie deine IP-Adresse, Datum und Uhrzeit sowie Browser-Informationen, um die Seite auszuliefern und die Sicherheit zu gewährleisten. Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO (berechtigtes Interesse an der Bereitstellung). GitHub ist nach dem EU-US Data Privacy Framework zertifiziert. Mehr: <a href="https://docs.github.com/de/site-policy/privacy-policies/github-general-privacy-statement" target="_blank" rel="noopener">Datenschutzerklärung von GitHub</a>.</p>
      <p><b>4. Barcode scannen</b><br>Das Kamerabild wird nur auf deinem Gerät ausgewertet. Wenn ein Barcode erkannt wird, sendet die App die Barcode-Nummer an Open Food Facts (gemeinnütziger Verein, Frankreich), um den Produktnamen abzufragen. Dabei wird deine IP-Adresse übertragen. Rechtsgrundlage: Art. 6 Abs. 1 lit. b DSGVO (von dir gewünschte Funktion). Mehr: <a href="https://world.openfoodfacts.org/privacy" target="_blank" rel="noopener">Datenschutz bei Open Food Facts</a>.</p>
      <p><b>5. Spracheingabe</b><br>Die Spracheingabe nutzt die Spracherkennung deines Browsers bzw. Betriebssystems. Je nach Gerät wird die Aufnahme dafür vom jeweiligen Anbieter verarbeitet, z. B. von Google (Chrome/Android) oder Apple (Safari/iOS). Das geschieht nur, solange du das Mikrofon antippst. Es gelten die Datenschutzbestimmungen des jeweiligen Anbieters.</p>
      <p><b>6. Gemeinsame Listen</b><br>Nur wenn du eine Liste teilst oder einer geteilten Liste beitrittst, werden Änderungen über den Dienst ntfy.sh übermittelt. Die Inhalte werden vorher auf deinem Gerät mit AES-256 verschlüsselt; der Schlüssel steckt nur im Einladungslink und wird nie an einen Server geschickt. ntfy.sh verarbeitet deine IP-Adresse, den Zeitpunkt und die verschlüsselten Nachrichten und speichert diese nur wenige Stunden. Rechtsgrundlage: Art. 6 Abs. 1 lit. b DSGVO. Mehr: <a href="https://ntfy.sh/docs/privacy/" target="_blank" rel="noopener">Datenschutz bei ntfy.sh</a>. Wer den Einladungslink hat, kann die Liste lesen und ändern.</p>
      <p><b>7. Teilen und Senden</b><br>Wenn du eine Liste sendest oder einlädst, öffnet die App das Teilen-Menü deines Geräts oder WhatsApp. Was dort mit den Daten passiert, regelt der jeweilige Dienst.</p>
      <p><b>8. Schriften</b><br>Die verwendeten Schriften sind in der App enthalten. Es wird keine Verbindung zu Google Fonts oder anderen Schrift-Anbietern aufgebaut.</p>
      <p><b>9. Deine Rechte</b><br>Du hast das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung, Datenübertragbarkeit und Widerspruch (Art. 15–21 DSGVO). Da ich keine personenbezogenen Daten von dir speichere, betrifft das vor allem die oben genannten Dienste. Du kannst dich außerdem bei einer Datenschutz-Aufsichtsbehörde beschweren.</p>
      <p class="note">Stand: ${esc(LEGAL.updated)}</p>
    </div>
    <div class="row"><button class="btn ghost" type="button" id="lgBack">‹ Einstellungen</button><button class="btn ghost" type="button" data-close>Schließen</button></div>`);
  if (EN){ const g = document.querySelector(".sheet .legal[hidden]"); if (g) g.remove(); }
  $("lgBack").onclick = openSettings;
}

/* ---------- App unterstützen ----------
   Hier deine Links eintragen. Einträge ohne Adresse werden nicht angezeigt.
   z. B. {name:"PayPal", url:"https://paypal.me/deinname"} oder {name:"Ko-fi", url:"https://ko-fi.com/deinname"} */
const SUPPORT_LINKS = [
  {name:"PayPal", url:""},
  {name:"Ko-fi", url:""},
  {name:"Patreon", url:""}
];
function openSupport(){
  const links = SUPPORT_LINKS.filter(l=>l.url && /^https:\/\//.test(l.url));
  openSheet(`<h3>App unterstützen</h3>
    <p class="note" style="color:var(--fg)">Die Einkaufsliste ist kostenlos, ohne Werbung und ohne Konto. Deine Daten bleiben auf deinem Gerät.</p>
    <p class="note">Wenn dir die App hilft, freue ich mich über eine kleine Unterstützung – ganz freiwillig. Alle Funktionen bleiben für alle frei.</p>
    ${links.length ? `<div class="support-links">${links.map(l=>`<a class="btn tag" href="${esc(l.url)}" target="_blank" rel="noopener" style="text-align:center;text-decoration:none"><span translate="no">${esc(l.name)}</span></a>`).join("")}</div>`
      : `<p class="note">Die Möglichkeit zur Unterstützung folgt bald. Danke, dass du schon mal nachschaust!</p>`}
    <p class="note">Genauso hilfreich: die App weiterempfehlen.</p>
    <button class="btn ghost" type="button" data-close>Schließen</button>`);
}

/* ---------- Tipps zur Bedienung (kurze Tour) ----------
   Zeigt Schritt für Schritt die wichtigsten Stellen und führt zwei Dinge vor (Eintragen, Abhaken).
   Die Beispiel-Artikel werden am Ende wieder entfernt, „Oft gekauft“ bleibt unverändert. */
const TOUR_STEPS = [
  {sel:".add", t:"<b>Eintragen</b>Tippe ein, was fehlt. Mehrere Sachen gehen in einem Rutsch – auch ohne Komma.", demo:"type"},
  {sel:"#list", t:"<b>Automatisch sortiert</b>Jeder Artikel landet von selbst bei Supermarkt, Drogerie oder Baumarkt – im Supermarkt in groben Bereichen, so wie du durch den Markt läufst."},
  {sel:"#list ul.items li .tick .box", t:"<b>Abhaken</b>Kästchen antippen oder nach rechts wischen – der Artikel wandert in den Wagen. Nach links wischen löscht ihn.", demo:"tick"},
  {sel:".cart", t:"<b>Dein Laufweg</b>Beim Abhaken merkt sich die App, in welcher Reihenfolge du durch den Laden gehst. Am Ende bietet sie an, diese Reihenfolge für deinen Markt zu übernehmen – so wird die Liste jedes Mal passender."},
  {sel:"#shopBtn", when:()=>shopCfg, demo:"shop", t:"<b>Einkaufsmodus</b>Im Laden oben auf den Wagen tippen: große Schrift, nur die offenen Artikel, das Display bleibt an. Beim Beenden fragt die App, ob sie deinen Weg übernehmen soll – auch wenn es mal etwas nicht gab."},
  {sel:"#list ul.items li .label", t:"<b>Menge und Notiz</b>Tippe auf den Namen, um einen Artikel zu ändern, z. B. Menge oder Notiz. Gedrückt halten verschiebt ihn in einen anderen Laden oder Bereich. Im Einkaufsmodus hakt dagegen jedes Tippen ab."},
  {sel:"#micBtn:not([hidden]), #scanBtn", all:true, t:"<b>Sprechen & Scannen</b>Mit dem Mikrofon diktierst du die Liste, daneben scannst du Barcodes."},
  {sel:"#storeChip:not([hidden]), #shopsChip:not([hidden])", t:"<b>Dein Markt</b>Optional: Leg fest, in welchen Supermarkt, welche Drogerie oder welchen Baumarkt du gehst – die Sortierung passt sich an."},
  {sel:"#modeTabs", t:"<b>To-dos</b>Hier oben wechselst du zu deinen To-do-Listen. Ein Termin geht gleich mit: „Reifen wechseln morgen“. Fällige Aufgaben zeigt die Zahl am Knopf."},
  {sel:"#listBtn", t:"<b>Mehrere Listen</b>Tippe auf den Titel, um Listen zu wechseln oder neue anzulegen."},
  {sel:"#menuBtn", t:"<b>Gemeinsam einkaufen</b>Teile eine Liste mit Familie oder Mitbewohnern: Menü → „Gemeinsame Liste“. Per Link oder QR-Code einladen – was einer einträgt oder abhakt, sehen alle sofort."},
  {sel:"#menuBtn", t:"<b>Menü</b>Liste per WhatsApp senden, Gerichte und Einstellungen. Diese Tipps findest du in den Einstellungen wieder."}
];
/* Einführung beim ersten Öffnen von „Reihenfolge im Markt“ (nur auf Wunsch) */
const ROUTE_STEPS = [
  {sel:"#routeList li:first-child", t:"<b>Bereiche im Markt</b>Jede Zeile ist ein Bereich. Oben ist der Eingang, unten die Kasse – genau so wird deine Liste sortiert."},
  {sel:"#routeList li:first-child .grip", t:"<b>Verschieben</b>Eine Zeile gedrückt halten und an die richtige Stelle ziehen. Am Griff ⠿ geht es sofort."},
  {sel:"#routeList li:nth-child(2) [data-mv]", all:true, t:"<b>Oder mit Pfeilen</b>↑ und ↓ schieben einen Bereich um eine Stelle."},
  {sel:"#rSave", t:"<b>Speichern</b>Jeder Markt hat seine eigene Reihenfolge. Sie gilt, bis du sie wieder änderst."},
  {sel:"#rNewField", t:"<b>Deine Filiale</b>Jede Filiale ist anders aufgebaut. Leg z. B. „Rewe Hauptstraße“ als eigenen Markt an und sortiere ihn passend."},
  {sel:"#routeList", t:"<b>Lernt beim Einkaufen mit</b>Hakst du im Laden ab, merkt sich die App deinen Weg. Danach erscheint hier „Reihenfolge aus deinen Häkchen übernehmen“."}
];
const wait = ms => new Promise(r=>setTimeout(r, ms));
let tourOn = false;
function startTour(steps, opt){
  steps = steps || TOUR_STEPS; opt = opt || {};
  const main = steps === TOUR_STEPS;
  steps = steps.filter(x=>!x.when || x.when());
  if (tourOn) return;
  if (main && isTodo()) switchMode("shop");           // die Tour zeigt die Einkaufsliste
  tourOn = true;
  const snapItems = JSON.stringify(state.items), snapFreq = JSON.stringify(state.freq);
  if (main) syncHold = true;                       // Beispiel-Artikel nicht an andere schicken
  const iconsBefore = showIcons; if (main){ showIcons = false; render(); }   // Beispiele ohne Symbole zeigen
  const root = document.createElement("div");
  root.className = "tour"; root.setAttribute("role", "dialog"); root.setAttribute("aria-modal", "true"); root.setAttribute("aria-label", "Tipps zur Bedienung");
  root.innerHTML = `<div class="tour-hole"></div><div class="tour-card"><p id="tourTxt"></p><div class="tour-foot"><span class="dots" id="tourDots"></span><button class="tour-skip" type="button" id="tourSkip">Beenden</button><button class="btn" type="button" id="tourNext">Weiter</button></div></div>`;
  document.body.appendChild(root);
  const hole = root.querySelector(".tour-hole"), card = root.querySelector(".tour-card");
  let ix = -1, busy = false;
  // Ziel-Rechteck; bei all:true alle sichtbaren Treffer zusammen (z. B. Mikrofon + Scanner)
  const target = (sel, all)=>{
    const els = [...document.querySelectorAll(sel)].filter(el=>el.offsetParent !== null);
    if (!els.length) return null;
    if (!all) return els[0];
    const rs = els.map(e=>e.getBoundingClientRect());
    const l = Math.min(...rs.map(r=>r.left)), t = Math.min(...rs.map(r=>r.top)), r2 = Math.max(...rs.map(r=>r.right)), b = Math.max(...rs.map(r=>r.bottom));
    return {getBoundingClientRect: ()=>({left:l, top:t, width:r2-l, height:b-t})};
  };
  const place = el=>{
    const head = document.querySelector("header"); if (head) head.classList.remove("away");
    $("addBar").classList.remove("away");
    if (!el){ hole.style.cssText = "top:50%;left:50%;width:0;height:0"; card.style.top = "30%"; card.style.bottom = "auto"; return; }
    let r = el.getBoundingClientRect();
    const vh = innerHeight, pad = 6;
    const h = Math.min(r.height, vh * 0.42);                    // lange Liste: nur den oberen Teil zeigen
    hole.style.top = (r.top - pad) + "px"; hole.style.left = (r.left - pad) + "px";
    hole.style.width = (r.width + pad*2) + "px"; hole.style.height = (h + pad*2) + "px";
    if (r.top + h/2 < vh * 0.55){ card.style.top = Math.max(16, Math.min(r.top + h + pad + 14, vh - 200)) + "px"; card.style.bottom = "auto"; }
    else { card.style.bottom = Math.max(16, Math.min(vh - r.top + pad + 14, vh - 200)) + "px"; card.style.top = "auto"; }
  };
  // Ziel sichtbar machen: im Fenster dorthin scrollen, in der Liste nur wenn nötig, Kopfzeile: nach oben
  const bringIntoView = el=>{
    if (!el || !el.closest){ return; }
    if (el.closest(".sheet")){ el.scrollIntoView({block: el.getBoundingClientRect().height > innerHeight * 0.35 ? "start" : "center"}); return; }
    if (el.closest("header")){ window.scrollTo(0, 0); return; }
    const r0 = el.getBoundingClientRect();
    if (r0.top < 80 || r0.top > innerHeight * 0.6) window.scrollTo(0, Math.max(0, scrollY + r0.top - innerHeight * 0.3));
  };
  const show = async ()=>{
    busy = true;
    const st = steps[ix];
    if (shopOn && st.demo !== "shop") await setShopMode(false, true);   // Vorführung des Einkaufsmodus beenden
    bringIntoView(target(st.sel, false));
    await wait(60);

    $("tourTxt").innerHTML = st.t;
    $("tourDots").textContent = `${ix + 1} von ${steps.length}`;
    $("tourNext").textContent = ix === steps.length - 1 ? (main ? "Los geht’s" : "Verstanden") : "Weiter";
    place(target(st.sel, st.all));
    if (st.demo === "type"){
      const inp = $("addInput"), txt = EN ? "2 milk 500 g mince bananas bread" : "2 Milch 500 g Hack Bananen Brot";
      await wait(500);
      for (let i = 1; i <= txt.length && tourOn; i++){ inp.value = txt.slice(0, i); await wait(45); }
      await wait(450);
      if (tourOn){ inp.value = ""; addFromText(txt); inp.blur(); }
    } else if (st.demo === "shop"){
      await wait(800);
      if (tourOn && !shopOn){ await setShopMode(true, true); await wait(80); place(target("#shopBtn, #shopBar, #list", true)); }
    } else if (st.demo === "tick"){
      await wait(900);
      const li = document.querySelector("#list ul.items li[data-id]");
      if (tourOn && li) toggleItem(li.dataset.id);
      await wait(350);
      const el2 = target(".cart") || target(st.sel); bringIntoView(el2); await wait(60); place(el2);
    }
    busy = false;
  };
  const end = ()=>{
    tourOn = false; root.remove();
    if (shopOn && main) setShopMode(false, true);
    window.removeEventListener("keydown", onKey, true);
    if (main){
      state.items = JSON.parse(snapItems); state.freq = JSON.parse(snapFreq);   // Beispiel-Artikel wieder weg
      showIcons = iconsBefore;
      persistLocal(); render();
      $("addInput").value = ""; showSugg();
      lsSet("tour", 1); syncHold = false;
      toast("Viel Spaß beim Einkaufen!");
    }
    if (opt.done) opt.done();
  };
  const next = ()=>{ if (busy) return; ix++; if (ix >= steps.length) end(); else show(); };
  $("tourNext").onclick = next;
  $("tourSkip").onclick = end;
  // Escape beendet nur die Tour, nicht das Fenster dahinter
  const onKey = e=>{ if (e.key === "Escape"){ e.stopImmediatePropagation(); e.preventDefault(); end(); } };
  window.addEventListener("keydown", onKey, true);
  addEventListener("resize", ()=>{ if (tourOn && ix >= 0) place(target(steps[ix].sel, steps[ix].all)); });
  next();
}
function maybeWelcome(){
  if (lsGet("tour", 0)) return;
  const hasData = Object.keys(state.items).length || lists.length > 1 || state.dishes.length || location.search.includes("shared");
  if (hasData){ lsSet("tour", 1); return; }                  // wer die App schon nutzt, wird nicht gefragt
  if ($("sheetRoot").innerHTML) return;                       // z. B. gerade geöffnete Datei aus WhatsApp – dann beim nächsten Start
  openSheet(`<div class="welcome-ico" aria-hidden="true">🛒</div>
    <h3>Willkommen!</h3>
    <p class="note" style="color:var(--fg)">Soll ich dir in einer halben Minute zeigen, wie die Einkaufsliste funktioniert?</p>
    <button class="btn" type="button" id="wcYes">Ja, zeig mal</button>
    <button class="btn ghost" type="button" id="wcNo">Nein, danke</button>`, ()=>lsSet("tour", 1));
  $("wcYes").onclick = ()=>{ closeSheet(); startTour(); };
  $("wcNo").onclick = ()=>{ closeSheet(); toast("Die Tipps findest du jederzeit in den Einstellungen."); };
}

/* ---------- Start ---------- */
render();
window.__syncReady = true;
syncAll();
if (location.hash.startsWith("#join=")) checkInviteHash(); else setTimeout(maybeWelcome, 400);
/* Schnellzugriffe vom App-Symbol (lange drücken): „Schnell eintragen“ und „Einkaufsmodus“ */
(function(){
  const q = new URLSearchParams(location.search);
  if (!q.has("add") && !q.has("shop")) return;
  try{ history.replaceState(null, "", location.pathname + location.hash); }catch(e){}
  lsSet("tour", 1);                                  // beim Schnellstart keine Willkommens-Frage
  if (q.has("shop")){ setShopMode(true); return; }
  window.scrollTo(0, 0);
  const inp = $("addInput"); inp.focus();
  toast("Was fehlt? Eintippen oder aufs Mikrofon tippen.");
})();

/* ---------- Web-App: Offline, Teilen-Ziel, Dateien öffnen ---------- */
/* ---------- Updates ----------
   Auf Nachfrage (Standard): neue Versionen warten, oben erscheint „Eine neue Version ist da“ mit „Aktualisieren“.
   Das gilt auch, wenn die App zwischendurch ganz geschlossen war.
   Automatisch: neue Versionen werden sofort geladen; die App lädt neu, sobald nichts offen ist. */
let updMode = lsGet("updates", "manual") === "auto" ? "auto" : "manual";
let swReg = null, appVersion = "", updateReady = false, reloadWanted = false, reloadPending = false;
const hadController = "serviceWorker" in navigator && !!navigator.serviceWorker.controller;

async function storeUpdateMode(){
  // Der Service Worker liest die Einstellung aus diesem Speicher (er hat keinen Zugriff auf localStorage)
  try{ await (await caches.open("einkaufsliste-settings")).put("update-mode", new Response(updMode)); }catch(e){}
}
const vnum = v=>String(v || "").replace(/^.*-v/, "");
/* Fragt den Service Worker: welche Version läuft (v) und welche ist schon geladen (latest)? */
function askVersion(worker){
  return new Promise(res=>{
    if (!worker){ res({v:"", latest:""}); return; }
    let over = false;
    const done = r=>{ if (over) return; over = true; navigator.serviceWorker.removeEventListener("message", on); res(r); };
    const on = e=>{ if (e.data && e.data.type === "version") done({v:vnum(e.data.version), latest:vnum(e.data.latest || e.data.version)}); };
    navigator.serviceWorker.addEventListener("message", on);
    try{ worker.postMessage({type:"version"}); }catch(e){ done({v:"", latest:""}); }
    setTimeout(()=>done({v:"", latest:""}), 1500);
  });
}
let heldBack = false;      // neue Version ist schon aktiv, wird aber (Auf Nachfrage) noch zurückgehalten
function showUpdateReady(){
  updateReady = true;
  if (updMode === "manual"){ if (!updLater()) $("updBar").hidden = false; }
  else applyUpdate();   // Automatisch, z. B. nach dem Umschalten: gleich übernehmen
}
function applyUpdate(){
  if (!swReg) return;
  if (swReg.waiting){ reloadWanted = true; swReg.waiting.postMessage({type:"skip-waiting"}); return; }
  const w = navigator.serviceWorker.controller || swReg.active;
  if (heldBack && w){
    const on = e=>{ if (e.data && e.data.type === "applied"){ navigator.serviceWorker.removeEventListener("message", on); reloadApp(); } };
    navigator.serviceWorker.addEventListener("message", on);
    w.postMessage({type:"apply"});
    setTimeout(()=>reloadApp(), 3000);           // falls keine Antwort kommt
  }
}
function safeToReload(){ return !$("sheetRoot").innerHTML && !$("addInput").value; }
async function setupUpdates(){
  if (!("serviceWorker" in navigator)) return;
  await storeUpdateMode();
  try{ swReg = await navigator.serviceWorker.register("sw.js"); }catch(e){ return; }
  const watch = w=>{ if (w) w.addEventListener("statechange", ()=>{ if (w.state === "installed" && navigator.serviceWorker.controller) showUpdateReady(); }); };
  swReg.addEventListener("updatefound", ()=>watch(swReg.installing));
  if (swReg.waiting && navigator.serviceWorker.controller) showUpdateReady();
  navigator.serviceWorker.addEventListener("controllerchange", ()=>{
    if (!hadController && !reloadWanted) return;          // allererster Start: nichts neu laden
    if (reloadWanted || safeToReload()) reloadApp();
    else reloadPending = true;                            // später, wenn die App im Hintergrund war
  });
  document.addEventListener("visibilitychange", ()=>{
    if (document.visibilityState === "visible"){
      if (reloadPending && safeToReload()) reloadApp();
      else if (swReg) swReg.update().catch(()=>{});      // beim Zurückkehren nach Updates schauen
    }
  });
  const info = await askVersion(navigator.serviceWorker.controller || swReg.active);
  appVersion = info.v;
  if (info.v && info.latest && info.v !== info.latest){ heldBack = true; showUpdateReady(); }
  swReg.update().catch(()=>{});
}
/* „Später“: Hinweis bis zum nächsten Start ausblenden. Aktualisieren geht weiterhin unter Einstellungen → Updates. */
function updLater(){ try{ return sessionStorage.getItem("updLater") === "1"; }catch(e){ return false; } }
$("updLater").addEventListener("click", ()=>{
  try{ sessionStorage.setItem("updLater", "1"); }catch(e){}
  $("updBar").hidden = true;
  toast("Okay, später. Aktualisieren kannst du jederzeit unter Einstellungen → Updates.");
});
$("updBtn").addEventListener("click", ()=>{ $("updBtn").disabled = true; $("updBtn").textContent = "Wird geladen …"; applyUpdate(); });
window.addEventListener("load", setupUpdates);

/* ---------- Listen verwalten ---------- */
function listCount(id){
  const it = id === listId ? state.items : getItems(id);
  return Object.values(it).filter(i=>!i.done).length;
}
function switchList(id){
  if (id === listId) return;
  persistLocal();
  listId = id;
  state.items = getItems(id);
  if (curList().store) { storeId = curList().store; lsSet("store", storeId); }
  lsSet(curList().todo ? "lastTodo" : "lastShop", id);
  saveLists(); render();
}
$("listBtn").addEventListener("click", ()=>openLists());
function openLists(editId){
  if (editId){
    const l = lists.find(x=>x.id===editId); if (!l) return openLists();
    let armed = false;
    let kind = kindOf(l);
    const isTd = kind === "todo";
    openSheet(`<h3>Liste bearbeiten</h3>
      <div class="field"><label for="lsName">Name</label><input id="lsName" type="text" value="${esc(l.name)}"></div>
      ${isTd ? "" : `<p class="design-label">Ansicht</p>
      ${KIND_SEG(kind).replace("KINDID", "leKind")}
      <p class="note">Die Artikel bleiben beim Umstellen erhalten und werden neu sortiert.</p>`}
      <button class="btn ghost" type="button" id="lsConv">${isTd ? "In Einkaufsliste umwandeln" : "In To-do-Liste umwandeln"}</button>
      <div class="row"><button class="btn" type="button" id="lsSave">Speichern</button>
        <button class="btn danger" type="button" id="lsDel" ${lists.length < 2 ? "disabled" : ""}>Liste löschen</button></div>
      ${lists.length < 2 ? `<p class="note">Die letzte Liste kann nicht gelöscht werden.</p>` : ""}
      <button class="btn ghost" type="button" id="lsBack">Zurück</button>`);
    if ($("leKind")) $("leKind").onclick = e=>{ const b = e.target.closest("[data-kind]"); if (!b) return; kind = b.dataset.kind; document.querySelectorAll("#leKind [data-kind]").forEach(x=>x.setAttribute("aria-pressed", x === b ? "true" : "false")); };
    // Einkaufsliste ↔ To-do-Liste (z. B. wenn eine geteilte To-do-Liste hier als Einkaufsliste gelandet ist)
    $("lsConv").onclick = ()=>{
      if (isTd){ delete l.todo; l.store = l.store || storeId; setKind(l, "grob"); }
      else { l.todo = true; l.view = "simple"; delete l.grob; delete l.simple; delete l.shops; delete l.store; }
      saveLists();
      if (l.id === listId){ lsSet(l.todo ? "lastTodo" : "lastShop", l.id); render(); }
      closeSheet();
      toast(l.todo ? `„${l.name}“ steht jetzt bei den To-dos.` : `„${l.name}“ ist jetzt eine Einkaufsliste.`);
    };
    $("lsSave").onclick = ()=>{
      const n = $("lsName").value.trim(); if (n) l.name = n;
      if (!isTd && kind !== kindOf(l)){
        setKind(l, kind);
        toast(kind === "grob" ? "Die Liste ist jetzt in Supermarkt, Drogerie und Baumarkt aufgeteilt." : kind === "multi" ? "Die Liste ist jetzt nach Läden aufgeteilt." : kind === "simple" ? "Die Liste ist jetzt eine einfache Liste." : "Die Liste ist jetzt nach Kategorien sortiert.");
      }
      saveLists(); render(); openLists();
    };
    $("lsBack").onclick = ()=>openLists();
    $("lsDel").onclick = ()=>{
      if (!armed){ armed = true; $("lsDel").textContent = `Wirklich löschen? (${listCount(l.id)} offene Artikel)`; return; }
      lists = lists.filter(x=>x.id !== l.id);
      try{ localStorage.removeItem(LS + "." + itemsKey(l.id)); localStorage.removeItem(LS + ".sync." + l.id); }catch(e){}
      syncStop(l.id);
      if (listId === l.id){ listId = lists[0].id; state.items = getItems(listId); if (curList().store) storeId = curList().store; }
      saveLists(); render(); openLists(); toast(`Liste „${l.name}“ gelöscht.`);
    };
    return;
  }
  const storeName = id=>{ const st = storeList().find(x=>x.id===id); return st ? st.name : ""; };
  const tdMode = !!curList().todo, mine = lists.filter(l=>!!l.todo === tdMode);
  const sub = l=>{ const k = kindOf(l); return k === "todo" ? `${listCount(l.id)} offen${todoDueCount(l.id) ? ` · ${todoDueCount(l.id)} fällig` : ""}` : `${listCount(l.id)} offen · ${k === "simple" ? "einfache Liste" : k === "grob" ? "Supermarkt · Drogerie · Baumarkt" : k === "multi" ? esc(shortShops(l)) : esc(storeName(l.store) || "")}`; };
  openSheet(`<h3>${tdMode ? "To-do-Listen" : "Einkaufslisten"}</h3>
    <p class="note">${tdMode ? "Jede To-do-Liste hat eigene Aufgaben, z. B. Haushalt, Garten, Arbeit. Antippen wechselt die Liste." : "Jede Liste hat eigene Artikel. Antippen wechselt die Liste."}</p>
    <div class="menu-card">${mine.map(l=>`<div class="lrow">
      <button class="menu-row" type="button" data-switch="${esc(l.id)}">${ico(tdMode ? "check" : "lists")}<span class="mt"><b><span translate="no">${esc(l.name)}</span></b><small>${sub(l)}</small></span>${l.id === listId ? '<em class="pill new">Aktiv</em>' : ""}</button>
      <button class="fqdel" type="button" data-ledit="${esc(l.id)}" aria-label="${esc(l.name)} bearbeiten">⋯</button></div>`).join("")}</div>
    <div class="field"><label for="lsNew">${tdMode ? "Neue To-do-Liste" : "Neue Liste"}</label>
      <input id="lsNew" type="text" placeholder="${tdMode ? "z. B. Haushalt, Garten, Arbeit" : "z. B. Wocheneinkauf, Party"}"></div>
    ${tdMode ? "" : KIND_SEG("grob").replace("KINDID", "lsKind")}
    <button class="btn tag" type="button" id="lsAdd">Liste anlegen</button>
    <button class="btn ghost" type="button" data-close>Schließen</button>`);
  document.querySelector(".sheet").addEventListener("click", e=>{
    const sw = e.target.closest("[data-switch]"); const ed = e.target.closest("[data-ledit]");
    if (sw){ switchList(sw.dataset.switch); closeSheet(); toast(`Liste: ${curList().name}`); }
    else if (ed) openLists(ed.dataset.ledit);
  });
  const add = ()=>{
    const n = $("lsNew").value.trim(); if (!n){ $("lsNew").focus(); return; }
    const id = "l" + newId();
    if (tdMode){ lists.push({id, name:n, view:"simple", todo:true}); saveLists(); switchList(id); closeSheet(); toast(`To-do-Liste „${n}“ angelegt.`); return; }
    const kind = document.querySelector('#lsKind [aria-pressed="true"]').dataset.kind;
    const nl = {id, name:n, store:storeId}; setKind(nl, kind);
    lists.push(nl);
    saveLists(); switchList(id);
    closeSheet(); toast(kind === "multi" ? `Liste „${n}“ angelegt. Die Läden ergeben sich aus den Artikeln.` : `Liste „${n}“ angelegt.`);
  };
  $("lsAdd").onclick = add;
  if ($("lsKind")) $("lsKind").onclick = e=>{ const b = e.target.closest("[data-kind]"); if (!b) return; document.querySelectorAll("#lsKind [data-kind]").forEach(x=>x.setAttribute("aria-pressed", x === b ? "true" : "false")); };
  $("lsNew").addEventListener("keydown", e=>{ if (e.key === "Enter"){ e.preventDefault(); add(); } });
}

function viewText(l){ l = l || curList(); const k = kindOf(l); return k === "todo" ? "To-do-Liste" : k === "grob" ? "Bereiche: Supermarkt · Drogerie · Baumarkt" : k === "simple" ? "Einfache Liste" : k === "multi" ? "Nach Läden: " + shortShops(l) : "Mit Kategorien · " + (storeById(l.store) || currentStore()).name; }
const KIND_SEG = k=>`<div class="seg four" id="KINDID">
        <button type="button" data-kind="grob" aria-pressed="${k === "grob"}"><b>Bereiche</b><small>Supermarkt · Drogerie · Baumarkt</small></button>
        <button type="button" data-kind="simple" aria-pressed="${k === "simple"}"><b>Einfach</b><small>untereinander</small></button>
        <button type="button" data-kind="cat" aria-pressed="${k === "cat"}"><b>Kategorien</b><small>fein, ein Markt</small></button>
        <button type="button" data-kind="multi" aria-pressed="${k === "multi"}"><b>Nach Läden</b><small>fein, mehrere Märkte</small></button>
      </div>`;
function openView(){
  const l = curList(), v = kindOf(l);
  if (v === "todo"){ toast("To-do-Listen haben keine Ansicht zum Umstellen."); return; }
  const opt = (id, t, d)=>`<button type="button" class="menu-row" data-view="${id}" role="radio" aria-checked="${v === id}">${ico(id === "simple" ? "plain" : id === "multi" ? "shops" : "lists")}<span class="mt"><b>${t}</b><small>${d}</small></span><span class="radio" aria-hidden="true"></span></button>`;
  openSheet(`<h3>Ansicht: <span translate="no">${esc(l.name)}</span></h3>
    <div class="menu-card">
      ${opt("grob", "Bereiche (Standard)", "Immer aufgeteilt in Supermarkt, Drogerie und Baumarkt. Im Supermarkt nur wenige grobe Bereiche – die genaue Reihenfolge lernt die App über die einzelnen Artikel.")}
      ${opt("simple", "Einfache Liste", "Ohne Kategorien und Markt – alles untereinander")}
    </div>
    <p class="menu-title" style="margin-top:14px">Feiner unterteilt</p>
    <div class="menu-card">
      ${opt("cat", "Mit Kategorien", "Ein Markt, sortiert nach dessen Reihenfolge")}
      ${opt("multi", "Nach Läden", "Eine Liste für mehrere Läden – Eier landen beim Supermarkt, ein Hammer beim Baumarkt. Ganz automatisch.")}
    </div>
    ${v === "multi" || v === "grob" ? `<button class="btn ghost" type="button" id="vShops">${v === "grob" ? "Bestimmte Märkte festlegen (optional)" : "Läden festlegen (optional)"}</button>` : ""}
    <p class="note">Die Kategorien werden immer im Hintergrund erkannt. Beim Umschalten ist alles sofort richtig sortiert.</p>
    <button class="btn" type="button" data-close>Fertig</button>`);
  document.querySelector(".sheet").addEventListener("click", e=>{
    if (e.target.closest("#vShops")){ openShops(); return; }
    const b = e.target.closest("[data-view]"); if (!b) return;
    setKind(l, b.dataset.view);
    saveLists(); render(); openView();
  });
}
function openShops(){
  const l = curList();
  l.shops = (l.shops || []).filter(id=>storeById(id));
  const draw = ()=>{
    const shops = chosenShops(l);
    const used = new Set(l.shops);
    const autos = usedShops(l).filter(s=>s.auto);
    openSheet(`<h3>Läden dieser Liste</h3>
      <p class="note">Jeder Artikel landet automatisch beim passenden Laden: Eier beim Supermarkt, ein Hammer beim Baumarkt. Wenn du weißt, wohin du gehst, leg den Laden fest (z. B. Rewe statt „Supermarkt“) – dann gilt dessen Reihenfolge, und Drogerie-Artikel gehen z. B. zu dm statt in den Supermarkt.</p>
      ${shops.length ? `<p class="design-label">Festgelegt</p>
      <div class="menu-card" id="shList">${shops.map((x,ix)=>`<div class="shoprow"><span class="nm"><b><span translate="no">${esc(x.name)}</span></b><br><small>${esc(TYPES[x.type])}</small></span>
        <button type="button" data-up="${ix}" aria-label="${esc(x.name)} nach oben" ${ix===0?"disabled":""}>↑</button>
        <button type="button" data-dn="${ix}" aria-label="${esc(x.name)} nach unten" ${ix===shops.length-1?"disabled":""}>↓</button>
        <button type="button" data-rm="${ix}" aria-label="${esc(x.name)} entfernen">✕</button></div>`).join("")}</div>` : ""}
      ${autos.length ? `<p class="design-label">Automatisch erkannt</p>
      <div class="menu-card" id="shAuto">${autos.map(x=>`<div class="shoprow"><span class="nm"><b><span translate="no">${esc(x.name)}</span></b><br><small>allgemeine Reihenfolge</small></span><button type="button" class="pickbtn" data-fix="${x.type}">Laden wählen</button></div>`).join("")}</div>` : ""}
      <button class="btn tag" type="button" id="shAddBtn">+ Laden festlegen</button>
      <button class="btn" type="button" data-close>Fertig</button>`);
    if ($("shList")) $("shList").onclick = e=>{
      const up = e.target.closest("[data-up]"), dn = e.target.closest("[data-dn]"), rm = e.target.closest("[data-rm]");
      if (up){ const i = +up.dataset.up; [l.shops[i-1], l.shops[i]] = [l.shops[i], l.shops[i-1]]; }
      else if (dn){ const i = +dn.dataset.dn; [l.shops[i+1], l.shops[i]] = [l.shops[i], l.shops[i+1]]; }
      else if (rm){ l.shops.splice(+rm.dataset.rm, 1); }
      else return;
      saveLists(); render(); draw();
    };
    const pick = type=>openStorePicker({title: type ? `${TYPE_ONE[type]} festlegen` : "Laden festlegen", exclude:[...used], current:null, type,
      onPick: id=>{ l.shops.push(id); noteRecent(id); saveLists(); render(); draw(); toast(`${storeById(id).name} festgelegt.`); }});
    if ($("shAuto")) $("shAuto").onclick = e=>{ const b = e.target.closest("[data-fix]"); if (b) pick(b.dataset.fix); };
    $("shAddBtn").onclick = ()=>pick(null);
  };
  saveLists(); render(); draw();
}
$("shopsChip").addEventListener("click", ()=>openShops());
$("syncBar").addEventListener("click", ()=>openShare());

/* ---------- Gerichte ----------
   Ein Gericht = Name, Portionen, Zutaten. Beim Hinzufügen lässt sich die Portionenzahl ändern
   (Mengen werden umgerechnet) und alles abwählen, was zu Hause schon da ist. */
state.dishes = cleanDishes(lsGet("dishes", []));
function saveDishes(){ lsSet("dishes", state.dishes); }
function scaleQty(qty, f){
  if (!qty || f === 1) return qty || "";
  const q = splitQty(qty);
  const up = n=>fmtNum(Math.ceil(n - 1e-9));
  const sc = n=>fmtNum(Math.round(n * 100) / 100);
  if (q.count && q.amount) return formatQty(up(toNum(q.count) * f), q.amount, q.unit);           // 2 × 500 g
  if (q.amount && q.unit) return formatQty("", MEASURE.has(q.unit.toLowerCase()) ? sc(toNum(q.amount) * f) : up(toNum(q.amount) * f), q.unit);
  if (q.count) return up(toNum(q.count) * f);
  if (q.amount) return sc(toNum(q.amount) * f);
  return qty;
}
function dishText(d){ return d.items.map(i=>`${i.qty ? i.qty + " " : ""}${i.name}${i.note ? " (" + i.note + ")" : ""}`).join("\n"); }
/* Vorlagen = Stamm-Einkäufe (z. B. „Wocheneinkauf“): wie Gerichte, nur ohne Portionen. Gespeichert mit tpl:true. */
let dishTab = "tpl";
function openDishes(tab){
  if (tab) dishTab = tab;
  const tpl = dishTab === "tpl";
  const mine = state.dishes.filter(d=>!!d.tpl === tpl);
  openSheet(`<h3>Vorlagen & Gerichte</h3>
    <div class="seg two" id="dTabs">
      <button type="button" data-tab="tpl" aria-pressed="${tpl}">Vorlagen</button>
      <button type="button" data-tab="dish" aria-pressed="${!tpl}">Gerichte</button>
    </div>
    <p class="note">${tpl ? "Für Stamm-Einkäufe wie „Wocheneinkauf“ oder „Grillabend“: einmal anlegen, dann mit einem Tipp auf die Liste." : "Lege ein Gericht einmal mit allen Zutaten an. Danach kommen die Zutaten mit einem Tipp auf die Liste, passend zur Portionenzahl."}</p>
    ${mine.length ? `<div class="menu-card">${mine.map(d=>`<div class="lrow">
      <button class="menu-row" type="button" data-dish="${esc(d.id)}">${ico(tpl ? "tpl" : "dish")}<span class="mt"><b><span translate="no">${esc(d.name)}</span></b><small>${d.items.length} ${tpl ? (d.items.length === 1 ? "Artikel" : "Artikel") : "Zutaten · für " + (d.servings || 2) + " Portionen"}</small></span><span class="chev" aria-hidden="true">›</span></button>
      <button class="fqdel" type="button" data-dedit="${esc(d.id)}" aria-label="${esc(d.name)} bearbeiten">⋯</button></div>`).join("")}</div>`
    : tpl ? `<div class="empty"><strong>Noch keine Vorlagen</strong>Zum Beispiel „Wocheneinkauf“ mit Milch, Brot, Eiern und Obst. Tipp: Eine fertige Liste kannst du direkt als Vorlage übernehmen.</div>`
          : `<div class="empty"><strong>Noch keine Gerichte</strong>Zum Beispiel „Spaghetti Bolognese“ mit Hack, Spaghetti, Passata und Zwiebeln.</div>`}
    <button class="btn" type="button" id="dNew">${tpl ? "Neue Vorlage" : "Neues Gericht"}</button>
    ${tpl && Object.keys(state.items).length ? `<button class="btn ghost" type="button" id="dFromCur">Aktuelle Liste als Vorlage speichern</button>` : ""}
    <button class="btn ghost" type="button" data-close>Schließen</button>`);
  document.querySelector(".sheet").addEventListener("click", e=>{
    const tb = e.target.closest("[data-tab]"); if (tb){ openDishes(tb.dataset.tab); return; }
    const a = e.target.closest("[data-dish]"); const ed = e.target.closest("[data-dedit]");
    if (a) openDishAdd(a.dataset.dish); else if (ed) openDishEdit(ed.dataset.dedit);
  });
  $("dNew").onclick = ()=>openDishEdit(null);
  if ($("dFromCur")) $("dFromCur").onclick = ()=>{
    const all = Object.values(state.items).sort((a,b)=>(a.t||0)-(b.t||0));
    openDishEdit(null);
    $("dName").value = /^(Einkaufsliste|Shopping list)$/.test(curList().name) ? "" : curList().name;
    $("dItems").value = all.map(i=>`${i.qty ? i.qty + " " : ""}${i.name}${i.note ? " (" + i.note + ")" : ""}`).join("\n");
    $("dItems").dispatchEvent(new Event("input"));
    $("dName").focus();
  };
}
function openDishEdit(id){
  const d = id ? state.dishes.find(x=>x.id===id) : null;
  const tpl = d ? !!d.tpl : dishTab === "tpl";
  let armed = false;
  openSheet(`<h3>${tpl ? (d ? "Vorlage bearbeiten" : "Neue Vorlage") : (d ? "Gericht bearbeiten" : "Neues Gericht")}</h3>
    <div class="field"><label for="dName">Name</label><input id="dName" type="text" value="${d ? esc(d.name) : ""}" placeholder="${tpl ? "z. B. Wocheneinkauf" : "z. B. Spaghetti Bolognese"}"></div>
    <div class="field"${tpl ? " hidden" : ""}><label for="dServ">Für wie viele Portionen?</label><input id="dServ" type="text" inputmode="numeric" value="${d ? d.servings || 2 : 2}"></div>
    <div class="field"><label for="dItems">${tpl ? "Artikel" : "Zutaten"}</label>
      <textarea id="dItems" class="ta" placeholder="${tpl ? "Ein Artikel pro Zeile, z. B.&#10;2 l Milch&#10;Brot&#10;10 Eier&#10;Bananen&#10;Kaffee" : "Eine Zutat pro Zeile, z. B.&#10;500 g Hackfleisch&#10;500 g Spaghetti&#10;1 Dose Passata&#10;2 Zwiebeln&#10;Parmesan"}">${d ? esc(dishText(d)) : ""}</textarea></div>
    <p class="note" id="dPrev"></p>
    <button class="btn ghost" type="button" id="dFromList">Offene Artikel der Liste übernehmen</button>
    <div class="row"><button class="btn" type="button" id="dSave">Speichern</button>${d ? `<button class="btn danger" type="button" id="dDel">Löschen</button>` : ""}</div>
    <button class="btn ghost" type="button" id="dBack">Zurück</button>`);
  const preview = ()=>{ const n = parseImport($("dItems").value).length; $("dPrev").textContent = tpl ? (n ? `${n} Artikel erkannt.` : "Mengen wie „2 l Milch“ werden mit übernommen.") : (n ? `${n} Zutaten erkannt. Zutatenlisten von Rezeptseiten kannst du direkt einfügen.` : "Zutatenlisten von Rezeptseiten kannst du direkt einfügen."); };
  $("dItems").addEventListener("input", preview); preview();
  $("dFromList").onclick = ()=>{
    const open = Object.values(state.items).filter(i=>!i.done).sort((a,b)=>(a.t||0)-(b.t||0));
    if (!open.length){ toast("Auf der Liste ist gerade nichts offen."); return; }
    const t = $("dItems").value.trim();
    $("dItems").value = (t ? t + "\n" : "") + open.map(i=>`${i.qty ? i.qty + " " : ""}${i.name}${i.note ? " (" + i.note + ")" : ""}`).join("\n");
    preview();
  };
  $("dBack").onclick = ()=>openDishes();
  $("dSave").onclick = ()=>{
    const name = $("dName").value.trim();
    const items = parseImport($("dItems").value).map(i=>{ const o = {name:i.name, qty:i.qty || "", cat:i.cat}; if (i.note) o.note = i.note; return o; });
    if (!name){ $("dName").focus(); return; }
    if (!items.length){ $("dItems").focus(); toast(tpl ? "Bitte mindestens einen Artikel eintragen." : "Bitte mindestens eine Zutat eintragen."); return; }
    const servings = Math.max(1, Math.round(toNum($("dServ").value) || 2));
    if (d) Object.assign(d, {name, servings, items}); else { const o = {id:"d" + newId(), name, servings, items}; if (tpl) o.tpl = true; state.dishes.push(o); }
    saveDishes(); openDishes(tpl ? "tpl" : "dish"); toast(`„${name}“ gespeichert.`);
  };
  if ($("dDel")) $("dDel").onclick = ()=>{
    if (!armed){ armed = true; $("dDel").textContent = "Wirklich löschen?"; return; }
    state.dishes = state.dishes.filter(x=>x.id !== d.id); saveDishes(); openDishes(tpl ? "tpl" : "dish"); toast(`„${d.name}“ gelöscht.`);
  };
}
function openDishAdd(id){
  const d = state.dishes.find(x=>x.id===id); if (!d) return;
  const tpl = !!d.tpl;
  const base = tpl ? 1 : (d.servings || 2); let serv = base;
  const on = d.items.map(()=>true);
  const draw = ()=>{
    const f = serv / base;
    const openByName = {};
    for (const v of Object.values(state.items)) if (!v.done) openByName[v.name.toLowerCase()] = v;
    $("dList").innerHTML = d.items.map((it,ix)=>{
      const q = scaleQty(it.qty, f); const ex = openByName[it.name.toLowerCase()];
      return `<li class="mrow"><label class="mcheck"><input type="checkbox" data-dix="${ix}" ${on[ix] ? "checked" : ""}>
        <span><span class="mname">${q ? `<b>${esc(q)}</b> ` : ""}<span translate="no">${esc(it.name)}</span>${it.note ? ` <i>(${esc(it.note)})</i>` : ""}</span>${ex ? `<small>Steht schon drauf · ${esc(ex.qty || "1")} → <b>${esc(mergeQty(ex.qty, q) || "1")}</b></small>` : ""}</span></label></li>`;
    }).join("");
    $("dServN").textContent = serv;
    const n = on.filter(Boolean).length;
    $("dGo").disabled = !n;
    $("dGo").textContent = n ? `${n} ${tpl ? "Artikel" : (n === 1 ? "Zutat" : "Zutaten")} auf die Liste` : "Nichts ausgewählt";
  };
  openSheet(`<h3><span translate="no">${esc(d.name)}</span></h3>
    <div class="servrow"${tpl ? " hidden" : ""}><span>Portionen</span>
      <div class="stepper"><button type="button" id="dMinus" aria-label="Weniger Portionen">−</button><b id="dServN">${serv}</b><button type="button" id="dPlus" aria-label="Mehr Portionen">+</button></div></div>
    <p class="note">${tpl ? "Was du gerade nicht brauchst, einfach abwählen." : "Was du zu Hause hast, einfach abwählen. Mengen werden auf die Portionen umgerechnet."}</p>
    <div class="imprev"><ul id="dList"></ul></div>
    ${lists.length > 1 ? `<div class="field"><label for="dTarget">In welche Liste?</label><select id="dTarget">${lists.map(l=>`<option value="${esc(l.id)}"${l.id === listId ? " selected" : ""}><span translate="no">${esc(l.name)}</span></option>`).join("")}</select></div>` : ""}
    <button class="btn" type="button" id="dGo"></button>
    <button class="btn ghost" type="button" id="dBack2">Zurück</button>`);
  $("dList").addEventListener("change", e=>{ const cb = e.target.closest("[data-dix]"); if (cb){ on[+cb.dataset.dix] = cb.checked; draw(); } });
  $("dMinus").onclick = ()=>{ if (serv > 1){ serv--; draw(); } };
  $("dPlus").onclick = ()=>{ if (serv < 40){ serv++; draw(); } };
  $("dBack2").onclick = ()=>openDishes(tpl ? "tpl" : "dish");
  $("dGo").onclick = ()=>{
    const f = serv / base;
    const sel = d.items.filter((_,ix)=>on[ix]).map(it=>({name:it.name, qty:tpl ? it.qty : scaleQty(it.qty, f), note:it.note, cat:it.cat}));
    const target = $("dTarget") ? $("dTarget").value : listId, back = listId;
    if (target !== back) switchList(target);            // kurz in die Ziel-Liste wechseln …
    const before = Object.keys(state.items).length;
    const msgs = addEntries(sel);
    const added = Object.keys(state.items).length - before;
    const tName = curList().name;
    if (target !== back) switchList(back);              // … und zurück
    closeSheet();
    toast(`${d.name}${target !== back ? " → " + tName : ""}: ${[added ? `${added} neu` : "", msgs.length ? `${msgs.length} erhöht` : ""].filter(Boolean).join(", ")}.`);
  };
  draw();
}

/* ---------- Sicherung ----------
   Alle Daten dieser App (Listen, Märkte, Reihenfolgen, Gerichte, Oft gekauft, Barcodes, Design)
   als eine Datei speichern und auf diesem oder einem neuen Handy wiederherstellen. */
const BACKUP_APP = "einkaufsliste-backup";
function backupData(){
  const data = {};
  for (let i = 0; i < localStorage.length; i++){
    const k = localStorage.key(i);
    if (k && k.startsWith(LS + ".") && !k.endsWith(".lastbackup")) data[k.slice(LS.length + 1)] = localStorage.getItem(k);
  }
  return data;
}
function backupSummary(data){
  const get = k=>{ try{ return JSON.parse(data[k] || "null"); }catch(e){ return null; } };
  const ls = get("lists") || [{id:"main"}];
  let items = 0; for (const l of ls) items += Object.keys(get(l.id === "main" ? "items" : "items." + l.id) || {}).length;
  const st = Object.values(get("stores") || {}).filter(x=>x && x.custom).length;
  return `${ls.length} ${ls.length === 1 ? "Liste" : "Listen"} mit ${items} Artikeln · ${(get("dishes") || []).length} Gerichte · ${st} eigene Märkte · ${Object.keys(get("freq") || {}).length} gemerkte Artikel`;
}
function openBackup(restoreObj){
  const lb = lsGet("lastbackup", 0);
  openSheet(`<h3>Sicherung</h3>
    <p class="note">Deine Daten liegen nur auf diesem Handy. Mit einer Sicherung gehen sie nicht verloren, wenn Browserdaten gelöscht werden oder du ein neues Handy bekommst.</p>
    <div class="howto-box"><p class="design-label">Enthalten</p><p class="note" style="color:var(--fg)">${esc(backupSummary(backupData()))}, dazu Reihenfolgen und Design.</p></div>
    <button class="btn" type="button" id="bkSave">Sicherung speichern</button>
    <p class="note">${lb ? "Letzte Sicherung: " + new Date(lb).toLocaleDateString(LOCALE, {day:"numeric", month:"long", year:"numeric"}) : "Noch keine Sicherung gemacht."} Leg die Datei z. B. in Google Drive, iCloud oder schick sie dir selbst per WhatsApp.</p>
    <p class="design-label" style="margin-top:6px">Wiederherstellen</p>
    <label class="btn ghost filebtn" for="bkFile">Sicherungsdatei auswählen</label>
    <input id="bkFile" type="file" accept=".json,application/json" class="visually-hidden">
    <div id="bkRestore"></div>
    <button class="btn ghost" type="button" data-close>Schließen</button>`);
  $("bkSave").onclick = ()=>saveBackup();
  $("bkFile").addEventListener("change", e=>{
    const f = e.target.files && e.target.files[0]; if (!f) return;
    if (f.size > 8 * 1024 * 1024){ showRestore(null, f.name); return; }
    const rd = new FileReader();
    rd.onload = ()=>{ let obj = null; try{ obj = JSON.parse(String(rd.result)); }catch(_){} showRestore(obj, f.name); };
    rd.readAsText(f);
  });
  if (restoreObj) showRestore(restoreObj.obj, restoreObj.name);
}
function saveBackup(after){
  const d = new Date(); const pd = n=>String(n).padStart(2,"0");
  const name = `Einkaufsliste-Sicherung-${d.getFullYear()}-${pd(d.getMonth()+1)}-${pd(d.getDate())}.json`;
  const body = JSON.stringify({app:BACKUP_APP, version:1, created:d.toISOString(), data:backupData()}, null, 1);
  const done = ()=>{ lsSet("lastbackup", Date.now()); if (after) after(); else { closeSheet(); toast("Sicherung gespeichert."); } };
  let file = null;
  try{ file = new File([body], name, {type:"application/json"}); }catch(e){}
  if (file && navigator.canShare && navigator.canShare({files:[file]})){
    navigator.share({files:[file], title:"Einkaufsliste-Sicherung"}).then(done).catch(e=>{ if (!(e && e.name === "AbortError")) download(); });
    return;
  }
  download();
  function download(){
    const url = URL.createObjectURL(new Blob([body], {type:"application/json"}));
    const a = document.createElement("a"); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(url), 4000);
    done();
  }
}
function showRestore(obj, fname){
  const box = $("bkRestore"); if (!box) return;
  if (!obj || obj.app !== BACKUP_APP || !obj.data || typeof obj.data !== "object"){
    box.innerHTML = `<p class="note">„${esc(fname || "Datei")}“ ist keine Sicherung dieser App.</p>`; return;
  }
  let armed = false;
  box.innerHTML = `<div class="howto-box"><p class="design-label">Sicherung vom ${esc(new Date(obj.created).toLocaleDateString(LOCALE, {day:"numeric", month:"long", year:"numeric"}))}</p>
    <p class="note" style="color:var(--fg)">${esc(backupSummary(obj.data))}</p>
    <p class="note">Das ersetzt alle Daten auf diesem Handy durch die Sicherung.</p>
    <button class="btn danger" type="button" id="bkGo">Wiederherstellen</button></div>`;
  $("bkGo").onclick = ()=>{
    if (!armed){ armed = true; $("bkGo").textContent = "Wirklich alles ersetzen?"; return; }
    try{
      const keys = []; for (let i = 0; i < localStorage.length; i++){ const k = localStorage.key(i); if (k && k.startsWith(LS + ".")) keys.push(k); }
      keys.forEach(k=>localStorage.removeItem(k));
      for (const [k,v] of Object.entries(obj.data)) if (typeof v === "string" && /^[\w.\-]+$/.test(k)) localStorage.setItem(LS + "." + k, v);
      localStorage.setItem(LS + ".lastbackup", JSON.stringify(Date.parse(obj.created) || Date.now()));
    }catch(e){ toast("Wiederherstellen hat nicht geklappt: zu wenig Speicher?"); return; }
    reloadApp();
  };
}

function openFreq(){
  const draw = ()=>{
    const list = freqTop();
    openSheet(`<h3>Oft gekauft</h3>
      <div class="menu-card">
        <button class="menu-row" type="button" id="fqShow" role="switch" aria-checked="${freqCfg.show ? "true" : "false"}">
          ${ico("star")}<span class="mt"><b>Vorschläge anzeigen</b><small>Antippen setzt den Artikel auf die Liste</small></span><span class="switch" aria-hidden="true"></span>
        </button>
      </div>
      <p class="design-label">Wie viele</p>
      <div class="seg" id="fqMax">${[6,12,20].map(n=>`<button type="button" data-max="${n}" aria-pressed="${freqCfg.max===n ? "true" : "false"}">${n}</button>`).join("")}</div>
      <p class="design-label">Gemerkte Artikel</p>
      ${list.length ? `<ul class="fqlist" id="fqList">${list.map(([k,v])=>`<li><span class="fqname">${esc(v.name||k)}</span><span class="fqn">${v.n}×</span><button type="button" class="fqdel" data-del="${esc(k)}" aria-label="${esc(v.name||k)} entfernen">✕</button></li>`).join("")}</ul>
        <button class="btn danger" type="button" id="fqReset">Alle zurücksetzen</button>`
      : `<p class="note">Noch nichts gemerkt. Was du öfter einträgst, erscheint hier.</p>`}
      <p class="note">Entfernen setzt nur den Zähler zurück. Die gelernte Kategorie bleibt erhalten.</p>
      <button class="btn" type="button" data-close>Fertig</button>`);
    const saveCfg = ()=>{ lsSet("freqcfg", freqCfg); render(); };
    $("fqShow").onclick = ()=>{ freqCfg.show = !freqCfg.show; $("fqShow").setAttribute("aria-checked", freqCfg.show ? "true" : "false"); saveCfg(); };
    $("fqMax").onclick = e=>{ const b = e.target.closest("[data-max]"); if (!b) return; freqCfg.max = +b.dataset.max;
      document.querySelectorAll("#fqMax [data-max]").forEach(x=>x.setAttribute("aria-pressed", +x.dataset.max === freqCfg.max ? "true" : "false")); saveCfg(); };
    if ($("fqList")) $("fqList").onclick = e=>{
      const b = e.target.closest("[data-del]"); if (!b) return;
      const k = b.dataset.del; if (!state.freq[k]) return;
      const old = state.freq[k].n;
      state.freq[k].n = 0; persistLocal(); render();
      b.closest("li").remove();
      toast(`${state.freq[k].name || k} entfernt.`, ()=>{ state.freq[k].n = old; persistLocal(); render(); draw(); });
    };
    let armed = false;
    if ($("fqReset")) $("fqReset").onclick = ()=>{
      if (!armed){ armed = true; $("fqReset").textContent = "Wirklich alle zurücksetzen?"; return; }
      const backup = Object.fromEntries(Object.entries(state.freq).map(([k,v])=>[k, v.n]));
      for (const k in state.freq) state.freq[k].n = 0;
      persistLocal(); render(); draw();
      toast("Oft gekauft zurückgesetzt.", ()=>{ for (const k in backup) if (state.freq[k]) state.freq[k].n = backup[k]; persistLocal(); render(); });
    };
  };
  draw();
}

function openUpdates(){
  const pressed = v=> updMode === v ? "true" : "false";
  openSheet(`<h3>Updates</h3>
    <div class="seg two" id="upMode">
      <button type="button" data-up="auto" aria-pressed="${pressed("auto")}">Automatisch</button>
      <button type="button" data-up="manual" aria-pressed="${pressed("manual")}">Auf Nachfrage</button>
    </div>
    <p class="note" id="upDesc"></p>
    <button class="btn ghost" type="button" id="upCheck">Jetzt nach Updates suchen</button>
    <p class="note" id="upState" aria-live="polite"></p>
    <p class="vers">Installierte Version: ${appVersion ? esc(appVersion) : "unbekannt"}</p>
    <button class="btn" type="button" data-close>Fertig</button>`);
  const desc = ()=>{ $("upDesc").textContent = updMode === "manual"
    ? "Neue Versionen werden im Hintergrund geladen. Oben erscheint dann „Eine neue Version ist da“, und du entscheidest, wann du aktualisierst."
    : "Neue Versionen werden automatisch geladen und übernommen, sobald du gerade nichts eingibst. Du musst nichts tun."; };
  const stateTxt = ()=>{ if (updateReady) $("upState").innerHTML = `Eine neue Version ist bereit. <button class="btn tag" type="button" id="upNow" style="margin-top:8px">Jetzt aktualisieren</button>`;
    if ($("upNow")) $("upNow").onclick = ()=>{ $("upNow").disabled = true; $("upNow").textContent = "Wird geladen …"; applyUpdate(); }; };
  desc(); stateTxt();
  $("upMode").onclick = async e=>{
    const b = e.target.closest("[data-up]"); if (!b) return;
    updMode = b.dataset.up; lsSet("updates", updMode); await storeUpdateMode();
    document.querySelectorAll("#upMode [data-up]").forEach(x=>x.setAttribute("aria-pressed", x.dataset.up === updMode ? "true" : "false"));
    desc();
    if (updMode === "auto"){ $("updBar").hidden = true; if (updateReady) applyUpdate(); }
    else if (updateReady) $("updBar").hidden = false;
  };
  $("upCheck").onclick = async ()=>{
    if (!swReg){ $("upState").textContent = "Updates gehen nur in der installierten App über GitHub Pages."; return; }
    if (!navigator.onLine){ $("upState").textContent = "Keine Internetverbindung. Versuch es später nochmal."; return; }
    $("upCheck").disabled = true; $("upState").textContent = "Suche …";
    try{ await swReg.update(); }catch(e){}
    // kurz warten, bis eine gefundene Version fertig geladen ist
    for (let i = 0; i < 20 && swReg.installing; i++) await new Promise(r=>setTimeout(r, 250));
    $("upCheck").disabled = false;
    if (swReg.waiting || heldBack){ updateReady = true; stateTxt(); if (updMode === "auto") applyUpdate(); }
    else if (!updateReady) $("upState").textContent = "Du hast die neueste Version.";
  };
}
try{ if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(()=>{}); }catch(e){}

// Aus WhatsApp über "Teilen" → Einkaufsliste (Android): der Service Worker legt die Datei im Posteingang ab
(async ()=>{
  const u = new URL(location.href);
  if (!u.searchParams.has("shared")) return;
  history.replaceState(null, "", u.pathname);
  try{
    const c = await caches.open("einkaufszettel-inbox");
    const r = await c.match("inbox");
    if (!r) return;
    const data = await r.json();
    await c.delete("inbox");
    const files = Array.isArray(data.files) ? data.files : [];
    const text = files.length ? files.map(f=>f.text).join("\n\n") : (data.text || "");
    if (text.trim()) openImport({text, name: files.length ? files[0].name : "Geteilter Text"});
  }catch(e){ toast("Die geteilte Datei konnte nicht gelesen werden."); }
})();

// Datei per Doppelklick öffnen (installierte App am PC, Chrome/Edge)
if ("launchQueue" in window){
  window.launchQueue.setConsumer(async params=>{
    if (!params.files || !params.files.length) return;
    try{ const f = await params.files[0].getFile(); if (f.size > 1024 * 1024){ toast("Die Datei ist zu groß für eine Einkaufsliste."); return; } openImport({text: await f.text(), name: f.name}); }
    catch(e){ toast("Die Datei konnte nicht gelesen werden."); }
  });
}
})();

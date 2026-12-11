/* Schutz vor „Clickjacking“: Die App läuft nie unsichtbar eingebettet in einer fremden Seite. */
if (window.top !== window.self){ try{ window.top.location = window.self.location.href; }catch(e){ document.documentElement.style.display = "none"; } }
/* Früh ausführen: Design (Farbe, Hell/Dunkel, Schrift) setzen, bevor die Seite gezeichnet wird – sonst blitzt sie kurz falsch auf. */
try{
  var d = JSON.parse(localStorage.getItem("ezettel.v1.design") || "{}"), r = document.documentElement;
  if (d.palette && d.palette !== "gruen") r.setAttribute("data-palette", d.palette);
  if (d.mode === "light" || d.mode === "dark") r.setAttribute("data-theme", d.mode);
  if (d.shape === "rund") r.setAttribute("data-shape", "rund");
  if (d.font === "gross" || d.font === "sehrgross") r.setAttribute("data-font", d.font);
}catch(e){}

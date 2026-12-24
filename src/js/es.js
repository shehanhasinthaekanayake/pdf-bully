// Spanish words for the tools that have a page under /es. The tools write in English, and this changes
// what they write as it appears. A sentence that is missing here stays in English.
const WORDS = {
  'Choose PDFs': 'Elegir archivos PDF', 'Choose a PDF': 'Elegir un PDF', 'Choose pictures': 'Elegir imágenes', 'or drop them here': 'o suéltalos aquí', 'or drop it here': 'o suéltalo aquí',
  'Opening…': 'Abriendo…', 'Working…': 'Trabajando…', 'Getting ready…': 'Preparando…', 'Your PDFs': 'Tus PDF', 'Your pictures': 'Tus imágenes', 'Add more': 'Añadir más', Clear: 'Quitar todo', 'Choose another': 'Elegir otro',
  'Merge PDFs': 'Unir PDF', 'Add at least one more PDF to merge.': 'Añade al menos otro PDF para unir.',
  'Split PDF': 'Dividir PDF', 'How to split': 'Cómo dividir', 'By page range': 'Por rangos de páginas', 'Every few pages': 'Cada varias páginas', 'Pages for each file': 'Páginas de cada archivo', 'Put a comma between files.': 'Separa los archivos con una coma.', 'Pages in each file': 'Páginas en cada archivo',
  'Type how many pages go in each file, starting from 1.': 'Escribe cuántas páginas tendrá cada archivo, a partir de 1.', 'Type the pages you want, for example 1-3, 5, 8-10.': 'Escribe las páginas que quieres, por ejemplo 1-3, 5, 8-10.',
  'Compress PDF': 'Comprimir PDF', 'How much': 'Cuánto', 'A little': 'Un poco', 'Pictures stay clear for printing': 'Las imágenes siguen nítidas al imprimir', Balanced: 'Equilibrado', 'Good for email and screens': 'Bueno para correo y pantalla', 'As small as possible': 'Lo más pequeño posible', 'Pictures lose visible detail': 'Las imágenes pierden detalle', 'Under a size limit': 'Por debajo de un tamaño', 'For forms that only accept small files': 'Para formularios con un tamaño máximo', 'Smaller than': 'Menos de',
  'This PDF is already smaller than that.': 'Este PDF ya ocupa menos que eso.', 'This PDF is already about as small as this setting can make it.': 'Con este ajuste, el PDF ya no puede ocupar mucho menos.', 'This PDF has no pictures to shrink, so it is already about as small as it can be.': 'Este PDF no tiene imágenes que reducir, así que ya ocupa casi lo mínimo.',
  'This PDF has no pictures that can be made smaller, so it cannot get under that size. Remove pages or split it instead.': 'Este PDF no tiene imágenes que se puedan reducir, así que no puede bajar de ese tamaño. Quita páginas o divídelo.', 'It is smaller now, but not under your limit.': 'Ahora ocupa menos, pero sigue por encima de tu límite.',
  'Make PDF': 'Crear PDF', 'Page size': 'Tamaño de página', 'Same as each picture': 'Igual que cada imagen', 'US Letter': 'Carta (EE. UU.)', Border: 'Margen', None: 'Ninguno', Small: 'Pequeño', Large: 'Grande',
  'Convert to images': 'Convertir a imágenes', 'Picture type': 'Tipo de imagen', 'Smaller files': 'Archivos más pequeños', 'Sharper text and lines': 'Texto y líneas más nítidos', Sharpness: 'Nitidez', 'Screen (96 dpi)': 'Pantalla (96 ppp)', 'Good (150 dpi)': 'Buena (150 ppp)', 'Print (300 dpi)': 'Impresión (300 ppp)',
  'Redact PDF': 'Censurar PDF', 'Drag a box over what you want to hide.': 'Arrastra un recuadro sobre lo que quieras ocultar.', 'Open the new file and check every page before you share it.': 'Abre el archivo nuevo y revisa todas las páginas antes de compartirlo.', 'Remove black box': 'Quitar el recuadro negro', 'Previous page': 'Página anterior', 'Next page': 'Página siguiente',
  'Part of this PDF could not be read, so we cannot be sure that everything private would be removed. No file was made.': 'Una parte de este PDF no se pudo leer, así que no podemos asegurar que se elimine todo lo privado. No se ha creado ningún archivo.',
  'Done. Your file was downloaded.': 'Listo. Tu archivo se ha descargado.', 'Download again': 'Descargar otra vez', 'See the Plus plan': 'Ver el plan Plus (en inglés)', ', or make the file smaller with ': ', o separa el archivo con ', 'Use a smaller file or fewer pages.': 'Usa un archivo más pequeño o con menos páginas.',
  'This PDF could not be read. It may be damaged.': 'Este PDF no se pudo leer. Puede estar dañado.', 'This file could not be opened as a PDF. It may be damaged or a different kind of file.': 'Este archivo no se pudo abrir como PDF. Puede estar dañado o ser de otro tipo.',
  'This PDF has a password. Use the Unlock PDF tool first, then come back here.': 'Este PDF tiene contraseña. Quítala primero con Unlock PDF y vuelve aquí.', 'This PDF is protected. Use the Unlock PDF tool first, then come back here.': 'Este PDF está protegido. Desbloquéalo primero con Unlock PDF y vuelve aquí.',
  'Something went wrong with this file, so nothing was saved. Refresh and try again, or try another PDF.': 'Algo falló con este archivo y no se guardó nada. Vuelve a cargar la página o prueba con otro PDF.', 'Part of this page did not load. Refresh and try again.': 'Una parte de la página no se cargó. Vuelve a cargarla.',
};
const units = (s) => s.replace(/\bpages\b/g, 'páginas').replace(/\bpage\b/g, 'página').replace(/\bfiles\b/g, 'archivos').replace(/\bpictures\b/g, 'imágenes').replace(/ and /g, ' y ');
const RULES = [
  [/^Free up to (.*)$/, (m) => `Gratis hasta ${units(m[1])}`], [/^Your plan covers (.*)$/, (m) => `Tu plan incluye ${units(m[1])}`],
  [/^Page (\d+)$/, (m) => `Página ${m[1]}`], [/^Page (\d+) of (\d+)$/, (m) => `Página ${m[1]} de ${m[2]}`], [/^( ?\(?\d+ pages?\)?)(, .*)?$/, (m) => units(m[1]) + (m[2] ?? '')],
  [/^Move (.*) earlier$/, (m) => `Mover ${m[1]} antes`], [/^Move (.*) later$/, (m) => `Mover ${m[1]} después`], [/^Remove (.*\.\w+)$/, (m) => `Quitar ${m[1]}`],
  [/^Redact (\d+) areas?$/, (m) => `Censurar ${m[1]} ${m[1] === '1' ? 'zona' : 'zonas'}`], [/^Making file (\d+) of (\d+)$/, (m) => `Creando el archivo ${m[1]} de ${m[2]}`],
  [/^Shrinking picture (\d+) of (\d+)$/, (m) => `Reduciendo la imagen ${m[1]} de ${m[2]}`], [/^Converting page (\d+) of (\d+)$/, (m) => `Convirtiendo la página ${m[1]} de ${m[2]}`], [/^Blacking out page (\d+) of (\d+)$/, (m) => `Censurando la página ${m[1]} de ${m[2]}`],
  [/^(.* [KM]B) before, (.* [KM]B) now\. That is (\d+)% smaller\.$/, (m) => `Antes ${m[1]}, ahora ${m[2]}. Un ${m[3]} % menos.`],
  [/^(.* [KM]B) before, (.* [KM]B) now\. Check that you can still read everything\.$/, (m) => `Antes ${m[1]}, ahora ${m[2]}. Comprueba que todo se lee bien.`],
  [/^(.* [KM]B) before, (.* [KM]B) now\. To get there we had to blur.*$/, (m) => `Antes ${m[1]}, ahora ${m[2]}. Para llegar a ese tamaño hubo que reducir mucho las imágenes y puede perderse la letra pequeña. Si no se lee, usa menos páginas.`],
  [/^(.* [KM]B) before, (.* [KM]B) now\. This is as small as we can make it\..*$/, (m) => `Antes ${m[1]}, ahora ${m[2]}. No podemos reducirlo más. Quita páginas o divídelo.`],
  [/^This job has (\d+) (\w+)\.$/, (m) => `Este trabajo tiene ${m[1]} ${units(m[2])}.`], [/^ The (free limit|limit on your plan) for this tool is (\d+)\.$/, (m) => ` El límite ${m[1] === 'free limit' ? 'gratuito' : 'de tu plan'} de esta herramienta es ${m[2]}.`],
  [/^"(.*)" is not a PDF\.$/, (m) => `"${m[1]}" no es un PDF.`], [/^"(.*)" could not be opened as a picture\. .*$/, (m) => `"${m[1]}" no se pudo abrir como imagen. Guárdala como JPG o PNG e inténtalo de nuevo.`],
  [/^"(.*)" is protected against changes\. .*$/, (m) => `"${m[1]}" está protegido contra cambios. Si sabes la contraseña, usa primero Unlock PDF.`],
  [/^"(.*)" is not a page range\. .*$/, (m) => `"${m[1]}" no es un rango de páginas. Escríbelo así: 1-3, 5, 8-10.`], [/^"(.*)" is outside this PDF, which has (\d+) pages?\.$/, (m) => `"${m[1]}" está fuera de este PDF, que tiene ${m[2]} ${m[2] === '1' ? 'página' : 'páginas'}.`],
  [/^"(.*)" runs backwards\. .*$/, (m) => `"${m[1]}" está al revés. Escribe primero la página menor.`],
];

export function say(text) {
  if (Object.hasOwn(WORDS, text)) return WORDS[text];
  for (const [find, make] of RULES) { const m = find.exec(text); if (m) return make(m); }
  return text;
}

const app = typeof document === 'undefined' ? null : document.getElementById('app');
if (app) {
  const NOTES = ['title', 'aria-label', 'alt'];
  const one = (n) => {
    if (n.nodeType === 3) { const t = say(n.data); if (t !== n.data) n.data = t; return; }
    if (n.nodeType !== 1 || n.closest('.name[title]')) { // names of the visitor's own files stay as they are
      if (n.matches?.('.name')) [...n.childNodes].slice(1).forEach(one);
      return;
    }
    for (const a of NOTES) if (n.hasAttribute(a)) { const v = n.getAttribute(a), t = say(v); if (t !== v) n.setAttribute(a, t); }
    n.childNodes.forEach(one);
  };
  new MutationObserver((list) => { for (const m of list) { if (m.type === 'childList') m.addedNodes.forEach(one); else one(m.target); } })
    .observe(app, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: NOTES });
}

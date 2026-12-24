// The pages in Spanish, at /es. The words inside the tools themselves are in js/es.js.
// tool: which tool. path: the address after /es/. Titles under 45 letters, descriptions 70 to 160.
import { limits } from './limits.mjs';

const free = (slug) => {
  const { files, pages, mb } = limits[slug].free;
  return [files && `${files} ${slug === 'jpg-to-pdf' ? 'imágenes' : 'archivos'}`, pages && `${pages} páginas`, mb && `${mb} MB`].filter(Boolean).join(', ').replace(/, ([^,]*)$/, ' y $1');
};
const count = Object.keys(limits).length;

export const spanish = [
  {
    tool: 'merge-pdf', path: 'unir-pdf', name: 'Unir PDF', short: 'Junta varios PDF en un solo archivo.',
    title: 'Unir PDF gratis y sin registro', description: 'Junta varios PDF en un solo archivo y ordénalos como quieras. Gratis, sin registro y sin límite diario. Tus archivos no se suben a internet.',
    heading: 'Unir archivos PDF', intro: 'Junta varios PDF en un solo archivo, en el orden que elijas.',
    steps: ['Elige dos o más PDF.', 'Arrástralos para ordenarlos o usa las flechas.', 'Pulsa Unir PDF y descarga el archivo nuevo.'],
    about: [['Tus archivos no salen de tu equipo', 'El trabajo lo hace tu propio ordenador o teléfono. Nosotros no recibimos los archivos, así que también sirve para contratos, nóminas y documentos de identidad.'], ['Antes de unir', 'Los marcadores y los campos de formulario se pierden en el archivo nuevo. Rellena los formularios antes de unirlos y revisa que las respuestas sigan ahí.']],
    faq: [['¿Hay un límite diario?', 'No. Puedes unir archivos todas las veces que quieras. El límite es por trabajo.'], ['¿Se añade una marca de agua?', 'No. El archivo nuevo contiene tus páginas y nada más.']],
  },
  {
    tool: 'split-pdf', path: 'dividir-pdf', name: 'Dividir PDF', short: 'Separa un PDF en varios archivos.',
    title: 'Dividir PDF gratis y sin registro', description: 'Separa un PDF en varios archivos, por rangos de páginas o cada cierto número de páginas. Gratis, sin registro y sin subir tu archivo.',
    heading: 'Dividir un PDF', intro: 'Separa un PDF en varios archivos, por rangos o cada cierto número de páginas.',
    steps: ['Elige un PDF.', 'Escribe los rangos, por ejemplo 1-3, 4-6, o indica cuántas páginas tendrá cada archivo.', 'Pulsa Dividir PDF. Si son varios archivos, llegan juntos en un ZIP.'],
    about: [['Cómo escribir los rangos', 'Cada rango separado por una coma se convierte en un archivo. Con 1-3, 5 obtienes dos PDF: uno con las páginas 1 a 3 y otro con la página 5.'], ['Las páginas quitadas no quedan ocultas', 'Cada archivo nuevo contiene solo sus páginas. El contenido de las demás no viaja escondido dentro.']],
    faq: [['¿Cambia mi archivo original?', 'No. Recibes archivos nuevos y el original queda como estaba.'], ['¿Puedo guardar una sola página?', 'Sí. Escribe solo su número, por ejemplo 7.']],
  },
  {
    tool: 'compress-pdf', path: 'comprimir-pdf', name: 'Comprimir PDF', short: 'Reduce el tamaño de un PDF.',
    title: 'Comprimir PDF gratis: 100 KB, 1 MB', description: 'Reduce el tamaño de un PDF o ajústalo a un límite, como 100 KB o 1 MB, para formularios y correo. Gratis, sin registro y sin subir tu archivo.',
    heading: 'Comprimir un PDF', intro: 'Reduce el tamaño de un PDF, o ajústalo a un límite exacto como 100 KB o 1 MB.',
    steps: ['Elige un PDF.', 'Elige cuánto reducirlo, o el tamaño máximo que acepta el formulario.', 'Pulsa Comprimir PDF y compara los tamaños.'],
    about: [['Qué se reduce', 'Solo las imágenes. El texto escrito sigue nítido y se puede seleccionar. En un documento escaneado el texto es parte de la imagen, así que pierde algo de nitidez.'], ['Si no baja lo suficiente', 'Envía solo las páginas que te piden, o divide el archivo en partes. En nuestra prueba, una página escaneada se leía bien en 100 KB. Con cinco páginas en 100 KB casi no se podía leer nada.']],
    faq: [['¿Por qué mi PDF casi no se reduce?', 'Porque tiene sobre todo texto, y ya ocupa poco. Los que más bajan son los escaneados y los que tienen fotos.'], ['¿Qué ajuste elijo?', 'Empieza por Equilibrado. Si hay un tamaño máximo, elige Por debajo de un tamaño.']],
  },
  {
    tool: 'jpg-to-pdf', path: 'jpg-a-pdf', name: 'JPG a PDF', short: 'Convierte fotos e imágenes en un PDF.',
    title: 'JPG a PDF gratis y sin registro', description: 'Convierte fotos JPG, PNG o WebP en un solo PDF, con una imagen por página. Gratis, sin registro y sin subir tus fotos a internet.',
    heading: 'Convertir JPG a PDF', intro: 'Convierte fotos JPG, PNG o WebP en un solo PDF, con una imagen por página.',
    steps: ['Elige tus imágenes.', 'Ordénalas y elige el tamaño de página.', 'Pulsa Crear PDF y descárgalo.'],
    about: [['Para documentos fotografiados', 'Haz la foto con luz de día, desde arriba y sin sombra. Elige A4 como tamaño de página si alguien va a imprimirlo.'], ['Fotos de iPhone', 'Algunas fotos HEIC no se abren aquí. Si te pasa, guárdala antes como JPG.']],
    faq: [['¿Pierden calidad las fotos?', 'No. Las fotos JPG y PNG se guardan tal como son.'], ['El PDF pesa demasiado, ¿qué hago?', 'Pásalo por <a href="/es/comprimir-pdf">Comprimir PDF</a>, que funciona mejor con archivos llenos de fotos.']],
  },
  {
    tool: 'pdf-to-jpg', path: 'pdf-a-jpg', name: 'PDF a JPG', short: 'Guarda cada página como imagen.',
    title: 'PDF a JPG gratis y sin registro', description: 'Guarda cada página de un PDF como imagen JPG o PNG, con la nitidez que elijas. Gratis, sin registro y sin subir tu archivo a internet.',
    heading: 'Convertir PDF a JPG', intro: 'Guarda cada página de un PDF como una imagen JPG o PNG.',
    steps: ['Elige un PDF.', 'Elige JPG o PNG y la nitidez.', 'Pulsa Convertir a imágenes. Si son varias, llegan juntas en un ZIP.'],
    about: [['¿JPG o PNG?', 'JPG ocupa menos en páginas con fotos. PNG deja más limpios los bordes de las letras y las líneas, y en una página de texto pesa más o menos lo mismo.'], ['Qué nitidez elegir', 'Para ver en pantalla bastan 96 ppp. Con 150 se lee bien la letra pequeña, y para imprimir elige 300.']],
    faq: [['¿Se puede volver a copiar el texto?', 'No, porque cada página pasa a ser una imagen.'], ['¿Puedo convertir solo algunas páginas?', 'Sí. Sepáralas antes con <a href="/es/dividir-pdf">Dividir PDF</a>.']],
  },
  {
    tool: 'redact-pdf', path: 'censurar-pdf', name: 'Censurar PDF', short: 'Tacha datos privados para siempre.',
    title: 'Censurar PDF: tacha datos de verdad', description: 'Tacha nombres, cuentas y otros datos privados de un PDF. El texto se elimina, no solo se tapa. Gratis, sin registro y sin subir tu archivo.',
    heading: 'Censurar un PDF', intro: 'Tacha datos privados de un PDF para que nadie pueda recuperarlos.',
    steps: ['Elige un PDF.', 'Arrastra un recuadro sobre todo lo que quieras ocultar.', 'Pulsa Censurar PDF y revisa el archivo nuevo.'],
    about: [['Por qué no basta un recuadro negro', 'En muchos programas el texto sigue debajo y cualquiera puede copiarlo. Aquí cada página con recuadros se convierte en una imagen nueva, y el texto deja de estar en el archivo.'], ['Revisa antes de compartir', 'Busca el mismo dato en encabezados, pies de página y firmas. Mira también el nombre del archivo.']],
    faq: [['¿Se pueden quitar los recuadros?', 'No. Lo que había debajo ya no está en el archivo nuevo.'], ['¿Por qué no puedo seleccionar el texto?', 'Porque las páginas con recuadros pasan a ser imágenes. Las demás quedan igual.']],
  },
];

const card = (s, t, icon) => `<li><a href="/es/${s.path}">${icon(t)}<span><strong>${s.name}</strong><span>${s.short}</span></span></a></li>`;
const asked = (list) => list.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join('');

export function spanishHome({ layout, site, facts, maker, icon, tools }) {
  return layout({
    path: '/es', lang: 'es', twin: { en: '/', es: '/es' }, title: `Herramientas PDF gratis en español | ${site}`,
    description: 'Une, divide, comprime, convierte y censura archivos PDF gratis, sin registro y sin subir tus archivos a internet.',
    data: facts(maker),
    body: `<main class="tool"><h1>Herramientas PDF gratis</h1><p class="intro">Sin registro y sin límite diario. Tus archivos no salen de tu equipo.</p>
<nav class="group" aria-label="Herramientas"><h2>Elige una herramienta</h2><ul>${spanish.map((s) => card(s, tools.find((t) => t.slug === s.tool), icon)).join('')}</ul></nav>
<section class="group faq" aria-labelledby="faq"><h2 id="faq">Preguntas</h2><div>${asked([
      ['¿Qué pasa con mis archivos?', 'Estas seis herramientas los abren en tu propio equipo. No los recibimos ni guardamos una copia.'],
      ['¿Cuánto cuesta?', 'Nada para archivos corrientes. Cada herramienta tiene un límite de páginas o de tamaño por trabajo, y puedes repetir cuantas veces quieras.'],
      ['¿Hay más herramientas?', `Sí, <a href="/" hreflang="en">${count} en total</a>. Las demás están por ahora solo en inglés.`]])}</div></section></main>`,
  });
}

export function spanishTool(s, { layout, site, facts, maker, icon, tools, csp }) {
  const others = spanish.filter((o) => o !== s), address = `/es/${s.path}`;
  return layout({
    path: address, lang: 'es', twin: { en: `/${s.tool}`, es: address }, title: `${s.title} | ${site}`, description: s.description, picture: s.tool, csp,
    data: facts({ '@type': 'WebApplication', name: s.heading, url: maker.url.replace(/\/$/, '') + address, description: s.description, applicationCategory: 'UtilitiesApplication', operatingSystem: 'Any', inLanguage: 'es', isAccessibleForFree: true, offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' }, publisher: { '@id': maker['@id'] } }, maker),
    body: `<main class="tool"><nav class="crumbs" aria-label="Estás aquí"><a href="/es">Todas las herramientas</a></nav><h1>${s.heading}</h1><p class="intro">${s.intro}</p>
<div id="app" data-tool="${s.tool}"><noscript><p class="error">Esta herramienta necesita JavaScript. Actívalo en tu navegador y vuelve a cargar la página.</p></noscript></div>
<div class="help"><section><h2>Cómo se hace</h2><ol>${s.steps.map((x) => `<li>${x}</li>`).join('')}</ol></section>
${s.about.map(([q, a]) => `<section><h2>${q}</h2><p>${a}</p></section>`).join('\n')}</div>
<section class="group faq" aria-labelledby="faq"><h2 id="faq">Preguntas</h2><div>${asked([...s.faq, ['¿Es gratis?', `Sí, hasta ${free(s.tool)} por trabajo, sin cuenta.`]])}</div></section>
<nav class="group" aria-labelledby="related"><h2 id="related">Otras herramientas</h2><ul>${others.map((o) => card(o, tools.find((t) => t.slug === o.tool), icon)).join('')}</ul></nav></main>`,
    scripts: '<script src="/assets/es.js"></script>\n<script src="/assets/app.js"></script>\n',
  });
}

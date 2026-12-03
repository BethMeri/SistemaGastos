/* frontend/src/utils/smartParser.js */

const API_BASE_URL = import.meta.env?.VITE_API_URL || 'http://localhost:4000';

const clasificarLocalRespaldo = (textoLower) => {
  if (/almuerzo|comida|desayuno|merienda|super|supermercado|restaurante|mcdonalds|eddy|cafe|sweet|pizza|hamburguesa|encebollado|bolon|pan|panes/.test(textoLower)) {
    return 'Alimentos';
  }
  if (/uber|taxi|gasolina|transporte|bus|pasaje|peaje|metrovia|indrive|parqueo/.test(textoLower)) {
    return 'Transporte';
  }
  if (/luz|agua|internet|telefono|recarga|plan|servicios|gas|alicuota/.test(textoLower)) {
    return 'Servicios';
  }
  if (/netflix|spotify|disney|prime|icloud|chatgpt|crunchyroll|suscripcion|membresia/.test(textoLower)) {
    return 'Suscripciones';
  }
  if (/cine|juego|steam|diversion|pelicula|juegos|teatro|concierto|karaoke|arcade/.test(textoLower)) {
    return 'Entretenimiento';
  }
  if (/celular|laptop|mouse|teclado|audifonos|cargador|cable|usb|webcam|pendrive|funda/.test(textoLower)) {
    return 'Tecnología';
  }
  if (/cloro|detergente|escoba|jabon|papel higienico|servilletas|almohada|sabanas|bombillo|foco/.test(textoLower)) {
    return 'Hogar';
  }
  return 'Otros';
};

const obtenerFechaLocalISO = () => {
  const fecha = new Date();
  const anio = fecha.getFullYear();
  const mes = String(fecha.getMonth() + 1).padStart(2, '0');
  const dia = String(fecha.getDate()).padStart(2, '0');
  return `${anio}-${mes}-${dia}`;
};

const limpiarPalabrasTemporales = (texto) => {
  return texto
    .replace(/\b(?:(?:el\s+d[ií]a\s+de|de)\s+)?(?:anteayer|antier|ayer|hoy)\b/gi, ' ')
    .replace(/\bhace\s+\d+\s+d[ií]as?\b/gi, ' ');
};

const extraerMontoYTextoSinPrecio = (texto) => {
  // 1. Prioridad: monto explícito con $, dólares/usd o "a/por <monto>"
  const regexConMoneda = /(?:\b(?:a|por|de|en)\s+)?(?:\$\s*(\d+(?:\.\d{1,2})?)|(\d+(?:\.\d{1,2})?)\s*(?:d[oó]lares?|usd|\$))/i;
  const matchMoneda = texto.match(regexConMoneda);

  if (matchMoneda) {
    const monto = parseFloat(matchMoneda[1] || matchMoneda[2]);
    const textoRestante = texto.replace(matchMoneda[0], ' ');
    return { monto, textoRestante };
  }

  // 2. Segunda opción: "a <monto>" o "por <monto>" al final (ej: "3 panes a 4")
  const regexPreposicionFinal = /(?:\b(?:a|por)\s+)(\d+(?:\.\d{1,2})?)\s*$/i;
  const matchPrep = texto.match(regexPreposicionFinal);

  if (matchPrep) {
    const monto = parseFloat(matchPrep[1]);
    const textoRestante = texto.replace(matchPrep[0], ' ');
    return { monto, textoRestante };
  }

  // 3. Respaldo: tomar el último número de la frase (ej: "Encebollado 3.50" o "2 pasajes 0.90")
  const todosLosNumeros = [...texto.matchAll(/\d+(?:\.\d{1,2})?/g)];
  if (todosLosNumeros.length > 0) {
    const ultimo = todosLosNumeros[todosLosNumeros.length - 1];
    const monto = parseFloat(ultimo[0]);
    const textoRestante =
      texto.slice(0, ultimo.index) + ' ' + texto.slice(ultimo.index + ultimo[0].length);
    return { monto, textoRestante };
  }

  return { monto: 0, textoRestante: texto };
};

export const parsearGastoInteligente = async (texto) => {
  if (!texto || typeof texto !== 'string') return null;

  // 1. Extracción inteligente de monto vs cantidad
  const { monto, textoRestante } = extraerMontoYTextoSinPrecio(texto);

  // 2. Limpieza de referencias de tiempo y verbos (manteniendo siempre la fecha local de hoy)
  const textoSinTiempo = limpiarPalabrasTemporales(textoRestante);

  let descripcion = textoSinTiempo
    .replace(/\$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(
      /(?:^|\s)(?:me\s+)?(?:gast[eé]|pagu[eé]|cost[oó]|compr[eé]|ped[ií]|com[ií]|almorc[eé]|desayun[eé]|cen[eé]|tom[eé])(?:\s+(?:en|de|del|el|la|los|las|un|una|unos|unas))?(?=\s|$)/gi,
      ' '
    )
    .replace(/\s+/g, ' ')
    .trim();

  if (!descripcion) {
    descripcion = 'Gasto rápido con IA';
  }

  descripcion = descripcion.charAt(0).toUpperCase() + descripcion.slice(1);
  const categoriaLocal = clasificarLocalRespaldo(descripcion.toLowerCase());

  // 3. Clasificación con el modelo de IA en el backend (con respaldo local)
  let categoria = categoriaLocal;
  let confianza = null;
  let fuente = 'fallback_local';

  try {
    const respuesta = await fetch(`${API_BASE_URL}/api/ia/clasificar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ texto: descripcion })
    });

    if (respuesta.ok) {
      const data = await respuesta.json();
      if (data.status === 'success' && data.categoria) {
        if (data.categoria === 'Otros' && categoriaLocal !== 'Otros') {
          categoria = categoriaLocal;
          fuente = 'hibrido_ia_reglas';
        } else {
          categoria = data.categoria;
          confianza = data.confianza;
          fuente = data.fuente || 'modelo_ia';
        }
      }
    }
  } catch (error) {
    console.warn('Backend IA no disponible, usando clasificación local:', error.message);
  }

  return {
    id: Date.now(),
    monto,
    categoria,
    descripcion,
    confianza,
    fuente,
    fecha: obtenerFechaLocalISO()
  };
};
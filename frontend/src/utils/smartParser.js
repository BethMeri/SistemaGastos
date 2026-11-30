/* frontend/src/utils/smartParser.js */

const API_BASE_URL = import.meta.env?.VITE_API_URL || 'http://localhost:4000';

const clasificarLocalRespaldo = (textoLower) => {
  if (/almuerzo|comida|desayuno|merienda|super|supermercado|restaurante|mcdonalds|eddy|cafe|sweet|pizza|hamburguesa|encebollado|bolon|pan/.test(textoLower)) {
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

export const parsearGastoInteligente = async (texto) => {
  if (!texto || typeof texto !== 'string') return null;

  const textoLower = texto.toLowerCase();

  // 1. Extracción de Monto (números enteros o decimales como 15, 12.50, etc.)
  const regexMonto = /\d+(\.\d{1,2})?/;
  const matchMonto = texto.match(regexMonto);
  const monto = matchMonto ? parseFloat(matchMonto[0]) : 0;

  // 2. Limpieza de descripción
  let descripcion = texto
    .replace(regexMonto, '')
    .replace(/gast[eé]|pagu[eé]|cost[oó]|compr[eé]|\$/gi, '')
    .trim();

  if (!descripcion) {
    descripcion = 'Gasto rápido con IA';
  }

  descripcion = descripcion.charAt(0).toUpperCase() + descripcion.slice(1);

  // 3. Clasificación con el modelo de IA en el backend (con respaldo local)
  let categoria = clasificarLocalRespaldo(textoLower);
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
        categoria = data.categoria;
        confianza = data.confianza;
        fuente = data.fuente || 'modelo_ia';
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
    fecha: new Date().toISOString().split('T')[0]
  };
};
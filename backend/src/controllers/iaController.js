const { execFile } = require('child_process');
const path = require('path');
const fs = require('fs');

const CATEGORIAS_VALIDAS = [
  'Alimentos',
  'Transporte',
  'Servicios',
  'Suscripciones',
  'Entretenimiento',
  'Tecnología',
  'Hogar',
  'Otros'
];

const cacheCategorias = new Map();

const clasificarPorReglas = (texto) => {
  const t = texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (/almuerzo|comida|desayuno|merienda|super|supermercado|restaurante|mcdonalds|eddy|cafe|pizza|hamburguesa|encebollado|bolon|pan|pollo|carne|pescado|arroz|leche|huevo|fruta|verdura|jugo|agua mineral|helado|snack|pastel|torta|galleta|empanada|ceviche/.test(t)) return 'Alimentos';
  if (/uber|taxi|gasolina|transporte|bus|pasaje|peaje|metrovia|indrive|parqueo/.test(t)) return 'Transporte';
  if (/luz|agua|internet|recarga|plan|factura telefono|saldo|gas|alicuota/.test(t)) return 'Servicios';
  if (/netflix|spotify|disney|prime|icloud|chatgpt|crunchyroll|suscripcion|membresia/.test(t)) return 'Suscripciones';
  if (/cine|juego|steam|diversion|pelicula|teatro|concierto|karaoke|arcade/.test(t)) return 'Entretenimiento';
  if (/celular|telefono|movil|iphone|smartphone|laptop|mouse|teclado|audifonos|parlante|bocina|cargador|cable|usb|webcam|pendrive|funda|computador|monitor/.test(t)) return 'Tecnología';
  if (/lavadora|cloro|detergente|escoba|jabon|papel higienico|servilletas|almohada|sabanas|bombillo|foco|arriendo/.test(t)) return 'Hogar';
  return 'Otros';
};

const esperar = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const obtenerModelosNuevos = async (apiKey) => {
  try {
    const resp = await fetch('https://generativelanguage.googleapis.com/v1beta/models', {
      headers: { 'x-goog-api-key': apiKey },
      signal: AbortSignal.timeout(5000)
    });
    if (!resp.ok) return [];
    const data = await resp.json();

    return (data.models || [])
      .filter((m) =>
        Array.isArray(m.supportedGenerationMethods) &&
        m.supportedGenerationMethods.includes('generateContent') &&
        /gemini.*flash/i.test(m.name) &&
        !/embedding|imagen|veo|tts|robotics|computer-use|deep-research|omni|preview|exp|audio|live|gemini-1\./i.test(m.name)
      )
      .map((m) => m.name.replace(/^models\//, ''))
      .sort()
      .reverse();
  } catch {
    return [];
  }
};

const consultarModeloGemini = async (modelo, apiKey, payload) => {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`;

  try {
    const respuesta = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      },
      body: payload,
      signal: AbortSignal.timeout(10000)
    });

    if (!respuesta.ok) {
      return { ok: false, status: respuesta.status };
    }

    const data = await respuesta.json();
    const textoRespuesta = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const limpia = textoRespuesta.replace(/[*."'`\n\r]/g, '').trim();

    const categoria = CATEGORIAS_VALIDAS.find(
      (cat) => cat.toLowerCase() === limpia.toLowerCase()
    );

    return categoria ? { ok: true, categoria } : { ok: false, status: 200 };
  } catch {
    return { ok: false, status: 'TIMEOUT' };
  }
};

const guardarEnCache = (clave, categoria) => {
  if (cacheCategorias.size >= 500) {
    cacheCategorias.clear();
  }
  cacheCategorias.set(clave, categoria);
};

const clasificarConGemini = async (texto) => {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return { resultado: null, motivo: 'Sin GEMINI_API_KEY' };

  const claveCache = texto.toLowerCase();
  if (cacheCategorias.has(claveCache)) {
    return {
      resultado: { categoria: cacheCategorias.get(claveCache), modelo: 'cache' },
      motivo: null
    };
  }

  const prompt = `Eres un clasificador de gastos personales en Ecuador.
Clasifica el siguiente gasto en UNA sola de estas categorías exactas:
${CATEGORIAS_VALIDAS.join(', ')}

Reglas:
- Responde ÚNICAMENTE con el nombre exacto de la categoría, sin puntos, comillas ni explicaciones.
- Ejemplos: "1 lavadora" -> Hogar, "parlantes" -> Tecnología, "telefono iphone 15" -> Tecnología, "plan de telefono" -> Servicios, "pastel" -> Alimentos, "acetaminofén" -> Otros.

Gasto: "${texto}"`;

  const payload = JSON.stringify({
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0,
      maxOutputTokens: 200
    }
  });

  const modeloPrincipal = process.env.GEMINI_MODEL || 'gemini-flash-lite-latest';

  // 1. Consulta directa al modelo principal en una sola petición
  const resPrincipal = await consultarModeloGemini(modeloPrincipal, apiKey, payload);
  if (resPrincipal.ok) {
    guardarEnCache(claveCache, resPrincipal.categoria);
    return {
      resultado: { categoria: resPrincipal.categoria, modelo: modeloPrincipal },
      motivo: null
    };
  }

  // 2. Solo si el principal falla, busca modelos alternativos disponibles
  let ultimoMotivo = `${modeloPrincipal}: ${resPrincipal.status}`;
  if (resPrincipal.status === 503 || resPrincipal.status === 429) {
    await esperar(400);
  }

  const descubiertos = (await obtenerModelosNuevos(apiKey))
    .filter((m) => m !== modeloPrincipal)
    .slice(0, 3);

  for (const modelo of descubiertos) {
    const resModelo = await consultarModeloGemini(modelo, apiKey, payload);
    if (resModelo.ok) {
      guardarEnCache(claveCache, resModelo.categoria);
      return {
        resultado: { categoria: resModelo.categoria, modelo },
        motivo: null
      };
    }
    ultimoMotivo = `${modelo}: ${resModelo.status}`;
  }

  return { resultado: null, motivo: ultimoMotivo };
};

const clasificarConPython = (texto, res) => {
  const raizProyecto = path.resolve(__dirname, '../../../');
  const carpetaIA = path.join(raizProyecto, 'ia_gastos');
  const scriptPython = path.join(carpetaIA, 'predecir.py');
  const pythonVenv = path.join(carpetaIA, '.venv', 'Scripts', 'python.exe');
  const ejecutablePython = fs.existsSync(pythonVenv) ? pythonVenv : 'python';

  execFile(
    ejecutablePython,
    [scriptPython, texto],
    {
      cwd: carpetaIA,
      encoding: 'utf8',
      timeout: 15000,
      env: { ...process.env, PYTHONIOENCODING: 'utf-8' }
    },
    (error, stdout) => {
      if (error) {
        const catRegla = clasificarPorReglas(texto);
        console.log(`[IA] Respaldo reglas -> ${catRegla}`);
        return res.json({
          status: 'success',
          categoria: catRegla,
          confianza: 85,
          fuente: 'fallback_reglas'
        });
      }

      try {
        const resultado = JSON.parse(stdout.trim());
        const categoriaRegla = clasificarPorReglas(texto);

        if ((resultado.confianza ?? 0) < 35 && categoriaRegla !== 'Otros') {
          console.log(`[IA] Respaldo híbrido -> ${categoriaRegla}`);
          return res.json({
            status: 'success',
            categoria: categoriaRegla,
            confianza: 85,
            fuente: 'hibrido_python_reglas'
          });
        }

        console.log(`[IA] Modelo Python -> ${resultado.categoria} (${resultado.confianza}%)`);
        return res.json({
          status: 'success',
          categoria: resultado.categoria,
          confianza: resultado.confianza,
          fuente: 'modelo_python'
        });
      } catch {
        const catRegla = clasificarPorReglas(texto);
        console.log(`[IA] Respaldo reglas -> ${catRegla}`);
        return res.json({
          status: 'success',
          categoria: catRegla,
          confianza: 85,
          fuente: 'fallback_reglas'
        });
      }
    }
  );
};

const predecirCategoria = async (req, res) => {
  const { texto } = req.body;

  if (!texto || typeof texto !== 'string' || !texto.trim()) {
    return res.status(400).json({
      status: 'error',
      message: 'Debes enviar el texto del gasto a clasificar.'
    });
  }

  const textoLimpio = texto.trim();
  const { resultado, motivo } = await clasificarConGemini(textoLimpio);

  if (resultado) {
    console.log(`[IA] Gemini (${resultado.modelo}) -> ${resultado.categoria}`);
    return res.json({
      status: 'success',
      categoria: resultado.categoria,
      confianza: 98,
      fuente: 'gemini_api'
    });
  }

  console.log(`[IA] Gemini no disponible (${motivo}), usando respaldo Python`);
  return clasificarConPython(textoLimpio, res);
};

module.exports = { predecirCategoria };
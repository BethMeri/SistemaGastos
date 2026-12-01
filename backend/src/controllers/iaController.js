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

const clasificarPorReglas = (texto) => {
  const t = texto.toLowerCase();
  if (/almuerzo|comida|desayuno|merienda|super|supermercado|restaurante|mcdonalds|eddy|cafe|pizza|hamburguesa|encebollado|bolon|pan/.test(t)) return 'Alimentos';
  if (/uber|taxi|gasolina|transporte|bus|pasaje|peaje|metrovia|indrive|parqueo/.test(t)) return 'Transporte';
  if (/luz|agua|internet|telefono|recarga|plan|gas|alicuota/.test(t)) return 'Servicios';
  if (/netflix|spotify|disney|prime|icloud|chatgpt|crunchyroll|suscripcion|membresia/.test(t)) return 'Suscripciones';
  if (/cine|juego|steam|diversion|pelicula|teatro|concierto|karaoke|arcade/.test(t)) return 'Entretenimiento';
  if (/celular|laptop|mouse|teclado|audifonos|cargador|cable|usb|webcam|pendrive|funda/.test(t)) return 'Tecnología';
  if (/lavadora|cloro|detergente|escoba|jabon|papel higienico|servilletas|almohada|sabanas|bombillo|foco/.test(t)) return 'Hogar';
  return 'Otros';
};

const clasificarConGemini = async (texto) => {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;

  const modelo = process.env.GEMINI_MODEL || 'gemini-3.8-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`;

  const prompt = `Eres un clasificador de gastos personales en Ecuador.
Clasifica el siguiente gasto en UNA sola de estas categorías exactas:
${CATEGORIAS_VALIDAS.join(', ')}

Reglas:
- Responde ÚNICAMENTE con el nombre exacto de la categoría, sin puntos, comillas ni explicaciones.
- Ejemplos: "1 lavadora" -> Hogar, "destornillador" -> Hogar, "acetaminofén" -> Otros, "5 laptops" -> Tecnología, "encebollado" -> Alimentos.

Gasto: "${texto}"`;

  const respuesta = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey
    },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0,
        maxOutputTokens: 150
      }
    }),
    signal: AbortSignal.timeout(5000)
  });

  if (!respuesta.ok) {
    const detalle = await respuesta.text();
    throw new Error(`HTTP ${respuesta.status}: ${detalle}`);
  }

  const data = await respuesta.json();
  const textoRespuesta = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  const limpia = textoRespuesta.replace(/[*."'`\n\r]/g, '').trim();

  const encontrada = CATEGORIAS_VALIDAS.find(
    (cat) => cat.toLowerCase() === limpia.toLowerCase()
  );

  return encontrada || null;
};

const clasificarConPython = (texto, res) => {
  const raizProyecto = path.resolve(__dirname, '../../../');
  const scriptPython = path.join(raizProyecto, 'ia_gastos', 'predecir.py');
  const pythonVenv = path.join(raizProyecto, 'ia_gastos', '.venv', 'Scripts', 'python.exe');
  const ejecutablePython = fs.existsSync(pythonVenv) ? pythonVenv : 'python';

  execFile(
    ejecutablePython,
    [scriptPython, texto],
    { encoding: 'utf8', timeout: 5000 },
    (error, stdout, stderr) => {
      if (error) {
        console.error('Error ejecutando IA Python, usando respaldo reglas:', stderr || error.message);
        return res.json({
          status: 'success',
          categoria: clasificarPorReglas(texto),
          confianza: null,
          fuente: 'fallback_reglas'
        });
      }

      try {
        const resultado = JSON.parse(stdout.trim());
        return res.json({
          status: 'success',
          categoria: resultado.categoria,
          confianza: resultado.confianza,
          fuente: 'modelo_python'
        });
      } catch (parseError) {
        console.error('Error leyendo respuesta JSON de Python:', stdout);
        return res.json({
          status: 'success',
          categoria: clasificarPorReglas(texto),
          confianza: null,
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

  try {
    const categoriaGemini = await clasificarConGemini(textoLimpio);
    if (categoriaGemini) {
      return res.json({
        status: 'success',
        categoria: categoriaGemini,
        confianza: 0.98,
        fuente: 'gemini_api'
      });
    }
  } catch (error) {
    console.warn('Gemini no disponible, usando respaldo Python:', error.message);
  }

  return clasificarConPython(textoLimpio, res);
};

module.exports = { predecirCategoria };
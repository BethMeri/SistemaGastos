const { execFile } = require('child_process');
const path = require('path');
const fs = require('fs');

const clasificarPorReglas = (texto) => {
  const t = texto.toLowerCase();
  if (/almuerzo|comida|desayuno|merienda|super|supermercado|restaurante|mcdonalds|eddy|cafe|pizza|hamburguesa|encebollado|bolon|pan/.test(t)) return 'Alimentos';
  if (/uber|taxi|gasolina|transporte|bus|pasaje|peaje|metrovia|indrive|parqueo/.test(t)) return 'Transporte';
  if (/luz|agua|internet|telefono|recarga|plan|gas|alicuota/.test(t)) return 'Servicios';
  if (/netflix|spotify|disney|prime|icloud|chatgpt|crunchyroll|suscripcion|membresia/.test(t)) return 'Suscripciones';
  if (/cine|juego|steam|diversion|pelicula|teatro|concierto|karaoke|arcade/.test(t)) return 'Entretenimiento';
  if (/celular|laptop|mouse|teclado|audifonos|cargador|cable|usb|webcam|pendrive|funda/.test(t)) return 'Tecnología';
  if (/cloro|detergente|escoba|jabon|papel higienico|servilletas|almohada|sabanas|bombillo|foco/.test(t)) return 'Hogar';
  return 'Otros';
};

const predecirCategoria = (req, res) => {
  const { texto } = req.body;

  if (!texto || typeof texto !== 'string' || !texto.trim()) {
    return res.status(400).json({
      status: 'error',
      message: 'Debes enviar el texto del gasto a clasificar.'
    });
  }

  const raizProyecto = path.resolve(__dirname, '../../../');
  const scriptPython = path.join(raizProyecto, 'ia_gastos', 'predecir.py');
  const pythonVenv = path.join(raizProyecto, 'ia_gastos', '.venv', 'Scripts', 'python.exe');
  const ejecutablePython = fs.existsSync(pythonVenv) ? pythonVenv : 'python';

  execFile(
    ejecutablePython,
    [scriptPython, texto.trim()],
    { encoding: 'utf8', timeout: 5000 },
    (error, stdout, stderr) => {
      if (error) {
        console.error('Error ejecutando IA Python, usando respaldo:', stderr || error.message);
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
          fuente: 'modelo_ia'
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

module.exports = { predecirCategoria };
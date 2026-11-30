import joblib

# Carga el modelo ya entrenado desde el archivo binario
modelo = joblib.load("clasificador_gastos.joblib")

def clasificar_gasto(texto, umbral_confianza=0.22):
    texto_limpio = texto.strip().lower()
    categoria = modelo.predict([texto_limpio])[0]
    probabilidades = modelo.predict_proba([texto_limpio])[0]
    confianza = max(probabilidades)

    # Si la IA duda mucho, lo manda a "Otros"
    if confianza < umbral_confianza:
        return "Otros", confianza * 100

    return categoria, confianza * 100

pruebas_reales = [
    "me compre un encebollado",
    "recarga de saldo",
    "pasaje de metrovia",
    "mensualidad de netflix",
    "cloro y detergente",
    "cargador nuevo para el celular",
    "entradas al cine",
    "copias e impresiones"
]

print("--- Clasificando gastos nuevos ---")
for gasto in pruebas_reales:
    cat, conf = clasificar_gasto(gasto)
    print(f"'{gasto}' -> {cat} ({conf:.1f}%)")
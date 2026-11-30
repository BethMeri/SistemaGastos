import json
import os
import sys
import joblib

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

ruta_modelo = os.path.join(os.path.dirname(__file__), "clasificador_gastos.joblib")
modelo = joblib.load(ruta_modelo)

def clasificar_gasto(texto, umbral_confianza=0.22):
    texto_limpio = texto.strip().lower()
    if not texto_limpio:
        return {"categoria": "Otros", "confianza": 0.0}

    categoria = modelo.predict([texto_limpio])[0]
    probabilidades = modelo.predict_proba([texto_limpio])[0]
    confianza = float(max(probabilidades))

    if confianza < umbral_confianza:
        return {
            "categoria": "Otros",
            "confianza": round(confianza * 100, 1),
        }

    return {
        "categoria": str(categoria),
        "confianza": round(confianza * 100, 1),
    }

if __name__ == "__main__":
    if len(sys.argv) > 1:
        frase = " ".join(sys.argv[1:])
        resultado = clasificar_gasto(frase)
        print(json.dumps(resultado, ensure_ascii=False))
    else:
        pruebas = [
            "me compré un encebollado",
            "recarga de saldo",
            "pasaje de metrovia",
            "mensualidad de netflix",
            "cloro y detergente",
            "cargador nuevo para el celular",
            "entradas al cine",
            "copias e impresiones",
        ]
        for gasto in pruebas:
            res = clasificar_gasto(gasto)
            print(f"'{gasto}' -> {res['categoria']} ({res['confianza']}%)")
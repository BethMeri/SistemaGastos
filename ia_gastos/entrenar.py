import json
from collections import Counter
import joblib
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, classification_report
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline

with open("dataset_gastos.json", "r", encoding="utf-8") as f:
    datos = json.load(f)

textos = [item["texto"].strip().lower() for item in datos]
categorias = [item["categoria"] for item in datos]

print(f"Total de ejemplos en el dataset: {len(datos)}")
print("--- Ejemplos por categoría ---")
for cat, cantidad in sorted(Counter(categorias).items()):
    print(f"  {cat}: {cantidad}")

X_train, X_test, y_train, y_test = train_test_split(
    textos,
    categorias,
    test_size=0.2,
    random_state=42,
    stratify=categorias,
)

palabras_vacias = [
    "de", "del", "la", "el", "en", "y", "a", "para", "con", "al", "e",
    "un", "una", "unos", "unas", "los", "las", "por", "mi", "mis",
    "me", "compre", "pague", "gaste", "pedi"
]

modelo = Pipeline([
    ("tfidf", TfidfVectorizer(ngram_range=(1, 2), stop_words=palabras_vacias, strip_accents="unicode")),
    ("clf", LogisticRegression(max_iter=1000)),
])

# 1. Evaluar precisión con el examen (80/20)
modelo.fit(X_train, y_train)
y_pred_test = modelo.predict(X_test)
precision = accuracy_score(y_test, y_pred_test)
print(f"\nPrecisión global en prueba: {precision * 100:.1f}%\n")

print("--- Detalle del examen (X_test) ---")
for texto, real, pred in zip(X_test, y_test, y_pred_test):
    marca = "✅" if real == pred else "❌"
    print(f"{marca} '{texto}' -> Real: {real} | IA dijo: {pred}")

print("\n--- Reporte de clasificación ---")
print(classification_report(y_test, y_pred_test, zero_division=0))

# 2. Reentrenar con el 100% del dataset para guardar el modelo final
modelo.fit(textos, categorias)
joblib.dump(modelo, "clasificador_gastos.joblib")
print("Modelo final entrenado con el 100% de ejemplos y guardado correctamente.")
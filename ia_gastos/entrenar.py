import json
from collections import Counter
import joblib
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix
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
    "me", "compre", "compré", "pague", "pagué", "gaste", "gasté", "pedi", "pedí"
]
modelo = Pipeline([
    ("tfidf", TfidfVectorizer(ngram_range=(1, 2), stop_words=palabras_vacias)),
    ("clf", LogisticRegression(max_iter=1000)),
])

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

etiquetas = modelo.classes_
matriz = confusion_matrix(y_test, y_pred_test, labels=etiquetas)
print("--- Matriz de confusión (Filas = Real | Columnas = Predicho) ---")
print("Orden:", list(etiquetas))
print(matriz)

joblib.dump(modelo, "clasificador_gastos.joblib")

pruebas = ["pan", "helado", "funda de celular", "fundas de basura", "bus", "netflix"]

predicciones = modelo.predict(pruebas)
probabilidades = modelo.predict_proba(pruebas)

print("\n--- Resultados de prueba ---")
for texto, pred, probs in zip(pruebas, predicciones, probabilidades):
    confianza = max(probs) * 100
    print(f"'{texto}' -> {pred} ({confianza:.1f}%)")
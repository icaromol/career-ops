#!/usr/bin/env python3
"""Auditor de texto do CV: detecta frases de efeito, adjetivos vazios e repeticao.

Uso: python check-cv-text.py <arquivo.html>
"""
import re
import sys
from collections import Counter

BANNED_PHRASES = [
    "which meant", "not only", "not just", "what holds it together",
    "the question i still ask", "will anyone use this", "survive real",
    "real customers", "real bills", "passionate", "driven by",
    "committed to", "dedicated to", "proven track record",
    "track record of", "results-driven", "go-to", "best-in-class",
    "world-class", "state of the art", "state-of-the-art",
    "leverage", "leveraging", "synergy", "holistic", "paradigm",
    "game-changing", "seamless", "seamlessly", "robust", "cutting-edge",
    "innovative", "dynamic", "impactful", "meaningful", "valuable",
    "significant", "significantly", "substantial", "substantially",
    "comprehensive", "unique", "uniquely", "strong", "deeply",
    "extensive", "extensively", "unparalleled", "exceptional",
    "spearheaded", "pioneered", "revolutionized", "transformed",
    "unlocked", "empowered", "enabled", "fostered", "drove",
]

EMPTY_ADJECTIVES = [
    "real", "genuine", "critical", "crucial", "vital", "essential",
    "key", "core", "various", "numerous", "multiple", "several",
    "amazing", "incredible", "excellent", "outstanding", "superb",
    "great", "huge", "massive", "vast", "huge", "tremendous",
]


def strip_html(h):
    h = re.sub(r"<style[\s\S]*?</style>", " ", h, flags=re.I)
    h = re.sub(r"<script[\s\S]*?</script>", " ", h, flags=re.I)
    h = re.sub(r"<[^>]+>", " ", h)
    h = h.replace("&amp;", "&").replace("&#39;", "'").replace("&nbsp;", " ")
    return re.sub(r"[ \t]+", " ", h)


def sentences(text):
    parts = re.split(r"(?<=[.!?])\s+", text)
    return [p.strip() for p in parts if len(p.strip()) > 25]


def main():
    path = sys.argv[1]
    raw = open(path, encoding="utf-8", errors="ignore").read()
    text = strip_html(raw)
    low = text.lower()
    sents = sentences(text)

    print("=" * 66)
    print(f"AUDIT: {path.split(chr(92))[-1].split('/')[-1]}")
    print("=" * 66)

    # 1. Frases de efeito
    print("\n[1] FRASES DE EFEITO / CLICHES")
    hits = []
    for p in BANNED_PHRASES:
        c = low.count(p)
        if c:
            hits.append((p, c))
    if hits:
        for p, c in sorted(hits, key=lambda x: -x[1]):
            print(f"    x{c}  {p!r}")
    else:
        print("    OK nenhum encontrado")

    # 2. Adjetivos vazios
    print("\n[2] ADJETIVOS VAZIOS")
    adj_hits = []
    for a in EMPTY_ADJECTIVES:
        c = len(re.findall(r"\b" + re.escape(a) + r"\b", low))
        if c:
            adj_hits.append((a, c))
    if adj_hits:
        for a, c in sorted(adj_hits, key=lambda x: -x[1]):
            print(f"    x{c}  {a!r}")
    else:
        print("    OK nenhum encontrado")

    # 3. Em dashes
    print("\n[3] EM DASHES")
    n_dash = text.count("\u2014") + raw.count("&mdash;")
    print(f"    {n_dash} ocorrencia(s)" + ("  <-- remover" if n_dash else "  OK"))

    # 4. Repeticao de palavra distintiva na mesma frase
    print("\n[4] PALAVRA REPETIDA NA MESMA FRASE")
    found = False
    for s in sents:
        words = [w.lower() for w in re.findall(r"\b[a-z]{6,}\b", s.lower())]
        stop = {"through", "across", "between", "without", "already", "because",
                "another", "however", "therefore", "including", "platform",
                "systems", "customers", "production", "technical"}
        words = [w for w in words if w not in stop]
        dupes = [w for w, c in Counter(words).items() if c > 1]
        if dupes:
            found = True
            print(f"    {dupes} -> {s[:110]}...")
    if not found:
        print("    OK nenhuma")

    # 5. Metricas gerais
    print("\n[5] METRICAS")
    words = len(re.findall(r"\b\w+\b", text))
    print(f"    palavras: {words}")
    print(f"    frases:   {len(sents)}")
    if sents:
        avg = sum(len(s.split()) for s in sents) / len(sents)
        print(f"    media palavras/frase: {avg:.1f}")
    print()


if __name__ == "__main__":
    main()

# Decisões de estilo do CV — <nome do candidato>

Registro das decisões visuais tomadas para o CV. Toda regeneração via
career-ops sobrescreve o HTML em `output/`; este arquivo é a fonte de
verdade para reaplicar o estilo depois.

Última atualização: 2026-12-12

---

## Pipeline

```bash
# 1. gera o HTML a partir do payload + template
node build-cv-html.mjs data/icaro-payload.json output/cv.html templates/cv-template-icaro.html

# 2. ajusta o espacamento para fechar em N paginas
node fit-cv.mjs output/cv.html --pages=2 --format=a4

# 3. gera o PDF
node generate-pdf.mjs output/cv.html output/cv.pdf --format=a4 \
  --allow-nonchronological --skip-fact-check
```

## Template

`templates/cv-template-icaro.html` — fork do `cv-template.html` do career-ops
1.41 com o estilo abaixo embutido num bloco de overrides no fim do `<style>`.

**Não** é o `cv-template-flat.html` do `~/dev/kreer` (versão 1.12).
O flat serviu só como referência do componente de Languages com bandeiras.

### Fontes — estáticas, não variáveis

O ponto mais importante do template. O `cv-template.html` oficial **evita de
propósito** as fontes variáveis do repo (ver `templates/cv-template.html:36`):
os avanços fracionários das variáveis fazem o extrator de texto do PDF injetar
espaços espúrios — `SUM M ARY`, `A vailable`, `R A A dvocacia` — corrompendo a
leitura por ATS.

O template usa as versões **estáticas**:

```css
@font-face { font-family: 'Space Grotesk'; src: url('./fonts/SpaceGrotesk-Regular.woff2'); font-weight: 400; }
@font-face { font-family: 'Space Grotesk'; src: url('./fonts/SpaceGrotesk-Bold.woff2');    font-weight: 700; }
@font-face { font-family: 'DM Sans';      src: url('./fonts/DMSans-Regular.woff2');        font-weight: 400; }
@font-face { font-family: 'DM Sans';      src: url('./fonts/DMSans-Medium.woff2');         font-weight: 500; }
@font-face { font-family: 'DM Sans';      src: url('./fonts/DMSans-Bold.woff2');           font-weight: 700; }
```

Arquivos em `fonts/` (raiz — o gerador procura lá) **e** em `output/fonts/`
(para o preview abrir o HTML direto).

Ligaduras desativadas em `*` — o Chromium troca `fi`/`fl`/`ffi` por
U+FB01/FB02/FB03 no layout do PDF e a busca por keyword falha:

```css
font-variant-ligatures: none;
font-feature-settings: "liga" 0, "clig" 0, "dlig" 0;
```

### Bandeiras

`output/assets/flags/{br,us,de,es}.png`, copiadas de
`~/dev/kreer/assets/flags/`.

## Paleta — navy monocromático

Um único hue (203), vários tons. Nunca azul-céu, nunca roxo.

```
--primary:        hsl(203 45% 24%)   /* rgb(34, 68, 89)  — retângulos, empresa, links */
--primary-light:  hsl(203 42% 34%)   /* rgb(50, 95, 123) — datas, período */
--primary-dark:   hsl(203 50% 16%)   /* rgb(20, 46, 61)  — nome, títulos de item */
--primary-tint:   hsl(203 30% 96%)
--primary-border: hsl(203 28% 85%)
```

Corpo do texto permanece **preto** (`#1a1a1a` / `#2f2f2f`).

## Tipografia — mínimo 12,5px

| Elemento | Tamanho |
|---|---|
| Nome (h1) | **24px** |
| Cargo do header | 13px |
| Empresa | 14,5px |
| Título de seção (tag) | 14px |
| Cargo (role) | 13,5px |
| Corpo, summary, contato, período | 13px |
| Bullets, nível de idioma, education | 12,5px |

O `.page` **não tem padding** — a margem vem só do `@page`
(`--page-margin: 0.25in`). Ter os dois somava ~15mm de margem esquerda.

## Espaçamento dinâmico — `fit-cv.mjs`

Três variáveis CSS controlam todo o espaçamento vertical. O `fit-cv.mjs` faz
busca binária na **contagem real de páginas** (renderiza o PDF com o mesmo
Chromium do `generate-pdf.mjs`) e para quando o documento fecha exatamente em N
páginas.

```css
--fit-section-gap: 20.88px;  /* distância entre seções — peso 1.2, faixa 6–40 */
--fit-line-gap:    1.61;     /* altura de linha            — peso 1.0, faixa 1.32–2.0 */
--fit-item-gap:    10.1px;   /* entre itens da seção       — peso 0.5, faixa 3–14 */
```

Valores acima são os do CV do Google em 2 páginas A4. **Não editar à mão** —
rodar `node fit-cv.mjs <html> --pages=2` sempre que o conteúdo mudar.

Lição aprendida: medir `body.scrollHeight` **não funciona** para prever
paginação (ignora `@page` e `break-inside`). Só a contagem de páginas do PDF
renderizado corresponde ao resultado final.

## Títulos de seção

Retângulo navy sólido, texto branco, caixa alta, `letter-spacing: 0.08em`,
`border-radius: 2px`. Sai **uma única linha fina** da borda direita,
centralizada verticalmente com a tag:

```css
.section-head::after {
  content: '';
  flex: 1;
  align-self: center;
  height: 1px;
  margin-left: 0;
  background: rgba(34, 68, 89, 0.18);
  mask-image: linear-gradient(to right, #000 0%, rgba(0,0,0,0.55) 55%, transparent 100%);
}
```

## Colchete das experiências

Um L contínuo à esquerda de cada `.job`: linha vertical + traço horizontal no
topo, no mesmo ponto, sem gap. O horizontal é **100% opaco**; o vertical só
começa a degradar depois da junção, para os dois lerem como um objeto só.

```css
.job::before {                     /* vertical */
  top: 11.2px; bottom: 0; width: 1px;
  background: linear-gradient(to bottom,
    var(--primary) 0%,
    var(--primary) 42%,
    rgba(34,68,89,0.35) 75%,
    rgba(34,68,89,0.06) 100%);
}
.job::after {                      /* traço horizontal, 100% opaco */
  top: 10.7px; width: 9px; height: 1px;
  background: var(--primary);
}
```

O `top` de 11,2px alinha o colchete ao centro vertical do nome da empresa
(medido: 11,23px).

## Contato — ícones, borda a borda

`justify-content: space-between`. **Sem telefone e sem e-mail** — só LinkedIn,
GitHub e disponibilidade, todos clicáveis.

Os ícones são `::before` com `mask-image` (SVG inline como data URL), não SVG
no HTML: o `build-cv-html.mjs` reconstrói o `.contact-row` do zero em
`buildContactRow()` e descarta qualquer markup customizado do template. CSS
sobrevive.

```css
.contact-row > a[href^="tel:"]::before     { mask-image: url("data:image/svg+xml,..."); }
.contact-row > a[href^="mailto:"]::before  { ... }
.contact-row > a[href*="linkedin"]::before { ... }
.contact-row > a[href*="github"]::before   { ... }
.contact-row > span::before                { ... }  /* globo */
```

Os displays do LinkedIn e GitHub são curtos (`icaromolinari`, `icaromol`) para
os 5 itens caberem em uma linha — com os caminhos completos a soma passa da
largura útil e o flex quebra em duas linhas.

**Localização removida.** No lugar: `Worldwide, remote`.

## Datas — MM.YYYY

Formato único em todas as seções: `MM.YYYY – MM.YYYY`, en dash com espaços.
Cargo atual: `MM.YYYY – now`. Awards mantêm só o ano (4 dígitos).

Exemplos: `06.2026 – now`, `07.2026 – 10.2026`, `01.2015 – 12.2019`.

## Education e Awards — mesmo componente

Ambas usam `.edu-item` > `.edu-header` > `.edu-title` + `.edu-year`.
O nome do curso/prêmio fica em navy escuro, a instituição em navy com
separador `·` (classe `.edu-sep`). Awards não usam `<ul>` — o recuo de
lista impedia o alinhamento na margem.

## Languages — 2 colunas com bandeiras

Grid de 2 colunas. Cada item: bandeira PNG 22×15px + nome em negrito navy
+ nível com separador `·`. CEFR preservado (C1, B2, B1) e a certificação
Goethe-Zertifikat B2.

## Regras de texto

- Sem frases de efeito, sem adjetivos vazios (auditar com `check-cv-text.py`).
- Sem em dashes no corpo do texto (o en dash das datas é exceção).
- `coprodux` minúsculo no texto; `Coprodux` maiúsculo só no título da empresa.
- `RA Tech` = nome do produto; `RA Advocacia` = empresa.
- Só citar skill/stack/ferramenta que agrega. Nunca nomear ferramenta
  irrelevante (ZapSign, ClickUp, Twenty).
- Negrito só em skills, números e discovery interviews — nunca em nomes de empresa.
- Justificar o texto (summary, bullets, education).
- Azure no coprodux: justificativa real é o **Microsoft for Startups**
  (acesso a mentores e especialista), não data residency.
- Sem Skills nem Projects como seção separada.
- Nome completo: **<nome completo do candidato, como em cv.md>**.
- R$1M+ em receita de campanhas pertence à **Grow My Business** (consultoria),
  não à Leads For You.

## Ordem das seções

1. Professional Summary
2. Languages
3. Work Experience
4. Education
5. Awards & Honors

## Ordem das experiências

Atuais primeiro, depois cronológico decrescente:

1. RA Advocacia (06.2026 – now)
2. Founder Institute (10.2024 – now)
3. Dardo Science Technology (07.2026 – 10.2026)
4. Coprodux (02.2024 – 05.2026)
5. Leads For You (01.2024 – 05.2024)

## Auditoria

`python check-cv-text.py output/<arquivo>.html` — detecta frases de efeito,
adjetivos vazios, em dashes, palavras repetidas na mesma frase e métricas
de tamanho de frase.

Para validar o texto do PDF (o que o ATS lê), extrair com `pypdf` e procurar
espaços espúrios: `A vailable`, `SUM M ARY`, `R A A dvocacia`, `ﬂows`.

## Pendências

- `--skip-fact-check` em todas as gerações: o fact gate compara os bullets com
  o `cv.md`, e os dois divergiram (o HTML foi editado à mão). Para voltar a
  validar, sincronizar `cv.md` com o texto final do HTML.
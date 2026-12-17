# HTML report

The report is one self-contained HTML file. Tailwind and Mermaid come from CDNs. Use Mermaid for graphs (calls, dependencies, sequences). Use plain `div` elements and inline SVG for the other diagrams. Mix them, so that the diagrams do not all look the same.

## Scaffold

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Architecture review for {{repo name}}</title>
    <script src="https://cdn.tailwindcss.com"></script>
    <script type="module">
      import mermaid from "https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.esm.min.mjs";
      mermaid.initialize({ startOnLoad: true, theme: "neutral", securityLevel: "loose" });
    </script>
    <style>
      .seam { stroke-dasharray: 4 4; }
      .leak { stroke: #dc2626; }
      .deep { background: linear-gradient(135deg, #0f172a, #1e293b); }
    </style>
  </head>
  <body class="bg-stone-50 text-slate-900 font-sans">
    <main class="max-w-5xl mx-auto px-6 py-12 space-y-12">
      <header>...</header>
      <section id="candidates" class="space-y-10">...</section>
      <section id="top-recommendation">...</section>
    </main>
  </body>
</html>
```

## Header

The repo name, the date and a short legend: a solid box is a module, a dashed line is a seam, a red arrow is a leak, a thick dark box is a deep module. No introduction. Start with the candidates.

## Candidate card

The diagrams do most of the work. Keep the text short. Each candidate is one `<article>`:

- **Title**: names the deepening. Example: "Merge the Order intake modules".
- **Badges**: the recommendation (`Strong` in emerald, `Worth exploring` in amber, `Speculative` in slate), and the kind of each dependency (`in-process`, `local stand-in`, `remote, ours`, `remote, not ours`).
- **Files**: a list in `font-mono text-sm`.
- **Before and after diagram**: two columns, side by side. This is the main part of the card.
- **Problem**: one sentence. What is wrong.
- **Solution**: one sentence. What changes.
- **Gains**: bullets of at most 6 words. Example: "Tests use one interface."
- **ADR note**, if one applies: one line in an amber box.

If a diagram needs a paragraph to explain it, draw it again.

## Diagram types

Choose the type that fits each candidate.

- **Mermaid graph.** For "X calls Y calls Z". Put it in a white card with a border. Use `classDef` to make leak edges red and the deep module dark. A sequence diagram fits "before: 6 round trips, after: 1".
- **Boxes and arrows.** Modules as `div` elements, arrows as inline SVG over a `relative` container. Use this when the "after" must show one thick deep module with faded internals.
- **Cross-section.** Stacked bands (`h-12 border-l-4`) for the layers that a call goes through. Before: many thin layers. After: one thick band.
- **Size bars.** Two bars for each module: interface size and implementation size. Shallow: the bars are almost equal. Deep: the interface bar is short.
- **Collapsed call tree.** Before: nested boxes for the calls. After: one box with the calls faded inside it.

## Style

- Keep it calm, like an editorial page, not a dashboard. Use much white space.
- Use one accent color (emerald or indigo), red for leaks and amber for warnings.
- Keep each diagram near 320px high, so that before and after fit side by side.
- Use `text-xs uppercase tracking-wider` for module labels in diagrams.
- Use no scripts other than the Tailwind and Mermaid CDN scripts.

## Top recommendation

One larger card: the candidate name, one sentence that says why, and a link to its card.

## Words

Use the words from the `module-design` skill exactly. Do not write "component", "service" or "unit" for module, "API" for interface, or "layer" or "wrapper" when you mean module.

Write each gain in those words. Example: "Locality: bugs stay in one module." "Leverage: one interface, many callers." Do not write "easier to maintain" or "cleaner code".

## Source

Matt Pocock, `improve-codebase-architecture/HTML-REPORT.md` (github.com/mattpocock/skills at commit `0cf239c`, MIT). Rewritten in our own words.

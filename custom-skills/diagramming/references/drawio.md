# draw.io file format

A `.drawio` file is XML with an `<mxfile>` root. Write it uncompressed, as UTF-8.

## File

```xml
<mxfile host="Claude">
  <diagram id="d2" name="D2 Checkout flow">
    <mxGraphModel grid="1" gridSize="10">
      <root>
        <mxCell id="0"/>
        <mxCell id="1" parent="0"/>
        <!-- boxes and arrows here, each with parent="1" -->
      </root>
    </mxGraphModel>
  </diagram>
</mxfile>
```

Cells `0` and `1` are always there. Cell `0` is the root, and cell `1` is the default layer.

## A box

```xml
<mxCell id="cart-open" value="Cart (open)" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1">
  <mxGeometry x="40" y="40" width="160" height="70" as="geometry"/>
</mxCell>
```

A state is a box. Other shapes: `shape=cylinder3;` for a store, `swimlane;` for a group with a title, `shape=note;` for a note. A cell inside a `swimlane` uses the swimlane's id as `parent`, and its `x` and `y` are relative to the swimlane.

## An arrow

```xml
<mxCell id="cart-open-to-sending" value="click: Buy" style="edgeStyle=orthogonalEdgeStyle;rounded=0;html=1;endArrow=classic;" edge="1" parent="1" source="cart-open" target="cart-sending">
  <mxGeometry relative="1" as="geometry"/>
</mxCell>
```

`value` is the edge label, in the format `<kind>: <name>` (see "States and edges" in `../SKILL.md`). Each edge has a label.

## Rules

- Give each cell a unique, readable `id`, such as `cart-open`.
- Escape `&`, `<` and `>` in `value` as `&amp;`, `&lt;` and `&gt;`.
- Use `dashed=1;` for a seam, and `strokeColor=#b85450;` for a problem, such as a leak.
- Put a series (D3.1, D3.2) in one file, with one `<diagram>` page for each step. Name each page with its number.
- After you write the file, parse it as XML to check it. Then open it.

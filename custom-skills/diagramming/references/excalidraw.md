# Excalidraw file format

An `.excalidraw` file is JSON. Write it as UTF-8.

## File

```json
{
  "type": "excalidraw",
  "version": 2,
  "source": "https://excalidraw.com",
  "elements": [],
  "appState": { "viewBackgroundColor": "#ffffff", "gridSize": 20 },
  "files": {}
}
```

## A box with a label

A state is a labeled box. It is two elements: a `rectangle` and a `text` element. The text points to the box with `containerId`. The box lists the text in `boundElements`.

```json
{
  "id": "box-cart", "type": "rectangle",
  "x": 0, "y": 0, "width": 160, "height": 70, "angle": 0,
  "strokeColor": "#1e1e1e", "backgroundColor": "#a5d8ff",
  "fillStyle": "solid", "strokeWidth": 2, "strokeStyle": "solid",
  "roughness": 1, "opacity": 100, "roundness": { "type": 3 },
  "groupIds": [], "frameId": null, "seed": 1001, "version": 1, "versionNonce": 1,
  "isDeleted": false, "locked": false, "link": null, "updated": 1,
  "boundElements": [
    { "type": "text", "id": "box-cart-label" },
    { "type": "arrow", "id": "arrow-cart-checkout" }
  ]
},
{
  "id": "box-cart-label", "type": "text",
  "x": 10, "y": 22, "width": 140, "height": 25, "angle": 0,
  "strokeColor": "#1e1e1e", "backgroundColor": "transparent",
  "fillStyle": "solid", "strokeWidth": 1, "strokeStyle": "solid",
  "roughness": 1, "opacity": 100, "roundness": null,
  "groupIds": [], "frameId": null, "seed": 1002, "version": 1, "versionNonce": 2,
  "isDeleted": false, "locked": false, "link": null, "updated": 1,
  "boundElements": null,
  "text": "Cart (open)", "originalText": "Cart (open)",
  "fontSize": 20, "fontFamily": 5, "lineHeight": 1.25,
  "textAlign": "center", "verticalAlign": "middle",
  "containerId": "box-cart", "autoResize": true
}
```

## An arrow between two boxes

`points` are relative to the arrow's `x` and `y`. The first point is `[0, 0]`. Each binding names a box and a `fixedPoint`: `[1, 0.5]` is the middle of the right side, `[0, 0.5]` is the middle of the left side. Both boxes list the arrow in their `boundElements`.

```json
{
  "id": "arrow-cart-checkout", "type": "arrow",
  "x": 160, "y": 35, "width": 120, "height": 0, "angle": 0,
  "strokeColor": "#1e1e1e", "backgroundColor": "transparent",
  "fillStyle": "solid", "strokeWidth": 2, "strokeStyle": "solid",
  "roughness": 1, "opacity": 100, "roundness": { "type": 2 },
  "groupIds": [], "frameId": null, "seed": 1003, "version": 1, "versionNonce": 3,
  "isDeleted": false, "locked": false, "link": null, "updated": 1,
  "boundElements": [],
  "points": [[0, 0], [120, 0]],
  "startBinding": { "elementId": "box-cart", "fixedPoint": [1, 0.5], "mode": "orbit" },
  "endBinding": { "elementId": "box-checkout", "fixedPoint": [0, 0.5], "mode": "orbit" },
  "startArrowhead": null, "endArrowhead": "arrow"
}
```

Each edge needs a label, in the format `<kind>: <name>` (see "States and edges" in `../SKILL.md`). To label an arrow, add a `text` element with `containerId` set to the arrow id, and add it to the arrow's `boundElements`.

## Rules

- Give each element a unique, readable `id`, such as `box-cart`. Give each element a different `seed`.
- Put boxes on a grid with gaps of at least 100 between them, so the arrows do not cross the labels.
- Use `strokeStyle: "dashed"` for a seam, and `strokeColor: "#e03131"` for a problem, such as a leak.
- After you write the file, parse it as JSON to check it. Then open it.

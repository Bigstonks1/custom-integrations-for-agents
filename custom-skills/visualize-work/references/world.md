# The world file

`.visualize-work/world.json` holds one world. It has data only, and no code. The start worlds are complete examples.

```json
{
  "title": "The Harbour",
  "about": "Each agent is a docker. A change goes from the warehouse to the ship.",
  "style": { "sky": "#cfe0ea", "floor": "#c9bfa8", "line": "#bdb29a", "ink": "#1d2a33", "paper": "#fbfaf5", "accent": "#b8361f" },
  "worker": { "name": "docker", "hat": "helmet", "hatColour": "#f0b429" },
  "show": { "agents": "project", "detail": "work" },
  "size": [21, 13],
  "door": [20, 12],
  "stations": [
    { "id": "crane", "label": "Crane", "means": "Changes files", "at": [9, 1], "size": [3, 1],
      "does": ["edit"], "busy": "sparks",
      "blocks": [[0, 0, 0, 3, 1, 0.4, "#29343b"], [1.2, 0.3, 0.4, 0.4, 0.4, 2.2, "#e2703a"], [0.2, 0.4, 2.6, 2.6, 0.2, 0.2, "#e2703a"]] }
  ],
  "belts": [["warehouse", "crane"]]
}
```

| Field | Meaning |
|---|---|
| `style` | Six colours: the background, the floor, its second tile, the text, the panel, and "waits for you" |
| `worker.hat` | `none`, `cap`, `chef` or `helmet` |
| `show.agents` | `project`, or `all` for each session on this machine |
| `show.detail` | `work`, or `tools` to show only the names of tools |
| `size` | The floor, in cells. One worker needs one cell. |
| `door` | The free cell where workers come in and go out. Use the front corner. |
| `belts` | Lines on the floor that show the usual order. Leave it empty if there is no order. |

## Stations

| Field | Meaning |
|---|---|
| `at`, `size` | The back corner, and the cells that it uses |
| `does` | The activities that happen here. Without it, each activity fits. |
| `code` | The folders that belong here, for example `["src/api"]`. `"."` is the files at the top of the repo. |
| `means` | One sentence for the user. It says what the place stands for. |
| `busy` | What it shows while somebody works there: `steam`, `sparks`, `blink` or `none` |

**The first station that fits wins.** So put the stations with `code` before the ones without it. An agent that thinks stays where it is.

The activities:

| Activity | The agent |
|---|---|
| `read` | reads or searches the code |
| `edit` | changes files |
| `test` | runs tests, linters or a build |
| `run` | runs another command |
| `web` | searches or opens the web |
| `plan` | plans, or loads a skill |
| `delegate` | starts or messages another agent |
| `ship` | commits, pushes or opens a pull request |
| `tool` | uses another tool |
| `wait` | waits for its own agents or a timer |
| `ask` | waits for the user |
| `rest` | finished its turn |

Each activity needs a station without `code`, because the page does not always know the file. One station can take two or more activities.

## Blocks

A station is made of boxes: `[x, y, z, width, depth, height, "#colour"]`. The numbers are cells, and they start at the back corner of the station. `z` is the height above the floor.

```
        back corner (0,0)
             /\
     y  <---/  \--->  x
           /    \
   the user sees the side with the larger y, the side with the larger x, and the top
```

- A worker is 1.2 high. A counter is 0.8, a shelf is 2, and a house is 1 to 2.5.
- Make the shape first, with 2 to 4 large boxes. Then add 2 to 5 small ones that say what it is: a pan, a sign, a flag.
- Put details on the top, or on the side with the larger y. The user cannot see the other sides.
- Do not let boxes go through each other. The page cannot draw them in the correct order.
- Use 5 to 7 colours in the whole world. Give the place that waits for the user the `accent` colour.

## The floor

- Leave two free rows in front of each station (larger `y`). Workers stand there, and other workers walk there.
- Put high stations at the back (small `x` and `y`). In front, they hide workers.
- Put the place for `ask` near the front, where nothing hides it.
- Put the steps in the order of the work, so that a usual change goes in one direction.
- Use 7 to 14 stations. With more, the labels cover each other.

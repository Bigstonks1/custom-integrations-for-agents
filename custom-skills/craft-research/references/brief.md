# Craft brief

One file for each craft. The name of the file is the topic: small letters, digits and "-", for example `line-charts.md`. Write in STE. Keep it to one page.

```markdown
# Craft: <the craft, for this task>

**For:** <who uses the result, and where>
**Looked at:** <installed skills that you read, and how many pages you opened>

## Rules

### line-charts-1: <the rule, as one instruction>
**Source:** standard: [<name>](<link>), <what it says>
**Check:** <what to do, and what you see if it passes>

### line-charts-2: <the next rule>
...

## How to look at it

`<the command or tool that makes the result visible>`

- <What to look for, and what a weak result shows>

## Good examples

- [<work>](<link>): <what makes it good, that the rules do not say>

## Not settled

- <Where good sources disagree, or what you could not find. Or: None.>
```

- **The id** is the topic, "-" and a number. A ticket names a rule by its id, so do not change an id later.
- **Source** starts with its kind: `standard:`, `study:`, `expert:`, `example:` or `skill:`. The first four need a link. For `skill:`, name the skill and its file in backticks.
- **Check** names an action and a result that a person can see or measure. Words such as "looks good", "is clear" or "feels modern" are not a result.

- **A number that no source gives** has "our limit" next to it.
- **Good examples** has 1 to 3 works, each with a link, or a file of the project or of a skill in backticks.

- **How to look at it** says how an agent sees the whole result, and not only one number. A result that nobody can look at gets no second try.

| The result | How an agent looks at it |
|---|---|
| Sound | Record or render it to a WAV file. Then run `node <craft-research folder>/look-sound.mjs <sound.wav> <picture.png>`, and open the picture. Look for the shape of the line, levels that never change, sudden gaps, and notes that cover each other. |
| A page or a chart | Screenshots at the size of a phone and of a laptop, with real data and with no data |
| Movement | 6 to 10 frames of the movement, next to each other in one picture |
| Text | The final text where its reader sees it, for example in the terminal or on the page |

A picture of a sound shows what is in it. It does not say if the sound is good.

| Weak | Strong |
|---|---|
| Use good contrast. Check: the text is readable. | Give body text a contrast of 4.5:1 or more. Check: measure each text color on its background. |
| Keep the chart simple. Check: it looks clean. | Put the name of a line at its end when there are 4 lines or fewer. Check: open the page. Each name touches its line, and there is no legend. |

## Look note

The builder writes this note after the rules pass:

```markdown
**Files:** `<picture before>`, `<picture after>`
**Saw:** <what the whole result shows, compared with one of the good examples>
**Weakest:** <the one thing that makes it dull, hard to use or not finished>
**Changed:** <what you did about it, and what the second look shows. Or: none: <reason>>
```

The paths start in the folder of the note. Check it: `node <craft-research folder>/check.mjs --look <note.md>`.

## The script

`node <craft-research folder>/check.mjs <brief.md> ...` finds a missing section, a rule with no source or check, and a check that is an opinion. It also counts the rules. With `--links`, it opens each link, and refuses a page that does not exist.

It cannot see if the source says what the rule says. Open a sample of the links yourself.

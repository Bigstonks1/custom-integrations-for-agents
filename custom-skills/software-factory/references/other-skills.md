# Other skills in a run

Other skills ask the user before they start subagents, write files or commit. In a run, the user answered in the setup. Give the answer from this table, and do not ask again. This is true only for the choices that the setup named. A step that cannot be undone still needs the user.

A skill with `disable-model-invocation: true` cannot be started with the Skill tool. Read its file, and follow it. These are `grill-with-docs`, `improve-codebase-architecture`, `qa`, `self-improve`, `create-verification-skill`, `statechart`, `feature-map` and `maintain-feature-map`.

| Skill | What it asks | Answer in a run |
|---|---|---|
| `asking-the-user` | How many subagents | The number in `subagents` for that stage. Open each place with `F agent`. |
| `grilling` | The decisions, the last confirmation | Ask the user. Grilling is the part where the user is there. Its confirmation also approves `spec.md`, not the plan. |
| `grilling`, `diagramming` | The diagram method | The setup asked it: `diagrams`. If it is `off`, use plain text in the grilling. |
| `grill-with-docs` | A yes to a term or an ADR | Ask the user, as it says. Write in the run worktree, and commit there. |
| `improve-codebase-architecture` | Which candidate to explore | Do not start it in a run: it needs the user. The final review brief does the small version. |
| `craft-research` | Which crafts | If the user decides `crafts`, ask one time. If not, choose. Record it with `F topics`. |
| `craft-research` | How many subagents, and where the brief goes | `subagents.research`, and `.factory/runs/<run>/craft/`. At the end, offer in `summary.md` to keep a useful brief in `docs/craft/`. |
| `ab-test` | Direction and pick | If the user decides `design`, ask and wait. If not, choose both, and write the reason. The user can see them in the report. |
| `ab-test` | How many versions to build | One. It becomes tickets. Skip its steps 5 and 6. |
| `ab-test` | Where the files go | The prototype worktree in `.factory/runs/<run>/ab-test/<slug>/`, and the saved result in `.factory/runs/<run>/ab-test/<slug>.md` |
| `statechart` | A yes before it installs a tool | The setup named the downloads. For any other tool, ask the user. `F model check` starts its script, so do not start it by hand. |
| `design-pattern-tan-pocock` | Create or use a `verify-<app>` skill | Use it if verify is on. The setup answered if one is created. |
| `create-verification-skill` | A yes to its path | The setup gave it. Work in the run worktree, and commit it on the run branch. |
| `qa` | Create a `verify-<app>` skill | The setup answered. If there is none, do not start `qa`: it stops. Test by hand, as step 6 of SKILL.md says. |
| `root-cause` | A yes to a workaround | `guard.workarounds` has the answer. For `ask`, only the user gives it. |
| `qa` | Which target | `diff`, from the run worktree, against the base |
| `qa` | Make or update the feature map | If there is a map, update only the rows of the change. If there is none, use the `features/` files, and write in the report that there is no map. |
| `qa` | Where tickets go, priorities, and a yes to send | Write a proven bug as a factory ticket of the kind `fix`. Give the cause from the QA report to its builder as an idea to test. Do not send it to a tracker. Critical, high and medium bugs in the change get a ticket now. Put the others in `summary.md`. |
| `qa` | "Is this behaviour correct?" | Use `spec.md`. If it does not say, choose, and put the question in `summary.md`. |
| `qa` | A ticket for a failure that did not happen again | Put it in `summary.md`, with the number of tries. It is not a factory ticket, because a `fix` needs a proven cause. |
| `test-rules` | If an expensive test is worth it | `autonomous`: the builder writes the test. `mixed` and `manual`: the builder stops and returns the cost, and you ask the user. |
| `test-rules` | A yes to delete a test that earns no place | No agent deletes it, in each mode. The builder returns its name, the reason and the proof, and you put them in `tests.md` if `testCheck` is on. If it is off, use `summary.md`. |
| `ui-skills-root` | A yes to the public registry | `autonomous`: no question, and only for what no installed skill covers. `mixed` and `manual`: ask the user. |
| `domain-modeling` | A yes to delete an old ADR | `autonomous`: delete it on the run branch, and name it in `summary.md`. `mixed` and `manual`: ask the user. |
| `domain-modeling` | A yes to an ADR | Write it on the run branch if a choice is hard to undo. Name it in `summary.md`. |
| `visualize-work` | Which world, and what it shows | Ask the user in the setup, before `F start`. If the project has a world, do not ask. |
| `self-improve` | Approval and proof | See "In a software-factory run" in its file |

`factory.mjs` cannot start without `craft-research`, `root-cause`, `comment-rules` and `ste-writing`. If one of them is missing, stop, and ask the user to install it. If another skill in this table is not installed, do the stage without it, and say so in the evidence of the stage.

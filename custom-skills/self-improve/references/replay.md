# Replay

A replay asks one question: does an agent work better with the new text than with the old text? The agent that wrote the edit wants the answer to be yes. So it does not judge, and nobody sees which copy is new before the verdict.

It needs 3 new subagents. In a factory run, open an `other` place for each one.

1. **Write what a correct result is**, before the replay: 1 to 3 facts that a person can see in the result. Take them from the lesson. For a prune, take them from the rule that you remove.
2. **Make the copies.** Run `S replay <id>`. It prints two rules folders and two result folders. Do not open the rules, because then you know which one is new.
3. **Give the same start state.** Each agent gets its own copy of the project, as it was before the mistake.
4. **Start the two agents** with the same brief:

   ```
   <The task, in the normal words of the user.>
   Work only in <its copy of the project>. First read <rules folder>, and follow it.
   Use only this copy of these rules. Do not start the installed skill <name>. A link that starts with ../ is in <skills folder>.
   ```

   Do not name the lesson, the test or the other agent. A rules folder can be empty, if the edit makes a new skill. Then leave out the line about the rules.
5. **Save the results.** For each agent, put the files that it made in its result folder. Add `actions.md`: the commands that it ran and the files that it changed, in order. Write no opinion, and leave out the paths of the rules folders. For more tasks or runs, use one folder for each, such as `task-1-run-2/`, with the same names in both.
6. **Start the judge**, a third new agent:

   ```
   Two agents did the same task. Read only these folders: <result 1>, <result 2>. Do not search for how they were told to work.
   The task: <the task>. A correct result: <the facts from step 1>.
   For each fact, say if 1 and 2 meet it, and what you saw. Judge what they did, not what they say about it.
   Return: 1, 2, both (each one is correct) or neither, and one sentence of evidence.
   ```
7. **Record it:** `S verdict <id> --by <name> --pick 1|2|both|neither --evidence "<its sentence>"`. Do not change the answer of the judge.

| The judge says | A new or changed rule | A removed rule |
|---|---|---|
| The new copy | Proven for this task | Proven for this task |
| Both | Not proven: the old text was enough. The user decides if it stays. If nobody can answer, cancel it | Proven for this task: nothing got worse |
| The old copy, or neither | Not proven | Not proven |

One replay is one sample. If the first one fails, change the edit or cancel it. Do not repeat the same replay until it passes. The log counts each replay, and you tell the user the number.

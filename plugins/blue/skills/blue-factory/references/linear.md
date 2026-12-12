# Linear tickets in BLUE

Every ticket an agent creates or BLUE works on has an owner: the engineer running the session. A ticket that sits In Progress or in Code review with no assignee looks like work nobody has. blue-start, blue-plan and blue-ship follow this file, and `/blue:create-issue` follows its Create and Check sections.

`"me"` is the Linear account the session's Linear tools are signed in with. `whoami` names it.

## Create

Pass `assignee: "me"` in the `save_issue` call that creates the ticket, whichever step creates it: blue-ship step 0b, a ticket per module after a plan split (blue-plan step 2), or a ticket the user asks for along the way. Pass another person only when the user names them.

Where active, the plugin hook `hooks/guard-linear.mjs` backs this up. It denies a create that leaves `assignee` out, and it asks the user before a create that passes `assignee: null`.

## Pick up

BLUE picks a ticket up when it imports one (blue-start step 7), when ship uses a ticket it found (blue-ship step 0b), and when ship runs on a task whose ticket has no owner yet (blue-ship step 0). Read the assignee first with `get_issue` and `fields: ["assignee", "status"]`. blue-start already has it from the import.

| The ticket's assignee | Do |
|---|---|
| nobody | add `assignee: "me"` to the `save_issue` call that moves the ticket. When no move is due, make the call for the assignee alone |
| the engineer | nothing |
| someone else | ask before taking it: "BLU-123 is assigned to <name>. Take it over, or leave it with them?" Assign it only on "take it over". An autonomous run doesn't ask: it leaves the assignee as it is and names that in the report |

Ask once per task. Record the answer in `decisions.md`, and later steps follow it.

`config.linear.assign` is `true` by default. Set it to `false` in `.blue/config.json` to stop BLUE from assigning tickets it picks up; it then adds `{"what": "Linear owner", "why": "linear.assign is false"}` to `skipped[]` once per task. A ticket BLUE creates gets its owner either way.

## Check

After every `save_issue` that creates a ticket or sets an assignee, read the ticket back (`get_issue`, `fields: ["assignee", "status"]`) and compare its assignee with the owner you passed:

| The read-back shows | Do |
|---|---|
| the owner you passed | nothing more |
| no assignee | set it with an update: `save_issue` with the ticket's `id` and the `assignee`. Never repeat a create, which would make a second ticket. Do this once, and after a second miss stop and say so |
| someone else | they were assigned between your write and the read-back. Leave it and report who owns the ticket |

A ticket created unassigned on purpose (`assignee: null`, which the user confirmed) is right when the read-back shows no assignee: go on.

Report a ticket as created or picked up only from what the read-back returned, never from the reply to the write.

In a BLUE task, add the read-back to `checks[]` and save the owner's name in `state.source.assignee`. A second miss is a `waiting` end with the question in ship's preflight, and an `escalations[]` entry anywhere else.

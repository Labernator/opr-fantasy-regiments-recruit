# Project: OPR Fantasy Regiments Recruit

## Overview
- TypeScript project for generating New Recruit-compatible army catalogues.
- `opr-recruit.json` defines the game system.
- `opr-armies/` contains source army data from one-page-rules.
- `mapped-armies/` contains New Recruit catalogue mappings.
- `libraries/` contains shared game data.
- `src/` contains extraction and generation logic.
- the end goal is to have a sequence of scripts (in src/scripts) that can be run to generate New Recruit-compatible army catalogues from one-page-rules data, with minimal manual intervention
- Github repository https://github.com/Labernator/opr-fantasy-regiments-recruit

## Important rules
- Preserve compatibility with New Recruit's catalogue format.
- Keep generated JSON consistent with the existing catalogue structure.
- always use the local files and only check the github repo if asked to
- When debugging imports, verify actual generated JSON and file references.
- Do not modify any files in armies, mapped-armies or libraries manually unless explicitly requested.
- Avoid changing IDs unless necessary.

## Development workflow
- Inspect existing code before making changes.
- For bugs, reproduce the issue and identify the root cause first.
- Prefer small, targeted changes.
- Run the relevant generation scripts after modifying extraction logic.
- Validate generated JSON before considering a task complete.
- Report which files were changed and which checks were performed.

## Working style
- Explain the proposed approach before making large changes.
- Don't invent project commands; inspect package.json.
- Don't add dependencies without asking.
- If uncertain about New Recruit's expected format, inspect existing working examples.
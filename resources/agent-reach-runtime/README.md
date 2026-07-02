# Agent-Reach Runtime

This directory is populated by:

```powershell
npm run agent-reach:prepare
```

The generated runtime contains a portable Python distribution, the `agent-reach`
Python package, and an `agent-reach.cmd` shim. DemandBoard prefers this bundled
runtime over any system-level `agent-reach` command.

Generated Python files are not committed by default; they are packaged by
`electron-builder` after the prepare script runs.


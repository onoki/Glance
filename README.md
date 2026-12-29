Glance is a lightweight desktop app for capturing and organizing tasks with a fast, keyboard-friendly workflow. It combines a Photino-based desktop shell with a local .NET backend and a Vite-powered UI.

The app stores data locally and keeps the interface focused on quick capture, simple categorization, and minimal friction. It ships with a dashboard for active work, person-specific lists, search, and history.

This repository contains the desktop host, server, and UI. Build and run from the solution file at the root, or use the UI and server projects directly during development.

To build a portable Windows x64 package, run:

```powershell
.\publish.ps1
```

The build machine needs Node.js/npm and the .NET 9 SDK. The complete application is produced in `portable/Glance/` (ignored by Git). Copy that entire folder to a USB stick, then to a writable folder on the production PC. Double-click `glance.exe` to run. No environment variables, launcher scripts, Node.js, or separate .NET installation are needed on the production PC; Windows needs WebView2.

Release builds always use the bundled UI and store data beside the executable, regardless of the working directory or development environment variables. The package includes the UI, schema, migrations, and runtime dependencies, but no development data. Rebuilding replaces the old package; the script refuses to replace a package containing runtime data. Build staging files are retained under the ignored `artifacts/` folder.

To update an existing installation, close all Glance windows and copy the contents of the new portable package over the installed application files. Keep the existing `data`, `blobs`, `backups`, `recovery`, and `exports` folders; do not replace the database with another copy. On the next launch, Glance makes a verified pre-migration backup when needed and applies pending schema migrations to the existing database. There is no in-app update installer.

The app bundles one font family: IBM Plex Sans by IBM, unmodified under SIL Open Font License 1.1. Its upright and italic variable faces provide genuine regular and bold task formatting. Attribution, source details and the license are in `ui/assets/fonts/` and Settings → About.

For development, start Vite in one PowerShell terminal:

```powershell
cd ui
npm ci
npm run dev
```

In another terminal at the repository root:

```powershell
dotnet run --project desktop/Glance.Desktop.csproj -c Debug
```

Debug builds always use Vite (default `http://localhost:5173/`). `GLANCE_DEV_SERVER_URL` can optionally customize that URL for Debug builds only. `GLANCE_USE_DEV_SERVER` is no longer used. Production builds also ignore `GLANCE_APP_ROOT`; Debug builds still support it for isolated development data.

The Status Updates feature has been retired. Existing report files and metadata remain supported by backup, restore and portable export; see [retirement notes](docs/status-updates-integration.md).

Backup verification, restore behavior, retention, and recovery mode are documented in [docs/data-safety.md](docs/data-safety.md). The neutral exit bundle is documented in [docs/data-portability.md](docs/data-portability.md).

Useful editor shortcuts include Ctrl+B/Ctrl+I for formatting, Ctrl+K for web or file links, Ctrl+F for Search, and Ctrl+Z/Ctrl+Y for undo and redo. Alt+Shift+D or Ctrl+Shift+D inserts today's local date (`YYYY-MM-DD`) in editable task titles and subcontent, replacing any selection and leaving the caret after the date. In an editable note, Ctrl+click opens a hyperlink. Links in read-only Search open with a normal click.

In Dashboard and People, the narrow dotted handle beside a task's checkbox selects its title and all subtasks. Drag that same handle to reorder the task. Ctrl-click adds/removes tasks; Shift-click selects a range. Ctrl+C/Ctrl+X copies/cuts whole selected tasks and Ctrl+V pastes below the focused task. Ctrl+Shift+Space selects a task from its editor, and Escape returns to text editing. Each task-group cut or paste has one Undo step. See [whole-task clipboard](docs/task-clipboard-proposal.md) for attachment and destination behavior.

Ctrl+3 toggles a question marker, Ctrl+4/5/6 toggle green/yellow/red line highlights. Long URL text is shown compactly until its editor is focused; its full text and destination are retained. All Dashboard columns, including New tasks, can be resized or maximized below the top navigation. Restoring keeps the normal column widths. Images fit the column but never grow beyond their original dimensions. People tabs wrap and use colored dots and a shared legend to show assigned tags.

### Compact editing and navigation

Task columns include blank space below the last row: click it to append a task. Typing near an edge keeps the caret visible. Delete, like Backspace, removes an entirely empty task; Backspace at the start of a subsequent task joins it to the previous one and keeps the caret at the join.

Category menus open by clicking their button (or keyboard activation). Moves provide a short Undo notification when still applicable; copies are explicitly labelled as copies. The selected person's name appears beside their controls, and shared tag editing is separated from personal tag assignment. Search shows source context; History activity starts expanded and remembers your show/hide choice; restore controls use compact disclosures. Send and person-tag menus support multiple label/checkbox selections and close on an outside click or Escape. People tasks have one Send menu with Dashboard first; its confirmation stays visible while recipients scroll.

Every tab, including Settings, uses IBM Plex Sans at a 7 CSS pixel base size with 1.35 line height and the neutral Notepad palette: off-white surfaces, near-black ordinary text and pale gray selection. Semantic highlights, tags and warnings remain colored. UI controls retain their compact pointer targets; task bold and italic use genuine font faces. No automatic text-origin correction runs. Zoom retains per-monitor preferences and reset; its asterisk only indicates a near-whole-device-pixel text size, not guaranteed sharpness or the removal of antialiasing.

The Windows desktop app requests grayscale text smoothing to avoid colored LCD fringes. Fully close all Glance windows and reopen after upgrading to test this change. It retains the same font size and does not alter Windows settings; it does not disable all antialiasing. Empty-task Delete now focuses the beginning of the next task (falling back to the previous task if no next task exists), while Backspace keeps its backward behavior. People switches replace the person and fetched list together without cross-person task animations.

Delete at the end of a title joins its first subcontent line, or the following task title when there is no subcontent. Delete at the end of the final subcontent line joins the following task there. Backspace at the start of a title joins into the previous task's final subcontent line, or its title when there is no subcontent. Remaining subcontent and formatting are preserved, the caret stays at the join, and Undo can restore the original tasks.

Windows taskbar pinning, portable shortcuts, and main/helper closing behavior: [Windows integration](docs/windows-integration.md).

This week, Next week, and In two weeks use full weekday headings with scheduling through the Move menu, day-header drops, and per-day + buttons. Choose the week itself from the Move menu to put a task in Unassigned in either future week. Unassigned tasks stay separate from Monday as the week approaches. Visible past weekdays accept drops, and the menu keeps those dates disabled. [Weekday assignment](docs/weekday-assignment-proposal.md)

In subcontent, Ctrl+1 cycles through an empty box, a checked box, and no box. A checked box at the start of a paragraph strikes through its text as you type or paste.

History opens with the latest 24 tasks. Use **Load older tasks** to see earlier completions, or open a Search result directly in History. Edit completed notes in History or in People’s **Past notes**. Both views use regular text for completed notes and keep their checkboxes available for reopening. The 180-day activity chart marks pending completions in amber. **Move completed to history** clears the backlog, and startup and day rollover automatically archive earlier completions. [Privacy and history](docs/privacy-and-history.md)

Navigation is Dashboard, People, Search, History (Alt+1–4). Search focuses its field on entry. In People, the name list scrolls within a compact area so notes stay reachable in small windows. The name filter supports Escape to clear and Enter to select the first match. The focused note’s action bar shows its creation date and can send a copy to other people or tag groups.

Use the lock in a focused task’s controls to mark its subcontent private; the top-bar lock enables/disables concealment for flagged tasks in that window. Privacy starts on each launch, reveals the focused task, and hides it again on task/window blur. Titles remain visible. This is screen privacy; saved data, clipboard and exports keep the complete content.

The shared [compact visual system](docs/button-styles.md) follows the font comparison: clearer sentence-case headings, a 2px focused-task rail, quiet separators and small rounded controls across all tabs. Task text remains 7px; no extra padding is added.

# Plan

## Status

Version 1 works: the panel, the island, music and timer with desktop widgets, volume, keep awake, system and Mac mode. From version 2, Clean works too, and every block can sit on the desktop. The island can be hidden and dragged, and so can the widgets. Also done: Repos with unsaved work, Clipboard history with files, and Modes. It has an installer and updates itself. Hands, Desk, Around, Power and Ports work too, so every tool on the list is built. Next: trying them by hand on a real laptop.

- `npm run dev` starts it, `npm run smoke` presses every control in the real app.
- `helper/Helper.cs` is the Windows helper (music, volume, brightness, graphics, network, copied files, full-screen apps, pinning widgets to the desktop), with one more file next to it for each page. The compiler that comes with Windows builds it, so nothing extra is installed.
- `npm run build:win` makes the installer. To release, raise the version in `package.json` and push a tag such as `v0.2.0`: GitHub builds it, installs it, opens it and prepares a draft release. The apps people have update themselves once that draft is published.
- Not tried yet: more than one monitor, a USB device, a Bluetooth battery, a real face, real knocks, the touchpad gestures, the siren and the shutdown.

## Versions

1. **The look:** app window with the panel, the island, music with its desktop widget, timer, Mac mode
2. **The signature:** Ports and Clean screens, modes, other desktop widgets, trackpad control pad
3. **Daily tools:** repo launcher, clipboard history, workspaces
4. **Extras:** theft alarm, knock commands, auto dark mode, Wi-Fi walk

## Decisions

- **Stack:** Electron, React, TypeScript and Tailwind, the same as Tidy (`D:\Projects\mega-slop-project`), so its components can be reused. A small Windows helper covers what Electron can't do, such as music controls and the trackpad.
- **Hidden tools:** a tool the PC can't use is not shown.
- **Island:** a pill at the top of the screen, above other windows. Small when quiet, bigger when something happens.
- **Widgets:** any block can also sit on the desktop.
- **Clean:** reuses Tidy's scanner (`src/main/engine/space.ts` and `caches.ts`). Tidy has no swiping, so the swipe screen is new. Files go to the Recycle Bin, and only when the bin button is pressed: a swipe just marks them. It looks in Downloads, Desktop, temp and known caches, because nothing else is ever offered, and a full scan of both drives took over a minute. The user's own folders are read only to find which copy to keep.
- **Ports:** shows device names, USB speed, monitor details, charging speed and battery health. Windows usually can't tell which side a port is on or the charger's full wattage, so the user drags each block to where the port is, and the watts are what goes into the battery. Windows does say which USB ports can be reached from outside, so devices built into the laptop are left out.

- **Clipboard:** kept in memory only and gone when Tactless quits, because what people copy is often private. Copies that a password manager marks as secret are skipped.
- **Repos:** found by looking five folders deep on every fixed drive, at most once an hour. Only found repos can be opened. Unsaved work means changed files, or commits on the current branch that are on no remote. Other branches are not counted, because one that was squashed and merged would show up forever. A repo without a remote has nothing to push.
- **Modes:** Everyday puts the volume back to what it was before the first mode. Changing the volume or keep awake by hand leaves the mode.
- **Keep awake:** the knob sets how long, up to 8 hours or without a limit. It can also wait for a program to close. That goes by name, so with two of them open it waits for both.
- **Volume keys:** while the island is on screen, Tactless answers them itself, because that is what keeps the Windows popup away. The brightness keys go straight to the screen, so there Windows still shows its own popup as well.
- **Shortcuts:** Ctrl+Alt+V searches the clipboard and pastes into the window that was in front. Ctrl+Alt+R searches repos. Ctrl+Alt+F hides every other window. Ctrl+Alt+C copies a colour, Ctrl+Alt+S pins a part of the screen and Ctrl+Alt+T copies the text in it.

- **Listening:** the keyboard and mouse are only watched while a Hands tool that needs it is on, and typed letters never leave the helper. Knocks, claps and faces are recognised on the PC, and no sound or picture is kept.
- **Touchpad:** holding Right Alt or Right Ctrl keeps the pointer still. A quick press of a mouse's side button is still Back.
- **Walk-away lock:** it locks only after it has seen a face, and only when the mouse and keyboard have been still for half a minute too.
- **Theft alarm:** it keeps the laptop awake with the lid shut, also on battery, because closing the lid would silence it. The lid setting goes back when the alarm is off or Tactless closes.
- **Old projects:** Clean offers node_modules and build folders only when git ignores them and nobody has touched the project for 60 days.
- **Next event:** reads the secret iCal link of a calendar, because Windows does not let an app like this one read its calendar.

## Mac mode

- First press of the red button: only the Tactless window turns into a Mac window.
- Second press: the whole screen gets a fake menu bar, notch, dock and wallpaper, drawn on top. Other apps keep their Windows look.
- The red dot or Esc brings everything back. It must also undo itself if the app closes or crashes.
- Windows system files are never changed. A pear is used instead of Apple's logo.

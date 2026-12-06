# Third-party components

Block Buddy software is GPL-3.0-only; see LICENSE. Source, build script and dependency lockfile are in this project. Application source is also included in the packaged app archive.

## RoAvatar-Renderer

Copyright steinan and contributors. Version 1.10.4, GPL-3.0-only.

Source: https://github.com/steinann/RoAvatar-Renderer

The package contains bundled Three.js and other components; retain its upstream notices. Its Draco decoder is copied unchanged to `ui/draco_decoder.js` with its included notices. The package and its license remain in production dependencies.

## Renderer resources

R6/R15 reference rigs and `ui/avatar-assets/` resources come from https://github.com/steinann/RoAvatar/tree/05bf4f9d93e2ad09b9234b934cdd758f4c4e819b/public/assets . They are pinned by `test/fetch-renderer-assets.cjs`. RoAvatar software is GPLv3. Roblox platform assets and downloaded avatar assets retain their respective ownership and permissions; the software license grants no rights over that content.

Three.js, Electron, esbuild and electron-builder retain their upstream licenses. Electron's license files are beside the executable; npm packages retain their license files.

## Arimo

Arimo variable font, Copyright 2020 The Arimo Project Authors (https://github.com/googlefonts/arimo). Distributed under the SIL Open Font License 1.1. Font and full license are bundled in `ui/fonts/Arimo.ttf` and `ui/fonts/Arimo-OFL.txt`. Source: https://github.com/google/fonts/tree/main/ofl/arimo.

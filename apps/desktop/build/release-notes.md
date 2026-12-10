# [0.6.0](https://github.com/termlnk/termlnk/compare/v0.5.1...v0.6.0) (2026-12-10)

### BREAKING CHANGES

* Updates are now served from GitHub Releases. 0.5.x cannot update in-app; download 0.6.0 manually from https://github.com/termlnk/termlnk/releases. On macOS the app is now signed by a new developer team, so the first launch may ask for keychain access to "Termlnk Safe Storage"; choose "Always Allow"
* Cloud sync, account login and shared terminals are removed. Settings now sync through your own WebDAV server (Settings > Sync), with optional end-to-end encryption ([1f90bcf](https://github.com/termlnk/termlnk/commit/1f90bcfc1e8b2a0301cab0fec0d3cd16aabbfa76), [5ca0248](https://github.com/termlnk/termlnk/commit/5ca024817141de3e28383c36a2f8367740e0d41a))
* The mobile app is discontinued ([e1c2ee0](https://github.com/termlnk/termlnk/commit/e1c2ee03c155f02543455cd799c9c763d24d9fb7))
* ACP agents, the built-in browser and the Git/Files side panels are removed; the right sidebar now hosts only the AI assistant ([3b1c9ce](https://github.com/termlnk/termlnk/commit/3b1c9ced1e16e9f131adf30da4ee77f9f6a4896a))

### Bug Fixes

* bump vulnerable transitive dependencies ([455948c](https://github.com/termlnk/termlnk/commit/455948c48351d021ba1cb2a18a7ce9506026e23b))
* complete termlnk_run on command exit and harden shell integration ([ff913a5](https://github.com/termlnk/termlnk/commit/ff913a54b115407ec2931d64d4365f13dba4cb24))
* correct misleading docs and stale eslint directives ([d7b13f3](https://github.com/termlnk/termlnk/commit/d7b13f306148c03d5daca5df366c3bb583fccfb2))
* exclude unpacked windows files from release upload ([35e2f94](https://github.com/termlnk/termlnk/commit/35e2f94036d7f0132b7983fadc0edf3458de8b17))
* **i18n:** add missing translations for search and AI panel shortcuts ([5fee4df](https://github.com/termlnk/termlnk/commit/5fee4df763283458626b7547e368622ddf9429ed))
* ignore detached stdio stream errors in main ([4e69d09](https://github.com/termlnk/termlnk/commit/4e69d0942cabab41a5fe56846b3803477398647a))
* own SSH socket lifecycle independently of subscriptions ([716b4df](https://github.com/termlnk/termlnk/commit/716b4dfe17aa311411adf18b98d4e9c77d768a06))
* **settings-ui:** remove focus ring from settings nav tabs ([8db3994](https://github.com/termlnk/termlnk/commit/8db399426991c2fe1ea5ada7261da230c261e7ab))

### Features

* run snippets in the active terminal or on target hosts ([324f9bd](https://github.com/termlnk/termlnk/commit/324f9bd87488f141855dac5da2fe8d56055689a5))
* **sync:** add WebDAV sync ([5ca0248](https://github.com/termlnk/termlnk/commit/5ca024817141de3e28383c36a2f8367740e0d41a))
* **sync:** move encryption key into the WebDAV settings form ([1b5ae65](https://github.com/termlnk/termlnk/commit/1b5ae6538e59d08e1dbcf26ffb07842883081a68))
* **themes:** derive semantic UI colors and unify type scale and surfaces ([2bd9574](https://github.com/termlnk/termlnk/commit/2bd95746eb941a899ade8a1ab1baf9a91980ce5b))
* wire extension runtime end to end and enforce config ownership ([671402f](https://github.com/termlnk/termlnk/commit/671402f09a131b88bba4929820565ecfe746a559))

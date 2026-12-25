# [0.7.0](https://github.com/termlnk/termlnk/compare/v0.6.0...v0.7.0) (2026-12-25)

### Bug Fixes

* **deps:** patch parse5 and semver vulnerabilities and sync lockfile ([ecbd1f7](https://github.com/termlnk/termlnk/commit/ecbd1f791a35a5e24ff31c5f2758c6da6f880097))
* **electron-main:** align window focus sync spec with current ISyncService ([8df8f2c](https://github.com/termlnk/termlnk/commit/8df8f2c6f317c02a2b06e13f43c96b845a966def))
* **electron-main:** keep Dock running indicator when closing to tray on macOS ([a8a8f99](https://github.com/termlnk/termlnk/commit/a8a8f9997e3c94accb2eb30b1d856a60f4c23ef7))
* **settings-ui:** increase settings dialog header height ([2ac55e0](https://github.com/termlnk/termlnk/commit/2ac55e0cb01d9a57049455767fb4cf1457310fa6))
* **settings-ui:** use primary variant for sync save button ([0680768](https://github.com/termlnk/termlnk/commit/06807689c42e471653e4ca2dfbe5867711d6ec59))
* **shared:** write package.json atomically during library builds ([1a12ca3](https://github.com/termlnk/termlnk/commit/1a12ca3d022ed52f6d4288adfe64a55b2b6bc52e))
* **ui:** unify focus ring with the design-system blue ring ([123ebba](https://github.com/termlnk/termlnk/commit/123ebba71c25c3e3814b981cfa7a03e624b5f824))
* **updater:** follow the configured proxy and report every failure ([3f3e8c9](https://github.com/termlnk/termlnk/commit/3f3e8c9b958d5f2e9db61b04218b19ce5180045a))

### Features

* **agent-ui:** merge regional providers into one entry with a region switch ([2a4fb67](https://github.com/termlnk/termlnk/commit/2a4fb673b0b393255919fa59a64e4d3af8b538da))
* **agent-ui:** restyle chat input resize handle and reset height on double click ([a21c92e](https://github.com/termlnk/termlnk/commit/a21c92ee70a8ee4ecbd8ff1b36112e2d2968c238))
* **ssh:** keep lost sessions and reconnect after network failures ([ed47c07](https://github.com/termlnk/termlnk/commit/ed47c07b3cfeba7497f5a3bb272f0822e79567f4))
* **sync:** add S3 as a sync backend alongside WebDAV ([c6d5c4d](https://github.com/termlnk/termlnk/commit/c6d5c4d4b42b7bc846c70969613abe7147656c37))
* **themes:** raise dark shell lightness to follow the terminal background ([0283dbf](https://github.com/termlnk/termlnk/commit/0283dbf10410e612a2a9561b0bf1c754f901c9f6))
* **ui:** mark the active rail button with an accent bar ([8e73792](https://github.com/termlnk/termlnk/commit/8e737923b6973e834f10017240bcf0e33bbfbc8c))
* **ui:** native app shell, terminal context menu and delete confirmations ([c9aeb18](https://github.com/termlnk/termlnk/commit/c9aeb18c9cd2a641fd5522019de292ca16c3107e))

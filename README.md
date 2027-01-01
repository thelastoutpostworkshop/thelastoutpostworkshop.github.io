# The Last Outpost Workshop

[Maker Tools](https://thelastoutpostworkshop.github.io/makertools/), [Firmware](https://thelastoutpostworkshop.github.io/firmware/), and [About](https://thelastoutpostworkshop.github.io/about/) share a static Vue 3, TypeScript, and Tailwind app. Vite creates an HTML entry for each path in [src/pages.ts](src/pages.ts) so direct links and refreshes work on GitHub Pages.

Use `/makertools/` for permanent links to Maker Tools. The home page at `/` currently shows the same view and can change independently. Existing `#home` bookmarks open `/`, while `#tools` opens `/makertools/`. The `#firmware` and `#about` bookmarks also continue to work.

## Local development

Use Node.js 22.22 or a newer 22.x release and npm.

```sh
npm ci
npm run dev
```

Edit the tool categories, descriptions, and links in [src/tools.ts](src/tools.ts). Each `image` names a 16:9 tutorial thumbnail in [public/tools](public/tools), including its file extension.

The tool thumbnails come from [ESP Pinout Explorer](https://thelastoutpostworkshop.github.io/esp-pinout-explorer/), with Pinout Explorer’s own thumbnail from [ESPConnect](https://thelastoutpostworkshop.github.io/ESPConnect/). The [Slash Compile Time](https://youtu.be/7zbgSVHE4EE) guide uses its YouTube thumbnail.

## Workshop firmware

The [firmware page](https://thelastoutpostworkshop.github.io/firmware/) fetches the [public v2 catalog](https://thelastoutpostworkshop.github.io/firmware-releases/catalog.json) when opened. Use **All boards** to filter by model, then search within the results. Visitors can opt into prereleases when available and start 10-second previews on demand. Filtering only affects the catalog. Every installation still requires an explicit board selection and overwrite confirmation.

Each title and **View firmware** link opens a shareable page. Stable links such as `/firmware/sugar-rush/` follow the latest stable release. Prerelease paths include the exact version, for example `/firmware/sugar-rush/4.1.0-beta.1/`. Returning to the catalog keeps the current search and board filter.

When a release includes a valid `youtubeUrl`, its catalog card and project page show a **YouTube demo** link. It opens in a new tab and preserves the video's start time. The 10-second GIF preview works independently.

Use Chrome or Edge on a computer with Web Serial over HTTPS or localhost. Connect with a USB data cable and close serial monitors before uploading. Back up data first. A chip check cannot distinguish boards with different display or touch controllers. Compare the exact variant and identification hints before choosing a board.

### Board images

The website stores board views in [src/assets/boards](src/assets/boards). Add transparent `front.webp` and `back.webp` files under the catalog hardware ID, for example `src/assets/boards/jc4827w543/`. Rebuild the website to include them. All firmware projects using that hardware can reuse the images without republishing firmware.

For a distinct model, put both views in a subfolder named after the lowercase `board.model`, such as `jc4827w543/jc4827w543c/`. The app uses a complete model pair first, then the family pair. It shows shared images once above the choices and different images beside the corresponding boards. If neither pair exists, the gallery stays hidden. A release can still supply a separate identification photo.

The JC4827W543 and Waveshare ESP32-S3-LCD-3.16 views use artwork from TheLastOutpostWorkshopStudio. The JC4827W543 back shows the shared family marking. Use the model or order details to confirm the touch version.

### After an upload

The upload dialog shows the selected board, current step and progress. Keep the board connected until the result appears. You can close the dialog and reopen the result from the same board selection.

The installer requests an automatic restart after all parts are written. For ESP32-S3 USB Serial/JTAG (303a:1001) with normal download mode confirmed, it requests a watchdog reset through the active RAM stub. Other configurations use the loader’s standard restart routine. On native USB boards the port can disappear briefly. If the firmware does not start, release BOOT and press RESET or EN once, or reconnect USB. A restart warning after a completed write does not require another upload. The installer avoids restarting a board after an interrupted write.

If an upload fails, choose **Copy** beside **Details for support**. If the upload completed but the display stayed blank, choose **Board didn’t start?** for the same controls. Paste the report into a help request along with what happened on the board. If clipboard access is blocked, copy the selected text manually. The report stays in the browser until you share it. It includes the failing stage, project, board, browser, available USB vendor and product IDs, restart method and relevant error messages. It excludes raw serial output and stack traces.

### Publishing and updating firmware

1. Prepare and publish with the firmware-release skill in the firmware project. Maintain the project’s `firmware-release.json` there, including labels, board identification, any store links and the optional preferred variant. Each variant has its own production build.
2. The [firmware-releases workflow](https://github.com/thelastoutpostworkshop/firmware-releases/actions/workflows/publish-catalog.yml) generates the catalog, previews and versioned binaries. That repository handles catalog deployment independently of this website.
3. Reload the firmware page after the catalog deployment. For a missing update, check the workflow run and the public catalog. The installer reads published metadata, including the source and help link. There is no need to edit a local board list or commit firmware here.

### Installer contract

[Catalog validation](src/firmwareCatalog.ts) matches each variant to its build within a project version. Only recognized GitHub, YouTube, Amazon and AliExpress links are displayed. The [uploader](src/firmware.ts) requests same-origin files without redirects, validates the flash layout, sizes and SHA-256 digests before connecting, and checks the chip family and flash capacity before writing.

In a v2 catalog, releases without a `format` use the four Arduino images. A release with `format` set to `esp32-rom-single-image` uses one standalone boot image per build and may use a two-component version such as `0.5`. Each build declares `bootRegionBytes` and `settingsSectors` (protected flash sector offsets in bytes). The installer checks the chip-specific boot offset, region bounds, image header, segments, checksum and embedded SHA-256. It writes only the supplied image. This replaces the boot firmware, so switching projects may require reinstalling the previous firmware’s full layout.

Public firmware assets live under `/firmware-releases/firmware/<project>/<version>/`. The development and preview servers proxy `/firmware-releases/` to the live Pages site. This requires a network connection. Local development can still access real hardware, so use the offline tests for simulated uploads. The release skill’s offline simulation continues to use `/firmware/` paths.

## Tests and production build

```sh
npm test
npm run build
npm run preview
```

Tests use simulated downloads and a mock ESP loader. The production build runs Vue type checking and writes the site to `dist/`. To generate individual firmware HTML entries locally, set `FIRMWARE_CATALOG` to the path of a downloaded v2 catalog before running `npm run build`. The dev and preview servers support direct links without this file. Verify the published release on a test board before offering it to users.

## GitHub Pages

Keep Vite's base path at `/` for this user site. In **Settings → Pages**, set the deployment source to **GitHub Actions**.

Deployments are manual only. In **Actions → Deploy to GitHub Pages**, click **Run workflow**, select the branch to publish, and click **Run workflow** to confirm. The workflow installs dependencies, downloads the public catalog to generate an HTML entry for each firmware path, builds the site, and deploys `dist/`.

New titles published between site deployments still open through the site's `404.html` fallback. Direct requests for those new paths return HTTP 404 until the next site deployment generates their HTML entries. Stable version updates reuse the existing path.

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

The [board catalog](src/boards.ts) starts empty. The uploader only offers boards with Workshop releases. It asks for a USB serial port after the user chooses a board and release, confirms the overwrite, and clicks **Upload firmware**.

Use desktop Chrome or Edge with [Web Serial](https://developer.mozilla.org/en-US/docs/Web/API/Web_Serial_API) over HTTPS or localhost. The ESP flashing library and chip-specific code load on demand. The uploader checks each binary's SHA-256 digest and layout before connecting, then checks the chip family and flash capacity before writing. Two boards can share the same chip, so users still need to confirm the exact model. Back up existing data first.

### Add a board or release

1. Test the build on the exact board, including its flash layout. Put the published `.bin` files in a versioned directory such as `public/firmware/example-board/1.0.0/`. Everything in `public/` is public. Keep credentials out of firmware.
2. Calculate the SHA-256 digest of each binary. For example, in PowerShell run `Get-FileHash -Algorithm SHA256 public/firmware/example-board/1.0.0/merged.bin`.
3. Add a board object to the `boards` array in [src/boards.ts](src/boards.ts), or add an entry to an existing board's `releases`. Replace all example values with the verified build details. The [Board type](src/firmware.ts) lists the supported ESP chip family names.

```ts
{
  id: 'example-board',
  name: 'Example board',
  chip: 'ESP32-S3',
  releases: [{
    name: 'Display demo',
    version: '1.0.0',
    description: 'Shows a color test pattern on the display.',
    parts: [{
      path: '/firmware/example-board/1.0.0/merged.bin',
      offset: 0x0,
      sha256: '<64 hexadecimal characters from the published binary>'
    }]
  }]
}
```

Use the byte offsets from the build's flash instructions. The example assumes a merged image built for address zero. For a split build, include every required part, each with its own path, offset, and checksum. Offsets must be 4 KiB aligned and the parts must occupy separate, non-overlapping sectors. Use versioned paths with letters, digits, underscores, dots, and hyphens. The uploader accepts only same-origin files under `/firmware/`.

## Tests and production build

```sh
npm test
npm run build
npm run preview
```

Tests use simulated downloads and a mock ESP loader. The production build runs Vue type checking and writes the site to `dist/`. Verify the published release on a test board before offering it to users.

## GitHub Pages

Keep Vite's base path at `/` for this user site. In **Settings → Pages**, set the deployment source to **GitHub Actions**.

Deployments are manual only. In **Actions → Deploy to GitHub Pages**, click **Run workflow**, select the branch to publish, and click **Run workflow** to confirm. The workflow installs dependencies, builds the site, and deploys `dist/`.

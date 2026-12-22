# Vendored GDS packages

GDS 1.0.0, the design system from [gds-ds](https://github.com/Open-Earth-Foundation/gds-ds),
as published to GitHub Packages:

| File | Package | Integrity (as in package-lock.json) |
|---|---|---|
| `@open-earth-foundation/open-earth-foundation-gds-react-1.0.0.tgz` | `@open-earth-foundation/gds-react@1.0.0` | `sha512-cF6CdewbSxg46F1KlDI1l7EyG0rX8dm4yl8etnR5tzq2QuiKFk3sjgQXd7fMs3GghOq7f6FCOkyx55sThMagAg==` |
| `@open-earth-foundation/open-earth-foundation-gds-tokens-1.0.0.tgz` | `@open-earth-foundation/gds-tokens@1.0.0` | `sha512-1ESo4LoTjKZ+bos98caV36hlXiMIS0smnMGjDVjyIAvq8zLCZjluMKG6ttfT4791Z4zCtFJYDZNX2hkkHgnPRA==` |

Storybook: https://open-earth-foundation.github.io/gds-ds/

**Why vendored.** GitHub Packages needs a token even to read a package, and this
repository is public: with the tarballs here, anyone (and every Docker build)
installs without one. The files are the registry's own tarballs, unchanged
(`npm pack @open-earth-foundation/gds-react@1.0.0`), so `npm ci` checks them
against the integrity above.

**Updating.** With a token that has `read:packages`:

```sh
cd vendor/@open-earth-foundation
npm pack @open-earth-foundation/gds-react@<version> @open-earth-foundation/gds-tokens@<version> \
  --registry=https://npm.pkg.github.com
```

Then point `package.json` at the new files, run `npm install`, and remove the
old ones. GDS's own migration tool reports old token names:
`node node_modules/@open-earth-foundation/gds-tokens/tools/migrate.mjs src`.

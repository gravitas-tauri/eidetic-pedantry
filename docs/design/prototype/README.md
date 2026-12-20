# App navigation prototype

Static HTML and CSS screens for [#96](https://github.com/gravitas-tauri/eidetic-pedantry/issues/96), following the [app navigation spec](../../specs/app-navigation/behaviour.md) and using the [Figma exports](../figma/) as a visual guide. It is not part of the app build.

## Viewing

From the repository root:

```sh
python3 -m http.server 8000 --directory docs/design/prototype
```

Then open <http://localhost:8000/> for the gallery of every screen at phone and iPad sizes, or open a screen such as <http://localhost:8000/library.html> and resize the window. Tabs move into the header at 768 px and wider.

A server is needed because the icons load from `icons.svg`.

## Files

| File | Holds |
| --- | --- |
| `tokens.css` | Colours, type, spacing and radii sampled from the Figma exports. Intended to become the app's tokens. |
| `prototype.css` | The page frame (header, body, tabs) and shared components. |
| `frame.js` | Adds the tabs to pages with `data-area`, and opens the delete dialog. |
| `icons.svg` | Icon sprite. The app icon is `public/icons/book.svg`. |
| `*.html` | One file per screen. `library.html?delete` opens the delete dialog. |

Screen text follows the app and its specs, not the Figma placeholder text.

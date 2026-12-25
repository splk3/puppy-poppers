# Puppy Poppers

A mobile-first breakout game inspired by Puppy Pixels. Bounce a ball off your
paddle to reveal puppy portraits, and collect silly power-ups along the way.

## Play

Serve this directory over HTTP (opening the HTML file directly does not enable
the service worker):

```sh
python3 -m http.server 8000
```

Open <http://localhost:8000/>. On a touch screen, drag to move the paddle;
mouse and keyboard controls are also available. Clear the bricks to advance
through puppy portraits and categories. Power-ups include extra balls,
opposite-direction rebounds, and exploding balls. Sound can be muted in the
game.

The app can be installed from a supported browser's install menu, or via
**Add to Home Screen** on iOS. After the first online visit it can be played
offline. Installation and service workers require HTTPS or localhost.

## Tests

With Node.js installed, run:

```sh
npm test
```

## GitHub Pages

In the repository settings, choose **Pages → Build and deployment → GitHub
Actions**. The Pages workflow publishes the static app when changes reach
`main`. The expected URL is <https://splk3.github.io/puppy-poppers/>.
All app URLs are relative so the game also works under the repository subpath.

Super-Linter runs separately in GitHub Actions.

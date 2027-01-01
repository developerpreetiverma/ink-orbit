# Ink Orbit

A hand-drawn atlas with the real sky above it. More than 300 real satellites glide over an old map of the world, each one where it is at this moment. Pick one and look down through it at a real NASA photo of the ground below.

Try it live: https://developerpreetiverma.github.io/ink-orbit/

Made by [@commerce2coding](https://www.instagram.com/commerce2coding/) with Three.js and Vite.

## Run it

You need [Node.js](https://nodejs.org/) 20 or newer.

    npm install
    npm run dev      # http://localhost:5321
    npm test         # checks the maths of the sky
    npm run build    # static site in dist/, works on any static host

There is no server and no key. Everything runs in your browser.

## Play with it

- Drag the globe to turn it. Scroll or pinch to come closer.
- Click a satellite to follow it, then press **Look down through it**.
- Click your town to leave a pin. The page then counts how many of its satellites are over that country right now, and names the next one. Satellites are drawn at their true height, so from the side they look shifted: a line leads from each one to a red dot on the spot right below it. The card then tells you when that satellite passes over you, and if you can see it.
- Drag the ruler at the bottom to go up to 12 hours back or ahead, or let time run 60 or 600 times faster.
- The striped side of the globe is where it is night.

| To change | Look in |
| --- | --- |
| Map colours, sea names and the compass | `src/atlas.js` |
| Globe, satellites, trails and night shading | `src/scene.js` |
| The round window with NASA photos | `src/lens.js` |
| Satellite groups and other live data | `src/data.js` |
| What is said about each satellite | `src/sky.js` |
| The time ruler | `src/tape.js` |
| Words, buttons and fonts | `index.html`, `src/main.js` and `src/style.css` |

## Where the data comes from

| What | Source |
| --- | --- |
| Satellite orbits | [CelesTrak](https://celestrak.org/), loaded at most once every six hours. `public/saved-orbits.json` is a copy from 1 January 2027, used only when the live list does not answer |
| Earthquakes | [USGS](https://earthquake.usgs.gov/earthquakes/feed/) |
| Volcanoes, wildfires, storms and ice | [NASA EONET](https://eonet.gsfc.nasa.gov/) |
| Photos of the ground | [NASA GIBS](https://www.earthdata.nasa.gov/engage/open-data-services-software/earthdata-developer-portal/gibs-api), part of NASA's Earth Science Data and Information System. They are daytime photos from one or two days ago. `src/earth.jpg` is a small copy of NASA's Blue Marble, shown while they load |
| Country shapes | [Natural Earth](https://www.naturalearthdata.com/), public domain, through [world-atlas](https://github.com/topojson/world-atlas) |

Satellite positions are worked out with [satellite.js](https://github.com/shashwatak/satellite-js) (MIT). They are for fun and for looking up, not for navigation. The data belongs to the sources above and keeps their terms.

## Credit

Inspired by [God's Eye View](https://github.com/bilawalsidhu/gods-eye-view) by [Bilawal Sidhu](https://github.com/bilawalsidhu). Its code is released under the MIT licence, and its name is a trademark that this project does not use. This project is not connected to it.

The code and artwork here were written separately. No code, data files, models or images were copied from the original project.

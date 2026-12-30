# Larchwater Lodge

A first-person walk into a timber lodge on an alpine lake. Scrolling moves you from the water to the front door, into the lounge and on to your room.

![Larchwater Lodge home screen: a timber lodge on a misty lake](screenshots/lake.jpg)

**Live:** https://larchwater-lodge.vercel.app

> **This lodge is fictional.** Larchwater Lodge is a concept site. The name, rooms and texts are invented, the enquiry form sends nothing, and the site asks search engines not to index it.

## Screenshots

| | |
|---|---|
| ![The lodge in daylight](screenshots/arrival.jpg) | ![The front door opening](screenshots/door.jpg) |
| ![The lounge with a burning fire](screenshots/lounge.jpg) | ![The bedroom with a view of the lake](screenshots/room.jpg) |

On a phone, from the lake to the enquiry form:

![Twelve phone screens of the walk](screenshots/phone.jpg)

## Effects
- One real photo becomes a lake you glide across, with moving water, mist and chimney smoke
- You push through fir branches to reach the door
- The front door is a solid slab in a deep frame: it swings open, and its old glass mirrors the lake
- Real flames burn behind the iron fire screen
- A sliding timber door takes you from the lounge to the bedroom

Rooms stay flat, sharp photographs with a small camera move, because pushing a camera through a single photo bends it. Only the doors are 3D.

## Tech
Plain HTML, CSS and JavaScript with WebGL 2. No framework, no 3D library, no build step, no tracking, no requests to other sites.

About 480 KB on a phone before the walk starts, and 1.7 MB for the whole site. If a device is slow it draws fewer pixels. With reduced motion, data saver or no WebGL 2, the site becomes a normal page with still pictures.

## Run locally
```
npx serve site
```

`tools/` holds the Python scripts that prepared the images, and the browser checks for layout, speed, weight and the form.

## Credits
Every photo, video, texture and font is free for commercial use. Sources and licences are listed in [CREDITS.md](CREDITS.md).

- Photographs (Pexels): Alexandre Moreira, Paul, Erik Mclean, Amar Preciado
- Fireplace video (Pexels): Frenk Furth
- Fir branches and cedar planks (Poly Haven, CC0): Rob Tuytel, Rico Cilliers, Charlotte Baglioni
- Fonts (SIL Open Font License 1.1): Sorts Mill Goudy, Hanken Grotesk

Demo concept by Mohamed Abdelaadim: [github.com/mohamedabdelaadim](https://github.com/mohamedabdelaadim)

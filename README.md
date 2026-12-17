# Corté Studio

Website for Corté Studio, a barbershop in Shumen, Bulgaria.

Static site. No framework, no dependencies to install. One small build step: the pages load generated `*.bundle.css` files, so after editing any stylesheet run `python tools/build.py` and bump the `?v=` tag in the HTML files. Open `index.html`
directly, or deploy the repository root as-is.

## Pages

| File | Page |
|---|---|
| `index.html` | Home |
| `hakkimizda.html` | About |
| `portfoy.html` | Portfolio |
| `randevu.html` | Booking wizard |
| `randevu-gyokay.html` | Booking, Гьокай |
| `randevu-aleksandar.html` | Booking, Александър |
| `randevu-sorgula.html` | Check an existing booking |
| `gizlilik.html` | Privacy policy |
| `404.html` | Not found |

## Self-contained

Google Fonts and GSAP are vendored into `assets/`, so nothing is fetched from the network
at runtime. Verified with every outbound request blocked: 9 pages, two screen widths, zero
blocked requests, zero console errors.

Thirty-two font subset files ship, including eight Cyrillic subsets. Three of the brand's
Latin faces carry no Cyrillic at all, so the Bulgarian copy is set in Roboto Condensed,
Onest and Playfair Display. Each was verified by advance-width comparison rather than
`document.fonts.check()`, which returns true for a face that loaded but cannot draw the
script.

The only outbound links left are ones a visitor clicks deliberately: the Instagram profile
and the Google Maps address.

## Real data in place

| | |
|---|---|
| Address | ул. „Рафаил Попов" 20, 9703 Шумен |
| Phone | 089 614 6141 |
| Hours | Пон-Пет 10:00-19:00 · Съб 10:00-16:00 · Нед почивен |
| Instagram | [@cortethename](https://www.instagram.com/cortethename/) |

## Not real yet

- Gallery and portfolio tiles are marked placeholders awaiting real photography
- The two barber portraits are generated stand-ins, not the real founders
- The contact map is a hand-drawn SVG plan, not a real map
- No email address and no confirmed WhatsApp number, so those links are inert
- The booking wizard is a front-end demo. It does not send or store anything

## Deploying

Vercel serves this from the repository root with no configuration. Framework preset
"Other", no build command, output directory `.`.

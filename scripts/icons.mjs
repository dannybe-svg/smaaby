// Tegner app-ikonet: tre huse på en bakke ved fjorden foran en stor aftensol.
import sharp from 'sharp';
import { writeFileSync } from 'node:fs';
const win = (x, y, w = 26, h = 34) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="#ffe39a"/><path d="M${x + w / 2} ${y}v${h}M${x} ${y + h * 0.45}h${w}" stroke="#fff8e6" stroke-width="4"/>`;
const house = (x, w, top, bot, wall, shade, roof, roofD, ws) => { const m = x + w / 2, r = w * 0.62; return `<path d="M${x} ${bot}V${top}L${m} ${top - r}L${x + w} ${top}V${bot}z" fill="${wall}"/><path d="M${m} ${top - r}L${x + w} ${top}V${bot}H${m + w * 0.22}V${top - r * 0.5}z" fill="${shade}" opacity=".55"/><path d="M${x - 11} ${top + 9}L${m} ${top - r - 6}L${x + w + 11} ${top + 9}" fill="none" stroke="${roof}" stroke-width="22" stroke-linejoin="round" stroke-linecap="round"/><path d="M${m} ${top - r - 6}L${x + w + 11} ${top + 9}" stroke="${roofD}" stroke-width="22" stroke-linecap="round"/>${ws}`; };
const art = `<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2d5f86"/><stop offset=".42" stop-color="#ef8f6d"/><stop offset=".68" stop-color="#ffd08a"/></linearGradient><linearGradient id="w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3f9aa3"/><stop offset="1" stop-color="#1d5670"/></linearGradient></defs>
<rect width="512" height="512" fill="url(#s)"/><circle cx="256" cy="214" r="138" fill="#ffe9ad"/>
<path d="M0 330L70 262L128 306L176 270L232 330zM512 322L452 250L396 304L350 272L290 330z" fill="#a5637e" opacity=".75"/>
<rect y="372" width="512" height="140" fill="url(#w)"/>
<path d="M40 398C70 340 150 334 256 334S442 340 472 398C440 424 72 424 40 398z" fill="#7fa650"/><path d="M40 398C72 424 440 424 472 398C452 446 60 446 40 398z" fill="#b98a5a"/>
<rect x="322" y="150" width="20" height="50" fill="#8a4334"/>
${house(100, 100, 256, 366, '#f4b63f', '#d98f2b', '#c5492f', '#9c3422', win(118, 268) + win(156, 268) + '<path d="M134 366v-32a16 16 0 0132 0v32z" fill="#2f6b62"/>')}
${house(312, 100, 270, 366, '#4f9d9a', '#357a7c', '#35495c', '#263746', win(330, 282) + win(368, 282) + '<path d="M346 366v-28a16 16 0 0132 0v28z" fill="#f6dfae"/>')}
${house(194, 124, 190, 372, '#d5543a', '#ab3b28', '#35495c', '#263746', win(218, 206, 30, 38) + win(264, 206, 30, 38) + win(218, 262, 30, 38) + win(264, 262, 30, 38) + '<circle cx="256" cy="162" r="13" fill="#ffe39a"/><path d="M234 372v-38a22 22 0 0144 0v38z" fill="#fff3d6"/>')}
<circle cx="76" cy="352" r="27" fill="#4f8248"/><circle cx="96" cy="364" r="20" fill="#649a4e"/><circle cx="438" cy="350" r="29" fill="#4f8248"/><circle cx="416" cy="365" r="19" fill="#649a4e"/>
<path d="M196 450h120M150 474h64M286 476h84M226 498h60" stroke="#ffe0a0" stroke-width="9" stroke-linecap="round" opacity=".8"/>`;
const svg = (inner, r = 0) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${r ? `<clipPath id="r"><rect width="512" height="512" rx="${r}"/></clipPath><g clip-path="url(#r)">${inner}</g>` : inner}</svg>`;
// Maskable: motivet skaleres ind i den sikre zone, mens himmel og vand går helt til kanten.
const wide = '<path d="M-80 330L-20 250L30 310L70 262L128 306L176 270L232 330zM600 330L540 262L500 312L452 250L396 304L350 272L290 330z" fill="#a5637e" opacity=".75"/>';
const mask = `<rect width="512" height="215" fill="#2d5f86"/><g transform="translate(46 46) scale(.82)">${art.replace('<rect width="512" height="512" fill="url(#s)"/>', '<rect x="-80" y="-80" width="680" height="680" fill="url(#s)"/>').replace('<rect y="372" width="512" height="140"', '<rect x="-80" y="372" width="680" height="220"').replace(/<path d="M0 330L70[^>]*>/, wide)}</g>`;
writeFileSync('public/icons/icon.svg', svg(art, 112));
const png = (s, size, f) => sharp(Buffer.from(s), { density: 300 }).resize(size, size).png().toFile(`public/icons/${f}`);
await png(svg(art, 112), 192, 'icon-192.png'); await png(svg(art, 112), 512, 'icon-512.png'); await png(svg(mask), 512, 'maskable-512.png'); await png(svg(art), 180, 'apple-touch-icon.png');

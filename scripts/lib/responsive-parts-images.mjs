import { parse } from 'node-html-parser';

const heroPreview = { quality: 87, version: '-v2' };

const brandPhoto = {
  widths: [400, 640, 800, 1120],
  quality: 92,
  sizes: '(max-width: 640px) calc(100vw - 32px), (max-width: 900px) calc(100vw - 48px), 520px',
};

export const responsivePartsImages = [
  { ...heroPreview, source: 'assets/hero-gallery-5.webp', width: 720, height: 960, widths: [240, 400, 480, 576, 640], sizes: '(max-width: 900px) calc((100vw - 64px) * .575), 310px' },
  { ...heroPreview, source: 'assets/hero-gallery-3.webp', width: 720, height: 540, widths: [240, 400, 448, 560, 640], sizes: '(max-width: 900px) calc((100vw - 64px) * .425), 275px' },
  { ...heroPreview, source: 'assets/hero-gallery-6.webp', width: 720, height: 960, widths: [240, 400, 448, 560, 640], sizes: '(max-width: 900px) calc((100vw - 64px) * .425), 155px' },
  { source: 'assets/images/china-delivery-visual.webp', width: 1802, height: 900, sizes: '(max-width: 900px) calc(100vw - 40px), 354px' },
  { source: 'assets/images/vin-parts-visual.webp', width: 1400, height: 900, sizes: '(max-width: 900px) calc(100vw - 40px), 354px' },
  { source: 'assets/images/oem-parts-visual.webp', width: 1400, height: 900, sizes: '(max-width: 900px) calc(100vw - 40px), 354px' },
  { source: 'assets/images/seo-photos/byd.jpg', width: 1280, height: 789, sizes: '(max-width: 900px) calc(100vw - 40px), 570px' },
  { source: 'assets/images/seo-photos/zeekr.jpg', width: 1280, height: 762, sizes: '(max-width: 900px) calc(100vw - 40px), 570px' },
  { ...brandPhoto, source: 'assets/images/seo-photos/avatr.jpg', width: 1280, height: 753 },
  { ...brandPhoto, source: 'assets/images/seo-photos/changan.jpg', width: 1200, height: 900 },
  { ...brandPhoto, source: 'assets/images/seo-photos/volkswagen-id.jpg', width: 1920, height: 1138 },
  { ...brandPhoto, source: 'assets/images/seo-photos/polestar.jpg', width: 1920, height: 1003 },
  { ...brandPhoto, source: 'assets/images/seo-photos/smart.jpg', width: 1920, height: 1037 },
  { ...brandPhoto, source: 'assets/images/seo-photos/volvo-ex30.jpg', width: 1920, height: 1103 },
  { ...brandPhoto, source: 'assets/images/seo-photos/audi-q5-etron.jpg', width: 1920, height: 1191 },
  { ...brandPhoto, source: 'assets/images/seo-photos/mg.jpg', width: 1920, height: 984 },
];

export const responsiveWidths = [240, 400, 640, 960];
export function widthsForImage(item) {
  return (item.widths ?? responsiveWidths).filter(width => width < item.width);
}
export function responsiveImagePath(item, width) {
  return `assets/responsive/${item.source.split('/').at(-1).replace(/\.[^.]+$/, '')}-${width}${item.version ?? ''}.webp`;
}

export function withResponsivePartsImages(html) {
  const document = parse(html);
  let updated = html;
  for (const image of document.querySelectorAll('img')) {
    const src = image.getAttribute('src') || '';
    const item = responsivePartsImages.find(item => src.split('?')[0].endsWith(item.source) || src.split('?')[0].endsWith(item.source.replace('.webp', '.jpg')));
    if (!item) continue;
    const set = widthsForImage(item)
      .map(width => `/${responsiveImagePath(item, width)} ${width}w`)
      .concat(`/${item.source} ${item.width}w`).join(', ');
    const before = image.outerHTML;
    image.setAttribute('srcset', set);
    image.setAttribute('sizes', item.sizes);
    image.setAttribute('width', String(item.width));
    image.setAttribute('height', String(item.height));
    image.setAttribute('decoding', 'async');
    if (item.source.includes('seo-photos/')) image.setAttribute('loading', 'lazy');
    updated = updated.replace(before, image.outerHTML);
    if (image.parentNode?.tagName === 'PICTURE') {
      for (const source of image.parentNode.querySelectorAll('source[type="image/webp"]')) {
        const original = source.outerHTML;
        source.setAttribute('srcset', set);
        source.setAttribute('sizes', item.sizes);
        updated = updated.replace(original, source.outerHTML);
      }
    }
  }
  return updated;
}

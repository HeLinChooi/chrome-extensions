/**
 * Light mode, for a site that is dark by itself.
 *
 * Dark Reader's own light mode keeps dark colours dark, so it cannot do this.
 * Instead the whole page is inverted: dark backgrounds become light and light
 * text becomes dark. hue-rotate(180deg) turns the hues back, so blue stays
 * blue. Pictures are inverted a second time, which gives back their real
 * colours. A picture with a transparent background then shows its black
 * lines on the light page, which is the point (LeetCode diagrams).
 *
 * Iframes are not listed: the content script in an iframe does nothing in
 * light mode, so the page's inversion is the only one it gets.
 */
export const LIGHT_CSS = `
html {
  filter: invert(1) hue-rotate(180deg) !important;
}
img, video, canvas, embed, object, svg image {
  filter: invert(1) hue-rotate(180deg) !important;
}
`;

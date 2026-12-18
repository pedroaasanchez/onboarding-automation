// src/frontend/js/dom.js
// Small helpers for building DOM nodes without parsing HTML strings.
// Values from the spreadsheet (and so from the public Google Form) must never
// go through innerHTML: always set them as text or as attributes here.

/**
 * Creates an element.
 * @param {string} tag The tag name.
 * @param {Object} [options]
 * @param {string} [options.className] The class attribute.
 * @param {*} [options.text] Text content. Set with textContent, so never parsed as HTML.
 * @param {Object<string, *>} [options.attrs] Attributes to set (values are stringified).
 * @param {Node[]} [children] Child nodes to append.
 * @returns {HTMLElement}
 */
export function el(tag, { className, text, attrs } = {}, children = []) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (attrs) {
    for (const [name, value] of Object.entries(attrs)) {
      if (value !== undefined && value !== null) node.setAttribute(name, String(value));
    }
  }
  if (text !== undefined && text !== null) node.textContent = String(text);
  children.forEach(child => node.appendChild(child));
  return node;
}

/**
 * Returns the URL if it uses http or https, otherwise '#', so a stored value
 * like "javascript:..." can't run script when the link is clicked.
 * @param {string} url
 * @returns {string}
 */
export function safeUrl(url) {
  try {
    const parsed = new URL(String(url), window.location.href);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : '#';
  } catch (e) {
    return '#';
  }
}

import type {Css} from '../mail.ts';
import type {WebBox} from '../web.ts';

export const escape = (text: string) =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('\u00a0', '&nbsp;');

export const escapeAttribute = (text: string) => escape(text).replaceAll('"', '&quot;');

export function css(values: Css): string {
  const text = Object.entries(values).map(([property, value]) => `${property}:${value}`).join(';');
  return text ? ` style="${escapeAttribute(text)}"` : '';
}

const KEPT = /^(href|target|rel|title|lang|dir|id|name|role|colspan|rowspan|scope|start|type|value|datetime|aria-.*)$/;

/** The attributes of the page that still make sense in the mail */
export const attributes = (box: WebBox) =>
  Object.entries(box.attributes)
    .filter(([name]) => KEPT.test(name))
    .map(([name, value]) => ` ${name}="${escapeAttribute(value)}"`)
    .join('');

import {translatePage, type Options} from './translate.ts';

export {describe, PostierError, type Problem} from './problems.ts';
export type {Options} from './translate.ts';

/**
 * Translates a web page into the HTML of a mail.
 *
 * @throws {PostierError} when something in the page has no equivalent in a mail. It lists every problem.
 */
export const translate = (html: string, options: Options = {}): string => translatePage(html, options);

/** Where a problem comes from, to help find it again */
export type At = {source: string; line: number};

export type Problem = At & {
  /** An error would break the layout. A warning only loses a detail. */
  level: 'error' | 'warning';
  message: string;
};

export const describe = ({source, line, message}: Problem) => `${source}:${line}: ${message}`;

/** Thrown when a page cannot be translated. It lists every error, not just the first one. */
export class PostierError extends Error {
  override name = 'PostierError';

  constructor(readonly problems: Problem[]) {
    super(problems.map(describe).join('\n'));
  }
}

export class Problems {
  readonly list: Problem[] = [];

  add(level: Problem['level'], message: string, at: At) {
    const problem = {level, message, source: at.source, line: at.line};
    if (!this.list.some((other) => describe(other) === describe(problem))) this.list.push(problem);
  }
}

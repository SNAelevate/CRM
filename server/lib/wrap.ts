import type { NextFunction, Request, Response } from 'express';

/**
 * Express 4 does not catch rejected promises from async handlers, which takes
 * the whole process down. Every async route is wrapped in this.
 */
export const wrap =
  <T extends (req: Request, res: Response, next: NextFunction) => Promise<unknown>>(fn: T) =>
  (req: Request, res: Response, next: NextFunction): void => {
    void Promise.resolve(fn(req, res, next)).catch(next);
  };

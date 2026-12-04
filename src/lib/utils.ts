export { cn } from 'cn';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type WithoutChild<T> = T extends { child?: any } ? Omit<T, 'child'> : T;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type WithoutChildren<T> = T extends { children?: any } ? Omit<T, 'children'> : T;
export type WithoutChildrenOrChild<T> = WithoutChildren<WithoutChild<T>>;
export type WithElementRef<T, U extends HTMLElement = HTMLElement> = T & {
  ref?: U | null;
};

// The CLI-generated ui/ components import from "$lib/utils.ts.js" (verbatim
// from the registry). Re-export so TypeScript resolves them in this Vite
// app, and let the runtime resolve via the $lib alias below.
export { cn as cnFromTs } from 'cn';

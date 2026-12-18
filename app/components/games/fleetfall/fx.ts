/** A short-lived floating number: over a board slot (sector) or a resource counter (res). */
export interface Fx {
  id: number;
  p: number;
  sector?: number;
  res?: 'credits' | 'income' | 'vp';
  text: string;
  neg?: boolean;
}

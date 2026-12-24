/** Shared shapes for sizes and places. Every size is in PDF points (1/72 inch) as the page is seen, after its own rotation. */

export interface PageFacts {
  width: number;
  height: number;
}

/** A place on a page, measured from its upper left corner. */
export interface Box { x: number; y: number; width: number; height: number }

/**
 * The one contract every screen implements (ADR-0002). The app renders one screen at a
 * time into its root, and disposes it before rendering the next.
 */
export interface Screen {
  /** Draws the screen into `root`. */
  render(root: HTMLElement): void;
  /** Undoes `render`: removes the screen's nodes and stops anything it started. */
  dispose(): void;
}

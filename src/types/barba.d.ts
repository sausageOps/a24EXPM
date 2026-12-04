declare module '@barba/core' {
  export interface BarbaHooks {
    before(cb: (data: unknown) => void): void;
    beforeLeave(cb: (data: unknown) => void): void;
    leave(cb: (data: unknown) => void): void;
    afterLeave(cb: (data: unknown) => void): void;
    beforeEnter(cb: (data: unknown) => void): void;
    enter(cb: (data: unknown) => void): void;
    afterEnter(cb: (data: unknown) => void): void;
    after(cb: (data: unknown) => void): void;
  }

  export interface BarbaCore {
    version: string;
    hooks: BarbaHooks;
    init(options?: Record<string, unknown>): void;
    go(href: string, trigger?: unknown, event?: Event): Promise<void>;
    prefetch(href: string): void;
    destroy(): void;
  }

  const barba: BarbaCore;
  export default barba;
}

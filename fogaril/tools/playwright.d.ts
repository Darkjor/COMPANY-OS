/** Lo poco de Playwright que usan las herramientas. No es dependencia del juego: se toma el de la máquina. */
declare module "playwright" {
  export interface Locator {
    first(): Locator;
    click(o?: { timeout?: number }): Promise<void>;
    count(): Promise<number>;
    isVisible(): Promise<boolean>;
    fill(v: string): Promise<void>;
    textContent(o?: { timeout?: number }): Promise<string | null>;
    allTextContents(): Promise<string[]>;
    getByRole(role: string, o?: { name?: string | RegExp; exact?: boolean }): Locator;
    locator(sel: string, o?: { has?: Locator; hasText?: string | RegExp }): Locator;
  }
  export interface Page {
    goto(url: string): Promise<unknown>;
    route(url: string, fn: (r: { fulfill(o: { contentType?: string; body?: string }): Promise<void> }) => void): Promise<void>;
    on(ev: "console", fn: (m: { type(): string; text(): string }) => void): void;
    on(ev: "pageerror", fn: (e: Error) => void): void;
    on(ev: "response", fn: (r: { status(): number; url(): string }) => void): void;
    waitForSelector(sel: string, o?: { timeout?: number }): Promise<unknown>;
    waitForTimeout(ms: number): Promise<void>;
    getByRole(role: string, o?: { name?: string | RegExp; exact?: boolean }): Locator;
    locator(sel: string, o?: { has?: Locator; hasText?: string | RegExp }): Locator;
    evaluate<R>(fn: () => R | Promise<R>): Promise<R>;
    evaluate<R, A>(fn: (a: A) => R | Promise<R>, a: A): Promise<R>;
    screenshot(o?: { path?: string; type?: "png" | "jpeg" }): Promise<Buffer>;
    touchscreen: { tap(x: number, y: number): Promise<void> };
    mouse: { click(x: number, y: number): Promise<void>; move(x: number, y: number, o?: { steps?: number }): Promise<void>; down(): Promise<void>; up(): Promise<void> };
    keyboard: { press(k: string): Promise<void> };
    close(): Promise<void>;
  }
  export interface Context { newPage(): Promise<Page>; addInitScript(fn: () => void): Promise<void>; close(): Promise<void> }
  export interface Browser {
    newContext(o?: { viewport?: { width: number; height: number }; deviceScaleFactor?: number; hasTouch?: boolean; isMobile?: boolean }): Promise<Context>;
    close(): Promise<void>;
  }
}

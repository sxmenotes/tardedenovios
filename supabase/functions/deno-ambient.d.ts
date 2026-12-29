// Ambient types for IDE TypeScript support on Supabase Edge Functions (Deno runtime)
declare namespace Deno {
  export const env: {
    get(key: string): string | undefined;
  };
  export function serve(handler: (req: Request) => Response | Promise<Response>): void;
}

declare module 'jsr:@supabase/supabase-js@2' {
  export function createClient(url: string, key: string, options?: unknown): any;
}

declare module 'npm:pdf-lib@1.17.1' {
  export const PDFDocument: any;
  export const StandardFonts: any;
  export function rgb(r: number, g: number, b: number): any;
  export type PDFFont = any;
  export type PDFImage = any;
}

declare module 'npm:qrcode@1.5.4' {
  const QRCode: {
    create(text: string, options?: unknown): {
      modules: {
        size: number;
        get(row: number, col: number): number;
      };
    };
  };
  export default QRCode;
}

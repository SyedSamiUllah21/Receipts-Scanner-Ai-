import { ExtractError, readBill } from '@/lib/gemini';

export const maxDuration = 60;

const MAX = 4 * 1024 * 1024; // hosts such as Vercel refuse requests over 4.5 MB
const fail = (status: number, error: string) => Response.json({ error }, { status });

/** Trust the file's own bytes, not the type the browser claims. */
function sniff(b: Buffer): string | null {
  if (b.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'image/jpeg';
  if (b.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) return 'image/png';
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  if (b.toString('latin1', 0, 5) === '%PDF-') return 'application/pdf';
  return null;
}

/** Reads one bill. This server keeps nothing, but the free model it is sent to first may (see lib/gemini.ts). */
export async function POST(req: Request) {
  try {
    if (Number(req.headers.get('content-length') ?? 0) > MAX + 10_000) return fail(413, 'File is larger than 4 MB.');
    const file = (await req.formData().catch(() => null))?.get('bill');
    if (!(file instanceof File)) return fail(400, 'Please choose a photo or a PDF.');
    if (file.size > MAX) return fail(413, 'File is larger than 4 MB.');
    const bytes = Buffer.from(await file.arrayBuffer());
    const mime = sniff(bytes);
    if (!mime) return fail(415, 'Please choose a photo or a PDF.');
    return Response.json({ extraction: await readBill(bytes, mime) });
  } catch (e) {
    if (e instanceof ExtractError) return fail(502, e.message);
    console.error(e);
    return fail(500, 'Something went wrong. Please try again.');
  }
}
